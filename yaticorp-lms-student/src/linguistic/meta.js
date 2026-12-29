/**
 * Linguistic Ability — what the pages share that is not a component: the
 * colours (one per module, as units on the path), the levels, sound, and
 * playback of recordings.
 */
import { useEffect } from 'react';
import { previousPage } from '../hooks/useGoBack';
import { BookA, PenLine, BookOpen, Mic, Languages } from 'lucide-react';
import { mediaUrl } from './api';
import client from '../utils/api';
import { letterRev } from './letterVoice';
import { kokoroBlob, kokoroSupported } from '../lib/kokoro';

/** Bright flat colours: a face, the darker edge a button stands on, and a light tint. */
export const COLORS = {
    green: { face: '#58CC02', edge: '#58A700', light: '#D7FFB8', ink: '#58A700' },
    blue: { face: '#1CB0F6', edge: '#1899D6', light: '#DDF4FF', ink: '#1899D6' },
    red: { face: '#FF4B4B', edge: '#EA2B2B', light: '#FFDFE0', ink: '#EA2B2B' },
    gold: { face: '#FFC800', edge: '#E5A000', light: '#FFF5D3', ink: '#CD7900' },
    purple: { face: '#CE82FF', edge: '#A568CC', light: '#F4E5FF', ink: '#A568CC' },
    orange: { face: '#FF9600', edge: '#E08600', light: '#FFEAD2', ink: '#E08600' },
    grey: { face: '#E5E5E5', edge: '#B7B7B7', light: '#F7F7F7', ink: '#AFAFAF' }
};

export const MODULES = {
    vocabulary: { label: 'Vocabulary Builder', short: 'Vocabulary', icon: BookA, color: 'green', mascot: 'wave-hi', blurb: 'Words with Kannada meanings, matching pairs and spelling.', blurbIn: (l) => `Words with ${l} meanings, matching pairs and spelling.` },
    grammar: { label: 'Grammar Practice', short: 'Grammar', icon: PenLine, color: 'purple', mascot: 'thinking', blurb: 'Tenses, articles, pronouns, prepositions and sentences.' },
    reading: { label: 'Reading and Writing', short: 'Reading', icon: BookOpen, color: 'blue', mascot: 'presenting', blurb: 'Stories and articles to read, then sentences, emails and letters to write.' },
    speaking: { label: 'Speaking and Listening', short: 'Speaking', icon: Mic, color: 'orange', mascot: 'point-right', blurb: 'Everyday conversations to listen to, then record yourself.' },
    translation: { label: 'Translation Practice', short: 'Translation', icon: Languages, color: 'red', mascot: 'thumbs-up', blurb: 'Kannada → English and English → Kannada.', blurbIn: (l) => `${l} → English and English → ${l}.` }
};
export const MODULE_ORDER = ['vocabulary', 'grammar', 'reading', 'speaking', 'translation'];
// Each level is a section of the path, with its CEFR level. Named plainly since 2026-11-16 ("make it beginner");
// it was Rookie / Explorer / Achiever from 2026-10-24.
/** The sections a certificate is for (2026-11-18: two certificates, Beginner and Advanced): "Sections 1–3". */
export const sectionsText = (s = []) => (s.length > 1 ? `Sections ${s[0]}–${s[s.length - 1]}` : s.length ? `Section ${s[0]}` : '');

