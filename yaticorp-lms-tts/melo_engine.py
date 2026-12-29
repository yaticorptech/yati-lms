"""
MeloTTS — MyShell's open-source MeloTTS (https://github.com/myshell-ai/MeloTTS, MIT), for Korean, which none of
Kokoro, Indic Parler-TTS or Piper reads (2026-12-24).

    GET  /melo/health                          → { ok, languages, loaded }
    POST /melo  { text, lang, voice, style }   → audio/wav (44.1 kHz, 16-bit)

`lang` is a code like 'ko' or 'ko-KR'. The Korean model has one voice, a woman's: `voice` 'm' is read by it too.
`style` is the LMS's own ('pace-slow' …): only the pace is used.

A service of its own, in an environment of its own (MeloTTS pins other versions of the packages the main service
uses):

    ~/.local/python-3.11/bin/python3.11 -m venv .venv-melo
    .venv-melo/bin/pip install torch==2.2.2 torchaudio==2.2.2 numpy==1.26.4
    .venv-melo/bin/pip install "git+https://github.com/myshell-ai/MeloTTS.git"        # Intel Mac: also numba==0.60.0 llvmlite==0.43.0 cryptography==42.0.8
    .venv-melo/bin/python -m unidic download                                          # or link the main environment's unidic/dicdir
    .venv-melo/bin/pip install --target .venv-melo/ko-mecab python-mecab-ko python-mecab-ko-dic
    .venv-melo/bin/uvicorn melo_engine:app --host 127.0.0.1 --port 8011

and in yaticorp-lms-server/.env: MELO_TTS_URL=http://127.0.0.1:8011

Korean's word splitter (python-mecab-ko, module `mecab`) is kept in a folder of its own, .venv-melo/ko-mecab: on a Mac
its folder and Japanese's (`MeCab`) are one and the same name, and each install wiped the other's files.

Only the LMS server calls this (it caches every clip). Optional shared secret: TTS_TOKEN, as in app.py.
"""
import io
import os
import sys
import tempfile
import threading

import numpy as np
import soundfile as sf
from fastapi import APIRouter, FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

# Korean's word splitter, from its own folder (see above). After site-packages, so nothing else is shadowed.
_KO = os.environ.get("MELO_KO_MECAB", os.path.join(sys.prefix, "ko-mecab"))
if os.path.isdir(_KO) and _KO not in sys.path:
    sys.path.append(_KO)

TOKEN = os.environ.get("TTS_TOKEN", "")
MAX_CHARS = int(os.environ.get("MELO_MAX_CHARS", "2000"))
# A graphics card when there is one (CUDA), else the processor. Never a Mac's own (MPS): left to choose by itself
# ("auto") MeloTTS took the Mac's Metal device and the service fell over part-way through a long run (2026-12-26).
def _device():
    asked = os.environ.get("MELO_DEVICE", "")
    if asked:
        return asked
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:  # noqa: BLE001
        return "cpu"


DEVICE = _device()
# The LMS's code → MeloTTS's language and speaker.
LANGS = {"ko": ("KR", "KR")}

_lock = threading.Lock()   # one generation at a time
_models = {}
_broken = {}


def _model(lang: str):
    if lang in _models:
        return _models[lang]
    if lang in _broken:
        raise RuntimeError(_broken[lang])
    try:
        from melo.api import TTS
        print(f"[melo] loading {LANGS[lang][0]}…", flush=True)
        _models[lang] = TTS(language=LANGS[lang][0], device=DEVICE)
        print(f"[melo] {LANGS[lang][0]} ready.", flush=True)
    except Exception as e:  # noqa: BLE001 — said once, then answered at once
        _broken[lang] = f"{type(e).__name__}: {e}"
        raise
    return _models[lang]


def synth(text: str, lang: str, style: str = ""):
    """The text as speech: (float32 samples, their rate). Raises if nothing was made."""
    st = {t.split("-", 1)[0]: t.split("-", 1)[1] for t in (style or "").split(",") if "-" in t}
    speed = {"slow": 0.85, "fast": 1.12}.get(st.get("pace", ""), 1.0)
    # A letter or a syllable alone: said a little slower, to be heard clearly.
    if len(text.strip()) <= 3:
        speed *= 0.85
    with _lock:
        m = _model(lang)
        with tempfile.NamedTemporaryFile(suffix=".wav") as f:
            m.tts_to_file(text, m.hps.data.spk2id[LANGS[lang][1]], f.name, speed=speed, quiet=True)
            audio, rate = sf.read(f.name, dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if audio.size < rate * 0.05:
        raise RuntimeError("no speech was made")
    return np.asarray(audio, dtype=np.float32), int(rate)


class Req(BaseModel):
    text: str
    lang: str = "ko"
    voice: str = "f"
    style: str = ""
    priority: int = 0  # taken so the LMS server can send what it sends Parler


router = APIRouter()


@router.get("/melo/health")
def health():
    return {"ok": True, "languages": sorted(c for c in LANGS if c not in _broken), "loaded": sorted(_models), "broken": _broken}


@router.post("/melo")
def melo(req: Req, authorization: str = Header(default="")):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "bad token")
    text = (req.text or "").strip()
    lang = (req.lang or "").lower().replace("_", "-").split("-")[0]
    if not text:
        raise HTTPException(400, "text is required")
    if len(text) > MAX_CHARS:
        raise HTTPException(413, f"text longer than {MAX_CHARS} characters")
    if lang not in LANGS:
        raise HTTPException(422, f"language '{lang}' is not supported")
    try:
        audio, rate = synth(text, lang, req.style or "")
    except Exception as e:  # noqa: BLE001 — the LMS server then lets the device's voice read it
        print(f"[melo] {lang} failed: {type(e).__name__}: {e}", flush=True)
        raise HTTPException(500, "no speech was made")
    buf = io.BytesIO()
    sf.write(buf, audio, rate, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")


app = FastAPI(title="MeloTTS")
app.include_router(router)
