// Checkout page — Yaticorp X3 order form + summary.
// If VITE_ORDER_API is set, the order is POSTed there; a returned `paymentUrl` is opened.
// Without it, the order is saved in this browser and shows up in "Track order" on the main site.

import { lenis, scrollToTop, scrollToEl } from './motion.js';
import { runGiftCountdown } from './offer.js';
import { renderClubCard, cardPhoto } from './clubcard.js';

// This script rearranges the page as it starts (drop-downs, moved notes, filled lists). If it ever runs a second time
// on the same page — the dev server swaps in an edited copy without reloading — everything would be added twice.
// So a second run reloads the page instead, and it always starts from the clean page.
if (document.body.dataset.checkoutStarted) {
  window.__checkoutReload = true; // no "Leave site?" prompt for this reload
  location.reload();
  throw new Error('checkout: already started on this page — reloading');
}
document.body.dataset.checkoutStarted = '1';

const $ = (s) => document.querySelector(s);
// /sheru-bhai-checkout: this checkout in the Sheru Bhai Club theme (lib/variants.js adds body.sb). The visitor came from
// the card maker (/sheru-bhai): the Sheru Bhai Club Card is always included (not a time-limited gift), the bill shows it as
// the second item, and the name + photo they chose there (localStorage 'sb-card') make their card as soon as they've paid.
const SB = document.body.classList.contains('sb');
const SB_HOME = '/sheru-bhai';
function sbCard() {
  try {
    const v = JSON.parse(localStorage.getItem('sb-card') || 'null');
    return v && typeof v.name === 'string' && typeof v.photo === 'string' ? v : null;
  } catch {
    return null;
  }
}
// What is being bought: the Yaticorp X3 kit (default), or a plan from the pricing section (?plan=teacher-pro …).
// Prices here are only for display — the server charges its own price for the plan (see PLANS in server.js).
const PLANS = {
  kit: { name: 'Yaticorp X3', label: 'Your learning kit', sub: 'X3 Card · X3 Passport · X3 Badge', price: 5000, other: 5000, mrp: 5000, kit: true },
  // the home page's Buy now: the same kit at one price for everyone (no student / others choice, no discount shown)
  'kit-single': { name: 'Yaticorp X3', label: 'Your learning kit', sub: 'X3 Card · X3 Passport · X3 Badge', price: 5000, other: 5000, mrp: 5000, kit: true, single: true },
  'teacher-pro': { name: 'Teachers Pro', label: 'Your plan', sub: 'Research methodology · Thesis writing · Plagiarism check', price: 999, icon: 'Pro' },
  'org-standard': { name: 'Organisation Standard', label: 'Your plan', sub: 'Students, courses, competitions & ranking', price: 2999, icon: 'Org' },
  'org-pro': { name: 'Organisation Pro', label: 'Your plan', sub: 'Attendance, fees, results & internal marks', price: 4999, icon: 'Org' },
  'parent-standard': { name: 'Parents Standard', label: 'Your plan', sub: "Track your child's progress", price: 299, icon: 'Par' },
  'parent-pro': { name: 'Parents Pro', label: 'Your plan', sub: 'Progress, attendance, fees, announcements & certificates', price: 399, icon: 'Par' },
};
const PLAN_KEY = Object.hasOwn(PLANS, new URLSearchParams(location.search).get('plan') || '') ? new URLSearchParams(location.search).get('plan') : 'kit';
const PLAN = PLANS[PLAN_KEY];
let PRICE = PLAN.price;
let MRP = PLAN.mrp || PLAN.price;
// The kit's M.R.P. is MRP; everyone pays the regular offer price (PLAN.other). A student — someone who chose
// "For Students" on the offer page (?offer=student) — pays PRICE, and fills in a student verification step first:
// name, level of education and school / college. The server checks the same details.
// (checkout is for students: a link with no offer named — /checkout, as the navbar's Buy now has it — opens the
// student offers, not the category cards. ONE_OFFER: with one category there is nothing to go back and choose.)
const ONE_OFFER = PLAN.kit && !PLAN.single;
const OFFER = new URLSearchParams(location.search).get('offer') || (ONE_OFFER ? 'student' : null); // 'student', 'other', or nothing yet
let STUDENT = PLAN.kit && !PLAN.single && OFFER === 'student';
// Student offers: after the student details a student picks one of these on the offers page (single kits, student
// packs, family combos). Prices here are only for display — the server charges its own price for the offer (see PACKS
// in backend/server.js). A student kit is the whole kit (X3 Passport, X3 Card, X3 Badge); a parent kit is the X3 Card.
const PACK_MRP = 5000; // M.R.P. of one kit in these offers (also what a kit costs: a coupon is what takes money off)
const PACK_GROUPS = [
  // (hidden: true keeps an offer off the page — not listed, not suggested, not added; the server still knows it)
  { title: 'Single kits', lead: 'One complete kit, for you.', packs: [
    { key: 'student', name: 'X3 Student Kit', students: 1, parents: 0, price: 5000, img: '/kit-box-open-gold.webp', has: 'X3 Card · X3 Passport · X3 Badge' },
    { key: 'parent', name: 'X3 Parent Kit', students: 0, parents: 1, price: 5000, img: '/ai-card.jpg', card: true, has: 'X3 Card', hidden: true },
  ] },
  { title: 'Packs with friends', lead: 'One order for you and your classmates.', packs: [
    // (a pack costs its kits added up: no extra discount of its own)
    { key: 'duo', name: 'Duo Pack', students: 2, parents: 0, price: 10000 },
    { key: 'squad', name: 'Squad Pack', students: 4, parents: 0, price: 20000, tag: 'Most Popular' },
    { key: 'crew', name: 'Crew Pack', students: 5, parents: 0, price: 25000 },
    { key: 'batch', name: 'Batch Pack', students: 10, parents: 0, price: 50000, hi: true, tag: 'Exclusive Offer' },
  ] },
  { title: 'Family combos', lead: 'Students and parents together, in one order.', hidden: true, packs: [
    { key: 'family-1-1', name: 'Family Essential', students: 1, parents: 1, price: 10000, hidden: true },
    { key: 'family-1-2', name: 'Family Select', students: 1, parents: 2, price: 15000, hidden: true },
    { key: 'family-2-1', name: 'Family Premium', students: 2, parents: 1, price: 15000, hidden: true },
    { key: 'family-2-2', name: 'Family Elite', students: 2, parents: 2, price: 20000, hi: true, tag: 'Exclusive Offer', hidden: true },
  ] },
];
// `was` (the price shown struck off, and what the saving is counted from) is the original price of every kit in the
// offer added up: the M.R.P. times the number of kits.
// `note` says who the offer is for ("2 Students", "1 Student + 2 Parents").
const whoText = (p) => [p.students && `${p.students} Student${p.students > 1 ? 's' : ''}`, p.parents && `${p.parents} Parent${p.parents > 1 ? 's' : ''}`].filter(Boolean).join(' + ');
const PACKS = Object.fromEntries(PACK_GROUPS.flatMap((g) => g.packs).map((p) => [p.key, { ...p, kits: p.students + p.parents, was: PACK_MRP * (p.students + p.parents), note: whoText(p) }]));
// Kit prices follow the visitor's country (Nepal has its own; India keeps the prices written above): every kit price,
// M.R.P. and offer is set from kitPrices() once the country is known. Display only — the server charges its own.
function applyKitPrices() {
  const k = kitPrices();
  if (PLAN.kit && !PLAN.single) {
    PRICE = PLAN.price = k.student;
    PLAN.other = k.other;
    MRP = PLAN.mrp = k.mrp;
  }
  PACK_GROUPS.flatMap((g) => g.packs).forEach((p) => {
    const price = p.students * k.student + p.parents * k.other - (p.less || 0);
    p.price = price;
    Object.assign(PACKS[p.key], { price, was: (p.students + p.parents) * k.mrp });
  });
  if (PACK) PACK = cartPack(CART);
}
let PACK = null; // what was picked on the offers page, once there is something: one offer, or several added up
// The offers in the order (their keys). Add on an offer starts it with that one; more can be added in the pop-up.
let CART = [];
// (a key stands in CART once for each one of that offer: the order summary can raise an offer's quantity)
const cartCount = (keys) => keys.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
const cartPack = (keys) => {
  const list = keys.map((k) => PACKS[k]);
  if (list.length < 2) return list[0] || null;
  const sum = (f) => list.reduce((n, o) => n + o[f], 0);
  const name = [...cartCount(keys)].map(([k, n]) => PACKS[k].name + (n > 1 ? ` × ${n}` : '')).join(' + ');
  const all = { key: keys.join(','), name, students: sum('students'), parents: sum('parents'), kits: sum('kits'), price: sum('price'), was: sum('was') };
  return { ...all, note: whoText(all) };
};
applyKitPrices(); // the country may already be known from an earlier page of this visit (after PACK / CART exist)
// The kit is ordered from one page: the two offer cards on top, and the chosen offer's form right below them.
// Until a card is picked only the cards show. Picking one opens its form there and then — the page is not reloaded,
// and the other card can be picked at any time to switch.
const CHOOSER = PLAN.kit && !PLAN.single && !new URLSearchParams(location.search).has('order');
let CHOOSING = CHOOSER && OFFER !== 'student' && OFFER !== 'other';
// the student offers page is showing (it comes after the student details, before the delivery details)
let PICKING = false;
// "Buy now" on the home page opens the student offers first (/checkout?offer=student&start=offers): the page opens on
// them, and the order then goes offers → student details → delivery details. stDone: the student details were filled in.
const PICK_FIRST = CHOOSER && STUDENT && (new URLSearchParams(location.search).get('start') === 'offers' || !new URLSearchParams(location.search).has('offer'));
let stDone = false;
// the address for where the visitor is now: the category cards, the student offers page, or a form
const routeUrl = () => `${location.pathname}?qty=${qty}${CHOOSING ? '' : STUDENT ? `&offer=student${PICK_FIRST ? '&start=offers' : ''}` : '&offer=other'}`;
if (CHOOSER) {
  $('#ofChoose').hidden = ONE_OFFER; // (one category: no "Choose Your Category" heading or card — the step has its own title)
  document.body.classList.add('has-chooser');
  document.body.classList.toggle('is-choosing', CHOOSING);
  document.querySelectorAll('.of-opt').forEach((card) =>
    card.addEventListener('click', (e) => {
      e.preventDefault();
      if (placeBtn.disabled) return;
      // like a dropdown: clicking the open card again closes it
      if (card.classList.contains('is-picked')) return step === 0 && !ONE_OFFER && closeOffer();
      STUDENT = card.id === 'pickStudent';
      PACK = null;
      PICKING = false;
      CHOOSING = false;
      document.body.classList.remove('is-choosing');
      history.replaceState(null, '', routeUrl());
      applyRoute();
      setStep(0);
      renderTotals();
      requestAnimationFrame(() => toFormTop(true));
    })
  );
}
// Close the open offer (back to the two cards). Whatever was typed stays in the fields for when it is opened again.
function closeOffer() {
  CHOOSING = true;
  PICKING = false;
  document.body.classList.add('is-choosing');
  history.replaceState(null, '', routeUrl());
  applyRoute();
  toFormTop(false);
}
// The student offers page, on its own: it opens when the student details are done ("Continue").
function openPacks() {
  STUDENT = true;
  PACK = null;
  CART = lockKeys() ? CART.filter(canAdd) : []; // (a coupon kept to some offers: what it is for stays in the order)
  qty = 1; // (a picked offer had set the number of kits)
  PICKING = true;
  CHOOSING = false;
  document.body.classList.remove('is-choosing');
  applyRoute();
  if (step !== 0) setStep(0);
  renderTotals();
  scrollToTop();
}
// Back from the offers page: the student details again.
function closePacks() {
  PICKING = false;
  applyRoute();
  setStep(0);
}
// Continue in an offer's pop-up: on to the delivery details, at that offer's price (opened on the offers first, the
// student details come before them, once).
function pickPack() {
  if (!CART.length || placeBtn.disabled) return;
  PACK = cartPack(CART);
  qty = PACK.kits;
  PICKING = false;
  applyRoute();
  setStep(PICK_FIRST && !stDone ? 0 : 1);
  renderTotals();
  scrollToTop();
}
const kitsText = (p) => [p.students && `${p.students} student kit${p.students > 1 ? 's' : ''}`, p.parents && `${p.parents} parent kit${p.parents > 1 ? 's' : ''}`].filter(Boolean).join(' + ');
// a price that may have paise ("₹897.50 per student")
const moneyExact = (n) => (isForeign() || Number.isInteger(n) ? money(Math.round(n)) : '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
// three points for a pack or combo: what is in it, what each person gets, and what it comes to for each
const packPoints = (p) => (!p.students
  ? ['One X3 Parent Kit', 'Includes the X3 Card, registered to the parent’s own account', 'Works only with a student’s X3 Kit; it can’t be used on its own.', 'Free delivery to your address']
  : p.parents
  ? [`Complete kit for ${p.students > 1 ? 'each student' : 'the student'}: X3 Card, X3 Passport & X3 Badge`, `X3 Card for ${p.parents > 1 ? 'each parent' : 'the parent'}`, `Just ${moneyExact(p.price / p.kits)} per kit`]
  : p.kits === 1
    ? ['1 complete X3 Student Kit', 'X3 Card, X3 Passport & X3 Badge', 'Free delivery to your address']
    : [`${p.kits} complete X3 Student Kits`, 'X3 Card, X3 Passport & X3 Badge for each student', `Just ${moneyExact(p.price / p.kits)} per student`]);
// the price an offer is struck from: shown only when it is above what is paid
const wasHtml = (was, price) => (was > price ? `<s>${money(was)}</s>` : '');
const TICK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m8.5 12 2.5 2.5 4.5-5" /></svg>';
const TAG_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12.2V4.5A1.5 1.5 0 0 1 4.5 3h7.7a1.5 1.5 0 0 1 1.06.44l7.3 7.3a1.5 1.5 0 0 1 0 2.12l-7.7 7.7a1.5 1.5 0 0 1-2.12 0l-7.3-7.3A1.5 1.5 0 0 1 3 12.2Z" /><circle cx="8" cy="8" r="1.6" /></svg>';
// The offers page: row by row — the two single kits (wide cards with a picture), then the student packs, then the
// family combos (a picture of every kit, name, who it is for, price, what is saved, Add). The three points about an
// offer show in the pop-up that Add opens.
// the picture of an offer: every kit in it as its own closed box, standing apart side by side (never stacked) —
// 2 kits are 2 boxes in a row, 3 or 4 are two rows, 5 are three and two, 10 are two rows of five. The student boxes come first; a
// parent's box has "Parent" written on it.
const kitBox = (parent) => `<span class="sto-bx"><img src="/kit-box-x3.jpg" alt="" loading="lazy" /><i>${parent ? 'Parent' : 'Student'}</i></span>`;
// (the group carries how many boxes stand in a row and how many rows there are, so the boxes can be sized to fit
// their frame whatever the offer)
const kitsHtml = (p) => {
  const kits = p.students + p.parents;
  const cols = kits <= 2 ? kits : kits <= 4 ? 2 : kits <= 6 ? 3 : 5;
  return `<span class="sto-sep" style="--c:${cols};--r:${Math.ceil(kits / cols)}">${kitBox(false).repeat(p.students)}${kitBox(true).repeat(p.parents)}</span>`;
};
const stackCount = () => 1; // (one group of boxes in the frame)
// one grey line under the name: what comes in it
const packDesc = (p) => (!p.students ? 'An X3 Card for a parent, registered to their own account.'
  : p.parents ? `A complete kit for ${p.students > 1 ? 'each student' : 'the student'} and an X3 Card for ${p.parents > 1 ? 'each parent' : 'the parent'}.`
  : `X3 Card, X3 Passport & X3 Badge${p.kits > 1 ? ' for each student' : ''}.`);
// Add on an offer opens it in a pop-up: the kits in it, three points, the price and the saving. Continue there goes
// on to the delivery details; the close button goes back to the offers.
// The picture in the pop-up is a slider that moves on by itself: the closed boxes (each one apart: 2 to a row, 10 as
// two rows of 5), the open box, what is inside (X3 Card, X3 Passport, X3 Badge), and a student holding the kit. A
// parent's kit is the card alone, so its slides are the box and the card.
const SLIDE_MS = 3200;
let slideAt = 0;
let slideTimer = 0;
const popSlides = (p) => {
  const cols = p.kits <= 1 ? 1 : p.kits <= 4 ? 2 : p.kits <= 6 ? 3 : 5;
  const boxes = `<div class="sto-slide is-boxes"><div class="sto-boxgrid" style="--c:${cols};--r:${Math.ceil(p.kits / cols)}">${kitBox(false).repeat(p.students)}${kitBox(true).repeat(p.parents)}</div></div>`;
  // more than one kit: one box by itself first, then the whole set
  const first = p.kits > 1 ? [`<div class="sto-slide is-boxes"><div class="sto-boxgrid" style="--c:1;--r:1">${kitBox(!p.students)}</div></div>`] : [];
  // a parent holding the kit: two photos, so that the packs do not all show the same one (the Parent Kit has the second)
  // (four photos; the fifth pack with a parent in it has to repeat one)
  const PARENT_PIC = { parent: 2, 'family-1-1': 1, 'family-1-2': 4, 'family-2-1': 3, 'family-2-2': 1 };
  const parentPic = () => { const n = PARENT_PIC[p.key] || 1; return `<div class="sto-slide is-photo${n === 3 ? ' is-tall' : ''}"${n === 3 ? ' style="background-image:url(/kit-box-x3-parent-3.jpg)"' : ''}><img class="is-parent-${n}" src="/kit-box-x3-parent-${n}.jpg" alt="A parent holding the X3 kit box" /></div>`; };
  // (no slides for the card, the passport and the badge by themselves: the open box shows them)
  if (!p.students) return [...first, boxes, parentPic()];
  return [...first, boxes,
    '<div class="sto-slide is-photo is-dark"><img src="/kit-box-x3-open.jpg" alt="The kit box open, with the X3 Card, X3 Passport and X3 Badge inside" /></div>',
    '<div class="sto-slide is-photo"><img class="is-student" src="/kit-box-x3-student.jpg" alt="A student holding the X3 kit box" /></div>',
    ...(p.parents ? [parentPic()] : [])];
};
function goSlide(i) {
  const kits = $('#stoPopKits');
  const n = kits.querySelectorAll('.sto-slide').length;
  slideAt = ((i % n) + n) % n;
  kits.querySelector('.sto-slides').style.transform = `translateX(${-100 * slideAt}%)`;
  kits.querySelectorAll('.sto-dots button').forEach((b, j) => b.setAttribute('aria-current', String(j === slideAt)));
}
function playSlides() {
  clearInterval(slideTimer);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  slideTimer = setInterval(() => $('#stoPop').open && goSlide(slideAt + 1), SLIDE_MS);
}
let popFor = null;
// a single kit's better-value pack, suggested in the pop-up
const UPSELL = { student: 'duo', parent: 'family-1-1' };
const MAX_EACH = 50; // the most of one offer in an order
let popSeen = null; // an offer that is in the order only because its card was opened from the row below
function renderPop() {
  const p = PACKS[popFor];
  const kits = $('#stoPopKits');
  if (kits.dataset.for !== p.key) { // (not on every Add: the slider keeps its place)
    kits.dataset.for = p.key;
    const slides = popSlides(p);
    kits.innerHTML = `<div class="sto-slides">${slides.join('')}</div><div class="sto-dots">${slides.map((_, i) => `<button type="button" data-slide="${i}" aria-label="Picture ${i + 1} of ${slides.length}"></button>`).join('')}</div>`;
    goSlide(0);
    playSlides();
  }
  $('#stoPopName').textContent = p.name;
  $('#stoPopWho').textContent = p.note;
  $('#stoPopPts').innerHTML = packPoints(p).map((t) => `<li>${TICK_ICON}<span>${t}</span></li>`).join('');
  // (how many of this offer are in the order — set with − Add + in the list below; the price shown is for that many)
  const popN = Math.min(MAX_EACH, CART.filter((k) => k === p.key).length || 1);
  $('#stoPopAdd').hidden = CART.includes(p.key); // only looked at so far: Add puts it in the order
  $('#stoPopPrice').textContent = money(p.price * popN);
  $('#stoPopWas').textContent = money(p.was * popN);
  $('#stoPopWas').hidden = $('#stoPopSave').hidden = p.was <= p.price;
  $('#stoPopSave').innerHTML = `${TAG_ICON}<span>You save ${moneyLess(p.was * popN, p.price * popN)}</span>`;
  // the other offers, in a drop-down list (its button is in the markup): picture, name, price, − Add +
  // (every other offer, single kits included; only the same kit as the one on top is left out: no Solo Pack under
  // the Student Kit)
  // (more than one of the offer on top: the pack that holds just that many is marked in green — 2 Student Kits → Duo Pack)
  const match = popN > 1 ? Object.values(PACKS).find((o) => o.key !== popFor && canAdd(o.key) && o.students === p.students * popN && o.parents === p.parents * popN) : null;
  // (one list for everything: the offer on top comes first, so its quantity is set here too — there is no Qty box)
  const moreList = [p, ...Object.values(PACKS).filter((o) => !o.hidden && o.key !== popFor && canAdd(o.key))];
  // (under the name: what comes, as "Qty: 1 Parent Kit")
  const qtyText = (o) => [o.students && `${o.students} Student Kit${o.students > 1 ? 's' : ''}`, o.parents && `${o.parents} Parent Kit${o.parents > 1 ? 's' : ''}`].filter(Boolean).join(' + ');
  // under each: − Add + (the word gives way to the number once the offer is in the order)
  const counts = cartCount(CART);
  // (the pack that matches comes first in the list, and the drop-down's button names it)
  const rows = match ? [p, match, ...moreList.filter((o) => o !== match && o !== p)] : moreList;
  const rowHtml = (o) => {
    const n = counts.get(o.key) || 0;
    return `<div class="sto-row${n ? ' is-on' : ''}${o === match ? ' is-match' : ''}" data-view="${o.key}">
        <span class="sto-pic" data-s="${stackCount(o)}">${kitsHtml(o)}</span>
        <span class="sto-row-t"><b>${o.name}</b><small>Qty: <span>${qtyText(o)}</span></small>${o === match ? `<em class="sto-match">Best for ${o.note}</em>` : ''}</span>
        <span class="sto-row-price"><strong>${money(o.price)}</strong>${wasHtml(o.was, o.price)}</span>
        <span class="sto-tile-qty" role="group" aria-label="${o.name} (${o.note})">
          <button type="button" data-more="${o.key}" data-by="-1" aria-label="One less ${o.name}"${n ? '' : ' disabled'}>−</button>
          <button type="button" class="sto-tile-n" data-more="${o.key}" data-by="1" aria-label="${n ? `${n} in your order, add one more` : `Add ${o.name}`}"${n >= MAX_EACH ? ' disabled' : ''}>${n || 'Add'}</button>
          <button type="button" data-more="${o.key}" data-by="1" aria-label="One more ${o.name}"${n >= MAX_EACH ? ' disabled' : ''}>+</button>
        </span>
      </div>`;
  };
  $('#stoPopMore').innerHTML = rows.map(rowHtml).join('');
  // a single kit on top: its better-value pack, as one row in the drop-down's style (picture, name, price, − Add +),
  // under a line saying what it saves over single kits (Student Kit → Duo Pack, Parent Kit → Family Essential)
  {
    const box = $('#stoPopUp');
    const up = PACKS[UPSELL[p.key]];
    const singles = up ? up.students * PACKS.student.price + up.parents * PACKS.parent.price : 0;
    box.hidden = !(up && singles > up.price && canAdd(up.key));
    if (!box.hidden) box.innerHTML = `<p class="sto-up-h">Save ${moneyLess(singles, up.price)} more with the ${up.name}</p><div class="sto-rows">${rowHtml(up)}</div>`;
  }
  // under the button's title: what was added from the list, or the pack that fits, or what the list holds
  const others = [...counts].filter(([k]) => k !== popFor);
  const sub = $('#stoMoreSub');
  sub.textContent = others.length ? `${others.map(([k, n]) => PACKS[k].name + (n > 1 ? ` × ${n}` : '')).join(', ')} added` : match ? `${match.name} is best for ${match.note}` : 'Packs and family combos';
  sub.classList.toggle('is-good', Boolean(others.length || match));
  // what is in the order, by name, right above Continue
  const all = cartPack(CART);
  $('#stoPopCart').hidden = CART.length < 2;
  $('#stoPopCart').innerHTML = [...counts].map(([k, n]) => `<li><span><b>${PACKS[k].name}${n > 1 ? ` × ${n}` : ''}</b> <small>${PACKS[k].note}</small></span><strong>${money(PACKS[k].price * n)}</strong>${CART.length > 1 ? `<button type="button" data-drop="${k}" aria-label="Remove ${PACKS[k].name}">×</button>` : ''}</li>`).join('')
    + (CART.length > 1 ? `<li class="is-total"><span><b>Total</b> <small>${all.note}</small></span><strong>${money(all.price)}</strong></li>` : '');
  $('#stoPopGo').textContent = CART.length > 1 ? `Continue · ${money(all.price)}` : 'Continue';
}
// the drop-down with the other offers: open or shut
function setMore(open) {
  $('#stoPopMore').hidden = !open;
  $('#stoMoreBtn').setAttribute('aria-expanded', String(open));
  if (open) $('#stoPopMore').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
function openPackPop(key) {
  if (!PACKS[key] || placeBtn.disabled || !canAdd(key)) return;
  popFor = key;
  popSeen = null;
  CART = [key];
  renderPop();
  $('#stoPop').showModal();
  $('#stoPopKits').dataset.for = ''; // open on the first picture
  renderPop();
  $('#stoPop').scrollTop = 0;
  setMore(false);
}
// the discount shown in red at the top of an offer card: whole per cent off the original price, rounded down (never overstated)
const offPct = (p) => Math.floor(((p.was - p.price) * 100) / p.was + 0.01); // (+0.01: Nepal's rupee prices are a paisa off a round %)
// a family combo, kit by kit at the single-kit prices (the two cards at the top of the offers page):
// "1 Student Kit ₹2,149 + 1 Parent Kit ₹2,598", then "Total ₹4,747" — a combo costs exactly its kits added up
function splitParts(p) {
  if (!p.students || !p.parents || !PACKS.student || !PACKS.parent) return null;
  const kit = (n, who) => `${n} ${who} Kit${n > 1 ? 's' : ''}`;
  const parts = [[kit(p.students, 'Student'), PACKS.student.price * p.students], [kit(p.parents, 'Parent'), PACKS.parent.price * p.parents]];
  return { parts, sum: parts[0][1] + parts[1][1] };
}
function splitHtml(p) {
  const split = splitParts(p);
  if (!split) return '';
  // (" Kit" / " Kits" drops out on a phone, to keep the line on one row)
  // ("2 Parent Kits" on a computer, "2 Parents" on a phone)
  const [a, b] = split.parts.map(([label, price]) => `<span>${label.replace(/^(\d+) (\w+) Kit(s?)$/, (_, n, who, pl) => `${n} ${who}${pl ? '<u>s</u>' : ''}<small> Kit${pl}</small>`)} <b>${money(price)}</b></span>`);
  return `<p class="sto-split">${a}<i>+</i>${b}</p>`; // (the extra discount shows on the card's starburst)
}
// the same in plain words, for the order list
const splitText = (p) => {
  const split = splitParts(p);
  return split ? split.parts.map(([label, price]) => `${label} ${money(price)}`).join(' + ') + (p.less ? ` − ${money(p.less)} extra off` : '') : '';
};
function renderPacks() {
  const card = (p) => {
    const split = splitHtml(p);
    // price lines; a family combo has them in a block of their own (on a phone it runs the full width of the card)
    const price = `${split}
        <p class="sto-price">${split ? '<span class="sto-total">Total</span>' : ''}<b>${money(p.price)}</b>${wasHtml(p.was, p.price)}</p>${p.was > p.price ? `
        <p class="sto-save">${TAG_ICON}<span>You save ${moneyLess(p.was, p.price)}</span></p>` : ''}`;
    return `<article class="sto-opt${p.tag ? ' is-top' : ''}${p.hi ? ' is-hi' : ''}${split ? ' has-split' : ''}${p.less ? ' has-burst' : ''} has-foot">
      <div class="sto-txt">
        ${(p.less || offPct(p) < 1) && !p.tag ? '' : `<p class="sto-tags">${p.less || offPct(p) < 1 ? '' : `<span class="sto-off">${offPct(p)}% off</span>`}${p.tag ? `<span class="sto-flag">${p.tag}</span>` : ''}</p>`}
        <h3>${p.name}</h3>
        <p class="sto-in">${p.note}</p>
        <p class="sto-desc">${packDesc(p)}</p>${p.students ? '' : `<p class="sto-note"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v5.5M12 7.6v.2" /></svg><span>Works only if your child already has an X3 Kit or X3 Card.</span></p>`}
      </div>
      <div class="sto-txt sto-foot">${price}</div>
      <div class="sto-buy">
        ${p.less ? `<span class="sto-burst" role="img" aria-label="Extra ${money(p.less)} off"><span aria-hidden="true"><small>Extra</small><b>${money(p.less)}</b><small>off</small></span></span>` : ''}
        <div class="sto-pic" data-s="${stackCount(p)}" role="img" aria-label="${kitsText(p)}">${kitsHtml(p)}</div>
        <button type="button" class="sto-add" data-pack="${p.key}" aria-label="Add ${p.name} (${p.note}) to cart"><svg class="sto-add-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2.5h2.3l2.6 12.1a2 2 0 0 0 2 1.6h9.2a2 2 0 0 0 1.9-1.5L21.6 7H5.6" /><circle cx="9" cy="20.5" r="1.4" /><circle cx="18" cy="20.5" r="1.4" /></svg><span>Add to cart</span></button>
        <div class="sto-step" data-pack="${p.key}" hidden><button type="button" data-by="-1" aria-label="One less ${p.name}">−</button><b aria-live="polite">0</b><button type="button" data-by="1" aria-label="One more ${p.name}">+</button></div>
      </div>
    </article>`;
  };
  // (with a coupon kept to some offers applied, only those are listed, under a line that says so)
  const only = lockKeys();
  const groups = PACK_GROUPS.filter((g) => !g.hidden).map((g) => ({ ...g, packs: g.packs.filter((p) => canAdd(p.key)) })).filter((g) => g.packs.length);
  $('#pkList').innerHTML = (only ? `<p class="sto-lock" role="status">${TAG_ICON}<span>Coupon <b>${escOffer(coupon.code)}</b> works only on ${only.length > 1 ? 'these offers' : 'this offer'}. Remove the coupon to choose another.</span></p>` : '')
    + groups.map((g) => `<section class="sto-group">
      <div class="sto-group-head"><h2>${g.title}</h2><p>${g.lead}</p></div>
      <div class="sto-grid">${g.packs.map((p) => card(PACKS[p.key])).join('')}</div>
    </section>`).join('');
  syncCart();
  $('#pkList').removeAttribute('aria-busy');
}
if (CHOOSER) {
  $('#pkList').addEventListener('click', (e) => {
    const add = e.target.closest('.sto-add');
    if (add) return addToCart(add.dataset.pack, add.closest('.sto-buy')?.querySelector('.sto-pic'));
    const by = e.target.closest('.sto-step button[data-by]');
    if (by) stepCart(by.closest('.sto-step').dataset.pack, Number(by.dataset.by));
  });
  const pop = $('#stoPop');
  $('#stoPopGo').addEventListener('click', () => {
    pop.close();
    pickPack();
  });
  $('#stoPopClose').addEventListener('click', () => pop.close());
  // Esc shuts the open drop-down first, the pop-up only after that
  pop.addEventListener('cancel', (e) => {
    if ($('#stoPopMore').hidden) return;
    e.preventDefault();
    setMore(false);
    $('#stoMoreBtn').focus();
  });
  pop.addEventListener('close', () => clearInterval(slideTimer));
  pop.addEventListener('click', (e) => {
    if (e.target === pop) return pop.close(); // a click outside closes it
    if (e.target.closest('#stoMoreBtn')) return void setMore($('#stoPopMore').hidden);
    if (e.target.closest('#stoPopAdd')) { // the offer on top, when it was only being looked at
      if (!canAdd(popFor)) return;
      CART = [...CART, popFor];
      return void renderPop();
    }
    const dot = e.target.closest('[data-slide]');
    if (dot) return void (goSlide(Number(dot.dataset.slide)), playSlides());
    const more = e.target.closest('[data-more]');
    const drop = e.target.closest('[data-drop]');
    const view = !more && !drop && e.target.closest('[data-view]');
    if (view) { // the rest of a card: that offer goes on top, with its pictures and details
      const key = view.dataset.view;
      if (!canAdd(key)) return;
      // (looking only: nothing is added to the order until Add, + or the Qty list is used)
      popFor = key;
      setMore(false); // picked from the list: the list shuts, like any drop-down
      renderPop();
      pop.scrollTop = 0;
      return;
    }
    if (!more && !drop) return;
    const key = more ? more.dataset.more : drop.dataset.drop;
    if (drop) CART = CART.filter((k) => k !== key); // × takes all of that offer out
    else if (more.dataset.by === '1') CART = canAdd(key) ? [...CART, key] : CART;
    else if (CART.includes(key)) CART.splice(CART.lastIndexOf(key), 1);
    if (key === popSeen) popSeen = null;
    if (!CART.length) return pop.close();
    renderPop();
  });
  $('#pkChange').addEventListener('click', () => !placeBtn.disabled && openPacks());
}
// like a dropdown: a click anywhere outside the open card and its form closes it (first step only)
if (CHOOSER) {
  document.addEventListener('pointerdown', (e) => {
    if (ONE_OFFER || CHOOSING || PICKING || step !== 0 || placeBtn.disabled || !e.isPrimary) return;
    const t = e.target;
    if (!(t instanceof Element) || !t.closest('.co-main')) return; // header, dialogs and pop-ups don't count
    if (t.closest('#coGrid, .of-opt, #ofAfter, .st-suggest, dialog, [role="dialog"]')) return;
    closeOffer();
  });
}
// after a step change the page goes to the top of the form (under the offer cards when they are showing)
function toFormTop(smooth = true) {
  // with the offer cards showing, they stay in view and the form sits right under them
  const cards = $('#ofChoose');
  const top = document.body.classList.contains('has-chooser') && !cards.hidden && !PACK ? Math.max(0, cards.getBoundingClientRect().top + scrollY - 84) : 0;
  // through the page's smooth scroll (motion.js) when it is running, so the two never fight over the position
  if (lenis) lenis.scrollTo(top, { immediate: !smooth, force: true });
  else window.scrollTo(0, top);
}
const studentPhone = () => $('#sPhone').value.replace(/\D/g, '');
const studentDetails = () => ({ firstName: $('#sFirst').value.trim(), lastName: $('#sLast').value.trim(), phone: studentPhone() ? `${isNepal() ? '+977' : '+91'}${studentPhone()}` : '', level: $('#sLevel').value, institution: $('#stInst').value.trim() });
const studentOn = () => STUDENT;
const studentOk = () => STUDENT;
const unit = () => (PLAN.kit && !STUDENT ? PLAN.other || MRP : PRICE); // what one item costs right now
// what the whole order costs, and its M.R.P.: a student offer has one price for all its kits
const listTotal = () => (PACK ? PACK.price : unit() * qty);
// a coupon applied on the order summary comes off that (the server works the discount out — see applyCoupon)
// the offers listed under the coupon box (see renderOffers); declared here as renderTotals draws them from the start
let offers = null; // { items, fee } once the server has answered
let offerBusy = ''; // the code an Apply button is waiting on
let coupon = null; // { code, discount, fees, pay, key } — fees: delivery and handling are charged with it · pay: the one way of paying it is for (a bank or UPI offer) · key: the order it was worked out for
const orderKey = () => `${PLAN_KEY}|${STUDENT ? 'student' : 'other'}|${PACK ? PACK.key : ''}|${qty}`;
// A coupon kept to some offers (coupon.packs: their keys — "works only on the Batch Pack") ties the order to them
// while it is applied: applyCoupon puts that offer in the order by itself, and no other offer can be added or
// swapped in. Removing the coupon frees the choice again.
function lockKeys() { return coupon?.packs?.length ? coupon.packs : null; }
function canAdd(key) { const only = lockKeys(); return !PACKS[key]?.hidden && (!only || only.includes(key)); }
const couponOff = () => (coupon && coupon.key === orderKey() ? Math.min(coupon.discount, listTotal() - 1) : 0);
// delivery and handling are free, except with a coupon that charges them (a coupon number does; a coupon code only
// when it is set to): then both are added. The server says which, and charges the same.
const feesOn = () => PLAN.kit && couponOff() > 0 && coupon.fees;
const feesTotal = () => (feesOn() ? DELIVERY_FEE + HANDLING_FEE : 0);
const payTotal = () => listTotal() - couponOff() + feesTotal();
const mrpTotal = () => (PACK ? PACK.was : MRP * qty);
const MAX_QTY = PLAN.kit ? 100 : 1; // keep the kit's limit in step with MAX_QTY in backend/server.js
const itemText = (n) => (PACK ? `Yaticorp X3 · ${PACK.name}` : PLAN.kit ? `Yaticorp X3 × ${n}` : `${PLAN.name} plan · lifetime`);
// a plan is digital: no quantity, no delivery charges, no "80% off" — the page shows the plan instead of the kit
if (!PLAN.kit) {
  document.body.classList.add('is-plan');
  document.title = `Checkout — ${PLAN.name} plan · Yaticorp X3`;
  document.querySelectorAll('.bp-pax .bp-label').forEach((el) => (el.textContent = PLAN.label));
  document.querySelectorAll('.bp-pax b, .rv-item-txt b').forEach((el) => (el.textContent = `${PLAN.name} plan`));
  document.querySelectorAll('.bp-pax > small:last-child').forEach((el) => (el.textContent = PLAN.sub));
  document.querySelectorAll('.co-kit-img, .rv-thumb').forEach((el) => {
    el.innerHTML = `<span class="co-plan-badge"><b>${PLAN.name.split(' ')[0]}</b><i>${PLAN.name.split(' ').slice(1).join(' ')}</i></span>`;
  });
  const lt = document.querySelector('#leaveText');
  if (lt) lt.textContent = `Your ${PLAN.name} plan order hasn't been placed yet.`;
}
// delivery and handling: struck off and free, or charged when a coupon is used (keep in step with backend/server.js)
const DELIVERY_FEE = 99;
const HANDLING_FEE = 49;
// Payments and orders go through our own server (/api) — no keys live in the browser.
// Prices are shown in the visitor's own currency (₹ in India); the server always charges in rupees — see currency.js
import { initCurrency, money, moneyLess, inr, isForeign, chargeNote, kitPrices, currencyCode } from './currency.js';
import { loadOffers, rankOffers, offerEnds, payTitle, payNeed, payOnly, payIcon, esc as escOffer } from './coupon-offers.js';
import { affordability } from './affordability.js';
// EMI and pay later for the amount to pay, under the offers (Razorpay's widget; rupee prices only). Drawn again when the amount changes.
const affRefresh = affordability({ amount: () => payTotal(), color: '#1f5eea' });

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh',
  'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
];
$('#cState').insertAdjacentHTML('beforeend', STATES.map((s) => `<option>${s}</option>`).join(''));
$('#coYear').textContent = new Date().getFullYear();

/* ---------- quantity + totals ---------- */
// quantity chosen on the landing page (?qty=), 1–MAX_QTY
let qty = Math.min(MAX_QTY, Math.max(1, parseInt(new URLSearchParams(location.search).get('qty'), 10) || 1));
let reviewing = false; // the last step (review & pay) is showing
// "Discounts" is always shown open: the offer, and the delivery and handling charges waived, line by line
// the student offer is one kit per student ID: while it is ticked the quantity stays at 1
const maxQty = () => (PACK ? PACK.kits : studentOn() ? 1 : MAX_QTY);
function renderTotals() {
  qty = PACK ? PACK.kits : Math.min(maxQty(), qty); // a student offer fixes the number of kits
  affRefresh(); // the EMI widget follows the amount to pay
  if (PICKING) renderPacks(); // (prices follow the visitor's currency)
  $('#pkChosenName').textContent = PACK ? `${PACK.name} (${PACK.note})` : '';
  $('#pkChosenPrice').textContent = PACK ? money(PACK.price) : '';
  // a coupon kept to one offer: that offer stays (no Change); kept to several: Change lists only those
  $('#pkChange').hidden = lockKeys()?.length === 1;
  $('#pkChosen .sto-chosen-txt small').textContent = lockKeys() ? `Your offer · with coupon ${coupon.code}` : 'Your offer';
  $('#qty').value = qty;
  $('#qty').readOnly = studentOn();
  $('.co-qty').classList.toggle('is-locked', studentOn());
  // the offer strip on the review page: the student offer, or the regular offer for everyone else
  renderLines();
  // (the "Offer applied" banner is switched off: the order lines and Price details already show the offer and the % off)
  $('#qtyNote').hidden = true;
  $('#qtyNote .cso-txt b').textContent = STUDENT ? 'Exclusive Student Offer applied' : 'Special Offer applied';
  // the graduation cap is for students; everyone else gets a price-tag icon
  {
    const ic = $('#qtyNote .cso-ic');
    ic.dataset.cap ??= ic.innerHTML;
    const want = STUDENT ? 'cap' : 'tag';
    if (ic.dataset.now !== want) {
      ic.dataset.now = want;
      ic.innerHTML = STUDENT ? ic.dataset.cap : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12.200V4.500A1.500 1.500 0 0 1 4.500 3h7.700a1.500 1.500 0 0 1 1.060.440l7.300 7.300a1.500 1.500 0 0 1 0 2.120l-7.700 7.700a1.500 1.500 0 0 1-2.120 0l-7.300-7.300A1.500 1.500 0 0 1 3 12.200Z" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round" /><circle cx="8" cy="8" r="1.600" fill="currentColor" /></svg>';
    }
  }
  $('#qtyNote .cso-txt small').textContent = PACK ? `${PACK.name} · ${kitsText(PACK)}` : STUDENT ? 'One kit per student' : `You save ${moneyLess(mrpTotal(), payTotal())} on this order`;
  $('#mrp').textContent = money(mrpTotal());
  const saved = moneyLess(mrpTotal(), payTotal());
  // no discount to show only if the price being paid is the M.R.P. itself
  document.body.classList.toggle('no-offer', PLAN.kit && payTotal() >= mrpTotal());
  const pct = Math.round((1 - listTotal() / mrpTotal()) * 100);
  const pctAll = Math.round((1 - (payTotal() - feesTotal()) / mrpTotal()) * 100); // with the coupon: all that comes off the M.R.P.
  document.querySelectorAll('.rv-off').forEach((el) => (el.innerHTML = `${pctAll}%<span class="rv-off-w"> off</span>`)); // phones show it as ↓80%
  $('.cso-off').textContent = `${pct}% OFF`;
  $('#discOfferLabel').textContent = studentOk() ? `Exclusive student offer (${pct}% off)` : `Offer price (${pct}% off)`;
  $('#disc').textContent = moneyLess(mrpTotal(), payTotal() - feesTotal()); // the discounts alone (offer + coupon), before any charges
  $('#discOffer').textContent = '−' + moneyLess(mrpTotal(), listTotal());
  $('#discOffer').closest('.co-disc').hidden = mrpTotal() <= listTotal(); // (no offer price of its own: only the coupon line)
  // coupons card on the order summary: the student coupon (always on for a student) and a typed code
  $('#cpStudent').hidden = !STUDENT || mrpTotal() <= listTotal(); // (only where a student price is below the M.R.P.)
  $('#cpStudentOff').textContent = moneyLess(mrpTotal(), listTotal()) + (PLAN.kit && qty > 1 ? ` (${moneyExact((mrpTotal() - listTotal()) / qty)} on each kit)` : '');
  $('#cpApplied').hidden = !couponOff();
  $('#cpForm').hidden = !!couponOff();
  $('#cpCode').textContent = coupon ? (coupon.ticket ? `Coupon no. ${coupon.code} · ${money(payTotal())} price` : coupon.code) : '';
  // (a code kept to an offer sets a kit's price: "₹1,900 per kit, from ₹5,000")
  $('#cpOff').textContent = money(couponOff()) + (coupon?.each ? ` · ${money(coupon.each)} per kit${coupon.kitMrp ? `, from ${money(coupon.kitMrp)}` : ''}` : '') + (coupon?.pay ? ` · ${payNeed(coupon.pay).toLowerCase()}` : '');
  $('#discCouponRow').hidden = !couponOff();
  $('#discCouponLabel').textContent = `Coupon (${coupon?.code || ''})`;
  $('#discCoupon').textContent = '−' + money(couponOff());
  // more than one kit: what one kit comes to, under each line of the bill (price, what is saved, what is paid)
  {
    const many = PLAN.kit && qty > 1;
    const note = (host, text) => {
      host.querySelector('.co-each')?.remove();
      if (many && text) host.insertAdjacentHTML('beforeend', `<small class="co-each">${text}</small>`);
    };
    // (this line is the M.R.P.: the note says so, and gives the price a kit is sold at beside it)
    note($('#mrp').previousElementSibling, `M.R.P. ${moneyExact(mrpTotal() / qty)} per kit${listTotal() < mrpTotal() ? ` · ${STUDENT ? 'student' : 'offer'} price ${moneyExact(listTotal() / qty)} per kit` : ''}`);
    note($('#discOfferLabel'), mrpTotal() > listTotal() ? `You save ${moneyExact((mrpTotal() - listTotal()) / qty)} on each kit` : '');
    note($('#discCouponLabel'), couponOff() ? `${moneyExact(couponOff() / qty)} off each kit` : '');
    note($('#total').previousElementSibling, `${moneyExact(payTotal() / qty)} per kit`);
  }
  renderOffers();
  // the order changed after a code was applied (another quantity or offer): the discount is worked out again
  // (not while the offers are being picked under a coupon kept to some of them: it is asked again once one is picked)
  if (coupon && coupon.key !== orderKey() && !coupon.busy && !(PICKING && lockKeys())) applyCoupon(coupon.code, true);
  $('#saveAmt').textContent = saved;
  $('#payMrp').textContent = money(mrpTotal());
  // free (struck off) without a coupon; with one, both are charged and added to the total
  [['#feeDeliv', DELIVERY_FEE], ['#feeHandle', HANDLING_FEE]].forEach(([id, fee]) => {
    const dd = $(id).closest('dd');
    dd.closest('.co-waived').classList.toggle('is-charged', feesOn());
    dd.innerHTML = feesOn() ? `<b id="${id.slice(1)}">+${money(fee)}</b>` : `<s id="${id.slice(1)}">${money(fee)}</s>Free`;
  });
  $('#total').textContent = money(payTotal());
  $('#payAmt').textContent = money(payTotal());
  // outside India: say what will actually be charged
  $('#fxNote').textContent = chargeNote(payTotal());
  $('#fxNote').hidden = !isForeign() || isNepal(); // (Nepal: nothing is charged online, so there is no rupee charge to explain)
  $('#sumQty').textContent = PLAN.kit ? `${qty} item${qty > 1 ? 's' : ''}` : '1 plan';
  if (reviewing) fillReview();
  $('#qtyMinus').disabled = qty <= 1 || !!PACK;
  $('#qtyPlus').disabled = qty >= maxQty();
  $('#qtyBtnN').textContent = qty;
  $('#qtyBtn').disabled = maxQty() <= 1 || !!PACK; // the student offer fixes the kits: nothing to choose
}
$('#qtyMinus').addEventListener('click', () => {
  qty = Math.max(1, qty - 1);
  renderTotals();
});
$('#qtyPlus').addEventListener('click', () => {
  qty = Math.min(maxQty(), qty + 1);
  renderTotals();
});
// the quantity can also be typed (bulk orders): digits only, 1–MAX_QTY
{
  const box = $('#qty');
  box.addEventListener('input', () => {
    const digits = box.value.replace(/\D/g, '').slice(0, 3);
    if (digits !== box.value) box.value = digits;
    const n = parseInt(digits, 10);
    if (!n) return; // still typing: leave the totals until there is a number
    qty = Math.min(maxQty(), Math.max(1, n));
    if (String(qty) !== digits) box.value = qty;
    const caret = box.value.length;
    renderTotals();
    box.setSelectionRange(caret, caret);
  });
  box.addEventListener('blur', renderTotals); // empty or 0 → back to the current quantity
  box.addEventListener('focus', () => box.select());
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      box.blur();
    }
  });
}
renderTotals();
// Nepal: a visitor whose prices are in NPR (the server places them in Nepal) fills in the same checkout as everyone,
// but no payment is taken online. The form is adapted to a Nepal address (applyNepal, further down), and on the last
// step the details are sent to the Nepal office instead of opening Razorpay; the page then shows the offices to
// contact (#npGate — showNepalDone). To preview: /checkout?cc=NP
// (a function declaration, not a const: renderTotals and the field rules above call it while the script is still starting)
function isNepal() {
  return currencyCode() === 'NPR';
}
// (applyNepal uses parts of the form that are set up further down, so it runs once the whole script has)
function nepalSoon() {
  setTimeout(applyNepal, 0);
}
nepalSoon(); // the currency is already known when another page of this visit asked for it
initCurrency(() => (applyKitPrices(), renderTotals(), nepalSoon())); // repaint once the visitor's currency (and country) is known

