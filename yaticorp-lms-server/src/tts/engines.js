/**
 * The voice engines and which language each reads (2026-12-22) — the one place to change it.
 *
 *   kokoro   Kokoro-82M, the official `kokoro` package (yaticorp-lms-tts/kokoro_engine.py). Quick, on a CPU too.
 *   parler   AI4Bharat's Indic Parler-TTS (yaticorp-lms-tts/app.py). The Indian languages; slow without a GPU.
 *   piper    Piper's voices (yaticorp-lms-tts/piper_engine.py, 2026-12-23). German, Russian and Arabic, which neither
 *            of the others reads; quick on a CPU. (No Korean voice: Korean stays with the device's own.)
 *
 * Each engine lists only the languages its own model card lists. ORDER is who reads a language first and who is
 * tried next when that fails; a language in no engine's list is read by the device's own voice, in the app.
 *
 * Changed without touching the code, in .env:
 *   TTS_ENGINE_MAP=hi=kokoro,parler;en=parler      a language's engines, in order (an empty list: the device's voice)
 *   KOKORO_TTS_URL=http://…                        Kokoro on a machine of its own (else it is asked at INDIC_TTS_URL)
 *   KOKORO_TTS=off                                 Kokoro not used at all
 *   PIPER_TTS_URL=http://…  PIPER_TTS=off          the same two for Piper
 *   MELO_TTS_URL=http://…                          MeloTTS (Korean): a service of its own, off until this is set
 */
const trim = (u) => String(u || '').replace(/\/+$/, '');
const base = (lang) => String(lang || '').toLowerCase().replace('_', '-').split('-')[0];

const ENGINES = {
    kokoro: {
        // The model card's languages: American and British English, Spanish, French, Hindi, Italian, Japanese,
        // Brazilian Portuguese, Mandarin Chinese.
        languages: ['en', 'es', 'fr', 'hi', 'it', 'ja', 'pt', 'zh'],
        path: '/kokoro',
        health: '/kokoro/health',
        input: 'Plain text in the language\'s own script. Kokoro makes its own phonemes from it (misaki), so nothing is phonemised twice.',
        phonemizer: 'misaki, inside Kokoro',
        url: () => (process.env.KOKORO_TTS === 'off' ? '' : trim(process.env.KOKORO_TTS_URL || process.env.INDIC_TTS_URL)),
        token: () => process.env.KOKORO_TTS_TOKEN || process.env.INDIC_TTS_TOKEN || '',
        // A sentence takes seconds; a call that hangs is given up on, and the next engine is tried.
        timeout: () => Number(process.env.KOKORO_TIMEOUT_MS) || 120000
    },
    piper: {
        // The languages given a Piper voice in piper_engine.py (LANGS).
        languages: ['ar', 'de', 'ru'],
        path: '/piper',
        health: '/piper/health',
        input: 'Plain text in the language\'s own script. Piper makes its own phonemes from it (espeak-ng; Arabic vowelled first).',
        phonemizer: 'espeak-ng, inside Piper',
        url: () => (process.env.PIPER_TTS === 'off' ? '' : trim(process.env.PIPER_TTS_URL || process.env.INDIC_TTS_URL)),
        token: () => process.env.PIPER_TTS_TOKEN || process.env.INDIC_TTS_TOKEN || '',
        timeout: () => Number(process.env.PIPER_TIMEOUT_MS) || 120000
    },
    melo: {
        // MeloTTS (yaticorp-lms-tts/melo_engine.py, 2026-12-24): Korean, which none of the others reads. A service of
        // its own, so it is on only where MELO_TTS_URL is set.
        languages: ['ko'],
        path: '/melo',
        health: '/melo/health',
        input: 'Plain text in Hangul. MeloTTS makes its own phonemes from it (g2pkk).',
        phonemizer: 'g2pkk, inside MeloTTS',
        url: () => (process.env.MELO_TTS === 'off' ? '' : trim(process.env.MELO_TTS_URL)),
        token: () => process.env.MELO_TTS_TOKEN || process.env.INDIC_TTS_TOKEN || '',
        timeout: () => Number(process.env.MELO_TIMEOUT_MS) || 300000
    },
    elevenlabs: {
        // ElevenLabs' API (elevenlabs.js, 2026-12-28): paid by the character, so it is in no language's ORDER — it
        // reads a language only where TTS_ENGINE_MAP names it, or a script asks for it. Its v3 model's languages
        // among ours (Tulu is not one of them).
        languages: ['ar', 'bn', 'de', 'en', 'es', 'fr', 'gu', 'hi', 'ja', 'kn', 'ko', 'ml', 'mr', 'or', 'pa', 'pt', 'ru', 'ta', 'te', 'ur', 'zh'],
        external: true,
        path: '',
        health: '',
        input: 'Plain text in the language\'s own script; the language is named with it.',
        phonemizer: 'inside ElevenLabs',
        url: () => (process.env.ELEVENLABS_TTS === 'off' || !String(process.env.ELEVENLABS_API_KEY || '').trim() ? '' : 'https://api.elevenlabs.io'),
        token: () => '',
        timeout: () => Number(process.env.ELEVENLABS_TIMEOUT_MS) || 120000
    },
    parler: {
        get languages() { return require('./store').LANGUAGES; },
        path: '/tts',
        health: '/health',
        input: 'Plain text in the language\'s own script, as the model card asks; the speaker is named in a description. It takes no phonemes or IPA.',
        phonemizer: 'none: the model reads the script',
        url: () => trim(process.env.INDIC_TTS_URL),
        token: () => process.env.INDIC_TTS_TOKEN || '',
        // 30 min: a long sentence can take over 10 on a CPU (store.js make).
        timeout: () => (process.env.TTS_TIMEOUT_MS != null ? Number(process.env.TTS_TIMEOUT_MS) : 1800000)
    }
};