export const LEVELS = [
    // `named`: its level word written in the section's heading (2026-11-14). The level word (2026-11-16, the user: "section 1,
    // section 2 and section 3 will be Beginner, section 4 and section 5 will be Advanced"): two groups.
    // Beginner and Advanced by name on their heading cards (2026-11-18, the user: "name it as beginner, not only rookie"):
    // not `named`, so the word is not written twice.
    { id: 'beginner', label: 'Beginner', section: 'Beginner', cefr: 'A1', chip: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    // Two sections added and Intermediate shown again (2026-11-14, the user: "add more sections … six units in each").
    // `bare`: no heading card on the path (2026-11-16, the user: "remove these two cards" — Sections 2 and 3, part of Beginner).
    { id: 'elementary', label: 'Beginner', section: 'Daily life', cefr: 'A2', named: true, bare: true, chip: 'bg-sky-50 text-sky-700 ring-sky-200' },
    { id: 'intermediate', label: 'Beginner', section: 'Explorer', cefr: 'B1', named: true, bare: true, chip: 'bg-amber-50 text-amber-700 ring-amber-200' },
    { id: 'advanced', label: 'Advanced', section: 'Advanced', cefr: 'B2', chip: 'bg-rose-50 text-rose-700 ring-rose-200' },
    // No heading card either (2026-11-16, the user: "remove this card also" — Section 5, part of Advanced).
    { id: 'professional', label: 'Advanced', section: 'Work and the world', cefr: 'C1', named: true, bare: true, chip: 'bg-violet-50 text-violet-700 ring-violet-200' },
    // Sections 6–10 (2026-11-17, the user: "add more sections, in the end they should speak the language"; label Advanced,
    // no heading card, like Section 5).
    { id: 'everyday', label: 'Advanced', section: 'Everyday talk', cefr: 'C1', named: true, bare: true, chip: 'bg-teal-50 text-teal-700 ring-teal-200' },
    { id: 'services', label: 'Advanced', section: 'Getting things done', cefr: 'C1', named: true, bare: true, chip: 'bg-orange-50 text-orange-700 ring-orange-200' },
    { id: 'workplace', label: 'Advanced', section: 'Talking at work', cefr: 'C1', named: true, bare: true, chip: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
    { id: 'opinions', label: 'Advanced', section: 'Sharing your views', cefr: 'C2', named: true, bare: true, chip: 'bg-pink-50 text-pink-700 ring-pink-200' },
    { id: 'society', label: 'Advanced', section: 'The world around us', cefr: 'C2', named: true, bare: true, chip: 'bg-lime-50 text-lime-700 ring-lime-200' }
];
export const levelOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
/** The sections a course shows (all five since 2026-11-14). */
export const SHOWN_LEVELS = LEVELS.filter((l) => !l.hidden);
/** Whether a section of the path ends with an assessment that opens the next (2026-10-29). */
export const hasAssessment = (section) => !!section?.units?.some((u) => u.lessons?.some((l) => l.review === 'assessment'));
/* ── The student's own language ───────────────────────────────────────── */

/**
 * The languages a student can learn English from (asked 2026-10-23): the
 * letter shown for each, what the answer box says, and the browser's code for
 * it. Kannada is the original and the default.
 */
export const LANGS = {
    kn: { name: 'Kannada', native: 'ಕನ್ನಡ', mark: 'ಕ', placeholder: 'ಕನ್ನಡದಲ್ಲಿ ಬರೆಯಿರಿ…' },
    // Tulu (2026-12-26): written in Kannada's letters and read by Kannada's voice (LOCALES).
    tcy: { name: 'Tulu', native: 'ತುಳು', mark: 'ತು', placeholder: 'ತುಳುಟು ಬರೆಲೆ…' },
    hi: { name: 'Hindi', native: 'हिन्दी', mark: 'हि', placeholder: 'हिन्दी में लिखिए…' },
    ta: { name: 'Tamil', native: 'தமிழ்', mark: 'த', placeholder: 'தமிழில் எழுதுங்கள்…' },
    te: { name: 'Telugu', native: 'తెలుగు', mark: 'తె', placeholder: 'తెలుగులో రాయండి…' },
    ml: { name: 'Malayalam', native: 'മലയാളം', mark: 'മ', placeholder: 'മലയാളത്തിൽ എഴുതുക…' },
    mr: { name: 'Marathi', native: 'मराठी', mark: 'म', placeholder: 'मराठीत लिहा…' },
    bn: { name: 'Bengali', native: 'বাংলা', mark: 'বা', placeholder: 'বাংলায় লিখুন…' },
    gu: { name: 'Gujarati', native: 'ગુજરાતી', mark: 'ગુ', placeholder: 'ગુજરાતીમાં લખો…' },
    pa: { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', mark: 'ਪੰ', placeholder: 'ਪੰਜਾਬੀ ਵਿੱਚ ਲਿਖੋ…' },
    or: { name: 'Odia', native: 'ଓଡ଼ିଆ', mark: 'ଓ', placeholder: 'ଓଡ଼ିଆରେ ଲେଖନ୍ତୁ…' },
    ur: { name: 'Urdu', native: 'اردو', mark: 'ار', placeholder: 'اردو میں لکھیں…', rtl: true },
    en: { name: 'English', native: 'English', mark: 'En', placeholder: 'Type in English…' },
    es: { name: 'Spanish', native: 'Español', mark: 'Es', placeholder: 'Escribe en español…' },
    fr: { name: 'French', native: 'Français', mark: 'Fr', placeholder: 'Écrivez en français…' },
    de: { name: 'German', native: 'Deutsch', mark: 'De', placeholder: 'Schreib auf Deutsch…' },
    pt: { name: 'Portuguese', native: 'Português', mark: 'Pt', placeholder: 'Escreva em português…' },
    ru: { name: 'Russian', native: 'Русский', mark: 'Ру', placeholder: 'Пишите по-русски…' },
    ar: { name: 'Arabic', native: 'العربية', mark: 'ع', placeholder: 'اكتب بالعربية…', rtl: true },
    zh: { name: 'Chinese', native: '中文', mark: '中', placeholder: '用中文写…' },
    ja: { name: 'Japanese', native: '日本語', mark: '日', placeholder: '日本語で書いてください…' },
    ko: { name: 'Korean', native: '한국어', mark: '한', placeholder: '한국어로 쓰세요…' }
};
export const langOf = (code) => LANGS[code] || LANGS.kn;
/**
 * 'kn-en' is always "the student's language → the language learnt" (and
 * 'en-kn' the other way), whichever they are: English, or another course's.
 */
export const directionLabel = (dir, code = 'kn', target = 'en') => (dir === 'kn-en' ? `${langOf(code).name} → ${langOf(target).name}` : `${langOf(target).name} → ${langOf(code).name}`);
export const markOf = (code) => (code === 'en' ? 'EN' : langOf(code).mark);
export const shortDirection = (dir, code = 'kn', target = 'en') => (dir === 'kn-en' ? `${langOf(code).mark} → ${markOf(target)}` : `${markOf(target)} → ${langOf(code).mark}`);
/** A module's one-line description, naming the student's language (and the course's, for a course other than English). */
export const blurbOf = (module, code = 'kn', target = 'en') => {
    if (target !== 'en') {
        const [Y, X] = [langOf(code).name, langOf(target).name];
        return module === 'vocabulary' ? `${X} words with ${Y} meanings, and matching pairs.` : `${Y} → ${X} and ${X} → ${Y}.`;
    }
    return code !== 'kn' && MODULES[module]?.blurbIn ? MODULES[module].blurbIn(langOf(code).name) : MODULES[module]?.blurb;
};
/** The language a piece of text is written in, by its letters (for the right font); undefined for Latin letters. */
const SCRIPTS = [
    ['kn', /[ಀ-೿]/], ['hi', /[ऀ-ॿ]/], ['ta', /[஀-௿]/], ['te', /[ఀ-౿]/], ['ml', /[ഀ-ൿ]/],
    ['bn', /[ঀ-৿]/], ['gu', /[઀-૿]/], ['pa', /[਀-੿]/], ['or', /[଀-୿]/], ['ar', /[؀-ۿ]/],
    ['ru', /[Ѐ-ӿ]/], ['ja', /[぀-ヿ]/], ['zh', /[一-鿿]/], ['ko', /[가-힣㄰-㆏]/]
];
export const scriptOf = (text) => SCRIPTS.find(([, re]) => re.test(String(text || '')))?.[0];
/** The `lang` for text that may be in the student's language: theirs when its letters are theirs (Devanagari may be Marathi, Han Japanese). */
export const langFor = (text, code) => {
    const s = scriptOf(text);
    if (!s) return undefined;
    return code && (s === code || (s === 'hi' && code === 'mr') || (s === 'ar' && code === 'ur') || (s === 'zh' && code === 'ja') || (s === 'kn' && code === 'tcy')) ? code : s;
};
export const isRtl = (code) => !!LANGS[code]?.rtl;
/** The voice to read a language with ('ja' → 'ja-JP'): the same as each course's (the server's courses.js). */
const LOCALES = { en: 'en-IN', kn: 'kn-IN', tcy: 'kn-IN', hi: 'hi-IN', ta: 'ta-IN', te: 'te-IN', ml: 'ml-IN', mr: 'mr-IN', bn: 'bn-IN', gu: 'gu-IN', pa: 'pa-IN', or: 'or-IN', ur: 'ur-PK', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', ru: 'ru-RU', ar: 'ar-SA', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR' };
export const localeOf = (code) => LOCALES[code] || 'en-IN';
const LATIN = ['en', 'es', 'fr', 'de', 'pt'];
/** The voice for a word: by its letters (Kannada, Japanese…), else the language it is in when that is written in Latin letters, else English. */
export const tileVoice = (word, code) => localeOf(langFor(word, code) || (LATIN.includes(code) ? code : 'en'));
/** The device's language, when it is one the section offers (a phone set to Japanese suggests Japanese). */
export const deviceLanguage = (codes) => {
    try {
        const prefs = (typeof navigator !== 'undefined' && (navigator.languages?.length ? navigator.languages : [navigator.language])) || [];
        return prefs.map((l) => String(l || '').slice(0, 2).toLowerCase()).find((c) => codes.includes(c)) || null;
    } catch { return null; }
};
const ASKED_KEY = 'lingo:language-asked';
export const languageAsked = () => { try { return localStorage.getItem(ASKED_KEY) === '1'; } catch { return false; } };
export const markLanguageAsked = () => { try { localStorage.setItem(ASKED_KEY, '1'); } catch { /* private mode: asked again next visit */ } };

/* ── Sound ────────────────────────────────────────────────────────────── */

const SOUND_KEY = 'lingo:sound';
export const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch { return true; } };
export const setSoundOn = (on) => { try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* private mode: the choice lasts this visit */ } };

let audio = null;
/**
 * A short chime made by the browser itself (Web Audio): two rising notes for a
 * right answer, one low note for a wrong one, a little run for a finished
 * lesson. No sound files and nothing fetched.
 */
export const chime = (kind) => {
    if (!soundOn() || typeof window === 'undefined') return;
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audio = audio || new Ctx();
        const notes = kind === 'right' ? [[784, 0], [1047, 0.09]] : kind === 'wrong' ? [[220, 0], [196, 0.12]] : [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3]];
        for (const [freq, at] of notes) {
            const o = audio.createOscillator(); const g = audio.createGain();
            o.type = kind === 'wrong' ? 'triangle' : 'sine';
            o.frequency.value = freq;
            const t = audio.currentTime + at;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'wrong' ? 0.28 : 0.22));
            o.connect(g).connect(audio.destination);
            o.start(t); o.stop(t + 0.3);
        }
    } catch { /* no audio on this device */ }
};

