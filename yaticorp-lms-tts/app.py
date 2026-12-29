"""
Indic TTS — a small HTTP service around AI4Bharat's open-source Indic Parler-TTS
(https://huggingface.co/ai4bharat/indic-parler-tts, Apache-2.0).

    GET  /health                       → { ok, device, model, languages }
    POST /tts  { text, lang, voice }   → audio/wav

`lang` is a code like 'kn' or 'kn-IN'; `voice` is 'f' or 'm' (default 'f').
The model reads the script it is given, so the language is chosen by the text;
the description names one of the model's recommended speakers for that language
so each language sounds like a native speaker.

Only the LMS server calls this (it caches every clip), so keep it on a private
network. Optional shared secret: set TTS_TOKEN here and INDIC_TTS_TOKEN there.
"""
import io
import os
import itertools
import queue
import threading
import time

import numpy as np
import soundfile as sf
import torch
from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel
from parler_tts import ParlerTTSForConditionalGeneration
from transformers import AutoTokenizer

MODEL_ID = os.environ.get("TTS_MODEL", "ai4bharat/indic-parler-tts")
TOKEN = os.environ.get("TTS_TOKEN", "")
MAX_CHARS = int(os.environ.get("TTS_MAX_CHARS", "600"))

if torch.cuda.is_available():
    DEVICE = "cuda:0"
elif torch.backends.mps.is_available() and os.environ.get("TTS_USE_MPS", "0") == "1":
    DEVICE = "mps"
else:
    DEVICE = "cpu"
DTYPE = torch.float16 if DEVICE.startswith("cuda") else torch.float32

# The model card's recommended speakers: (female, male).
SPEAKERS = {
    "as": ("Sita", "Amit"),
    "bn": ("Aditi", "Arjun"),
    "brx": ("Maya", "Bikram"),
    "doi": ("Karan", "Karan"),
    "en": ("Mary", "Thoma"),
    "gu": ("Neha", "Yash"),
    "hi": ("Divya", "Rohit"),
    "kn": ("Anu", "Suresh"),
    "ml": ("Anjali", "Harish"),
    "mni": ("Ranjit", "Laishram"),
    "mr": ("Sunita", "Sanjay"),
    "ne": ("Amrita", "Amrita"),
    "or": ("Debjani", "Manas"),
    "pa": ("Gurpreet", "Divjot"),
    "sa": ("Aryan", "Aryan"),
    "ta": ("Jaya", "Jaya"),
    "te": ("Lalitha", "Prakash"),
    # Supported by the model without a named speaker.
    "ur": (None, None),
    "kok": (None, None),
    "mai": (None, None),
    "sat": (None, None),
    "sd": (None, None),
}

print(f"Loading {MODEL_ID} on {DEVICE}…", flush=True)
model = ParlerTTSForConditionalGeneration.from_pretrained(MODEL_ID, torch_dtype=DTYPE).to(DEVICE)
model.eval()
tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
description_tokenizer = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
SAMPLE_RATE = model.config.sampling_rate
print("Ready.", flush=True)


# How a line is said (2026-11-12, "every emotion should be perfect, voice variations and all"): the feeling,
# and the person's pitch and pace, put into the description the model is given.
MOODS = {
    "story": "in a warm, engaging storytelling tone",
    "happy": "in a happy, cheerful tone",
    "excited": "in an excited, energetic tone",
    "sad": "in a sad, sorrowful tone",
    "angry": "in an angry, stern tone",
    "fear": "in a fearful, nervous tone",
    "surprise": "in a surprised, amazed tone",
    "question": "in a curious, questioning tone",
    "calm": "in a calm, gentle tone",
    "kind": "in a kind, warm and caring tone",
}
PITCH = {"low": "a low-pitched, deep", "high": "a high-pitched, bright"}
PACE = {"slow": "slightly slow", "fast": "slightly fast"}


def describe(lang: str, voice: str, slow: bool, style: str = "") -> str:
    female, male = SPEAKERS.get(lang, (None, None))
    name = female if voice != "m" else male
    st = {t.split("-", 1)[0]: t.split("-", 1)[1] for t in style.split(",") if "-" in t}
    pace = "slightly slow" if slow else PACE.get(st.get("pace", ""), "moderate")
    who = name if name else ("A female speaker" if voice != "m" else "A male speaker")
    tone = PITCH.get(st.get("pitch", ""), "a clear")
    mood = MOODS.get(st.get("mood", ""), "in a natural, conversational tone")
    return (f"{who} speaks {mood} at a {pace} pace with {tone}, expressive voice, "
            "in a close-sounding environment with very clear audio quality and no background noise.")


