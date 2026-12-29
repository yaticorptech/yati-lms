// Offers shown on the site: the coupon codes the admin console lists as offers ("Show on the website"), from
// GET /api/offers. The home page's price card and the checkout's coupon card both draw them from here, each with an
// Apply button. What a code takes off is worked out here only to show it — the server prices the order
// (/api/coupons/check, /api/orders/create), the same way.
//   an offer: { code, type: 'percent' | 'off', value, max, min, once, fees, expiresAt, pay, packs }
// packs: the packs and family combos an offer is kept to (their keys: 'squad', 'batch', 'family-2-2'…). It works only
// on an order that has one of them, and counts on those alone; null: any order.
// pay: the one way of paying an offer is for, as shopping apps run their bank and UPI offers — { method: 'upi' },
// { method: 'card' } (any card) or { method: 'card', bank: 'HDFC' } (that bank's cards); null: any way of paying.

// the banks a card offer can be for: Razorpay's code for the card's issuer → its name (keep in step with OFFER_BANKS in backend/server.js)
export const BANKS = { HDFC: 'HDFC Bank', ICIC: 'ICICI Bank', SBIN: 'SBI', UTIB: 'Axis Bank', KKBK: 'Kotak', INDB: 'IndusInd', YESB: 'Yes Bank', IDFB: 'IDFC First' };
// what an offer is called by the way of paying it is for: "UPI offer" · "Card offer" · "HDFC Bank cards" ('' when it is for any)
export const payTitle = (pay) => (!pay ? '' : pay.method === 'upi' ? 'UPI offer' : pay.bank ? `${BANKS[pay.bank] || pay.bank} cards` : 'Card offer');
// how to pay to get it: "Pay by UPI" · "Pay by card" · "Pay with HDFC Bank cards"
export const payNeed = (pay) => (!pay ? '' : pay.method === 'upi' ? 'Pay by UPI' : pay.bank ? `Pay with ${BANKS[pay.bank] || pay.bank} cards` : 'Pay by card');
// Razorpay's checkout, opened on that way of paying alone (its "config.display": one block, the default ones hidden)
export const payOnly = (pay) =>
  !pay
    ? {}
    : {
        config: {
          display: {
            blocks: { offer: { name: `${payNeed(pay)} to get your offer`, instruments: [pay.method === 'upi' ? { method: 'upi' } : { method: 'card', ...(pay.bank ? { issuers: [pay.bank] } : {}) }] } },
            sequence: ['block.offer'],
            preferences: { show_default_blocks: false },
          },
        },
      };
// the small mark drawn beside such an offer: a card, or the UPI arrows
export const payIcon = (pay) =>
  !pay
    ? ''
    : pay.method === 'upi'
      ? '<svg class="pay-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l5 8-5 8M13 4l5 8-5 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>'
      : '<svg class="pay-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.6" fill="none" stroke="currentColor" stroke-width="2" /><path d="M2.5 10h19" stroke="currentColor" stroke-width="2.4" /><path d="M6.5 15h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';

let asked = null;
// asked once per page; an empty list when the server cannot be reached (the page then shows no offers)
export function loadOffers() {
  asked ||= fetch('/api/offers')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => ({ items: Array.isArray(d?.items) ? d.items : [], fee: Number(d?.fee) || 0, rzpKey: typeof d?.rzpKey === 'string' ? d.rzpKey : '' })) // rzpKey: Razorpay's public key id (affordability.js)
    .catch(() => ({ items: [], fee: 0, rzpKey: '' }));
  return asked;
}

// rupees a code takes off an order of `amount` rupees: 0 when the order is too small for it (an order is never free).
// cart: what is in the order, [{ key, price, kits }] (nothing: one kit at `amount`). A code's amount is for each kit,
// off that kit's price: "₹2,851 off" makes a ₹5,000 kit ₹2,149, so a pack of 10 saves ₹28,510. A code kept to some
// packs and combos counts on the kits of those alone, and takes nothing off an order with none of them. Keep in step
// with couponFor in backend/server.js.
export const KIT_MRP = 5000;
export function offerSaving(o, amount, cart = []) {
  const mine = o.packs?.length ? cart.filter((c) => o.packs.includes(c.key)) : cart;
  if (o.packs?.length && !mine.length) return 0;
  if (o.min && amount < o.min) return 0;
  const on = mine.length ? mine.reduce((n, c) => n + c.price, 0) : amount;
  if (!on) return 0;
  const kits = mine.reduce((n, c) => n + (c.kits || 1), 0) || 1;
  const unit = on / kits;
  let off = o.type === 'percent' ? Math.floor((unit * o.value) / 100) : Number(o.value) || 0;
  if (o.max) off = Math.min(off, o.max);
  off = Math.max(0, Math.min(Math.floor(off), Math.ceil(unit) - 1));
  return Math.max(0, Math.min(off * kits, on, amount - 1));
}

// the offers for an order of `amount` rupees, the biggest saving first; ones the order is too small for come last
export function rankOffers(items, amount, cart = []) {
  return items
    .map((o) => ({ ...o, saving: offerSaving(o, amount, cart) }))
    .sort((a, b) => b.saving - a.saving || (a.min || 0) - (b.min || 0));
}

// "Ends today" · "Ends tomorrow" · "Ends in 5 days" · "Ends 14 Jan" (nothing for a code with no end date)
export function offerEnds(o) {
  if (!o.expiresAt) return '';
  const left = new Date(o.expiresAt).getTime() - Date.now();
  if (!(left > 0)) return '';
  const days = Math.floor(left / 86400e3);
  if (days < 1) return 'Ends today';
  if (days < 2) return 'Ends tomorrow';
  if (days <= 14) return `Ends in ${days} days`;
  return `Ends ${new Date(o.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}`;
}

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
