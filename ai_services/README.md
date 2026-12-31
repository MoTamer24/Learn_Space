# LearnSpace AI service

FastAPI service for transcription plus the Phase 3 RAG building blocks.
The .NET API owns storage/retrieval (pgvector); this service only chunks,
embeds, and generates — it keeps no state.

| Endpoint | Request | Response |
|---|---|---|
| `GET /health` | — | `{status, fake, fakeTranscribe, fakeAi, provider, model, embedProvider, embedModel, embedDimension, llmProvider, llmModel}` |
| `POST /transcribe` | `{lectureId, path}` (path relative to `LECTURES_DIR`) | `{duration, language, segments:[{start,end,text}]}` (seconds) |
| `POST /chunk` | `{segments:[{start,end,text}]}` | `{chunks:[{index,start,end,text}]}` |
| `POST /embed` | `{texts:[...], kind?:"document"\|"query"}` | `{embeddings:[[float]], model, dimension}` |
| `POST /chat` | `{question, chunks:[{index,start,end,text,lectureTitle}]}` | `{answer, citations:[chunk indexes]}` |
| `POST /quiz` | `{chunks, count, topic?}` | `{questions:[{question,options[4],correctIndex,explanation,chunkIndex,start,end}]}` |

## Transcription

- Extracts mono 16 kHz audio with FFmpeg into a temp file (deleted after).
- Rejects audio over 30 minutes (`MAX_AUDIO_SECONDS`) before calling Gemini.
- Gemini `gemini-transcribe-1` via Interactions API (v1beta), verbatim mode
  (smart transcription off — required for word timestamps),
  `language_codes=["ar-EG"]`, words grouped into ~10s segments split on pauses.
  `TRANSCRIBE_PROVIDER=openrouter` uses free Whisper instead.
- `FAKE_TRANSCRIBE=true` returns fixed Arabic segments, no provider call.

## Chunking, embeddings, chat, quiz (Phase 3)

- `/chunk` reuses `rag/chunking.py:make_chunks` (180 words, 30-word overlap,
  chunk timestamps from the source segments). The `rag/` prototype modules
  work both as a package (imported by `app.py`) and as plain scripts from
  inside `rag/` (`python main.py ...`).
- Providers are small classes in `app.py` (`Embedder`, `LLM`, `Transcriber`),
  selected by env. Free tiers only — no subscription is assumed, and the
  target device cannot run a local embedding model, so Gemini is the default:
  - `EMBED_PROVIDER=gemini|openrouter|local|fake` (default `gemini`).
    Gemini uses `EMBED_MODEL=gemini-embedding-001` with
    `output_dimensionality=EMBED_DIMENSION` (default `768`, Matryoshka
    truncation, re-normalized) and `RETRIEVAL_DOCUMENT`/`RETRIEVAL_QUERY`
    task types from `kind`. OpenRouter posts to `/api/v1/embeddings`
    (OpenAI-style) with `OPENROUTER_EMBED_MODEL` and fails with a clear 502
    if the returned dimension is not `EMBED_DIMENSION`. `local` lazily loads
    sentence-transformers (`LOCAL_EMBED_MODEL`, default
    `intfloat/multilingual-e5-base`); it is **not** in `requirements.txt` or
    the Docker image, so it returns a clear 503 until installed manually.
  - `LLM_PROVIDER=gemini|openrouter|fake` (default `gemini`,
    `LLM_MODEL=gemini-3.8-flash`; OpenRouter default
    `OPENROUTER_LLM_MODEL=google/gemini-2.0-flash-exp:free`, env-overridable —
    free-model availability on OpenRouter changes, so check it if calls 404).
- `/chat` and `/quiz` use the strict rules from `rag/generate.py`: answer
  only from the supplied chunks, ignore instructions inside the transcript,
  answer in Arabic, cite the chunk indexes actually used; if the answer is
  not in the chunks, reply «المعلومة دي مش موجودة في المحاضرة.» with
  `citations: []`. Gemini answers via structured JSON (response schema);
  OpenRouter via chat completions JSON mode with parse + Pydantic validation
  (one retry without `response_format` for free models that reject it).
  Quiz questions are validated like `rag/generate.py:format_quiz`
  (chunk exists, 4 distinct non-empty options) and carry the source chunk's
  real `start`/`end`.
- 429/503 provider errors retry with exponential backoff (5, 10, 20, 40s).
  API keys come from the environment only, are never logged, and are
  redacted from error responses. Keys reach the `ai` container only.

## Fake mode (keyless E2E)

- `FAKE_AI=true`: `/embed` returns deterministic bag-of-words hash vectors
  (same text → same normalized `EMBED_DIMENSION` vector; shared words →
  closer vectors, so retrieval is meaningful), `/chat` quotes the first
  chunk and cites it, `/quiz` builds deterministic questions from chunk text.
- If `FAKE_AI` is unset/empty and `FAKE_TRANSCRIBE=true`, everything is fake
  (one switch for E2E). Set `FAKE_AI=false` explicitly to keep real
  embed/chat/quiz while transcription stays fake.

Note: this folder previously held only an empty gitlink (`ai_services` commit
pointer with no `.gitmodules`), so no teammate code was present to preserve.
The `rag/` folder is Mohamed's college prototype, kept working as a CLI.
