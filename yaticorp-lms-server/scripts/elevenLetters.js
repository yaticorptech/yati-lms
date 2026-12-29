/**
 * Letters read by ElevenLabs (2026-12-28): each is made once, kept with the other clips (and so in R2 when it is set
 * up), and copied under its own name into cache/runs/elevenlabs-<lang>/ to be listened to.
 *
 *   node scripts/elevenLetters.js kn ಅ ಆ ಇ          these letters, the woman's voice
 *   node scripts/elevenLetters.js kn --dry ಅ ಆ      only what would be sent, and its characters
 *
 * A letter already made is not asked for (or paid for) again.
 */
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const [lang, ...letters] = args.filter((a) => a !== '--dry');

(async () => {
    if (!lang || !letters.length) { console.error('Usage: node scripts/elevenLetters.js <lang> [--dry] <letter> …'); process.exit(1); }
    const store = require('../src/tts/store');
    const engines = require('../src/tts/engines');
    const eleven = require('../src/tts/elevenlabs');
    const r2 = require('../src/tts/r2');
    const out = path.join(__dirname, '..', 'cache', 'runs', `elevenlabs-${lang}`);
    // Each letter as the app's own clip of it: the pronunciation dictionary's spelling for this engine is part of its key.
    const voices = require('../src/tts/router');
    const clips = letters.map((t) => {
        const c = store.clean(t, lang, 'f', { languages: engines.languages() });
        if (c.error) return c;
        const { spoken } = voices.prepare(c, 'elevenlabs');
        return { ...c, engine: 'elevenlabs', ...(spoken !== c.text ? { spoken } : {}) };
    });
    const bad = clips.find((c) => c.error);
    if (bad) { console.error(bad.error); process.exit(1); }
    const chars = clips.reduce((n, c) => n + [...(c.spoken || c.text)].length, 0);
    console.log(`${clips.length} letters, ${chars} characters · model ${eleven.model()} · voice ${eleven.voiceOf(lang, 'f')} · R2 ${r2.on() ? 'on' : 'off'}`);
    if (DRY) return;
    if (!eleven.on()) { console.error('ELEVENLABS_API_KEY is not set in .env.'); process.exit(1); }
    fs.mkdirSync(out, { recursive: true });
    let made = 0, had = 0, failed = 0, inR2 = 0;
    for (const [i, c] of clips.entries()) {
        try {
            const before = store.has(c);
            const file = await store.make(c);
            before ? had++ : made++;
            fs.copyFileSync(file, path.join(out, `${String(i + 1).padStart(2, '0')}-${c.text}.wav`));
            // Whether it is truly in R2 now (a put that failed is only logged by the store).
            let there = false;
            if (r2.on()) { there = await r2.exists(store.r2Key(c)); if (!there) { await r2.put(store.r2Key(c), fs.readFileSync(file), 'audio/wav'); there = await r2.exists(store.r2Key(c)); } }
            if (there) inR2++;
            console.log(`  ${c.text}${c.spoken ? ` (said as ${c.spoken})` : ''}  ${before ? 'already made' : 'made'}  ${(fs.statSync(file).size / 1024).toFixed(0)} KB${r2.on() ? (there ? '  in R2' : '  NOT in R2') : ''}`);
        } catch (e) { failed++; console.log(`  ${c.text}  failed: ${e.message}`); if (e.status === 401) break; }
    }
    console.log(`Done: ${made} made, ${had} already made, ${failed} failed${r2.on() ? `, ${inR2} in R2` : ''}. To listen: ${out}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
