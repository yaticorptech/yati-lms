/**
 * Every slot of the sections' lessons (more.js), with its English and Kannada, as a worksheet for writing a language's
 * file (content/sections/langs/<code>.js): one line a slot — id, kind, English, Kannada, and that language's text
 * where it is written already.
 *
 *   node scripts/sectionSlots.js                 the slots by level, counted
 *   node scripts/sectionSlots.js beginner tcy    that level's slots, with what Tulu has
 */
const path = require('path');
const fs = require('fs');
const dir = path.join(__dirname, '..', 'src', 'linguistic', 'content', 'sections');
const SECTIONS = fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().map((f) => require(path.join(dir, f)));
const base = require('../src/linguistic/content/more');
const DATA = Object.fromEntries(Object.entries(base).map(([level, units]) => [level, { ...units }]));
for (const s of SECTIONS) DATA[s.level] = { ...(DATA[s.level] || {}), ...s.units };
const BASE = ['beginner', 'intermediate'].map((level) => ({ level, units: Object.fromEntries(Object.entries(DATA[level] || {}).filter(([, u]) => !Array.isArray(u.lessons)).map(([key, u]) => [key, { lessons: [
    ...(Array.isArray(u.words) ? [{ kind: 'words', list: u.words }] : []),
    ...(Array.isArray(u.phrases) ? [{ kind: 'phrases', list: u.phrases }] : []),
    ...(u.story ? [{ kind: 'story', title: u.story.title, text: u.story.text, questions: u.story.questions }] : [])
] }]).filter(([, u]) => u.lessons.length)) }));
const slotsOf = (level, key, li, l) => {
    const b = `${level}|${key}|${li}`; const out = [];
    if (l.kind === 'words') (l.list || []).forEach((w, i) => out.push([`${b}|w${i}`, w, 'word']));
    if (l.kind === 'phrases') (l.list || []).forEach((x, i) => out.push([`${b}|p${i}`, x, 'phrase']));
    if (l.kind === 'story' || l.kind === 'listen') {
        if (l.title && typeof l.title === 'object') out.push([`${b}|title`, l.title, 'title']);
        if (l.text) out.push([`${b}|text`, l.text, 'story text']);
        if (l.scenario) out.push([`${b}|scenario`, l.scenario, 'scenario']);
        (l.lines || []).forEach((x, i) => out.push([`${b}|l${i}`, x, `line (${x.speaker})`]));
        (l.questions || []).forEach((q, qi) => { out.push([`${b}|q${qi}`, q.q, 'question']); (q.options || []).forEach((o, oi) => out.push([`${b}|q${qi}o${oi}`, o, oi === 0 ? 'right option' : 'option'])); });
    }
    return out;
};
const all = [...SECTIONS, ...BASE].map((sec) => ({ level: sec.level, slots: Object.entries(sec.units || {}).flatMap(([key, u]) => (u.lessons || []).flatMap((l, li) => slotsOf(sec.level, key, li, l))) })).filter((x) => x.slots.length);
const text = (o, c) => (typeof o === 'string' ? (c === 'en' ? o : '') : o?.[c] || '');
// What a language's own files hold (langs/<code>.js and langs/base/<code>.js), by slot id.
const packOf = (c) => Object.assign({}, ...['', 'base'].map((d) => { try { return require(path.join(dir, 'langs', d, `${c}.js`)).items || {}; } catch { return {}; } }));
const [level, code] = process.argv.slice(2);
if (!level) {
    for (const s of all) console.log(`${s.level}: ${s.slots.length} slots, ${s.slots.reduce((n, [, o]) => n + [...text(o, 'kn')].length, 0)} Kannada letters`);
} else {
    const own = code ? packOf(code) : {};
    for (const s of all.filter((x) => x.level === level)) for (const [id, o, kind] of s.slots) console.log([id, kind, text(o, 'en'), text(o, 'kn'), code ? own[id] || text(o, code) : ''].join('\t'));
}