/* ---------- coupons (order summary) ---------- */
// The server says what a code takes off this order; the same code is sent with the order and priced there again.
async function applyCoupon(code, quiet = false, again = false) {
  const note = $('#cpMsg');
  const say = (text, kind = '') => {
    note.textContent = text;
    note.className = `cp-msg ${kind ? 'is-' + kind : ''}`;
  };
  code = String(code || '').trim().toUpperCase();
  if (!code) return say('Enter a coupon code or number.', 'bad');
  const key = orderKey();
  if (coupon) coupon.busy = true;
  $('#cpApply').disabled = true;
  try {
    const r = await fetch('/api/coupons/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, plan: PLAN_KEY, qty, student: STUDENT, phone: $('#cPhone')?.value || '', ...(PACK ? { pack: PACK.key } : {}) }) });
    const d = await r.json().catch(() => ({}));
    if (key !== orderKey()) {
      if (coupon) coupon.busy = false;
      return; // the order changed meanwhile: renderTotals (below) asks again
    }
    // A code kept to some offers (the server names them: d.packs): the order is made that offer by itself — whatever
    // else was in it goes — and the code is asked again for the new order. (Student offers only; with nothing
    // chosen yet the student route opens.)
    const only = !again && CHOOSER && (STUDENT || CHOOSING) && Array.isArray(d.packs) ? d.packs.filter((k) => PACKS[k] && !PACKS[k].hidden) : [];
    if (only.length) {
      const kept = CART.filter((k) => only.includes(k));
      const next = kept.length ? kept : [only[0]];
      if (!PACK || next.length !== CART.length) {
        const before = PACK && !PICKING ? { cart: CART, pack: PACK, qty } : null;
        const names = only.map((k) => PACKS[k].name).join(', ');
        const wasPicking = PICKING || CHOOSING;
        CART = next;
        PACK = cartPack(CART);
        qty = PACK.kits;
        if (wasPicking) { // the offers page (or the category cards) was showing: on to the details, as Continue there does
          STUDENT = true;
          PICKING = false;
          CHOOSING = false;
          document.body.classList.remove('is-choosing');
          history.replaceState(null, '', routeUrl());
          applyRoute();
          setStep(PICK_FIRST && !stDone ? 0 : step > 0 ? step : stDone ? 1 : 0);
        }
        await applyCoupon(code, quiet, true);
        if (coupon?.packs) say(`${coupon.code} works only on ${names}, so your order is now the ${PACK.name}.`, 'ok');
        else if (before) { // the code did not work on that offer either: the order is as it was
          CART = before.cart;
          PACK = before.pack;
          qty = before.qty;
        }
        return;
      }
    }
    if (!r.ok || !d.discount) {
      coupon = null;
      say(quiet ? `Coupon ${code} was removed: ${d.error || 'it cannot be used on this order.'}` : d.error || `Could not check this coupon${r.ok ? '' : ` (error ${r.status})`}. Please try again.`, 'bad');
    } else {
      coupon = { code: d.code, discount: d.discount, ticket: !!d.ticket, fees: d.fees > 0, pay: d.pay || null, packs: CHOOSER && STUDENT && Array.isArray(d.packs) ? d.packs.filter((k) => PACKS[k] && !PACKS[k].hidden) : null, each: Number(d.each) || 0, kitMrp: Number(d.kitMrp) || 0, key };
      $('#cpInput').value = '';
      say(''); // the applied row itself says what is saved
    }
  } catch {
    if (coupon) coupon.busy = false;
    if (!quiet) say('Could not check this coupon. Check your connection and try again.', 'bad');
    else coupon = null;
  } finally {
    $('#cpApply').disabled = false;
    renderTotals();
  }
}
// Offers under the coupon box (the coupon codes shown on the site — see coupon-offers.js), as shopping apps list
// them: each says what it saves on this order, with an Apply button. The applied one is ticked; one the order is too
// small for says how much more is needed. Drawn again whenever the order changes (renderTotals).
function renderOffers() {
  const box = $('#cpOffers');
  if (!box) return;
  // (a code kept to offers that are not on the page is left out)
  const items = (offers?.items || []).filter((o) => !o.packs?.length || !STUDENT || o.packs.some((k) => PACKS[k] && !PACKS[k].hidden));
  if (!items.length) return void (box.hidden = true);
  const amount = listTotal();
  const applied = couponOff() ? coupon.code : '';
  box.hidden = false;
  // what is in the order, for the saving: the offers picked, or the kits at their price while none is
  const cart = CART.length ? CART.map((k) => ({ key: k, price: PACKS[k].price, kits: PACKS[k].kits })) : PLAN.kit ? [{ key: '', price: amount, kits: qty }] : [];
  const each = amount / (cart.reduce((n, c) => n + (c.kits || 1), 0) || 1); // what one kit costs before a code
  $('#cpoList').innerHTML = rankOffers(items, amount, cart)
    .map((o) => {
      const on = o.code === applied;
      const only = o.packs?.length ? `Only on ${o.packs.map((k) => PACKS[k]?.name).filter(Boolean).join(', ')}` : '';
      const lacks = only && !cart.some((c) => o.packs.includes(c.key)); // none of its packs is in this order
      // (a code's amount comes off each kit: "₹2,149 per kit, from ₹5,000")
      const perKit = Math.min(o.type === 'percent' ? Math.floor((each * o.value) / 100) : Number(o.value) || 0, o.max || Infinity);
      const what = PLAN.kit
        ? `${moneyExact(Math.max(1, each - perKit))} per kit, from ${moneyExact(each)}`
        : o.type === 'percent' ? `${o.value}% off${o.max ? `, up to ${money(o.max)}` : ''}` : `Flat ${money(o.value)} off`;
      const terms = [o.note || '', lacks ? '' : only, o.pay ? payNeed(o.pay) : '', what, o.fees && PLAN.kit && offers.fee ? `${money(offers.fee)} delivery and handling apply` : '', o.once ? 'One use per customer' : '', offerEnds(o)].filter(Boolean).join(' · ');
      const head = on ? `You save ${money(couponOff())}` : o.saving ? (o.pay ? `Save ${money(o.saving)} · ${payTitle(o.pay)}` : `Save ${money(o.saving)} on this order`) : lacks ? only : `Add ${money(o.min - amount)} more to use this`;
      const swaps = lacks && CHOOSER && STUDENT; // Apply puts its offer in the order (see applyCoupon)
      const shut = applied && !on; // one coupon to an order: with one applied, the others wait until it is removed
      const act = on
        ? '<span class="cpo-on"><svg aria-hidden="true"><use href="#c-check" /></svg>Applied</span>'
        : (o.saving || swaps) && !shut
          ? `<button type="button" class="cpo-apply" data-code="${escOffer(o.code)}"${offerBusy ? ' disabled' : ''} aria-label="Apply ${escOffer(o.code)}">${offerBusy === o.code ? 'Applying…' : 'Apply'}</button>`
          : '';
      return `<li class="cpo-it${on ? ' is-on' : (o.saving || swaps) && !shut ? '' : ' is-no'}">
        <span class="cpo-code${o.pay ? ' is-pay' : ''}">${o.pay ? payIcon(o.pay) : ''}${escOffer(o.code)}</span>
        <span class="cpo-txt"><b>${escOffer(shut ? what : head)}</b><small>${escOffer(shut ? `Remove ${applied} to use this offer` : terms)}</small></span>
        ${act}
      </li>`;
    })
    .join('');
}
$('#cpoList')?.addEventListener('click', async (e) => {
  const b = e.target.closest('.cpo-apply');
  if (!b || offerBusy) return;
  offerBusy = b.dataset.code;
  renderOffers();
  try {
    await applyCoupon(offerBusy);
  } finally {
    offerBusy = '';
    renderOffers();
    if (couponOff()) $('#cpRemove')?.focus({ preventScroll: true }); // (the list was drawn again: focus goes to the applied row)
  }
});
loadOffers().then((d) => {
  offers = d;
  renderOffers();
});
// an offer's Apply on the home page opens this page with its code (/checkout?plan=kit-single&coupon=CODE): applied at once
{
  const code = (new URLSearchParams(location.search).get('coupon') || '').trim().slice(0, 30);
  if (code) applyCoupon(code);
}
$('#cpApply').addEventListener('click', () => applyCoupon($('#cpInput').value));
$('#cpInput').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault(); // (not the form's own submit, which is "Pay")
  applyCoupon($('#cpInput').value);
});
$('#cpInput').addEventListener('input', () => {
  $('#cpMsg').textContent = '';
});
$('#cpRemove').addEventListener('click', () => {
  coupon = null;
  $('#cpMsg').textContent = '';
  renderTotals();
});

