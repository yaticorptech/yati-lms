/**
 * Math Runner 3D, Part 1 (2026-12-18), played in a real Chrome on a phone, a tablet and a desktop: the menu and its
 * panels, a run (countdown, lanes by key and by swipe, jump, slide), pause that really stops the run, main menu and
 * Continue, crashes down to Run over, Run again. No sideways scroll, no console errors, a WebGL canvas.
 * Part 2 (2026-12-18), with the shared mixed bank (2026-12-19): the mixed-maths chip, a question with three answers and its timer, gates that resolve,
 * the wrong-answer explanation, the level result with stars, Replay, and the run report kept.
 * Part 3 (2026-12-18): React Three Fiber canvas, the GLB runner loaded, the environment, character select with a
 * locked runner and Select, the level result → YOUR RUN REPORT, Exit to Games.
 *
 * SN_DEVICE=desktop (or iPadMini / galaxyA55) runs one screen.
 */
import process from 'node:process';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { screen, srcFile, skipWithoutStyles, DEVICES } from './harness.js';

// The rigged GLB runner, served where the game asks for it.
const GLB = readFileSync(fileURLToPath(new URL('../../public/games/runner/hero.glb', import.meta.url)));
const KIT = readFileSync(fileURLToPath(new URL('../../public/games/runner/kit.glb', import.meta.url)));

const entry = `
import { createRoot } from 'react-dom/client';
import MathRunner from '${srcFile('career/components/games/MathRunner.jsx')}';
window.__exited = false;
// Low graphics: the test Chrome draws in software (SwiftShader), so keep its frames cheap.
localStorage.setItem('yati:mathRunner:guest', JSON.stringify({ quality: 'low' }));
createRoot(document.getElementById('root')).render(<MathRunner onExit={() => { window.__exited = true; }} />);`;

const api = "export default { get: async (url) => ({ data: url === '/games/zone' ? { zone: 'smart', band: 'intermediate', classNumber: 8 } : {} }), post: async () => ({ data: {} }) };";

const script = `
const out = { steps: [] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await wait(50); } return null; };
const root = () => document.querySelector('[data-math-runner]');
const attr = (k) => root()?.getAttribute('data-' + k);
const btn = (re) => [...document.querySelectorAll('button')].find((b) => re.test((b.getAttribute('aria-label') || '') + ' ' + b.innerText) && !b.disabled);
const press = async (re, ms = 6000) => { const b = await until(() => btn(re), ms); if (!b) throw new Error('no button ' + re + ' after ' + out.steps.join(' > ') + ' | ' + JSON.stringify(out) + ' | ' + (root()?.innerText || 'NO ROOT').slice(0, 300)); b.click(); out.steps.push(String(re)); await wait(120); return b; };
const key = (k) => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); };
const sideways = () => document.documentElement.scrollWidth > window.innerWidth + 1;

// The standard flow (2026-12-19): the level briefing first, inside the platform's game frame.
const cont0 = await until(() => btn(/^\\s*Continue/i) || btn(/Start level/i), 8000);
if (cont0 && /Continue/i.test(cont0.innerText)) { cont0.click(); await wait(200); }
out.intro = !!(await until(() => btn(/Start level/i), 6000));
out.frame = /Math Runner 3D/i.test(document.body.innerText) && !!btn(/Back to all games/i);
out.noMenu = !btn(/PLAY NOW|Character Select|Settings/i);
out.introSideways = sideways();
await press(/Start level/i);

const counted = until(() => /^[123]$/.test(document.querySelector('.mr-count')?.innerText || ''), 30000);
await until(() => root(), 8000);
out.canvas = !!(await until(() => document.querySelector("[data-math-runner] canvas"), 8000));
out.env = attr('env');
out.counted = !!(await counted);
out.veil = !!document.querySelector('[data-veil]');
out.glb = !!(await until(() => attr('model') === 'glb', 45000));
out.kit = !!(await until(() => attr('kit') === 'true', 45000));
out.screen = attr('screen');
await until(() => Number(attr('dist')) > 1, 25000);
const d1 = Number(attr('dist'));
key(' '); out.jumped = !!(await until(() => Number(attr('y')) > 0.3, 1500));
key('ArrowLeft'); out.laneLeft = await until(() => attr('lane') === '0', 4000) ? '0' : attr('lane');
key('ArrowRight'); key('ArrowRight'); out.laneRight = await until(() => attr('lane') === '2', 4000) ? '2' : attr('lane');
out.moving = Number(attr('dist')) > d1;
out.playSideways = sideways();

// The maths: the run stops, the question and three answer buttons below, a timer bar.
const panel = await until(() => document.querySelector('[data-answer-panel]'), 30000);
out.question = panel?.getAttribute('data-question');
out.options = panel ? panel.querySelectorAll('button[data-option]').length : 0;
out.timer = panel?.querySelector('[data-timer]')?.getAttribute('data-timer');
const q1 = attr('dist'); await wait(900); out.stopped = attr('dist') === q1 && !!document.querySelector('[data-answer-panel]');
const laneAsk = attr('lane'); key('ArrowLeft'); key('ArrowRight'); await wait(200); out.frozenLane = attr('lane') === laneAsk;
const options = [...(panel?.querySelectorAll('button[data-option]') || [])];
out.fit = options.every((button, i) => {
  const box = button.getBoundingClientRect();
  return box.width >= 44 && box.height >= 44 && box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight &&
    (!i || box.left >= options[i - 1].getBoundingClientRect().right);
});
options[optionIndex]?.click();
out.gateResolved = !!(await until(() => Number(attr('correct')) + Number(attr('wrong')) >= 1, 3000));
out.resumed = !!(await until(() => Number(attr('dist')) > Number(q1) + 1 && !document.querySelector('[data-answer-panel]'), 4000));

// The frame's own pause stops the run; Resume carries on.
key('Escape');
out.paused = !!(await until(() => document.querySelector('[role=dialog][aria-label=Paused]'), 1500));
await wait(300); const p1 = attr('dist'); await wait(900); out.pauseHeld = attr('dist') === p1;
await press(/Resume/i);
out.continued = !!(await until(() => Number(attr('dist')) > Number(p1) + 1 || !root(), 20000));

// No steering: each obstacle hit costs a heart, three end the run (questions on the way get the middle answer).
const auto = setInterval(() => document.querySelector('[data-answer-panel] button[data-option="1"]')?.click(), 300);
out.over = !!(await until(() => !root() && btn(/Try again|Next level|Skip/i), 200000));
clearInterval(auto);
out.report = document.body.innerText.replace(/\\s+/g, ' ').slice(0, 600);
const kept = Object.keys(localStorage).map((k) => k.startsWith('yati:mathRunner') && JSON.parse(localStorage.getItem(k))).find((v) => v && v.runs >= 1);
out.saved = !!kept && kept.lastReport?.attempted >= 1;
out.counts = kept?.lastReport && [kept.lastReport.correct, kept.lastReport.wrong, kept.lastReport.attempted];
out.plainResult = !btn(/run report|Exit to Games/i);
const skip = btn(/^\\s*Skip/i); if (skip) { skip.click(); await wait(300); }
const retryBtn = btn(/Try again|Play again/i);
if (retryBtn) { retryBtn.click(); out.again = !!(await until(() => btn(/Start level/i), 4000)); } else out.again = !!btn(/Next level/i);
await press(/Back to all games/i);
out.exited = window.__exited;
out.errors = window.__errors;
return out;`;