/* ── Recordings ───────────────────────────────────────────────────────── */

/*
 * The device's voices. The browser lists them a moment after the page opens
 * (Chrome only after 'voiceschanged'), so the list is read again then.
 */
let voices = [];
const readVoices = () => { try { voices = window.speechSynthesis.getVoices() || []; } catch { voices = []; } };
if (typeof window !== 'undefined' && window.speechSynthesis) {
    readVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', readVoices);
}
const norm = (l) => String(l || '').toLowerCase().replace('_', '-');
/*
 * A woman's or a man's voice (2026-11-07, the user: "a woman's picture, a woman's voice; a man's picture, a man's
 * voice"). Browsers do not say which a voice is; its name does (Google UK English Female, Microsoft Heera, Rishi…).
 */
const FEMALE = /female|woman|girl|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|serena|veena|heera|kalpana|lekha|swara|neerja|aditi|raveena|kajal|sangeeta|shreya|pallavi|vani|monica|paulina|marisol|elvira|helena|laura|amelie|amélie|audrey|aurelie|denise|julie|hedda|katja|anna|alice|elsa|ellen|joana|luciana|francisca|milena|katya|irina|svetlana|kyoko|nanami|haruka|ayumi|ting-?ting|mei-?jia|sin-?ji|xiaoxiao|huihui|yaoyao|yuna|sunhi|heami|salma|zariyah|hoda|laila|dalia/i;
const MALE = /\bmale\b|\bman\b|david|mark|george|james|daniel|\balex\b|fred|\btom\b|oliver|arthur|aaron|rishi|ravi|hemant|prabhat|madhur|aarav|kumar|mohan|gagan|valluvar|jorge|diego|juan|pablo|thomas|yannick|henri|paul|markus|conrad|stefan|felipe|antonio|duarte|yuri|maxim|pavel|dmitri|otoya|ichiro|keita|kangkang|yunjian|yunxi|injoon|hamed|naayf|maged|tarik/i;
/** 'f' or 'm' by a voice's name; null when its name does not tell. */
export const genderOf = (v) => (FEMALE.test(v?.name || '') ? 'f' : MALE.test(v?.name || '') ? 'm' : null);
/** The device's voice for a language ('kn-IN': a Kannada voice), or null; a woman's or a man's first, when asked (`gender`). */
const voiceFor = (lang, gender = null) => {
    if (!voices.length) readVoices();
    const want = norm(lang), base = want.split('-')[0];
    const same = voices.filter((v) => norm(v.lang) === want), near = voices.filter((v) => norm(v.lang).split('-')[0] === base);
    return (gender && (same.find((v) => genderOf(v) === gender) || near.find((v) => genderOf(v) === gender))) || same[0] || near[0] || null;
};
/*
 * Kannada on a device with no Kannada voice (2026-10-31, "the Kannada voice is not audible"; most computers and
 * many phones have none): Kannada, Telugu and Devanagari sit in Unicode in the same order, so a Kannada word
 * written in Telugu or in Devanagari letters says the same, and the device's Telugu voice reads it — or else its
 * Hindi or Marathi one. All on the device: nothing is sent anywhere.
 */
const KN_FROM = 0x0c80, KN_TO = 0x0cff;
/*
 * Punjabi letters by a Hindi voice (2026-11-18, the user: "some are not pronounced correctly … each letter should be
 * properly pronounced"): Gurmukhi sits in Unicode in Devanagari's order (ਕ ↔ क, ਖ਼ ↔ ख़, ੜ ↔ ड़), so a letter
 * written in Devanagari says the same. Tippi (ੰ) is the bindu's nasal (ं); addak (ੱ) has no letter of its own there.
 */
