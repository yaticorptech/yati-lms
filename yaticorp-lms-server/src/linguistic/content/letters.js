/**
 * The letters of every course's language, for Beginner's first unit (asked 2026-10-31: "from the basics, like the
 * varnamala of every language, like ABCD in English: teach the one who starts from scratch"). Each course's
 * letters in a few groups — a lesson each — every letter with its sound in English letters (and in English, an
 * example word). The scripts of India share one layout in Unicode (vowels at +05–14, consonants at +15–39, vowel
 * signs at +3E–4C from each script's first code point), so theirs are read from there, with the sounds by place.
 *
 * Written here, with no outside service: a native speaker should check them.
 */
// `speak`: what the device's voice is given to say the letter right, where the letter alone is read otherwise (2026-10-31).
// A capital letter alone is read "capital E" ("E majuscule", "großes E"…), and a name like "ee" as two letters, "E, E"
// (2026-11-07, the user: "don't say the letter two times"); with a full stop some voices read a short form ("S.": "Saint" in
// the Indian English voice; French "M." is Monsieur) — the user: "S says a different word". The small letter alone, "s",
// is said once, by its name, in every voice tried (English: India, US, UK; French, German, Spanish).
const once = (char) => (/^\p{Lu}$/u.test(char) ? char.toLocaleLowerCase() : '');
const L = (char, say, example = '', speak = once(char)) => ({ char, say, ...(example ? { example } : {}), ...(speak ? { speak } : {}) });
const pairsOf = (text) => text.trim().split(/\s+/).map((p) => { const [char, ...say] = p.split(':'); return L(char, say.join(':').replace(/_/g, ' ')); });

/* ── The scripts of India ─────────────────────────────────────────────── */

const VOWEL_SAY = { 0x05: 'a', 0x06: 'aa', 0x07: 'i', 0x08: 'ii', 0x09: 'u', 0x0a: 'uu', 0x0b: 'ru', 0x0e: 'e', 0x0f: 'ee', 0x10: 'ai', 0x12: 'o', 0x13: 'oo', 0x14: 'au' };
const CONSONANT_SAY = {
    0x15: 'ka', 0x16: 'kha', 0x17: 'ga', 0x18: 'gha', 0x19: 'nga', 0x1a: 'cha', 0x1b: 'chha', 0x1c: 'ja', 0x1d: 'jha', 0x1e: 'nya',
    // The sounds made with the tongue curled back, marked as dictionaries mark them: ṭa ḍa ṇa ḷa ṣa (ta, da, na… are the others).
    0x1f: 'ṭa', 0x20: 'ṭha', 0x21: 'ḍa', 0x22: 'ḍha', 0x23: 'ṇa', 0x24: 'ta', 0x25: 'tha', 0x26: 'da', 0x27: 'dha', 0x28: 'na', 0x29: 'ṉa',
    0x2a: 'pa', 0x2b: 'pha', 0x2c: 'ba', 0x2d: 'bha', 0x2e: 'ma', 0x2f: 'ya', 0x30: 'ra', 0x31: 'ṟa', 0x32: 'la', 0x33: 'ḷa', 0x34: 'ḻa',
    0x35: 'va', 0x36: 'sha', 0x37: 'ṣa', 0x38: 'sa', 0x39: 'ha'
};
const SIGN_SAY = { 0x3e: 'aa', 0x3f: 'i', 0x40: 'ii', 0x41: 'u', 0x42: 'uu', 0x43: 'ru', 0x46: 'e', 0x47: 'ee', 0x48: 'ai', 0x4a: 'o', 0x4b: 'oo', 0x4c: 'au' };
const SCRIPTS = {
    kn: { base: 0x0c80, dravidian: true, skip: [0x29, 0x31, 0x34] },
    // Tulu (2026-12-26): written in Kannada's letters, so the same ones. No words of its own for them yet (WORDS).
    tcy: { base: 0x0c80, dravidian: true, skip: [0x29, 0x31, 0x34] },
    te: { base: 0x0c00, dravidian: true, skip: [0x29, 0x31, 0x34] },
    ta: { base: 0x0b80, dravidian: true, skip: [] },
    ml: { base: 0x0d00, dravidian: true, skip: [0x29] },
    hi: { base: 0x0900, skip: [0x29, 0x31, 0x33, 0x34] },
    mr: { base: 0x0900, skip: [0x29, 0x31, 0x34] },
    gu: { base: 0x0a80, skip: [0x29, 0x31, 0x34] },
    pa: { base: 0x0a00, skip: [0x29, 0x31, 0x33, 0x34] },
    bn: { base: 0x0980, skip: [0x29, 0x31, 0x33, 0x34] },
    or: { base: 0x0b00, skip: [0x29, 0x31, 0x34] }
};
// The varnamala ends with ḷa (2026-10-31, "place it at the end"): ಳ after ಹ — and Malayalam's ഴ റ after it. Tamil
// keeps its own order.
const LAST = [0x33, 0x34, 0x31];
const consonantOrder = (code) => {
    const offs = Object.keys(CONSONANT_SAY).map(Number);
    return code === 'ta' ? offs : [...offs.filter((o) => !LAST.includes(o)), ...LAST];
};
const ASSIGNED = /\p{Assigned}/u;
const at = (base, off) => String.fromCodePoint(base + off);
const real = (c) => ASSIGNED.test(c) && /\p{L}|\p{M}/u.test(c);

const indic = (code) => {
    const s = SCRIPTS[code];
    // Hindi and its family write only the long e and o (ए ओ): said "e", "o". The Dravidian scripts have both.
    // Kannada's vowels are labelled as dictionaries write them (2026-12-28, the owner's list): a ā i ī u ū ṛ e ē ai o ō.
    const KN_VOWEL = { 0x05: 'a', 0x06: 'ā', 0x07: 'i', 0x08: 'ī', 0x09: 'u', 0x0a: 'ū', 0x0b: 'ṛ', 0x0e: 'e', 0x0f: 'ē', 0x10: 'ai', 0x12: 'o', 0x13: 'ō' };
    const vowelSay = (off) => ((code === 'kn' && KN_VOWEL[off]) || (s.dravidian ? VOWEL_SAY[off] : { 0x0f: 'e', 0x13: 'o' }[off] || VOWEL_SAY[off]));
    const signSay = (off) => (s.dravidian ? SIGN_SAY[off] : { 0x47: 'e', 0x4b: 'o' }[off] || SIGN_SAY[off]);
    const vowelOffs = Object.keys(VOWEL_SAY).map(Number).filter((o) => s.dravidian || ![0x0e, 0x12].includes(o));
    const vowels = vowelOffs.map((o) => [at(s.base, o), vowelSay(o)]).filter(([c]) => real(c)).map(([c, say]) => L(c, say));
    // And, as the varnamala ends its vowels (2026-10-31, "where is am, aha"): ಅಂ am and ಅಃ ah — Tamil's ஃ (aytham).
    if (code === 'ta') vowels.push(L('ஃ', 'akh (aytham)'));
    else for (const [off, say] of [[0x02, 'am'], [0x03, 'ah']]) if (real(at(s.base, off))) vowels.push(L(at(s.base, 0x05) + at(s.base, off), say));
    const consonants = consonantOrder(code).filter((o) => !s.skip.includes(o)).map((o) => [at(s.base, o), CONSONANT_SAY[o]]).filter(([c]) => real(c)).map(([c, say]) => L(c, say));
    const signOffs = Object.keys(SIGN_SAY).map(Number).filter((o) => s.dravidian || ![0x46, 0x4a].includes(o));
    const anusvara = at(s.base, 0x02);
    // A consonant with every vowel sign — ಕಾ kaa, ಕಿ ki … ಕಂ kam (was ka's alone, "Vowel signs").
    const family = (o) => {
        const c = at(s.base, o), stem = CONSONANT_SAY[o].replace(/a$/, '');
        const out = signOffs.map((x) => [at(s.base, x), signSay(x)]).filter(([sg]) => real(sg)).map(([sg, say]) => L(c + sg, stem + say));
        if (real(anusvara)) out.push(L(c + anusvara, `${stem}am`));
        return out;
    };
    const offs = consonantOrder(code).filter((o) => !s.skip.includes(o) && real(at(s.base, o)));
    const half = Math.ceil(consonants.length / 2);
    return [
        { id: 'vowels', title: 'Vowels', letters: vowels },
        { id: 'consonants-1', title: 'Consonants 1', letters: consonants.slice(0, half) },
        { id: 'consonants-2', title: 'Consonants 2', letters: consonants.slice(half) },
        // Two consonants a lesson, each with every vowel sign, and each sign's twin in the other (ಕಾ ↔ ಖಾ) for the
        // mixed quiz (alphabet.js). The first keeps the old lesson's place (id 'signs'); the others come after it.
        ...familyPairs(offs).slice(0, FAMILY_LESSONS).map((pair, i) => {
            const rows = pair.map(family);
            const letters = rows.flatMap((row, r) => row.map((l, k) => (pair.length > 1 ? { ...l, twin: rows[1 - r][k].char } : l)));
            return { id: i === 0 ? 'signs' : `signs-${i + 1}`, title: `${pair.map((o) => at(s.base, o)).join(' ')} with vowel signs`, twins: pair.length > 1, letters };
        }),
        // The joined letters (2026-11-14), Kannada and Hindi.
        ...(JOINED[code] || [])
    ];
};

