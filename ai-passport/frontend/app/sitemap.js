import { SITE } from '../lib/site';

export const dynamic = 'force-static';

export default function sitemap() {
  const lastModified = new Date().toISOString().slice(0, 10);
  const legal = ['terms', 'privacy', 'data-privacy', 'refund', 'shipping', 'contact'];
  return [
    {
      url: `${SITE}/`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1,
      images: ['og-image.jpg', 'ai-card.jpg', 'ai-badge.jpg', 'pages/md/p01.jpg'].map((f) => `${SITE}/${f}`),
    },
    { url: `${SITE}/gallery`, lastModified, changeFrequency: 'monthly', priority: 0.5 },
    ...legal.map((p) => ({ url: `${SITE}/${p}`, lastModified, changeFrequency: 'yearly', priority: 0.3 })),
  ];
}