/* ---------- student verification step (student route only) ---------- */
{
  // School / college name: as the student types, suggest matching schools, colleges and universities in India
  // (our own list from OpenStreetMap, searched on our server — /api/institutions; the free Photon map search only if
  // ours cannot be reached). The list is a help only — any name can still be typed.
  {
    const box = $('#stInst');
    const list = $('#stSuggest');
    let request = 0;
    let active = -1;
    const close = () => {
      list.hidden = true;
      list.replaceChildren();
      active = -1;
      box.setAttribute('aria-expanded', 'false');
      box.removeAttribute('aria-activedescendant');
    };
    // a line in the list that is not a choice: "Searching…", or that the search is not answering
    const note = (text) => {
      const li = document.createElement('li');
      li.className = 'is-note';
      li.textContent = text;
      list.replaceChildren(li);
      active = -1;
      list.hidden = false;
      box.setAttribute('aria-expanded', 'true');
      box.removeAttribute('aria-activedescendant');
    };
    const options = () => [...list.querySelectorAll('[role="option"]')];
    const setActive = (i) => {
      const items = options();
      if (!items.length) return;
      active = (i + items.length) % items.length;
      items.forEach((li, j) => li.setAttribute('aria-selected', String(j === active)));
      items[active].scrollIntoView({ block: 'nearest' });
      box.setAttribute('aria-activedescendant', items[active].id);
    };
    const choose = (li) => {
      if (!li?.dataset.value) return; // (a note, not a choice)
      box.value = li.dataset.value.slice(0, 120);
      close();
      check('stInst');
    };
    // a name that says it is a place of study: a word like school / college / vidyalaya, or a known short form
    // (IIT, NIT, ZPHS, KV, JNV, DAV…). Map data also holds stray labels ("V", "Block 2", a person's name): only
    // names that pass this are listed
    const EDU = /school|college|universit|institut|academy|acadamy|vidyal|vidya|vidhya|shala|shaala|mandir|polytechnic|convent|gurukul|campus|pathshala|madrasa|madarsa|madrassa|seminary|montessori|kindergarten|nursery|pre-?school|play ?school|kidz?\b|educat|learning|studies|\b(iit|iiit|nit|iim|iiser|aiims|bits|iti|kv|jnv|dav|zphs|zpps|zp|mpps|mpups|ups|gps|gms|ghs|gss|gsss|gmss|ghss|hss|shs|sss|cbse|icse|puc|pu|vhse)\b|kendriya|navodaya|high\b|higher sec|secondary|primary|matric|junior|degree|engineering|polytech|faculty/i;
    const NOT_EDU = /hospital|clinic|nursing home|dispensary|pharmacy|medical cent|dept\b|department|office|hostel|quarters|canteen|mess\b|temple|mosque|church|bank\b|atm\b|police|bus stop|parking|playground|stadium|gate\b|hotel|restaurant|shop|store|market|apartment|residency/i;
    // answers already fetched, by what was typed: going back over a letter shows them at once
    const cache = new Map();
    let shown = 0; // the newest search whose answer is on screen
    const words = (text) => text.toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (value, text) => words(text).every((w) => value.toLowerCase().includes(w));
    const toRows = (data) => {
      const seen = new Set();
      const rows = [];
      for (const f of data.features || []) {
        const p = f.properties || {};
        if (p.countrycode !== 'IN' || !p.name) continue;
        // the map data has a few wrongly labelled places (a hospital, an office…): leave those out
        const letters = (p.name.match(/\p{L}/gu) || []).length;
        if (letters < 3 || !EDU.test(p.name)) continue;
        if (NOT_EDU.test(p.name) && !/school|college|universit|institut|academy|vidyal/i.test(p.name)) continue;
        // "district" in this data is a neighbourhood (Vasanthapura, Sector 40…): the town is the city, else the county
        const town = p.city || p.county || p.district || '';
        const place = [p.district !== town && p.district, town, p.state].filter(Boolean).join(', ');
        const key = `${p.name}|${place}`.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ name: p.name, place, value: town ? `${p.name}, ${town}` : p.name });
        if (rows.length === 8) break;
      }
      return rows;
    };
    const render = (rows) => {
      // textContent only — names come from an outside service
      list.replaceChildren(...rows.map((r, i) => {
        const li = document.createElement('li');
        li.id = `stSuggest-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', 'false');
        li.dataset.value = r.value;
        const b = document.createElement('b');
        b.textContent = r.name;
        const small = document.createElement('small');
        small.textContent = r.place;
        li.append(b, small);
        return li;
      }));
      active = -1;
      list.hidden = false;
      box.setAttribute('aria-expanded', 'true');
      box.removeAttribute('aria-activedescendant');
    };
    // show an answer: the one for exactly what is typed as it is; an earlier one (the student kept typing while it
    // was on its way) only with the names that still fit, so the list fills in while typing instead of waiting
    const show = (mine, text, rows) => {
      if (document.activeElement !== box || mine < shown) return;
      const now = box.value.trim();
      if (!now) return;
      if (now.toLowerCase() === text.toLowerCase()) {
        shown = mine;
        return rows.length ? render(rows) : note('No match found. Please type the full name of your school or college.');
      }
      const still = rows.filter((r) => fits(r.value, now));
      if (still.length) {
        shown = mine;
        render(still);
      }
    };
    // one request per text: a search already on its way ("St" then "St ") is shared, not sent again
    const rowsFor = (text) => {
      const key = text.toLowerCase();
      if (!cache.has(key)) {
        const params = new URLSearchParams({ q: text, limit: '40', lang: 'en', bbox: '68,6.5,97.5,37.5' });
        for (const kind of ['school', 'college', 'university']) params.append('osm_tag', `amenity:${kind}`);
        // our own list first (on our server, no outside limits); the public map search only if ours can't be reached
        const rows = fetch(`/api/institutions?${new URLSearchParams({ q: text })}`, { signal: AbortSignal.timeout(6000) })
          .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`institutions ${res.status}`))))
          .then((data) => (Array.isArray(data.results) ? data.results : Promise.reject(new Error('institutions: no list'))))
          .catch(() =>
            fetch(`https://photon.komoot.io/api/?${params}`, { signal: AbortSignal.timeout(10000) })
              .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Photon ${res.status}`))))
              .then(toRows),
          );
        rows.catch(() => cache.delete(key)); // a failed search is tried again next time
        cache.set(key, rows);
      }
      return cache.get(key);
    };
    async function search(text) {
      const mine = ++request;
      try {
        show(mine, text, await rowsFor(text));
      } catch {
        // lookup unavailable or too slow: say so, and the student simply types the name
        if (mine === request && document.activeElement === box) note('The school list is not answering right now. Please type the full name.');
        else if (mine === request) close();
      }
    }
    box.addEventListener('input', () => {
      const text = box.value.trim();
      if (text.length < 1) {
        request++;
        shown = request;
        return close();
      }
      // earlier matches that no longer fit what is typed go at once, so a stale name can't be picked
      const items = options();
      const keep = items.filter((li) => fits(li.dataset.value, text));
      if (keep.length !== items.length) {
        items.forEach((li) => keep.includes(li) || li.remove());
        active = -1;
        items.forEach((li) => li.setAttribute('aria-selected', 'false'));
        box.removeAttribute('aria-activedescendant');
        if (!keep.length) close();
      }
      // a search for every letter, at once: while the student types on, each answer that arrives fills the list
      // with the names that still fit, so the list keeps up with the typing instead of waiting for a pause
      search(text);
    });
    box.addEventListener('keydown', (e) => {
      if (list.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(active + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        choose(options()[active]);
      } else if (e.key === 'Escape') {
        close();
      }
    });
    // mousedown (not click) so the choice lands before the box loses focus
    list.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      e.preventDefault();
      choose(li);
    });
    box.addEventListener('blur', () => {
      request++;
      close();
    });
  }

}

/* ---------- validation ---------- */
const form = $('#coForm');

// a person's or place's name: letters (any language), spaces, dots, apostrophes and hyphens — no digits or symbols
const NAME_OK = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
const hasLetters = (v, n = 1) => (v.match(/[\p{L}]/gu) || []).length >= n;
const rules = {
  cName: (v) => {
    const t = v.trim();
    if (t.length < 2) return 'Please enter your full name.';
    if (!NAME_OK.test(t)) return 'Use letters only — no numbers or symbols.';
    return hasLetters(t, 2) ? '' : 'Please enter your full name.';
  },
  cPhone: (v) => {
    const n = v.replace(/\D/g, '');
    const dial = document.getElementById('cDial').value;
    if (!n) return 'Please enter your mobile number.';
    if (/^(\d)\1+$/.test(n)) return 'Enter a real mobile number.';
    if (dial === '+91') {
      if (n.length !== 10) return 'Enter a 10-digit mobile number.';
      return /^[6-9]/.test(n) ? '' : 'Indian mobile numbers start with 6, 7, 8 or 9.';
    }
    // any other country: a plausible national number (E.164 allows up to 15 digits with the country code)
    return n.length >= 6 && n.length + dial.length - 1 <= 15 ? '' : 'Enter a valid mobile number for the selected country.';
  },
  cPin: (v) => (isNepal() ? (/^\d{5}$/.test(v.trim()) ? '' : 'Enter your 5-digit postal code.') : /^[1-9]\d{5}$/.test(v.trim()) ? '' : 'Enter a valid 6-digit Indian PIN code.'),
  cState: (v) => (v ? '' : isNepal() ? 'Please select your province.' : 'Please select your state.'),
  cDist: (v) => (v.trim().length >= 2 && hasLetters(v, 2) ? '' : 'Please enter your district.'),
  cTaluk: (v) => (v.trim().length >= 2 && hasLetters(v, 2) ? '' : isNepal() ? 'Please enter your municipality.' : 'Please enter your taluk.'),
  cArea: (v) => {
    if (document.getElementById('cArea').tagName === 'SELECT') return v ? '' : 'Please choose your area / post office.';
    return v.trim().length >= 2 && hasLetters(v, 2) ? '' : 'Please enter your area or post office.';
  },
  cAddr: (v) => {
    const t = v.trim();
    if (t.length < 5) return 'Please enter your house / flat no. and street.';
    return hasLetters(t, 3) ? '' : 'Please enter a complete address — house name or number, and street.';
  },
  // student verification
  sFirst: (v) => {
    const t = v.trim();
    if (t.length < 2) return 'Please enter your first name.';
    return NAME_OK.test(t) ? '' : 'Use letters only — no numbers or symbols.';
  },
  sLast: (v) => {
    const t = v.trim();
    if (t.length < 1) return 'Please enter your last name.';
    return NAME_OK.test(t) ? '' : 'Use letters only — no numbers or symbols.';
  },
  sPhone: (v) => {
    const n = v.replace(/\D/g, '');
    if (!n) return 'Please enter your mobile number.';
    if (n.length !== 10) return 'Enter a 10-digit mobile number.';
    if (/^(\d)\1+$/.test(n)) return 'Enter a real mobile number.';
    if (isNepal()) return /^9/.test(n) ? '' : 'Nepal mobile numbers start with 9.';
    return /^[6-9]/.test(n) ? '' : 'Indian mobile numbers start with 6, 7, 8 or 9.';
  },
  sLevel: (v) => (v ? '' : 'Please select your level of education.'),
  stInst: (v) => {
    const t = v.trim();
    if (t.length < 3) return 'Please enter your school or college name.';
    return hasLetters(t, 3) ? '' : 'Please enter the name of your school or college.';
  },
};
// A drop-down list drawn by the page (white, dark text) instead of the browser's own, which a computer in dark
// mode shows as a dark grey menu. `anchor` is a text box (the list filters as you type) or a button.
// anchor: the box the list belongs to (a button, or a text box that can also be typed in)
// arrow: an optional ▾ button beside a text box: it opens / closes the whole list
// tapping into a text box doesn't open the list by itself (on a phone it would cover the keyboard): typing shows the
// matching rows, and the arrow shows them all
function dropList(anchor, list, options, pick, current = () => '', arrow = null) {
  const typing = anchor.tagName === 'INPUT';
  let active = -1;
  const close = () => {
    list.hidden = true;
    active = -1;
    anchor.setAttribute('aria-expanded', 'false');
  };
  const open = (all = false) => {
    const q = typing && !all ? anchor.value.trim().toLowerCase() : '';
    const every = typeof options === 'function' ? options() : options; // a function: lists that change (state, area)
    let rows = q ? every.filter((o) => o.toLowerCase().startsWith(q)) : every;
    if (q && rows.length === 1 && rows[0].toLowerCase() === q) return close(); // typed in full ("23", "2012", "May"): nothing left to pick
    if (!rows.length) return close();
    list.replaceChildren(...rows.map((text) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(text === current()));
      li.dataset.value = text;
      li.textContent = text;
      return li;
    }));
    active = -1;
    list.hidden = false;
    anchor.setAttribute('aria-expanded', 'true');
    list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
    // a list that opens near the bottom of the screen is brought fully into view, so all of it can be reached
    requestAnimationFrame(() => {
      const over = list.getBoundingClientRect().bottom - (innerHeight - 12);
      if (over <= 0) return;
      if (lenis) lenis.scrollTo(scrollY + over, { duration: 0.35 });
      else window.scrollBy({ top: over, behavior: 'smooth' });
    });
  };
  const choose = (li) => {
    pick(li.dataset.value);
    close();
  };
  const move = (step) => {
    const items = [...list.children];
    if (!items.length) return;
    active = (active + step + items.length) % items.length;
    items.forEach((li, i) => li.classList.toggle('is-active', i === active));
    items[active].scrollIntoView({ block: 'nearest' });
  };
  if (typing) {
    anchor.addEventListener('input', () => open());
    if (arrow) {
      arrow.addEventListener('mousedown', (e) => e.preventDefault()); // keeps the keyboard where it is
      arrow.addEventListener('click', () => (list.hidden ? open(true) : close()));
    } else {
      anchor.addEventListener('focus', () => open());
      anchor.addEventListener('click', () => open());
    }
  } else {
    anchor.addEventListener('click', () => (list.hidden ? open() : close()));
  }
  // a tap anywhere outside the box and its list closes the list (phones don't always move focus on a tap)
  document.addEventListener('pointerdown', (e) => {
    if (!list.hidden && !list.contains(e.target) && !anchor.contains(e.target) && !arrow?.contains(e.target)) close();
  });
  anchor.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) open();
      move(e.key === 'ArrowDown' ? 1 : -1);
    } else if (e.key === 'Enter' && !list.hidden && active >= 0) {
      e.preventDefault();
      choose(list.children[active]);
    } else if (e.key === 'Escape') {
      close();
    }
  });
  // mousedown keeps the focus in the box; the pick itself is on click, which every phone browser sends for a tap
  // (and never for a finger that scrolls the list)
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li');
    if (li) choose(li);
  });
  anchor.addEventListener('blur', () => setTimeout(() => document.activeElement !== anchor && close(), 150));
}
// Level of education: the real <select> stays in the page (hidden) and holds the value; the button and list set it
{
  const select = $('#sLevel');
  const btn = $('#sLevelBtn');
  const options = [...select.options].filter((o) => o.value).map((o) => o.value);
  dropList(btn, $('#sLevelList'), options, (value) => {
    select.value = value;
    btn.querySelector('span').textContent = value;
    btn.classList.add('has-value');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, () => select.value);
}
// Qty: 1 ▾ — a list of quantities, as shopping apps have it (1 to 10; bulk orders can still be more)
dropList($('#qtyBtn'), $('#qtyList'), () => Array.from({ length: Math.min(10, maxQty()) }, (_, i) => String(i + 1)), (value) => {
  qty = Math.min(maxQty(), Math.max(1, +value));
  renderTotals();
  queueDraft({ target: $('#qtyBtn'), type: 'change' }); // saved with the rest of the draft, as the − / + buttons do
}, () => String(qty));
// phones, review step: "View price details" in the bar at the bottom scrolls to the order pass
$('#viewPrice').addEventListener('click', () => { setBill(true); scrollToEl(document.querySelector('.co-sum-card')); });
// State, area and post office: the real <select> stays (hidden) and holds the value; a button opens the same black
// list as the student details. The script fills and sets these selects in many places, so the button follows the
// select: its options, its value (even when set in code) and whether it is switched off.
function blackSelect(sel) {
  // never twice: a select that already has its button keeps the one it has
  if (sel.closest('.bs-combo')) return;
  const wrap = Object.assign(document.createElement('div'), { className: 'sv-combo bs-combo' });
  sel.before(wrap);
  const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'sv-select bs-btn', id: `${sel.id}Btn` });
  btn.setAttribute('role', 'combobox');
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>';
  const list = Object.assign(document.createElement('ul'), { className: 'st-suggest', id: `${sel.id}List`, hidden: true });
  list.setAttribute('role', 'listbox');
  btn.setAttribute('aria-controls', list.id);
  wrap.append(sel, btn, list);
  sel.classList.add('bs-native');
  sel.tabIndex = -1;
  sel.setAttribute('aria-hidden', 'true');
  sel._btn = btn;
  const label = document.querySelector(`label[for="${sel.id}"]`);
  if (label) label.htmlFor = btn.id;
  const sync = () => {
    const chosen = sel.selectedOptions[0];
    btn.querySelector('span').textContent = chosen?.textContent || sel.options[0]?.textContent || '';
    btn.classList.toggle('has-value', !!sel.value);
    btn.disabled = sel.disabled;
  };
  // value set in code (sel.value = …) doesn't send any event: catch it here
  const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(sel, 'value', { configurable: true, get() { return native.get.call(this); }, set(v) { native.set.call(this, v); sync(); } });
  new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  sel.addEventListener('change', sync);
  sync();
  dropList(btn, list, () => [...sel.options].filter((o) => o.value).map((o) => o.textContent), (text) => {
    const i = [...sel.options].findIndex((o) => o.value && o.textContent === text);
    if (i < 0) return;
    sel.selectedIndex = i;
    sync();
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }, () => sel.selectedOptions[0]?.value ? sel.selectedOptions[0].textContent : '');
}
['cState', 'cArea', 'pinOffice'].forEach((id) => blackSelect(document.getElementById(id)));
function check(id, show = true) {
  const el = document.getElementById(id);
  const msg = rules[id](el.value);
  const field = el.closest('.co-field');
  if (show) {
    field.classList.toggle('is-bad', !!msg);
    field.classList.toggle('is-ok', !msg);
    field.querySelector('.co-err').textContent = msg;
    el.setAttribute('aria-invalid', String(!!msg));
  }
  return !msg;
}
Object.keys(rules).forEach((id) => {
  const el = document.getElementById(id);
  el.addEventListener('blur', () => el.value && check(id));
  el.addEventListener('input', () => el.closest('.co-field').classList.contains('is-bad') && check(id));
  el.addEventListener('change', () => el.tagName === 'SELECT' && check(id));
});
// country code picker: show the chosen code, adjust the number hint and re-check
{
  const dial = document.getElementById('cDial');
  const show = document.getElementById('cDialShow');
  const ph = document.getElementById('cPhone');
  const sync = () => {
    show.textContent = dial.value;
    const india = dial.value === '+91';
    ph.placeholder = india ? '10-digit mobile number' : 'Mobile number';
    ph.maxLength = india ? 10 : 14;
    if (ph.value) check('cPhone');
  };
  dial.addEventListener('change', sync);
  sync();
}
// names: numbers and symbols cannot be typed
['sFirst', 'sLast', 'cName'].forEach((id) =>
  document.getElementById(id).addEventListener('input', (e) => {
    const clean = e.target.value.replace(/[^\p{L}\p{M} .'’-]/gu, '').replace(/\s{2,}/g, ' ');
    if (clean !== e.target.value) e.target.value = clean;
  })
);
// Student step: the name and mobile number are remembered in this browser tab (sessionStorage: gone when the tab is
// closed, so nothing is left behind on a shared computer). They are still there after a reload or coming back to the
// page, and the delivery step starts filled with them (setStep).
const CONTACT_KEY = 'x3-student-contact';
{
  const boxes = { first: $('#sFirst'), last: $('#sLast'), phone: $('#sPhone') };
  try {
    const saved = JSON.parse(sessionStorage.getItem(CONTACT_KEY) || '{}');
    for (const [k, el] of Object.entries(boxes)) {
      const v = typeof saved[k] === 'string' ? (k === 'phone' ? saved[k].replace(/\D/g, '') : saved[k]).slice(0, el.maxLength) : '';
      if (v && !el.value) el.value = v;
    }
  } catch {}
  const remember = () => {
    try {
      sessionStorage.setItem(CONTACT_KEY, JSON.stringify(Object.fromEntries(Object.entries(boxes).map(([k, el]) => [k, el.value.trim()]))));
    } catch {} // storage switched off (some private windows): the details are simply not remembered
  };
  Object.values(boxes).forEach((el) => ['input', 'change'].forEach((type) => el.addEventListener(type, remember)));
}
// digits only for phone & PIN
$('#sPhone').addEventListener('input', (e) => (e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10)));
['cPhone', 'cPin'].forEach((id) =>
  document.getElementById(id).addEventListener('input', (e) => {
    const max = id === 'cPin' ? (isNepal() ? 5 : 6) : document.getElementById('cDial').value === '+91' ? 10 : 14;
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, max);
  })
);

/* ---------- place order ---------- */
const placeBtn = $('#placeBtn');
const msg = $('#coMsg');
// a message on the review step is brought into view (it sits in the page, not in the pay bar at the bottom)
new MutationObserver(() => {
  if (reviewing && msg.textContent.trim()) scrollToEl(msg, { center: true });
}).observe(msg, { childList: true, characterData: true, subtree: true });

let paying = false; // Razorpay window is open
let currentRzp = null;
let currentRzpOrder = null;

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the payment window. Check your connection and try again.'));
    document.head.appendChild(s);
  });
}
async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong. Please try again.');
  return d;
}
const setBusy = (on) => {
  placeBtn.classList.toggle('is-loading', on);
  placeBtn.disabled = on;
};
const fail = (text) => {
  msg.className = 'co-msg is-error';
  msg.textContent = text;
};
function cancelledPayment(reason = 'cancelled') {
  paying = false;
  setBusy(false);
  if (currentRzpOrder) api('/api/orders/payment-failed', { razorpayOrderId: currentRzpOrder, reason }).catch(() => {});
  // the window closing does not prove that no money moved: a UPI payment can still be approved in the customer's app
  fail('Payment not completed. If money has left your account, please do not pay again — your order will be confirmed on WhatsApp within a few minutes. If not, tap “Pay” to try again.');
}

/* ---------- step 2: review everything before paying ---------- */
const formData = () => {
  const d = Object.fromEntries(new FormData(form));
  d.phone = String(d.phone || '').replace(/\D/g, '');
  d.dial = d.dial || '+91';
  return d;
};
// One write-only token per checkout form. The draft itself is not kept in the browser (only the student's name and
// mobile number are, for this tab: CONTACT_KEY).
const draftToken = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
let draftRevision = 0;
let latestSnapshot = '';
let savedRevision = 0;
let draftTimer;
let retryDelay = 1500;
let detailsTouched = false;
const pendingDraftSaves = new Set();

// DPDP Act: what is typed reaches the server before the order only once an adult has ticked the consent box on the
// order summary (then an unpaid order can still be followed up). Unticking it, or anyone under 18, deletes the draft.
let draftSent = false;
const draftAllowed = () => !!document.getElementById('dpAgree')?.checked;
function dropDraft() {
  latestSnapshot = '';
  savedRevision = 0;
  if (!draftSent) return;
  draftSent = false;
  fetch('/api/checkout-drafts', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: draftToken, consent: false }) }).catch(() => {});
}
$('#dpAgree').addEventListener('change', () => saveDraft());

async function saveDraft() {
  clearTimeout(draftTimer);
  if (orderDone || !detailsTouched) return;
  if (!draftAllowed()) return dropDraft();
  const snapshot = JSON.stringify({ customer: formData(), qty, plan: PLAN_KEY, ...(STUDENT ? { student: studentDetails() } : {}) });
  if (latestSnapshot !== snapshot) {
    latestSnapshot = snapshot;
    draftRevision++;
    retryDelay = 1500;
  }
  if (savedRevision === draftRevision || pendingDraftSaves.has(draftRevision)) return;
  const revision = draftRevision;
  pendingDraftSaves.add(revision);
  draftSent = true; // even a save whose answer is lost may have been stored: unticking then still deletes it
  try {
    const response = await fetch('/api/checkout-drafts', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: draftToken, revision, consent: true, ...JSON.parse(snapshot) }),
    });
    if (!response.ok) throw new Error('Draft save failed');
    savedRevision = Math.max(savedRevision, revision);
  } catch {
    if (revision === draftRevision && savedRevision < revision && !orderDone) {
      clearTimeout(draftTimer);
      draftTimer = setTimeout(saveDraft, retryDelay);
      retryDelay = Math.min(60000, retryDelay * 2);
    }
  } finally {
    pendingDraftSaves.delete(revision);
  }
}

function queueDraft(event) {
  if (!event.target.closest('#fsStudent, #fsDelivery, #fsDetails') && !detailsTouched) return;
  if (!detailsTouched || event.type === 'change') {
    detailsTouched = true;
    return saveDraft();
  }
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft, 650);
}
form.addEventListener('input', queueDraft);
form.addEventListener('change', queueDraft);
form.addEventListener('focusout', (event) => {
  if (event.target.matches('input, select')) saveDraft();
});
for (const button of [$('#qtyMinus'), $('#qtyPlus')]) button.addEventListener('click', queueDraft);
$('#qty').addEventListener('input', queueDraft);
window.addEventListener('pagehide', saveDraft);
window.addEventListener('online', saveDraft);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveDraft();
});

// Orders arrive within 15 days: the date shown is today + 15, written the way shopping apps do ("Fri, 19 Dec")
const DELIVERY_DAYS = 15;
function deliveryDate(from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + DELIVERY_DAYS);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
// The order summary's item card for a student offer order: each offer is its own line (a pack is one item, not
// "11 kits") with its own − quantity +, and the total of the order stands on the right under them.
const LINE_MAX = 10; // of one offer in one order
function renderLines() {
  const box = $('#osLines');
  if (PACK && !CART.length) CART = PACK.key.split(',').filter((k) => PACKS[k]);
  const lines = PACK ? [...cartCount(CART)] : [];
  box.hidden = !lines.length;
  $('.os-item').classList.toggle('has-lines', lines.length > 0);
  if (!lines.length) return void (box.innerHTML = '');
  const what = (o) => (o.parents && o.students ? splitText(o) || 'Student kits + parent kits' : o.students ? 'X3 Card · X3 Passport · X3 Badge' : 'X3 Card');
  box.innerHTML = lines.map(([k, n]) => [PACKS[k], n]).map(([o, n]) => `<div class="os-line">
      <span class="sto-pic" data-s="${stackCount(o)}" aria-hidden="true">${kitsHtml(o)}</span>
      <span class="os-line-txt"><b>${o.name}</b><small>${splitText(o) || `${o.note} · ${what(o)}`}</small></span>
      <span class="os-line-qty" role="group" aria-label="Quantity of ${o.name}">
        <button type="button" data-line="${o.key}" data-by="-1" aria-label="One less ${o.name}"${n <= 1 && lines.length < 2 ? ' disabled' : ''}>−</button>
        <b>${n}</b>
        <button type="button" data-line="${o.key}" data-by="1" aria-label="One more ${o.name}"${n >= LINE_MAX ? ' disabled' : ''}>+</button>
      </span>
      <span class="os-line-amt"><strong>${money(o.price * n)}</strong>${wasHtml(o.was * n, o.price * n)}</span>
    </div>`).join('')
    + `<div class="os-line is-total">
      <span class="os-line-txt"><b>Total</b><small>${kitsText(PACK)}</small></span>
      <span class="os-line-amt"><strong>${money(payTotal())}</strong>${wasHtml(mrpTotal(), payTotal())}</span>
    </div>`;
}
// − and + on a line: one less or one more of that offer (− on the last one takes the offer out, unless it is the
// only thing in the order)
$('#osLines').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-line]');
  if (!btn || btn.disabled || placeBtn.disabled) return;
  const key = btn.dataset.line;
  if (btn.dataset.by === '1') CART.splice(CART.lastIndexOf(key) + 1, 0, key);
  else CART.splice(CART.lastIndexOf(key), 1);
  PACK = cartPack(CART);
  qty = PACK.kits;
  renderTotals();
});
function fillReview() {
  const d = formData();
  $('#rvName').textContent = d.name;
  // textContent only — never inject typed text as HTML
  const addr = $('#rvAddr');
  addr.replaceChildren();
  [d.address, [d.area, d.taluk].filter(Boolean).join(', '), `${d.district}, ${d.state}`, `PIN ${d.pin}`].forEach((line, i) => {
    if (i) addr.append(document.createElement('br'));
    addr.append(line);
  });
  $('#rvPin').textContent = `${d.district} · ${d.pin}`;
  $('#rvEta').textContent = deliveryDate();
  $('#rvPhone').textContent = d.dial === '+91' ? `+91 ${d.phone.slice(0, 5)} ${d.phone.slice(5)}` : `${d.dial} ${d.phone}`;
  $('#rvQty').textContent = qty;
  $('#rvMrp').textContent = money(mrpTotal());
  $('#rvTotal').textContent = money(payTotal());
  $('#payLabel').textContent = isNepal() ? 'Submit my details' : `Pay ${money(payTotal())} securely`;
}
let step = 0;
let checkedPin = '';
let checkingDelivery = false;
// Others: 1 delivery PIN → 2 details → 3 review. Students: 1 student verification → 2 details (PIN included) → 3 review.
let PIN_STEP = 0;
let STEP_FIELDS = [];
let STEP_COPY = [];
const pinRow = $('#cPin').closest('.co-row');
const pinHome = { parent: pinRow.parentNode, next: pinRow.nextSibling }; // where the PIN field lives on the non-student route
// Sets the page up for the chosen route. Called when the page opens and every time an offer card is picked.
function applyRoute() {
  queueMicrotask(syncCart); // the cart bar shows only on the offers page
  PIN_STEP = STUDENT ? 1 : 0;
  STEP_FIELDS = STUDENT
    ? [['sFirst', 'sLast', 'sPhone', 'sLevel', 'stInst'], ['cPin', 'cName', 'cPhone', 'cAddr', 'cState', 'cDist', 'cTaluk', 'cArea']]
    : [['cPin'], ['cName', 'cPhone', 'cAddr', 'cState', 'cDist', 'cTaluk', 'cArea']];
  STEP_COPY = [
    STUDENT
      ? { title: 'Student Verification', lead: 'Confirm your student details to continue with your order.', button: 'Continue', trust: '' }
      : { title: 'Check delivery', lead: 'Where should we deliver your order?', button: 'Check delivery', trust: '' },
    { title: 'Your delivery details', lead: STUDENT ? '' : 'Your contact and delivery details are saved as you fill them in, even if you leave before paying.', button: 'Review my order', trust: 'Your number is used only for updates about this order.' },
  ];
  document.body.classList.toggle('is-student', STUDENT);
  $('#stepDelivery b').textContent = STUDENT ? 'Student Details' : 'Delivery';
  $('#stepDetails b').textContent = STUDENT ? 'Delivery Details' : 'Your Details';
  // students type the PIN code on the details step: its field moves to the top of that card (and back again)
  if (STUDENT) $('#fsDetails').prepend(pinRow);
  else pinHome.parent.insertBefore(pinRow, pinHome.next);
  ['sFirst', 'sLast', 'sPhone', 'sLevel', 'stInst'].forEach((id) => document.getElementById(id).toggleAttribute('required', STUDENT));
  // the student offers page shows on its own; the offer picked there is named above the delivery details
  document.body.classList.toggle('is-picking', PICKING);
  $('#pkPage').hidden = !PICKING;
  $('#pkChosen').hidden = !PACK || step !== 1;
  // which offer card is picked
  if (CHOOSER) {
    const picked = CHOOSING ? null : STUDENT ? $('#pickStudent') : $('#pickOther');
    document.querySelectorAll('.of-opt').forEach((card) => {
      card.classList.toggle('is-picked', card === picked);
      card.setAttribute('aria-checked', String(card === picked));
    });
    $('#ofPickHint').hidden = !CHOOSING;
    // the picked card's form opens right under it: with the student offer open, the non-student card goes below the form
    // and the picked card itself moves into the form card, so the offer and its fields are one card
    const stu = $('#pickStudent'), other = $('#pickOther');
    if (CHOOSING) $('#ofOpts').append(stu, other);
    else if (STUDENT) { $('#ofInForm').append(stu); $('#ofAfterOpts').append(other); }
    else { $('#ofOpts').append(stu); $('#ofInForm').append(other); }
    $('#ofInForm').hidden = ONE_OFFER || CHOOSING || step > 0;
    $('#ofAfter').hidden = true; // (it held the "For Others" card under the student form: that card no longer shows)
  }
}
// "Delivering outside India?" sits at the end, under the button, on the step that asks for the PIN (n = -1: review)
function placeAbroad(n) {
  const abroad = $('.co-abroad');
  $('.co-final').append(abroad);
  abroad.hidden = n < 0 || !STEP_FIELDS[n]?.includes('cPin');
}
applyRoute();
placeAbroad(0); // the page can open straight on a step (offer chosen on the home page) before any step change
// Both routes: a step already completed can be opened again from the row of steps at the top (1 while on 2, 1 or 2 while on 3)
['stepDelivery', 'stepDetails'].forEach((id, i) => {
  const li = document.getElementById(id);
  const go = () => !orderDone && !paying && !placeBtn.disabled && i < step && setStep(i);
  li.addEventListener('click', go);
  li.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && li.classList.contains('is-link') && (e.preventDefault(), go()));
});
// Desktop review step: the order pass on the right starts level with the "Deliver to" card on the left
// (not with the "Order Summary" heading above it).
// where the pay block goes: under the order pass on desktop (as a pay card of its own), the bar at the bottom of the
// screen on phones, and under the form on the other steps
const DESK = matchMedia('(min-width: 900.02px)');
function placeFinal() {
  const final = document.querySelector('.co-final');
  if (!reviewing) $('#coForm').append(final);
  else (DESK.matches ? $('.co-summary') : $('#coGrid')).append(final);
}
DESK.addEventListener('change', placeFinal);
// Bill details folds away (like a food-delivery app's bill): "To pay" always shows, the lines open on tap. Open from
// the start on a computer, where there is room; folded on a phone.
function setBill(open) {
  $('#billBtn').setAttribute('aria-expanded', String(open));
  document.querySelector('.co-sum-card').classList.toggle('is-bill-open', open);
}
setBill(DESK.matches);
$('#billBtn').addEventListener('click', () => setBill($('#billBtn').getAttribute('aria-expanded') !== 'true'));
// the "You're saving ₹… on this order" banner opens the review page, where it motivates (not under the bill)
$('#coReview').prepend(document.querySelector('.co-save'));
// phones, review step: the page ends exactly where the pay bar at the bottom begins (its real height, not a guess)
new ResizeObserver(([e]) => document.documentElement.style.setProperty('--paybar-h', `${Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? e.target.offsetHeight)}px`)).observe(document.querySelector('.co-final'));
// phones, review step: Price details (without the "Order pass" header, the kit row and the barcode) is a card of its
// own right under the items, instead of the order pass further down the page; desktop keeps the order pass
var priceWrap = null;
function placePrice() {
  const card = document.querySelector('.co-sum-card');
  if (!card) return;
  const inline = reviewing && !DESK.matches;
  if (inline) {
    if (!priceWrap) {
      priceWrap = document.createElement('div');
      priceWrap.className = 'os-card os-price';
    }
    document.querySelector('#coReview .os-item')?.after(priceWrap);
    priceWrap.append(card);
  } else if (card.parentElement !== $('.co-summary')) {
    $('.co-summary').prepend(card);
    priceWrap?.remove();
  }
  $('#coGrid').classList.toggle('has-price-in', inline);
}
DESK.addEventListener('change', placePrice);
function alignPass() {
  const side = document.querySelector('.co-summary');
  const pass = side.querySelector('.co-sum-card');
  side.style.marginTop = '';
  pass?.style.setProperty('--grow', '0px');
  if (!reviewing || !matchMedia('(min-width: 900.02px)').matches) return;
  const card = document.querySelector('.os-addr');
  const gap = card.getBoundingClientRect().top - side.getBoundingClientRect().top;
  if (gap > 0) side.style.marginTop = `${Math.round(gap)}px`;
  // (it no longer grows to match the left column: the pay card now sits under it)
}
new ResizeObserver(() => requestAnimationFrame(alignPass)).observe($('#coReview'));
addEventListener('resize', alignPass);
document.fonts?.ready.then(alignPass);
// phones, review step: the secure-payment note (shown in the pay card on a desktop) sits just above the terms line
const trustPhone = document.createElement('p');
trustPhone.className = 'co-trust-m';
trustPhone.hidden = true;
trustPhone.innerHTML = '<svg aria-hidden="true"><use href="#c-shield" /></svg><span>Pay securely with UPI, cards or net banking via Razorpay. Your payment is verified before the order is confirmed.</span>';
let stepped = false; // the first setStep is the page opening: no scrolling then
function setStep(n) {
  step = n;
  setTimeout(saveDraft, 0); // moving on: what has been filled in so far is saved (nothing is sent before a box is touched)
  const review = n === STEP_FIELDS.length;
  reviewing = review;
  document.body.classList.toggle('is-reviewing', review);
  $('#fsDelivery').hidden = STUDENT || n !== 0;
  $('#fsStudent').hidden = !STUDENT || n !== 0;
  $('#fsDetails').hidden = n !== 1;
  $('#addressPin').textContent = `Delivery PIN ${checkedPin}`;
  $('#coEdit').hidden = review;
  $('#coReview').hidden = !review;
  form.classList.toggle('is-review', review);
  // review step: the "To pay" block is a wide card under both columns; on the other steps it is under the form
  placeFinal();
  placePrice();
  // …and the "← Back" link comes out of that card, to sit on its own just after it
  if (review) $('#coGrid').append($('#backToEdit'));
  else document.querySelector('.co-final .co-trust').before($('#backToEdit'));
  placeAbroad(review ? -1 : n);
  // on the review step the pay bar is only for paying: messages (a failed payment, a missing tick) show in the
  // page, under the confirm box; on the other steps they stay under the button
  if (review) dpSync();
  if (review) $('#agreeErr').after(msg);
  else $('#placeBtn').after(msg);
  // the terms line closes the review page (after the order pass and the pay card); on the other steps it goes home
  if (review) $('#coGrid').append(trustPhone, $('.co-legal'));
  else $('#coReview').append($('.co-legal'));
  trustPhone.hidden = !review;
  // the order pass (kit, quantity, price details) is shown on the review step only — checkout.css
  $('#coGrid').classList.toggle('is-review', review);
  ['stepDelivery', 'stepDetails', 'stepReview'].forEach((id, i) => {
    const li = document.getElementById(id);
    li.classList.toggle('is-on', i <= n);
    li.classList.toggle('is-now', i === n);
    if (i === n) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
    // finished steps are links back to that step
    {
      const link = i < n;
      li.classList.toggle('is-link', link);
      if (link) {
        li.setAttribute('role', 'button');
        li.tabIndex = 0;
        li.title = `Go back to ${li.querySelector('b').textContent.toLowerCase()}`;
      } else {
        li.removeAttribute('role');
        li.removeAttribute('tabindex');
        li.removeAttribute('title');
      }
    }
  });
  const back = $('#backToEdit');
  back.hidden = true; // no in-page Back link on any step: the step row and the phone's Back button go back
  back.textContent = ['', STUDENT ? '← Back to student details' : '← Back to delivery', STUDENT ? '← Back to delivery details' : '← Back to your details'][n];
  if (review) {
    $('#trustText').textContent = isNepal() ? 'No payment is taken online for Nepal. Our Nepal office will confirm your order, the price and delivery with you.' : 'Pay securely with UPI, cards or net banking via Razorpay. Your payment is verified before the order is confirmed.';
    fillReview();
    alignPass();
  } else {
    const copy = STEP_COPY[n];
    $('#edTitle').textContent = copy.title;
    $('#edLead').textContent = copy.lead;
    $('#edLead').hidden = !copy.lead;
    $('#payLabel').textContent = !STUDENT && n === 0 && checkedPin ? 'Next' : copy.button;
    // student route: the details step starts with the name and mobile number given on the student step. A box is
    // filled when it is empty or still holds what was filled in here before (so a name corrected on the student step
    // follows through), never over something the visitor typed into it.
    if (STUDENT && n === 1) {
      const fill = (el, value) => {
        if (value && (!el.value.trim() || el.value === el.dataset.filled)) el.value = el.dataset.filled = value;
      };
      fill($('#cName'), `${$('#sFirst').value.trim()} ${$('#sLast').value.trim()}`.trim());
      if ($('#cDial').value === (isNepal() ? '+977' : '+91') && check('sPhone', false)) fill($('#cPhone'), studentPhone());
    }
    $('#trustText').textContent = copy.trust;
  }
  $('#trustText').parentElement.hidden = !$('#trustText').textContent;
  msg.textContent = '';
  msg.className = 'co-msg';
  // the offer cards stay above the first step only; from the next step on the page is the form alone
  if (CHOOSER) {
    $('#ofChoose').hidden = ONE_OFFER || n > 0;
    $('#ofAfter').hidden = n > 0 || CHOOSING || !STUDENT;
    $('#ofInForm').hidden = n > 0 || CHOOSING;
  }
  $('#pkChosen').hidden = !PACK || n !== 1;
  if (!CHOOSER || stepped) toFormTop();
  stepped = true;
  (review ? $('#coReview') : document.getElementById(STEP_FIELDS[n][0])).focus({ preventScroll: true });
}
// The Back button at the top of every order page: one page back each time — an earlier step, the student offers, the
// student details, the two category cards, and from those out of the checkout (after asking).
function goBack() {
  if (orderDone || paying || placeBtn.disabled) return;
  if (PICK_FIRST && STUDENT && !CHOOSING) {
    // opened on the offers: delivery details → student details → the offers → out of the checkout
    if (PICKING) return askLeave(cameFrom() || '/#pricing');
    return step > 0 ? setStep(step - 1) : openPacks();
  }
  if (CHOOSER && PICKING) return closePacks();
  if (CHOOSER && STUDENT && step === 1) return openPacks();
  if (step > 0) return setStep(step - 1);
  if (CHOOSER && !CHOOSING && !ONE_OFFER) return closeOffer();
  askLeave(cameFrom() || '/#pricing');
}
$('#goBack').addEventListener('click', goBack);
$('#changePin').addEventListener('click', () => setStep(0));
$('#backToEdit').addEventListener('click', () => setStep(step - 1));
$('#editDetails').addEventListener('click', () => setStep(1));

// ---------- Data & consent (DPDP Act, 2023) ----------
// The order summary says what the details are used for and asks for consent with a box that starts unticked.
// The server checks it again.
const CONSENT_NOTICE = SB ? 'sheru-checkout-2026-12-16' : 'checkout-2026-12-14'; // the notice shown (no date of birth, no age question; the Sheru route adds the card's name and photo)
const dpAgree = $('#dpAgree');
function dpSync() {
  $('#dpWhat').textContent = (STUDENT ? 'your name, mobile number and address, and the student’s name and school or college' : 'your name, mobile number and address') + (SB ? ', and the name and photo for your Sheru Bhai Club Card' : '');
}
// returns the box to fix, or null when everything is in order
function dpCheck() {
  const agreed = dpAgree.checked;
  dpAgree.closest('.dp-check').classList.toggle('is-bad', !agreed);
  $('#agreeErr').textContent = agreed ? '' : 'Please tick the consent box to continue.';
  return agreed ? null : dpAgree;
}
const dpData = () => ({ agreed: dpAgree.checked, notice: CONSENT_NOTICE });
dpAgree.addEventListener('change', () => {
  if (!dpAgree.checked) return;
  dpAgree.closest('.dp-check').classList.remove('is-bad');
  $('#agreeErr').textContent = '';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (placeBtn.disabled) return;
  msg.textContent = '';
  msg.className = 'co-msg';
  for (let n = 0; n <= Math.min(step, STEP_FIELDS.length - 1); n++) {
    const invalid = STEP_FIELDS[n].filter((id) => !check(id));
    if (invalid.length) {
      if (step !== n) setStep(n);
      { const el = document.getElementById({ sLevel: 'sLevelBtn' }[invalid[0]] || invalid[0]); (el._btn || el).focus(); }
      return; // the red fields and their own messages say what to fix: no extra line under the button
    }
    if (n === PIN_STEP && checkedPin !== $('#cPin').value) {
      if (step !== PIN_STEP) setStep(PIN_STEP);
      if (!checkingDelivery) await lookupPin($('#cPin').value);
      return; // Let the customer read the result before continuing.
    }
  }
  if (step === 1) {
    detailsTouched = true;
    saveDraft();
  }
  if (STUDENT && step === 0) stDone = true;
  // a student picks an offer once the student details are in: the offers page comes before the delivery details
  if (STUDENT && CHOOSER && !PACK) return openPacks();
  if (step < STEP_FIELDS.length) return setStep(step + 1);
  {
    const fix = dpCheck();
    if (fix) {
      fix.scrollIntoView({ behavior: 'smooth', block: 'center' });
      fix.focus({ preventScroll: true });
      return;
    }
  }

  const data = formData();
  setBusy(true);

  // Nepal: no payment online. The details go to the Nepal office and the page says how to reach it.
  if (isNepal()) {
    try {
      const student = STUDENT ? studentDetails() : undefined;
      const sent = await api('/api/nepal-enquiries', { qty, plan: PLAN_KEY, customer: data, consent: dpData(), draftToken, ...(student ? { student } : {}), ...(PACK ? { pack: PACK.key } : {}) });
      showNepalDone(data, sent.ref);
    } catch (err) {
      fail(err instanceof TypeError ? 'Couldn’t send your details. Check your connection and try again.' : err.message);
    }
    return setBusy(false);
  }

  // 1) the server validates, prices the order and creates the Razorpay order
  let start;
  try {
    const student = STUDENT ? studentDetails() : undefined;
    start = await api('/api/orders/create', { qty, plan: PLAN_KEY, customer: data, consent: dpData(), draftToken, ...(student ? { student } : {}), ...(PACK ? { pack: PACK.key } : {}), ...(couponOff() ? { coupon: coupon.code } : {}), ...(SB ? { source: 'sheru-bhai' } : {}) });
  } catch (err) {
    setBusy(false);
    return fail(err.message);
  }
  const fullPhone = (data.dial || '+91') + data.phone;
  const { dial: _dial, ...rest } = data;
  // the Sheru Bhai Club Card is made out to the student on the student route, otherwise to the buyer
  const st = STUDENT ? studentDetails() : null;
  const cardName = st ? `${st.firstName} ${st.lastName}`.trim() : data.name;
  const base = { qty, item: PLAN.kit ? 'YaticorpX3' : `${PLAN.name} plan`, ...(PACK ? { offerName: PACK.name.replace(/\bX3\s+/g, '') } : {}), customer: { ...rest, phone: fullPhone }, cardName };

  // payments not configured on the server (test setup): the order is saved straight away
  if (!start.payment) {
    setBusy(false);
    return showDone({ ...base, id: start.orderId, total: start.amount, paid: false, cardToken: start.cardToken });
  }

  // 2) Razorpay window
  try {
    await loadRazorpay();
  } catch (err) {
    setBusy(false);
    return fail(err.message);
  }
  currentRzpOrder = start.payment.razorpayOrderId;
  const rzp = new window.Razorpay({
    key: start.payment.keyId,
    order_id: start.payment.razorpayOrderId,
    amount: start.payment.amountPaise,
    currency: 'INR',
    name: 'Yaticorp X3',
    description: itemText(qty),
    image: `${location.origin}/favicon.png`,
    // use the details already entered here, so Razorpay skips its own "contact details" step
    // and opens straight on the payment methods (UPI, cards, net banking)
    prefill: { name: data.name, contact: (data.dial || '+91') + data.phone },
    readonly: { name: true, contact: true },
    hidden: { email: true, contact: true },
    notes: { customer: data.name, mobile: (data.dial || '+91') + data.phone },
    theme: { color: '#2350d8' },
    // a bank or UPI offer: only that way of paying is shown (the server says which; it checks the payment afterwards)
    ...payOnly(start.payment.only),
    handler: async (resp) => {
      // 3) the server verifies the signature and only then creates the order ID
      paying = false;
      try {
        const v = await api('/api/orders/verify', resp);
        showDone({ ...base, id: v.orderId, paymentId: v.paymentId, total: v.amount, paid: true, cardToken: v.cardToken });
      } catch {
        fail(`Payment received but we couldn't confirm it yet. Please contact Yaticorp X3 support with payment ID ${resp.razorpay_payment_id}.`);
      } finally {
        setBusy(false);
      }
    },
    modal: { ondismiss: () => cancelledPayment('cancelled') },
  });
  rzp.on('payment.failed', (r) => {
    msg.className = 'co-msg is-error';
    msg.textContent = `Payment failed: ${r?.error?.description || 'please try another method.'}`;
  });
  currentRzp = rzp;
  paying = true;
  rzp.open();
});


