/**
 * The pronunciation pipeline (2026-12-23): text processing (Uccharan), the pronunciation dictionary, what each
 * engine is given, the clip's key, audio validation, long-text chunking. No voice service, database or R2 is used.
 *
 * What these cannot check is whether a word SOUNDS right: that is a native speaker's review (docs/pronunciation.md).
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE = fs.mkdtempSync(path.join(os.tmpdir(), 'tts-pipeline-'));
process.env.INDIC_TTS_CACHE = CACHE;
for (const k of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'TTS_ENGINE_MAP', 'KOKORO_TTS', 'KOKORO_TTS_URL', 'PIPER_TTS', 'PIPER_TTS_URL', 'INDIC_TTS_URL']) delete process.env[k];

const store = require('../../src/tts/store');
const voices = require('../../src/tts/router');
const textProcess = require('../../src/tts/textProcess');
const dictionary = require('../../src/tts/pronunciation');
const { check } = require('../../src/tts/validate');
const { writeWav, readWav } = require('../../src/tts/tidy');

/** A WAV of `seconds` of a 220 Hz tone (or silence) at `rate`. */
const wav = (seconds, { rate = 22050, level = 8000 } = {}) => {
    const data = new Int16Array(Math.round(seconds * rate));
    for (let i = 0; i < data.length; i += 1) data[i] = Math.round(level * Math.sin((2 * Math.PI * 220 * i) / rate));
    return writeWav({ rate, channels: 1, data });
};

test.before(async () => { dictionary.setEntries([]); await textProcess.ready(); });
test.after(() => { fs.rmSync(CACHE, { recursive: true, force: true }); });

test('Uccharan is loaded', () => {
    assert.strictEqual(textProcess.status().on, true, textProcess.status().error);
    for (const l of ['en', 'hi', 'kn', 'ta', 'te', 'ml']) assert.ok(textProcess.supports(l), l);
});

test('numbers, money and dates are written out in the clip\'s own language', () => {
    assert.strictEqual(textProcess.process('I have 3 cats.', 'en').spoken, 'I have three cats.');
    assert.strictEqual(textProcess.process('मेरे पास 3 बिल्लियाँ हैं।', 'hi').spoken, 'मेरे पास तीन बिल्लियाँ हैं।');
    assert.strictEqual(textProcess.process('ನನ್ನ ಬಳಿ 3 ಬೆಕ್ಕುಗಳಿವೆ.', 'kn').spoken, 'ನನ್ನ ಬಳಿ ಮೂರು ಬೆಕ್ಕುಗಳಿವೆ.');
    assert.strictEqual(textProcess.process('என்னிடம் 3 பூனைகள் உள்ளன.', 'ta').spoken, 'என்னிடம் மூன்று பூனைகள் உள்ளன.');
    assert.strictEqual(textProcess.process('నా దగ్గర 3 పిల్లులు ఉన్నాయి.', 'te').spoken, 'నా దగ్గర మూడు పిల్లులు ఉన్నాయి.');
    assert.strictEqual(textProcess.process('എനിക്ക് 3 പൂച്ചകളുണ്ട്.', 'ml').spoken, 'എനിക്ക് മൂന്ന് പൂച്ചകളുണ്ട്.');
    assert.match(textProcess.process('Dr. Rao paid Rs. 250.', 'en').spoken, /^Doctor Rao paid two hundred fifty rupees\.$/);
    assert.strictEqual(textProcess.process('Ich habe 3 Katzen.', 'de').spoken, 'Ich habe drei Katzen.');
});

test('a text with nothing to write out is passed through letter for letter', () => {
    for (const [t, l] of [['Hello, how are you?', 'en'], ['ನಮಸ್ಕಾರ, ಹೇಗಿದ್ದೀರಿ?', 'kn'], ['വണക്കം!', 'ml'], ['ಅ', 'kn'], ['It’s “fine” — really…', 'en']]) {
        const p = textProcess.process(t, l);
        assert.strictEqual(p.spoken, t, t);
        assert.strictEqual(p.changed, false);
    }
});

test('the language is the one asked for, not guessed from the words', () => {
    // The same figure, read in whichever language the clip is in.
    assert.strictEqual(textProcess.process('ಬೆಲೆ 5', 'kn').spoken, 'ಬೆಲೆ ಐದು');
    assert.strictEqual(textProcess.process('कीमत 5', 'hi').spoken, 'कीमत पांच');
    assert.strictEqual(textProcess.process('விலை 5', 'ta').spoken, 'விலை ஐந்து');
    // English words inside a Kannada clip are left as they are written.
    assert.strictEqual(textProcess.process('ನನಗೆ computer ಬೇಕು.', 'kn').spoken, 'ನನಗೆ computer ಬೇಕು.');
});

