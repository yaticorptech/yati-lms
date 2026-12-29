"""
Piper TTS — the open-source Piper voices (https://github.com/rhasspy/piper, MIT; voices from
https://huggingface.co/rhasspy/piper-voices), run with the `piper-tts` package on onnxruntime. For the languages
neither Kokoro nor Indic Parler-TTS reads: German, Russian and Arabic (2026-12-23). Piper has no Korean voice.

    GET  /piper/health                          → { ok, languages, loaded, broken }
    POST /piper  { text, lang, voice, style }   → audio/wav (the voice's own rate, 16-bit)

`lang` is a code like 'de' or 'de-DE'; `voice` is 'f' or 'm' (default 'f'); `style` is the LMS's own
('pitch-low,pace-slow' …): only the pace is used, a Piper voice has one pitch and no moods.

Used two ways:
  - inside the main service (app.py adds `router`), beside Indic Parler-TTS and Kokoro;
  - by itself, with nothing else loaded (a small host, or a test):  uvicorn piper_engine:app --port 8010

A voice is fetched from Hugging Face the first time its language is asked for (20–65 MB each, kept in the Hugging
Face cache, HF_HOME) and then stays loaded. Only the LMS server calls this (it caches every clip). Optional shared
secret: TTS_TOKEN, as in app.py.
"""
import io
import os
import threading

import numpy as np
import soundfile as sf
from fastapi import APIRouter, FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

REPO_ID = os.environ.get("PIPER_VOICES", "rhasspy/piper-voices")
TOKEN = os.environ.get("TTS_TOKEN", "")
MAX_CHARS = int(os.environ.get("PIPER_MAX_CHARS", "5000"))

# Each language's voices: (female, male), by Piper's own names. A language with no voice of one kind (Arabic has
# no woman's) uses the one it has. PIPER_VOICE_DE_F=de_DE-ramona-low (and so on) names another one without a change
# to the code.
LANGS = {
    "de": {"f": "de_DE-kerstin-low", "m": "de_DE-thorsten-medium"},
    "ru": {"f": "ru_RU-irina-medium", "m": "ru_RU-denis-medium"},
    "ar": {"f": "ar_JO-kareem-medium", "m": "ar_JO-kareem-medium"},
}
# Languages switched off on this machine (PIPER_OFF=ar).
OFF = {c.strip() for c in os.environ.get("PIPER_OFF", "").split(",") if c.strip()}

_lock = threading.Lock()   # one generation at a time
_voices = {}
_broken = {}               # a voice that could not be fetched or loaded: why


def name_of(lang: str, voice: str) -> str:
    kind = "m" if voice == "m" else "f"
    return os.environ.get(f"PIPER_VOICE_{lang.upper()}_{kind.upper()}") or LANGS[lang][kind]


def _files(name: str):
    """A voice's model and its settings in the voices' repository: de_DE-thorsten-medium is kept at
    de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx (and .onnx.json)."""
    locale, speaker, quality = name.split("-", 2)
    base = f"{locale.split('_')[0]}/{locale}/{speaker}/{quality}/{name}.onnx"
    return base, f"{base}.json"


TASHKEEL_URL = os.environ.get("PIPER_TASHKEEL_URL", "https://github.com/rhasspy/piper-phonemize/raw/master/etc/libtashkeel_model.ort")


def _arabic_ready():
    """Arabic is written without its short vowels; Piper puts them back with a small model (libtashkeel) before
    reading. The package's Mac build comes without that file (the Linux one has it): fetched once, into the
    package's own folder, where Piper looks for it."""
    import piper_phonemize
    model = piper_phonemize._TASHKEEL_MODEL
    if model.exists() and model.stat().st_size > 1_000_000:
        return
    import urllib.request
    print("[piper] fetching the Arabic vowel model…", flush=True)
    part = model.with_suffix(".part")
    urllib.request.urlretrieve(TASHKEEL_URL, part)
    part.replace(model)


def _voice(name: str):
    """The voice, fetched and loaded once."""
    if name in _voices:
        return _voices[name]
    if name in _broken:
        raise RuntimeError(_broken[name])
    try:
        from huggingface_hub import hf_hub_download
        from piper import PiperVoice
        if name.startswith("ar_"):
            _arabic_ready()
        model, config = _files(name)
        print(f"[piper] loading {name}…", flush=True)
        _voices[name] = PiperVoice.load(hf_hub_download(REPO_ID, model), config_path=hf_hub_download(REPO_ID, config))
        print(f"[piper] {name} ready.", flush=True)
    except Exception as e:  # noqa: BLE001 — said once, then answered at once
        _broken[name] = f"{type(e).__name__}: {e}"
        raise
    return _voices[name]


def synth(text: str, lang: str, voice: str = "f", style: str = ""):
    """The text as speech: (float32 samples, their rate). Raises if nothing was made."""
    st = {t.split("-", 1)[0]: t.split("-", 1)[1] for t in (style or "").split(",") if "-" in t}
    with _lock:
        v = _voice(name_of(lang, voice))
        # Piper's pace is a length: more is slower. Each voice has its own usual one.
        usual = float(getattr(v.config, "length_scale", 1.0) or 1.0)
        scale = usual * {"slow": 1.18, "fast": 0.9}.get(st.get("pace", ""), 1.0)
        # A letter or a letter pair alone (the letters page, 2026-12-24: "letters' voices are not working" — a third
        # of a second, gone before it is heard): said slowly, with a moment of quiet before and after it.
        letter = len(text.strip()) <= 3
        if letter:
            scale *= 1.45
        raw = b"".join(v.synthesize_stream_raw(text, length_scale=scale, sentence_silence=0.18))
        rate = int(v.config.sample_rate)
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if letter and audio.size:
        quiet = np.zeros(int(0.12 * rate), dtype=np.float32)
        audio = np.concatenate([quiet, audio, quiet])
    if audio.size < rate * 0.05:
        raise RuntimeError("no speech was made")
    return audio, rate


class Req(BaseModel):
    text: str
    lang: str = "de"
    voice: str = "f"
    style: str = ""
    priority: int = 0  # taken so the LMS server can send what it sends Parler; Piper needs no queue


router = APIRouter()


def languages():
    return sorted(c for c in LANGS if c not in OFF)


@router.get("/piper/health")
def health():
    return {"ok": True, "voices": REPO_ID, "languages": languages(), "loaded": sorted(_voices), "broken": _broken}


@router.post("/piper")
def piper(req: Req, authorization: str = Header(default="")):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "bad token")
    text = (req.text or "").strip()
    lang = (req.lang or "").lower().replace("_", "-").split("-")[0]
    if not text:
        raise HTTPException(400, "text is required")
    if len(text) > MAX_CHARS:
        raise HTTPException(413, f"text longer than {MAX_CHARS} characters")
    if lang not in LANGS or lang in OFF:
        raise HTTPException(422, f"language '{lang}' is not supported")
    try:
        audio, rate = synth(text, lang, "m" if req.voice == "m" else "f", req.style or "")
    except Exception as e:  # noqa: BLE001 — the LMS server then lets the device's voice read it
        print(f"[piper] {lang} failed: {type(e).__name__}: {e}", flush=True)
        raise HTTPException(500, "no speech was made")
    buf = io.BytesIO()
    sf.write(buf, audio, rate, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")


# By itself: uvicorn piper_engine:app
app = FastAPI(title="Piper TTS")
app.include_router(router)
