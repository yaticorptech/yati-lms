# Multilingo audio: how a clip is made, and how to check it sounds right

Added 2026-12-23. The code is in `src/tts/`; the voice engines are in `yaticorp-lms-tts/`.

## The pipeline

| Stage | File | What it does |
| --- | --- | --- |
| Text processing | `textProcess.js` | Writes out numbers, money, dates, times and English titles in the clip's own language (Uccharan). Decides the content type (letter, word, sentence, paragraph). Cuts long text between sentences only. |
| Pronunciation dictionary | `pronunciation.js` | Replaces a word an engine says wrongly with an approved respelling, for that engine. The lesson's text is not changed. |
| IPA reference | `textProcess.js` (`ipa`) | Shows the intended sounds to an administrator. It is never sent to an engine. |
| Router | `router.js`, `engines.js` | Picks the language's engine, checks the running service offers that language, tries the next engine on failure. |
| Engines | `yaticorp-lms-tts/` | Kokoro, Indic Parler-TTS, Piper. Each is given plain text in the language's script and does its own phonemising. |
| Validation | `validate.js` | Refuses a clip that is not a playable WAV, is silent, too short or far too long. A refused clip is never stored. |
| Storage and cache | `store.js`, `r2.js` | Keeps each clip on disk and in Cloudflare R2, under a key made from language, voice, style, engine, the text and what is said. |

A clip's key changes only when what is said changes, so clips made before this pipeline are still used.

## Settings (server `.env`)

| Setting | For |
| --- | --- |
| `INDIC_TTS_URL`, `INDIC_TTS_TOKEN` | The voice service (Parler; also Kokoro and Piper unless they have their own address) |
| `KOKORO_TTS_URL`, `PIPER_TTS_URL` | An engine on a machine of its own |
| `KOKORO_TTS=off`, `PIPER_TTS=off` | Switch an engine off |
| `TTS_ENGINE_MAP` | A language's engines in order, e.g. `hi=parler,kokoro` |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2. All four, or storage is off. Server only: never in the student or admin app. |

Student app: `VITE_DEVICE_FALLBACK=off` stops the device's own voice reading a text the recorded voices could not make; the speaker then shows an error and is tapped again.

## Cloudflare R2

1. In the Cloudflare dashboard open **R2** and create a bucket (for example `yati-audio`). Leave it private: the server reads and writes it, students get clips through `/api/tts`.
2. **R2 → Manage API tokens → Create API token**, permission **Object Read & Write**, limited to that bucket.
3. Put the account ID, the token's access key ID and secret, and the bucket name in the server's `.env` (the four `R2_` settings) and on the host (Railway/Vercel variables).
4. Restart the server. Its log says `[tts] R2 storage on and reachable`, or why not.

## Making every clip ahead

```
node scripts/makeIndicAudio.js --dry               # count what is left
node scripts/makeIndicAudio.js --courses kn        # one course
node scripts/makeIndicAudio.js --langs de,ru,ar    # only those languages' clips
```

It skips clips already made, so it can be stopped and run again.

## Fixing a word (administrators)

Admin app → **Multilingo** → **Pronunciation dictionary**. Choose the language, write the word as it appears in lessons, and write how it should be said in the same script. "How is it read now?" shows the IPA reference and what each engine is given. The word's clips are made again the next time they are asked for.

Routes: `/api/tts/admin/pronunciations` (list, add, edit, remove, preview), `/api/tts/admin/capabilities`, `/api/tts/admin/reviews/:lang`.

## Native-speaker review

No program can tell whether a word is pronounced correctly. Each language is "Not reviewed" until a person who speaks it has listened.

For each language, the reviewer opens Multilingo as a student in that language and listens to:

1. The letters page: every letter.
2. Ten everyday words and five long or difficult ones.
3. Five sentences, including a question and an exclamation.
4. One conversation, both speakers.
5. One short story and one long one, start to finish.
6. Any lesson with numbers, prices or dates.

For anything wrong they note the exact text and what was heard. An administrator then adds a correction in the dictionary, listens again, and sets the language to **Approved** or **Has issues** in **Voices by language**. If a whole language sounds wrong in an engine, change its engine with `TTS_ENGINE_MAP` rather than correcting word by word.

## Limits

- Corrections are respellings. Sending phonemes or IPA to an engine is not done: none of the three takes them as served here.
- Korean has no recorded voice: the device's voice reads it.
- Parler has one woman's and one man's voice a language (Tamil one voice), so a conversation has at most two distinct voices there.
- Parler reads about half a minute at a time, so a single sentence longer than about 240 characters is cut short. Paragraphs are read sentence by sentence and joined.
