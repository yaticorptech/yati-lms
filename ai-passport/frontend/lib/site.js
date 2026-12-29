import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The public site address (canonical tags, share previews, sitemap), from NEXT_PUBLIC_SITE_URL or the older
// VITE_SITE_URL; on Vercel, the project's live domain; otherwise a placeholder.
//  · a bare host name ("x3.yaticorp.com") gets https:// — without it every link in the sitemap, robots.txt and
//    the canonical tag is an invalid URL
//  · the API server's own address (the /api rewrite in vercel.json) is refused — it is where the backend lives,
//    not where the pages are
function siteFromEnv(value) {
  const raw = (value || '').trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    console.warn(`[site-url] "${raw}" is not an address — ignoring it`);
    return '';
  }
  let apiHost = '';
  try {
    const api = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')).rewrites?.find((r) => r.source.startsWith('/api'));
    apiHost = api ? new URL(api.destination).host : '';
  } catch {}
  if (apiHost && url.host === apiHost) {
    console.warn(`[site-url] the site address points at the API server (${apiHost}), not the website — ignoring it`);
    return '';
  }
  return url.origin + url.pathname;
}

const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const SITE = (
  siteFromEnv(process.env.NEXT_PUBLIC_SITE_URL || process.env.VITE_SITE_URL) ||
  (vercel ? `https://${vercel}` : 'https://example.com')
).replace(/\/$/, '');