test('content types: a letter, a word, a sentence, a paragraph', () => {
    assert.strictEqual(textProcess.typeOf('ಅ'), 'letter');
    assert.strictEqual(textProcess.typeOf('ಕ್ಷ'), 'letter');
    assert.strictEqual(textProcess.typeOf('ನಮಸ್ಕಾರ'), 'word');
    assert.strictEqual(textProcess.typeOf('How are you?'), 'sentence');
    assert.strictEqual(textProcess.typeOf('I am here. Where are you?'), 'paragraph');
});

test('the IPA reference is for people: it exists, and no engine is given it', () => {
    assert.match(textProcess.ipa('Hello, world.', 'en'), /həlˈoʊ/);
    assert.ok(textProcess.ipa('नमस्ते', 'hi'));
    const clip = voices.clean('Hello, world.', 'en', 'f');
    for (const v of voices.variants(clip)) assert.strictEqual(v.spoken, undefined, `${v.engine} is given the text itself`);
});

test('long text is cut between sentences only, never inside one', () => {
    const story = 'ಒಂದು ಊರಿನಲ್ಲಿ ಒಬ್ಬ ರೈತ ಇದ್ದನು. ಅವನಿಗೆ ಮೂರು ಮಕ್ಕಳು ಇದ್ದರು! ಅವರು ಯಾವಾಗಲೂ ಜಗಳವಾಡುತ್ತಿದ್ದರು? ಒಂದು ದಿನ ರೈತ ಅವರನ್ನು ಕರೆದನು।';
    const pieces = textProcess.chunks(story, 40);
    assert.ok(pieces.length >= 3);
    assert.strictEqual(pieces.join(' '), story);
    for (const p of pieces) assert.match(p, /[.!?।]$/u, `ends at a sentence end: ${p}`);
    assert.deepStrictEqual(textProcess.chunks('One short line.', 220), ['One short line.']);
    // A sentence longer than the limit is one piece: never cut inside.
    const long = `${'word '.repeat(80).trim()}.`;
    assert.deepStrictEqual(textProcess.chunks(long, 100), [long]);
});

test('a dictionary word is written as the engine is to say it; the text as written is untouched', () => {
    dictionary.setEntries([
        { lang: 'en', word: 'Bengaluru', say: 'Bengalooru', engines: { parler: 'Ben-ga-loo-roo' } },
        { lang: 'en', word: 'Dr.', say: 'Doctor' },
        { lang: 'kn', word: 'ಜ್ಞಾನ', say: 'ಗ್ನಾನ' },
        { lang: 'en', word: 'cat', say: 'kat', active: false }
    ]);
    try {
        assert.deepStrictEqual(dictionary.apply('I live in Bengaluru.', 'en', 'kokoro'), { text: 'I live in Bengalooru.', hits: ['Bengaluru'] });
        assert.strictEqual(dictionary.apply('I live in bengaluru.', 'en', 'parler').text, 'I live in Ben-ga-loo-roo.');
        // Whole words only, in any script; another language's entries are not used; a switched-off entry neither.
        assert.strictEqual(dictionary.apply('Bengaluruans', 'en', 'kokoro').text, 'Bengaluruans');
        assert.strictEqual(dictionary.apply('ಜ್ಞಾನ ಮತ್ತು ವಿಜ್ಞಾನ', 'kn', 'parler').text, 'ಗ್ನಾನ ಮತ್ತು ವಿಜ್ಞಾನ');
        assert.strictEqual(dictionary.apply('Bengaluru', 'hi', 'parler').text, 'Bengaluru');
        assert.strictEqual(dictionary.apply('a cat', 'en', 'kokoro').text, 'a cat');

        const clip = voices.clean('I live in Bengaluru.', 'en', 'f');
        const [kokoro, parler] = voices.variants(clip);
        assert.strictEqual(clip.text, 'I live in Bengaluru.');
        assert.strictEqual(kokoro.text, 'I live in Bengaluru.');
        assert.strictEqual(kokoro.spoken, 'I live in Bengalooru.');
        assert.strictEqual(parler.spoken, 'I live in Ben-ga-loo-roo.');
        // The dictionary first, then the numbers: both in one clip.
        assert.strictEqual(voices.prepare(voices.clean('Dr. Rao has 2 cats in Bengaluru.', 'en', 'f'), 'kokoro').spoken, 'Doctor Rao has two cats in Bengalooru.');
    } finally { dictionary.setEntries([]); }
});

test('a sound an engine cannot make as written has a correction in the code; an administrator\'s replaces it', () => {
    dictionary.setEntries([]);
    const letter = voices.clean('ଟ', 'or', 'f');
    assert.strictEqual(voices.variants(letter)[0].spoken, 'ଟ୍ଅ');
    // Only the letter alone: inside a word, and with a vowel sign, it is read as written.
    assert.strictEqual(voices.variants(voices.clean('ଟା', 'or', 'f'))[0].spoken, undefined);
    assert.strictEqual(voices.variants(voices.clean('ଟଙ୍କା', 'or', 'f'))[0].spoken, undefined);
    dictionary.setEntries([{ lang: 'or', word: 'ଟ', say: 'ଟଅ' }]);
    try { assert.strictEqual(voices.variants(letter)[0].spoken, 'ଟଅ'); } finally { dictionary.setEntries([]); }
});