/*
 * The consonants with their vowel signs, two a lesson (2026-11-13, the user: "add the kha letter also, the same as the
 * first image [ಕಾ — ಕಾಗೆ…], then ask mixed questions on ka and kha … make it two by two: ga and gha … till la; don't
 * use nga and nya, they are difficult"): each with its breathy twin — ಕ ಖ, ಗ ಘ, ಚ ಛ, ಜ ಝ, ಟ ಠ, ಡ ಢ, ತ ಥ, ದ ಧ, ಪ ಫ,
 * ಬ ಭ — and the ones with none two by two in their order: ಣ ನ, ಮ ಯ, ರ ಲ. Up to la; nga and nya left out.
 */
const BREATHY = [0x16, 0x18, 0x1b, 0x1d, 0x20, 0x22, 0x25, 0x27, 0x2b, 0x2d];
// Only the first, ಕ ಖ (2026-11-14, the user: "delete from ga, gha to the last in that unit, remove all of that"). The
// pairs after it (ಗ ಘ … ರ ಲ) and their words (letterWords/families.js) are kept here, unused: a bigger number brings
// them back. Their lessons already in the database are left out of the path (alphabet.js `inUse`).
const FAMILY_LESSONS = 1;
const familyPairs = (offs) => {
    const upto = offs.indexOf(0x32);
    const list = (upto < 0 ? offs : offs.slice(0, upto + 1)).filter((o) => o !== 0x19 && o !== 0x1e);
    const pairs = [], singles = [];
    for (let i = 0; i < list.length; i++) {
        if (BREATHY.includes(list[i + 1]) && list[i + 1] === list[i] + 1 && !BREATHY.includes(list[i])) { pairs.push([list[i], list[i + 1]]); i++; } else singles.push(list[i]);
    }
    for (let i = 0; i < singles.length; i += 2) pairs.push(singles.slice(i, i + 2));
    return pairs.sort((a, b) => list.indexOf(a[0]) - list.indexOf(b[0]));
};

/**
 * The kagunita / barakhadi (2026-10-31, "the full table"): every consonant — and ksha, jña — with every vowel sign,
 * each with its sound: ಕ ka, ಕಾ kaa, ಕಿ ki … ಕಂ kam, ಕಃ kah. Columns: the vowel signs; rows: the consonants.
 */
const kagunita = (code) => {
    const s = SCRIPTS[code];
    if (!s) return null;
    const VIRAMA = at(s.base, 0x4d);
    const signOffs = Object.keys(SIGN_SAY).map(Number).filter((o) => s.dravidian || ![0x46, 0x4a].includes(o)).filter((o) => real(at(s.base, o)));
    const sayOf = (o) => (s.dravidian ? SIGN_SAY[o] : { 0x47: 'e', 0x4b: 'o' }[o] || SIGN_SAY[o]);
    const columns = [{ sign: '', say: 'a' }, ...signOffs.map((o) => ({ sign: at(s.base, o), say: sayOf(o) }))];
    for (const [off, say] of [[0x02, 'am'], [0x03, 'ah']]) if (real(at(s.base, off))) columns.push({ sign: at(s.base, off), say });
    const base = consonantOrder(code).filter((o) => !s.skip.includes(o)).map((o) => [at(s.base, o), CONSONANT_SAY[o]]).filter(([c]) => real(c));
    const ksha = at(s.base, 0x15) + VIRAMA + at(s.base, 0x37), jna = at(s.base, 0x1c) + VIRAMA + at(s.base, 0x1e);
    const extra = [[ksha, 'ksha'], [jna, 'jña']].filter(([c]) => [...c].every(real));
    const rows = [...base, ...extra].map(([c, say]) => {
        const stem = say.replace(/a$/, '');
        return { char: c, say, cells: columns.map((col) => ({ char: c + col.sign, say: stem + col.say })) };
    });
    return { columns, rows };
};

/* ── The others ───────────────────────────────────────────────────────── */

// English (2026-10-31: "not the matching question — give one word, like A for apple, for every letter"): each letter
// with a word that starts with it, its picture, and a short sentence using it. Pictures that every phone has.
const ENGLISH = [
    ['A', 'ay', 'apple', '🍎', 'I eat a red apple.'], ['B', 'bee', 'ball', '⚽', 'The boy kicks the ball.'], ['C', 'see', 'cat', '🐱', 'The cat drinks milk.'],
    ['D', 'dee', 'dog', '🐶', 'The dog barks at night.'], ['E', 'ee', 'elephant', '🐘', 'The elephant is very big.'], ['F', 'ef', 'fish', '🐟', 'A fish swims in the river.'],
    ['G', 'jee', 'grapes', '🍇', 'The grapes are sweet.'], ['H', 'aych', 'hat', '🎩', 'He wears a hat in the sun.'], ['I', 'eye', 'ice cream', '🍦', 'I like cold ice cream.'],
    ['J', 'jay', 'joker', '🃏', 'The joker makes us laugh.'], ['K', 'kay', 'key', '🔑', 'I open the door with a key.'], ['L', 'el', 'lion', '🦁', 'The lion lives in the forest.'],
    ['M', 'em', 'mango', '🥭', 'The mango is yellow and sweet.'], ['N', 'en', 'nose', '👃', 'I smell a flower with my nose.'], ['O', 'oh', 'orange', '🍊', 'She peels an orange.'],
    ['P', 'pee', 'pen', '🖊️', 'I write with a pen.'], ['Q', 'cue', 'queen', '👸', 'The queen wears a crown.'], ['R', 'ar', 'rabbit', '🐇', 'The rabbit eats a carrot.'],
    ['S', 'es', 'sun', '☀️', 'The sun shines in the sky.'], ['T', 'tee', 'tree', '🌳', 'A bird sits in the tree.'], ['U', 'you', 'umbrella', '☂️', 'Take an umbrella when it rains.'],
    ['V', 'vee', 'van', '🚐', 'The van carries boxes.'], ['W', 'double-you', 'watch', '⌚', 'My watch shows the time.'], ['X', 'ex', 'Xmas tree', '🎄', 'We put lights on the Xmas tree.'],
    ['Y', 'why', 'yacht', '⛵', 'The yacht sails on the sea.'], ['Z', 'zed', 'zebra', '🦓', 'The zebra has black and white stripes.']
// A voice reads a letter alone as a word ("A": "uh") or "capital A", and its name "ay" as "eye", "ee" as "E, E" (2026-11-07):
// it is given the small letter, "a", said once by its name (L, `once`).
// Each word in a short sentence too (2026-10-31: "in the quiz, not one word — one sentence using that letter's word").
].map(([c, say, word, pic, sentence]) => ({ ...L(c, say, `${c} is for ${word}.`), word, pic, sentence }));

/*
 * More Letters lessons (2026-11-14, the user: "keep 6 lessons in each unit … add more lessons if there are fewer";
 * chose new lessons for the Letters unit too): Kannada and Hindi, the joined letters — a letter doubled (ಕ್ಕ in ಅಕ್ಕ)
 * and two letters joined (ಕ್ರ in ಕ್ರಿಕೆಟ್, ಸ್ತ in ಪುಸ್ತಕ); English, letter pairs (sh ch th), vowel teams (ee oo ai) and
 * blends (bl cr st). Each with a word that has it — starting with it, or with it inside (coloured on its card) — its
 * picture and a sentence. `place`: the lesson's number in its unit (seedKey "kn:letters-beginner-17"), after every
 * lesson there was, and never one used before (5–16 were ಗ ಘ … ರ ಲ, taken out 2026-11-14).
 * Written here, with no outside service: a native speaker should check them.
 */