const gurmukhiIn = (text) => [...String(text || '')].map((c) => {
    const n = c.codePointAt(0);
    if (n < 0x0a00 || n > 0x0a6f) return n === 0x0a70 ? 'ं' : n === 0x0a71 ? '' : c;
    return String.fromCodePoint(n - 0x100);
}).join('').replace(/स़/g, 'श').replace(/ल़/g, 'ळ'); // ਸ਼ ਲ਼ typed with a nukta: श ळ
const STAND_INS = {
    kn: [{ lang: 'te-IN', base: 0x0c00 }, { lang: 'hi-IN', base: 0x0900, hindi: true }, { lang: 'mr-IN', base: 0x0900 }],
    // Hindi on a device with no Hindi voice (2026-11-17, the user: "in Hindi no voice is heard"): a Marathi or Nepali one
    // reads the same Devanagari letters as they are.
    hi: [{ lang: 'mr-IN' }, { lang: 'ne-NP' }],
    // Not the Mac's Lekha (2026-11-18): she says ट and त, ड and द, ण and न alike, even in words — Punjabi letters
    // then come from Chrome's Google Hindi voice, or else the AI voice.
    pa: [{ lang: 'hi-IN', map: gurmukhiIn, avoid: /lekha/i }, { lang: 'mr-IN', map: gurmukhiIn, avoid: /lekha/i }]
};
/** A voice of `lang`'s language, not one `avoid` names; Google's first. */
const voiceAvoiding = (lang, avoid) => {
    if (!voices.length) readVoices();
    const ok = voices.filter((v) => norm(v.lang).split('-')[0] === norm(lang).split('-')[0] && !avoid.test(v.name || ''));
    return ok.find((v) => /google/i.test(v.name || '')) || ok[0] || null;
};
// Devanagari reads the short e and o (ಎ ಒ, ೆ ೊ) best as its own e and o.
const DEVANAGARI_SHORT = { 'ऎ': 'ए', 'ऒ': 'ओ', 'ॆ': 'े', 'ॊ': 'ो' };
// A Hindi voice has no ḷa, ṟa or ḻa (Marathi's does): the nearest sound it says (2026-10-31, "the correct pronunciation").
const HINDI_NEAREST = { 'ळ': 'ल', 'ऱ': 'र', 'ऴ': 'ल', 'ऩ': 'न' };
/** Kannada text in another script of the family (`base`: that script's first code point); other letters kept. */
export const kannadaIn = (text, base, hindi = false) => {
    const out = [...String(text || '')].map((c) => {
        const n = c.codePointAt(0);
        if (n < KN_FROM || n > KN_TO) return c;
        const o = String.fromCodePoint(n - KN_FROM + base);
        if (base !== 0x0900) return o;
        const d = DEVANAGARI_SHORT[o] || o;
        return hindi ? HINDI_NEAREST[d] || d : d;
    }).join('');
    // A Hindi or Marathi voice drops a word's last "a" (ಚಿಕ್ಕ → "chikk", ದೊಡ್ಡ → "dodd"); Kannada says it
    // (2026-11-16). A word ending on a bare consonant gets the vowel sign ा so the voice keeps it.
    return base === 0x0900 ? out.replace(/([\u0915-\u0939\u0958-\u095F]\u093C?)(?=$|[\s,.;:!?।'"’”)-])/gu, '$1\u093E') : out;
};
/** The voice to read `lang` with: its own, or a stand-in reading it in that one's letters; null when there is neither. */
const readerFor = (lang, gender = null) => {
    const own = voiceFor(lang, gender);
    if (own) return { voice: own, lang, map: (t) => t };
    for (const s of STAND_INS[norm(lang).split('-')[0]] || []) {
        const v = s.avoid ? voiceAvoiding(s.lang, s.avoid) : voiceFor(s.lang, gender);
        // Its letters as the stand-in reads them: Punjabi's in Devanagari, Kannada's in Telugu or Devanagari; Hindi's as they are.
        if (v) return { voice: v, lang: s.lang, map: s.map || (s.base ? (t) => kannadaIn(t, s.base, !!s.hindi) : (t) => t) };
    }
    return null;
};
/**
 * Whether the browser can read text in `lang` (2026-10-26: Kannada was silent
 * on a computer with no Kannada voice, with nothing said). While the voices
 * are not listed yet, it is given the benefit of the doubt.
 */
// A language the server's voices read is never "no voice on this device" (2026-12-22: Bengali's letters page said so on
// a laptop with no Bengali voice, while the server was making the sound): play() sends it to the server there too.
export const canSpeakIn = (lang) => usesServerVoice(lang) || SERVER_LANGS.has(norm(lang).split('-')[0]) || (typeof window !== 'undefined' && !!window.speechSynthesis && (!voices.length || !!readerFor(lang)));

/*
 * Every language AI4Bharat's Indic Parler-TTS speaks — English and the Indian languages — is read by it, on the
 * server (/api/tts), and only by it (2026-11-05, user: "don't use device audio at all, use this only"). Each clip
 * is kept for the visit, and on the server for everyone. The device's voice is left only for the languages the
 * model has no voice for (Spanish, Japanese, …), which would otherwise be silent.
 */
// And the languages Kokoro reads on the server (2026-12-22): Spanish, French, Portuguese, Japanese and Chinese, which
// the device's voice read till now. Which engine reads which is the server's to say (its tts/engines.js); a language
// it has no voice for, or a clip it cannot make, is read by the device's voice (play, readAloud).
// And the ones Piper reads there (2026-12-23): German, Russian and Arabic; Korean by MeloTTS (2026-12-24).
const SERVER_LANGS = new Set(['as', 'bn', 'en', 'gu', 'hi', 'kn', 'ml', 'mr', 'ne', 'or', 'pa', 'sa', 'ta', 'te', 'ur', 'es', 'fr', 'pt', 'ja', 'zh', 'de', 'ru', 'ar', 'ko']);
const clips = new Map(); // key → Promise of the clip's object URL (made, or being made)
let playing = null; let asked = 0;
/*
 * The AI voices for now only in a build (2026-11-12, the user: "add system audio, temporarily disable the TTS package —
 * for development"): on `npm run dev` the device's own voice reads everything and no unit's audio pack is asked for
 * (aiVoiceOn false). VITE_AI_VOICE=on (in .env.development.local) brings them back in development; a build has them.
 */
const ENV = import.meta.env || {};
// Off in development again (2026-11-26, the user: "use the device voice for the testing — the TTS takes so much time
// to make the voice"): `npm run dev` reads everything in the device's voice, with no audio packs; a build keeps the AI
// voice (2026-11-17, "in Multilingo use the TTS voice"). VITE_AI_VOICE=on in .env.development.local turns it on in dev.
const AI_VOICE = !ENV.DEV || ENV.VITE_AI_VOICE === 'on';
// On (2026-11-06, user: "use the tts inside this project"). Set false to fall back to the device voice.
const SERVER_VOICE_ON = AI_VOICE;
// Whether the device's own voice may read a text the recorded voices could not make (2026-12-23). On unless
// VITE_DEVICE_FALLBACK=off: then a failed clip shows the speaker's error and is asked for again by a tap.
const DEVICE_FALLBACK = ENV.VITE_DEVICE_FALLBACK !== 'off';
// Where it is needed (2026-11-17, "use tts where it is needed"): in development too, a language the device has no
// voice of its own for (Kannada on a Mac, read by a Hindi stand-in that drops its sounds) goes to the AI voice; one
// it can say keeps the device's voice. If the voice service does not answer, play() falls back to the device anyway.
// Whether the device's voice can read `lang` at all: its own voice, or a stand-in's (readerFor); yes while the voices are not listed yet.
// A language the server's voices read and this device has no voice for at all (Malayalam on a Mac): the server's voice
// reads it, in a local run too — the device's would say nothing (play, 2026-11-17; a story read aloud, 2026-12-23).
const noVoiceHere = (lang) => SERVER_LANGS.has(norm(lang).split('-')[0]) && typeof window !== 'undefined' && !!window.speechSynthesis && voices.length > 0 && !readerFor(lang);
const canDeviceSay = (lang) => typeof window !== 'undefined' && !!window.speechSynthesis && (!voices.length || !!readerFor(lang));
const deviceHasOwn = (lang) => typeof window !== 'undefined' && !!window.speechSynthesis && !!voiceFor(lang);
const usesServerVoice = (lang) => AI_VOICE && SERVER_LANGS.has(norm(lang).split('-')[0]) && (SERVER_VOICE_ON || !deviceHasOwn(lang));
const base = (lang) => norm(lang).split('-')[0];
/*
 * The Hindi stories in Kokoro's voices (2026-11-18, the user: "use Kokoro for the Hindi stories section completely"):
 * every line recorded ahead (scripts/storyHindiKokoro.mjs) into public/linguistic/story-hi, each person in their own
 * Hindi voice. Its index — "<text>|<voice spec>" → file — is fetched once; a line found there plays that recording,
 * on any device and before any other voice.
 */
const STORY_HI_DIR = `${ENV.BASE_URL || '/'}linguistic/story-hi/`;
let storyHi = null; // { byKey, byText }
if (typeof window !== 'undefined' && typeof fetch === 'function') {
    fetch(`${STORY_HI_DIR}index.json`).then((r) => (r.ok ? r.json() : null)).then((index) => {
        if (!index) return;
        const byText = {};
        for (const [k, f] of Object.entries(index)) { const t = k.slice(0, k.lastIndexOf('|')); if (!byText[t]) byText[t] = f; }
        storyHi = { byKey: index, byText };
    }).catch(() => {});
}
/*
 * The Letters audio inside the app (2026-12-07, the user: "letters must speak at once, without the download"): every
 * Indian-language course's letters and its Letters lessons' sentences, made small and shipped in public/linguistic/
 * letters (the server's scripts/bundleLetterAudio.js). A clip found there plays at once, needs no download and no voice
 * service. A course whose letters the server has recorded again since (letterRev newer) asks the server, as before.
 */
const LETTERS_DIR = `${ENV.BASE_URL || '/'}linguistic/letters/`;
let lettersBundle = null; // { revs: { lang: rev }, clips: { "lang|text": file } }
const lettersBundleP = typeof window !== 'undefined' && typeof fetch === 'function'
    ? fetch(`${LETTERS_DIR}index.json`).then((r) => (r.ok ? r.json() : null)).then((x) => { lettersBundle = x?.clips ? x : null; }).catch(() => {})
    : Promise.resolve();
/** Resolves once the bundled letters' index has loaded (or could not be). */
export const lettersBundleReady = () => lettersBundleP;
/** The bundled clip of `text` (a URL in the app), or null. Only the plain voice; never English (Kokoro). */
const bundledClip = (text, lang, voice) => {
    if (!lettersBundle || !text || !plainVoice(voice)) return null;
    const l = base(lang);
    if (l === 'en' || letterRev(l) > (Number(lettersBundle.revs?.[l]) || 0)) return null;
    const f = lettersBundle.clips[`${l}|${String(text).normalize('NFC').trim()}`];
    return f ? `${LETTERS_DIR}${f}` : null;
};
/** Whether every one of these [text, lang] is in the app already (the letters page then needs no download screen). */
export const allBundled = (items) => items.length > 0 && items.every(([t, l, v]) => bundledClip(t, l, v));
/** The Kokoro recording of a Hindi story line (its own speaker's voice when there is one), or null. */
const storyClip = (text, lang, voice) => {
    if (!storyHi || !text || base(lang) !== 'hi') return null;
    const t = String(text).trim();
    const f = storyHi.byKey[`${t}|${voice || 'f'}`] || storyHi.byText[t];
    return f ? `${STORY_HI_DIR}${f}` : null;
};
/*
 * English is spoken by Kokoro-82M in the browser itself (2026-11-07): the model is downloaded once, kept on the
 * device, and makes each clip locally, with no call to the server. If it cannot load, the server voice reads it.
 */
const KOKORO_ON = AI_VOICE;
const usesKokoro = (lang) => KOKORO_ON && base(lang) === 'en' && kokoroSupported();
// `voice`: 'f' (the default) or 'm', a man's, with how it is said after a colon — 'm:mood-sad,pitch-low' (2026-11-12:
// a story's people in their own voices, with their feelings). speechText.js (voiceSpec) makes them.
const plainVoice = (voice) => !voice || voice === 'f';
/*
 * A letter's clip said once (2026-11-12, the user: "don't pronounce the one letter two times"): the voice service now
 * keeps only its first burst, and the letters it had made were trimmed so. Asked for afresh — v3 and a key of its own —
 * past the copies of the old ones on the device and in the browser's cache. (Kokoro's English letters are made here.)
 */
// v5 (2026-11-19, the owner: "after a word it feels odd, like 'aah'"): the server now keeps every clip tidied — ended
// where its text ends (its tts/tidy.js) — so every clip it makes, a word as much as a letter, is asked for once more,
// past the copies on the device and in the browser's cache. (Kokoro's English, made on the device, is not touched.)
const SERVER_CLIP_V = 5;
// A letter (up to 3 characters) also carries the revision of its language's recorded letters (letterVoice.js): the
// server records letters with care and may record one again, and the new one is then asked for by itself.
const letterTag = (text, lang) => ([...String(text).trim()].length <= 3 ? `r${letterRev(lang)}` : '');
const clipV = (text, lang) => (usesKokoro(lang) ? 2 : `${SERVER_CLIP_V}${letterTag(text, lang)}`);
const clipKey = (text, lang, voice) => `${usesKokoro(lang) ? 'kokoro:' : `tidy${SERVER_CLIP_V}${letterTag(text, lang)}:`}${base(lang)}|${String(text).trim()}${!plainVoice(voice) ? `|${voice}` : ''}`;
/*
 * English people in their own Kokoro voices (2026-11-13, the story film: "résumé, certificates — not pronounced
 * right" in the old Indian-English recordings): the narrator and women af_heart, men am_michael, an older man (a low,
 * slow voice spec) bm_george a little slower, an older woman bf_emma, a child af_nicole / am_puck.
 */
const kokoroVoiceOf = (spec) => {
    const s = String(spec || 'f');
    const man = s.startsWith('m'), low = s.includes('pitch-low'), high = s.includes('pitch-high'), slow = s.includes('pace-slow');
    const voice = man ? (low ? 'bm_george' : high ? 'am_puck' : 'am_michael') : (low ? 'bf_emma' : high ? 'af_nicole' : 'af_heart');
    return { voice, speed: slow ? 0.9 : 1 };
};
const fromServer = (text, lang, voice, timeout = 600000) => client.get('/tts', { params: { text: String(text).trim(), lang: base(lang), v: clipV(text, lang), ...(plainVoice(voice) ? {} : { voice }) }, responseType: 'blob', timeout }).then((r) => r.data);
// English (2026-12-22): Kokoro on the server first — the same voices, with nothing for the device to download — and
// when the server has no answer within 20 s (off, busy, or no connection), Kokoro in the browser as before.
const makeClip = (text, lang, voice) => (usesKokoro(lang) ? fromServer(text, lang, voice, 20000).catch((e) => { console.warn('[tts] English from the server failed, Kokoro in the browser reads it:', e?.response?.status || e?.message); return kokoroBlob(text, kokoroVoiceOf(voice)); }) : fromServer(text, lang, voice));
/*
 * Clips are kept on the device too (2026-11-06, the audio pack): in the browser's Cache Storage, so a unit's
 * audio downloaded once plays at once on every later visit, with no wait on the voice service.
 */
const VOICE_CACHE = 'lingo-voice-v2'; // v2 (2026-11-11): v1 held clips with made-up speech after short words
const cacheReq = (key) => new Request(`/__lingo-voice/${encodeURIComponent(key)}`);
// Device storage can hang (seen in Incognito, 2026-11-06): every call gives up after 2 s and the clip comes from the server.
const within = (p, ms = 2000) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(() => r(null), ms))]);
let cacheP = null;
const openCache = () => {
    if (typeof caches === 'undefined') return Promise.resolve(null);
    // Kept for good (2026-11-11, user: "every clip should save in the user's device"): asks the browser not to
    // clear the saved audio when the device runs low on space.
    if (!cacheP) { try { navigator.storage?.persist?.().catch(() => {}); } catch { /* not offered */ } }
    if (!cacheP) cacheP = within(caches.open(VOICE_CACHE)).then((c) => { if (!c) cacheP = null; return c; });
    return cacheP;
};
const fromDevice = async (key) => {
    const c = await openCache();
    const hit = c ? await within(c.match(cacheReq(key))) : null;
    return hit ? within(hit.blob(), 5000) : null;
};
const toDevice = async (key, blob) => {
    const c = await openCache();
    if (c) await within(c.put(cacheReq(key), new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } })), 5000);
};
const serverClip = (text, lang, voice) => {
    const key = clipKey(text, lang, voice);
    const inApp = !clips.has(key) && bundledClip(text, lang, voice);
    if (inApp) return Promise.resolve(inApp);
    if (!clips.has(key)) {
        const job = fromDevice(key).then((kept) => kept || makeClip(text, lang, voice)
            .then((blob) => { toDevice(key, blob); return blob; }))
            .then((blob) => URL.createObjectURL(blob));
        job.catch(() => clips.delete(key)); // a failed clip is asked for again next time
        clips.set(key, job);
    }
    return clips.get(key);
};
/** The AI voice's clip of `text` (a blob URL, made or taken from the device), or null when that language has none. */
export const aiClip = (text, lang, voice) => {
    const r = text ? courseSpeech(text, lang, voiceCourse) : null; // the same text the audio pack downloaded
    return r && usesServerVoice(r[1]) ? serverClip(r[0], r[1], voice) : null;
};
/**
 * An English clip whatever the course is (2026-11-17, IELTS): aiClip reads only the course's own language, so on a
 * Malayalam course the IELTS recordings were silent. Same voices and the same device cache. `voice`: 'f' or 'm'.
 */
