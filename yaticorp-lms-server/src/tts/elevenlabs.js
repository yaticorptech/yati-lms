/**
 * ElevenLabs (2026-12-28): a paid voice API, not a service of ours. A language is read by it only where it is named
 * for that language (TTS_ENGINE_MAP=kn=elevenlabs,parler) or a script asks for it by name: it bills by the character,
 * so nothing reaches it by default. Off until the key is in .env:
 *
 *   ELEVENLABS_API_KEY     the account's API key (Text to Speech: access is all it needs)
 *   ELEVENLABS_MODEL       the model, default eleven_v3 — the Indian languages are only in v3 and later
 *   ELEVENLABS_VOICE_F     the woman's voice id      ELEVENLABS_VOICE_M   the man's
 *   ELEVENLABS_VOICE_<LANG>_F / _M                   a voice for one language, e.g. ELEVENLABS_VOICE_KN_F
 *
 * It is asked for raw 24 kHz speech, which is wrapped as the WAV every other engine's clip is.
 */
const axios = require('axios');
const { writeWav } = require('./tidy');

const API = 'https://api.elevenlabs.io';
const RATE = 24000;
const key = () => String(process.env.ELEVENLABS_API_KEY || '').trim();
const model = () => process.env.ELEVENLABS_MODEL || 'eleven_v3';
// The account's ready-made voices (Sarah, George) unless others are named.
const DEFAULT = { f: 'EXAVITQu4vr4xnSDxMaL', m: 'JBFqnCBsd6RMkjVDRZzb' };
const voiceOf = (lang, voice) => {
    const v = voice === 'm' ? 'M' : 'F';
    return process.env[`ELEVENLABS_VOICE_${String(lang || '').toUpperCase()}_${v}`] || process.env[`ELEVENLABS_VOICE_${v}`] || DEFAULT[v.toLowerCase()];
};
const on = () => !!key();

/** What ElevenLabs said was wrong, in one line (its errors come as JSON in the body). */
const why = (e) => {
    try { const d = JSON.parse(Buffer.from(e.response.data).toString('utf8')).detail; return d?.message || d?.status || JSON.stringify(d); } catch { return e.message; }
};

/** The clip's speech as a WAV. `clip`: { text, lang, voice }, `text` what is to be said. */
const speak = async ({ text, lang, voice }) => {
    if (!on()) throw Object.assign(new Error('ELEVENLABS_API_KEY is not set.'), { code: 'TTS_OFF' });
    const ask = (body) => axios.post(`${API}/v1/text-to-speech/${voiceOf(lang, voice)}?output_format=pcm_${RATE}`, body, {
        responseType: 'arraybuffer',
        timeout: Number(process.env.ELEVENLABS_TIMEOUT_MS) || 120000,
        headers: { 'xi-api-key': key(), 'Content-Type': 'application/json' }
    });
    const body = { text, model_id: model(), language_code: lang };
    let r;
    try { r = await ask(body); } catch (e) {
        // A model that takes no language code is asked again without one; anything else is the caller's to hear of.
        if (e.response?.status === 400 && /language/i.test(why(e))) {
            try { r = await ask({ text, model_id: model() }); } catch (e2) { throw Object.assign(new Error(`ElevenLabs: ${why(e2)}`), { code: 'TTS_ELEVENLABS', status: e2.response?.status }); }
        } else throw Object.assign(new Error(`ElevenLabs: ${why(e)}`), { code: 'TTS_ELEVENLABS', status: e.response?.status });
    }
    const raw = Buffer.from(r.data);
    const n = Math.floor(raw.length / 2) * 2;
    const data = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + n));
    return writeWav({ rate: RATE, channels: 1, data });
};

module.exports = { on, speak, model, voiceOf };
