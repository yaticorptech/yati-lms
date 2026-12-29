"""
Kokoro TTS — the official Kokoro-82M model (https://huggingface.co/hexgrad/Kokoro-82M, Apache-2.0), run with its own
inference package (`kokoro`, https://github.com/hexgrad/kokoro).

    GET  /kokoro/health                          → { ok, device, model, languages, loaded }
    POST /kokoro  { text, lang, voice, style }   → audio/wav (24 kHz, 16-bit)

`lang` is a code like 'en' or 'hi-IN'; `voice` is 'f' or 'm' (default 'f'); `style` is the LMS's own
('pitch-low,pace-slow' …): pitch picks another of the language's voices, pace is the speed.

Used two ways:
  - inside the main service (app.py adds `router`), beside Indic Parler-TTS;
  - by itself, with no Parler loaded (a small host, or a test):  uvicorn kokoro_engine:app --port 8009

The model is loaded once and shared by every language; a language's text front end is made the first time that
language is asked for and then kept. Only the LMS server calls this (it caches every clip). Optional shared secret:
TTS_TOKEN, as in app.py.
"""
import io
import os
import re
import threading

import numpy as np
import soundfile as sf
import torch
from fastapi import APIRouter, FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

REPO_ID = os.environ.get("KOKORO_MODEL", "hexgrad/Kokoro-82M")
TOKEN = os.environ.get("TTS_TOKEN", "")
# Longer than a clip of Parler's: Kokoro is quick, and a long text is read piece by piece (see _pieces).
MAX_CHARS = int(os.environ.get("KOKORO_MAX_CHARS", "5000"))
SAMPLE_RATE = 24000
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"

# The languages the model card lists, as: Kokoro's own code, then its voices — (female, male), then the same for a
# low voice (an older person) and a high one (a child) where the language has more than one voice of that kind.
# A language with no voice of one kind (French has no man's) uses the one it has.
LANGS = {
    "en": {"code": "a", "f": "af_heart", "m": "am_michael", "low": ("bf_emma", "bm_george"), "high": ("af_nicole", "am_puck")},
    "hi": {"code": "h", "f": "hf_alpha", "m": "hm_omega", "low": ("hf_beta", "hm_psi")},
    "es": {"code": "e", "f": "ef_dora", "m": "em_alex", "low": ("ef_dora", "em_santa")},
    "fr": {"code": "f", "f": "ff_siwis", "m": "ff_siwis"},
    "it": {"code": "i", "f": "if_sara", "m": "im_nicola"},
    "pt": {"code": "p", "f": "pf_dora", "m": "pm_alex", "low": ("pf_dora", "pm_santa")},
    "ja": {"code": "j", "f": "jf_alpha", "m": "jm_kumo", "high": ("jf_nezumi", "jm_kumo")},
    "zh": {"code": "z", "f": "zf_xiaoxiao", "m": "zm_yunxi", "low": ("zf_xiaoyi", "zm_yunjian"), "high": ("zf_xiaoni", "zm_yunxia")},
}
# Languages switched off on this machine (KOKORO_OFF=ja,zh): Japanese and Chinese need extra packages (misaki[ja],
# misaki[zh]); where they are not installed, they are not offered at all rather than failing on every request.
OFF = {c.strip() for c in os.environ.get("KOKORO_OFF", "").split(",") if c.strip()}

_lock = threading.Lock()   # one generation at a time: the model is shared
_model = None
_pipelines = {}
_broken = {}               # a language whose front end could not be made (a package missing): why


def _pipeline(lang: str):
    """The language's pipeline, made once. Every pipeline shares the one loaded model."""
    global _model
    if lang in _pipelines:
        return _pipelines[lang]
    if lang in _broken:
        raise RuntimeError(_broken[lang])
    from kokoro import KModel, KPipeline
    if _model is None:
        print(f"[kokoro] loading {REPO_ID} on {DEVICE}…", flush=True)
        _model = KModel(repo_id=REPO_ID).to(DEVICE).eval()
        print("[kokoro] ready.", flush=True)
    try:
        _pipelines[lang] = KPipeline(lang_code=LANGS[lang]["code"], repo_id=REPO_ID, model=_model)
    except Exception as e:  # noqa: BLE001 — said once, then answered at once
        _broken[lang] = f"{type(e).__name__}: {e}"
        raise
    return _pipelines[lang]


def voice_of(lang: str, voice: str, style: str):
    """The LMS's voice spec as one of the language's Kokoro voices and a speed."""
    cfg = LANGS[lang]
    man = voice == "m"
    st = {t.split("-", 1)[0]: t.split("-", 1)[1] for t in (style or "").split(",") if "-" in t}
    pair = cfg.get(st.get("pitch", ""))
    name = pair[1 if man else 0] if pair else cfg["m" if man else "f"]
    speed = {"slow": 0.85, "fast": 1.12}.get(st.get("pace", ""), 1.0)
    return name, speed


# Where a long text may be cut: after a sentence's end, in any of the scripts spoken here.
_ENDS = re.compile(r"(?<=[.!?।॥。！？\n])\s*")


def _pieces(text: str, limit: int = 300):
    """A long text as pieces of whole sentences, each short enough for the model to read in one go (it takes about
    510 sounds at a time); a single sentence longer than that is left to the pipeline, which cuts it itself."""
    out, cur = [], ""
    for s in (p for p in _ENDS.split(text) if p and p.strip()):
        if cur and len(cur) + len(s) + 1 > limit:
            out.append(cur)
            cur = s
        else:
            cur = f"{cur} {s}".strip() if cur else s
    if cur:
        out.append(cur)
    return out or [text]


def synth(text: str, lang: str, voice: str = "f", style: str = "") -> np.ndarray:
    """The text as speech: float32 samples at 24 kHz. Raises if nothing was made."""
    name, speed = voice_of(lang, voice, style)
    gap = np.zeros(int(0.18 * SAMPLE_RATE), dtype=np.float32)
    parts = []
    with _lock:
        pipe = _pipeline(lang)
        for piece in _pieces(text):
            for result in pipe(piece, voice=name, speed=speed, split_pattern=r"\n+"):
                audio = result.audio
                if audio is None:
                    continue
                a = audio.detach().cpu().numpy().astype(np.float32) if hasattr(audio, "detach") else np.asarray(audio, dtype=np.float32)
                if a.size:
                    parts += [a, gap]
    if not parts:
        raise RuntimeError("no speech was made")
    return np.concatenate(parts[:-1])


class Req(BaseModel):
    text: str
    lang: str = "en"
    voice: str = "f"
    style: str = ""
    priority: int = 0  # taken so the LMS server can send what it sends Parler; Kokoro needs no queue


router = APIRouter()


def languages():
    return sorted(c for c in LANGS if c not in OFF and c not in _broken)


@router.get("/kokoro/health")
def health():
    return {"ok": True, "device": DEVICE, "model": REPO_ID, "languages": languages(), "loaded": sorted(_pipelines), "broken": _broken}


@router.post("/kokoro")
def kokoro(req: Req, authorization: str = Header(default="")):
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
        audio = synth(text, lang, "m" if req.voice == "m" else "f", req.style or "")
    except Exception as e:  # noqa: BLE001 — the LMS server then tries its next voice
        print(f"[kokoro] {lang} failed: {type(e).__name__}: {e}", flush=True)
        raise HTTPException(500, "no speech was made")
    buf = io.BytesIO()
    sf.write(buf, audio, SAMPLE_RATE, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")


# By itself: uvicorn kokoro_engine:app
app = FastAPI(title="Kokoro TTS")
app.include_router(router)
