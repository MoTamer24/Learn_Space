"""LearnSpace transcription service.

POST /transcribe {lectureId, path} -> {duration, language, segments:[{start,end,text}]}
path is relative to LECTURES_DIR. FAKE_TRANSCRIBE=true returns fixed Arabic
segments without calling Gemini (still validates path + duration).
"""
import base64, json, logging, os, re, subprocess, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

LECTURES_DIR = Path(os.environ.get("LECTURES_DIR", "/data/lectures")).resolve()
FAKE = os.environ.get("FAKE_TRANSCRIBE", "").lower() in ("1", "true", "yes")
MAX_SECONDS = int(os.environ.get("MAX_AUDIO_SECONDS", "1800"))  # 30 minutes
PROVIDER = os.environ.get("TRANSCRIBE_PROVIDER", "gemini").lower()
MODEL = os.environ.get("GEMINI_MODEL", "gemini-transcribe-1")
OPENROUTER_MODEL = os.environ.get("OPENROUTER_MODEL", "openai/whisper-large-v3:free")
LANGUAGE = os.environ.get("TRANSCRIBE_LANGUAGE", "ar-EG")

app = FastAPI(title="LearnSpace AI transcription")
logging.basicConfig(level=logging.INFO)
log = logging.getLogger("ai_services")

class TranscribeRequest(BaseModel):
    lectureId: str
    path: str

@app.get("/health")
def health():
    return {"status": "ok", "fake": FAKE, "provider": PROVIDER,
            "model": OPENROUTER_MODEL if PROVIDER == "openrouter" else MODEL}

def resolve_path(rel: str) -> Path:
    candidate = (LECTURES_DIR / rel).resolve()
    if candidate != LECTURES_DIR and LECTURES_DIR not in candidate.parents:
        raise HTTPException(400, "Path escapes the lectures directory.")
    if not candidate.is_file():
        raise HTTPException(404, "Lecture file not found.")
    return candidate

def probe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
        capture_output=True, text=True, timeout=60)
    try:
        return float(out.stdout.strip())
    except ValueError:
        raise HTTPException(422, "Could not read media duration; the file may be corrupt or unsupported.")

def extract_audio(src: Path) -> Path:
    fd, name = tempfile.mkstemp(suffix=".wav")
    os.close(fd)
    dst = Path(name)
    result = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(src),
         "-vn", "-ac", "1", "-ar", "16000", str(dst)],
        capture_output=True, text=True, timeout=600)
    if result.returncode != 0 or dst.stat().st_size == 0:
        dst.unlink(missing_ok=True)
        raise HTTPException(422, "Could not extract audio from the lecture file.")
    return dst

def parse_offset(value) -> float:
    """Gemini offsets arrive as strings like '12.340s' (or plain numbers)."""
    if isinstance(value, (int, float)):
        return float(value)
    m = re.match(r"^\s*([0-9]*\.?[0-9]+)s?\s*$", str(value))
    return float(m.group(1)) if m else 0.0

def collect_words(node, words):
    if isinstance(node, dict):
        if node.get("type") == "word_info" or ("start_offset" in node and "text" in node):
            words.append({
                "text": str(node.get("text", "")).strip(),
                "start": parse_offset(node.get("start_offset", 0)),
                "end": parse_offset(node.get("end_offset", 0)),
            })
        for v in node.values():
            collect_words(v, words)
    elif isinstance(node, list):
        for v in node:
            collect_words(v, words)

def group_segments(words, max_seconds=10.0, pause=0.8):
    segments, current = [], []
    for w in words:
        if not w["text"]:
            continue
        if current:
            gap = w["start"] - current[-1]["end"]
            span = w["end"] - current[0]["start"]
            if gap > pause or span > max_seconds:
                segments.append(current); current = []
        current.append(w)
    if current:
        segments.append(current)
    return [{
        "start": round(s[0]["start"], 3),
        "end": round(max(s[-1]["end"], s[0]["start"]), 3),
        "text": " ".join(w["text"] for w in s),
    } for s in segments]