// "Please fix the highlighted fields." goes away as soon as nothing is highlighted any more — it used to stay
// under the button until the next press, even after every field had been corrected
const FIX_TEXT = 'Please fix the highlighted fields.';
const clearFixed = () => {
  if (msg.textContent !== FIX_TEXT) return;
  const fields = STEP_FIELDS[Math.min(step, STEP_FIELDS.length - 1)];
  // fields that are filled in are re-checked, so a correction made by picking from a list or by autofill counts too
  fields.forEach((id) => document.getElementById(id).closest('.co-field').classList.contains('is-bad') && check(id));
  if (fields.some((id) => document.getElementById(id).closest('.co-field').classList.contains('is-bad'))) return;
  msg.textContent = '';
  msg.className = 'co-msg';
};
['input', 'change', 'focusout'].forEach((type) => form.addEventListener(type, () => setTimeout(clearFixed, 0)));

const firstName = (o) => String(o.customer?.name || '').trim().split(/\s+/)[0] || 'there';

function showDone(order, opts = {}) {
  orderDone = true;
  $('#goBack').hidden = true; // the order is placed: nothing to go back to
  $('#ofChoose').hidden = true;
  $('#ofAfter').hidden = true;
  $('#ofInForm').hidden = true;
  $('#coGrid').hidden = true;
  $('#coDone').hidden = false;
  document.querySelector('.co-backlink')?.setAttribute('hidden', '');
  $('#stepDone').classList.add('is-on');
  document.querySelectorAll('.co-steps li').forEach((li) => {
    li.classList.add('is-on');
    li.classList.toggle('is-now', li.id === 'stepDone');
    if (li.id === 'stepDone') li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  });
  $('#doneId').textContent = '#' + order.id;
  $('#doneId').dataset.id = order.id;
  // what was bought, as the cart named it: "Yaticorp X3 Duo Pack", "Yaticorp X3 Student Kit + Parent Kit"
  $('#doneItems').textContent = order.item && order.item !== 'YaticorpX3' ? `${order.item} · lifetime` : order.offerName ? `Yaticorp X3 ${order.offerName}` : `Yaticorp X3 × ${order.qty}`;
  if (SB) $('#doneItems').textContent += ' + Sheru Bhai Club Card';
  $('#doneTotal').textContent = inr(order.total) + (isForeign() ? ` (≈ ${money(order.total)})` : ''); // what was charged, in rupees
  const c = order.customer;
  $('#doneAddr').textContent = [c.address, c.area, c.district, `${c.state} ${c.pin}`].map((x) => String(x || '').replace(/[\s,]+$/, '').trim()).filter(Boolean).join(', ');
  if (order.paid) {
    $('#doneKicker').textContent = 'Payment successful';
    $('#doneTitle').textContent = 'Congratulations!';
    $('#doneText').textContent = `Thank you, ${firstName(order)}! Your Yaticorp X3 is booked.`;
    $('#donePay').textContent = order.paymentId || '—';
  } else {
    $('#doneKicker').textContent = 'Order placed';
    $('#doneTitle').textContent = 'Thank you!';
    $('#doneText').textContent = `Thank you, ${firstName(order)}! Your Yaticorp X3 order is placed.`;
    $('#donePayRow').hidden = true;
    document.querySelector('#doneTotal').previousElementSibling.textContent = 'Total';
  }
  $('#doneTrack').href = `/track?q=${encodeURIComponent(order.id)}`;
  clubCardStart(order); // the free Sheru Bhai Club Card: name + photo, then the card to download and share
  scrollToTop();
  document.title = `Order ${order.id} confirmed — Yaticorp X3`;
  if (!opts.restore) {
    // keep the success screen until "Back to home" (survives refresh); the address now points at the order
    try {
      sessionStorage.setItem('x3-last-order', JSON.stringify(order));
      sessionStorage.removeItem(CONTACT_KEY);
    } catch {}
    history.replaceState({ done: true }, '', `${location.pathname}?order=${encodeURIComponent(order.id)}`);
    celebrate();
  }
}