const W = (char, say, word, wordSay, pic, sentence, sentenceSay, sentenceEn, inside) => ({
    ...L(char.normalize('NFC'), say), word: word.normalize('NFC'), wordSay, pic, sentence: sentence.normalize('NFC'), sentenceSay, sentenceEn, ...(inside ? { inside: inside.normalize('NFC') } : {})
});
const JOINED = {
    kn: [
        { id: 'joined-1', place: 17, wordsOnly: true, title: 'Joined letters 1: ಕ್ಕ ತ್ತ ಪ್ಪ', letters: [
            W('ಕ್ಕ', 'kka', 'ಅಕ್ಕ', 'akka', '👧', 'ನನ್ನ ಅಕ್ಕ ಕಾಲೇಜಿಗೆ ಹೋಗುತ್ತಾಳೆ.', 'nanna akka kālējige hōguttāḷe', 'My elder sister goes to college.', 'ಕ್ಕ'),
            W('ತ್ತ', 'tta', 'ಕತ್ತೆ', 'katte', '🐴', 'ಕತ್ತೆ ಭಾರ ಹೊರುತ್ತದೆ.', 'katte bhāra horuttade', 'The donkey carries loads.', 'ತ್ತ'),
            W('ಪ್ಪ', 'ppa', 'ಅಪ್ಪ', 'appa', '👨', 'ಅಪ್ಪ ಕೆಲಸಕ್ಕೆ ಹೋದರು.', 'appa kelasakke hōdaru', 'Father went to work.', 'ಪ್ಪ'),
            W('ಲ್ಲ', 'lla', 'ಹಲ್ಲು', 'hallu', '🦷', 'ನಾನು ಹಲ್ಲು ಉಜ್ಜುತ್ತೇನೆ.', 'nānu hallu ujjuttēne', 'I brush my teeth.', 'ಲ್ಲ'),
            W('ಮ್ಮ', 'mma', 'ತಮ್ಮ', 'tamma', '👦', 'ನನ್ನ ತಮ್ಮ ಶಾಲೆಗೆ ಹೋಗುತ್ತಾನೆ.', 'nanna tamma śālege hōguttāne', 'My younger brother goes to school.', 'ಮ್ಮ'),
            W('ಟ್ಟ', 'ṭṭa', 'ಬೆಟ್ಟ', 'beṭṭa', '⛰️', 'ಬೆಟ್ಟದ ಮೇಲೆ ದೇವಸ್ಥಾನ ಇದೆ.', 'beṭṭada mēle dēvasthāna ide', 'There is a temple on the hill.', 'ಟ್ಟ'),
            W('ಡ್ಡ', 'ḍḍa', 'ಲಡ್ಡು', 'laḍḍu', '🍬', 'ಹಬ್ಬದಲ್ಲಿ ಲಡ್ಡು ಮಾಡುತ್ತಾರೆ.', 'habbadalli laḍḍu māḍuttāre', 'They make laddus at festivals.', 'ಡ್ಡ'),
            W('ನ್ನ', 'nna', 'ಅನ್ನ', 'anna', '🍚', 'ಬಿಸಿ ಅನ್ನ ರುಚಿ.', 'bisi anna ruci', 'Hot rice is tasty.', 'ನ್ನ')
        ] },
        { id: 'joined-2', place: 18, wordsOnly: true, title: 'Joined letters 2: ಕ್ರ ಪ್ರ ತ್ರ', letters: [
            W('ಕ್ರ', 'kra', 'ಕ್ರಿಕೆಟ್', 'krikeṭ', '🏏', 'ಮಕ್ಕಳು ಕ್ರಿಕೆಟ್ ಆಡುತ್ತಾರೆ.', 'makkaḷu krikeṭ āḍuttāre', 'The children play cricket.'),
            W('ಪ್ರ', 'pra', 'ಪ್ರಾಣಿ', 'prāṇi', '🐾', 'ಆನೆ ದೊಡ್ಡ ಪ್ರಾಣಿ.', 'āne doḍḍa prāṇi', 'The elephant is a big animal.'),
            W('ತ್ರ', 'tra', 'ಚಿತ್ರ', 'citra', '🖼️', 'ಅವನು ಸುಂದರ ಚಿತ್ರ ಬಿಡಿಸಿದನು.', 'avanu sundara citra biḍisidanu', 'He drew a beautiful picture.', 'ತ್ರ'),
            W('ಸ್ತ', 'sta', 'ಪುಸ್ತಕ', 'pustaka', '📚', 'ಇದು ನನ್ನ ಪುಸ್ತಕ.', 'idu nanna pustaka', 'This is my book.', 'ಸ್ತ'),
            W('ಷ್ಟ', 'ṣṭa', 'ಕಷ್ಟ', 'kaṣṭa', '😓', 'ಈ ಲೆಕ್ಕ ಕಷ್ಟ.', 'ī lekka kaṣṭa', 'This sum is difficult.', 'ಷ್ಟ'),
            W('ಕ್ಷ', 'kṣa', 'ಪಕ್ಷಿ', 'pakṣi', '🐦', 'ಪಕ್ಷಿ ಆಕಾಶದಲ್ಲಿ ಹಾರುತ್ತದೆ.', 'pakṣi ākāśadalli hāruttade', 'The bird flies in the sky.', 'ಕ್ಷ'),
            W('ಗ್ರ', 'gra', 'ಗ್ರಾಮ', 'grāma', '🏘️', 'ನಮ್ಮ ಗ್ರಾಮ ಸುಂದರವಾಗಿದೆ.', 'namma grāma sundaravāgide', 'Our village is beautiful.'),
            W('ದ್ಯ', 'dya', 'ವಿದ್ಯಾರ್ಥಿ', 'vidyārthi', '🧑‍🎓', 'ಅವನು ಒಳ್ಳೆಯ ವಿದ್ಯಾರ್ಥಿ.', 'avanu oḷḷeya vidyārthi', 'He is a good student.', 'ದ್ಯ')
        ] }
    ],
    hi: [
        { id: 'joined-1', place: 17, wordsOnly: true, title: 'Joined letters 1: क्क त्त च्च', letters: [
            W('क्क', 'kka', 'चक्का', 'cakkā', '🎡', 'साइकिल का चक्का घूमता है।', 'sāikil kā cakkā ghūmtā hai', 'The bicycle wheel turns.', 'क्क'),
            W('त्त', 'tta', 'पत्ता', 'pattā', '🍃', 'पेड़ से पत्ता गिरा।', 'peṛ se pattā girā', 'A leaf fell from the tree.', 'त्त'),
            W('च्च', 'cca', 'बच्चा', 'baccā', '👶', 'बच्चा सो रहा है।', 'baccā so rahā hai', 'The baby is sleeping.', 'च्च'),
            W('ल्ल', 'lla', 'बिल्ली', 'billī', '🐈', 'बिल्ली छत पर बैठी है।', 'billī chat par baiṭhī hai', 'The cat is sitting on the roof.', 'ल्ल'),
            W('म्म', 'mma', 'चम्मच', 'cammac', '🥄', 'चम्मच से खाना खाओ।', 'cammac se khānā khāo', 'Eat with a spoon.', 'म्म'),
            W('ट्ट', 'ṭṭa', 'मिट्टी', 'miṭṭī', '🌱', 'खेत की मिट्टी उपजाऊ है।', 'khet kī miṭṭī upjāū hai', 'The soil of the field is fertile.', 'ट्ट'),
            W('ड्ड', 'ḍḍa', 'लड्डू', 'laḍḍū', '🍬', 'मुझे लड्डू पसंद हैं।', 'mujhe laḍḍū pasand haĩ', 'I like laddus.', 'ड्ड'),
            W('न्न', 'nna', 'गन्ना', 'gannā', '🎋', 'गन्ना मीठा होता है।', 'gannā mīṭhā hotā hai', 'Sugarcane is sweet.', 'न्न')
        ] },
        { id: 'joined-2', place: 18, wordsOnly: true, title: 'Joined letters 2: क्ष त्र ज्ञ', letters: [
            W('क्ष', 'kṣa', 'कक्षा', 'kakṣā', '🏫', 'मैं कक्षा में पढ़ता हूँ।', 'maĩ kakṣā mẽ paṛhtā hū̃', 'I study in class.', 'क्ष'),
            W('त्र', 'tra', 'पत्र', 'patra', '✉️', 'मैंने एक पत्र लिखा।', 'maĩne ek patra likhā', 'I wrote a letter.', 'त्र'),
            W('ज्ञ', 'gya (jña)', 'विज्ञान', 'vijñān', '🔬', 'विज्ञान रोचक विषय है।', 'vijñān rocak viṣay hai', 'Science is an interesting subject.', 'ज्ञ'),
            W('श्र', 'shra', 'श्रमिक', 'śramik', '👷', 'श्रमिक मेहनत करता है।', 'śramik mehnat kartā hai', 'The worker works hard.'),
            W('द्ध', 'ddha', 'बुद्ध', 'buddh', '🧘', 'भगवान बुद्ध शांति के प्रतीक हैं।', 'bhagvān buddh śānti ke pratīk haĩ', 'Lord Buddha is a symbol of peace.', 'द्ध'),
            W('प्र', 'pra', 'प्रकाश', 'prakāś', '💡', 'सूरज से प्रकाश मिलता है।', 'sūraj se prakāś miltā hai', 'We get light from the sun.'),
            W('क्र', 'kra', 'क्रिकेट', 'krikeṭ', '🏏', 'बच्चे क्रिकेट खेलते हैं।', 'bacce krikeṭ khelte haĩ', 'The children play cricket.'),
            W('स्त', 'sta', 'नमस्ते', 'namaste', '🙏', 'सबको नमस्ते कहो।', 'sabko namaste kaho', 'Say namaste to everyone.', 'स्त')
        ] }
    ]
};
const E = (char, say, word, pic, sentence, inside) => ({ ...L(char, say, `${char} is for ${word}.`), word, pic, sentence, ...(inside ? { inside } : {}) });
const ENGLISH_MORE = [
    { id: 'pairs', place: 17, title: 'Letter pairs: sh ch th', letters: [
        E('sh', 'sh', 'ship', '🚢', 'A big ship carries goods.'), E('ch', 'ch', 'chair', '🪑', 'Please sit on the chair.'),
        E('th', 'th', 'three', '3️⃣', 'I have three pencils.'), E('wh', 'w (wh)', 'whale', '🐋', 'The whale lives in the sea.'),
        E('ph', 'f (ph)', 'phone', '📱', 'My phone is ringing.'), E('qu', 'kw (qu)', 'quilt', '🛏️', 'Grandma made a warm quilt.')
    ] },
    { id: 'vowel-teams', place: 18, wordsOnly: true, title: 'Vowel teams: ee oo ai', letters: [
        E('ee', 'ee (long e)', 'bee', '🐝', 'The bee makes honey.', 'ee'), E('oo', 'oo', 'spoon', '🥄', 'Eat with a spoon.', 'oo'),
        E('ai', 'ai (long a)', 'snail', '🐌', 'The snail moves slowly.', 'ai'), E('oa', 'oa (long o)', 'goat', '🐐', 'The goat eats grass.', 'oa'),
        E('ay', 'ay (long a, at the end)', 'tray', '🍽️', 'She carries tea on a tray.', 'ay'), E('ou', 'ow (ou)', 'mouth', '👄', 'Open your mouth.', 'ou')
    ] },
    { id: 'blends', place: 19, title: 'Blends: bl cr st', letters: [
        E('bl', 'bl', 'block', '🧱', 'The child builds with a block.'), E('cr', 'cr', 'crab', '🦀', 'The crab walks sideways.'),
        E('st', 'st', 'star', '⭐', 'A star shines at night.'), E('tr', 'tr', 'truck', '🚚', 'The truck is very long.'),
        E('fl', 'fl', 'flag', '🚩', 'The flag is on the pole.'), E('gr', 'gr', 'green', '🟩', 'Leaves are green.')
    ] }
];

