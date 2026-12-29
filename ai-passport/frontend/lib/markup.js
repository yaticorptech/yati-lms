import fs from 'node:fs';
import path from 'node:path';
import { SITE } from './site.js';
import { VARIANTS, applyVariant } from './variants.js';

// Reads markup/<name>.html — each page's markup exactly as it was written for the browser — and splits it into
// what the Next.js layout needs. Stylesheets and module scripts under /src/ are left out: the route files import them.
const SRC_ASSET = /<link\b[^>]*href="\/src\/[^"]+"[^>]*>|<script\b[^>]*src="\/src\/[^"]+"[^>]*><\/script>/gi;
const cache = new Map();

function attrs(str = '') {
  const out = {};
  for (const [, k, v] of str.matchAll(/([\w-]+)="([^"]*)"/g)) out[k === 'class' ? 'className' : k] = v;
  return out;
}

export function loadMarkup(name, root = process.cwd()) {
  // cache only in builds: in `next dev` re-read the file so edits to markup/*.html show on refresh
  const useCache = process.env.NODE_ENV === 'production';
  if (useCache && cache.has(name)) return cache.get(name);
  // a copy of another page (lib/variants.js) reads that page's file and changes its title, description and address
  const variant = VARIANTS[name];
  const raw = fs.readFileSync(path.join(root, 'markup', `${variant ? variant.base : name}.html`), 'utf8');
  const html = (variant ? applyVariant(raw, name) : raw).replaceAll('%VITE_SITE_URL%', SITE);
  const head = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i)[1];
  const body = html.match(/<body([^>]*)>([\s\S]*)<\/body>/i);
  const page = {
    htmlAttrs: attrs(html.match(/<html([^>]*)>/i)?.[1]),
    bodyAttrs: attrs(body[1]),
    viewport: head.match(/<meta\s+name="viewport"\s+content="([^"]*)"/i)?.[1] || 'width=device-width, initial-scale=1',
    head: head
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<meta\s+charset[^>]*>/gi, '') // Next.js writes these two itself
      .replace(/<meta\s+name="viewport"[^>]*>/gi, '')
      .replace(SRC_ASSET, ''),
    body: body[2].replace(SRC_ASSET, ''),
  };
  if (useCache) cache.set(name, page);
  return page;
}