export const englishClip = (text, voice = 'f') => (text && String(text).trim() ? serverClip(String(text).trim(), 'en-IN', voice) : Promise.reject(new Error('No text')));
/** Whether lessons are read by the AI voice (and so need their audio downloaded first). */
export const aiVoiceOn = () => SERVER_VOICE_ON;
/** A clip the server has already made, or null (204) without waiting for the voice model. */
// At most three clip downloads at once across the whole app (2026-11-14): the browser keeps only six connections
// to the server, and the rest are for the lesson itself (answer checks, pages).
let clipFetches = 0; const waiting = [];
const slot = () => (clipFetches < 3 ? (clipFetches++, Promise.resolve()) : new Promise((r) => waiting.push(r)));
const free = () => { const next = waiting.shift(); if (next) next(); else clipFetches--; };
const keptOnServer = async (text, lang, voice) => {
    await slot();
    try {
        const r = await client.get('/tts', { params: { text: String(text).trim(), lang: base(lang), v: clipV(text, lang), cached: 1, ...(plainVoice(voice) ? {} : { voice }) }, responseType: 'blob', timeout: 30000 });
        return r.status === 204 || !r.data?.size ? null : r.data;
    } finally { free(); }
};
/** Ask the server to make these clips (answered at once); they are fetched with keptOnServer when ready. */
const prepareOnServer = async (list) => {
    for (let i = 0; i < list.length; i += 80) {
        const items = list.slice(i, i + 80).map(([text, lang, , voice]) => ({ text: String(text).trim(), lang: base(lang), ...(plainVoice(voice) ? {} : { voice }) }));
        try { await client.post('/tts/prepare', { items }, { timeout: 15000 }); } catch { /* asked again on the next round */ }
    }
};
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Download clips to the device: `items` [[text, lang], …]; those already on the device are skipped.
 * First every clip the server has already made is fetched (fast, eight at a time); then every clip still
 * missing is made — by the voice service, eight at once so it makes them in one batch, and English by Kokoro
 * on the device — and kept (2026-11-11, user: "before a lesson opens make sure the voices are ready").
 * on: { onProgress(done, total), signal: { stopped } }. Resolves to { total, failed }.
 */