const thirds = (list, titles) => { const n = Math.ceil(list.length / titles.length); return titles.map(([id, title], i) => ({ id, title, letters: list.slice(i * n, (i + 1) * n) })); };

// A letter group the voice would spell out ("sch": "es-tse-ha") is given a syllable with its sound instead (2026-12-24):
// German sch as "sche" (sh-eh, as b is "beh"), ch as "ach" (its kh sound). A native speaker should check them.
// The accented letters too (2026-12-24, "correct this voice pronunciation"): given alone, the voice reads the accent's
// name ("ê": "e circunflexo", "é": "e accent aigu", "á": "a acentuada"), not the sound on the card. Each is given a
// spelling the voice reads as that sound — checked against the phonemes Kokoro makes of it.
const MARK_SPEAK = {
    de: { sch: 'sche', ch: 'ach' },
    pt: { 'ç': 'ça', 'ã': 'ãh', 'õ': 'õh', 'â': 'âh', 'é': 'éh', 'ê': 'êh', 'í': 'i', 'ô': 'ôh', 'ú': 'u', nh: 'nha', lh: 'lha' },
    es: { 'á': 'a', 'é': 'e', 'í': 'i', 'ú': 'u', 'ü': 'u', ll: 'lla', rr: 'erre' },
    fr: { 'é': 'éh', 'è': 'èh', 'ê': 'êh', 'ë': 'èh', 'â': 'âh', 'ç': 'ça', 'î': 'i', 'û': 'u', 'ù': 'u', 'œ': 'œu' }
};
const LATIN = {
    es: { letters: 'A:ah B:beh C:theh D:deh E:eh F:EH-feh G:heh H:AH-cheh I:ee J:HO-tah K:kah L:EH-leh M:EH-meh N:EH-neh Ñ:EH-nyeh O:oh P:peh Q:koo R:EH-rreh S:EH-seh T:teh U:oo V:OO-beh W:OO-beh_DOH-bleh X:EH-kees Y:yeh Z:THEH-tah',
        marks: 'á:ah_(stressed) é:eh_(stressed) í:ee_(stressed) ó:oh_(stressed) ú:oo_(stressed) ü:oo_(said) ll:y_(as_in_yes) ch:ch_(as_in_chair) rr:rolled_r' },
    fr: { letters: 'A:ah B:bay C:say D:day E:uh F:ef G:zhay H:ash I:ee J:zhee K:kah L:el M:em N:en O:oh P:pay Q:kew R:air S:es T:tay U:ew V:vay W:doo-bluh-vay X:eeks Y:ee-grek Z:zed',
        marks: 'é:ay è:eh_(open) ê:eh_(long) ë:said_apart à:ah â:ah_(long) ç:s î:ee ô:oh û:ew_(long) ù:ew_(in_où) œ:uh ou:oo oi:wah' },
    de: { letters: 'A:ah B:beh C:tseh D:deh E:eh F:ef G:geh H:hah I:ee J:yot K:kah L:el M:em N:en O:oh P:peh Q:koo R:air S:es T:teh U:oo V:fow W:veh X:iks Y:IP-see-lon Z:tset',
        marks: 'Ä:eh Ö:er_(round_lips) Ü:ew ß:ss ei:eye ie:ee eu:oy sch:sh ch:kh' },
    pt: { letters: 'A:ah B:beh C:seh D:deh E:eh F:EH-fee G:zheh H:ah-GAH I:ee J:ZHO-tah K:kah L:EH-lee M:EH-mee N:EH-nee O:aw P:peh Q:keh R:EH-hee S:EH-see T:teh U:oo V:veh W:DAH-blee-oo X:sheesh Y:EEP-see-lon Z:zeh',
        marks: 'ç:s ã:ang_(through_the_nose) õ:ong_(through_the_nose) á:ah â:uh é:eh ê:ay í:ee ó:aw ô:oh ú:oo nh:ny lh:ly' }
};
const latin = (code) => {
    const all = pairsOf(LATIN[code].letters);
    return [...thirds(all, [['letters-1', 'Letters A–I'], ['letters-2', 'Letters J–R'], ['letters-3', 'Letters S–Z']]), { id: 'special', title: 'Special letters', letters: pairsOf(LATIN[code].marks).map((l) => (MARK_SPEAK[code]?.[l.char] ? { ...l, speak: MARK_SPEAK[code][l.char] } : l)) }];
};

const RUSSIAN = pairsOf('А:a Б:b В:v Г:g Д:d Е:ye Ё:yo Ж:zh З:z И:i Й:y К:k Л:l М:m Н:n О:o П:p Р:r С:s Т:t У:u Ф:f Х:kh Ц:ts Ч:ch Ш:sh Щ:shch Ъ:hard_sign Ы:i_(deep) Ь:soft_sign Э:e Ю:yu Я:ya');
const ARABIC = pairsOf('ا:alif_(a) ب:baa_(b) ت:taa_(t) ث:thaa_(th) ج:jeem_(j) ح:Haa_(h) خ:khaa_(kh) د:daal_(d) ذ:dhaal_(dh) ر:raa_(r) ز:zaay_(z) س:seen_(s) ش:sheen_(sh) ص:Saad_(s) ض:Daad_(d) ط:Taa_(t) ظ:Zaa_(z) ع:ayn ف:faa_(f) غ:ghayn_(gh) ق:qaaf_(q) ك:kaaf_(k) ل:laam_(l) م:meem_(m) ن:noon_(n) ه:haa_(h) و:waaw_(w) ي:yaa_(y)');
const URDU = pairsOf('ا:alif_(a) ب:be_(b) پ:pe_(p) ت:te_(t) ٹ:Te_(T) ث:se_(s) ج:jeem_(j) چ:che_(ch) ح:bari_he_(h) خ:khe_(kh) د:daal_(d) ڈ:Daal_(D) ذ:zaal_(z) ر:re_(r) ڑ:Re_(R) ز:ze_(z) ژ:zhe_(zh) س:seen_(s) ش:sheen_(sh) ص:suaad_(s) ض:zuaad_(z) ط:toe_(t) ظ:zoe_(z) ع:ain غ:ghain_(gh) ف:fe_(f) ق:qaaf_(q) ک:kaaf_(k) گ:gaaf_(g) ل:laam_(l) م:meem_(m) ن:noon_(n) و:wao_(w/v) ہ:he_(h) ھ:do-chashmi_he ء:hamza ی:choti_ye_(y/i) ے:bari_ye_(e)');
// Each Urdu letter is said by its name (2026-12-24, the owner: "some letters' voice is not working"): the voice was
// given the lone letter and made a stray sound of it, while the card shows its name ("jeem", "bari he"). `speak` is
// that name in Urdu, which the voice reads as a word. A native speaker should check them.
const URDU_NAMES = {
    'ا': 'الف', 'ب': 'بے', 'پ': 'پے', 'ت': 'تے', 'ٹ': 'ٹے', 'ث': 'ثے', 'ج': 'جیم', 'چ': 'چے', 'ح': 'بڑی حے', 'خ': 'خے', 'د': 'دال', 'ڈ': 'ڈال', 'ذ': 'ذال',
    'ر': 'رے', 'ڑ': 'ڑے', 'ز': 'زے', 'ژ': 'ژے', 'س': 'سین', 'ش': 'شین', 'ص': 'صواد', 'ض': 'ضواد', 'ط': 'طوئے', 'ظ': 'ظوئے', 'ع': 'عین', 'غ': 'غین', 'ف': 'فے',
    'ق': 'قاف', 'ک': 'کاف', 'گ': 'گاف', 'ل': 'لام', 'م': 'میم', 'ن': 'نون', 'و': 'واؤ', 'ہ': 'ہے', 'ھ': 'دو چشمی ہے', 'ء': 'ہمزہ', 'ی': 'چھوٹی یے', 'ے': 'بڑی یے'
};
URDU.forEach((l) => { if (URDU_NAMES[l.char]) l.speak = URDU_NAMES[l.char]; });

