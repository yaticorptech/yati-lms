// Shows the kit price for the visitor's country.
// The server works out the country from the visitor's address and sends its currency and fixed rate (/api/geo).
// India keeps ₹ exactly as written in the pages; Nepal sees its own prices in Nepalese rupees; every other country
// sees US dollars: $30 for students, $40 for everyone else.
// Every order is still priced and charged in rupees by the server.
// To preview another country, open any page with ?cc=US (or NP…); ?cc=IN switches back.

const KEY = 'x3-fx2';
const HOME = { country: 'IN', currency: 'INR', rate: 1 };
let fx = HOME;
let fmt = null; // number formatter for the visitor's currency
let step = 1; // 10^decimals of that currency (100 for dollars, 1 for yen)

function use(next) {
  const ok = next && typeof next.currency === 'string' && next.rate > 0;
  fx = ok ? next : HOME;
  if (fx.currency === 'INR') return;
  try {
    // Nepalese rupees (and a few neighbours) are quoted in whole units: "NPR 958", not "NPR 958.40"
    const whole = ['NPR', 'LKR', 'BDT'].includes(fx.currency) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {};
    fmt = new Intl.NumberFormat('en', { style: 'currency', currency: fx.currency, ...whole });
    step = 10 ** fmt.resolvedOptions().maximumFractionDigits;
  } catch {
    fx = HOME; // a currency this browser doesn't know
  }
}

// the last answer is kept for this visit, so later pages show the right price straight away
try {
  use(JSON.parse(sessionStorage.getItem(KEY)));
} catch {}

export const isForeign = () => fx.currency !== 'INR';

// Kit prices by country (₹, what is charged). Nepal has its own: NPR 2,499 for students (80% off) and NPR 4,499 for
// everyone else (64% off), both off one M.R.P. of NPR 12,495, charged in rupees at the fixed peg (1 ₹ = 1.6 NPR, the
// rate the server sends for NPR). Every other country: $30 for students (80% off) and $40 for everyone else (73% off),
// off an M.R.P. of $150, charged in rupees at a fixed ₹93.50 to the dollar (the rate the server sends for USD).
// Keep in step with KIT_PRICES and INR_PER_USD in backend/server.js.
const INR_PER_USD = 93.5;
const KIT_PRICES = {
  IN: { student: 5000, other: 5000, mrp: 5000 }, // one price, the M.R.P.: a coupon is what takes money off (keep in step with backend/server.js)
  NP: { student: 1562, other: 2812, mrp: 12495 / 1.6 },
  WORLD: { student: 30 * INR_PER_USD, other: 40 * INR_PER_USD, mrp: 150 * INR_PER_USD },
};
export const kitPrices = () => (!isForeign() ? KIT_PRICES.IN : fx.country === 'NP' ? KIT_PRICES.NP : KIT_PRICES.WORLD);
// how much is taken off the M.R.P. for a student (80) or for everyone else (India 45, Nepal 64, elsewhere 73)
export const offPercent = (who) => {
  const k = kitPrices();
  return Math.round((1 - (who === 'other' ? k.other : k.student) / k.mrp) * 100);
};
// On the pages data-inr="2149" marks a student's kit price, "2598" anyone else's and "4725" the M.R.P. (India's old
// prices, kept as markers): elsewhere they stand for that country's own. In India the pages' own text is shown.
function local(n) {
  const k = kitPrices();
  if (k === KIT_PRICES.IN) return n;
  return n === 2149 ? k.student : n === 2598 ? k.other : n === 4725 ? k.mrp : n;
}
export const currencyCode = () => fx.currency;
export const inr = (n) => '₹' + n.toLocaleString('en-IN');
// a rupee amount as a number in the visitor's currency, rounded the way that currency is written
export const convert = (n) => (isForeign() ? Math.round(n * fx.rate * step) / step : n);
// a rupee amount as text in the visitor's currency: ₹599 → "$6.41", "€5.84", "¥1,021"
export const money = (n) => (isForeign() ? fmt.format(convert(n)) : inr(n));
// "price minus price" (a saving or discount), taken from the two rounded figures so the lines add up
export const moneyLess = (a, b) => (isForeign() ? fmt.format(Math.round((convert(a) - convert(b)) * step) / step) : inr(a - b));
// the two halves of a price, for places that set the symbol and the figure in different sizes
function halves(n) {
  if (!isForeign()) return { sym: '₹', num: n.toLocaleString('en-IN') };
  const parts = fmt.formatToParts(convert(n));
  return {
    sym: parts.filter((p) => p.type === 'currency').map((p) => p.value).join(''),
    num: parts.filter((p) => p.type !== 'currency' && p.type !== 'literal').map((p) => p.value).join(''),
  };
}
// shown beside converted prices: what will actually be charged
export const chargeNote = (n) => (isForeign() ? `Shown in ${fx.currency}. You pay ${inr(n)} (Indian rupees).` : '');