test('the cache key: unchanged for text said as written, new when what is said changes', () => {
    const plain = voices.clean('ನಮಸ್ಕಾರ', 'kn', 'f');
    const [v] = voices.variants(plain);
    assert.strictEqual(store.keyOf(v), store.keyOf(plain), 'a clip made before the pipeline is still found');

    const three = voices.clean('ನನ್ನ ಬಳಿ 3 ಬೆಕ್ಕುಗಳಿವೆ.', 'kn', 'f');
    const [n] = voices.variants(three);
    assert.strictEqual(n.spoken, 'ನನ್ನ ಬಳಿ ಮೂರು ಬೆಕ್ಕುಗಳಿವೆ.');
    assert.notStrictEqual(store.keyOf(n), store.keyOf(three));

    const word = voices.clean('ಜ್ಞಾನ', 'kn', 'f');
    const before = store.keyOf(voices.variants(word)[0]);
    dictionary.setEntries([{ lang: 'kn', word: 'ಜ್ಞಾನ', say: 'ಗ್ನಾನ' }]);
    const first = store.keyOf(voices.variants(word)[0]);
    dictionary.setEntries([{ lang: 'kn', word: 'ಜ್ಞಾನ', say: 'ಗ್ಯಾನ' }]);
    const second = store.keyOf(voices.variants(word)[0]);
    dictionary.setEntries([]);
    assert.notStrictEqual(first, before, 'a new correction: a new clip');
    assert.notStrictEqual(second, first, 'the correction edited: a new clip again');
    assert.strictEqual(store.keyOf(voices.variants(word)[0]), before, 'the correction removed: the first clip again');
    // Voice, style, language and engine were in the key already.
    assert.notStrictEqual(store.keyOf(voices.clean('ನಮಸ್ಕಾರ', 'kn', 'm')), store.keyOf(plain));
    assert.notStrictEqual(store.keyOf(voices.clean('ನಮಸ್ಕಾರ', 'kn', 'f:mood-happy')), store.keyOf(plain));
});

test('audio validation: playable speech passes; empty, silent, broken and runaway clips do not', () => {
    assert.strictEqual(check(wav(1.2), 'Hello there').ok, true);
    assert.strictEqual(check(wav(0.3), 'ಅ').ok, true, 'a letter is short');
    assert.strictEqual(check(Buffer.alloc(0), 'Hello').ok, false);
    assert.strictEqual(check(Buffer.from('<html>502 Bad Gateway</html>'.padEnd(80)), 'Hello').reason, 'not a 16-bit PCM WAV');
    assert.strictEqual(check(wav(1, { level: 0 }), 'Hello').reason, 'silent');
    assert.strictEqual(check(wav(0.03), 'Hello').reason, 'too short to be speech');
    assert.match(check(wav(40, { rate: 8000 }), 'Hi').reason, /s for 2 letters/);
});

test('sentences\' clips are joined in order, in one voice, with a breath between', async () => {
    const clip = { text: 'Whole story.', lang: 'kn', voice: 'f', engine: 'parler' };
    const a = path.join(CACHE, 'a.wav'); const b = path.join(CACHE, 'b.wav');
    fs.writeFileSync(a, wav(1)); fs.writeFileSync(b, wav(2));
    const file = await store.join(clip, [a, b], 0.3);
    assert.strictEqual(file, store.fileOf(clip));
    const out = readWav(fs.readFileSync(file));
    assert.ok(Math.abs(out.data.length / out.rate - 3.3) < 0.01);
    assert.strictEqual(check(fs.readFileSync(file), 'Whole story.').ok, true);
    // Pieces that are not alike (another engine's rate) are never glued together.
    const c = path.join(CACHE, 'c.wav'); fs.writeFileSync(c, wav(1, { rate: 44100 }));
    await assert.rejects(store.join({ ...clip, text: 'Other.' }, [a, c]), /not alike/);
});

test('the story\'s voice and style stay the same across its sentences', () => {
    const line = voices.clean('ಒಂದು ಊರಿನಲ್ಲಿ ಒಬ್ಬ ರೈತ ಇದ್ದನು. ಅವನಿಗೆ ಮೂರು ಮಕ್ಕಳು ಇದ್ದರು.', 'kn', 'm:mood-story');
    assert.strictEqual(line.voice, 'm');
    assert.strictEqual(line.style, 'mood-story');
    const [v] = voices.variants(line);
    assert.strictEqual(v.voice, 'm');
    assert.strictEqual(v.style, 'mood-story');
});