export const downloadClips = async (items, on = {}) => {
    const seen = new Set(); const todo = [];
    // on.background (2026-11-13, "the whole app lags"): only what the server makes — never Kokoro, which makes
    // English on this device and keeps it busy — and three at a time instead of eight. What is left out is counted.
    let skipped = 0;
    for (const [text, lang = 'en-IN', voice] of items || []) {
        if (!text || !String(text).trim() || !usesServerVoice(lang)) continue;
        // English (Kokoro) too since it runs in a Web Worker (2026-11-13): the page no longer waits on it.
        const key = clipKey(text, lang, voice);
        if (!seen.has(key)) { seen.add(key); todo.push([text, lang, key, voice]); }
    }
    const width = on.background ? 3 : 8;
    let done = 0, failed = 0, serviceDown = false; const missing = [];
    on.onProgress?.(0, todo.length);
    const tick = () => { done++; on.onProgress?.(done, todo.length); };
    const run = async (list, n, fn) => {
        let next = 0;
        const worker = async () => {
            while (next < list.length && !on.signal?.stopped) {
                const item = list[next++];
                try { await fn(...item); } catch (e) {
                    failed++; tick(); console.error("[voice] clip failed:", item[1], JSON.stringify(item[0]), e);
                    // 502/503 from /api/tts: the voice service itself is off, not the student's connection.
                    if ([502, 503].includes(e?.response?.status)) serviceDown = true;
                }
            }
        };
        await Promise.all(Array.from({ length: n }, worker));
    };
    // 1. Already made: on the device, or on the server.
    await run(todo, width, async (text, lang, key, voice) => {
        if (bundledClip(text, lang, voice)) return tick(); // in the app already
        if (clips.has(key)) { await clips.get(key); return tick(); }
        if (await fromDevice(key)) return tick();
        const blob = usesKokoro(lang) ? null : await keptOnServer(text, lang, voice);
        if (!blob) { missing.push([text, lang, key, voice]); return; }
        await toDevice(key, blob);
        if (!clips.has(key)) clips.set(key, Promise.resolve(URL.createObjectURL(blob)));
        tick();
    });
    // 2. Not made yet (2026-11-14): English made here by Kokoro; the rest asked of the server in one request, then
    // fetched as each is made — no connection held open while the model works, so the lesson never waits behind it.
    const english = missing.filter(([, lang]) => usesKokoro(lang));
    let left = missing.filter(([, lang]) => !usesKokoro(lang));
    await run(english, Math.min(width, 2), async (text, lang, key, voice) => { await serverClip(text, lang, voice); tick(); });
    const until = Date.now() + 20 * 60000;
    for (let round = 0; left.length && !on.signal?.stopped && Date.now() < until; round += 1) {
        if (round % 10 === 0) await prepareOnServer(left); // asked again now and then, in case the server restarted
        await nap(round ? 3000 : 1500);
        const still = [];
        await run(left, 3, async (text, lang, key, voice) => {
            const blob = await keptOnServer(text, lang, voice).catch(() => null);
            if (!blob) { still.push([text, lang, key, voice]); return; }
            await toDevice(key, blob);
            if (!clips.has(key)) clips.set(key, Promise.resolve(URL.createObjectURL(blob)));
            tick();
        });
        left = still;
    }
    failed += left.length;
    return { total: todo.length, failed, skipped, serviceDown };
};

/*
 * Made ahead (2026-11-05, user: "when the page is open convert all text into audio, don't wait for the click"):
 * every text a page can read is queued as the page opens, one at a time in page order, so a tap plays at once.
 * A tap on one not made yet asks for it straight away, ahead of the queue. Leaving the page drops what it queued
 * and has not started.
 */
const queue = [];
let fetching = false;
const pump = () => {
    if (fetching) return;
    const job = queue.shift();
    if (!job) return;
    fetching = true;
    serverClip(job.text, job.lang, job.voice).catch(() => {}).finally(() => { fetching = false; pump(); });
};
/** Queue clips to be made: `items` is [[text, lang], …]. Returns a function that drops those not started. */
export const prefetch = (items) => {
    const mine = [];
    for (const [text, lang = 'en-IN', voice] of items || []) {
        // Also a language this device has no voice for (noVoiceHere), which play() sends to the server's voice too.
        if (!text || !String(text).trim() || !(usesServerVoice(lang) || noVoiceHere(lang)) || storyClip(text, lang, voice) || bundledClip(text, lang, voice)) continue;
        const key = clipKey(text, lang, voice);
        if (clips.has(key) || queue.some((q) => q.key === key)) continue;
        const job = { key, text, lang, voice };
        queue.push(job); mine.push(job);
    }
    pump();
    return () => { for (const j of mine) { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); } };
};
// What a lesson screen can read aloud: speechText.js (pure, so the server's audio script uses it too).
export { stepSpeech, readingSpeech, comicWords, comicSpeech } from './speechText';
import { sentencesOf, courseSpeech, spokenForm } from './speechText';
/** The course being learnt ('kn', 'en', …): a course in an Indian language reads only its own language. */
let voiceCourse = 'en';
export const setVoiceCourse = (target) => { voiceCourse = target || 'en'; };
/** In a component: make its clips ahead while it is open. `items` as prefetch; re-queued when `deps` change. */
export const usePrefetch = (items, deps) => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => prefetch(items), deps);
};
const stopAll = () => {
    try { playing?.pause(); } catch { /* already stopped */ }
    playing = null;
    try { window.speechSynthesis?.cancel(); } catch { /* no voices */ }
};

/*
 * The mascot speaking (2026-11-07, the user: "the mascot's lips moving when the voice is heard, like Duolingo — for a
 * sentence, its words"): what the app's own voice is saying now — on from its start, a count of the words said so far
 * (the browser tells each word as it is reached), off at its end. A recording playing counts too. A woman or a man
 * speaking (`gender`: the conversation's people) is not the mascot.
 */
