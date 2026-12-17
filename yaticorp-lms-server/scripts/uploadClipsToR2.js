/**
 * Puts the voice clips made on this computer into Cloudflare R2 (2026-12-16), so the live server (Vercel, no disk of
 * its own) has them and no student waits for the voice model to make them. Clips already in R2 are skipped, so it is
 * safe to run again. Needs the four R2_* settings in .env (src/tts/r2.js).
 *
 *   node scripts/uploadClipsToR2.js            every course's letters page (what a new student waits for first)
 *   node scripts/uploadClipsToR2.js --all      every clip made on this computer (letters and lessons)
 *   node scripts/uploadClipsToR2.js --dry      only count what would go up
 *
 * Make the clips first: bash scripts/overnightAudio.sh letters  (or without "letters", for the lessons too).
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const ALL = args.includes('--all');
const DRY = args.includes('--dry');
const STUDENT = path.join(__dirname, '..', '..', 'yaticorp-lms-student');

(async () => {
    const r2 = require('../src/tts/r2');
    const store = require('../src/tts/store');
    if (!DRY && !r2.on()) { console.error('R2 is not set up: add R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET to .env.'); process.exit(1); }

    // [file, R2 key] for each clip to send.
    const list = [];
    if (ALL) {
        // Every tidied clip (v2) on disk; the older untidied ones (v1) are tidied as they are asked for, not sent.
        for (const name of fs.readdirSync(store.CACHE)) {
            if (!/^[0-9a-f]{64}\.wav$/.test(name)) continue;
            list.push([path.join(store.CACHE, name), `tts/${name}`]);
        }
    } else {
        const { chartSpeech } = await require('./appLogic').loadAppLogic(STUDENT);
        const alphabet = require('../src/linguistic/alphabet');
        const { courseCodes } = require('../src/linguistic/courses');
        const missing = {};
        for (const code of courseCodes()) {
            let chart; try { chart = alphabet.chartOf(code); } catch { continue; }
            if (!chart) continue;
            for (const [text, lang, voice] of chartSpeech(chart, { table: false })) {
                const clip = store.clean(text, lang, voice);
                if (clip.error) continue;
                const file = store.fileOf(clip);
                if (fs.existsSync(file)) list.push([file, store.r2Key(clip)]);
                else missing[code] = (missing[code] || 0) + 1;
            }
        }
        const gaps = Object.entries(missing).filter(([c]) => c !== 'en');
        if (gaps.length) console.log(`Not made on this computer yet (run: bash scripts/overnightAudio.sh letters): ${gaps.map(([c, n]) => `${c} ${n}`).join(' · ')}`);
    }
    const unique = [...new Map(list.map((x) => [x[1], x])).values()];
    const bytes = unique.reduce((n, [f]) => n + fs.statSync(f).size, 0);
    console.log(`${unique.length} clips on this computer, ${(bytes / 1024 / 1024).toFixed(1)} MB.`);
    if (DRY) return;

    let sent = 0, there = 0, failed = 0, next = 0;
    const worker = async () => {
        while (next < unique.length) {
            const [file, key] = unique[next++];
            try {
                if (await r2.exists(key)) there++;
                else { await r2.put(key, await fs.promises.readFile(file), 'audio/wav'); sent++; }
            } catch (e) { failed++; console.warn(`  failed ${key}: ${e.message}`); }
            const n = sent + there + failed;
            if (n % 50 === 0 || n === unique.length) console.log(`  ${n}/${unique.length} · ${sent} sent, ${there} already there${failed ? `, ${failed} failed` : ''}`);
        }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
    console.log(`Done: ${sent} sent, ${there} already in R2, ${failed} failed.`);
})().catch((e) => { console.error(e); process.exit(1); });