// Who reads what, first to last. English and Hindi: Kokoro, then Parler (2026-12-22, the owner: "for Hindi use
// Kokoro"). A language not named here is read by every engine that lists it, Parler first.
const ORDER = {
    en: ['kokoro', 'parler'],
    hi: ['kokoro', 'parler'],
    es: ['kokoro'],
    fr: ['kokoro'],
    it: ['kokoro'],
    pt: ['kokoro'],
    ja: ['kokoro'],
    zh: ['kokoro'],
    de: ['piper'],
    ru: ['piper'],
    ar: ['piper'],
    ko: ['melo']
};

/** TTS_ENGINE_MAP as { lang: [engines] }; anything it names that does not exist is left out. */
const fromEnv = () => {
    const out = {};
    for (const part of String(process.env.TTS_ENGINE_MAP || '').split(';')) {
        const [l, list] = part.split('=');
        if (!l || list == null || !l.trim()) continue;
        out[base(l.trim())] = list.split(',').map((e) => e.trim().toLowerCase()).filter((e) => ENGINES[e]);
    }
    return out;
};

/** The engines that read `lang`, in order — only ones whose model lists it. */
const orderFor = (lang) => {
    const l = base(lang);
    const env = fromEnv();
    const order = env[l] || ORDER[l] || ['parler', 'kokoro'];
    return order.filter((e, i) => ENGINES[e] && ENGINES[e].languages.includes(l) && order.indexOf(e) === i);
};
/** Whether the engine's service is set up on this server. */
const on = (engine) => !!ENGINES[engine]?.url();
/** Every language some engine reads. */
const languages = () => [...new Set(Object.values(ENGINES).flatMap((e) => e.languages))].filter((l) => orderFor(l).length).sort();
/** Where and how the engine is asked for a clip. */
const endpointOf = (engine) => {
    const e = ENGINES[engine] || ENGINES.parler;
    return { url: `${e.url()}${e.path}`, token: e.token(), timeout: e.timeout(), on: !!e.url() };
};

/*
 * Each engine's voices, by language: [woman's, man's] — as the voice service has them (kokoro_engine.py LANGS, app.py
 * SPEAKERS, piper_engine.py LANGS). For the capability report; the service itself picks the voice.
 */
const VOICES = {
    kokoro: { en: ['af_heart', 'am_michael'], hi: ['hf_alpha', 'hm_omega'], es: ['ef_dora', 'em_alex'], fr: ['ff_siwis', 'ff_siwis'], it: ['if_sara', 'im_nicola'], pt: ['pf_dora', 'pm_alex'], ja: ['jf_alpha', 'jm_kumo'], zh: ['zf_xiaoxiao', 'zm_yunxi'] },
    parler: { as: ['Sita', 'Amit'], bn: ['Aditi', 'Arjun'], brx: ['Maya', 'Bikram'], doi: ['Karan', 'Karan'], en: ['Mary', 'Thoma'], gu: ['Neha', 'Yash'], hi: ['Divya', 'Rohit'], kn: ['Anu', 'Suresh'], ml: ['Anjali', 'Harish'], mni: ['Ranjit', 'Laishram'], mr: ['Sunita', 'Sanjay'], ne: ['Amrita', 'Amrita'], or: ['Debjani', 'Manas'], pa: ['Gurpreet', 'Divjot'], sa: ['Aryan', 'Aryan'], ta: ['Jaya', 'Jaya'], te: ['Lalitha', 'Prakash'] },
    melo: { ko: ['KR', 'KR'] },
    piper: { de: ['de_DE-kerstin-low', 'de_DE-thorsten-medium'], ru: ['ru_RU-irina-medium', 'ru_RU-denis-medium'], ar: ['ar_JO-kareem-medium', 'ar_JO-kareem-medium'] }
};
const voicesOf = (engine, lang) => VOICES[engine]?.[base(lang)] || null;

/*
 * What each engine's running service says it reads (its /health), asked at most every five minutes. A language the
 * list above gives an engine but the running service does not offer (a package missing there, a language switched
 * off) is not sent to it: router.js asks `serves` before a clip is made. A service that does not answer is not
 * ruled out here — the clip's own request then fails and the next engine is tried.
 */
const axios = require('axios');
const seen = new Map(); // engine → { at, languages | null }
const HEALTH_MS = 5 * 60 * 1000;
const live = async (engine) => {
    const e = ENGINES[engine];
    if (!e || !e.url() || e.external) return null; // an outside API has no health page of ours to ask
    const had = seen.get(engine);
    if (had && Date.now() - had.at < HEALTH_MS) return had.languages;
    let languages = null;
    try {
        const r = await axios.get(`${e.url()}${e.health}`, { timeout: 4000, headers: e.token() ? { Authorization: `Bearer ${e.token()}` } : {} });
        if (Array.isArray(r.data?.languages)) languages = r.data.languages.map(base);
    } catch { /* not answering: unknown */ }
    seen.set(engine, { at: Date.now(), languages });
    return languages;
};
/** Whether `engine`'s running service offers `lang`: true, false, or true when it could not be asked. */
const serves = async (engine, lang) => { const list = await live(engine); return !list || list.includes(base(lang)); };
const forget = () => seen.clear();

module.exports = { ENGINES, ORDER, VOICES, orderFor, on, languages, endpointOf, base, voicesOf, live, serves, forget };
