// Copies of a page at their own address. The home page copies are for the product domains: the same page, with its
// own title and description, built as /<name> (app/(<name>)/) and shown on its domain by the redirects in
// vercel.json — add a copy in all three places. The checkout copy is the same checkout in another theme
// (bodyClass, read by the stylesheets and checkout.js).
export const VARIANTS = {
  'ai-passport': {
    base: 'index',
    url: 'https://aipassport.yaticorp.com/ai-passport',
    title: 'Yaticorp AI Passport Official Site | Yaticorp X3',
    description:
      'Yaticorp AI Passport records and verifies every certificate a student earns. Part of the Yaticorp X3 kit with the AI Card and AI Badge. No hidden charges.',
  },
  'ai-card': {
    base: 'index',
    url: 'https://aicard.yaticorp.com/ai-card',
    title: 'Yaticorp AI Card Official Site | Yaticorp X3',
    description:
      'Yaticorp AI Card opens lifetime AI learning access worth ₹1.5 lakh, 20+ languages and a career roadmap. Part of the Yaticorp X3 kit. No hidden charges.',
  },
  'ai-badge': {
    base: 'index',
    url: 'https://aibadge.yaticorp.com/ai-badge',
    title: 'Yaticorp AI Badge Official Site | Yaticorp X3',
    description:
      'Yaticorp AI Badge is the pin every Yaticorp X3 learner wears. It comes in the X3 kit with the AI Passport and AI Card. One-time payment, lifetime validity.',
  },
  'yaticorp-ai-passport': {
    base: 'index',
    url: 'https://yaticorpaipassport.yaticorp.com/yaticorp-ai-passport',
    title: 'AI Passport by Yaticorp | Official Site | Yaticorp X3',
    description:
      'AI Passport by Yaticorp: a personal record of every certificate a student earns, verified by QR code. Comes in the Yaticorp X3 kit with the AI Card and AI Badge.',
  },
  'yaticorp-x3': {
    base: 'index',
    url: 'https://yaticorpx3.yaticorp.com/yaticorp-x3',
    title: 'YaticorpX3 Official Site | AI Learning Kit for Students',
    description:
      'YaticorpX3 is the AI learning kit for students: AI Passport, AI Card and AI Badge, with lifetime learning access worth ₹1.5 lakh. One-time payment, no hidden charges.',
  },
  'sheru-bhai-checkout': {
    base: 'checkout',
    title: 'Checkout — Yaticorp X3 with the Sheru Bhai Club Card',
    description: 'Order Yaticorp X3 with your Sheru Bhai Club Card included: printed with your name and photo, delivered with your kit.',
    bodyClass: 'sb',
    themeColor: '#f7f2ea',
  },
};

/** The base page's markup with the copy's own title, description and address. Stops the build if a tag is missing. */
export function applyVariant(html, name) {
  const v = VARIANTS[name];
  const swap = (from, to, what) => {
    if (!from || !html.includes(from)) throw new Error(`variants: the ${what} was not found in markup/${v.base}.html (copy "${name}")`);
    html = html.replaceAll(from, to);
  };
  swap(html.match(/<title>([^<]*)<\/title>/)?.[1], v.title, 'title');
  swap(html.match(/<meta\s+name="description"\s+content="([^"]*)"/)?.[1], v.description, 'description');
  if (v.bodyClass) swap(html.match(/<body class="([^"]*)"/)?.[0], `<body class="${html.match(/<body class="([^"]*)"/)?.[1]} ${v.bodyClass}"`, 'body class');
  if (v.themeColor) swap(html.match(/<meta name="theme-color" content="[^"]*" \/>/)?.[0], `<meta name="theme-color" content="${v.themeColor}" />`, 'theme-color tag');
  if (v.base !== 'index') return html; // the address tags below are the home page's
  swap('<link rel="canonical" href="%VITE_SITE_URL%/" />', `<link rel="canonical" href="${v.url}" />`, 'canonical tag');
  swap('<meta property="og:url" content="%VITE_SITE_URL%/" />', `<meta property="og:url" content="${v.url}" />`, 'og:url tag');
  swap('"@id":"%VITE_SITE_URL%/#webpage","url":"%VITE_SITE_URL%/"', `"@id":"${v.url}#webpage","url":"${v.url}"`, 'WebPage address');
  return html;
}