def gemini_words(audio: Path):
    if not os.environ.get("GEMINI_API_KEY"):
        raise HTTPException(503, "GEMINI_API_KEY is not configured on the AI service.")
    try:
        from google import genai
    except ImportError:
        raise HTTPException(503, "google-genai is not installed on the AI service.")
    client = genai.Client(http_options={"api_version": "v1beta"})
    uploaded = client.files.upload(file=str(audio))
    # Free-tier capacity errors (503) are transient: retry a few times with
    # backoff before declaring the transcription failed.
    last_exc = None
    for attempt, delay in enumerate([0, 5, 10, 20, 40]):
        if delay:
            log.warning("Gemini attempt %d failed (%s); retrying in %ds",
                        attempt, type(last_exc).__name__, delay)
            time.sleep(delay)
        try:
            response = client.interactions.create(
                model=MODEL,
                input=[{"type": "audio", "uri": uploaded.uri,
                        "mime_type": getattr(uploaded, "mime_type", None) or "audio/wav"}],
                generation_config={"transcription_config": {
                    "language_codes": [LANGUAGE],
                    # verbatim mode (smart off) is required for word timestamps
                    "mode": {"type": "verbatim", "timestamp_granularities": ["word"]},
                }},
            )
            break
        except Exception as exc:
            last_exc = exc
            if "503" not in str(exc) and type(exc).__name__ != "InternalServerError":
                raise
    else:
        raise last_exc
    data = response.model_dump() if hasattr(response, "model_dump") else {}
    words = []
    collect_words(data, words)
    if not words:
        raise HTTPException(502, "Gemini returned no word timestamps for this lecture.")
    return words

