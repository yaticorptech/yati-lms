import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { CATALOG, EXTRA, SECTIONS, CATEGORIES, gamesIn, sectionForClass } = await import('../../src/career/components/games/catalog.js');

// The server's whitelist is the list of games that really exist.
const serverIds = fs.readFileSync(new URL('../../../yaticorp-lms-server/src/career/data/gameIds.js', import.meta.url), 'utf8');
const EXISTING = [...serverIds.slice(serverIds.indexOf('GAME_IDS = '), serverIds.indexOf(serverIds.includes('// The 84 games') ? '// The 84 games' : ']);')).matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);

// How many games there are is not fixed (2026-12-07, the user): games are added and removed freely, so nothing
// here counts them. It checks only that every game sits in a real section and category, and none is listed twice.
const SECTION_KEYS = new Set(SECTIONS.map((x) => x.key));
const CATEGORY_KEYS = new Set(CATEGORIES.map((x) => x.key));
test('every game is in a real section and category', () => {
  assert.ok(CATALOG.length > 0);
  for (const g of CATALOG) {
    assert.ok(SECTION_KEYS.has(g.section), `${g.id}: section ${g.section}`);
    assert.ok(CATEGORY_KEYS.has(g.category), `${g.id}: category ${g.category}`);
  }
});

test('no id or title twice: each game belongs to one section', () => {
  assert.equal(new Set(CATALOG.map((g) => g.id)).size, CATALOG.length);
  assert.equal(new Set(CATALOG.map((g) => g.title)).size, CATALOG.length);
});

test('ready games exist; split/extend come from an existing game; new ids are not taken', () => {
  for (const g of CATALOG) {
    if (g.status === 'ready') assert.ok(EXISTING.includes(g.id), g.id);
    else if (g.status === 'new') assert.ok(!EXISTING.includes(g.id), g.id);
    else assert.ok(EXISTING.includes(g.from) && !EXISTING.includes(g.id), g.id);
  }
});

// Removing a game is allowed (2026-12-07, the user); the server keeps its id so old records stay valid.
test('class → section', () => {
  assert.equal(sectionForClass(1), 'young');
  assert.equal(sectionForClass(5), 'young');
  assert.equal(sectionForClass(6), 'smart');
  assert.equal(sectionForClass(10), 'smart');
  assert.equal(sectionForClass(11), 'master');
  assert.equal(sectionForClass(12), 'master');
  assert.equal(sectionForClass(null), null);
});

test('every game is on the games page, with a component, how-to-play steps and a server id', async () => {
  const hub = fs.readFileSync(new URL('../../src/career/pages/dashboard/Games.jsx', import.meta.url), 'utf8');
  const { GAME_COACH } = await import('../../src/career/components/games/gameCoach.js');
  const allIds = [...serverIds.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
  for (const g of CATALOG) {
    const m = new RegExp(`\\{ id: '${g.id}',[^}]*Component: (\\w+) \\}`).exec(hub);
    assert.ok(m, `${g.id} not on the games page`);
    assert.ok(fs.existsSync(new URL(`../../src/career/components/games/${m[1]}.jsx`, import.meta.url)), `${g.id}: ${m[1]}.jsx missing`);
    assert.ok(GAME_COACH[g.id]?.steps?.length, `${g.id} has no how-to-play steps`);
    assert.ok(allIds.includes(g.id), `${g.id} not accepted by the server`);
  }
});
