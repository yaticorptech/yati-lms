// Razorpay's Affordability widget, under a price: the EMI, pay-later and Razorpay offers there are for that amount,
// as shopping apps show them ("EMI from ₹…"). Razorpay draws it, in a frame of its own, inside the page's one
// <div id="razorpay-affordability-widget"> (the id is Razorpay's: one such slot per page).
//   - shown only where the price is in rupees and the server takes online payment (the key comes with /api/offers)
//   - the script is fetched only when the slot is about to scroll into view, so it costs the page nothing before that
//   - Razorpay puts its two boxes side by side from 320px of room and stacks them below that. The stylesheet keeps
//     the frame at 400px or more, inside a wrapper (.aff-wrap) that slides sideways where the card is narrower —
//     one row everywhere, swiped like the offer tickets. This file only marks the wrapper while there is more to
//     slide to (.is-slide, .is-end), and draws the widget again if the wrapper's width changes (the frame measures
//     itself only when it is drawn).
//   - it also has to be switched on once in the Razorpay Dashboard (Payment Products → Affordability → Enable Widget)
// Docs: https://razorpay.com/docs/payments/payment-gateway/affordability/widget/native-web/
import { loadOffers } from './coupon-offers.js';
import { loadCurrency, currencyCode } from './currency.js';

// Switched off for now (hidden on the home page and in checkout): nothing is loaded and the slots stay empty.
// Set to true to show the widget again.
const ENABLED = false;
const SRC = 'https://cdn.razorpay.com/widgets/affordability/affordability.js';
const SLOT = 'razorpay-affordability-widget';
let script = null;
const loadScript = () =>
  (script ||= new Promise((done, fail) => {
    const s = Object.assign(document.createElement('script'), { src: SRC, async: true });
    s.onload = done;
    s.onerror = fail;
    document.head.append(s);
  }));

// amount: () => rupees to pay now (0: nothing to show yet) · dark: the slot sits on a dark panel (the home page's navy
// pricing panel). The frame is see-through, so every colour is spelled out for the surface it sits on: Razorpay's own
// dark mode alone left the headings unreadable.
const LOOK = {
  light: { isDarkMode: false, heading: { color: '#0b1020', fontSize: '14px' }, content: { backgroundColor: '#ffffff', color: '#44506b', fontSize: '13px' }, link: { color: '#1f5eea', fontSize: '13px' }, footer: { color: '#6a7592', fontSize: '11px', darkLogo: true } },
  dark: { isDarkMode: true, heading: { color: '#ffffff', fontSize: '14px' }, content: { backgroundColor: '#16294d', color: '#c9d4ea', fontSize: '13px' }, link: { color: '#ffd27a', fontSize: '13px' }, footer: { color: '#a9b8d6', fontSize: '11px', darkLogo: false } },
};
// Returns refresh(): call it when the amount may have changed (a quantity, a coupon).
export function affordability({ amount, dark = false, color = '#0f1d4a' }) {
  const slot = document.getElementById(SLOT);
  if (!ENABLED || !slot) return () => {};
  let key = '';
  let near = false; // the slot is on, or close to, the screen
  let shown = 0; // the rupees the widget was last drawn for
  let timer = 0;
  // the sliding wrapper: a fade on its right edge while there is more to slide to, gone at the end
  const wrap = slot.closest('.aff-wrap');
  const edges = () => {
    if (!wrap) return;
    const more = wrap.scrollWidth - wrap.clientWidth > 1;
    wrap.classList.toggle('is-slide', more);
    wrap.classList.toggle('is-end', more && wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 2);
    if (more) wrap.tabIndex = 0; // reachable from the keyboard, and scrolled with the arrow keys
    else wrap.removeAttribute('tabindex');
  };
  wrap?.addEventListener('scroll', edges, { passive: true });
  const draw = async () => {
    const rupees = Math.round(Number(amount()) || 0);
    if (!key || !near || rupees <= 0 || rupees === shown || currencyCode() !== 'INR') return;
    try {
      await loadScript();
      if (typeof window.RazorpayAffordabilitySuite !== 'function') return;
      shown = rupees;
      new window.RazorpayAffordabilitySuite({
        key,
        amount: rupees * 100, // paise
        theme: { color },
        display: { widget: { main: dark ? LOOK.dark : LOOK.light } },
      }).render();
      edges();
    } catch {
      // blocked or offline: the page simply has no widget
    }
  };
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(draw, 500); // a quantity stepped several times is drawn once
  };
  if (wrap && 'ResizeObserver' in window) {
    let width = wrap.clientWidth;
    new ResizeObserver(() => {
      edges(); // (also when Razorpay sets the frame's height)
      if (wrap.clientWidth === width) return;
      width = wrap.clientWidth; // a turned phone, a resized window: drawn again so the frame measures itself afresh
      if (shown) {
        shown = 0;
        refresh();
      }
    }).observe(wrap);
    new MutationObserver(edges).observe(slot, { childList: true, attributes: true, subtree: true, attributeFilter: ['height', 'width', 'style'] });
  }
  Promise.all([loadOffers(), loadCurrency()]).then(([d]) => {
    key = d.rzpKey || '';
    if (!key || currencyCode() !== 'INR') return;
    if (!('IntersectionObserver' in window)) return void ((near = true), draw());
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        near = true;
        draw();
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(slot);
  });
  return refresh;
}
