# LearnSpace AI transcription service

FastAPI service. `POST /transcribe` with `{lectureId, path}` (path relative to
`LECTURES_DIR`) returns `{duration, language, segments:[{start,end,text}]}` in seconds.

- Extracts mono 16 kHz audio with FFmpeg into a temp file (deleted after).
- Rejects audio over 30 minutes (`MAX_AUDIO_SECONDS`) before calling Gemini.
- Gemini `gemini-transcribe-1` via Interactions API (v1beta), verbatim mode
  (smart transcription off — required for word timestamps),
  `language_codes=["ar-EG"]`, words grouped into ~10s segments split on pauses.
- `FAKE_TRANSCRIBE=true` returns fixed Arabic segments, no Gemini call.
- `GEMINI_API_KEY` comes from the environment only; never commit it.

Note: this folder previously held only an empty gitlink (`ai_services` commit
pointer with no `.gitmodules`), so no teammate code was present to preserve.
