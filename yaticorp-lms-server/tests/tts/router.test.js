/**
 * Which voice engine reads which language (src/tts/engines.js, router.js, 2026-12-22). No voice service is asked
 * here: the order, the .env override, and the keys clips are kept under.
 */
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.INDIC_TTS_CACHE = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-router-'));
for (const k of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'TTS_ENGINE_MAP', 'KOKORO_TTS', 'KOKORO_TTS_URL', 'PIPER_TTS', 'PIPER_TTS_URL', 'MELO_TTS', 'MELO_TTS_URL', 'INDIC_TTS_URL']) delete process.env[k];
const engines = require('../../src/tts/engines');
const store = require('../../src/tts/store');
const voices = require('../../src/tts/router');

test('English and Hindi are Kokoro first, then Parler; the Indian languages are Parler', () => {
    assert.deepStrictEqual(engines.orderFor('en-IN'), ['kokoro', 'parler']);
    assert.deepStrictEqual(engines.orderFor('hi'), ['kokoro', 'parler']);
    for (const l of ['kn', 'ta', 'te', 'ml', 'mr', 'bn', 'gu', 'pa', 'or', 'ur']) assert.deepStrictEqual(engines.orderFor(l), ['parler'], l);
    for (const l of ['es', 'fr', 'pt', 'ja', 'zh']) assert.deepStrictEqual(engines.orderFor(l), ['kokoro'], l);
});

test('a language no model lists has no engine: the device reads it', () => {
    // German, Russian and Arabic have Piper since 2026-12-23, Korean MeloTTS since 2026-12-24; Turkish and the like none.
    for (const l of ['tr', 'nl', 'sw']) {
        assert.deepStrictEqual(engines.orderFor(l), [], l);
        assert.strictEqual(voices.clean('text', l).code, 'TTS_LANG');
    }
});

test('TTS_ENGINE_MAP changes the order, and cannot give a language to an engine that does not list it', () => {
    process.env.TTS_ENGINE_MAP = 'hi=parler,kokoro; en=parler; kn=kokoro,parler; es=';
    try {
        assert.deepStrictEqual(engines.orderFor('hi'), ['parler', 'kokoro']);
        assert.deepStrictEqual(engines.orderFor('en'), ['parler']);
        assert.deepStrictEqual(engines.orderFor('kn'), ['parler']);
        assert.deepStrictEqual(engines.orderFor('es'), []);
    } finally { delete process.env.TTS_ENGINE_MAP; }
});

test('German, Russian and Arabic are Piper; Korean is MeloTTS, on only where its own service is set', () => {
    for (const l of ['de', 'ru-RU', 'ar']) assert.deepStrictEqual(engines.orderFor(l), ['piper'], l);
    assert.deepStrictEqual(engines.orderFor('ko-KR'), ['melo']);
    assert.strictEqual(engines.on('melo'), false);
    process.env.MELO_TTS_URL = 'http://melo.test/';
    try { assert.strictEqual(engines.endpointOf('melo').url, 'http://melo.test/melo'); assert.deepStrictEqual(voices.table().ko, ['melo']); } finally { delete process.env.MELO_TTS_URL; }
    assert.strictEqual(engines.endpointOf('piper').on, false);
    process.env.INDIC_TTS_URL = 'http://voice.test';
    try {
        assert.strictEqual(engines.endpointOf('piper').url, 'http://voice.test/piper');
        assert.deepStrictEqual(voices.table().de, ['piper']);
        process.env.PIPER_TTS = 'off';
        assert.strictEqual(voices.table().de, undefined);
        assert.deepStrictEqual(voices.table().hi, ['kokoro', 'parler']);
    } finally { delete process.env.INDIC_TTS_URL; delete process.env.PIPER_TTS; }
    const clip = voices.clean('Guten Morgen', 'de', 'f');
    assert.strictEqual(clip.error, undefined);
    assert.notStrictEqual(store.keyOf(voices.variants(clip)[0]), store.keyOf(clip));
});

test("Parler's clips keep the key they always had; Kokoro's have their own", () => {
    const clip = store.clean('नमस्ते', 'hi', 'f');
    const [kokoro, parler] = voices.variants(clip);
    assert.strictEqual(kokoro.engine, 'kokoro');
    assert.strictEqual(store.keyOf(parler), store.keyOf(clip));
    assert.notStrictEqual(store.keyOf(kokoro), store.keyOf(clip));
});

test('with no engine set up: off, and a clip already made is still found', async () => {
    assert.strictEqual(voices.on(), false);
    assert.deepStrictEqual(voices.table(), {});
    const clip = voices.clean('ನಮಸ್ಕಾರ', 'kn');
    assert.strictEqual(await voices.find(clip), null);
    await assert.rejects(voices.make(clip), { code: 'TTS_OFF' });
    fs.writeFileSync(store.fileOf(clip), Buffer.from('RIFF'));
    assert.deepStrictEqual(await voices.find(clip), { file: store.fileOf(clip), engine: 'parler' });
});

test('Kokoro switched off leaves Parler alone', () => {
    process.env.INDIC_TTS_URL = 'http://127.0.0.1:8008';
    try {
        assert.deepStrictEqual(voices.table().hi, ['kokoro', 'parler']);
        process.env.KOKORO_TTS = 'off';
        assert.deepStrictEqual(voices.table().hi, ['parler']);
        assert.strictEqual(voices.table().es, undefined);
    } finally { delete process.env.INDIC_TTS_URL; delete process.env.KOKORO_TTS; }
});