let talk = { on: false, word: 0, id: 0 };
let talkIds = 0;
const talkers = new Set();
/** Called with { on, word } whenever the mascot starts or stops speaking or reaches a word; returns how to stop listening. */
export const onTalk = (fn) => { talkers.add(fn); return () => { talkers.delete(fn); }; };
export const talkNow = () => talk;
const tell = (next) => { talk = { ...talk, ...next }; talkers.forEach((f) => f(talk)); };
/** A new voice: the mascot's (its start, words and end told), or a person's (the mascot quiet). */
const voiceOf = (gender, text) => {
    const id = ++talkIds;
    if (gender) { if (talk.on) tell({ on: false, id }); return null; }
    const off = () => { if (talk.id === id && talk.on) tell({ on: false }); };
    // Should the browser never say it ended (a voice cut off), quiet again after about as long as the text takes.
    setTimeout(off, 1500 + [...String(text || '')].length * 120);
    return { start: () => tell({ on: true, word: 0, id }), word: () => { if (talk.id === id && talk.on) tell({ word: talk.word + 1 }); }, off };
};
/** A clip playing (a recording or an AI voice's): the mascot's mouth moves from its start to its end. */
const talkWith = (a, gender, text) => {
    const v = voiceOf(gender, text);
    if (v) { a.addEventListener('playing', v.start); for (const e of ['ended', 'pause', 'error']) a.addEventListener(e, v.off); }
};

/**
 * Play a recording; with none, Indic Parler-TTS reads the text (the languages
 * it speaks), or else the device's voice. `on` tells the caller when the clip
 * is being made, playing, done, or could not be made:
 * { onLoading(bool), onError(message) }. Returns the Audio element or null.
 */
export const play = (src, text, lang = 'en-IN', on = {}) => {
    // Slowly (2026-11-06, tap what you hear: the turtle) and a woman's or a man's voice (2026-11-07, the conversation's
    // two people) — kept in the merge with the AI voices (2026-11-11): a person speaking is the device's woman or man.
    const { rate = null, gender = null, voice = null } = on;
    // The voice switched off (2026-12-21, the user: "when it is off the voice must not work inside the language, only
    // when it is on"): nothing is said anywhere in the section — a tapped speaker too.
    if (!soundOn()) { stopAll(); return null; }
    const me = ++asked;
    // The page it was asked on (2026-11-18, the user: "why is it pronouncing some long sentence" on the letters page): a
    // clip still being made when the student moves on — a lesson's sentence, say — is not played on the next page.
    const page = typeof window !== 'undefined' ? window.location.pathname : '';
    const moved = () => typeof window !== 'undefined' && window.location.pathname !== page;
    // English text is read by Kokoro even when an older recording exists (2026-11-07).
    if (src && !(text && usesKokoro(lang))) {
        stopAll();
        const a = new Audio(mediaUrl(src));
        playing = a;
        if (rate) a.playbackRate = rate;
        talkWith(a, gender, text || 'a recording');
        a.play().catch(() => {});
        return a;
    }
    // A capital letter alone (a word tile "A"): said as "a", not "capital A" (2026-11-27).
    if (text) text = spokenForm(text);
    // `any`: a tile read in its own language whatever the course is (the matching pairs, 2026-11-16).
    if (text && !on.any) {
        const r = courseSpeech(text, lang, voiceCourse);
        if (!r) return null; // English beside a Kannada word, say: not read
        [text, lang] = r;
    }
    // A Hindi story line: its Kokoro recording, whatever the voice settings (2026-11-18).
    const story = storyClip(text, lang, voice);
    if (story) {
        stopAll();
        const a = new Audio(story);
        playing = a;
        if (rate) a.playbackRate = rate;
        talkWith(a, gender, text);
        a.play().catch(() => {});
        return a;
    }
    // A Punjabi letter alone (ਕ, ਆ, ਅਂ): the device's voice — Punjabi's own, else a Hindi one reading it in Devanagari
    // (2026-11-18). The AI voice, made for sentences, says a lone letter wrong or adds made-up words ("ka katikatha hai").
    if (text && !gender && norm(lang).startsWith('pa') && /^[\u0A00-\u0A7F]{1,3}$/u.test(text.trim())
        && typeof window !== 'undefined' && window.speechSynthesis && readerFor(lang)) {
        // Silent (2026-11-18, "some words have no voice": Chrome's Google voice needs the internet and at times drops
        // a sound): not started within 1.5 s, the AI voice says it instead.
        if (!on.noDevice) {
            const again = () => { if (me === asked && !moved()) play(null, text, lang, { ...on, any: true, noDevice: true }); };
            deviceSay(text.trim(), lang, null, { rate, onFail: again });
            return null;
        }
    }
    // A woman or a man speaking (the conversation's people): the device's voice of theirs — the AI voice has one voice.
    // A man speaking: the TTS voice's man (2026-11-17, no device voice).
    const spec = voice || (gender === 'm' ? 'm' : null);
    // Or a language the device has no voice for at all (Hindi on a laptop with none, 2026-11-17): the server's voice, in a
    // local run too — rather than an English voice handed Devanagari, which says nothing.
    const noDeviceVoice = noVoiceHere(lang);
    // A clip inside the app (the Letters audio) plays in a local run too, ahead of the device's voice.
    if (text && (usesServerVoice(lang) || noDeviceVoice || bundledClip(text, lang, spec))) {
        stopAll();
        on.onLoading?.(true);
        serverClip(text, lang, spec).then((url) => {
            on.onLoading?.(false);
            if (me !== asked || moved()) return; // tapped something else meanwhile
            const a = new Audio(url);
            playing = a;
            if (rate) a.playbackRate = rate;
            talkWith(a, gender, text);
            a.play().catch(() => {});
        }).catch((e) => {
            on.onLoading?.(false);
            if (me !== asked || moved()) return;
            // No AI voice could make it (2026-12-22): the device's own voice reads it, when it has one for the language.
            // Never silently (2026-12-23): it is said in the console and to the page (`lingo:voice-fallback`, onFallback),
            // and VITE_DEVICE_FALLBACK=off switches it off — the speaker then shows its error, to be tapped again.
            if (DEVICE_FALLBACK && canDeviceSay(lang)) {
                console.warn(`[tts] no recorded voice for this ${base(lang)} text (${e?.response?.status || e?.message || 'failed'}): the device's voice reads it.`);
                on.onFallback?.('device');
                try { window.dispatchEvent(new CustomEvent('lingo:voice-fallback', { detail: { lang: base(lang), reason: e?.response?.data?.code || e?.response?.status || 'failed' } })); } catch { /* no window */ }
                deviceSay(text, lang, null, { rate, gender });
                return;
            }
            on.onError?.(e?.response?.status === 503 ? 'The voice service is not set up.' : 'The voice could not be made. Try again.');
        });
        return null;
    }
    deviceSay(text, lang, null, { rate, gender });
    return null;
};
/**
 * Read texts aloud one sentence after another (a story, a passage, a conversation), each sentence a clip: the
 * first plays as soon as it is made while the rest are made, so a long story starts at once (2026-11-05: the
 * stories were read by the device's voice). `texts` may be a list of [text, lang] (a conversation's lines) or of
 * texts in `lang`. on: { onLoading(bool), onLine(i) the text being read, onEnd() }. Returns stop().
 */