FRAME_RATE = getattr(model.config.audio_encoder, "frame_rate", 86) or 86


def max_tokens(text: str) -> int:
    """Audio frames allowed: 0.8 s for a letter of one or two characters (2026-11-18: ਕ was said "ka katikatha hai",
    made-up words after the letter in the 1.4 s it had), 1.4 s for three, then about 0.12 s a character, at most 30 s."""
    n = len(text)
    seconds = 0.8 if n <= 2 else 1.4 if n <= 3 else min(30.0, 1.2 + 0.12 * n)
    return int(seconds * FRAME_RATE)


class Req(BaseModel):
    text: str
    lang: str = "hi"
    voice: str = "f"
    slow: bool = False
    style: str = ""
    priority: int = 0  # 0: a student is waiting for it; 1: made ahead in the background


app = FastAPI(title="Indic Parler-TTS")

# Kokoro beside it (2026-12-22, kokoro_engine.py): POST /kokoro, GET /kokoro/health. Where its package is not
# installed, this service is Indic Parler-TTS alone, as before.
try:
    from kokoro_engine import router as kokoro_router
    app.include_router(kokoro_router)
    print("Kokoro: on (/kokoro).", flush=True)
except Exception as e:  # noqa: BLE001
    print("Kokoro: off —", type(e).__name__, e, flush=True)

# Piper beside them (2026-12-23, piper_engine.py): POST /piper, GET /piper/health — German, Russian and Arabic.
try:
    from piper_engine import router as piper_router
    import piper  # noqa: F401 — said here, at the start, when its package is not installed
    app.include_router(piper_router)
    print("Piper: on (/piper).", flush=True)
except Exception as e:  # noqa: BLE001
    print("Piper: off —", type(e).__name__, e, flush=True)


@app.get("/health")
def health():
    return {"ok": True, "device": DEVICE, "model": MODEL_ID, "languages": sorted(SPEAKERS)}


# ── Batching (2026-11-06) ─────────────────────────────────────────────────
# One sentence at a time leaves most of the CPU idle. Requests that arrive
# together are generated in one pass (up to BATCH_MAX, collected for
# BATCH_WAIT seconds), which makes several clips in about the time of one.
BATCH_MAX = int(os.environ.get("TTS_BATCH_MAX", "8"))
BATCH_WAIT = float(os.environ.get("TTS_BATCH_WAIT", "0.25"))
# Priority (2026-11-14): a clip a student is waiting for (priority 0) goes ahead of clips made in advance
# (priority 1, the background script), so opening a lesson never queues behind the whole course.
jobs: "queue.PriorityQueue" = queue.PriorityQueue()
_seq = itertools.count()


def _put(job):
    jobs.put((job.get("priority", 0), next(_seq), job))


def _get(timeout=None):
    return jobs.get(timeout=timeout)[2]


def _generate(batch):
    """Generate a batch of jobs in one pass; each job gets its audio (or None)."""
    descs = [describe(j["lang"], j["voice"], j["slow"], j.get("style", "")) for j in batch]
    prompts = [j["spoken"] for j in batch]
    d = description_tokenizer(descs, return_tensors="pt", padding=True).to(DEVICE)
    p = tokenizer(prompts, return_tensors="pt", padding=True).to(DEVICE)
    with torch.inference_mode():
        out = model.generate(
            input_ids=d.input_ids, attention_mask=d.attention_mask,
            prompt_input_ids=p.input_ids, prompt_attention_mask=p.attention_mask,
            max_new_tokens=max(max_tokens(j["text"]) for j in batch),
            return_dict_in_generate=True,
        )
    seqs = out.sequences.to(torch.float32).cpu().numpy()
    lengths = getattr(out, "audios_length", None) or [seqs.shape[-1]] * len(batch)
    # atleast_1d before the cut (2026-12-10): a clip of a single sample squeezed to a 0-d array, and cutting it
    # failed the whole batch ("too many indices for array"). Now it is a 1-sample clip, which the worker retries.
    return [_fit(np.atleast_1d(seqs[i].squeeze())[: int(lengths[i])], batch[i]["text"]) for i in range(len(batch))]


