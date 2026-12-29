// After `next build`: writes each page's <head> tags and body markup into its exported HTML file (see lib/shell.js).
import fs from 'node:fs';
import path from 'node:path';
import { loadMarkup } from '../lib/markup.js';

const out = path.resolve(import.meta.dirname, '../out');
const SLOT = /(<div style="display:contents" data-markup="([\w-]+)">)(<\/div>)/;
// A page's own script is loaded by <Boot> only after React has started, so its code chunk would be requested late.
// For the pages listed here the chunk is fetched with the rest of the page instead: the chunk is found by a word
// that only that page's script uses.
// (home: the X3 Card story, evolve.js, so the card breaks the moment a visitor reaches it, not once React is up)
const EARLY = { gallery: 'glGlobe', index: 'evProgressCount' };
const chunkDir = path.join(out, '_next/static/chunks');
const chunks = fs.readdirSync(chunkDir).filter((f) => f.endsWith('.js'));
function preloads(page) {
  const word = EARLY[page];
  if (!word) return '';
  const found = chunks.filter((f) => fs.readFileSync(path.join(chunkDir, f), 'utf8').includes(word));
  if (!found.length) throw new Error(`inline-markup: no chunk for the ${page} page contains "${word}"`);
  return found.map((f) => `<link rel="preload" as="script" href="/_next/static/chunks/${f}"/>`).join('');
}
let n = 0;
for (const file of fs.readdirSync(out).filter((f) => f.endsWith('.html'))) {
  const full = path.join(out, file);
  const html = fs.readFileSync(full, 'utf8');
  const m = html.match(SLOT);
  if (!m) continue;
  const { head, body } = loadMarkup(m[2], path.resolve(import.meta.dirname, '..'));
  // no whitespace between the head tags: stray text in <head> is exactly what trips React's hydration check
  const headTags = head.replace(/>\s+</g, '><').trim();
  fs.writeFileSync(full, html.replace('</head>', () => headTags + preloads(m[2]) + '</head>').replace(SLOT, (_, open, _name, close) => open + body + close));
  n++;
}
if (!n) throw new Error('inline-markup: no page slots found in out/ — did the build change?');
console.log(`✓ page markup written into ${n} pages`);

// Next.js also writes a folder of Next.js data next to each page (checkout.html + checkout/__next.*.txt) for its
// client-side router. The site links between pages with plain links, so these are never fetched — and a folder
// named like a page makes static hosts answer /checkout with a redirect to /checkout/ instead of the page.
for (const file of fs.readdirSync(out).filter((f) => f.endsWith('.html'))) {
  const dir = path.join(out, file.slice(0, -5));
  if (fs.existsSync(dir) && fs.statSync(dir).isDirectory() && fs.readdirSync(dir).every((f) => f.startsWith('__next.'))) {
    fs.rmSync(dir, { recursive: true });
  }
}
