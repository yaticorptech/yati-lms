# yaticorp-lms-tts — Indic Parler-TTS

Multilingual speech for the Linguistic section, using AI4Bharat's open-source
[Indic Parler-TTS](https://huggingface.co/ai4bharat/indic-parler-tts) (Apache-2.0).
It covers Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati,
Punjabi, Odia, Urdu, Assamese, Nepali, Sanskrit, English and more.

## Run

```bash
python3 -m venv .venv
# The macOS venv ships pip 21, which cannot resolve parler-tts: upgrade it first.
.venv/bin/python -m pip install --upgrade pip
# One dependency (audiotools) is cloned from git and needs no LFS files. The GIT_CONFIG_* lines
# switch the LFS filter off for this clone, so it works even when git-lfs is not installed.
GIT_LFS_SKIP_SMUDGE=1 GIT_CONFIG_COUNT=2 \
  GIT_CONFIG_KEY_0=filter.lfs.process GIT_CONFIG_VALUE_0= \
  GIT_CONFIG_KEY_1=filter.lfs.required GIT_CONFIG_VALUE_1=false \
  .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app:app --host 127.0.0.1 --port 8008
```

The first start downloads the model (about 3.7 GB) into `~/.cache/huggingface`.
A GPU is strongly recommended. On CPU a short sentence takes several seconds.
The LMS server caches every clip, so each sentence is only generated once.

Docker (GPU): `docker build -t lms-tts . && docker run --gpus all -p 8008:8008 -v hf:/models lms-tts`

## Wire it to the LMS server

In `yaticorp-lms-server/.env`:

```
INDIC_TTS_URL=http://127.0.0.1:8008
# optional shared secret (set TTS_TOKEN to the same value here)
INDIC_TTS_TOKEN=
```

Test: `curl -s -X POST localhost:8008/tts -H 'content-type: application/json' -d '{"text":"ನಮಸ್ಕಾರ","lang":"kn"}' -o out.wav`

## Piper (2026-12-23)

The same service also runs [Piper](https://github.com/rhasspy/piper) (MIT, `piper-tts==1.2.0`) in `piper_engine.py`:
`POST /piper { text, lang, voice }` and `GET /piper/health`. It reads **German, Russian and Arabic**, which neither
of the other two reads (Piper has no Korean voice). A voice (20–65 MB) is fetched from
[rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) the first time its language is asked for.
Arabic has one voice, a man's.

Piper by itself, with nothing else loaded (quick on a CPU):

```bash
.venv311/bin/pip install piper-tts==1.2.0 numpy==1.26.4 soundfile==0.12.1 fastapi==0.115.6 "uvicorn[standard]==0.32.1" huggingface_hub
.venv311/bin/uvicorn piper_engine:app --host 127.0.0.1 --port 8010
```

and in `yaticorp-lms-server/.env`: `PIPER_TTS_URL=http://127.0.0.1:8010`.

Test: `curl -s -X POST localhost:8010/piper -H 'content-type: application/json' -d '{"text":"Guten Morgen","lang":"de"}' -o out.wav`

## Kokoro (2026-12-22)

The same service also runs [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) with its official
`kokoro` package, in `kokoro_engine.py`: `POST /kokoro { text, lang, voice }` and `GET /kokoro/health`. It reads
English, Hindi, Spanish, French, Portuguese, Italian, Japanese and Chinese (all checked with real audio on 2026-12-22); the LMS server decides
which engine reads which language (`yaticorp-lms-server/src/tts/engines.js`).

Kokoro needs **Python 3.10–3.12** (the Docker image has 3.11). On Python 3.9 it is left out and the service is
Indic Parler-TTS alone, as before.

Kokoro by itself, with no Parler loaded (about 1.5 GB of memory, quick on a CPU):

```bash
python3.11 -m venv .venv311
.venv311/bin/pip install torch==2.2.2 numpy==1.26.4 transformers==4.46.1 kokoro==0.9.4 "misaki[ja,zh]==0.9.4" soundfile==0.12.1 fastapi==0.115.6 "uvicorn[standard]==0.32.1"
.venv311/bin/python -m unidic download   # Japanese only, once
.venv311/bin/uvicorn kokoro_engine:app --host 127.0.0.1 --port 8009
```

and in `yaticorp-lms-server/.env`: `KOKORO_TTS_URL=http://127.0.0.1:8009`.

Test: `curl -s -X POST localhost:8009/kokoro -H 'content-type: application/json' -d '{"text":"नमस्ते","lang":"hi"}' -o out.wav`
