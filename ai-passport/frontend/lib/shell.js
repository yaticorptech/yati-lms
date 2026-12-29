import parse from 'html-react-parser';
import { loadMarkup } from './markup.js';

import Markup from '../app/markup';

// Turns markup/<name>.html into a Next.js root layout: the page's <head> tags (meta, links, analytics, JSON-LD)
// and <body> markup are shown as-is, and the page's own script is started by <Boot>.
//
// In production both are left out of the React render and written into the exported HTML afterwards
// (scripts/inline-markup.mjs):
//  · React never checks them while hydrating. The analytics snippet adds tags to <head> before React starts,
//    and any difference React finds makes it redraw the whole page (React error #418) — a blank page.
//  · Next.js would otherwise ship the markup twice (once as HTML, once in its React payload).
// In development they are rendered by React directly (no build step to write them in).
const inlineLater = process.env.NODE_ENV === 'production';

/** The page's viewport tag in Next.js form ("width=device-width, initial-scale=1.0" → { width, initialScale }). */
export function viewportOf(name) {
  const out = {};
  for (const part of loadMarkup(name).viewport.split(',')) {
    const [k, v] = part.split('=').map((s) => s.trim());
    if (!k || v === undefined) continue;
    const key = k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
    out[key] = key === 'userScalable' ? !/^(no|0)$/i.test(v) : /^[\d.]+$/.test(v) ? Number(v) : v;
  }
  return out;
}

// HTML attributes the parser doesn't rename to React's spelling (React warns "Invalid DOM property")
const RENAME = { fetchpriority: 'fetchPriority' };
function reactAttrs(node) {
  if (!node.attribs) return;
  for (const [from, to] of Object.entries(RENAME)) {
    if (from in node.attribs) {
      node.attribs[to] = node.attribs[from];
      delete node.attribs[from];
    }
  }
}

export function Shell({ name, children }) {
  const p = loadMarkup(name);
  return (
    <html {...p.htmlAttrs} suppressHydrationWarning>
      <head>{inlineLater ? null : parse(p.head, { trim: true, replace: reactAttrs })}</head>
      <body {...p.bodyAttrs} suppressHydrationWarning>
        <Markup name={name} html={inlineLater ? '' : p.body} />
        {children}
      </body>
    </html>
  );
}