def first_burst(audio, sr):
    """A letter said once (2026-11-12, the user: "don't pronounce the one letter two times"): given a single letter,
    the model fills its time by saying it again or adding a sound (ಅ and ಕ came out twice). Only the first burst of
    speech is kept, from just before it to just after it; a click (under 60 ms) is passed over."""
    hop = int(0.02 * sr)
    n = len(audio) // hop
    if n < 3:
        return audio
    rms = np.sqrt(np.mean(audio[: n * hop].reshape(n, hop) ** 2, axis=1))
    top = float(rms.max())
    if top <= 0:
        return audio
    on = rms > top * 0.12
    i = 0
    while i < n:
        if not on[i]:
            i += 1
            continue
        start, end, quiet, j = i, i, 0, i
        while j < n:
            if on[j]:
                end, quiet = j, 0
            else:
                quiet += 1
                if quiet >= 6:          # 120 ms of quiet: the burst is over
                    break
            j += 1
        if (end - start + 1) * 0.02 >= 0.06:
            a, b = max(start - 2, 0) * hop, min(n, end + 5) * hop
            out = audio[a:b].copy()
            fade = min(int(0.04 * sr), len(out))
            out[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=out.dtype)
            return out
        i = j
    return audio


def _fit(audio, text):
    """A clip cut to its own text's length (2026-11-11: a short word made in a batch with a long sentence got
    the sentence's length, and the model filled it with made-up speech: ಮಳೆ said as something else)."""
    cap = int(max_tokens(text) / FRAME_RATE * SAMPLE_RATE)
    if audio.size > cap:
        audio = audio[:cap].copy()
        fade = min(int(0.04 * SAMPLE_RATE), cap)
        audio[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=audio.dtype)
    # A letter (up to 3 characters): said once (2026-11-12).
    if len(text) <= 3:
        audio = first_burst(audio, SAMPLE_RATE)
    return audio


def _worker():
    while True:
        batch = [_get()]
        deadline = time.time() + BATCH_WAIT
        while len(batch) < BATCH_MAX:
            left = deadline - time.time()
            if left <= 0:
                break
            try:
                batch.append(_get(timeout=left))
            except queue.Empty:
                break
        try:
            audios = _generate(batch)
        except Exception as e:  # noqa: BLE001 — every waiting request must be answered
            print("batch failed:", e, flush=True)
            audios = [None] * len(batch)
        for job, audio in zip(batch, audios):
            ok = audio is not None and audio.size >= SAMPLE_RATE * 0.25
            # The model samples, so now and then a clip comes out silent: tried again, up to three times.
            if not ok and job["tries"] < 3:
                job["tries"] += 1
                _put(job)
                continue
            job["audio"] = audio if ok else None
            job["done"].set()


threading.Thread(target=_worker, daemon=True).start()


@app.post("/tts")
def tts(req: Req, authorization: str = Header(default="")):
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(401, "bad token")
    text = (req.text or "").strip()
    lang = (req.lang or "").lower().replace("_", "-").split("-")[0]
    if not text:
        raise HTTPException(400, "text is required")
    if len(text) > MAX_CHARS:
        raise HTTPException(413, f"text longer than {MAX_CHARS} characters")
    if lang not in SPEAKERS:
        raise HTTPException(422, f"language '{lang}' is not supported")

    short = len(text) <= 3
    # A full stop at the end helps the model end there.
    spoken = text if text[-1] in ".?!।॥" else text + "."
    job = {"text": text, "spoken": spoken, "lang": lang, "voice": req.voice, "slow": req.slow or short,
           "tries": 1, "done": threading.Event(), "audio": None,
           "style": req.style or "", "priority": 1 if req.priority else 0}
    _put(job)
    job["done"].wait()
    audio = job["audio"]
    if audio is None:
        raise HTTPException(500, "no speech was made")
    buf = io.BytesIO()
    sf.write(buf, audio, SAMPLE_RATE, format="WAV", subtype="PCM_16")
    return Response(buf.getvalue(), media_type="audio/wav")