$('#doneCopy').addEventListener('click', async () => {
  const id = '#' + ($('#doneId').dataset.id || $('#doneId').textContent.replace(/^#/, ''));
  try {
    await navigator.clipboard.writeText(id);
    $('#doneCopy').textContent = 'Copied ✓';
  } catch {
    $('#doneCopy').textContent = id;
  }
  setTimeout(() => ($('#doneCopy').textContent = 'Copy'), 1800);
});

/* ---------- confetti ---------- */
function celebrate() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#confetti');
  const ctx = cv.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = (cv.width = innerWidth * dpr);
  const H = (cv.height = innerHeight * dpr);
  cv.style.display = 'block';
  const colors = ['#2453e6', '#3a6cff', '#7b4dff', '#8fb0ff', '#3cbfae', '#16a34a', '#ffffff'];
  const parts = [];
  const burst = (x, dir, n) => {
    for (let i = 0; i < n; i++) {
      const a = (-Math.PI / 2) + dir * (Math.random() * 0.9 + 0.1);
      const v = (9 + Math.random() * 11) * dpr;
      parts.push({
        x,
        y: H * 0.95,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 4 * dpr,
        w: (6 + Math.random() * 6) * dpr,
        h: (3 + Math.random() * 4) * dpr,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.3,
        c: colors[(Math.random() * colors.length) | 0],
        round: Math.random() < 0.3,
      });
    }
  };
  burst(0, 1, 110);
  burst(W, -1, 110);
  // a gentle rain from the top too
  for (let i = 0; i < 90; i++)
    parts.push({ x: Math.random() * W, y: -Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 2 * dpr, vy: (2 + Math.random() * 3) * dpr, w: 7 * dpr, h: 4 * dpr, r: Math.random() * 3, vr: (Math.random() - 0.5) * 0.25, c: colors[(Math.random() * colors.length) | 0], round: Math.random() < 0.3 });
  const t0 = performance.now();
  const step = (now) => {
    const t = now - t0;
    ctx.clearRect(0, 0, W, H);
    for (const p of parts) {
      p.vy += 0.32 * dpr;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 3200) / 1000);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      if (p.round) {
        ctx.beginPath();
        ctx.arc(0, 0, p.h, 0, Math.PI * 2);
        ctx.fill();
      } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (t < 4300) requestAnimationFrame(step);
    else {
      ctx.clearRect(0, 0, W, H);
      cv.style.display = 'none';
    }
  };
  requestAnimationFrame(step);
}

