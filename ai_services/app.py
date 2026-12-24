"""LearnSpace transcription service.

POST /transcribe {lectureId, path} -> {duration, language, segments:[{start,end,text}]}
path is relative to LECTURES_DIR. FAKE_TRANSCRIBE=true returns fixed Arabic
segments without calling Gemini (still validates path + duration).
"""
import os, re, subprocess, tempfile
from pathlib import Path
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

LECTURES_DIR = Path(os.environ.get("LECTURES_DIR", "/data/lectures")).resolve()
FAKE = os.environ.get("FAKE_TRANSCRIBE", "").lower() in ("1", "true", "yes")
MAX_SECONDS = int(os.environ.get("MAX_AUDIO_SECONDS", "1800"))  # 30 minutes
MODEL = os.environ.get("GEMINI_MODEL", "gemini-transcribe-1")
LANGUAGE = os.environ.get("TRANSCRIBE_LANGUAGE", "ar-EG")

app = FastAPI(title="LearnSpace AI transcription")

class TranscribeRequest(BaseModel):
    lectureId: str
    path: str

@app.get("/health")
def health():
    return {"status": "ok", "fake": FAKE, "model": MODEL}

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
    data = response.model_dump() if hasattr(response, "model_dump") else {}
    words = []
    collect_words(data, words)
    if not words:
        raise HTTPException(502, "Gemini returned no word timestamps for this lecture.")
    return words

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
        words = gemini_words(audio)
    except HTTPException:
        raise
    except Exception as exc:  # never leak key/stack to caller
        raise HTTPException(502, f"Transcription provider failed: {type(exc).__name__}")
    finally:
        audio.unlink(missing_ok=True)
    segments = group_segments(words)
    if not segments:
        raise HTTPException(502, "Transcription produced no segments.")
    return {"duration": duration, "language": LANGUAGE, "segments": segments}
