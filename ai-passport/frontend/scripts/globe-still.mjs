// Makes the ready-made picture of the gallery globe that the gallery page shows the moment it opens
// (public/gallery/globe-still-900.webp, -1760.webp and, for phones, -700.webp), before the live globe has loaded its photos.
// Run it again whenever the globe's photos change:
//   npm run build && (cd out && python3 -m http.server 4173 &) && node scripts/globe-still.mjs http://localhost:4173
// It opens the gallery in headless Chrome with motion turned off (so the globe stays at its starting position, the
// one the live globe starts turning from), waits for every photo, and saves the globe and its reflection.
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const sharp = createRequire(import.meta.url)('sharp');
const base = process.argv[2] || 'http://localhost:4173';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'globe-'))}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 40 && !page; i++) {
    await wait(500);
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null);
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); pending.get(m.id)?.(m.result); });
  const send = (method, params = {}) => new Promise((r) => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

  // the desktop picture (the globe at its largest, 880px) and a phone one (the globe drawn at phone size, where its
  // lines are relatively thicker)
  for (const { vw, vh, mobile, sizes } of [{ vw: 1440, vh: 1000, mobile: false, sizes: [900, 1760] }, { vw: 390, vh: 844, mobile: true, sizes: [700] }]) {
    await send('Emulation.setDeviceMetricsOverride', { width: vw, height: vh, deviceScaleFactor: 2, mobile });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await send('Page.enable');
    await send('Page.navigate', { url: `${base}/gallery.html` });
    // every photo in and drawn
    for (let i = 0; i < 120; i++) {
      await wait(500);
      if (await ev(`!!document.querySelector('#glGlobe.is-ready')`)) break;
    }
    await wait(1500);
    const r = await ev(`(() => { document.querySelector('.gl-still')?.remove(); const st = document.createElement('style'); st.textContent = 'body * { visibility: hidden !important; } #glGlobe canvas { visibility: visible !important; }'; document.head.append(st); const b = document.querySelector('#glGlobe canvas').getBoundingClientRect(); return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height }; })()`);
    await wait(300);
    const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
    const png = Buffer.from(shot.data, 'base64');
    for (const w of sizes) {
      await sharp(png).resize(w).webp({ quality: 78 }).toFile(`public/gallery/globe-still-${w}.webp`);
      console.log(`public/gallery/globe-still-${w}.webp`);
    }
  }
  ws.close();
} finally {
  chrome.kill();
}