/* ---------- leaving the checkout: confirm first ---------- */
let orderDone = false;
let allowLeave = false;
let pendingDest = SB ? SB_HOME : '/#pricing';
const leaveDlg = $('#leaveDlg');
function askLeave(dest) {
  // the order is done, or nothing has been filled in yet: nothing to lose, so leave straight away.
  // Otherwise ask ("Cancel checkout?") first.
  if (orderDone || !typedDetails()) {
    allowLeave = true;
    window.location.href = dest;
    return;
  }
  pendingDest = dest;
  if (!leaveDlg.open) leaveDlg.showModal();
  $('#leaveStay').focus();
}
// The page the visitor came from, when it is this site or one of its product domains (aibadge.yaticorp.com, …):
// Back returns there. Anything else (a search result, an ad) goes to the pricing section instead.
function cameFrom() {
  try {
    const from = new URL(document.referrer);
    // (not the checkout itself — after a reload or a link from one checkout address to another, "back" would only
    // open this page again)
    if (from.origin === location.origin && from.pathname.replace(/\.html$/, '') === location.pathname.replace(/\.html$/, '')) return '';
    return from.origin === location.origin || from.hostname.endsWith('.yaticorp.com') ? from.href : '';
  } catch {
    return '';
  }
}
// header back arrow + logo
['#coLogo', '#coBack'].forEach((sel) =>
  $(sel).addEventListener('click', (e) => {
    e.preventDefault();
    askLeave(e.currentTarget.getAttribute('href'));
  })
);
$('#leaveStay').addEventListener('click', () => leaveDlg.close());
$('#leaveX').addEventListener('click', () => leaveDlg.close());
$('#leaveGo').addEventListener('click', () => {
  saveDraft();
  allowLeave = true;
  window.location.href = pendingDest;
});
leaveDlg.addEventListener('click', (e) => {
  if (e.target === leaveDlg) leaveDlg.close(); // click outside = stay
});
// browser / phone Back button: keep one extra history entry so Back lands here first
history.pushState({ checkout: true }, '', location.href);
window.addEventListener('popstate', () => {
  if (paying) {
    history.pushState({ checkout: true }, '', location.href);
    try {
      currentRzp?.close();
    } catch {}
    cancelledPayment('cancelled');
    return;
  }
  if (orderDone) {
    window.location.replace(SB ? SB_HOME : '/');
    return;
  }
  if (allowLeave) {
    history.back();
    return;
  }
  // the address keeps the chosen offer (Back would otherwise bring back the address the page first opened with)
  history.pushState({ checkout: true }, '', CHOOSER && !CHOOSING ? routeUrl() : location.href);
  // Back goes one page at a time: offers → student details, delivery details → offers, a later step → the one before
  if (PICK_FIRST && STUDENT && !CHOOSING && !leaveDlg.open && !PICKING) return step > 0 ? setStep(step - 1) : openPacks(); // (opened on the offers: see goBack)
  if (CHOOSER && !leaveDlg.open && PICKING && !PICK_FIRST) return closePacks();
  if (CHOOSER && !leaveDlg.open && STUDENT && step === 1) return openPacks();
  if (step > 0 && !leaveDlg.open) return setStep(step - 1);
  askLeave(cameFrom() || (SB ? SB_HOME : '/#pricing'));
});
// closing / refreshing the tab with details typed in
const FORM_FIELDS = () => [...document.querySelectorAll('#coForm input:not([type=checkbox]), #coForm select')];
const startValues = new Map(FORM_FIELDS().map((el) => [el, el.value.trim()]));
// only what the visitor entered counts — the country code and quantity already hold a value on a fresh page
function typedDetails() {
  return FORM_FIELDS().some((el) => el.value.trim() !== (startValues.get(el) ?? ''));
}
window.addEventListener('beforeunload', (e) => {
  if (orderDone || allowLeave || window.__checkoutReload) return;
  if (!typedDetails()) return;
  e.preventDefault();
  e.returnValue = '';
});

/* ---------- Delivery area and address lookup ---------- */
const pin = $('#cPin');
const area = $('#cArea');
const locationButton = $('#useLocation');
let networkFallback = false;
function setLocationMode(useNetwork) {
  networkFallback = useNetwork;
  const label = useNetwork ? 'Find my approximate area using my IP address' : 'Use my current location';
  locationButton.title = label;
  locationButton.setAttribute('aria-label', label);
}
let deliveryRequest = 0;
let offices = [];

function deliveryStatus(text, kind = '') {
  $('#pinHint').replaceChildren(text);
  $('#pinHint').className = `co-hint ${kind ? 'is-' + kind : ''}`;
  $('#pinState').className = `co-pinstate ${checkingDelivery ? 'is-loading' : kind ? 'is-' + kind : ''}`;
  if (!STUDENT) $('#payLabel').textContent = checkedPin ? 'Next' : checkingDelivery ? 'Checking delivery…' : 'Check delivery';
  else if (step === PIN_STEP) $('#payLabel').textContent = checkingDelivery ? 'Checking delivery…' : 'Review my order';
  placeBtn.disabled = checkingDelivery;
}

