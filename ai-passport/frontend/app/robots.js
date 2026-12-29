import { SITE } from '../lib/site';

export const dynamic = 'force-static';

export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/checkout', '/sheru-bhai', '/offer', '/track'] },
    sitemap: `${SITE}/sitemap.xml`,
  };
}
