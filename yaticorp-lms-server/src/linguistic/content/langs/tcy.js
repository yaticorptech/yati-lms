/**
 * Linguistic Ability — Tulu (ತುಳು), added 2026-12-26 at the owner's word ("add the Tulu language … don't lock it"):
 * the words and sentences of the first lessons, matched to the Kannada content by lesson (seedKey) and item id, as
 * every pack in this folder is. Tulu is written here in Kannada's letters, as it is in print today, in the common
 * Mangaluru speech; the voice that reads it is Kannada's (`locale`), as no voice engine has a Tulu voice.
 *
 * A DRAFT: written without a Tulu speaker beside it. Every line is to be checked by one before the course is shown
 * to learners outside the team — the words differ from place to place and community to community (ಅಪ್ಪೆ / ಅಮ್ಮ,
 * ವಣಸ್ / ಉಣಸ್ …), and the formal sentences of the later lessons lean on Kannada's words, as formal Tulu does.
 *
 * It holds every lesson of the first three sections itself — also the ones other languages take from
 * content/topics and content/onTopic.js — so nothing else needs a Tulu line for the course to be whole.
 */

// Tips shared by the Tulu → English lessons, and by the English → Tulu lessons.
const TO_ENGLISH_POINTS = [
    'Tulu puts the verb at the end: "ಯಾನ್ ಶಾಲೆಗ್ ಪೋಪೆ" (I school-to go). English puts it after the subject: "I go to school."',
    'English needs a, an and the, which Tulu does not have. Tulu often leaves "is" out ("ಉಂದು ಎನ್ನ ಇಲ್ಲ್" = this my house); English must add is, am or are.',
    'Watch the tense: ಪೋಪೆ (go / will go), ಪೋಯೆ (went), ಪೋವೊಂದುಲ್ಲೆ (am going). Words like ಕೋಡೆ (yesterday) and ಎಲ್ಲೆ (tomorrow) help too.',
    'Translate the meaning, not word by word. More than one good answer is often possible.'
];
const TO_TULU_POINTS = [
    'Move the verb to the end: "I go to school" → "ಯಾನ್ ಶಾಲೆಗ್ ಪೋಪೆ." The verb changes with the person: ಯಾನ್ ಪೋಪೆ, ಆಳ್ ಪೋಪಳ್, ಅಕುಲು ಪೋಪೆರ್.',
    'There are no words for a, an or the in Tulu; leave them out. (ಒಂಜಿ means "one".)',
    'Use the polite forms with elders and strangers: ಈರ್ (you), ಕೊರ್ಲೆ (please give), ಬಲೆ (please come). With friends: ಈ, ಕೊರ್ಲ, ಬಲ.',
    'Tulu is written with Kannada letters: use your phone\'s Kannada keyboard, or the letters under the answer box. End a sentence with a full stop (.).'
];