// Area / post office is normally a list filled from the PIN lookup. When that lookup is unavailable the list
// is swapped for a plain text box (same id and name), so the customer can type the area and still order.
const areaSelect = area;
let areaText = null;
function manualArea(on) {
  const current = document.getElementById('cArea');
  if (on && current === areaSelect) {
    if (!areaText) {
      areaText = Object.assign(document.createElement('input'), { id: 'cArea', name: 'area', type: 'text', maxLength: 80, required: true, placeholder: 'Area, village or post office' });
      areaText.setAttribute('autocomplete', 'address-level3');
      areaText.addEventListener('blur', () => areaText.value && check('cArea'));
      areaText.addEventListener('input', () => areaText.closest('.co-field').classList.contains('is-bad') && check('cArea'));
    }
    areaText.value = '';
    areaSelect.replaceWith(areaText);
  } else if (!on && current !== areaSelect) {
    current.closest('.co-field').classList.remove('is-bad', 'is-ok');
    current.closest('.co-field').querySelector('.co-err').textContent = '';
    current.replaceWith(areaSelect);
  }
}
// The postal lookup is down or too slow: accept the PIN and let the customer fill in the address by hand. A second
// source (OpenStreetMap, through Photon) is asked for the state and taluk so there is less to type.
async function manualDelivery(code, request) {
  let place = null;
  try {
    const params = new URLSearchParams({ q: code, limit: '5', lang: 'en', bbox: '68,6.5,97.5,37.5' });
    const data = await fetchDeliveryData(`https://photon.komoot.io/api/?${params}`, 6000);
    place = (data.features || []).map((f) => f.properties || {}).find((p) => p.countrycode === 'IN' && p.osm_value === 'postcode' && p.name === code) || null;
  } catch {}
  if (request !== deliveryRequest) return;
  checkingDelivery = false;
  checkedPin = code;
  offices = [];
  manualArea(true);
  $('#talukList').replaceChildren();
  for (const field of $('#autoFill').querySelectorAll('input, select')) field.disabled = false;
  $('#autoFill').classList.add('is-open');
  if (place?.state) {
    const state = $('#cState');
    if (![...state.options].some((option) => option.value === place.state)) state.add(new Option(place.state));
    state.value = place.state;
    $('#cTaluk').value = String(place.county || '').replace(/\s+(taluk|taluka|tehsil|mandal)$/i, '');
  }
  deliveryStatus(place?.state ? 'PIN accepted. Please fill in your district and area below.' : 'PIN accepted. Please fill in your state, district, taluk and area below.', 'ok');
  saveDraft();
}

function resetDelivery() {
  deliveryRequest++;
  manualArea(false);
  checkedPin = '';
  checkingDelivery = false;
  offices = [];
  $('#pinMatches').hidden = true;
  setLocationMode(false);
  $('#autoFill').classList.remove('is-open');
  for (const id of ['cState', 'cDist', 'cTaluk', 'cArea']) {
    const field = document.getElementById(id);
    field.value = '';
    field.disabled = true;
  }
}

function fillOffice(office) {
  const state = $('#cState');
  if (![...state.options].some((option) => option.value === office.State)) state.add(new Option(office.State));
  state.value = office.State;
  $('#cDist').value = office.District;
  $('#cTaluk').value = office.Block && office.Block !== 'NA' ? office.Block : office.Division || '';
}

area.addEventListener('change', () => {
  const office = offices.find((entry) => entry.Name.trim() === area.value);
  if (office) fillOffice(office);
});

async function fetchDeliveryData(url, wait = 9000) {
  const response = await fetch(url, { signal: AbortSignal.timeout(wait) });
  if (!response.ok) throw new Error('Lookup unavailable');
  return response.json();
}

// Post offices for a PIN, in the shape the postal service returns them. Two sources:
//  1. the live India Post lookup (api.postalpincode.in) — the freshest data, but the service is often down
//  2. the PIN directory shipped with the site (public/pin/<first 3 digits>.json) — always available
// Returns { offices, live }, or null when neither source knows the PIN (the address is then typed by hand).
let postalDown = false; // set once the live lookup fails, so later PINs don't wait for it again
async function findOffices(code) {
  if (!postalDown) {
    try {
      const data = await fetchDeliveryData(`https://api.postalpincode.in/pincode/${code}`, 2500);
      const result = data?.[0];
      if (!result || !['Success', 'Error'].includes(result.Status)) throw new Error('Lookup unavailable');
      return { live: true, offices: result.PostOffice || [] };
    } catch {
      postalDown = true;
    }
  }
  try {
    const book = await fetchDeliveryData(`/pin/${code.slice(0, 3)}.json`, 8000);
    const row = book?.[code];
    if (!row) return null;
    const [State, list] = row;
    return { live: false, offices: list.map(([Name, District, Block, delivers]) => ({ Name, Pincode: code, State, District, Block: Block || 'NA', Division: '', DeliveryStatus: delivers ? 'Delivery' : 'Non-Delivery' })) };
  } catch {
    return null;
  }
}

async function lookupPin(code, locality = '') {
  if (isNepal()) return nepalDelivery(code);
  resetDelivery();
  detailsTouched = true;
  saveDraft();
  const request = deliveryRequest;
  checkingDelivery = true;
  deliveryStatus('Checking postal delivery for this PIN…');
  const found = await findOffices(code);
  if (request !== deliveryRequest) return;
  // neither source knows this PIN: carry on with the address typed by hand instead of blocking the order
  if (!found) return manualDelivery(code, request);
  offices = found.offices.filter((office) =>
    String(office.Pincode) === code && office.Name?.trim() && office.State && office.District);
  const first = offices.find((office) => office.DeliveryStatus?.trim().toLowerCase() === 'delivery');
  checkingDelivery = false;
  if (!first) {
    deliveryStatus('Postal delivery is unavailable for this PIN. Check the number or try another delivery address.', 'bad');
    return;
  }
  checkedPin = code;
  const names = [...new Set(offices.map((office) => office.Name.trim()))];
  area.replaceChildren(new Option('Select your area', ''), ...names.map((name) => new Option(name)));
  area.value = names.find((name) => name.toLowerCase() === locality.toLowerCase()) || (names.length === 1 ? names[0] : '');
  fillOffice(offices.find((office) => office.Name.trim() === area.value) || first);
  $('#talukList').replaceChildren(...[...new Set(offices.map((office) => office.Block).filter((block) => block && block !== 'NA'))].map((block) => new Option(block)));
  for (const field of $('#autoFill').querySelectorAll('input, select')) field.disabled = false;
  $('#autoFill').classList.add('is-open');
  const badge = $('#deliveryBadge').content.cloneNode(true);
  badge.querySelector('b').textContent = `${first.District.trim()} · ${code}`;
  deliveryStatus(badge, 'ok');
  saveDraft();
}

pin.addEventListener('input', () => {
  if ((isNepal() ? /^\d{5}$/ : /^[1-9]\d{5}$/).test(pin.value)) return lookupPin(pin.value);
  resetDelivery();
  deliveryStatus(isNepal() ? 'Enter your five-digit postal code.' : 'Enter your six-digit delivery PIN code.');
});

/* ---------- Nepal: the same checkout with a Nepal address, and no payment at the end ---------- */
const NP_PROVINCES = ['Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim'];
// a Nepal postal code has no India Post lookup: it is accepted and the rest of the address is typed by hand
function nepalDelivery(code) {
  resetDelivery();
  detailsTouched = true;
  checkedPin = code;
  manualArea(true);
  $('#talukList').replaceChildren();
  for (const field of $('#autoFill').querySelectorAll('input, select')) field.disabled = false;
  $('#autoFill').classList.add('is-open');
  deliveryStatus('Postal code accepted. Please fill in your province, district, municipality and area below.', 'ok');
  saveDraft();
}
// turns the form into its Nepal version, once, when the visitor turns out to be in Nepal (isNepal)
let nepalOn = false;
function applyNepal() {
  if (nepalOn || !isNepal() || orderDone) return;
  nepalOn = true;
  $('.co-wrap').classList.add('is-nepal'); // checkout.css: hides what is only about paying online or delivering in India
  // found through the field's box, not label[for]: the State and Area dropdowns point their label at their button
  const label = (id, text) => {
    const el = document.getElementById(id)?.closest('.co-field')?.querySelector('label');
    if (el) el.textContent = text;
  };
  // postal code: five digits, typed by hand (no location button, no India Post lookup)
  label('cPin', 'Postal code');
  pin.maxLength = 5;
  pin.placeholder = '5-digit postal code';
  locationButton.style.display = 'none';
  // province, district, municipality, area
  label('cState', 'Province');
  $('#cState').replaceChildren(new Option('Select province', ''), ...NP_PROVINCES.map((name) => new Option(name)));
  label('cTaluk', 'Municipality');
  $('#cTaluk').placeholder = 'Municipality';
  label('cArea', 'Area / ward');
  // mobile numbers: Nepal's code, unless the visitor has already typed a number under another one
  document.querySelectorAll('.sv-phone-code').forEach((el) => (el.textContent = '+977'));
  const dial = $('#cDial');
  if (!$('#cPhone').value && dial.value === '+91') {
    dial.value = '+977';
    dial.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // a code typed before the country was known is read again as a Nepal postal code
  const typed = pin.value.replace(/\D/g, '').slice(0, 5);
  pin.value = typed;
  resetDelivery();
  if (/^\d{5}$/.test(typed)) nepalDelivery(typed);
  else deliveryStatus('Enter your five-digit postal code.');
  if (!$('#coReview')?.hidden && step >= STEP_FIELDS.length) fillReview(); // the button says "Submit my details"
}
// after the last step: the details are with the Nepal office. The form gives way to the offices to contact.
function showNepalDone(data, ref) {
  orderDone = true; // nothing more to save or go back to
  $('#npName').textContent = String(data.name || '').trim().split(/\s+/)[0] || 'there';
  $('#npRef').textContent = ref || '';
  $('#npRefRow').hidden = !ref;
  // the one-price kit (the home page's Buy now) shows that price alone; otherwise the student and regular prices
  document.querySelectorAll('#npGate [data-np]').forEach((el) => (el.hidden = (el.dataset.np === 'single') !== !!PLAN.single));
  $('#goBack').hidden = true;
  document.querySelector('.co-backlink')?.setAttribute('hidden', '');
  $('.co-wrap').classList.add('is-np');
  $('#npGate').hidden = false;
  scrollToTop();
  $('#npGate').focus({ preventScroll: true });
  document.title = 'Details submitted — Yaticorp X3';
}

locationButton.addEventListener('click', () => findDeliveryArea(networkFallback));

async function findDeliveryArea(useNetwork) {
  resetDelivery();
  const request = deliveryRequest;
  pin.value = '';
  const warn = (text) => {
    checkingDelivery = false;
    deliveryStatus(text, 'warn');
  };
  const params = new URLSearchParams({ localityLanguage: 'en' });
  checkingDelivery = true;
  if (!useNetwork) {
    const offerNetwork = (reason) => {
      setLocationMode(true);
      warn(`${reason} Tap the pin again to use your IP address, or enter your PIN code.`);
    };
    if (!navigator.geolocation) return offerNetwork('Device location is unavailable in this browser.');
    deliveryStatus('Finding your current location…');
    try {
      const position = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 12000, maximumAge: 60000 }));
      if (request !== deliveryRequest) return;
      params.set('latitude', position.coords.latitude);
      params.set('longitude', position.coords.longitude);
    } catch (error) {
      if (request !== deliveryRequest) return;
      if (error.code === 1) return offerNetwork('Location permission was declined.');
      if (error.code === 3) return offerNetwork('Your device took too long to find your location.');
      return offerNetwork('Your browser couldn’t get a device location.');
    }
  }
  deliveryStatus(useNetwork ? 'Looking up your approximate area…' : 'Finding the PIN for your location…');
  let location;
  try {
    location = await fetchDeliveryData(`https://api.bigdatacloud.net/data/reverse-geocode-client?${params}`);
  } catch {
    if (request !== deliveryRequest) return;
    return warn(useNetwork ? 'The network area lookup failed. Enter your delivery PIN or try again.' : 'Your device found your location, but the address lookup failed. Try again or enter your PIN.');
  }
  if (request !== deliveryRequest) return;
  if (location.countryCode !== 'IN') {
    if (!location.countryCode) return warn('The address lookup couldn’t identify your country. Enter your Indian delivery PIN.');
    if (useNetwork) return warn('Your internet connection appears to be outside India. Enter the PIN for your Indian delivery address.');
    checkingDelivery = false;
    return deliveryStatus('We deliver within India. Enter an Indian delivery PIN code.', 'bad');
  }
  const code = String(location.postcode || '').trim().replace(/^([1-9]\d{2})\s+(\d{3})$/, '$1$2');
  if (/^[1-9]\d{5}$/.test(code)) {
    pin.value = code;
    check('cPin');
    if (useNetwork) {
      const place = [location.locality || location.city, location.principalSubdivision].filter(Boolean).join(', ');
      checkingDelivery = false;
      deliveryStatus(`Suggested PIN ${code}${place ? ' near ' + place : ''}. If this matches your delivery address, select Check delivery. Otherwise, enter your PIN.`);
      return;
    }
    return lookupPin(code, location.locality);
  }
  const locality = (location.locality || location.city || '').trim();
  if (!locality || !location.principalSubdivision) return warn('The address lookup returned no PIN for your location. Enter your delivery PIN.');
  deliveryStatus(`Found ${locality}. Looking for matching post offices…`);
  const normalise = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');
  try {
    const result = await fetchDeliveryData(`https://api.postalpincode.in/postoffice/${encodeURIComponent(locality)}`);
    if (request !== deliveryRequest) return;
    const options = (result?.[0]?.PostOffice || []).filter((office) =>
      office.State && normalise(office.State) === normalise(location.principalSubdivision) &&
      office.Name && normalise(office.Name.split('(')[0]) === normalise(locality) &&
      /^[1-9]\d{5}$/.test(office.Pincode));
    if (!options.length) return warn(`Found ${locality}, but couldn’t match it to a delivery PIN. Enter your PIN to continue.`);
    $('#pinOffice').replaceChildren(new Option('Select your post office', ''),
      ...options.map((office) => {
        const option = new Option(`${office.Name} · ${office.District} · ${office.Pincode}`, office.Pincode);
        option.dataset.office = office.Name.trim();
        return option;
      }));
    $('#pinMatches').hidden = false;
    warn(useNetwork ? `Your network suggests ${locality}. Choose your delivery post office or enter your PIN.` : `Found ${locality}. Choose your post office below or enter your PIN.`);
  } catch {
    if (request === deliveryRequest) warn(`Found ${locality}, but the postal directory is unavailable. Try again or enter your PIN.`);
  }
}

$('#pinOffice').addEventListener('change', (event) => {
  const option = event.target.selectedOptions[0];
  if (!option?.value) return;
  pin.value = option.value;
  check('cPin');
  lookupPin(pin.value, option.dataset.office);
});

/* ---------- success screen: restore on refresh, "Back to home" clears it ---------- */
$('#doneHome').addEventListener('click', (e) => {
  e.preventDefault();
  try {
    sessionStorage.removeItem('x3-last-order');
  } catch {}
  window.location.replace('/');
});
{
  const id = new URLSearchParams(location.search).get('order');
  if (id) {
    let last = null;
    try {
      last = JSON.parse(sessionStorage.getItem('x3-last-order') || 'null');
    } catch {}
    if (last && last.id === id) showDone(last, { restore: true });
    else history.replaceState(null, '', location.pathname); // stale link: show a fresh checkout
  }
}

// student route: the page opens on the student verification step
if (STUDENT && !orderDone) setStep(0);

// everything is in place for the chosen offer: show the page (it stays hidden until now, so a refresh never flashes
// the default delivery form before the right one)
requestAnimationFrame(() => document.documentElement.classList.add('co-ready'));

