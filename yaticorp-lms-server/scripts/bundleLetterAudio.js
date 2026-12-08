/**
 * Puts every course's Letters audio inside the student app (2026-12-07, the user: "the letters must speak at once,
 * without waiting for the download"). The letters never change, so their clips ship with the app — the website and
 * the phone app alike — and the letters page and Letters lessons play at once, with no Download screen and no wait
 * on the voice service.
 *
 * For every Indian-language course: each letter of its letters page, and every text its Letters lessons read aloud
 * (the cards' words and sentences, the matching pairs, the choices), taken from the clips this server has already
 * made (cache/tts), made small (AAC, 24 kHz, mono, macOS `afconvert`) and written to
 * yaticorp-lms-student/public/linguistic/letters/, with an index the app reads (meta.js bundledClip).
 *
 * A clip not made yet is left out (the app then asks the server for it, as before) and counted; make the missing ones
 * first with `node scripts/makeIndicAudio.js --courses <code>`, then run this again. Re-run after letters are recorded
 * again (recordLetters.js): the app ignores a course's bundled clips once the server's letters are newer.
 *
 *   node scripts/bundleLetterAudio.js                every Indian-language course
 *   node scripts/bundleLetterAudio.js --courses ml   only those courses (the others' bundled clips are kept)
 *   node scripts/bundleLetterAudio.js --dry          only count what is there and what is missing
 */
require('dotenv').config();
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const mongoose = require('mongoose');

const STUDENT = path.join(__dirname, '..', '..', 'yaticorp-lms-student');
const OUT = path.join(STUDENT, 'public', 'linguistic', 'letters');
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const DRY = args.includes('--dry');
const ONLY = (opt('--courses') || '').split(',').map((c) => c.trim()).filter(Boolean);

(async () => {
    const store = require('../src/tts/store');
    const { buildLesson, stepSpeech, chartSpeech } = await require('./appLogic').loadAppLogic(STUDENT);
    await mongoose.connect(process.env.MONGO_URI || process.env.MONGODB_URI);
    const svc = require('../src/linguistic/service');
    const { courseCodes } = require('../src/linguistic/courses');
    const { CODES } = require('../src/linguistic/languages');
    const alphabet = require('../src/linguistic/alphabet');
    const { getConfig } = require('../src/linguistic/config');
    const config = await getConfig();

    // English letters are made on the device (Kokoro); world languages read in the device's voice.
    const indic = courseCodes().filter((c) => c !== 'en' && store.LANGUAGES.includes(c));
    const courses = ONLY.length ? ONLY.filter((c) => indic.includes(c)) : indic;
    if (!courses.length) { console.error(`No such course. Indian-language courses: ${indic.join(', ')}`); process.exit(1); }
    const helpers = ['en', ...CODES.filter((c) => c !== 'en')];

    const perCourse = {};
    for (const course of courses) {
        const seen = new Map();
        // Only the woman's plain voice: the one the letters are read in.
        const add = ([text, lang, voice]) => {
            if (voice && voice !== 'f') return;
            const c = store.clean(text, lang, 'f');
            if (!c.error && c.lang === course) seen.set(c.text, c);
        };
        try { chartSpeech(alphabet.chartOf(course), { table: false }).forEach(add); } catch { /* no letters page */ }
        for (const helper of helpers) {
            const progress = { course, language: helper };
            for (const doc of await svc.lessonsFor(progress)) {
                if (doc.review !== 'letters' && doc.review !== 'lettersExam') continue;
                try {
                    const served = svc.serve(doc, progress);
                    if (served) buildLesson(svc.publicLesson(served, null, config)).flatMap(stepSpeech).forEach(add);
                } catch (e) { console.warn(`  skipped ${course}/${helper} "${doc.title}": ${e.message}`); }
            }
        }
        perCourse[course] = [...seen.values()];
    }
    await mongoose.disconnect();

    const indexFile = path.join(OUT, 'index.json');
    const index = (() => { try { return JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch { return { revs: {}, clips: {} }; } })();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'letters-'));
    let total = 0, bytes = 0;
    for (const course of courses) {
        const clips = perCourse[course];
        const ready = clips.filter((c) => store.has(c)), missing = clips.length - ready.length;
        console.log(`${course}: ${clips.length} texts, ${ready.length} made, ${missing} not made yet`);
        if (DRY) continue;
        const dir = path.join(OUT, course);
        fs.rmSync(dir, { recursive: true, force: true });
        if (ready.length) fs.mkdirSync(dir, { recursive: true });
        for (const key of Object.keys(index.clips)) if (key.startsWith(`${course}|`)) delete index.clips[key];
        for (const c of ready) {
            // A clip kept from before clips were tidied is tidied now, from disk (store.make, no voice service).
            const wav = await store.make(c);
            const name = `${crypto.createHash('sha256').update(c.text).digest('hex').slice(0, 16)}.m4a`;
            const tmpOut = path.join(tmp, name);
            execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac@24000', '-c', '1', '-b', '40000', wav, tmpOut]);
            fs.renameSync(tmpOut, path.join(dir, name));
            index.clips[`${course}|${c.text}`] = `${course}/${name}`;
            bytes += fs.statSync(path.join(dir, name)).size; total += 1;
        }
        // The server's letters revision these were taken at: newer letters on the server win (meta.js).
        index.revs[course] = store.letterRev(course);
    }
    fs.rmSync(tmp, { recursive: true, force: true });
    if (DRY) return;
    fs.writeFileSync(indexFile, `${JSON.stringify(index)}\n`);
    console.log(`Bundled ${total} clips, ${(bytes / 1048576).toFixed(1)} MB, into ${path.relative(process.cwd(), OUT)}.`);
})().catch((e) => { console.error(e); process.exit(1); });
