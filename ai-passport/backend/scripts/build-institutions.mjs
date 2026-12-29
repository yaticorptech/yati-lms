// Builds backend/data/institutions.json.gz — the school / college / university list the checkout searches — from
// the raw list pulled out of OpenStreetMap's India file (see the note at the end of this file).
//   node backend/scripts/build-institutions.mjs <raw.json>
// raw.json: [[name, town, district, state, kind, lon, lat], …]
// Keeps only names that clearly are a place of study, and one entry for each name in each town.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { isInstitutionName, normalise } from '../institutions.js';

const [, , rawPath] = process.argv;
if (!rawPath) throw new Error('usage: node backend/scripts/build-institutions.mjs <raw.json>');
const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));

const tidy = (s) => String(s || '').replace(/\s+/g, ' ').replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, '').trim();
const states = [];
const districts = [];
const indexOf = (list, value) => {
  if (!value) return -1;
  let i = list.indexOf(value);
  if (i < 0) i = list.push(value) - 1;
  return i;
};
const seen = new Set();
const rows = [];
let dropped = 0;
for (const [rawName, rawTown, rawDistrict, rawState, kind] of raw) {
  const name = tidy(rawName);
  if (!isInstitutionName(name)) {
    dropped++;
    continue;
  }
  const state = tidy(rawState);
  const district = tidy(rawDistrict);
  let town = tidy(rawTown);
  if (normalise(town) === normalise(name)) town = '';
  const key = `${normalise(name)}|${normalise(town || district)}`;
  if (seen.has(key)) continue;
  seen.add(key);
  rows.push([name, town, indexOf(districts, district), indexOf(states, state), kind === 'university' ? 2 : kind === 'college' ? 1 : 0]);
}
const out = path.join(import.meta.dirname, '..', 'data', 'institutions.json.gz');
fs.mkdirSync(path.dirname(out), { recursive: true });
const body = JSON.stringify({ built: new Date().toISOString().slice(0, 10), source: 'OpenStreetMap contributors (ODbL)', states, districts, rows });
fs.writeFileSync(out, zlib.gzipSync(body, { level: 9 }));
console.log(`${rows.length} institutions kept, ${dropped} names dropped, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB → ${out}`);

/* The raw list: download https://download.geofabrik.de/asia/india-latest.osm.pbf, then with Python's `osmium` and
   `shapely` packages take every amenity=school / college / university that has a name, its centre point, its state
   and district (the admin_level 4 / 5 boundary it lies in) and its town (the nearest place=city / town / suburb /
   village node close enough to it). */