module.exports = {
    // The Kannada voice reads it: Tulu is in Kannada's letters and has no voice of its own.
    code: 'tcy', name: 'Tulu', native: 'ತುಳು', locale: 'kn-IN',
    // A draft (languages.js isDraft): the words and sentences are here; the word-by-word hints, the letters' own words,
    // the conversations and the later sections' lessons are still to be written, and what is here is still to be checked.
    draft: true,
    words: {
        'vocab-beginner-1': { family: 'ಕುಟುಮ, ಕುಟುಂಬ', mother: 'ಅಪ್ಪೆ', father: 'ಅಮ್ಮೆ', house: 'ಇಲ್ಲ್', food: 'ವಣಸ್, ತಿನಸ್', happy: 'ಕುಸಿ, ಸಂತೋಷ', big: 'ಮಲ್ಲ', small: 'ಎಲ್ಯ' },
        'vocab-beginner-2': { book: 'ಬೂಕು, ಪುಸ್ತಕ', teacher: 'ಮಾಸ್ಟ್ರು, ಟೀಚರ್', student: 'ವಿದ್ಯಾರ್ಥಿ', friend: 'ದೋಸ್ತಿ', read: 'ಓದುನ', write: 'ಬರೆಪುನ', early: 'ಬೇಗ', easy: 'ಸುಲಭ' },
        'vocab-beginner-3': { bus: 'ಬಸ್', train: 'ರೈಲ್', ticket: 'ಟಿಕೆಟ್', road: 'ಸಾದಿ, ಮಾರ್ಗ', rain: 'ಬರ್ಸ', sun: 'ಸೂರ್ಯೆ', hot: 'ಬೆಚ್ಚ, ಸೆಕೆ', cold: 'ಚಳಿ, ತಂಪು' },
        'vocab-beginner-4': { morning: 'ಕಾಂಡೆ', evening: 'ಬಯ್ಯ', week: 'ವಾರ', clock: 'ಗಡಿಯಾರ', wake: 'ಲಕ್ಕುನ', sleep: 'ಜೆಪ್ಪುನ', breakfast: 'ಕಾಂಡೆದ ತಿಂಡಿ', busy: 'ಪುರ್ಸೊತ್ತು ಇಜ್ಜಿ' },
        'vocab-intermediate-1': { honest: 'ಪ್ರಾಮಾಣಿಕ, ಸತ್ಯವಂತೆ', polite: 'ಮರ್ಯಾದೆದ', curious: 'ಕುತೂಹಲದ', confident: 'ಧೈರ್ಯದ, ಆತ್ಮವಿಶ್ವಾಸದ', patient: 'ತಾಳ್ಮೆದ', grateful: 'ಉಪಕಾರ ನೆನೆಪುನ, ಕೃತಜ್ಞ', anxious: 'ಚಿಂತೆದ, ಪೋಡಿಗೆದ', generous: 'ಉದಾರ, ಮಲ್ಲ ಮನಸ್‌ದ' },
        'vocab-intermediate-2': { deadline: 'ಕಡೆತ ದಿನ, ಗಡು', improve: 'ಸುಧಾರಿಸುನ, ಎಡ್ಡೆ ಮಲ್ಪುನ', achieve: 'ಸಾಧಿಸುನ', schedule: 'ವೇಳಾಪಟ್ಟಿ', opportunity: 'ಅವಕಾಶ', responsible: 'ಜವಾಬ್ದಾರಿದ', discuss: 'ಚರ್ಚೆ ಮಲ್ಪುನ', result: 'ಫಲಿತಾಂಶ' },
        'vocab-intermediate-3': { healthy: 'ಆರೋಗ್ಯದ', exercise: 'ವ್ಯಾಯಾಮ', habit: 'ಅಭ್ಯಾಸ', energy: 'ಶಕ್ತಿ', fever: 'ಜ್ವರ', medicine: 'ಮರ್ದ್', appointment: 'ತಿಕ್ಕುನ ಸಮಯ, ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್', recover: 'ಗುಣ ಆಪುನ' },
        'vocab-intermediate-4': { hobby: 'ಹವ್ಯಾಸ', weekend: 'ವಾರದ ಕಡೆ', relax: 'ವಿಶ್ರಾಂತಿ ದೆತೊನುನ', concert: 'ಸಂಗೀತ ಕಚೇರಿ', match: 'ಪಂದ್ಯ', hiking: 'ಚಾರಣ, ಗುಡ್ಡೆ ಮಿತ್ತರುನ', painting: 'ಚಿತ್ರ ಬುಡ್ಪುನ, ಚಿತ್ರಕಲೆ', favourite: 'ಮಸ್ತ್ ಇಷ್ಟದ' },
        'vocab-advanced-1': { negotiate: 'ಮಾತುಕತೆ ಮಲ್ಪುನ', collaborate: 'ಒಟ್ಟುಗು ಬೇಲೆ ಮಲ್ಪುನ', efficient: 'ದಕ್ಷ', feasible: 'ಮಲ್ಪೆರೆ ಆಪಿನ', comprehensive: 'ಸಮಗ್ರ', prioritise: 'ಆದ್ಯತೆ ಕೊರ್ಪುನ', ambiguous: 'ಅಸ್ಪಷ್ಟ', persuade: 'ಒಪ್ಪಾವುನ' },
        'vocab-advanced-2': { sustainable: 'ಸುಸ್ಥಿರ', consequence: 'ಪರಿಣಾಮ', perspective: 'ದೃಷ್ಟಿಕೋನ', inevitable: 'ಅನಿವಾರ್ಯ, ತಪ್ಪಾವೆರೆ ಆವಂದಿನ', substantial: 'ಗಣನೀಯ, ಮಸ್ತ್', advocate: 'ಪ್ರತಿಪಾದಿಸುನ, ಬೆಂಬಲ ಕೊರ್ಪುನ', diverse: 'ವೈವಿಧ್ಯಮಯ, ಬೇತೆ ಬೇತೆ', integrity: 'ಪ್ರಾಮಾಣಿಕತೆ' },
        'vocab-advanced-3': { budget: 'ಬಜೆಟ್, ಖರ್ಚಿದ ಲೆಕ್ಕ', expense: 'ಖರ್ಚಿ', afford: 'ಕೊನರೆ ಶಕ್ತಿ ಇಪ್ಪುನ', savings: 'ಒರಿಪಾಯಿನ ಕಾಸ್, ಉಳಿತಾಯ', invest: 'ಕಾಸ್ ಪಾಡುನ, ಹೂಡಿಕೆ ಮಲ್ಪುನ', profit: 'ಲಾಭ', risk: 'ಅಪಾಯ', loan: 'ಸಾಲ' },
        'vocab-advanced-4': { pollution: 'ಮಾಲಿನ್ಯ', climate: 'ಹವಾಮಾನ', renewable: 'ನವೀಕರಿಸೆರೆ ಆಪಿನ', conserve: 'ಒರಿಪಾವುನ, ಸಂರಕ್ಷಿಸುನ', recycle: 'ಕುಡ ಉಪಯೋಗ ಮಲ್ಪುನ', emission: 'ಹೊರಸೂಸುವಿಕೆ', drought: 'ಬರ', biodiversity: 'ಜೀವವೈವಿಧ್ಯ' }
    },
    learn: {
        'grammar-beginner-1': { kannadaNote: 'Tulu has no words for a, an or the (ಒಂಜಿ means "one"), so they are easy to forget. Say them aloud while you practise.' },
        'grammar-beginner-2': { points: { 4: 'In Tulu the verb comes last: "ರವಿ ಬೂಕು ಓದುವೆ." In English the verb comes right after the subject.' } },
        'translation-beginner-kn-en': { intro: 'Translate each Tulu word or sentence into English.', points: TO_ENGLISH_POINTS },
        'translation-beginner-en-kn': { intro: 'Translate each English word or sentence into Tulu.', points: TO_TULU_POINTS },
        'translation-intermediate-kn-en': { intro: 'Translate each Tulu sentence into English. Watch the tense.', points: TO_ENGLISH_POINTS },
        'translation-intermediate-en-kn': { intro: 'Translate each English sentence into Tulu.', points: TO_TULU_POINTS },
        'translation-advanced-kn-en': { intro: 'Translate these formal Tulu sentences into English.', points: TO_ENGLISH_POINTS },
        'translation-advanced-en-kn': { intro: 'Translate these formal English sentences into Tulu.', points: TO_TULU_POINTS }
    },
    items: {
        'translation-beginner-kn-en': {
            i1: { source: 'ಅಪ್ಪೆ', explanation: 'ಅಪ್ಪೆ means mother.' },
            i2: { source: 'ಉಂದು ಎನ್ನ ಇಲ್ಲ್.', explanation: 'ಉಂದು = this, ಎನ್ನ = my, ಇಲ್ಲ್ = house. Tulu needs no "is" here; English adds it after "This".' },
            i3: { source: 'ಎನ್ನ ಕುಟುಮ ಮಲ್ಲ.', explanation: 'ಕುಟುಮ = family, ಮಲ್ಲ = big. English adds "is".' },
            i4: { source: 'ವಣಸ್', explanation: 'ವಣಸ್ means food or a meal.' },
            i5: { source: 'ಯಾನ್ ಕುಸಿಟ್ ಉಲ್ಲೆ.', explanation: 'ಯಾನ್ = I, ಕುಸಿಟ್ = in happiness, ಉಲ್ಲೆ = am.' },
            i6: { source: 'ಆನೆ ಮಲ್ಲ.', explanation: 'ಆನೆ = elephant, ಮಲ್ಲ = big.' },
            q1: { source: 'ಆಳ್ ಎನ್ನ ತಂಗಡಿ.', explanation: 'ಆಳ್ = she, ತಂಗಡಿ = younger sister.' },
            q2: { source: 'ಮೇರ್ ಎನ್ನ ಅಮ್ಮೆ.', explanation: 'ಮೇರ್ = this person (with respect), ಅಮ್ಮೆ = father.' },
            q3: { source: 'ಎಲಿ ಎಲ್ಯ.', explanation: 'ಎಲಿ = mouse, ಎಲ್ಯ = small.' },
            q4: { source: 'ವಣಸ್ ರುಚಿ ಉಂಡು.', explanation: 'ರುಚಿ ಉಂಡು = is tasty (literally "taste is there").' },
            i7: { source: 'ಉಂದು ಎನ್ನ ಕುಟುಮ.', explanation: 'ಉಂದು = this, ಕುಟುಮ = family.' },
            i8: { source: 'ಎಂಕ್ ವಣಸ್ ಇಷ್ಟ.', explanation: 'ಎಂಕ್ = to me, ಇಷ್ಟ = liking: "I like food."' }
        },
        'translation-beginner-en-kn': {
            i1: { model: 'ದೋಸ್ತಿ', accepted: ['ಗೆಳೆಯೆ', 'ಸ್ನೇಹಿತೆ'], explanation: 'Friend is ದೋಸ್ತಿ.' },
            i2: { model: 'ಶಾಲೆ', accepted: ['ಸಾಲೆ'], explanation: 'School is ಶಾಲೆ.' },
            i3: { model: 'ಯಾನ್ ವಿದ್ಯಾರ್ಥಿ.', accepted: ['ಯಾನ್ ಒಂಜಿ ವಿದ್ಯಾರ್ಥಿ.', 'ಯಾನ್ ವಿದ್ಯಾರ್ಥಿ ಆದುಲ್ಲೆ.'], explanation: 'ಯಾನ್ = I. Tulu needs no word for "am" or "a" here.' },
            i4: { model: 'ಓದುನ', accepted: ['ಓದು', 'ಓದುನು'], explanation: 'To read is ಓದುನ.' },
            i5: { model: 'ಯಾನ್ ಕಾಗದ ಬರೆಪೆ.', accepted: ['ಯಾನ್ ಒಂಜಿ ಕಾಗದ ಬರೆಪೆ.'], explanation: 'ಕಾಗದ = letter, ಬರೆಪೆ = (I) write; the verb goes last.' },
            i6: { model: 'ಈ ಪಾಠ ಸುಲಭ.', accepted: ['ಉಂದು ಪಾಠ ಸುಲಭ.'], explanation: 'ಈ = this, ಪಾಠ = lesson, ಸುಲಭ = easy.' },
            q1: { model: 'ಉಂದು ಎನ್ನ ಬೂಕು.', accepted: ['ಉಂದು ಎನ್ನ ಪುಸ್ತಕ.'], explanation: 'ಬೂಕು = book (also ಪುಸ್ತಕ).' },
            q2: { model: 'ಎನ್ನ ದೋಸ್ತಿ ಮಾಸ್ಟ್ರು.', accepted: ['ಎನ್ನ ದೋಸ್ತಿ ಟೀಚರ್.', 'ಎನ್ನ ದೋಸ್ತಿ ಒರಿ ಮಾಸ್ಟ್ರು.'], explanation: 'ದೋಸ್ತಿ = friend, ಮಾಸ್ಟ್ರು = teacher.' },
            q3: { model: 'ಯಾನ್ ಬೇಗ ಲಕ್ಕುವೆ.', accepted: ['ಯಾನ್ ಕಾಂಡೆ ಬೇಗ ಲಕ್ಕುವೆ.', 'ಯಾನ್ ಬೇಗನೆ ಲಕ್ಕುವೆ.'], explanation: 'ಬೇಗ = early, ಲಕ್ಕುವೆ = (I) get up.' },
            q4: { model: 'ಆಳ್ ದಿನಾಲ ಓದುವಳ್.', accepted: ['ಆಳ್ ಪ್ರತಿ ದಿನ ಓದುವಳ್.', 'ಆಳ್ ದಿನಾಲಾ ಓದುವಳ್.'], explanation: 'ದಿನಾಲ = every day; ಓದುವಳ್ = (she) reads.' },
            i7: { source: 'ಆಯೆ ಎನ್ನ ದೋಸ್ತಿ.', explanation: 'ಆಯೆ = he, ದೋಸ್ತಿ = friend.', direction: 'kn-en' },
            i8: { source: 'ಯಾನ್ ಬೂಕು ಓದುವೆ.', explanation: 'ಓದುವೆ = (I) read.', direction: 'kn-en' }
        },
        'translation-beginner-3': {
            i1: { source: 'ರೈಲ್' },
            i2: { source: 'ಟಿಕೆಟ್' },
            i3: { source: 'ಬಸ್ ಸ್ಟ್ಯಾಂಡ್ ಓಲು ಉಂಡು?' },
            i4: { source: 'ಬರ್ಸ' },
            i5: { source: 'ಇನಿ ಮಸ್ತ್ ದೊಂಬು ಉಂಡು.' },
            i6: { source: 'ಪಿದಾಯಿ ಬರ್ಸ ಬರೊಂದುಂಡು.' },
            q1: { source: 'ಒಂಜಿ ಟಿಕೆಟ್ ಕೊರ್ಲೆ.' },
            q2: { source: 'ಈ ಬಸ್ ಮೈಸೂರುಗು ಪೋಪುಂಡಾ?' },
            q3: { source: 'ಇನಿ ಚಳಿ ಉಂಡು.' },
            q4: { source: 'ಕೊಡೆ ಪತ್ತೊಂದು ಪೋಲ.' },
            i7: { source: 'ಬಸ್ ಬತ್ತ್ಂಡ್.', explanation: 'ಬತ್ತ್ಂಡ್ = came; English says "The bus is here."' },
            i8: { source: 'ಇನಿ ಬೆಚ್ಚ ಉಂಡು.', explanation: 'ಇನಿ = today, ಬೆಚ್ಚ = hot.' }
        },
        'translation-beginner-4': {
            i1: { source: 'ಕಾಂಡೆ' },
            i2: { source: 'ಗಡಿಯಾರ' },
            i3: { source: 'ಇತ್ತೆ ಗಂಟೆ ಏತ್ ಆಂಡ್?' },
            i4: { source: 'ಯಾನ್ ಕಾಂಡೆ ಆಜಿ ಗಂಟೆಗ್ ಲಕ್ಕುವೆ.' },
            i5: { source: 'ಆಳ್ ದಿನಾಲ ಕಾಲೇಜಿಗ್ ಪೋಪಳ್.' },
            i6: { source: 'ಇನಿ ಎಂಕ್ ಪುರ್ಸೊತ್ತು ಇಜ್ಜಿ.' },
            q1: { source: 'ಒಂಜಿ ವಾರೊಡು ಏಳ್ ದಿನ ಉಂಡು.' },
            q2: { source: 'ಆಯೆ ರಾತ್ರೆ ಪತ್ತ್ ಗಂಟೆಗ್ ಜೆಪ್ಪುವೆ.' },
            q3: { source: 'ಈ ಕಾಂಡೆದ ತಿಂಡಿಗ್ ದಾದ ತಿನ್ಪ?' },
            q4: { source: 'ಎನ್ನ ಅಮ್ಮೆ ಐತಾರ ಬೇಲೆ ಮಲ್ಪುಜೆರ್.' },
            i7: { source: 'ಇತ್ತೆ ಕಾಂಡೆ.', explanation: 'ಇತ್ತೆ = now, ಕಾಂಡೆ = morning.' },
            i8: { source: 'ಯಾನ್ ಬೇಗ ಜೆಪ್ಪುವೆ.', explanation: 'ಬೇಗ = early, ಜೆಪ್ಪುವೆ = (I) sleep.' }
        },
        'translation-intermediate-kn-en': {
            i1: { source: 'ಯಾನ್ ಕೋಡೆ ಸಿನೆಮಾ ತೂಯೆ.', explanation: 'ಕೋಡೆ = yesterday, ತೂಯೆ = (I) saw: the past tense.' },
            i2: { source: 'ಆಯೆ ದಿನಾಲ ಕಾಂಡೆ ಬಲಿಪುವೆ.', explanation: 'ದಿನಾಲ ಕಾಂಡೆ = every morning, ಬಲಿಪುವೆ = (he) runs.' },
            i3: { source: 'ಎಂಕುಲು ಎಲ್ಲೆ ಮೈಸೂರುಗು ಪೋಪ.', explanation: 'ಎಂಕುಲು = we, ಎಲ್ಲೆ = tomorrow, ಪೋಪ = (we) will go.' },
            i4: { source: 'ಆಳ್ ಬೂಕು ಓದೊಂದುಲ್ಲಳ್.', explanation: 'ಓದೊಂದುಲ್ಲಳ್ = (she) is reading: happening now.' },
            i5: { source: 'ಜೋಕುಲು ಮೈದಾನೊಡು ಗೊಬ್ಬೊಂದುಲ್ಲೆರ್.', explanation: 'ಜೋಕುಲು = children, ಮೈದಾನೊಡು = in the ground, ಗೊಬ್ಬೊಂದುಲ್ಲೆರ್ = are playing.' },
            i6: { source: 'ಇರೆನ ವಣಸ್ ಆಂಡಾ?', explanation: 'A common polite greeting, literally "Is your meal over?". In English: "Did you have your meal?"' },
            q1: { source: 'ಎಂಕ್ ಇಂಗ್ಲಿಷ್ ಪಾತೆರೆರೆ ಇಷ್ಟ.', explanation: 'ಪಾತೆರೆರೆ = to speak, ಇಷ್ಟ = liking.' },
            q2: { source: 'ಅಕುಲು ರಡ್ಡ್ ವರ್ಸೊಡ್ದು ಬೆಂಗಳೂರುಡು ಉಲ್ಲೆರ್.', explanation: 'ರಡ್ಡ್ ವರ್ಸೊಡ್ದು = for two years (since two years); English uses "have been living".' },
            q3: { source: 'ರೈಲ್ ಸಮಯೊಗು ಸರಿಯಾದ್ ಬತ್ತ್ಂಡ್.', explanation: 'ಸಮಯೊಗು ಸರಿಯಾದ್ = on time, ಬತ್ತ್ಂಡ್ = came.' },
            q4: { source: 'ದಯ ಮಲ್ತ್‌ದ್ ಮೆಲ್ಲ ಪಾತೆರ್ಲೆ.', explanation: 'ಮೆಲ್ಲ = slowly, ಪಾತೆರ್ಲೆ = please speak.' }
        },
        'translation-intermediate-en-kn': {
            i1: { model: 'ದಯ ಮಲ್ತ್‌ದ್ ಎಂಕ್ ಒಂತೆ ನೀರ್ ಕೊರ್ಲೆ.', accepted: ['ಎಂಕ್ ಒಂತೆ ನೀರ್ ಕೊರ್ಲೆ.', 'ದಯ ಮಲ್ತ್‌ದ್ ಎಂಕ್ ನೀರ್ ಕೊರ್ಲೆ.', 'ಎಂಕ್ ನೀರ್ ಕೊರ್ಲೆ.', 'ಎಂಕ್ ಒಂತೆ ನೀರ್ ಕೊರ್ಲ.'], explanation: 'ಎಂಕ್ = to me, ಒಂತೆ = a little, ನೀರ್ = water, ಕೊರ್ಲೆ = please give.' },
            i2: { model: 'ಕ್ಲಾಸ್ ಒರ್ಂಬ ಗಂಟೆಗ್ ಸುರು ಆಪುಂಡು.', accepted: ['ತರಗತಿ ಒರ್ಂಬ ಗಂಟೆಗ್ ಸುರು ಆಪುಂಡು.', 'ಕ್ಲಾಸ್ ಒರ್ಂಬ ಗಂಟೆಗ್ ಶುರು ಆಪುಂಡು.', 'ತರಗತಿ ಒರ್ಂಬ ಗಂಟೆಗ್ ಶುರು ಆಪುಂಡು.'], explanation: 'ಒರ್ಂಬ ಗಂಟೆಗ್ = at nine o\'clock, ಸುರು ಆಪುಂಡು = starts.' },
            i3: { model: 'ಯಾನ್ ಎನ್ನ ಬೂಕು ಇಲ್ಲಡ್ ಮರತ್ತ್‌ದ್ ಬತ್ತೆ.', accepted: ['ಯಾನ್ ಎನ್ನ ಪುಸ್ತಕ ಇಲ್ಲಡ್ ಮರತ್ತ್‌ದ್ ಬತ್ತೆ.', 'ಯಾನ್ ಎನ್ನ ಬೂಕು ಇಲ್ಲಡ್ ಮರತ್ತೆ.', 'ಎನ್ನ ಬೂಕು ಇಲ್ಲಡ್ ಮರತ್ತ್‌ದ್ ಬತ್ತೆ.', 'ಯಾನ್ ಬೂಕು ಇಲ್ಲಡ್ ಮರತ್ತ್‌ದ್ ಬತ್ತೆ.'], explanation: 'ಇಲ್ಲಡ್ = at home, ಮರತ್ತ್‌ದ್ ಬತ್ತೆ = (I) forgot and came.' },
            i4: { model: 'ಉಂದೆತ ಕ್ರಯ ಏತ್?', accepted: ['ಉಂದೆಕ್ ಏತ್?', 'ಉಂದೆತ ಬೆಲೆ ಏತ್?', 'ಉಂದೆಕ್ ಕ್ರಯ ಏತ್?', 'ಉಂದೆಕ್ ಏತ್ ಕಾಸ್?'], explanation: 'ಉಂದೆತ = of this, ಕ್ರಯ = price, ಏತ್ = how much.' },
            i5: { model: 'ಎನ್ನ ಪರೀಕ್ಷೆ ಬರ್ಪಿ ವಾರ ಉಂಡು.', accepted: ['ಎನ್ನ ಪರೀಕ್ಷೆ ಬರ್ಪಿ ವಾರ.', 'ಬರ್ಪಿ ವಾರ ಎನ್ನ ಪರೀಕ್ಷೆ ಉಂಡು.'], explanation: 'ಬರ್ಪಿ ವಾರ = the coming week, next week; ಉಂಡು = is.' },
            i6: { model: 'ಈರ್ ಎಂಕ್ ಸಹಾಯ ಮಲ್ಪುವರಾ?', accepted: ['ಈರ್ ಎಂಕ್ ಸಹಾಯ ಮಲ್ಪೊಲಿಯಾ?', 'ಎಂಕ್ ಸಹಾಯ ಮಲ್ಪುವರಾ?', 'ಈ ಎಂಕ್ ಸಹಾಯ ಮಲ್ಪುವನಾ?', 'ಎಂಕ್ ಸಹಾಯ ಮಲ್ಪೊಲಿಯಾ?'], explanation: 'ಈರ್ = you (polite), ಸಹಾಯ ಮಲ್ಪುವರಾ? = will you help?' },
            q1: { model: 'ಎಂಕುಲು ಲೈಬ್ರೆರಿಗ್ ಪೋವೊಂದುಲ್ಲ.', accepted: ['ಎಂಕುಲು ಗ್ರಂಥಾಲಯೊಗು ಪೋವೊಂದುಲ್ಲ.', 'ನಮ ಲೈಬ್ರೆರಿಗ್ ಪೋವೊಂದುಲ್ಲ.', 'ನಮ ಗ್ರಂಥಾಲಯೊಗು ಪೋವೊಂದುಲ್ಲ.', 'ಎಂಕುಲು ಲೈಬ್ರೆರಿಗ್ ಪೋಪ.'], explanation: 'ಎಂಕುಲು = we, ಪೋವೊಂದುಲ್ಲ = are going.' },
            q2: { model: 'ಆಳ್ ಕನ್ನಡ ಮಸ್ತ್ ಎಡ್ಡೆ ಪಾತೆರುವಳ್.', accepted: ['ಆಳ್ ಕನ್ನಡೊನು ಮಸ್ತ್ ಎಡ್ಡೆ ಪಾತೆರುವಳ್.', 'ಆಳ್ ಕನ್ನಡ ಭಾರಿ ಎಡ್ಡೆ ಪಾತೆರುವಳ್.', 'ಆಳ್ ಕನ್ನಡ ಮಸ್ತ್ ಎಡ್ಡೆಡ್ ಪಾತೆರುವಳ್.'], explanation: 'ಮಸ್ತ್ ಎಡ್ಡೆ = very well, ಪಾತೆರುವಳ್ = (she) speaks.' },
            q3: { model: 'ನೀರ್ ಹಾಳ್ ಮಲ್ಪೊಡ್ಚಿ.', accepted: ['ನೀರ್‌ನ್ ಹಾಳ್ ಮಲ್ಪೊಡ್ಚಿ.', 'ನೀರ್ ವ್ಯರ್ಥ ಮಲ್ಪೊಡ್ಚಿ.', 'ನೀರ್ ಹಾಳ್ ಮಲ್ಪಡೆ.', 'ನೀರ್‌ನ್ ವ್ಯರ್ಥ ಮಲ್ಪೊಡ್ಚಿ.'], explanation: 'ಹಾಳ್ ಮಲ್ಪೊಡ್ಚಿ = must not waste: -ಒಡ್ಚಿ says "do not".' },
            q4: { model: 'ಅಂಗಡಿ ಪತ್ತ್ ಗಂಟೆಗ್ ತೆರೆಪುಂಡು.', accepted: ['ಅಂಗಡಿ ಪತ್ತ್ ಗಂಟೆಗ್ ಓಪನ್ ಆಪುಂಡು.', 'ಅಂಗಡಿ ಪತ್ತ್ ಗಂಟೆಗ್ ತೆರೆಪೆರ್.', 'ಅಂಗಡಿ ಪತ್ತ್‌ಗ್ ತೆರೆಪುಂಡು.'], explanation: 'ಪತ್ತ್ ಗಂಟೆಗ್ = at ten o\'clock, ತೆರೆಪುಂಡು = opens.' }
        },
        'translation-intermediate-3': {
            i1: { source: 'ಯಾನ್ ದಿನಾಲ ವ್ಯಾಯಾಮ ಮಲ್ಪುವೆ.' },
            i2: { source: 'ಈರ್ ನನಲ ನೀರ್ ಪರೊಡು.' },
            i3: { source: 'ಕಾಂಡೆದ ತಿಂಡಿ ಬುಡೊಡ್ಚಿ.' },
            i4: { source: 'ಎಂಕ್ ಜ್ವರ ಬೈದ್ಂಡ್.' },
            i5: { source: 'ಎಂಕ್ ತರೆ ಬೇನೆ ಉಂಡು.' },
            i6: { source: 'ಈ ಮರ್ದ್ ವಣಸ್ ಆಯಿ ಬೊಕ್ಕ ದೆತೊನ್ಲೆ.' },
            q1: { source: 'ಎಡ್ಡೆ ನಿದ್ರೆ ಆರೋಗ್ಯೊಗು ಮುಖ್ಯ.' },
            q2: { source: 'ಪರ್ಂದ್‌ಲು ನಮನ್ ಆರೋಗ್ಯೊಡು ದೀಪ.' },
            q3: { source: 'ಯಾನ್ ಡಾಕ್ಟ್ರೆನ್ ತೂವೊಡು.' },
            q4: { source: 'ಆಯೆ ಬೇಗ ಗುಣ ಆಪೆ.' }
        },
        'translation-intermediate-4': {
            i1: { source: 'ಹವ್ಯಾಸ' },
            i2: { source: 'ವಾರದ ಕಡೆ' },
            i3: { source: 'ಎನ್ನ ಹವ್ಯಾಸ ಚಿತ್ರ ಬುಡ್ಪುನ.' },
            i4: { source: 'ಕ್ರಿಕೆಟ್ ಕಬಡ್ಡಿಡ್ದ್ ಜಾಸ್ತಿ ಜನಪ್ರಿಯ.' },
            i5: { source: 'ಐತಾರ ಈರ್ ದಾದ ಮಲ್ಪುವರ್?' },
            i6: { source: 'ಉಂದು ಈ ವರ್ಸದ ಮಸ್ತ್ ಎಡ್ಡೆ ಪಂದ್ಯ.' },
            q1: { source: 'ಈರ್ ಎನ್ನೊಟ್ಟುಗು ಸಂಗೀತ ಕಚೇರಿಗ್ ಬರ್ಪರಾ?' },
            q2: { source: 'ಎನ್ನ ಮೆಗ್ಯೆ ಎನ್ನಡ್ದ್ ಎತ್ತರ ಉಲ್ಲೆ.' },
            q3: { source: 'ಯಾನ್ ವಾರದ ಕಡೆಟ್ ವಿಶ್ರಾಂತಿ ದೆತೊನುವೆ.' },
            q4: { source: 'ಟಿವಿ ತೂಪಿನೆಡ್ದ್ ಚಾರಣ ಜಾಸ್ತಿ ಆಸಕ್ತಿದ.' }
        },
        'translation-advanced-kn-en': {
            i1: { source: 'ಸಭೆನ್ ಸೋಮಾರೊಗು ದುಂಬು ಪಾಡ್ದೆರ್.', explanation: 'ಸಭೆ = meeting, ಸೋಮಾರೊಗು = to Monday, ದುಂಬು ಪಾಡ್ದೆರ್ = (they) have put ahead. With no doer named, English says "has been postponed".' },
            i2: { source: 'ದಯ ಮಲ್ತ್‌ದ್ ವರದಿನ್ ಸುಕ್ರಾರದ ಉಲಯಿ ಕಡಪುಡ್ಲೆ.', explanation: 'ವರದಿ = report, ಸುಕ್ರಾರದ ಉಲಯಿ = within (by) Friday, ಕಡಪುಡ್ಲೆ = please send.' },
            i3: { source: 'ತಡವಾದ್ ಉತ್ತರ ಕೊರಿನೆಕ್ ಮಾಫ್ ಮಲ್ಪುಲೆ.', explanation: 'ತಡವಾದ್ = late, ಉತ್ತರ ಕೊರಿನೆಕ್ = for having replied, ಮಾಫ್ ಮಲ್ಪುಲೆ = please forgive.' },
            i4: { source: 'ಎಂಕ್ಲೆನ ತಂಡ ಯೋಜನೆನ್ ಸಮಯೊಗು ಸರಿಯಾದ್ ಮುಗಿತ್ತ್ಂಡ್.', explanation: 'ಎಂಕ್ಲೆನ ತಂಡ = our team, ಯೋಜನೆ = project, ಮುಗಿತ್ತ್ಂಡ್ = finished.' },
            i5: { source: 'ಯಾನ್ ಕರಿನ ವರ್ಸ ಪದವಿ ಮುಗಿತ್ತೆ. ಇತ್ತೆ ಯಾನ್ ಒಂಜಿ ಸಾಫ್ಟ್‌ವೇರ್ ಕಂಪೆನಿಡ್ ಬೇಲೆ ನಾಡೊಂದುಲ್ಲೆ. ಎಂಕ್ ಪೊಸ ವಿಷಯೊಲೆನ್ ಕಲ್ಪೆರೆ ಮಸ್ತ್ ಆಸಕ್ತಿ ಉಂಡು.', explanation: 'ಕರಿನ ವರ್ಸ = last year, ಬೇಲೆ ನಾಡೊಂದುಲ್ಲೆ = (I) am looking for work, ಪೊಸ ವಿಷಯೊಲು = new things, ಕಲ್ಪೆರೆ = to learn.' },
            i6: { source: 'ಇರೆನ ಸಹಕಾರೊಗು ಸೊಲ್ಮೆಲು.', explanation: 'ಇರೆನ = your (polite), ಸಹಕಾರ = cooperation, ಸೊಲ್ಮೆಲು = thanks.' },
            q1: { source: 'ಈ ಸಮಸ್ಯೆನ್ ಆಯಿನಾತ್ ಬೇಗ ಪರಿಹಾರ ಮಲ್ಪುವೆರ್.', explanation: 'ಆಯಿನಾತ್ ಬೇಗ = as soon as possible, ಪರಿಹಾರ ಮಲ್ಪುವೆರ್ = (they) will solve. English: "will be solved".' },
            q2: { source: 'ಯಾನ್ ಈ ಹುದ್ದೆಗ್ ಅರ್ಜಿ ಪಾಡೆರೆ ಬಯಕುವೆ.', explanation: 'ಹುದ್ದೆ = position, ಅರ್ಜಿ ಪಾಡೆರೆ = to apply, ಬಯಕುವೆ = (I) wish: "I would like to".' },
            q3: { source: 'ಆರ್ ಸಭೆಟ್ ಎಡ್ಡೆ ಸಲಹೆ ಕೊರಿಯೆರ್.', explanation: 'ಆರ್ = he (with respect), ಸಲಹೆ = suggestion, ಕೊರಿಯೆರ್ = gave.' },
            q4: { source: 'ಗ್ರಾಹಕೆರೆನ ತೃಪ್ತಿಯೇ ಎಂಕ್ಲೆನ ಸುರುತ ಆದ್ಯತೆ.', explanation: 'ಗ್ರಾಹಕೆರ್ = customers, ತೃಪ್ತಿ = satisfaction, ಸುರುತ ಆದ್ಯತೆ = first priority.' }
        },
        'translation-advanced-en-kn': {
            i1: { model: 'ಕಂಪೆನಿ ಪೊಸ ನೀತಿನ್ ಘೋಷಣೆ ಮಲ್ತ್ಂಡ್.', accepted: ['ಕಂಪೆನಿ ಪೊಸ ನೀತಿ ಘೋಷಣೆ ಮಲ್ತ್ಂಡ್.', 'ಕಂಪನಿ ಪೊಸ ನೀತಿನ್ ಘೋಷಣೆ ಮಲ್ತ್ಂಡ್.', 'ಕಂಪೆನಿ ಪೊಸ ನೀತಿನ್ ಪ್ರಕಟ ಮಲ್ತ್ಂಡ್.', 'ಕಂಪನಿ ಪೊಸ ನೀತಿ ಘೋಷಣೆ ಮಲ್ತ್ಂಡ್.'], explanation: 'ಪೊಸ ನೀತಿ = new policy, ಘೋಷಣೆ ಮಲ್ತ್ಂಡ್ = has announced.' },
            i2: { model: 'ಶಿಕ್ಷಣವೇ ಯಶಸ್ಸ್‌ದ ಬೀಗದ ಕೈ.', accepted: ['ಶಿಕ್ಷಣವೇ ಯಶಸ್ಸ್‌ದ ಕೀಲಿ.', 'ವಿದ್ಯೆಯೇ ಯಶಸ್ಸ್‌ದ ಬೀಗದ ಕೈ.'], explanation: 'ಶಿಕ್ಷಣವೇ = education itself, ಯಶಸ್ಸ್‌ದ = of success, ಬೀಗದ ಕೈ = key.' },
            i3: { model: 'ದಾದಾಂಡಲಾ ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ ದಯ ಮಲ್ತ್‌ದ್ ಎಂಕ್ ತೆರಿಪಾಲೆ.', accepted: ['ದಾದಾಂಡಲಾ ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ ಎಂಕ್ ತೆರಿಪಾಲೆ.', 'ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ ದಯ ಮಲ್ತ್‌ದ್ ಎಂಕ್ ತೆರಿಪಾಲೆ.', 'ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ ಎಂಕ್ ತೆರಿಪಾಲೆ.', 'ದಾದಾಂಡಲಾ ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ ದಯ ಮಲ್ತ್‌ದ್ ಎಂಕ್ ಪನ್ಲೆ.'], explanation: 'ಬದಲಾವಣೆ ಇತ್ತ್ಂಡ = if there is a change, ತೆರಿಪಾಲೆ = please let (me) know.' },
            i4: { model: 'ನಮ ಪರಿಸರೊನು ಒರಿಪಾವೊಡು.', accepted: ['ಎಂಕುಲು ಪರಿಸರೊನು ಒರಿಪಾವೊಡು.', 'ನಮ ಪರಿಸರೊನು ರಕ್ಷಣೆ ಮಲ್ಪೊಡು.', 'ಎಂಕುಲು ಪರಿಸರೊನು ರಕ್ಷಣೆ ಮಲ್ಪೊಡು.', 'ನಮ ಪರಿಸರ ಒರಿಪಾವೊಡು.'], explanation: 'ನಮ = we (all of us), ಪರಿಸರ = environment, ಒರಿಪಾವೊಡು = must protect: -ಒಡು says "should".' },
            i5: { model: 'ಎಂಕ್ಲೆನ ಕಾಲೇಜ್ ಕರಿನ ವಾರ ನೆತ್ತೆರ್ ದಾನ ಶಿಬಿರ ಮಲ್ತ್ಂಡ್. ಮಸ್ತ್ ವಿದ್ಯಾರ್ಥಿಲು ಬೊಕ್ಕ ಮಾಸ್ಟ್ರುಲು ಪಾಲ್ ಪಡೆಯೆರ್. ಡಾಕ್ಟ್ರುಲು ಮಾತೆರೆಗ್ಲಾ ಅಕ್ಲೆನ ಬೆಂಬಲೊಗು ಸೊಲ್ಮೆ ಪಂಡೆರ್.', accepted: ['ಎಂಕ್ಲೆನ ಕಾಲೇಜ್ ಕರಿನ ವಾರ ರಕ್ತದಾನ ಶಿಬಿರ ಮಲ್ತ್ಂಡ್. ಮಸ್ತ್ ವಿದ್ಯಾರ್ಥಿಲು ಬೊಕ್ಕ ಮಾಸ್ಟ್ರುಲು ಪಾಲ್ ಪಡೆಯೆರ್. ಡಾಕ್ಟ್ರುಲು ಮಾತೆರೆಗ್ಲಾ ಅಕ್ಲೆನ ಬೆಂಬಲೊಗು ಸೊಲ್ಮೆ ಪಂಡೆರ್.'], explanation: 'ನೆತ್ತೆರ್ ದಾನ = blood donation, ಪಾಲ್ ಪಡೆಯೆರ್ = took part, ಸೊಲ್ಮೆ ಪಂಡೆರ್ = said thanks.' },
            i6: { model: 'ರಡ್ಡ್ ದಿನತ ರಜೆ ಕೇನೆರೆ ಯಾನ್ ಈ ಕಾಗದ ಬರೆವೊಂದುಲ್ಲೆ.', accepted: ['ರಡ್ಡ್ ದಿನ ರಜೆ ಕೇನೆರೆ ಯಾನ್ ಈ ಕಾಗದ ಬರೆವೊಂದುಲ್ಲೆ.', 'ರಡ್ಡ್ ದಿನತ ರಜೆ ಕೇನೆರೆ ಯಾನ್ ಉಂದೆನ್ ಬರೆವೊಂದುಲ್ಲೆ.', 'ಯಾನ್ ರಡ್ಡ್ ದಿನತ ರಜೆ ಕೇನೆರೆ ಈ ಕಾಗದ ಬರೆವೊಂದುಲ್ಲೆ.', 'ರಡ್ಡ್ ದಿನತ ರಜೆ ಕೇನೆರೆ ಯಾನ್ ಈ ಪತ್ರ ಬರೆವೊಂದುಲ್ಲೆ.'], explanation: 'ರಡ್ಡ್ ದಿನತ ರಜೆ = two days\' leave, ಕೇನೆರೆ = to ask for, ಬರೆವೊಂದುಲ್ಲೆ = (I) am writing.' },
            q1: { model: 'ಕಷ್ಟದ ಬೇಲೆಗ್ ಏಪಲಾ ಫಲ ತಿಕ್ಕುಂಡು.', accepted: ['ಕಷ್ಟ ಬತ್ತ್ ಬೇಲೆ ಮಲ್ತ್ಂಡ ಏಪಲಾ ಫಲ ತಿಕ್ಕುಂಡು.', 'ಕಷ್ಟದ ಬೇಲೆಗ್ ಏಪಲ ಫಲ ತಿಕ್ಕುಂಡು.', 'ಪರಿಶ್ರಮೊಗು ಏಪಲಾ ಫಲ ತಿಕ್ಕುಂಡು.'], explanation: 'ಕಷ್ಟದ ಬೇಲೆ = hard work, ಏಪಲಾ = always, ಫಲ ತಿಕ್ಕುಂಡು = gets its fruit.' },
            q2: { model: 'ಫಲಿತಾಂಶೊನು ಎಲ್ಲೆ ಪ್ರಕಟ ಮಲ್ಪುವೆರ್.', accepted: ['ಫಲಿತಾಂಶ ಎಲ್ಲೆ ಪ್ರಕಟ ಮಲ್ಪುವೆರ್.', 'ಫಲಿತಾಂಶೊನು ಎಲ್ಲೆ ಘೋಷಣೆ ಮಲ್ಪುವೆರ್.', 'ಎಲ್ಲೆ ಫಲಿತಾಂಶೊನು ಪ್ರಕಟ ಮಲ್ಪುವೆರ್.', 'ಫಲಿತಾಂಶ ಎಲ್ಲೆ ಬರ್ಪುಂಡು.'], explanation: 'ಫಲಿತಾಂಶ = results, ಎಲ್ಲೆ = tomorrow, ಪ್ರಕಟ ಮಲ್ಪುವೆರ್ = (they) will announce.' },
            q3: { model: 'ಇರೆನ ಬೇಗದ ಉತ್ತರೊಗು ಸೊಲ್ಮೆಲು.', accepted: ['ಇರೆನ ಬೇಗದ ಪ್ರತಿಕ್ರಿಯೆಗ್ ಸೊಲ್ಮೆಲು.', 'ಬೇಗ ಉತ್ತರ ಕೊರಿನೆಕ್ ಸೊಲ್ಮೆಲು.', 'ಇರೆನ ಬೇಗದ ಉತ್ತರೊಗು ಧನ್ಯವಾದೊಲು.', 'ಇರೆನ ಬೇಗದ ಉತ್ತರೊಗು ಸೊಲ್ಮೆ.'], explanation: 'ಬೇಗದ ಉತ್ತರ = quick reply, ಸೊಲ್ಮೆಲು = thanks.' },
            q4: { model: 'ಸುರಕ್ಷತೆ ಮಾತೆರೆನ ಜವಾಬ್ದಾರಿ.', accepted: ['ಸುರಕ್ಷತೆ ಮಾತೆರೆನಲಾ ಜವಾಬ್ದಾರಿ.', 'ಸುರಕ್ಷೆ ಮಾತೆರೆನ ಜವಾಬ್ದಾರಿ.', 'ಭದ್ರತೆ ಮಾತೆರೆನ ಜವಾಬ್ದಾರಿ.'], explanation: 'ಮಾತೆರೆನ = everyone\'s, ಜವಾಬ್ದಾರಿ = responsibility.' }
        },
        'translation-advanced-3': {
            i1: { source: 'ಯಾನ್ ಪ್ರತಿ ತಿಂಗೊಲು ಬಜೆಟ್ ಮಲ್ಪುವೆ.' },
            i2: { source: 'ನಮ ಬೋಡಾವಂದಿನ ಖರ್ಚಿನ್ ಕಮ್ಮಿ ಮಲ್ಪೊಡು.' },
            i3: { source: 'ಈ ವರ್ಸ ಪೊಸ ಕಾರ್ ದೆತೊನೆರೆ ಎಂಕ್ಲೆಡ ಕಾಸ್ ಇಜ್ಜಿ.' },
            i4: { source: 'ಈರ್ ಇತ್ತೆ ಕಾಸ್ ಪಾಡ್ಂಡ, ಇರೆನ ಕಾಸ್ ಬುಲೆಪುಂಡು.' },
            i5: { source: 'ಪ್ರತಿ ಒಂಜಿ ಹೂಡಿಕೆಡ್ಲಾ ಒಂತೆ ಅಪಾಯ ಉಪ್ಪುಂಡು.' },
            i6: { source: 'ಎನ್ನ ಪಳಿ ಬ್ಯಾಂಕ್‌ಡ್ದ್ ಸಾಲ ದೆತ್ತ್‌ದ್ ಒಂಜಿ ಎಲ್ಯ ಅಂಗಡಿ ತೆರೆಯೆ. ಸುರುತ ವರ್ಸ ಆಯಗ್ ಮಸ್ತ್ ಲಾಭ ಬತ್ತ್‌ಜಿ. ಆಂಡ ಆಯೆ ಕಷ್ಟ ಬತ್ತ್ ಬೇಲೆ ಮಲ್ತೆ, ಬೊಕ್ಕ ಇತ್ತೆ ಆಯನ ವ್ಯಾಪಾರ ಎಡ್ಡೆ ನಡತೊಂದುಂಡು.' },
            q1: { source: 'ಕಾಸ್ ಒರಿಪಾವುನ ಎಡ್ಡೆ ಅಭ್ಯಾಸ.' },
            q2: { source: 'ಎಂಕ್ಲೆನ ಮಲ್ಲ ಖರ್ಚಿ ಇಲ್ಲದ ಬಾಡಿಗೆ.' },
            q3: { source: 'ಸಾಲೊನು ಸಮಯೊಗು ಸರಿಯಾದ್ ಕಟ್ಟ್‌ಲೆ.' },
            q4: { source: 'ಕಂಪೆನಿ ಈ ವರ್ಸ ಎಡ್ಡೆ ಲಾಭ ಮಲ್ತ್ಂಡ್.' }
        },
        'translation-advanced-4': {
            i1: { source: 'ಮಾಲಿನ್ಯ' },
            i2: { source: 'ಬರ' },
            i3: { source: 'ಎಂಕ್ಲೆನ ಕಾಲೇಜ್‌ಡ್ ಪ್ಲಾಸ್ಟಿಕ್ ಚೀಲೊಲೆನ್ ನಿಷೇಧ ಮಲ್ತೆರ್.' },
            i4: { source: 'ನಮ ನೀರ್‌ನ್ ಒರಿಪಾವೊಡು.' },
            i5: { source: 'ಗಾಳಿ ಬೊಕ್ಕ ಸೂರ್ಯನ ಬೊಲ್ಪು ನವೀಕರಿಸೆರೆ ಆಪಿನ ಶಕ್ತಿದ ಮೂಲೊಲು.' },
            i6: { source: 'ಬರ್ಪಿ ತಿಂಗೊಲು ಲೈಬ್ರೆರಿದ ಮಾಡ್‌ದ ಮಿತ್ತ್ ಸೋಲಾರ್ ಪ್ಯಾನೆಲ್‌ಲೆನ್ ಪಾಡುವೆರ್.' },
            q1: { source: 'ಪೇಂಟೆಲೆಡ್ ಗಾಳಿದ ಮಾಲಿನ್ಯ ಜಾಸ್ತಿ ಆವೊಂದುಂಡು.' },
            q2: { source: 'ಕಾಗದೊನು ಪ್ರತಿ ವಾರ ಕುಡ ಉಪಯೋಗ ಮಲ್ಪುವೆರ್.' },
            q3: { source: 'ಬರತ ದೆಸೆಡ್ದ್ ಬೆನ್ನಿದಕುಲು ಮಸ್ತ್ ಕಷ್ಟ ಬತ್ತೆರ್.' },
            q4: { source: 'ಈ ಕೆದುನು ಊರುದ ಸ್ವಯಂಸೇವಕೆರ್ ಸ್ವಚ್ಛ ಮಲ್ತೆರ್.' }
        }
    },
    placement: {
        b4: { prompt: '"ಬೂಕು" in English is…', explanation: 'ಬೂಕು (also ಪುಸ್ತಕ) means book.' },
        a5: { prompt: '"ಸಭೆನ್ ದುಂಬು ಪಾಡ್ದೆರ್" best translates as…', explanation: 'ದುಂಬು ಪಾಡುನ means to put ahead, to postpone; with no doer named, English says "has been postponed".' }
    }
};
