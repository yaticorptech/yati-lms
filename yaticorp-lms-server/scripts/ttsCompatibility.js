/**
 * The voice engines' compatibility report (2026-12-22): for every language the Language Learning section has, each
 * engine that lists it is asked for one real sentence, and the answer is checked to be speech — a WAV with sound in
 * it, long enough for the sentence. Nothing is marked as working unless audio was made in this run.
 *
 *   node scripts/ttsCompatibility.js            every language, written to docs/tts-compatibility.md
 *   node scripts/ttsCompatibility.js kn ta      only these (printed, the file is not written)
 *
 * The engines are asked directly (not through the clips kept on disk), at the addresses in .env: INDIC_TTS_URL and
 * KOKORO_TTS_URL. Parler takes a minute or more a sentence on a CPU.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });
const fs = require('fs');
const path = require('path');
const axios = require('axios');
const engines = require('../src/tts/engines');
const { readWav } = require('../src/tts/tidy');

// The section's languages (yaticorp-lms-student/src/linguistic/meta.js LANGS), each with a sentence in its own script.
const LANGS = [
    ['kn', 'Kannada', 'ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಿ?'],
    ['hi', 'Hindi', 'नमस्ते, आप कैसे हैं?'],
    ['ta', 'Tamil', 'வணக்கம், நீங்கள் எப்படி இருக்கிறீர்கள்?'],
    ['te', 'Telugu', 'నమస్కారం, మీరు ఎలా ఉన్నారు?'],
    ['ml', 'Malayalam', 'നമസ്കാരം, സുഖമാണോ?'],
    ['mr', 'Marathi', 'नमस्कार, तुम्ही कसे आहात?'],
    ['bn', 'Bengali', 'নমস্কার, আপনি কেমন আছেন?'],
    ['gu', 'Gujarati', 'નમસ્તે, તમે કેમ છો?'],
    ['pa', 'Punjabi', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?'],
    ['or', 'Odia', 'ନମସ୍କାର, ଆପଣ କେମିତି ଅଛନ୍ତି?'],
    ['ur', 'Urdu', 'السلام علیکم، آپ کیسے ہیں؟'],
    ['en', 'English', 'Hello, how are you today?'],
    ['es', 'Spanish', 'Hola, ¿cómo estás hoy?'],
    ['fr', 'French', 'Bonjour, comment allez-vous ?'],
    ['de', 'German', 'Guten Morgen, wie geht es dir?'],
    ['pt', 'Portuguese', 'Olá, como você está hoje?'],
    ['ru', 'Russian', 'Здравствуйте, как дела?'],
    ['ar', 'Arabic', 'مرحبا، كيف حالك؟'],
    ['zh', 'Chinese', '你好，你今天好吗？'],
    ['ja', 'Japanese', 'こんにちは、お元気ですか。'],
    ['ko', 'Korean', '안녕하세요, 잘 지내세요?']
];
const NAMES = { kokoro: 'Kokoro', parler: 'Indic Parler-TTS' };

/** Whether the answer is speech: a 16-bit WAV, at least 0.5 s long, with sound in it. → { ok, seconds, why } */
const speechIn = (buf) => {
    const wav = readWav(buf);
    if (!wav) return { ok: false, why: 'not a WAV' };
    const n = wav.data.length / wav.channels;
    const seconds = n / wav.rate;
    let sum = 0;
    for (let i = 0; i < wav.data.length; i += 1) sum += (wav.data[i] / 32768) ** 2;
    const rms = Math.sqrt(sum / Math.max(1, wav.data.length));
    if (seconds < 0.5) return { ok: false, seconds, why: `only ${seconds.toFixed(2)} s` };
    if (rms < 0.005) return { ok: false, seconds, why: 'silent' };
    return { ok: true, seconds, rms };
};

/** One engine asked for one sentence. → { status, note } */
const ask = async (engine, lang, text) => {
    if (!engines.ENGINES[engine].languages.includes(lang)) return { status: 'Not Supported' };
    const at = engines.endpointOf(engine);
    if (!at.on) return { status: 'Not Tested', note: 'engine not set up' };
    const started = Date.now();
    try {
        const r = await axios.post(at.url, { text, lang, voice: 'f' }, { responseType: 'arraybuffer', timeout: 1800000, headers: at.token ? { Authorization: `Bearer ${at.token}` } : {} });
        const heard = speechIn(Buffer.from(r.data));
        const took = ((Date.now() - started) / 1000).toFixed(0);
        return heard.ok ? { status: 'Verified Supported', note: `${heard.seconds.toFixed(1)} s of audio in ${took} s` } : { status: 'Not Tested', note: `generation failed: ${heard.why}` };
    } catch (e) {
        return { status: 'Not Tested', note: `generation failed: ${e.response?.status || e.code || e.message}` };
    }
};

(async () => {
    const only = process.argv.slice(2).map((a) => a.toLowerCase());
    const rows = [];
    for (const [code, name, text] of LANGS.filter(([c]) => !only.length || only.includes(c))) {
        const got = {};
        for (const engine of Object.keys(NAMES)) got[engine] = await ask(engine, code, text);
        const working = engines.orderFor(code).filter((e) => got[e].status === 'Verified Supported');
        const row = {
            code, name, got,
            first: working[0] ? NAMES[working[0]] : 'Device voice',
            then: working[0] ? [...working.slice(1).map((e) => NAMES[e]), 'Device voice'].join(', then ') : 'none (the device voice is all there is)'
        };
        rows.push(row);
        console.log(`${code}  kokoro: ${got.kokoro.status}${got.kokoro.note ? ` (${got.kokoro.note})` : ''}  |  parler: ${got.parler.status}${got.parler.note ? ` (${got.parler.note})` : ''}  →  ${row.first}`);
    }
    if (only.length) return;
    const cell = (g) => `${g.status}${g.note ? ` (${g.note})` : ''}`;
    const md = [
        '# Voice engines: language compatibility',
        '',
        `Made by \`scripts/ttsCompatibility.js\` on ${new Date().toISOString().slice(0, 10)}. Each "Verified Supported" is one real sentence generated by that engine in this run and checked to be speech (a WAV with sound, long enough). "Not Supported": the model does not list the language. "Not Tested": no audio was made in this run, with the reason.`,
        '',
        'The order comes from `src/tts/engines.js` (and `TTS_ENGINE_MAP` in `.env`).',
        '',
        '| Language | Kokoro | Indic Parler-TTS | Default Engine | Fallback |',
        '|---|---|---|---|---|',
        ...rows.map((r) => `| ${r.name} (${r.code}) | ${cell(r.got.kokoro)} | ${cell(r.got.parler)} | ${r.first} | ${r.then} |`),
        ''
    ].join('\n');
    const out = path.join(__dirname, '..', 'docs', 'tts-compatibility.md');
    fs.writeFileSync(out, md);
    console.log(`\nWritten: ${out}`);
})();