/* ---------- 4-hour gift offer: "Order within 3:59:12 and get a Sheru Bhai Club Card" ---------- */
// The 4 hours start on the visitor's first visit (kept in this browser). When they run out the line goes away
// and does not start again. For now it is only a message; the order does not record the gift yet.
// "Order within 3:59:59 and get a free Sheru Bhai Club Card" (settings from Admin → Offer; see offer.js)
// the Sheru Bhai route: the card is part of the order, so no countdown — "Includes the Sheru Bhai Club Card"
if (SB) {
  document.querySelectorAll('[data-sb]').forEach((el) => { el.hidden = false; });
  document.querySelectorAll('.co-gift[data-gift]').forEach((el) => el.remove());
  document.querySelectorAll('.gift-note[data-gift]').forEach((el) => {
    el.removeAttribute('data-gift');
    el.hidden = false;
    el.querySelector('span').innerHTML = 'Includes the <strong>Sheru Bhai Club Card</strong>, printed and delivered with your kit';
  });
  ['#coLogo', '#coBack'].forEach((sel) => $(sel)?.setAttribute('href', SB_HOME));
  $('#coLogo')?.setAttribute('aria-label', 'Sheru Bhai');
  // their own card (blurred) as the second item's picture
  const mine = sbCard();
  if (mine) {
    renderClubCard({ name: mine.name, memberId: `SBC ${new Date().getFullYear()} ••••`, since: sbSince(), photo: mine.photo })
      .then((blob) => createImageBitmap(blob))
      .then((bmp) => {
        // a small picture only (the full card unlocks after payment)
        const cv = document.createElement('canvas');
        cv.width = 128;
        cv.height = 80;
        cv.getContext('2d').drawImage(bmp, 0, 0, 128, 80);
        const img = $('#sbItemImg');
        img.src = cv.toDataURL('image/jpeg', 0.8);
        img.classList.add('is-mine');
      })
      .catch(() => {});
  }
}
function sbSince() {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(-2)}`;
}
runGiftCountdown(document.querySelectorAll('[data-gift]'), document.querySelectorAll('.gift-clock'));


/* ---------- The offers page cart (like a food-delivery app) ----------
   Add to cart drops the offer into a bar at the bottom of the screen: a picture of the kits flies down into it, the
   bar's cart bumps, and the card's button turns into a − 1 + stepper. The bar shows what is in the cart and its total,
   with Checkout on to the delivery details. */
var CART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 3.5h2.6l2.3 11h10.8l2-7.5H6.6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /><circle cx="9" cy="19" r="1.6" /><circle cx="17" cy="19" r="1.6" /></svg>';
var cartBar = null; // (var: applyRoute may ask for the bar before this line has run)
function cartBarEl() {
  if (cartBar) return cartBar;
  cartBar = document.createElement('div');
  cartBar.className = 'sto-cartbar';
  cartBar.setAttribute('role', 'region');
  cartBar.setAttribute('aria-label', 'Your cart');
  cartBar.hidden = true;
  cartBar.innerHTML = `<div class="scb-up" hidden><button type="button" class="scb-up-main"></button><button type="button" class="scb-up-x" aria-label="Ignore this suggestion"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg></button></div><div class="scb-panel" id="scbPanel" hidden><p class="scb-ph">In your cart</p><ul class="scb-list"></ul></div>
    <button type="button" class="scb-open" aria-expanded="false" aria-controls="scbPanel">
      <span class="scb-ic"><img src="/kit-box-x3.jpg" alt="" width="88" height="88" /><b class="scb-n">0</b></span>
      <span class="scb-t"><b class="scb-items" aria-live="polite"></b><small class="scb-sum"></small></span>
      <svg class="scb-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <button type="button" class="scb-go">Checkout<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>`;
  cartBar.querySelector('.scb-go').addEventListener('click', () => { setCartOpen(false); pickPack(); });
  cartBar.querySelector('.scb-open').addEventListener('click', () => setCartOpen(cartBar.querySelector('.scb-panel').hidden));
  cartBar.querySelector('.scb-up-main').addEventListener('click', (e) => takeUpsell(e.currentTarget.querySelector('.scb-up-go') || e.currentTarget));
  // Ignore: this suggestion leaves the strip (it stays as the last row of the cart's drop-down)
  cartBar.querySelector('.scb-up-x').addEventListener('click', () => {
    const u = cartUpsell();
    if (u) UP_SKIP.add(upKey(u));
    syncCart();
  });
  cartBar.querySelector('.scb-list').addEventListener('click', (e) => {
    if (e.target.closest('.scb-li-up button')) return takeUpsell(e.target.closest('.scb-li-up button'));
    const by = e.target.closest('button[data-by]');
    if (by) stepCart(by.closest('[data-pack]').dataset.pack, Number(by.dataset.by));
  });
  document.addEventListener('click', (e) => { if (!e.composedPath().includes(cartBar)) setCartOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setCartOpen(false); });
  document.body.append(cartBar);
  return cartBar;
}
// the cart's drop-down: what is in it, with − n + for each offer and its price
function setCartOpen(open) {
  if (!cartBar) return;
  const panel = cartBar.querySelector('.scb-panel');
  open = open && CART.length > 0;
  panel.hidden = !open;
  cartBar.classList.toggle('is-open', open);
  cartBar.querySelector('.scb-open').setAttribute('aria-expanded', String(open));
}
// "Save more": a single kit in the cart → its better-value pack (Student Kit → Duo Pack, Parent Kit → Family
// Essential), with what it adds and what it saves; one tap swaps it in
// the cart's "Save more" ladder: each offer steps up to the next bigger one (Duo → Squad of 4 → Crew of 5 → Batch of 10)
const CART_UP = {
  student: 'duo', duo: 'squad', squad: 'crew', crew: 'batch',
  parent: 'family-1-1', 'family-1-1': 'family-2-1', 'family-1-2': 'family-2-2', 'family-2-1': 'family-2-2',
};
// a light-hearted nudge above each suggestion, keyed by what is in the cart now
const CART_UP_LINE = {
  student: 'Going solo? Your best friend will never forgive you 😏',
  duo: 'Only two of you? The rest of the gang has noticed 👀',
  squad: 'Four is nice. Five is a crew 🖐️',
  crew: 'Why stop at 5? Make the whole class jealous 😎',
  parent: 'A card for you and none for your child? Bold move 😅',
  'family-1-1': 'One child got it. The other one is taking notes 📝',
  'family-1-2': 'Both parents in, one child left out? Fix that 🙃',
  'family-2-1': 'One parent left out? Dinner is going to be awkward 😬',
};
// suggestions the visitor dismissed from the strip ("from>to")
var UP_SKIP = new Set();
function upKey(u) { return `${u.from}>${u.up.key}`; }
function stripUpsell() {
  const u = cartUpsell();
  return u && !UP_SKIP.has(upKey(u)) ? u : null;
}
function cartUpsell() {
  const counts = cartCount(CART);
  for (const [k, n] of counts) {
    const up = PACKS[CART_UP[k]];
    if (n !== 1 || !up || counts.has(up.key) || !canAdd(up.key)) continue;
    const from = PACKS[k];
    const ds = up.students - from.students, dp = up.parents - from.parents;
    if (ds < 0 || dp < 0) continue;
    // what the same people would cost as the current offer plus single kits for the extra members
    const alone = from.price + ds * PACKS.student.price + dp * PACKS.parent.price;
    if (alone <= up.price) continue;
    const more = [[ds, 'student'], [dp, 'parent']]
      .filter(([d]) => d > 0).map(([d, w]) => `${d} ${from[w + 's'] ? 'more ' : ''}${w}${d > 1 ? 's' : ''}`).join(' + ');
    return { from: k, up, more, save: moneyLess(alone, up.price), line: CART_UP_LINE[k] };
  }
  return null;
}
function takeUpsell(src) {
  const u = cartUpsell();
  if (!u) return;
  const r = src?.getBoundingClientRect(); // where the tap was, before the strip re-renders
  const i = CART.indexOf(u.from);
  CART = CART.map((k, j) => (j === i ? u.up.key : k));
  syncCart();
  // the same fly as Add to cart on a card: the new pack's boxes leave the button and drop into the cart
  const tmp = document.createElement('span');
  tmp.innerHTML = kitsHtml(u.up);
  const pic = tmp.firstElementChild;
  if (r) {
    const size = 76;
    Object.assign(pic.style, { position: 'fixed', left: `${r.left + r.width / 2 - size / 2}px`, top: `${r.top + r.height / 2 - size / 2}px`, width: `${size}px`, height: `${size}px` });
    document.body.append(pic);
  }
  flyToCart(r ? pic : null);
  pic.remove();
}
const upsellHtml = (u) => `<span class="scb-up-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 2.5 14.3 8l5.7.5-4.3 3.8 1.3 5.7L12 15l-5 3 1.3-5.7L4 8.5 9.7 8z" /></svg></span><span class="scb-up-t">${u.line ? `<i class="scb-up-q">${u.line}</i>` : ''}Add ${u.more} → <b>${u.up.name}</b> <small>(${u.up.kits} members)</small> ${money(u.up.price)} <em>· save ${u.save} extra</em></span>`;
const UP_BTN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2.5h2.3l2.6 12.1a2 2 0 0 0 2 1.6h9.2a2 2 0 0 0 1.9-1.5L21.6 7H5.6" /><circle cx="9" cy="20.5" r="1.4" /><circle cx="18" cy="20.5" r="1.4" /></svg><span>Add to cart</span>';
function renderCartList() {
  const list = cartBar.querySelector('.scb-list');
  list.innerHTML = [...cartCount(CART)].map(([k, n]) => {
    const o = PACKS[k];
    return `<li data-pack="${k}"><span class="scb-li-pic" aria-hidden="true">${kitsHtml(o)}</span>
      <span class="scb-li-t"><b>${o.name}</b><small>${o.note}</small></span>
      <span class="scb-li-step"><button type="button" data-by="-1" aria-label="One less ${o.name}">−</button><b>${n}</b><button type="button" data-by="1" aria-label="One more ${o.name}"${n >= MAX_EACH ? ' disabled' : ''}>+</button></span>
      <span class="scb-li-amt">${wasHtml(o.was * n, o.price * n)}<strong>${money(o.price * n)}</strong></span></li>`;
  }).join('');
  // the suggestion: as the cart's last row, and as a strip just above the bar (while the drop-down is shut)
  const u = cartUpsell();
  if (u) list.insertAdjacentHTML('beforeend', `<li class="scb-li-up">${upsellHtml(u)}<button type="button" class="scb-up-go">${UP_BTN}</button></li>`);
  const strip = cartBar.querySelector('.scb-up');
  const main = strip.querySelector('.scb-up-main');
  strip.hidden = !stripUpsell();
  if (!strip.hidden) {
    main.innerHTML = `${upsellHtml(u)}<span class="scb-up-go">${UP_BTN}</span>`;
    main.setAttribute('aria-label', `Save more: add ${u.more}, ${u.up.name} goes in your cart for ${money(u.up.price)}, saving ${u.save} extra`);
  }
}
function syncCart() {
  if (!CHOOSER) return;
  const counts = cartCount(CART);
  document.querySelectorAll('#pkList .sto-buy').forEach((buy) => {
    const step = buy.querySelector('.sto-step');
    const add = buy.querySelector('.sto-add');
    if (!step || !add) return;
    const n = counts.get(step.dataset.pack) || 0;
    add.hidden = n > 0;
    step.hidden = n === 0;
    step.querySelector('b').textContent = n;
    step.querySelector('[data-by="1"]').disabled = n >= MAX_EACH;
  });
  const bar = cartBarEl();
  const on = PICKING && CART.length > 0;
  if (on) {
    const all = cartPack(CART);
    const n = CART.length;
    bar.querySelector('.scb-n').textContent = n;
    bar.querySelector('.scb-items').textContent = `${n} ${n === 1 ? 'offer' : 'offers'} added · ${all.note}`;
    bar.querySelector('.scb-sum').innerHTML = `<b>${money(all.price)}</b> ${wasHtml(all.was, all.price)}`;
    renderCartList();
  } else setCartOpen(false);
  if (on && bar.hidden) {
    bar.hidden = false;
    requestAnimationFrame(() => bar.classList.add('is-on'));
  } else if (!on && !bar.hidden) {
    bar.classList.remove('is-on');
    setTimeout(() => { if (!bar.classList.contains('is-on')) bar.hidden = true; }, 320);
  }
  document.body.classList.toggle('has-cartbar', on);
  document.body.classList.toggle('has-cartup', on && !!stripUpsell());
}
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function flyToCart(pic) {
  const bar = cartBarEl();
  const target = bar.querySelector('.scb-ic');
  const bump = () => { target.classList.remove('is-bump'); void target.offsetWidth; target.classList.add('is-bump'); };
  const img = pic?.querySelector('.sto-sep') || pic;
  if (!img || reduceMotion()) return bump();
  const a = img.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const ghost = img.cloneNode(true);
  ghost.classList.add('sto-fly');
  Object.assign(ghost.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const s = Math.max(0.12, Math.min(0.3, 44 / a.width));
  ghost.animate([
    { transform: 'translate(0, 0) scale(1)', opacity: 1 },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 60}px) scale(0.7) rotate(-6deg)`, opacity: 1, offset: 0.35 },
    { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(4deg)`, opacity: 0.35 },
  ], { duration: 720, easing: 'cubic-bezier(.45,.05,.55,.95)' }).finished.finally(() => { ghost.remove(); bump(); });
}
function addToCart(key, pic) {
  if (!PACKS[key] || placeBtn.disabled || !canAdd(key)) return;
  CART = [...CART, key];
  syncCart();
  flyToCart(pic);
}
function stepCart(key, by) {
  if (by > 0) {
    if (cartCount(CART).get(key) >= MAX_EACH || !canAdd(key)) return;
    CART = [...CART, key];
  } else if (CART.includes(key)) {
    CART = CART.filter((_, i) => i !== CART.lastIndexOf(key));
  }
  syncCart();
}

/* ---------- Sheru Bhai Club Card (after the order): name → photo → the card, to download and share ----------
   The server keeps the name and photo with the order (Admin → Club cards prints the physical card) and gives the
   member ID and "member since". The card is drawn here on the blank card art (/club/card-template.jpg, 1536×960).
   Everything is function declarations: showDone can run while the page is still loading (a refreshed success page). */
function clubCardStart(order) {
  const sec = $('#clubCard');
  if (!sec || !order?.cardToken || !order.id) return;
  const cc = clubCardStart.s || (clubCardStart.s = {});
  Object.assign(cc, { order, members: ['Member'], cards: new Map(), slot: 0, name: '', photo: null, blob: null, url: '' });
  if (!clubCardStart.bound) {
    clubCardStart.bound = true;
    ccBind(cc);
  }
  sec.hidden = false;
  ccSelect(cc, 0);
  // the order's members (one card each) and any cards already made (a refresh, or a second visit)
  fetch(`/api/club-card?orderId=${encodeURIComponent(order.id)}&token=${encodeURIComponent(order.cardToken)}`, { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d) return;
      cc.members = d.members?.length ? d.members : ['Member'];
      (d.cards || []).forEach((c) => cc.cards.set(c.slot, c));
      ccSelect(cc, 0);
      if (SB && !cc.cards.has(0)) ccFromSheru(cc);
    })
    .catch(() => {});
}
function ccMany(cc) { return cc.members.length > 1; }
function ccWho(cc, slot = cc.slot) { return cc.members[slot] || `Member ${slot + 1}`; }
function ccErr(id, text) {
  const el = $(id);
  el.textContent = text || '';
  el.closest('.cc-step')?.classList.toggle('has-err', Boolean(text));
}
function ccChips(cc) {
  const box = $('#ccMembers');
  box.hidden = !ccMany(cc);
  if (box.hidden) return;
  box.innerHTML = cc.members.map((m, i) => {
    const c = cc.cards.get(i);
    return `<button type="button" class="cc-chip${i === cc.slot ? ' is-on' : ''}${c ? ' is-done' : ''}" data-slot="${i}" aria-pressed="${i === cc.slot}">${c ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>' : `<i>${i + 1}</i>`}<span><small>${m}</small>${c ? c.name.split(' ')[0] : 'Not made yet'}</span></button>`;
  }).join('');
}
// open one member's card: the finished card if it is made, otherwise its name step
function ccSelect(cc, slot) {
  cc.slot = slot;
  cc.photo = null;
  $('#ccPrev').hidden = true;
  $('#ccPrev').removeAttribute('src');
  $('.cc-drop').classList.remove('has-photo');
  $('#ccDropT b').textContent = 'Add a photo';
  ccErr('#ccNameErr');
  ccErr('#ccPhotoErr');
  ccChips(cc);
  const c = cc.cards.get(slot);
  if (c) return ccShow(cc, c);
  $('#ccNameLabel').textContent = ccMany(cc) ? `Name on ${ccWho(cc)}'s card` : 'Name on the card';
  $('#ccNameIn').value = slot === 0 ? cc.order.cardName || cc.order.customer?.name || '' : '';
  $('#ccNameIn').placeholder = ccMany(cc) ? `${ccWho(cc)}'s full name` : 'Full name';
  ccStep('name', cc);
}
function ccStep(which, cc = clubCardStart.s) {
  $('#ccStepName').hidden = which !== 'name';
  $('#ccStepPhoto').hidden = which !== 'photo';
  $('#ccStepReady').hidden = which !== 'ready';
  const step = which === 'name' ? 'Step 1 of 2' : which === 'photo' ? 'Step 2 of 2' : '';
  const many = cc && ccMany(cc);
  $('#ccProg').textContent = which === 'ready'
    ? (many ? `${cc.cards.size} of ${cc.members.length} ready` : 'Ready')
    : many ? `${ccWho(cc)} · ${step}` : step;
  $('#clubCard').classList.toggle('is-ready', which === 'ready' && (!many || cc.cards.size === cc.members.length));
}
function ccBind(cc) {
  $('#ccStepName').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#ccNameIn').value.trim().replace(/\s+/g, ' ');
    if (v.length < 2) return ccErr('#ccNameErr', 'Please enter the name for the card.'), $('#ccNameIn').focus();
    if (!/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(v)) return ccErr('#ccNameErr', 'Use letters only (no numbers or symbols).'), $('#ccNameIn').focus();
    ccErr('#ccNameErr');
    cc.name = v;
    ccStep('photo', cc);
    $('.cc-drop').focus?.();
  });
  $('#ccNameIn').addEventListener('input', () => ccErr('#ccNameErr'));
  $('#ccFile').addEventListener('change', async () => {
    const f = $('#ccFile').files?.[0];
    $('#ccFile').value = '';
    if (!f) return;
    ccErr('#ccPhotoErr');
    try {
      cc.photo = await ccPhoto(f);
      $('#ccPrev').src = cc.photo;
      $('#ccPrev').hidden = false;
      $('.cc-drop').classList.add('has-photo');
      $('#ccDropT').querySelector('b').textContent = 'Change photo';
    } catch (err) {
      ccErr('#ccPhotoErr', err.message);
    }
  });
  $('#ccBack').addEventListener('click', () => ccStep('name', cc));
  $('#ccMembers').addEventListener('click', (e) => {
    const b = e.target.closest('[data-slot]');
    if (b) ccSelect(cc, Number(b.dataset.slot));
  });
  $('#ccNext').addEventListener('click', () => {
    const next = cc.members.findIndex((_, i) => !cc.cards.has(i));
    if (next >= 0) ccSelect(cc, next);
    $('#clubCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#ccNameIn').focus({ preventScroll: true });
  });
  $('#ccStepPhoto').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!cc.photo) return ccErr('#ccPhotoErr', 'Please add a photo for your card.');
    const btn = $('#ccMake');
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.textContent = 'Creating your card…';
    try {
      const c = await api('/api/club-card', { orderId: cc.order.id, token: cc.order.cardToken, slot: cc.slot, name: cc.name, photo: cc.photo });
      await ccShow(cc, c);
    } catch (err) {
      ccErr('#ccPhotoErr', err.message);
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.textContent = 'Create my card';
    }
  });
  $('#ccEdit').addEventListener('click', () => {
    const card = cc.cards.get(cc.slot);
    if (card) {
      $('#ccNameLabel').textContent = ccMany(cc) ? `Name on ${ccWho(cc)}'s card` : 'Name on the card';
      $('#ccNameIn').value = card.name;
      cc.photo = card.photo;
      $('#ccPrev').src = cc.photo;
      $('#ccPrev').hidden = false;
      $('.cc-drop').classList.add('has-photo');
      $('#ccDropT').querySelector('b').textContent = 'Change photo';
    }
    ccStep('name', cc);
    $('#ccNameIn').focus();
  });
  $('#ccShare').addEventListener('click', () => ccShare(cc));
}
// came from /sheru-bhai: the card they made there (name + photo) is made for real now, ready to download
async function ccFromSheru(cc) {
  const mine = sbCard();
  if (!mine) return;
  $('#ccNameIn').value = mine.name;
  try {
    const c = await api('/api/club-card', { orderId: cc.order.id, token: cc.order.cardToken, slot: 0, name: mine.name, photo: mine.photo });
    await ccShow(cc, c);
    try { localStorage.removeItem('sb-card'); } catch {}
  } catch (err) {
    ccErr('#ccNameErr', err.message); // e.g. the photo was refused: they make it again here
  }
}
// the photo, cropped to the card's photo frame (clubcard.js)
function ccPhoto(file) { return cardPhoto(file); }
async function ccShow(cc, c) {
  cc.cards.set(c.slot ?? 0, c);
  cc.slot = c.slot ?? 0;
  ccChips(cc);
  const blob = await renderClubCard(c);
  ccToDrive(cc, c, blob);
  if (cc.url) URL.revokeObjectURL(cc.url);
  cc.blob = blob;
  cc.url = URL.createObjectURL(blob);
  $('#ccCard').src = cc.url;
  $('#ccDownload').href = cc.url;
  $('#ccDownload').download = `sheru-bhai-club-card-${c.memberId.replace(/\s+/g, '-').toLowerCase()}.jpg`;
  // a pack: on to the next member whose card is not made yet
  const next = cc.members.findIndex((_, i) => !cc.cards.has(i));
  $('#ccNext').hidden = next < 0;
  if (next >= 0) $('#ccNext').textContent = `Next: ${ccWho(cc, next)}'s card →`;
  ccStep('ready', cc);
}
// the drawn card is also kept in the team's Drive folder, for printing: sent once for each card, and again after an edit
async function ccToDrive(cc, c, blob) {
  if (c.inDrive || c.driveBusy) return;
  c.driveBusy = true;
  try {
    const image = await new Promise((ok, no) => {
      const fr = new FileReader();
      fr.onload = () => ok(fr.result);
      fr.onerror = no;
      fr.readAsDataURL(blob);
    });
    for (let i = 0; i < 3 && !c.inDrive; i++) {
      if (i) await new Promise((ok) => setTimeout(ok, 4000 * i));
      try {
        await api('/api/club-card/image', { orderId: cc.order.id, token: cc.order.cardToken, slot: c.slot ?? 0, image });
        c.inDrive = true;
      } catch {}
    }
  } catch {} finally {
    c.driveBusy = false;
  }
}
async function ccShare(cc) {
  if (!cc.blob) return;
  const text = `I just got my Sheru Bhai Club Card 🦁 with Yaticorp X3! ${location.origin}`;
  const file = new File([cc.blob], $('#ccDownload').download || 'sheru-bhai-club-card.jpg', { type: 'image/jpeg' });
  // phones: the share sheet, with the card attached (pick WhatsApp there)
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, title: 'Sheru Bhai Club Card' });
    } catch {}
    return;
  }
  // computers: save the card, then open WhatsApp with the message ready (attach the saved card there)
  $('#ccDownload').click();
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

// Opened from "Buy now" on the home page: the student offers show first (see PICK_FIRST). Last in the file, when
// everything the offers page draws with is ready.
if (PICK_FIRST) openPacks();