const kanaGroup = (rows) => pairsOf(rows);
const JAPANESE = [
    { id: 'hiragana-1', title: 'Hiragana あ–そ', letters: kanaGroup('あ:a い:i う:u え:e お:o か:ka き:ki く:ku け:ke こ:ko さ:sa し:shi す:su せ:se そ:so') },
    { id: 'hiragana-2', title: 'Hiragana た–ほ', letters: kanaGroup('た:ta ち:chi つ:tsu て:te と:to な:na に:ni ぬ:nu ね:ne の:no は:ha ひ:hi ふ:fu へ:he ほ:ho') },
    { id: 'hiragana-3', title: 'Hiragana ま–ん', letters: kanaGroup('ま:ma み:mi む:mu め:me も:mo や:ya ゆ:yu よ:yo ら:ra り:ri る:ru れ:re ろ:ro わ:wa を:wo ん:n') },
    { id: 'voiced', title: 'Voiced: が ざ だ ば ぱ', letters: kanaGroup('が:ga ぎ:gi ぐ:gu げ:ge ご:go ざ:za じ:ji ず:zu ぜ:ze ぞ:zo だ:da で:de ど:do ば:ba び:bi ぶ:bu べ:be ぼ:bo ぱ:pa ぴ:pi ぷ:pu ぺ:pe ぽ:po') },
    { id: 'katakana-1', title: 'Katakana ア–ソ', letters: kanaGroup('ア:a イ:i ウ:u エ:e オ:o カ:ka キ:ki ク:ku ケ:ke コ:ko サ:sa シ:shi ス:su セ:se ソ:so') },
    { id: 'katakana-2', title: 'Katakana タ–ホ', letters: kanaGroup('タ:ta チ:chi ツ:tsu テ:te ト:to ナ:na ニ:ni ヌ:nu ネ:ne ノ:no ハ:ha ヒ:hi フ:fu ヘ:he ホ:ho') },
    { id: 'katakana-3', title: 'Katakana マ–ン', letters: kanaGroup('マ:ma ミ:mi ム:mu メ:me モ:mo ヤ:ya ユ:yu ヨ:yo ラ:ra リ:ri ル:ru レ:re ロ:ro ワ:wa ヲ:wo ン:n') }
];
/*
 * A Korean voice reads a letter alone by its name (ㄱ: "giyeok"): each consonant is said with ㅏ (가 ga), each vowel
 * with the silent ㅇ (아 a) — its sound, as a learner wants to hear it.
 */
const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'], VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'];
const syllable = (lead, vowel) => String.fromCodePoint(0xac00 + (LEADS.indexOf(lead) * 21 + VOWELS.indexOf(vowel)) * 28);
const jamo = (list) => list.map((l) => ({ ...l, speak: LEADS.includes(l.char) ? syllable(l.char, 'ㅏ') : VOWELS.includes(l.char) ? syllable('ㅇ', l.char) : l.char }));
const KOREAN = [
    { id: 'consonants', title: 'Consonants', letters: jamo(pairsOf('ㄱ:g/k ㄴ:n ㄷ:d/t ㄹ:r/l ㅁ:m ㅂ:b/p ㅅ:s ㅇ:ng_(silent_at_the_start) ㅈ:j ㅊ:ch ㅋ:k ㅌ:t ㅍ:p ㅎ:h')) },
    { id: 'vowels', title: 'Vowels', letters: jamo(pairsOf('ㅏ:a ㅑ:ya ㅓ:eo ㅕ:yeo ㅗ:o ㅛ:yo ㅜ:u ㅠ:yu ㅡ:eu ㅣ:i')) },
    { id: 'double', title: 'Double consonants', letters: jamo(pairsOf('ㄲ:kk ㄸ:tt ㅃ:pp ㅆ:ss ㅉ:jj')) },
    { id: 'combined', title: 'Combined vowels', letters: jamo(pairsOf('ㅐ:ae ㅔ:e ㅒ:yae ㅖ:ye ㅘ:wa ㅙ:wae ㅚ:oe ㅝ:wo ㅞ:we ㅟ:wi ㅢ:ui')) },
    { id: 'syllables', title: 'First syllables', letters: pairsOf('가:ga 나:na 다:da 라:ra 마:ma 바:ba 사:sa 아:a 자:ja 하:ha') }
];
// Chinese has no alphabet: its sounds are learnt with pinyin, as every school in China teaches it (2026-12-04, the user:
// "give the correct letters for the Chinese learner"; the English letters as China says them, A 诶 … Z 贼德, were here
// before). The 23 initials (声母) and 24 finals (韵母) of the Hanyu Pinyin scheme, each with the scheme's own example
// character under it ("pinyin:sound:character:its pinyin"), which the voice says, so the letter is heard as Chinese
// and not as an English letter. Then the four tones, the numbers and the first characters.
// Three examples changed (2026-12-07, the user: "did you give the correct pronunciation … it must be working properly"),
// each one the device's Chinese voice read with another sound: 欸 is read āi (ei then sounded the same as ai 哀), so 诶 éi;
// 勒 is read lēi, so 乐 lè; 耶 is read yé, so 椰 yē (one reading only). The rest are the scheme's own and read as written.
// `hanzi` and `reads`: the character and its pinyin, which its questions pair it with (2026-12-05, the user: "ask the
// question in English letters and the answer in Chinese, or the vice versa" — "ui" was asked with "ui" for its answer).
// How each is said, in English letters a learner in India reads right (2026-12-09, the user: "add the correct and
// understandable pronunciation"): the top line was the bare pinyin syllable, which misleads — "qi" read "kee" (it is
// "chee"), "xi" "zee" (shee), "zhi" "zee" (jrr), "ci" "kee" (tsuh), "e" "ee" (uh). Now "chee", "shee", "jrr", "tsuh",
// "uh"…; the pinyin with its tone mark stays under the letter ("欺 qī"). The tones, numbers and first characters show
// both: "qī (chee)". A native speaker should check them.
const pinyinOf = (text) => text.trim().split(/\s+/).map((p) => { const [char, say, eg, pinyin] = p.split(':'); return { ...L(char, say.replace(/_/g, ' '), '', eg), pinyin: `${eg} ${pinyin}`, hanzi: eg, reads: pinyin }; });
const CHINESE = [
    { id: 'initials', title: 'Pinyin initials 声母', letters: pinyinOf(`b:bwo:玻:bō p:pwo:坡:pō m:mwo:摸:mō f:fwo:佛:fó d:duh:得:dé t:tuh:特:tè n:nuh:讷:nè l:luh:乐:lè g:guh:哥:gē k:kuh:科:kē h:huh:喝:hē
        j:jee:基:jī q:chee:欺:qī x:shee:希:xī zh:jrr:知:zhī ch:chrr:蚩:chī sh:shrr:诗:shī r:rr:日:rì z:dzuh:资:zī c:tsuh:雌:cí s:suh:思:sī y:yee:衣:yī w:woo:乌:wū`) },
    { id: 'finals', title: 'Pinyin finals 韵母', letters: pinyinOf(`a:aa:啊:ā o:aw:喔:ō e:uh:鹅:é i:ee:衣:yī u:oo:乌:wū ü:yoo_(round_lips):迂:yū ai:eye:哀:āi ei:ay:诶:éi ui:way:威:wēi ao:ow:熬:áo ou:oh:欧:ōu iu:yo:优:yōu
        ie:yeh:椰:yē üe:yweh:约:yuē er:ar:儿:ér an:ahn:安:ān en:un:恩:ēn in:een:因:yīn un:wun:温:wēn ün:yoon:晕:yūn ang:ahng:昂:áng eng:ung:鞥:ēng ing:eeng:英:yīng ong:oong:轰:hōng`) },
    { id: 'tones', title: 'The four tones', letters: pairsOf('妈:mā_(maa,_1st_tone,_high) 麻:má_(maa,_2nd_tone,_rising) 马:mǎ_(maa,_3rd_tone,_down-up) 骂:mà_(maa,_4th_tone,_falling) 吗:ma_(ma,_no_tone,_short)') },
    // Each number with its figure under it (2026-12-04, "here you add the numbers"), so 四 is seen to be 4.
    { id: 'numbers', title: 'Numbers 一–十', letters: pairsOf('一:yī_(yee) 二:èr_(ar) 三:sān_(saan) 四:sì_(suh) 五:wǔ_(woo) 六:liù_(lyo) 七:qī_(chee) 八:bā_(baa) 九:jiǔ_(jyo) 十:shí_(shrr)').map((l, i) => ({ ...l, pinyin: String(i + 1) })) },
    { id: 'first-1', title: 'First characters 1', letters: pairsOf('人:rén_(run) 大:dà_(daa) 小:xiǎo_(shyaow) 中:zhōng_(jong) 上:shàng_(shaang) 下:xià_(shyaa) 口:kǒu_(koh) 日:rì_(rr) 月:yuè_(yweh) 水:shuǐ_(shway)') },
    { id: 'first-2', title: 'First characters 2', letters: pairsOf('火:huǒ_(hwo) 山:shān_(shaan) 天:tiān_(tyen) 女:nǚ_(nyoo,_round_lips) 子:zǐ_(dzuh) 我:wǒ_(wo) 你:nǐ_(nee) 他:tā_(taa) 好:hǎo_(how) 不:bù_(boo)') }
];

