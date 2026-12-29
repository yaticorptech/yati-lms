// School / college / university search for the checkout's "School / college / university" box.
// The list (data/institutions.json.gz, built by scripts/build-institutions.mjs from OpenStreetMap) is held in memory
// and searched here, so the suggestions never depend on an outside service and answer in a few milliseconds.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// a name that says it is a place of study: a word like school / college / vidyalaya, or a known short form (IIT,
// ZPHS, KV, JNV, DAV…). The map data also holds stray labels ("V", "Block 2", a person's name): those are left out.
const EDU = /school|college|universit|institut|academy|acadamy|vidyal|vidya|vidhya|shala|shaala|mandir|polytechnic|convent|gurukul|campus|pathshala|madrasa|madarsa|madrassa|seminary|montessori|kindergarten|nursery|pre-?school|play ?school|kidz?\b|educat|learning|studies|\b(iit|iiit|nit|iim|iiser|aiims|bits|iti|kv|jnv|dav|zphs|zpps|zp|mpps|mpups|ups|gps|gms|ghs|gss|gsss|gmss|ghss|hss|shs|sss|cbse|icse|puc|pu|vhse)\b|kendriya|navodaya|high\b|higher sec|secondary|primary|matric|junior|degree|engineering|polytech|faculty/i;
const NOT_EDU = /hospital|clinic|nursing home|dispensary|pharmacy|medical cent|dept\b|department|office|hostel|quarters|canteen|mess\b|temple|mosque|church|bank\b|atm\b|police|bus stop|parking|playground|stadium|gate\b|hotel|restaurant|shop|store|market|apartment|residency/i;
const STRONG = /school|college|universit|institut|academy|vidyal/i;
export function isInstitutionName(name) {
  const letters = (name.match(/\p{L}/gu) || []).length;
  if (letters < 3 || !EDU.test(name)) return false;
  return !(NOT_EDU.test(name) && !STRONG.test(name));
}

// lower case, no accents or punctuation: "St. Agnes' High-School" → "st agnes high school"
export const normalise = (s) =>
  String(s || '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// words written more than one way: a name with either form is found by both ("Govt" ↔ "Government", "St" ↔ "Saint")
const SAME = [
  ['st', 'saint', 'sent'],
  ['govt', 'government', 'gov', 'govern'],
  ['sr', 'senior'],
  ['jr', 'junior'],
  ['hr', 'higher'],
  ['sec', 'secondary'],
  ['univ', 'university'],
  ['inst', 'institute'],
  ['engg', 'engineering', 'eng'],
  ['coll', 'college'],
  ['sch', 'school'],
  ['vidyalaya', 'vidyalay', 'vidyalayam', 'vidhyalaya', 'vidhyalay', 'vidyalayaa'],
  ['mahavidyalaya', 'mahavidyalay', 'mahavidhyalaya'],
  ['pvt', 'private'],
  ['intl', 'international'],
  ['no', 'number'],
  ['mt', 'mount'],
  ['eng', 'english'],
];
const ALSO = new Map();
for (const group of SAME) for (const w of group) ALSO.set(w, [...(ALSO.get(w) || []), ...group.filter((x) => x !== w)]);
const intern = new Map();
const word = (w) => intern.get(w) ?? (intern.set(w, w), w);
const words = (s) => {
  const out = new Set();
  for (const w of normalise(s).split(' ')) {
    if (!w) continue;
    out.add(word(w));
    for (const x of ALSO.get(w) || []) out.add(word(x));
  }
  return [...out];
};

let DATA = null; // { rows, name: string[][], place: string[][], norm: string[], sorted: string[], ids: Map }
function load() {
  if (DATA) return DATA;
  const file = path.join(import.meta.dirname, 'data', 'institutions.json.gz');
  if (!fs.existsSync(file)) return (DATA = { rows: [], name: [], place: [], norm: [], sorted: [], ids: new Map() });
  const { states, districts, rows } = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  const name = [];
  const place = [];
  const norm = [];
  const ids = new Map(); // word → ids of the rows whose name or town has it
  rows.forEach((r, i) => {
    const [n, town, d, s] = r;
    r[2] = districts[d] || '';
    r[3] = states[s] || '';
    name[i] = words(n);
    place[i] = words(`${town} ${r[2]}`);
    norm[i] = normalise(n);
    for (const w of new Set([...name[i], ...place[i]])) {
      let list = ids.get(w);
      if (!list) ids.set(w, (list = []));
      list.push(i);
    }
  });
  DATA = { rows, name, place, norm, sorted: [...ids.keys()].sort(), ids };
  console.log(`[institutions] ${rows.length} schools, colleges and universities loaded`);
  return DATA;
}
export const institutionCount = () => load().rows.length;

// the rows with a word that starts with `prefix`
function withPrefix(d, prefix) {
  let lo = 0;
  let hi = d.sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (d.sorted[mid] < prefix) lo = mid + 1;
    else hi = mid;
  }
  const lists = [];
  let size = 0;
  for (let i = lo; i < d.sorted.length && d.sorted[i].startsWith(prefix); i++) {
    const list = d.ids.get(d.sorted[i]);
    lists.push(list);
    size += list.length;
  }
  return { lists, size };
}

const cache = new Map(); // query → answer (the most recent 2000)
export function searchInstitutions(q, max = 8) {
  const query = normalise(q).slice(0, 80);
  if (!query) return [];
  if (cache.has(query)) return cache.get(query);
  const d = load();
  const terms = [...new Set(query.split(' '))];
  // start from the term with the fewest rows, then check the others against each of them
  const sets = terms.map((t) => ({ t, ...withPrefix(d, t) })).sort((a, b) => a.size - b.size);
  if (!sets.length || !sets[0].size) return remember(query, []);
  const candidates = new Set();
  for (const list of sets[0].lists) for (const i of list) candidates.add(i);
  const best = []; // [score…, id], the `max` best so far
  for (const i of candidates) {
    const nameWords = d.name[i];
    const placeWords = d.place[i];
    let inName = 0;
    let exact = 0;
    let ok = true;
    for (const t of terms) {
      const n = nameWords.find((w) => w.startsWith(t));
      if (n) {
        inName++;
        if (n === t) exact++;
      } else if (!placeWords.some((w) => w.startsWith(t))) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    // rank: the name starts with what was typed › every word found in the name › some found only in the town;
    // then more whole-word matches, then the shorter name
    const tier = d.norm[i].startsWith(query) ? 0 : inName === terms.length ? 1 : 2;
    const score = [tier, -exact, d.norm[i].length, i];
    let at = best.length;
    while (at > 0 && less(score, best[at - 1]) < 0) at--;
    if (at < max) {
      best.splice(at, 0, score);
      if (best.length > max) best.pop();
    }
  }
  return remember(query, best.map((s) => answer(d.rows[s[3]])));
}
const less = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3];
function remember(query, result) {
  if (cache.size >= 2000) cache.delete(cache.keys().next().value);
  cache.set(query, result);
  return result;
}
function answer([name, town, district, state]) {
  const place = [...new Set([town, district, state].filter(Boolean))].join(', ');
  const where = town || district;
  return { name, place, value: where ? `${name}, ${where}` : name };
}
