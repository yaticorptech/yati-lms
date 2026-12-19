/**
 * Math Runner 3D without WebGL (Part 3, 2026-12-18): the 2D version plays — a question, three answers, a timer,
 * gates that resolve, keys that move lanes, and pause. Chrome runs here with the GPU off, so there is no WebGL.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { screen, srcFile, skipWithoutStyles } from './harness.js';

const entry = `
import { createRoot } from 'react-dom/client';
import MathRunner from '${srcFile('career/components/games/MathRunner.jsx')}';
createRoot(document.getElementById('root')).render(<MathRunner onExit={() => {}} />);`;
const api = "export default { get: async () => ({ data: { classNumber: 6 } }), post: async () => ({ data: {} }) };";

const script = `
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = fn(); if (v) return v; await wait(50); } return null; };
const root = () => document.querySelector('[data-math-runner]');
const attr = (k) => root()?.getAttribute('data-' + k);
const out = {};
const b = (re) => [...document.querySelectorAll('button')].find((x) => re.test(x.innerText));
const first = await until(() => b(/^\\s*Continue/i) || b(/Start level/i), 8000);
if (first && /Continue/i.test(first.innerText)) { first.click(); await wait(200); }
(await until(() => b(/Start level/i), 6000)).click();
await until(() => root());
out.render = attr('render');
out.canvas2d = !!(await until(() => document.querySelector('canvas[data-fallback2d]'), 4000));
await until(() => Number(attr('dist')) > 1, 15000);
window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
out.lane = await until(() => attr('lane') === '0', 2000) ? true : false;
const slot = await until(() => document.querySelector('[data-answer-panel]'), 15000);
out.options = slot ? slot.querySelectorAll('button[data-option]').length : 0;
out.timer = !!slot?.querySelector('[data-timer]');
window.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }));
out.gate = !!(await until(() => Number(attr('correct')) + Number(attr('wrong')) >= 1, 5000));
out.mixed = attr('class') === null;
window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
out.paused = !!(await until(() => document.querySelector('[role=dialog][aria-label=Paused]'), 2000));
out.errors = window.__errors;
return out;`;

describe('Math Runner 3D: the 2D version without WebGL', { skip: skipWithoutStyles }, () => {
  it('plays', async () => {
    const { result, errors } = await screen({ entry, api, modules: { 'career/services/api': api }, script, device: { width: 1280, height: 800, dpr: 1 }, styles: true, budget: 60000 });
    assert.ok(result && !result.__error, JSON.stringify(result));
    assert.equal(result.render, '2d');
    assert.ok(result.canvas2d, 'the 2D canvas');
    assert.equal(result.options, 3);
    assert.ok(result.timer && result.lane && result.gate && result.mixed && result.paused, JSON.stringify(result));
    assert.deepEqual([...(result.errors || []), ...(errors || [])], []);
  });
});