/** Every course's groups of letters, by course code ('en' is English). */
/**
 * A word for each letter, as English has (A for 🍎 apple), in the other languages (asked 2026-10-31: "what I said
 * from morning, apply for all languages" — Kannada and Hindi first, then the rest, letterWords/): the word, how it
 * sounds in English letters, its picture, a short sentence using it, the sentence's sound and its meaning. A letter
 * no common word starts with (ಙ ಞ ಣ ಳ, ङ ञ ण ष …) has none, and is learnt by its sound as before (the user chose so).
 */
const WORDS = {
    kn: {
        'ಅ': ['ಅಮ್ಮ', 'amma', '👩', 'ಅಮ್ಮ ಅಡುಗೆ ಮಾಡುತ್ತಾರೆ.', 'amma aḍuge māḍuttāre', 'Mother is cooking.'],
        'ಆ': ['ಆನೆ', 'āne', '🐘', 'ಆನೆ ತುಂಬಾ ದೊಡ್ಡದು.', 'āne tumbā doḍḍadu', 'The elephant is very big.'],
        'ಇ': ['ಇಲಿ', 'ili', '🐭', 'ಇಲಿ ಓಡುತ್ತಿದೆ.', 'ili ōḍuttide', 'The mouse is running.'],
        'ಈ': ['ಈರುಳ್ಳಿ', 'īruḷḷi', '🧅', 'ಈರುಳ್ಳಿ ಕೆಂಪಾಗಿದೆ.', 'īruḷḷi kempāgide', 'The onion is red.'],
        'ಉ': ['ಉಂಗುರ', 'uṅgura', '💍', 'ಉಂಗುರ ಹೊಳೆಯುತ್ತದೆ.', 'uṅgura hoḷeyuttade', 'The ring shines.'],
        'ಊ': ['ಊಟ', 'ūṭa', '🍛', 'ನಾವು ಊಟ ಮಾಡುತ್ತೇವೆ.', 'nāvu ūṭa māḍuttēve', 'We eat a meal.'],
        'ಋ': ['ಋಷಿ', 'ṛṣi', '🧘', 'ಋಷಿ ಕಾಡಿನಲ್ಲಿ ಇರುತ್ತಾರೆ.', 'ṛṣi kāḍinalli iruttāre', 'The sage lives in the forest.'],
        'ಎ': ['ಎಲೆ', 'ele', '🍃', 'ಎಲೆ ಹಸಿರಾಗಿದೆ.', 'ele hasirāgide', 'The leaf is green.'],
        'ಏ': ['ಏಡಿ', 'ēḍi', '🦀', 'ಏಡಿ ಮರಳಿನಲ್ಲಿ ಓಡುತ್ತದೆ.', 'ēḍi maraḷinalli ōḍuttade', 'The crab runs on the sand.'],
        'ಐ': ['ಐದು', 'aidu', '🖐️', 'ಕೈಯಲ್ಲಿ ಐದು ಬೆರಳುಗಳಿವೆ.', 'kaiyalli aidu beraḷugaḷive', 'A hand has five fingers.'],
        'ಒ': ['ಒಂಟೆ', 'oṇṭe', '🐫', 'ಒಂಟೆ ಮರುಭೂಮಿಯಲ್ಲಿ ನಡೆಯುತ್ತದೆ.', 'oṇṭe marubhūmiyalli naḍeyuttade', 'The camel walks in the desert.'],
        'ಓ': ['ಓಡು', 'ōḍu', '🏃', 'ಮಕ್ಕಳು ಆಟದಲ್ಲಿ ಓಡುತ್ತಾರೆ.', 'makkaḷu āṭadalli ōḍuttāre', 'The children run in the game.'],
        'ಔ': ['ಔಷಧಿ', 'auṣadhi', '💊', 'ಔಷಧಿ ಕಹಿಯಾಗಿದೆ.', 'auṣadhi kahiyāgide', 'The medicine is bitter.'],
        'ಅಂ': ['ಅಂಗಡಿ', 'aṅgaḍi', '🏪', 'ಅಂಗಡಿಯಲ್ಲಿ ಹಣ್ಣುಗಳಿವೆ.', 'aṅgaḍiyalli haṇṇugaḷive', 'There are fruits in the shop.'],
        'ಕ': ['ಕಪ್ಪೆ', 'kappe', '🐸', 'ಕಪ್ಪೆ ನೀರಿಗೆ ಹಾರುತ್ತದೆ.', 'kappe nīrige hāruttade', 'The frog jumps into the water.'],
        'ಖ': ['ಖಡ್ಗ', 'khaḍga', '🗡️', 'ರಾಜನ ಬಳಿ ಖಡ್ಗ ಇದೆ.', 'rājana baḷi khaḍga ide', 'The king has a sword.'],
        'ಗ': ['ಗಡಿಯಾರ', 'gaḍiyāra', '⏰', 'ಗಡಿಯಾರ ಸಮಯ ತೋರಿಸುತ್ತದೆ.', 'gaḍiyāra samaya tōrisuttade', 'The clock shows the time.'],
        'ಘ': ['ಘಂಟೆ', 'ghaṇṭe', '🔔', 'ದೇವಸ್ಥಾನದಲ್ಲಿ ಘಂಟೆ ಬಾರಿಸುತ್ತಾರೆ.', 'dēvasthānadalli ghaṇṭe bārisuttāre', 'They ring the bell in the temple.'],
        'ಚ': ['ಚಮಚ', 'camaca', '🥄', 'ಚಮಚದಿಂದ ಮೊಸರು ತಿನ್ನು.', 'camacadinda mosaru tinnu', 'Eat the curd with a spoon.'],
        'ಛ': ['ಛತ್ರಿ', 'chatri', '☂️', 'ಮಳೆಯಲ್ಲಿ ಛತ್ರಿ ಹಿಡಿ.', 'maḷeyalli chatri hiḍi', 'Hold an umbrella in the rain.'],
        'ಜ': ['ಜಿಂಕೆ', 'jiṅke', '🦌', 'ಜಿಂಕೆ ವೇಗವಾಗಿ ಓಡುತ್ತದೆ.', 'jiṅke vēgavāgi ōḍuttade', 'The deer runs fast.'],
        'ಝ': ['ಝರಿ', 'jhari', '🏞️', 'ಝರಿಯ ನೀರು ತಣ್ಣಗಿದೆ.', 'jhariya nīru taṇṇagide', 'The stream’s water is cold.'],
        'ಟ': ['ಟೊಮೆಟೊ', 'ṭomeṭo', '🍅', 'ಟೊಮೆಟೊ ಕೆಂಪಾಗಿದೆ.', 'ṭomeṭo kempāgide', 'The tomato is red.'],
        'ಡ': ['ಡಬ್ಬಿ', 'ḍabbi', '📦', 'ಡಬ್ಬಿಯಲ್ಲಿ ಸಿಹಿ ಇದೆ.', 'ḍabbiyalli sihi ide', 'There are sweets in the box.'],
        'ಢ': ['ಢಕ್ಕೆ', 'ḍhakke', '🥁', 'ಅವನು ಢಕ್ಕೆ ಬಾರಿಸುತ್ತಾನೆ.', 'avanu ḍhakke bārisuttāne', 'He plays the drum.'],
        'ತ': ['ತರಕಾರಿ', 'tarakāri', '🥕', 'ತರಕಾರಿ ಆರೋಗ್ಯಕ್ಕೆ ಒಳ್ಳೆಯದು.', 'tarakāri ārōgyakke oḷḷeyadu', 'Vegetables are good for health.'],
        'ದ': ['ದೋಣಿ', 'dōṇi', '⛵', 'ದೋಣಿ ನದಿಯಲ್ಲಿ ತೇಲುತ್ತದೆ.', 'dōṇi nadiyalli tēluttade', 'The boat floats on the river.'],
        'ಧ': ['ಧ್ವಜ', 'dhvaja', '🚩', 'ಶಾಲೆಯಲ್ಲಿ ಧ್ವಜ ಹಾರುತ್ತದೆ.', 'śāleyalli dhvaja hāruttade', 'The flag flies at school.'],
        'ನ': ['ನವಿಲು', 'navilu', '🦚', 'ನವಿಲು ಸುಂದರವಾಗಿ ಕುಣಿಯುತ್ತದೆ.', 'navilu sundaravāgi kuṇiyuttade', 'The peacock dances beautifully.'],
        'ಪ': ['ಪುಸ್ತಕ', 'pustaka', '📕', 'ನಾನು ಪುಸ್ತಕ ಓದುತ್ತೇನೆ.', 'nānu pustaka ōduttēne', 'I read a book.'],
        'ಫ': ['ಫಲ', 'phala', '🍎', 'ಮರದಲ್ಲಿ ಫಲ ಇದೆ.', 'maradalli phala ide', 'There is fruit on the tree.'],
        'ಬ': ['ಬಾಳೆಹಣ್ಣು', 'bāḷehaṇṇu', '🍌', 'ಬಾಳೆಹಣ್ಣು ಹಳದಿಯಾಗಿದೆ.', 'bāḷehaṇṇu haḷadiyāgide', 'The banana is yellow.'],
        'ಭ': ['ಭೂಮಿ', 'bhūmi', '🌍', 'ಭೂಮಿ ಸೂರ್ಯನ ಸುತ್ತ ಸುತ್ತುತ್ತದೆ.', 'bhūmi sūryana sutta suttuttade', 'The earth goes around the sun.'],
        'ಮ': ['ಮರ', 'mara', '🌳', 'ಮರದ ಮೇಲೆ ಹಕ್ಕಿ ಇದೆ.', 'marada mēle hakki ide', 'There is a bird on the tree.'],
        'ಯ': ['ಯಂತ್ರ', 'yantra', '⚙️', 'ಯಂತ್ರ ಕೆಲಸ ಮಾಡುತ್ತದೆ.', 'yantra kelasa māḍuttade', 'The machine works.'],
        'ರ': ['ರೈಲು', 'railu', '🚂', 'ರೈಲು ವೇಗವಾಗಿ ಹೋಗುತ್ತದೆ.', 'railu vēgavāgi hōguttade', 'The train goes fast.'],
        'ಲ': ['ಲಡ್ಡು', 'laḍḍu', '🍬', 'ಲಡ್ಡು ತುಂಬಾ ಸಿಹಿಯಾಗಿದೆ.', 'laḍḍu tumbā sihiyāgide', 'The laddu is very sweet.'],
        'ವ': ['ವಿಮಾನ', 'vimāna', '✈️', 'ವಿಮಾನ ಆಕಾಶದಲ್ಲಿ ಹಾರುತ್ತದೆ.', 'vimāna ākāśadalli hāruttade', 'The aeroplane flies in the sky.'],
        'ಶ': ['ಶಂಖ', 'śaṅkha', '🐚', 'ಶಂಖದ ಶಬ್ದ ಜೋರಾಗಿದೆ.', 'śaṅkhada śabda jōrāgide', 'The conch’s sound is loud.'],
        'ಸ': ['ಸೂರ್ಯ', 'sūrya', '☀️', 'ಸೂರ್ಯ ಬೆಳಗ್ಗೆ ಉದಯಿಸುತ್ತಾನೆ.', 'sūrya beḷagge udayisuttāne', 'The sun rises in the morning.'],
        'ಹ': ['ಹಸು', 'hasu', '🐄', 'ಹಸು ಹಾಲು ಕೊಡುತ್ತದೆ.', 'hasu hālu koḍuttade', 'The cow gives milk.']
    },
    hi: {
        'अ': ['अनानास', 'anānās', '🍍', 'अनानास मीठा है।', 'anānās mīṭhā hai', 'The pineapple is sweet.'],
        'आ': ['आम', 'ām', '🥭', 'आम पीला और मीठा है।', 'ām pīlā aur mīṭhā hai', 'The mango is yellow and sweet.'],
        'इ': ['इंजन', 'iñjan', '🚂', 'रेल का इंजन तेज़ चलता है।', 'rel kā iñjan tez caltā hai', 'The train’s engine runs fast.'],
        'ई': ['ईंट', 'ī̃ṭ', '🧱', 'दीवार ईंट से बनती है।', 'dīvār ī̃ṭ se bantī hai', 'A wall is made of bricks.'],
        'उ': ['उल्लू', 'ullū', '🦉', 'उल्लू रात में जागता है।', 'ullū rāt mẽ jāgtā hai', 'The owl is awake at night.'],
        'ऊ': ['ऊन', 'ūn', '🧶', 'ऊन से स्वेटर बनता है।', 'ūn se sveṭar bantā hai', 'A sweater is made from wool.'],
        'ऋ': ['ऋषि', 'ṛṣi', '🧘', 'ऋषि जंगल में रहते हैं।', 'ṛṣi jaṅgal mẽ rahte haĩ', 'The sage lives in the forest.'],
        'ए': ['एक', 'ek', '☝️', 'मेरे पास एक कलम है।', 'mere pās ek kalam hai', 'I have one pen.'],
        'ऐ': ['ऐनक', 'ainak', '👓', 'दादा जी ऐनक पहनते हैं।', 'dādā jī ainak pahante haĩ', 'Grandfather wears glasses.'],
        'ओ': ['ओस', 'os', '💧', 'सुबह घास पर ओस होती है।', 'subah ghās par os hotī hai', 'In the morning there is dew on the grass.'],
        'औ': ['औरत', 'aurat', '👩', 'औरत बाज़ार जाती है।', 'aurat bāzār jātī hai', 'The woman goes to the market.'],
        'अं': ['अंगूर', 'aṅgūr', '🍇', 'अंगूर खट्टे-मीठे हैं।', 'aṅgūr khaṭṭe-mīṭhe haĩ', 'The grapes are sweet and sour.'],
        'क': ['कबूतर', 'kabūtar', '🕊️', 'कबूतर छत पर बैठा है।', 'kabūtar chat par baiṭhā hai', 'The pigeon is sitting on the roof.'],
        'ख': ['खरगोश', 'khargoś', '🐇', 'खरगोश गाजर खाता है।', 'khargoś gājar khātā hai', 'The rabbit eats a carrot.'],
        'ग': ['गाय', 'gāy', '🐄', 'गाय दूध देती है।', 'gāy dūdh detī hai', 'The cow gives milk.'],
        'घ': ['घड़ी', 'ghaṛī', '⌚', 'घड़ी समय बताती है।', 'ghaṛī samay batātī hai', 'The watch tells the time.'],
        'च': ['चम्मच', 'cammac', '🥄', 'मैं चम्मच से खाता हूँ।', 'maĩ cammac se khātā hū̃', 'I eat with a spoon.'],
        'छ': ['छतरी', 'chatrī', '☂️', 'बारिश में छतरी लो।', 'bāriś mẽ chatrī lo', 'Take an umbrella in the rain.'],
        'ज': ['जहाज़', 'jahāz', '🚢', 'जहाज़ समुद्र में चलता है।', 'jahāz samudra mẽ caltā hai', 'The ship sails on the sea.'],
        'झ': ['झंडा', 'jhaṇḍā', '🚩', 'स्कूल में झंडा लहराता है।', 'skūl mẽ jhaṇḍā lahrātā hai', 'The flag waves at school.'],
        'ट': ['टमाटर', 'ṭamāṭar', '🍅', 'टमाटर लाल है।', 'ṭamāṭar lāl hai', 'The tomato is red.'],
        'ठ': ['ठेला', 'ṭhelā', '🛒', 'ठेला सड़क पर खड़ा है।', 'ṭhelā saṛak par khaṛā hai', 'The handcart stands on the road.'],
        'ड': ['डाकिया', 'ḍākiyā', '📮', 'डाकिया चिट्ठी लाता है।', 'ḍākiyā ciṭṭhī lātā hai', 'The postman brings letters.'],
        'ढ': ['ढोल', 'ḍhol', '🥁', 'शादी में ढोल बजता है।', 'śādī mẽ ḍhol bajtā hai', 'The drum plays at the wedding.'],
        'त': ['तितली', 'titlī', '🦋', 'तितली फूल पर बैठी है।', 'titlī phūl par baiṭhī hai', 'The butterfly is sitting on the flower.'],
        'थ': ['थाली', 'thālī', '🍽️', 'थाली में खाना है।', 'thālī mẽ khānā hai', 'There is food on the plate.'],
        'द': ['दरवाज़ा', 'darvāzā', '🚪', 'दरवाज़ा खुला है।', 'darvāzā khulā hai', 'The door is open.'],
        'ध': ['धनुष', 'dhanuṣ', '🏹', 'राम के पास धनुष है।', 'rām ke pās dhanuṣ hai', 'Ram has a bow.'],
        'न': ['नल', 'nal', '🚰', 'नल से पानी आता है।', 'nal se pānī ātā hai', 'Water comes from the tap.'],
        'प': ['पतंग', 'pataṅg', '🪁', 'आसमान में पतंग उड़ती है।', 'āsmān mẽ pataṅg uṛtī hai', 'A kite flies in the sky.'],
        'फ': ['फूल', 'phūl', '🌸', 'फूल सुंदर है।', 'phūl sundar hai', 'The flower is beautiful.'],
        'ब': ['बकरी', 'bakrī', '🐐', 'बकरी घास खाती है।', 'bakrī ghās khātī hai', 'The goat eats grass.'],
        'भ': ['भालू', 'bhālū', '🐻', 'भालू को शहद पसंद है।', 'bhālū ko śahad pasand hai', 'The bear likes honey.'],
        'म': ['मछली', 'machlī', '🐟', 'मछली पानी में रहती है।', 'machlī pānī mẽ rahtī hai', 'The fish lives in water.'],
        'य': ['यज्ञ', 'yajña', '🔥', 'यज्ञ में आग जलती है।', 'yajña mẽ āg jaltī hai', 'A fire burns in the yajna.'],
        'र': ['रेल', 'rel', '🚆', 'रेल पटरी पर चलती है।', 'rel paṭrī par caltī hai', 'The train runs on the track.'],
        'ल': ['लड्डू', 'laḍḍū', '🍬', 'लड्डू बहुत मीठा है।', 'laḍḍū bahut mīṭhā hai', 'The laddu is very sweet.'],
        'व': ['वन', 'van', '🌲', 'वन में बहुत पेड़ हैं।', 'van mẽ bahut peṛ haĩ', 'There are many trees in the forest.'],
        'श': ['शेर', 'śer', '🦁', 'शेर जंगल का राजा है।', 'śer jaṅgal kā rājā hai', 'The lion is the king of the jungle.'],
        'स': ['सेब', 'seb', '🍎', 'सेब लाल है।', 'seb lāl hai', 'The apple is red.'],
        'ह': ['हाथी', 'hāthī', '🐘', 'हाथी बहुत बड़ा है।', 'hāthī bahut baṛā hai', 'The elephant is very big.']
    }
};
// And the other languages (2026-11-02, "make the last changes to all languages" once Kannada and Hindi were checked).
Object.assign(WORDS, require('./letterWords/south'), require('./letterWords/north'), require('./letterWords/world'), require('./letterWords/east'));
// And the letters that had none (2026-11-04, "give the word for that letter", all languages): a word that starts with
// it, or one with it inside (its 8th field, the part to colour). A letter's own word, where it had one, stays.
for (const [code, words] of Object.entries(require('./letterWords/more'))) WORDS[code] = { ...words, ...WORDS[code] };
// And the consonants with their vowel signs, two a lesson (2026-11-13): ಖಾ ಖಾರ, ಗಾ ಗಾಳಿಪಟ… (Kannada and Hindi).
for (const [code, words] of Object.entries(require('./letterWords/families'))) WORDS[code] = { ...words, ...WORDS[code] };