def openrouter_words(audio: Path):
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise HTTPException(503, "OPENROUTER_API_KEY is not configured on the AI service.")
    payload = json.dumps({
        "model": OPENROUTER_MODEL,
        "input_audio": {"data": base64.b64encode(audio.read_bytes()).decode(),
                        "format": "wav"},
        "language": LANGUAGE.split("-")[0],
        "response_format": "verbose_json",
        "timestamp_granularities": ["word", "segment"],
    }).encode()
    last_exc = None
    for attempt, delay in enumerate([0, 5, 10, 20, 40]):  # exponential backoff
        if delay:
            log.warning("OpenRouter attempt %d failed (%s); retrying in %ds",
                        attempt, last_exc, delay)
            time.sleep(delay)
        req = urllib.request.Request(
            "https://openrouter.ai/api/v1/audio/transcriptions", data=payload,
            headers={"Authorization": f"Bearer {key}",
                     "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=1800) as resp:
                data = json.loads(resp.read())
            break
        except urllib.error.HTTPError as exc:
            body = exc.read().decode(errors="replace")[:300]
            last_exc = f"HTTP {exc.code}: {body}"
            if exc.code not in (408, 429, 500, 502, 503, 504):
                raise HTTPException(502, f"OpenRouter failed: {last_exc}")
        except urllib.error.URLError as exc:
            last_exc = str(exc)
    else:
        raise HTTPException(502, f"OpenRouter failed after retries: {last_exc}")
    words = [{"start": float(w["start"]), "end": float(w["end"]),
              "text": str(w.get("word") or w.get("text") or "").strip()}
             for w in data.get("words") or []]
    words = [w for w in words if w["text"]]
    if words:
        return words
    segments = [{"start": float(sg["start"]), "end": float(sg["end"]),
                 "text": str(sg.get("text") or "").strip()}
                for sg in data.get("segments") or []]
    segments = [sg for sg in segments if sg["text"]]
    if segments:
        return segments
    raise HTTPException(502, "OpenRouter returned no timestamps for this lecture.")

FAKE_SEGMENTS = [
    {"start": 0.0, "end": 4.5, "text": "أهلاً بكم في محاضرة اليوم، هنتكلم عن أساسيات الموضوع."},
    {"start": 4.5, "end": 9.0, "text": "أول نقطة مهمة هي فهم الفكرة العامة قبل الدخول في التفاصيل."},
    {"start": 9.0, "end": 14.0, "text": "وبعد كده هنشوف مثال عملي باستخدام الكود خطوة بخطوة."},
]

@app.post("/transcribe")
def transcribe(req: TranscribeRequest):
    src = resolve_path(req.path)
    duration = probe_duration(src)
    if duration > MAX_SECONDS:
        raise HTTPException(413, f"Lecture is {duration/60:.1f} minutes; transcription limit is {MAX_SECONDS//60} minutes for now.")
    if FAKE:
        segments = [s for s in FAKE_SEGMENTS if s["start"] < max(duration, 14.0)]
        # Scale last end so coverage validation passes on short test clips.
        if segments:
            segments[-1] = {**segments[-1], "end": max(segments[-1]["end"], round(duration * 0.95, 3))}
        return {"duration": duration, "language": LANGUAGE, "segments": segments}
    audio = extract_audio(src)
    try:
        words = openrouter_words(audio) if PROVIDER == "openrouter" else gemini_words(audio)
    except HTTPException:
        raise
    except Exception as exc:  # full detail in server logs; safe summary to caller
        log.exception("Transcription failed")
        detail = str(exc)
        for secret in (os.environ.get("GEMINI_API_KEY", ""), os.environ.get("OPENROUTER_API_KEY", "")):
            if secret:
                detail = detail.replace(secret, "***")
        detail = detail[:300]
        raise HTTPException(502, f"Transcription provider failed: {type(exc).__name__}: {detail}")
    finally:
        audio.unlink(missing_ok=True)
    segments = group_segments(words)
    if not segments:
        raise HTTPException(502, "Transcription produced no segments.")
    return {"duration": duration, "language": LANGUAGE, "segments": segments}

# ---- Question generation (teacher quiz pool) ----
TEXT_MODEL = os.environ.get("GEMINI_TEXT_MODEL", "gemini-2.5-flash")
FAKE_QUESTIONS = os.environ.get("FAKE_QUESTIONS", "").lower() in ("1", "true", "yes")

class GenerateQuestionsRequest(BaseModel):
    lectureTitle: str = ""
    slideText: str = ""
    objectives: str = ""
    prompt: str = ""
    count: int = 5
    topics: list = []

def fake_questions(req: GenerateQuestionsRequest):
    sentences = [s.strip() for s in re.split(r"[.\n؟]", req.slideText) if len(s.strip()) > 25]
    if not sentences:
        sentences = [req.objectives or req.lectureTitle or "the lecture objectives"]
    questions = []
    for i, sentence in enumerate(sentences[:req.count]):
        questions.append({
            "prompt": f"[Fake draft] Which statement is correct about: {sentence[:140]}?",
            "options": [
                {"text": sentence[:200], "isCorrect": True},
                {"text": "The opposite of what the slides state.", "isCorrect": False},
                {"text": "This topic was not covered in the lecture.", "isCorrect": False},
                {"text": "It only applies outside this course.", "isCorrect": False},
            ],
            "explanation": "Fake mode placeholder — no real model was called.",
            "sourceReference": f'Slides: "{sentence[:120]}"',
            "topic": req.topics[0] if req.topics else "",
            "subtopic": "", "detailTag": "fake-draft",
            "difficulty": "Easy" if i % 3 == 0 else "Medium",
        })
    return questions

@app.post("/generate-questions")
def generate_questions(req: GenerateQuestionsRequest):
    """Draft MCQ questions from stored slide text + objectives.
    Fake mode (FAKE_QUESTIONS=true or no GEMINI_API_KEY) is clearly labeled
    in the response so the UI can mark drafts as placeholders."""
    if FAKE_QUESTIONS or not os.environ.get("GEMINI_API_KEY"):
        return {"fake": True, "provider": "fake", "model": None,
                "questions": fake_questions(req)}
    try:
        from google import genai
    except ImportError:
        raise HTTPException(503, "google-genai is not installed on the AI service.")
    instruction = (
        "You write multiple-choice exam questions for a teacher to review. "
        f"Write exactly {req.count} questions ONLY from the slide text and objectives below. "
        "Each question: exactly 4 options (the options array must have length 4, no more, no fewer), exactly one correct, never use 'all of the above' or "
        "'none of the above'. Include explanation, sourceReference quoting the slide part used, "
        "topic (choose from the given core topics when possible), subtopic (a specific sub-area), "
        "detailTag (short detail label), difficulty (Easy/Medium/Hard). "
        f"Core topics: {', '.join(req.topics) or 'none given'}. "
        f"Teacher prompt: {req.prompt or 'none'}. "
        "Reply with JSON only: {\"questions\":[{\"prompt\":...,\"options\":[{\"text\":...,\"isCorrect\":bool}],"
        "\"explanation\":...,\"sourceReference\":...,\"topic\":...,\"subtopic\":...,\"detailTag\":...,\"difficulty\":...}]}\n\n"
        f"Lecture: {req.lectureTitle}\nObjectives: {req.objectives}\n\nSlide text:\n{req.slideText[:60000]}"
    )
    client = genai.Client()
    last_exc = None
    for attempt, delay in enumerate([0, 5, 10, 20, 40]):  # free-tier backoff
        if delay:
            log.warning("Gemini questions attempt %d failed (%s); retrying in %ds",
                        attempt, type(last_exc).__name__, delay)
            time.sleep(delay)
        try:
            response = client.models.generate_content(model=TEXT_MODEL, contents=instruction)
            text = (response.text or "").strip()
            text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
            data = json.loads(text)
            questions = [q for q in (data.get("questions") or [])
                         if len(q.get("options") or []) == 4
                         and sum(1 for o in q["options"] if o.get("isCorrect")) == 1]
            if questions:
                return {"fake": False, "provider": "gemini", "model": TEXT_MODEL,
                        "questions": questions}
            raise ValueError("empty questions")
        except Exception as exc:
            last_exc = exc
            if not any(code in str(exc) for code in ("429", "500", "502", "503", "504")) \
               and type(exc).__name__ not in ("InternalServerError", "ResourceExhausted"):
                break
    raise HTTPException(502, f"Question generation failed: {type(last_exc).__name__}")