export const readAloud = (texts, lang = 'en-IN', on = {}) => {
    stopAll();
    // The voice switched off: nothing read; the caller is told it ended, so its button is not left "playing".
    if (!soundOn()) { const t = setTimeout(() => on.onEnd?.(), 0); return () => clearTimeout(t); }
    const me = ++asked;
    let stopped = false;
    // An item may be [text, lang, voice] (2026-11-12: a story read as a conversation — each person their own voice).
    const items = texts.map((t) => (Array.isArray(t) ? t : [t, lang]));
    const parts = items.flatMap(([t, l, v], i) => sentencesOf(t).map((x) => { const r = courseSpeech(x, l, voiceCourse); return r && { text: r[0], lang: r[1], voice: v, line: i }; }).filter(Boolean));
    const done = () => on.onEnd?.();
    const drop = prefetch(parts.map((x) => [x.text, x.lang, x.voice]));
    // Pauses (2026-11-12, "it feels like continuous reading"): a breath between sentences, a longer one when
    // the next line is someone else's — on.gap ms (default 450), or more when the speaker changes.
    const gap = on.gap ?? 450;
    const rest = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
        for (let k = 0; k < parts.length; k += 1) {
            const part = parts[k], prev = parts[k - 1];
            if (stopped || me !== asked) return;
            // Longer breaths (2026-11-18, "it must take pauses"): between sentences of a line, and more when the speaker changes.
            if (prev) await rest(prev.line === part.line ? 420 : prev.voice !== part.voice ? gap + 400 : gap + 150);
            if (stopped || me !== asked) return;
            on.onLine?.(part.line);
            const story = storyClip(part.text, part.lang, part.voice);
            if (story) {
                await new Promise((resolve) => { const a = new Audio(story); playing = a; a.onended = resolve; a.onerror = resolve; a.play().catch(resolve); });
                continue;
            }
            // The server's voice — also where the device has none for the language (2026-12-23: a Malayalam story was
            // "read" in silence on a laptop with no Malayalam voice, the button showing Stop all the while).
            if (usesServerVoice(part.lang) || noVoiceHere(part.lang)) {
                on.onLoading?.(true);
                let url = null; let why = null;
                try { url = await serverClip(part.text, part.lang, part.voice); } catch (e) { why = e; /* this sentence could not be made */ }
                on.onLoading?.(false);
                if (stopped || me !== asked) return;
                if (url) await new Promise((resolve) => { const a = new Audio(url); playing = a; a.onended = resolve; a.onerror = resolve; a.play().catch(resolve); });
                // The sentence could not be made (2026-12-22): read by the device's voice, rather than skipped.
                else if (DEVICE_FALLBACK && canDeviceSay(part.lang)) {
                    console.warn(`[tts] no recorded voice for this ${base(part.lang)} sentence: the device's voice reads it.`);
                    await new Promise((resolve) => deviceSay(part.text, part.lang, resolve));
                } else {
                    // Nothing can read it: said to the page (its button shows why) and the reading ends, never a silent "playing".
                    on.onError?.(why?.response?.status === 503 ? 'The voice service is not running.' : 'The voice could not be made. Try again.');
                    stopped = true; done(); return;
                }
            } else await new Promise((resolve) => deviceSay(part.text, part.lang, resolve));
        }
        if (!stopped && me === asked) done();
    })();
    return () => { stopped = true; drop(); if (me === asked) stopAll(); on.onLoading?.(false); };
};
/** The device's own voice, only for languages Indic Parler-TTS has no voice for. */
const deviceSay = (text, lang, onEnd, { rate = null, gender = null, onFail = null } = {}) => {
    if (text && typeof window !== 'undefined' && window.speechSynthesis) {
        stopAll();
        // Its own voice, or for Kannada a Telugu, Hindi or Marathi one reading it in those letters (2026-10-31).
        const r = readerFor(lang, gender);
        const said = spokenForm(text);
        const u = new SpeechSynthesisUtterance(r ? r.map(said) : said);
        u.lang = r ? r.lang : lang;
        try { if (r) u.voice = r.voice; } catch { /* not one of this browser's voices: its own pick */ }
        // A woman or a man speaking (2026-11-07): with no voice of theirs on the device, the one there higher or lower.
        if (gender && genderOf(r?.voice) !== gender) u.pitch = gender === 'f' ? (genderOf(r?.voice) === 'm' ? 1.5 : 1.2) : (genderOf(r?.voice) === 'f' ? 0.6 : 0.7);
        // A letter or a short word said slowly, to be heard clearly (2026-10-31).
        if ([...String(text)].length <= 3) u.rate = 0.75;
        // Slowly, when asked (2026-11-06: tap what you hear, its turtle button).
        if (rate) u.rate = rate;
        // The mascot's mouth moves with it, word by word (2026-11-07); then `onEnd` (a story read sentence by sentence).
        const v = voiceOf(gender, text);
        if (v) { u.onstart = v.start; u.onboundary = (e) => { if (!e?.name || e.name === 'word') v.word(); }; }
        const end = () => { v?.off(); onEnd?.(); };
        u.onend = end; u.onerror = end;
        if (onFail) {
            let started = false, failed = false;
            const fail = () => { if (started || failed) return; failed = true; clearTimeout(wait); try { window.speechSynthesis.cancel(); } catch { /* none */ } v?.off(); onFail(); };
            const wait = setTimeout(fail, 1500);
            const begin = u.onstart;
            u.onstart = (e) => { started = true; clearTimeout(wait); begin?.(e); };
            u.onerror = () => { if (started) end(); else fail(); };
            // Chrome drops a sound asked for in the same moment the one before was cancelled: a moment between.
            setTimeout(() => { if (!failed) window.speechSynthesis.speak(u); }, 60);
            return;
        }
        window.speechSynthesis.speak(u);
    } else onEnd?.();
};
// The server's voice needs nothing on the device: any text can be read.
export const canSpeak = (src) => !!src || (typeof window !== 'undefined' && (SERVER_VOICE_ON || !!window.speechSynthesis));

/** Words of praise for a right answer, chosen by its place so they vary. */
export const PRAISE = ['Nicely done!', 'Great job!', 'Excellent!', 'You got it!', 'Amazing!', 'Correct!', 'Well done!', 'Brilliant!'];

/** Back to the page before (2026-10-29: "always where they were"); opened straight here, `fallback`. */
export const backOr = (navigate, fallback) => () => { const prev = previousPage(); return prev ? navigate(prev) : navigate(fallback, { replace: true }); };

/*
 * The last lesson the student was in, on this device (2026-11-05: "back from a quiz, or anywhere, went to Section 1,
 * Unit 1"): the learning path opens at its unit — or, that unit finished, the next — not at the first lesson left
 * anywhere in the course (one who can open every lesson may have left one in Unit 1).
 */
const lastKey = () => { try { return `lingo:last:${JSON.parse(localStorage.getItem('studentData') || '{}')._id || 'me'}`; } catch { return 'lingo:last:me'; } };
export const rememberLesson = (id) => { try { if (id) localStorage.setItem(lastKey(), String(id)); } catch { /* storage off */ } };
export const lastLesson = () => { try { return localStorage.getItem(lastKey()); } catch { return null; } };
/**
 * Out of a lesson: the page it was opened from (the roadmap, the notes…); from the path, or straight here, the path at its
 * unit (`?from=`) — at `nextId`, the lesson its result said is next (`&next=`, 2026-11-07: "Next up said one lesson, the
 * path opened another").
 */
export const backToPath = (navigate, lessonId, nextId = null) => () => {
    const prev = previousPage();
    if (prev && !/^\/linguistic\/?(\?|$)/.test(prev)) return navigate(prev);
    return navigate(`/linguistic?from=${encodeURIComponent(lessonId)}${nextId ? `&next=${encodeURIComponent(nextId)}` : ''}`);
};