/** A course's letters, each with its word where it has one (`WORDS`). An empty sound is left out. */
const withWords = (code, groups) => (WORDS[code] ? groups.map((g) => ({ ...g, letters: g.letters.map((l) => {
    const w = WORDS[code][l.char];
    return w ? { ...l, word: w[0], ...(w[1] ? { wordSay: w[1] } : {}), pic: w[2], sentence: w[3], ...(w[4] ? { sentenceSay: w[4] } : {}), sentenceEn: w[5], ...(w[6] ? { inside: w[6] } : {}) } : l;
}) })) : groups);

const groupsOf = (code) => withWords(code, groupsOfScript(code));
const groupsOfScript = (code) => {
    if (SCRIPTS[code]) return indic(code);
    if (LATIN[code]) return latin(code);
    switch (code) {
        // And letter pairs, vowel teams and blends (2026-11-14).
        case 'en': return [...thirds(ENGLISH, [['letters-1', 'Letters A–I'], ['letters-2', 'Letters J–R'], ['letters-3', 'Letters S–Z']]), ...ENGLISH_MORE];
        case 'ru': return thirds(RUSSIAN, [['letters-1', 'Letters А–К'], ['letters-2', 'Letters Л–Х'], ['letters-3', 'Letters Ц–Я']]);
        case 'ar': return thirds(ARABIC, [['letters-1', 'Letters ا–ذ'], ['letters-2', 'Letters ر–غ'], ['letters-3', 'Letters ف–ي']]);
        case 'ur': return thirds(URDU, [['letters-1', 'Letters ا–ذ'], ['letters-2', 'Letters ر–ق'], ['letters-3', 'Letters ک–ے']]);
        case 'ja': return JAPANESE;
        case 'ko': return KOREAN;
        case 'zh': return CHINESE;
        default: return [];
    }
};