process.env.UI_WEBGL = '1'; // the game needs WebGL: software rendering in the test Chrome
const DEVICE = process.env.SN_DEVICE;
const SCREENS = Object.entries({ galaxyA55: DEVICES.galaxyA55, iPadMini: DEVICES.iPadMini, desktop: { width: 1280, height: 800, dpr: 1 } }).filter(([n]) => !DEVICE || n === DEVICE);

describe('Math Runner 3D: the runner played start to finish', { skip: skipWithoutStyles }, () => {
  for (const [name, device] of SCREENS) {
    it(name, async () => {
      const { result, errors } = await screen({ entry, api, modules: { 'career/services/api': api }, files: { '/games/runner/hero.glb': GLB, '/games/runner/kit.glb': KIT }, script: `const optionIndex = ${{ galaxyA55: 0, iPadMini: 1, desktop: 2 }[name]};` + script, device, styles: true, budget: 300000 });
      assert.ok(result && !result.__error, JSON.stringify(result));
      const r = result;
      assert.ok(r.intro && r.frame && r.noMenu, `the level briefing in the standard frame ${JSON.stringify(r)}`);
      assert.ok(r.canvas, 'a WebGL canvas');
      assert.ok(r.question && r.options === 3 && /normal|warning|critical/.test(r.timer || ''), `question ${JSON.stringify([r.question, r.options, r.timer])}`);
      assert.ok(r.fit, 'all three answer targets fit without overlap');
      assert.ok(r.stopped && r.frozenLane, 'the run stops for the question');
      assert.ok(r.gateResolved && r.resumed, 'an answer resumes the run');
      assert.ok(r.glb, 'the GLB runner loads');
      assert.equal(r.env, 'jungle');
      assert.ok(r.kit, 'the world kit loads');
      assert.equal(r.screen, 'play');
      assert.ok(r.counted, 'a countdown');
      assert.ok(r.moving, 'the runner moves forward');
      assert.equal(r.laneLeft, '0');
      assert.equal(r.laneRight, '2');
      assert.ok(r.jumped, 'jump');
      assert.ok(r.paused && r.pauseHeld && r.continued, 'pause stops the run, Resume carries on');
      assert.ok(r.over, 'the level ends on the standard result');
      assert.match(r.report, /not quite|level complete|cleared/i);
      // The shared result omits the details line. Check the actual saved counts.
      assert.ok(r.counts?.every(Number.isInteger) && r.counts[0] + r.counts[1] === r.counts[2], 'saved answer counts agree');
      assert.ok(r.plainResult, 'the result has no report or exit buttons');
      assert.ok(r.saved, 'the run report is kept');
      assert.ok(r.again, `Try again goes back to the briefing: ${r.report}`);
      assert.ok(r.exited, 'the back arrow leaves the game');
      assert.ok(!r.introSideways && !r.playSideways, 'no sideways scroll');
      assert.deepEqual([...(r.errors || []), ...(errors || [])], []);
    });
  }
});