// Fills the prices marked in the page:
//   data-inr="599"                      whole price           data-inr="2995" data-inr-less="599"   the difference
//   data-inr-sym="599"                  just the symbol       data-inr-num="599"                    just the figure
//   data-inr-aria="Now {599} only"      aria-label, each {n} replaced by the price
//   data-fx-note="599"                  the "you pay ₹…" line, hidden in India
export function paintPrices(root = document) {
  root.querySelectorAll('[data-fx-note]').forEach((el) => {
    el.textContent = chargeNote(local(Number(el.dataset.fxNote)));
    el.hidden = !isForeign();
  });
  if (!isForeign()) return; // the pages are already written in rupees
  root.querySelectorAll('[data-inr]').forEach((el) => {
    const a = local(Number(el.dataset.inr));
    el.textContent = el.dataset.inrLess ? moneyLess(a, local(Number(el.dataset.inrLess))) : money(a);
  });
  // the "45% off" labels (data-off="other"): that country's own discount
  root.querySelectorAll('[data-off]').forEach((el) => {
    el.textContent = el.textContent.replace(/\d+%/, `${offPercent(el.dataset.off)}%`);
  });
  root.querySelectorAll('[data-inr-sym]').forEach((el) => {
    el.textContent = halves(Number(el.dataset.inrSym)).sym;
    el.classList.toggle('is-code', /[A-Za-z]{2,}/.test(el.textContent)); // "SGD", "A$", "CHF": set small, not like "₹"
  });
  root.querySelectorAll('[data-inr-num]').forEach((el) => (el.textContent = halves(Number(el.dataset.inrNum)).num));
  root.querySelectorAll('[data-inr-aria]').forEach((el) => el.setAttribute('aria-label', el.dataset.inrAria.replace(/\{(\d+)\}/g, (_, n) => money(Number(n)))));
  document.documentElement.dataset.currency = fx.currency;
}

// Asks the server once per visit. Resolves when the currency is known (rupees if anything goes wrong).
let asked = null;
export function loadCurrency() {
  if (asked) return asked;
  const cc = new URLSearchParams(location.search).get('cc');
  const preview = /^[a-z]{2}$/i.test(cc || '') ? cc.toUpperCase() : '';
  let saved = false;
  try {
    saved = Boolean(sessionStorage.getItem(KEY));
  } catch {}
  if (saved && !preview) return (asked = Promise.resolve(fx));
  asked = fetch('/api/geo' + (preview ? `?cc=${preview}` : ''))
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return fx;
      use(d);
      try {
        sessionStorage.setItem(KEY, JSON.stringify(fx));
      } catch {}
      return fx;
    })
    .catch(() => fx);
  return asked;
}

// one call for a page: show what is already known, then correct it once the server answers
export function initCurrency(onChange) {
  const before = fx.currency;
  paintPrices();
  return loadCurrency().then(() => {
    if (fx.currency !== before) {
      // switching back to rupees means restoring the written prices: simplest is a fresh page
      if (!isForeign()) {
        const q = new URLSearchParams(location.search);
        q.delete('cc');
        return location.replace(location.pathname + (q.size ? `?${q}` : '') + location.hash);
      }
      paintPrices();
    }
    onChange?.(fx);
  });
}