/*
 * Tulu's own letters — Tulu lipi, the Tulu-Tigalari script (Unicode 16.0, U+11380–U+113FF) — for the Tulu letters page
 * (2026-12-28, the owner: "give the Tulu lipi letters for the Tulu language"; the page showed Kannada's alphabet).
 * The letters by their Unicode names (UnicodeData.txt), each with the Kannada letter of the same sound: that is what
 * is shown beside it, and what the voice is given (`speak`), since no voice reads this script. The app draws them
 * with the Mallige Unicode font (OFL-1.1), which it carries, as few devices have a font for the script.
 *
 * Only the page of letters: the course's lessons, and what a learner types, stay in Kannada's letters — the way Tulu
 * is written in print today — as nobody has a keyboard for Tulu lipi. Unicode 16 has no short e or o of its own, so
 * ಎ and ಒ are not on the page. A reader of Tulu lipi should check it.
 */
const lipi = (from, kannada, says) => [...kannada].map((k, i) => ({ char: String.fromCodePoint(from + i), say: `${says[i]} · ${k}`, speak: k }));
const TULU_LIPI = [
    { id: 'vowels', title: 'Vowels', letters: [
        ...lipi(0x11380, 'ಅಆಇಈಉಊಋ', ['a', 'aa', 'i', 'ii', 'u', 'uu', 'ru']),
        { char: '\u{1138B}', say: 'e, ee · ಎ ಏ', speak: 'ಏ' }, { char: '\u{1138E}', say: 'ai · ಐ', speak: 'ಐ' },
        { char: '\u{11390}', say: 'o, oo · ಒ ಓ', speak: 'ಓ' }, { char: '\u{11391}', say: 'au · ಔ', speak: 'ಔ' },
        { char: '\u{11380}\u{113CC}', say: 'am · ಅಂ', speak: 'ಅಂ' }, { char: '\u{11380}\u{113CD}', say: 'ah · ಅಃ', speak: 'ಅಃ' }
    ] },
    { id: 'consonants-1', title: 'Consonants 1', letters: lipi(0x11392, 'ಕಖಗಘಙಚಛಜಝಞಟಠಡಢಣತಥ', ['ka', 'kha', 'ga', 'gha', 'nga', 'cha', 'chha', 'ja', 'jha', 'nya', 'ṭa', 'ṭha', 'ḍa', 'ḍha', 'ṇa', 'ta', 'tha']) },
    { id: 'consonants-2', title: 'Consonants 2', letters: lipi(0x113A3, 'ದಧನಪಫಬಭಮಯರಲವಶಷಸಹಳ', ['da', 'dha', 'na', 'pa', 'pha', 'ba', 'bha', 'ma', 'ya', 'ra', 'la', 'va', 'sha', 'ṣa', 'sa', 'ha', 'ḷa']) }
];
/** A course's letters page in a script of its own, where it is not the one its lessons are written in (Tulu); else null. */
const ownScript = (code) => (code === 'tcy' ? { script: 'Tulu lipi', groups: TULU_LIPI } : null);

module.exports = { groupsOf, kagunita, ownScript };
