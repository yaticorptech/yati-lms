// YaticorpX3 backend: orders (MongoDB), Razorpay payments, tracking, admin.
// Run: cd backend && npm start   (reads backend/.env — see .env.example)
import express from 'express';
import crypto from 'node:crypto';
import http from 'node:http';
import { isIP } from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { MongoClient, ObjectId } from 'mongodb';
import { hashPassword, verifyPassword, MIN_PASSWORD } from './admin-auth.js';
import { dbNameFrom } from './db-name.js';
import { WHATSAPP_ON, sendOrderUpdate } from './whatsapp.js';
import { searchInstitutions, institutionCount } from './institutions.js';
import { findPrinter, printerOnline, printLabel } from './label-printer.js';

const {
  PORT = 8787,
  MONGODB_URI = 'mongodb://127.0.0.1:27017',
  RAZORPAY_KEY_ID = '',
  RAZORPAY_KEY_SECRET = '',
  RAZORPAY_WEBHOOK_SECRET = '', // Razorpay Dashboard → Webhooks → secret (payment.captured, order.paid)
  NODE_ENV = 'development',
  TRUST_PROXY = '', // set to 1 when running behind a reverse proxy / load balancer (Nginx, Render, Railway…)
  FORCE_HTTPS = '', // 'false' to switch off the HTTPS redirect in production
  GOOGLE_PLACES_API_KEY = '', // with GOOGLE_PLACE_ID: the site shows the real Google rating and review count
  GOOGLE_PLACE_ID = '',
  // Coupon codes for the checkout, as JSON: {"CODE": {"percent": 10, "max": 200}, "FLAT100": {"off": 100, "min": 999}}
  //   off: rupees off · percent: per cent off (max: the most it can take off) · min: smallest order it works on
  COUPONS = '',
  // optional: only these addresses may use the admin console and its API (comma-separated, e.g. office / VPN IPs)
  ADMIN_ALLOW_IPS = '',
  // Sheru Bhai Club Cards are also saved to a Google Drive folder: the web app address of scripts/club-drive.gs
  // and the key written in that script. With either missing, cards are only kept in the database.
  CLUB_DRIVE_URL = '',
  CLUB_DRIVE_KEY = '',
  // The combined website (one address for this site, the LMS student app and the LMS admin; see ../../DEPLOYMENT.md):
  LMS_API_URL = '', // the LMS API, e.g. https://api.example.com/api — turns on one sign-in for both admin panels
  LMS_STUDENT_DIST = '', // the built student app, served for /login and its other pages (default ../../yaticorp-lms-student/dist)
  LMS_ADMIN_DIST = '', // the built LMS admin, served under /admin (default ../../yaticorp-lms-admin/dist)
} = process.env;
const PROD = NODE_ENV === 'production';
const ADMIN_PAGE = '/yatiadmin';

// ₹ per kit — the server decides the price, never the browser.
// The kit costs OTHER_PRICE (its M.R.P. is MRP); a student who gives their name, level of education, date of birth and school/college pays PRICE.
// (India: one price, the M.R.P., for every kit — there is no student price and no pack discount; a coupon is what
// takes money off, kit by kit: see couponFor)
const PRICE = 5000; // a student's kit
const OTHER_PRICE = 5000; // anyone else's kit
const MRP = 5000; // M.R.P.
// What can be bought. The browser only names the plan; the price always comes from here.
// Plans are digital (one each, lifetime access); only the kit is a physical item with a quantity.
const PLANS = {
  kit: { name: 'YaticorpX3', price: PRICE, mrp: MRP, kit: true },
  // the home page's Buy now: the kit at one price for everyone, in every country (keep in step with frontend/src/checkout.js)
  'kit-single': { name: 'YaticorpX3', price: 5000, mrp: 5000, kit: true, single: true },
  'teacher-pro': { name: 'Teachers Pro plan', price: 999 },
  'org-standard': { name: 'Organisation Standard plan', price: 2999 },
  'org-pro': { name: 'Organisation Pro plan', price: 4999 },
  'parent-standard': { name: 'Parents Standard plan', price: 299 },
  'parent-pro': { name: 'Parents Pro plan', price: 399 },
};
// Student offers (the offers page a student sees before the student details): single kits, family combos and
// student packs, each with one price for all its kits. Keep in step with PACK_GROUPS in frontend/src/checkout.js.
// Kit prices by the visitor's country (₹, what is charged). Every country has the one price, the ₹5,000 M.R.P., for
// a student's kit and anyone else's: a coupon is what takes money off. Nepal sees it in Nepalese rupees at the fixed
// peg of 1 ₹ = 1.6 NPR (NPR 8,000), every other country in US dollars at a fixed ₹93.50 to the dollar (about $53.48).
// Every student offer costs its kits added up.
// Keep in step with KIT_PRICES in frontend/src/currency.js.
const NPR_PER_INR = 1.6;
const INR_PER_USD = 93.5;
const KIT_PRICES = {
  IN: { student: PRICE, other: OTHER_PRICE, mrp: MRP },
  NP: { student: PRICE, other: OTHER_PRICE, mrp: MRP },
  WORLD: { student: PRICE, other: OTHER_PRICE, mrp: MRP },
};
const SINGLE_PRICES = { student: PLANS['kit-single'].price, other: PLANS['kit-single'].price, mrp: PLANS['kit-single'].mrp };
const kitPricesFor = (country) => (country === 'IN' ? KIT_PRICES.IN : country === 'NP' ? KIT_PRICES.NP : KIT_PRICES.WORLD);
// (less: a pack's own extra discount in rupees, off the kits added up — none now: a pack costs its kits added up)
const packPrice = (pack, kp) => pack.students * kp.student + pack.parents * kp.other - (pack.less || 0);
const KIT_MRP = MRP; // the kit's M.R.P. in India (₹5,000): what the admin console shows a coupon's amount coming off, kit by kit
const PACKS = {
  student: { name: 'X3 Student Kit', students: 1, parents: 0, price: 5000 },
  parent: { name: 'X3 Parent Kit', students: 0, parents: 1, price: 5000 },
  'family-1-1': { name: 'Family Essential (1 Student + 1 Parent)', students: 1, parents: 1, price: 10000 },
  'family-1-2': { name: 'Family Select (1 Student + 2 Parents)', students: 1, parents: 2, price: 15000 },
  'family-2-1': { name: 'Family Premium (2 Students + 1 Parent)', students: 2, parents: 1, price: 15000 },
  'family-2-2': { name: 'Family Elite (2 Students + 2 Parents)', students: 2, parents: 2, price: 20000 },
  solo: { name: 'Solo Pack (1 Student)', students: 1, parents: 0, price: 5000 },
  duo: { name: 'Duo Pack (2 Students)', students: 2, parents: 0, price: 10000 },
  squad: { name: 'Squad Pack (4 Students)', students: 4, parents: 0, price: 20000 },
  crew: { name: 'Crew Pack (5 Students)', students: 5, parents: 0, price: 25000 },
  batch: { name: 'Batch Pack (10 Students)', students: 10, parents: 0, price: 50000 },
};
// One order can hold several offers ("X3 Student Kit" and "Duo Pack" together), and the same offer more than once:
// the keys come joined by commas, a key repeated for each one of it. null = no offer; false = not a valid list.
const packOf = (input) => {
  const keys = str(input, 3000).split(',').map((k) => k.trim()).filter(Boolean);
  if (!keys.length) return null;
  if (keys.length > 250 || !keys.every((k) => Object.hasOwn(PACKS, k))) return false;
  const count = new Map();
  keys.forEach((k) => count.set(k, (count.get(k) || 0) + 1));
  const sum = (f) => keys.reduce((n, k) => n + (PACKS[k][f] || 0), 0);
  return { key: keys.join(','), name: [...count].map(([k, n]) => PACKS[k].name + (n > 1 ? ` × ${n}` : '')).join(' + '), students: sum('students'), parents: sum('parents'), less: sum('less'), price: sum('price') };
};
// Coupon codes typed on the order summary ("Apply coupon"). The discount comes off the order's price here, on the
// server; the browser only shows it. Codes are set in COUPONS (see above) — with none set, every code is refused.
const COUPON_LIST = (() => {
  try {
    const raw = COUPONS ? JSON.parse(COUPONS) : {};
    return Object.fromEntries(Object.entries(raw).map(([code, rule]) => [code.trim().toUpperCase(), rule]));
  } catch {
    console.warn('⚠  COUPONS is not valid JSON — no coupon codes are active.');
    return {};
  }
})();
// Coupon codes made in the admin console (Coupons → Coupon codes) are kept in the database (coupon_codes — see below)
// and come first; a code in COUPONS works as before. A code: 3–20 letters and digits with at least one letter, so it
// is never mistaken for a coupon number (0001–7500).
const CODE_RE = /^(?=.*[A-Z])[A-Z0-9]{3,20}$/;
// how many confirmed orders used a code (a pending or failed payment does not count)
const couponUses = (code, more = {}) => Orders.countDocuments({ 'coupon.code': code, 'coupon.ticket': { $ne: true }, stage: { $in: STAGES }, ...more });
// A code can be for one way of paying, as shopping apps run their bank and UPI offers: pay = { method: 'upi' } (any
// UPI app), { method: 'card' } (any card) or { method: 'card', bank: 'HDFC' } (that bank's cards; the code is the one
// Razorpay names a card's issuer by). Checkout then opens Razorpay on that way of paying alone, and a payment that
// still came another way is marked on the order (see checkOfferPayment). Keep in step with BANKS in
// frontend/src/coupon-offers.js.
const OFFER_BANKS = ['HDFC', 'ICIC', 'SBIN', 'UTIB', 'KKBK', 'INDB', 'YESB', 'IDFB'];
const cleanPay = (pay) => {
  const method = pay?.method;
  if (method === 'upi') return { method };
  if (method === 'card') return { method, ...(OFFER_BANKS.includes(pay.bank) ? { bank: pay.bank } : {}) };
  return null;
};
// A code can be kept to some of the student offers (the single kits, the packs and the family combos, in the order
// the offers page has them): packs = ['squad', 'batch']. It then works only on an order that has one of them, and
// counts on those offers alone — not on what else is in the order. null: any order.
const OFFER_PACKS = ['student', 'parent', 'duo', 'squad', 'crew', 'batch', 'family-1-1', 'family-1-2', 'family-2-1', 'family-2-2'].filter((k) => Object.hasOwn(PACKS, k));
const cleanPacks = (list) => {
  const keys = Array.isArray(list) ? [...new Set(list.filter((k) => OFFER_PACKS.includes(k)))] : [];
  return keys.length ? keys : null;
};
const packShort = (k) => PACKS[k].name.replace(/ \(.*\)$/, ''); // "Batch Pack (10 Students)" → "Batch Pack"
// What a code takes off an order of `amount` rupees: { code, discount, fees }, or { error } when it cannot be used.
// fees: whether delivery and handling are charged with it (see couponFees). pack, kp: the offers in the order (packOf)
// and the kit prices they were priced with, for a code kept to some offers.
async function couponFor(input, amount, phone10 = '', pack = null, kp = null, kits = 0) {
  const code = str(input, 30).toUpperCase();
  const saved = CODE_RE.test(code) ? await Coupons.findOne({ _id: code }) : null;
  const rule = saved || (Object.hasOwn(COUPON_LIST, code) ? COUPON_LIST[code] : null);
  if (!rule) return { error: 'This coupon code is not valid.' };
  if (saved) {
    if (!saved.active) return { error: 'This coupon is not available right now.' };
    if (saved.expiresAt && saved.expiresAt <= new Date()) return { error: 'This coupon has expired.' };
    if (saved.limit && (await couponUses(code)) >= saved.limit) return { error: 'This coupon has been fully used.' };
    if (saved.once && phone10 && (await couponUses(code, { 'customer.phone10': phone10 }))) return { error: 'You have already used this coupon.' };
  }
  // What a code takes off a kit order is for each kit, off the kit's price (in India the M.R.P., ₹5,000): "₹2,851 off"
  // makes every kit ₹2,149 and "₹3,100 off" makes it ₹1,900, so a pack of 10 comes to ₹19,000. kits: how many kits
  // the order has (0: a plan — there the amount comes off the order once).
  // A code kept to some offers: the order needs one of them, and the code counts on the kits of those alone.
  // (packs goes back with the answer, so that the page can put that offer in the order by itself; each: a kit's price with the code)
  const only = cleanPacks(rule.packs);
  let basis = amount;
  let count = kits;
  if (only) {
    const mine = pack && kp ? pack.key.split(',').filter((k) => only.includes(k)) : [];
    if (!mine.length) return { error: `This coupon works only on: ${only.map(packShort).join(', ')}.`, packs: only };
    basis = mine.reduce((n, k) => n + packPrice(PACKS[k], kp), 0);
    count = mine.reduce((n, k) => n + PACKS[k].students + PACKS[k].parents, 0);
  }
  if (rule.min && amount < rule.min) return { error: `This coupon works on orders of ₹${Number(rule.min).toLocaleString('en-IN')} or more.` };
  const unit = count ? basis / count : basis; // one kit's price (a plan: the plan's)
  let off = rule.percent ? Math.floor((unit * rule.percent) / 100) : Number(rule.off) || 0;
  if (rule.max) off = Math.min(off, rule.max);
  off = Math.max(0, Math.min(Math.floor(off), Math.ceil(unit) - 1)); // a kit is never free
  const discount = Math.max(0, Math.min(off * (count || 1), basis, amount - 1)); // an order is never free
  if (!discount) return { error: 'This coupon gives no discount on this order.' };
  const pay = cleanPay(rule.pay);
  return { code, discount, fees: saved ? saved.fees === true : rule.fees !== false, ...(pay ? { pay } : {}), ...(only ? { packs: only } : {}), ...(count ? { each: unit - off, unit } : {}) };
}
// Coupon numbers 0001–7500: tickets already sold at ₹599. A valid number makes one kit cost ₹599. Each number is
// used once: it is held for the checkout that applies it (TICKET_HOLD_MIN) and is spent when that order is paid.
const TICKET_PRICE = 599;
const TICKET_MAX = 7500;
const TICKET_HOLD_MIN = 30;
const ticketCode = (input) => {
  const s = str(input, 30);
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= TICKET_MAX ? String(n).padStart(4, '0') : null;
};
// What a coupon number does to this order: { code, discount, ticket: true } or { error }
function ticketFor(code, amount, { qty, pack, kit }) {
  if (!kit) return { error: 'Coupon numbers are for the X3 kit only.' };
  // (a single kit picked on the offers page — "X3 Student Kit", "X3 Parent Kit" — is one kit, not a group offer)
  if (pack && pack.students + pack.parents > 1) return { error: 'Coupon numbers cannot be used with group offers. Pick a single kit to use it.' };
  if (qty > 1) return { error: 'One coupon number is for one kit. Set the quantity to 1 to use it.' };
  const discount = amount - TICKET_PRICE;
  if (discount <= 0) return { error: 'This order already costs less than the coupon price.' };
  return { code, discount, ticket: true };
}
const MAX_QTY = 100; // keep in step with MAX_QTY in frontend/src/checkout.js
// Delivery and handling are free, except on an order that uses a coupon: then both are charged (rupees, per order;
// keep in step with DELIVERY_FEE / HANDLING_FEE in frontend/src/checkout.js). A coupon code made in the admin console
// keeps them free unless it is set to charge them; a coupon number and a code in COUPONS charge them.
const DELIVERY_FEE = 99;
const HANDLING_FEE = 49;
const couponFees = (coupon, plan) => (coupon && plan.kit && coupon.fees !== false ? DELIVERY_FEE + HANDLING_FEE : 0);
const FLOW = ['accepted', 'packed', 'dispatched', 'delivered']; // normal delivery steps
const STAGES = [...FLOW, 'returned']; // every confirmed (visible) status
const PAYMENTS_ON = Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET);
// Without Razorpay keys NO order is taken — checkout shows that payment is unavailable. For testing on a
// developer's machine only, ALLOW_TEST_ORDERS=true saves orders without payment (never set it on the live server).
const TEST_ORDERS = !PAYMENTS_ON && process.env.ALLOW_TEST_ORDERS === 'true';

if (!PAYMENTS_ON && !TEST_ORDERS) console.warn('⚠  Razorpay keys not set — checkout is closed: orders are refused until the keys are added.');
if (TEST_ORDERS) console.warn('⚠  ALLOW_TEST_ORDERS=true and no Razorpay keys — orders are saved WITHOUT payment (testing only).');
if (!WHATSAPP_ON) console.warn('ℹ  Gallabox keys not set — WhatsApp order updates are off (see backend/whatsapp.js).');
if (PAYMENTS_ON && !RAZORPAY_WEBHOOK_SECRET) console.warn('⚠  RAZORPAY_WEBHOOK_SECRET not set — paid orders rely only on the browser confirming. Add the webhook.');

/* ---------------- database ---------------- */
const client = new MongoClient(MONGODB_URI);
await client.connect();
const DB_NAME = dbNameFrom(MONGODB_URI); // the name is the last part of the address
const db = client.db(DB_NAME);
const Orders = db.collection('orders');
const Drafts = db.collection('checkout_drafts');
const StudentIds = db.collection('student_ids'); // optional photo of the student ID, one per student-offer order
await Drafts.createIndex({ updatedAt: -1 });
await Drafts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
await Orders.createIndex({ checkoutDraftId: 1 }, { sparse: true });
const Counters = db.collection('counters');
const Requests = db.collection('requests');
// Visitors in Nepal fill in the same checkout as everyone, but no payment is taken online: on the last step their
// details are kept here for the Nepal office (the page then tells them to contact that office), and listed under
// admin → Nepal. { ref: 'NP-7K2QD', customer, student?, item, qty, pack?, checkoutDraftId, country, ipAddress, consent, createdAt, updatedAt }
const NepalLeads = db.collection('nepal_enquiries');
// What the office did about each person in the Nepal list (admin → Nepal: the Follow-up column): a status picked
// from a list and a note. { _id: the row's key (its checkout's id, so it stays through "not finished" → "submitted"),
// status, note, by, updatedAt }
const NepalFollowups = db.collection('nepal_followups');
await NepalLeads.createIndex({ checkoutDraftId: 1 });
await NepalLeads.createIndex({ updatedAt: -1 });
// order IDs are assigned only after payment, so pending attempts have none
await Orders.createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: 'string' } } });
await Orders.createIndex({ 'customer.phone10': 1, createdAt: -1 });
await Orders.createIndex({ razorpayOrderId: 1 }, { sparse: true });
await Orders.createIndex({ createdAt: -1 });
await Orders.createIndex({ 'student.idKey': 1 }, { sparse: true });
await Requests.createIndex({ createdAt: -1 });
// coupon codes made in the admin console: { _id: 'SAVE10', percent | off, max, min, limit, expiresAt, once, fees, show, pay, active }
const Coupons = db.collection('coupon_codes');
await Orders.createIndex({ 'coupon.code': 1 }, { sparse: true });
// coupon numbers 0001–7500: one document per number once it is held or spent — { _id: '0001', status: 'held' | 'paid', … }
const Tickets = db.collection('ticket_claims');
const ticketBusy = async (code, phone10) => {
  const t = await Tickets.findOne({ _id: code });
  if (!t) return null;
  if (t.status === 'paid') return 'This coupon number has already been used.';
  if (t.heldUntil > new Date() && t.phone10 !== phone10) return 'This coupon number is being used in another checkout. Try again in a few minutes.';
  return null;
};
// hold a number for one checkout; false when it is spent or held by someone else (atomic: _id is the number)
async function holdTicket(code, phone10) {
  const now = new Date();
  try {
    await Tickets.updateOne(
      { _id: code, status: { $ne: 'paid' }, $or: [{ heldUntil: { $lte: now } }, { phone10 }] },
      { $set: { status: 'held', phone10, heldUntil: new Date(now.getTime() + TICKET_HOLD_MIN * 60e3), updatedAt: now } },
      { upsert: true }
    );
    return true;
  } catch (e) {
    if (e?.code === 11000) return false;
    throw e;
  }
}
const releaseTicket = (code, razorpayOrderId) => Tickets.deleteOne({ _id: code, status: 'held', ...(razorpayOrderId ? { razorpayOrderId } : {}) });
async function spendTicket(order) {
  const code = order.coupon?.ticket && order.coupon.code;
  if (!code) return;
  const now = new Date();
  const set = { status: 'paid', razorpayOrderId: order.razorpayOrderId || null, orderId: order.orderId, phone10: order.customer?.phone10, paidAt: now, updatedAt: now };
  const r = await Tickets.updateOne({ _id: code, $or: [{ status: { $ne: 'paid' } }, { razorpayOrderId: set.razorpayOrderId }] }, { $set: set }, { upsert: true }).catch((e) => (e?.code === 11000 ? null : Promise.reject(e)));
  if (!r?.matchedCount && !r?.upsertedCount) {
    // paid after its hold ran out and someone else spent the number: flag it for the team
    console.warn(`⚠  Coupon number ${code} was already used — order ${order.orderId} needs a check.`);
    await Orders.updateOne({ _id: order._id }, { $set: { 'coupon.conflict': true } });
  }
}
// customer reviews of the kit: one per delivered order, shown on the site only after an admin approves it
const Reviews = db.collection('reviews');
await Reviews.createIndex({ orderId: 1 }, { unique: true });
await Reviews.createIndex({ status: 1, createdAt: -1 });
// site visitors: one count per day (Indian time) — unique visitors and page views. A visitor is told apart by a
// one-way hash of their address + browser + the day; no address is ever stored, and the hashes expire in 2 days.
const VisitDays = db.collection('visit_days'); // { _id: 'YYYY-MM-DD', visitors, views }
const VisitSeen = db.collection('visit_seen'); // { _id: hash, at } — deleted automatically after 2 days
await VisitSeen.createIndex({ at: 1 }, { expireAfterSeconds: 2 * 86400 });
console.log(`✓ MongoDB connected (${DB_NAME})`);

/* ---------------- admin accounts + session secret (kept in the database, not in .env) ---------------- */
const Admins = db.collection('admins'); // { email, password: salted scrypt hash, role? } — role 'nepal' = the Nepal office manager (sees the Nepal list only); no role = super admin
const Settings = db.collection('settings');
await Admins.createIndex({ email: 1 }, { unique: true });
// the key that signs admin sessions: made once, at random, and reused on every start
const ADMIN_TOKEN_SECRET = (
  await Settings.findOneAndUpdate(
    { _id: 'adminTokenSecret' },
    { $setOnInsert: { value: crypto.randomBytes(48).toString('base64url'), createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  )
).value;
if ((await Admins.countDocuments()) === 0) {
  // first start only: take the admin from ADMIN_EMAIL / ADMIN_PASSWORD if they are set, then they can be deleted
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pw = String(process.env.ADMIN_PASSWORD || '');
  if (email && pw) {
    await Admins.insertOne({ email, password: await hashPassword(pw), createdAt: new Date() });
    console.log('✓ First admin saved to the database — ADMIN_EMAIL / ADMIN_PASSWORD can be removed from .env');
  } else {
    console.warn('⚠  No admin account yet — the admin page will refuse logins. Create one with: npm run admin');
  }
}
const NO_ADMIN = await hashPassword(crypto.randomBytes(24).toString('hex')); // checked when the email is unknown

// X3-<YY>-<running number from 1001>, e.g. X3-26-1001 (shown as #X3-26-1001). Older orders keep their AIK- IDs.
async function nextOrderId() {
  const c = await Counters.findOneAndUpdate({ _id: 'orders' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  const yy = String(new Date().getFullYear()).slice(2);
  return `X3-${yy}-${1000 + c.seq}`;
}

/* ---------------- helpers ---------------- */
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const digits = (v) => String(v || '').replace(/\D/g, '');
// Phones: India by default ("+91" + 10 digits), or any country as "+<code><number>" (E.164, max 15 digits)
function cleanPhone(raw) {
  const s = String(raw || '').trim();
  const d = digits(s);
  const intl = s.startsWith('+') && !s.startsWith('+91');
  if (!intl) {
    const n10 = d.slice(-10);
    return { phone: '+91' + n10, phone10: n10, ok: /^[6-9]\d{9}$/.test(n10) };
  }
  return { phone: '+' + d, phone10: d.slice(-10), ok: d.length >= 8 && d.length <= 15 };
}
function cleanCustomer(c = {}) {
  const ph = cleanPhone(c.phone);
  const phone10 = ph.phone10;
  const out = {
    name: str(c.name, 80),
    email: str(c.email, 120).toLowerCase(),
    phone: ph.phone,
    phone10,
    pin: digits(c.pin).slice(0, 6),
    state: str(c.state, 60),
    district: str(c.district, 60),
    taluk: str(c.taluk, 60),
    area: str(c.area, 100),
    address: str(c.address, 200),
  };
  const bad = [];
  if (out.name.length < 2) bad.push('name');
  // email is no longer asked for at checkout: optional, but must be valid when one is sent
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(out.email)) bad.push('email');
  if (!ph.ok) bad.push('phone');
  if (!/^[1-9]\d{5}$/.test(out.pin)) bad.push('pin');
  ['state', 'district', 'taluk', 'area', 'address'].forEach((k) => out[k].length < 2 && bad.push(k));
  return { customer: out, bad };
}
// Student offer: name, level of education and school / college are all needed for the student price.
// Returns null when the details are incomplete (the order is then refused, never silently charged the regular price).
function cleanStudent(input) {
  if (!input || typeof input !== 'object') return null;
  const student = { firstName: str(input.firstName, 60), lastName: str(input.lastName, 60), level: str(input.level, 60), institution: str(input.institution, 120) };
  if (student.firstName.length < 2 || student.lastName.length < 1 || student.level.length < 2 || student.institution.length < 3) return null;
  const nameOk = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
  if (!nameOk.test(student.firstName) || !nameOk.test(student.lastName)) return null;
  // one kit per student: the same name at the same school or college, however it is spaced or capitalised
  const key = (v) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
  student.idKey = `${key(student.institution)}|${key(student.firstName + student.lastName)}`;
  const phone = str(input.phone, 16);
  if (/^\+91[6-9]\d{9}$/.test(phone)) student.phone = phone;
  return { student, photo: null };
}
// DPDP Act, 2023: consent given on the order summary: the box must be ticked.
// Returns { consent } to store with the order, or { error } to refuse it.
function cleanConsent(input, _student, now) {
  if (!input || typeof input !== 'object' || input.agreed !== true) return { error: 'Please tick the consent box on the order summary to continue.' };
  return { consent: { agreed: true, notice: str(input.notice, 40) || 'checkout', at: now } };
}
// Tracking is public (order ID or phone), so personal details are masked: "Aarav S.", PIN "560***".
const maskName = (n) => {
  const [first = '', ...rest] = String(n || '').trim().split(/\s+/);
  const last = rest.pop();
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
};
const publicOrder = (o) => ({
  id: o.orderId,
  stage: o.stage,
  paid: o.paymentStatus === 'paid',
  name: maskName(o.customer.name),
  qty: o.qty,
  item: o.item || 'YaticorpX3',
  total: o.amount,
  city: o.customer.district,
  state: o.customer.state,
  pin: o.customer.pin ? o.customer.pin.slice(0, 3) + '***' : '',
  dates: o.stageDates || {},
  ...(o.stage === 'returned' ? { returnReason: o.returnReason || '' } : {}),
});

async function razorpay(pathname, body) {
  const res = await fetch(`https://api.razorpay.com/v1${pathname}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64'),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay ${res.status}`);
  return data;
}

/* ---------------- admin auth ----------------
   Signed, expiring session token kept in an HttpOnly + SameSite=Strict cookie (+ Secure on HTTPS):
   page scripts can't read it, other sites can't send it, and it never appears in URLs or logs.
   State-changing admin calls also need the X-Requested-With header (CSRF defence in depth). */
const SESSION_HOURS = 8;
const COOKIE = PROD ? '__Host-x3_admin' : 'x3_admin'; // __Host- = Secure, path=/, no domain
const revoked = new Map(); // signature → expiry (signed-out sessions)
const sign = (payload) => crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
// role: 'admin' (the super admin: everything) or 'nepal' (the Nepal office manager: the Nepal list only); sub: the account's email
function makeToken(role = 'admin', sub = '') {
  const payload = Buffer.from(JSON.stringify({ role, sub, iat: Date.now(), exp: Date.now() + SESSION_HOURS * 3600e3, n: crypto.randomBytes(8).toString('hex') })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
// the session inside a token ({ role, sub, exp }), or null when it is forged, signed out or expired
function sessionOf(tok) {
  const [payload, sig] = String(tok || '').split('.');
  if (!ADMIN_TOKEN_SECRET || !payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (revoked.has(sig)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return Date.now() <= s.exp ? s : null;
  } catch {
    return null;
  }
}
const validToken = (tok) => Boolean(sessionOf(tok));
function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return '';
}
function setSessionCookie(res, value, maxAgeSec) {
  const attrs = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSec}`];
  if (PROD) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}
// Who may call a route. A Nepal manager's account is looked up on every call, so removing it in the console
// (Nepal → Manager access) signs that manager out at once.
const guard = (roles) => async (req, res, next) => {
  const s = sessionOf(readCookie(req, COOKIE));
  if (!s) return res.status(401).json({ error: 'Login required' });
  if (s.role === 'nepal' && !(await Admins.countDocuments({ email: s.sub, role: 'nepal' }, { limit: 1 }))) return res.status(401).json({ error: 'Login required' });
  if (!roles.includes(s.role)) return res.status(403).json({ error: 'Your account cannot open this.' });
  if (req.method !== 'GET' && req.get('X-Requested-With') !== 'x3-admin') return res.status(403).json({ error: 'Forbidden' });
  req.role = s.role;
  req.account = s.sub || ''; // the email signed in with
  next();
};
const requireAdmin = guard(['admin']); // the super admin only
const requireStaff = guard(['admin', 'nepal']); // the super admin and the Nepal office manager
setInterval(() => {
  const now = Date.now();
  for (const [sig, exp] of revoked) if (exp < now) revoked.delete(sig);
}, 3600e3).unref();

/* ---------------- rate limits (per visitor address) ----------------
   Behind a proxy (Nginx, Render, Railway, Cloudflare…) the server only sees the visitor's real address when
   TRUST_PROXY is set. Without it every visitor looks like the proxy, and a per-visitor limit would throttle
   all customers together — so in that case the limits step aside and a warning is printed instead. */
let proxyWarned = false;
function addressKnown(req) {
  if (TRUST_PROXY || !req.headers['x-forwarded-for']) return true;
  if (!proxyWarned) {
    proxyWarned = true;
    console.warn('⚠  Requests arrive through a proxy but TRUST_PROXY is not set — per-visitor limits are OFF. Set TRUST_PROXY=1.');
  }
  return false;
}

// per route: e.g. 15 new orders per 10 minutes from one address
const hits = new Map();
function limit(max, windowMs) {
  return (req, res, next) => {
    if (!addressKnown(req)) return next();
    const key = `${req.ip}|${req.route?.path || req.path}`;
    const now = Date.now();
    const h = hits.get(key);
    if (hits.size > 200000) hits.clear(); // never let a flood of addresses eat the memory
    if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + windowMs });
    else if (++h.n > max) {
      res.setHeader('Retry-After', Math.ceil((h.reset - now) / 1000));
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
}, 10 * 60e3).unref();

// flood guard: a ceiling on everything one address may ask for in a minute. Generous on purpose — a whole
// school can sit behind one address — so it only stops a single address hammering the site.
const FLOOD_ALL = 6000; // pages, images, scripts and API calls together
const FLOOD_API = 300; // /api calls
const flood = new Map(); // address → { n, api, reset }
function floodGuard(req, res, next) {
  if (!addressKnown(req)) return next();
  const now = Date.now();
  let f = flood.get(req.ip);
  if (!f || f.reset < now) {
    if (flood.size > 200000) flood.clear();
    f = { n: 0, api: 0, reset: now + 60e3 };
    flood.set(req.ip, f);
  }
  f.n += 1;
  // (the school search answers every letter typed, from memory: it has its own, much higher limit)
  const isApi = req.path.startsWith('/api/') && req.path !== '/api/institutions';
  if (isApi) f.api += 1;
  if (f.n > FLOOD_ALL || (isApi && f.api > FLOOD_API)) {
    res.setHeader('Retry-After', Math.ceil((f.reset - now) / 1000));
    return res.status(429).type('text/plain').send('Too many requests. Please wait a minute and try again.');
  }
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, f] of flood) if (f.reset < now) flood.delete(k);
}, 5 * 60e3).unref();

/* live updates for the admin dashboard (Server-Sent Events) */
const liveClients = new Set();
function broadcast(type, data) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of liveClients) res.write(msg);
}
setInterval(() => {
  for (const res of liveClients) res.write(': ping\n\n');
}, 25000);
const loginAttempts = new Map(); // ip → { n, until }
const accountFails = new Map(); // email → { n, reset }: wrong passwords for one account, from any address
const ACCOUNT_FAILS = 30; // per 15 minutes
setInterval(() => {
  const now = Date.now();
  for (const [k, a] of accountFails) if (a.reset < now) accountFails.delete(k);
  for (const [k, a] of loginAttempts) if (a.until < now && a.n === 0) loginAttempts.delete(k);
}, 15 * 60e3).unref();

/* ---------------- app ---------------- */
const app = express();
app.disable('x-powered-by');
if (TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(TRUST_PROXY) ? Number(TRUST_PROXY) : TRUST_PROXY);

// production: always HTTPS
if (PROD && FORCE_HTTPS !== 'false') {
  app.use((req, res, next) => {
    if (req.secure) return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(403).json({ error: 'HTTPS required' });
    res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
  });
}

app.use(floodGuard);

// security headers on every response
const CSP = [
  "default-src 'self'",
  "script-src 'self' https://checkout.razorpay.com https://cdn.razorpay.com https://*.zohopublic.com https://*.zohocdn.com https://*.zoho.com", // Zoho SalesIQ live chat
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.zohocdn.com https://*.zohopublic.com",
  "font-src 'self' https://fonts.gstatic.com https://*.zohocdn.com https://*.zohopublic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://api.bigdatacloud.net https://api.postalpincode.in https://photon.komoot.io https://api.razorpay.com https://lumberjack.razorpay.com https://*.zohopublic.com https://*.zohocdn.com https://*.zoho.com wss://*.zohopublic.com wss://*.zoho.com",
  "media-src 'self' blob: https://*.zohocdn.com https://*.zohopublic.com",
  "worker-src 'self' blob:",
  'frame-src https://api.razorpay.com https://checkout.razorpay.com https://cdn.razorpay.com https://*.zohopublic.com https://*.zohocdn.com https://*.zoho.com https://www.youtube-nocookie.com', // video talks on the home page
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(PROD ? ['upgrade-insecure-requests'] : []),
].join('; ');
// The orders console is the one page another page may frame, and only a page of this same address: the LMS admin's
// Order Management page (/admin/orders) shows it inside the one admin panel.
const CSP_CONSOLE = CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
app.use((req, res, next) => {
  const consolePage = req.path === ADMIN_PAGE || req.path === `${ADMIN_PAGE}.html`;
  res.setHeader('Content-Security-Policy', consolePage ? CSP_CONSOLE : CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', consolePage ? 'SAMEORIGIN' : 'DENY');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=(self "https://checkout.razorpay.com" "https://api.razorpay.com")');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups'); // Razorpay opens bank / UPI popups
  if (PROD) res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin'); // other sites cannot load API answers
  }
  next();
});

// Razorpay webhook needs the exact raw body to check its signature — registered before the JSON parser
app.post('/api/razorpay/webhook', express.raw({ type: 'application/json', limit: '200kb' }), async (req, res) => {
  if (!PAYMENTS_ON || !RAZORPAY_WEBHOOK_SECRET) return res.status(503).end();
  const sig = String(req.get('X-Razorpay-Signature') || '');
  const expected = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET).update(req.body).digest('hex');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return res.status(400).end();
  let evt;
  try {
    evt = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).end();
  }
  const pay = evt?.payload?.payment?.entity;
  if ((evt.event === 'payment.captured' || evt.event === 'order.paid') && pay?.order_id && pay?.id) {
    const o = await Orders.findOne({ razorpayOrderId: pay.order_id });
    // amount must match what the server priced for this order
    if (o && Number(pay.amount) === o.amount * 100 && pay.currency === 'INR') await markPaid(pay.order_id, pay.id, 'webhook');
    else if (o) await Orders.updateOne({ _id: o._id }, { $set: { paymentStatus: 'amount_mismatch', updatedAt: new Date() } });
  }
  res.json({ ok: true });
});

// every route takes small JSON bodies; only the order itself may carry the optional student ID photo
const smallJson = express.json({ limit: '50kb' });
const orderJson = express.json({ limit: '750kb' });
const cardJson = express.json({ limit: '1500kb' }); // the finished club card (a JPEG, at most 1 MB), on its way to Drive
const CARD_IMAGE_PATH = /^\/api\/(?:club-card\/image|admin\/club-cards\/[a-f0-9]{24}\/drive)$/;
app.use((req, res, next) => {
  if (req.method !== 'POST') return smallJson(req, res, next);
  if (CARD_IMAGE_PATH.test(req.path)) return cardJson(req, res, next);
  return (req.path === '/api/orders/create' || req.path === '/api/club-card' || req.path === '/api/admin/label-print' ? orderJson : smallJson)(req, res, next);
});

/* admin allowlist: with ADMIN_ALLOW_IPS set, the console page and every /api/admin call answer 404 to any other
   address (as if they did not exist). Uses req.ip, so TRUST_PROXY must be set correctly behind a proxy. */
const ADMIN_IPS = new Set(ADMIN_ALLOW_IPS.split(',').map((s) => s.trim()).filter(Boolean));
const plainIp = (ip) => String(ip || '').replace(/^::ffff:/, '');
if (ADMIN_IPS.size)
  app.use(['/api/admin', ADMIN_PAGE], (req, res, next) => {
    if (ADMIN_IPS.has(plainIp(req.ip))) return next();
    res.status(404).json({ error: 'Not found' });
  });

app.get('/api/health', (_req, res) => res.json({ ok: true, payments: PAYMENTS_ON }));

/* ---------------- visitor's currency ----------------
   Every order is charged in rupees. India sees ₹, Nepal sees Nepalese rupees and every other country sees US dollars
   ($30 for students, $40 for everyone else): each at a fixed rate, so the prices read exactly. The country comes from
   the visitor's address; it also picks the kit's price list in /api/orders/create (KIT_PRICES above). */

// country of an address: asked once per address, then remembered for a day
const geoCache = new Map(); // address → { country: Promise<string>, until }
const LOCAL_ADDRESS = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd]|fe80:)/i;
async function lookupCountry(ip) {
  try {
    const r = await fetch(`https://api.country.is/${encodeURIComponent(ip)}`, { signal: AbortSignal.timeout(2500) });
    const c = String((await r.json())?.country || '').toUpperCase();
    return /^[A-Z]{2}$/.test(c) ? c : '';
  } catch {
    return '';
  }
}
async function countryOf(req) {
  // a CDN in front of the site (Cloudflare, Vercel, CloudFront) has already worked it out
  const hinted = String(req.get('cf-ipcountry') || req.get('x-vercel-ip-country') || req.get('cloudfront-viewer-country') || '').toUpperCase();
  if (/^[A-Z]{2}$/.test(hinted) && hinted !== 'XX') return hinted;
  // The site calls the API through Vercel's /api rewrite, so the connection (and req.ip) is Vercel's own server —
  // which sits in Singapore, so every visitor came out as "SG" and saw dollars. The visitor's real address is the
  // first entry of X-Forwarded-For (Vercel puts it there). It only chooses the currency shown, never what is
  // charged, so trusting it here is harmless even if someone sets it themselves.
  const first = String(req.get('x-vercel-forwarded-for') || req.get('x-real-ip') || req.get('x-forwarded-for') || '')
    .split(',')[0]
    .trim()
    .replace(/^::ffff:/, '');
  const ip = /^[\d.]+$|^[\da-f:]+$/i.test(first) && !LOCAL_ADDRESS.test(first) ? first : String(req.ip || '').replace(/^::ffff:/, '');
  if (!ip || LOCAL_ADDRESS.test(ip)) return 'IN'; // this machine or the local network
  const now = Date.now();
  let hit = geoCache.get(ip);
  if (!hit || hit.until < now) {
    if (geoCache.size > 50000) geoCache.clear();
    hit = { country: lookupCountry(ip), until: now + 24 * 3600e3 };
    geoCache.set(ip, hit);
    hit.country.then((c) => !c && (hit.until = Date.now() + 10 * 60e3)); // lookup failed: try again in 10 minutes
  }
  return (await hit.country) || 'IN'; // unknown → rupees, the price that is actually charged
}
// Checkouts saved before a draft kept its country: worked out once from the address each came from, in the
// background, so the Nepal list (admin → Nepal) also shows the ones typed before it existed.
(async () => {
  const old = await Drafts.find({ country: { $exists: false }, ipAddress: { $gt: '' } }, { projection: { ipAddress: 1 } }).limit(3000).toArray();
  const known = new Map();
  for (const d of old) {
    if (LOCAL_ADDRESS.test(d.ipAddress)) continue;
    if (!known.has(d.ipAddress)) known.set(d.ipAddress, await lookupCountry(d.ipAddress));
    const country = known.get(d.ipAddress);
    if (country) await Drafts.updateOne({ _id: d._id, country: { $exists: false } }, { $set: { country } });
  }
})().catch(() => {});

/* ---------------- Google reviews: the real rating and review count of the business listing ----------------
   Read from Google (Places API) with GOOGLE_PLACES_API_KEY + GOOGLE_PLACE_ID and refreshed every 6 hours.
   Without them, or while Google can't be reached, the pages keep the wording written in the HTML. */
let googleReviews = { rating: null, count: null };
async function refreshGoogleReviews() {
  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(GOOGLE_PLACE_ID)}`, {
      headers: { 'X-Goog-Api-Key': GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'rating,userRatingCount' },
      signal: AbortSignal.timeout(8000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d?.error?.message || `Google ${r.status}`);
    if (!(d.rating > 0) || !(d.userRatingCount > 0)) throw new Error('the listing has no rating yet');
    googleReviews = { rating: d.rating, count: d.userRatingCount };
  } catch (e) {
    console.warn(`⚠  Google reviews not refreshed (${e.message}).`);
  }
}
if (GOOGLE_PLACES_API_KEY && GOOGLE_PLACE_ID) {
  refreshGoogleReviews();
  setInterval(refreshGoogleReviews, 6 * 3600e3).unref();
}
// → { rating: 4.8, count: 512 }, or nulls when not set up
app.get('/api/reviews', (_req, res) => res.json(googleReviews));

// School / college / university suggestions for the checkout, from the list held in memory (institutions.js).
// A whole school can sit behind one address and every letter typed is a search, so the limit is generous.
app.get('/api/institutions', limit(3000, 60e3), (req, res) => {
  const q = String(req.query.q || '').slice(0, 120);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.json({ results: searchInstitutions(q) });
});
setImmediate(() => {
  try {
    institutionCount(); // load the list at start-up, not on the first student's first letter
  } catch (err) {
    console.error('[institutions] could not load the list:', err.message);
  }
});

// → { country, currency, rate }: rate = 1 rupee in that currency. ?cc=US previews another country.
app.get('/api/geo', limit(240, 10 * 60e3), async (req, res) => {
  const preview = String(req.query.cc || '').toUpperCase();
  const country = /^[A-Z]{2}$/.test(preview) ? preview : await countryOf(req);
  if (country === 'IN') return res.json({ country, currency: 'INR', rate: 1 });
  if (country === 'NP') return res.json({ country, currency: 'NPR', rate: NPR_PER_INR });
  res.json({ country, currency: 'USD', rate: 1 / INR_PER_USD }); // everywhere else: dollars
});

async function razorpayGet(pathname) {
  const res = await fetch(`https://api.razorpay.com/v1${pathname}`, {
    headers: { Authorization: 'Basic ' + Buffer.from(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`).toString('base64') },
    signal: AbortSignal.timeout(6000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay ${res.status}`);
  return data;
}
// One Razorpay payment, reduced to what the admin page shows (amounts in rupees, times in ms).
const cleanPayment = (p) => {
  const a = p.acquirer_data || {};
  return {
    id: p.id,
    amount: (p.amount || 0) / 100,
    currency: p.currency,
    status: p.status,
    method: p.method || null,
    captured: Boolean(p.captured),
    refunded: (p.amount_refunded || 0) / 100,
    refundStatus: p.refund_status || null,
    international: Boolean(p.international),
    bank: p.bank || null,
    wallet: p.wallet || null,
    vpa: p.vpa || null,
    card: p.card ? { network: p.card.network || null, last4: p.card.last4 || null, type: p.card.type || null, issuer: p.card.issuer || null } : null,
    email: p.email || null,
    contact: p.contact || null,
    fee: p.fee != null ? p.fee / 100 : null, // Razorpay's fee, tax included
    tax: p.tax != null ? p.tax / 100 : null, // GST inside that fee
    error: p.error_code ? { code: p.error_code, description: p.error_description || null, source: p.error_source || null, step: p.error_step || null, reason: p.error_reason || null } : null,
    ref: { rrn: a.rrn || null, upi: a.upi_transaction_id || null, bank: a.bank_transaction_id || null, auth: a.auth_code || null },
    createdAt: p.created_at ? p.created_at * 1000 : null,
  };
};
// Every attempt made against one Razorpay order, newest first. Saves a summary of the main one on our order.
async function refreshPayment(o) {
  const d = await razorpayGet(`/orders/${encodeURIComponent(o.razorpayOrderId)}/payments`);
  const attempts = (d.items || []).map(cleanPayment).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
  const main = attempts.find((x) => x.id === o.paymentId) || attempts[0];
  if (main && main.method === 'card' && !main.card) {
    try {
      Object.assign(main, { card: cleanPayment(await razorpayGet(`/payments/${encodeURIComponent(main.id)}?expand[]=card`)).card });
    } catch {}
  }
  if (main) {
    const payment = { id: main.id, status: main.status, method: main.method, bank: main.bank, wallet: main.wallet, vpa: main.vpa, card: main.card, fee: main.fee, tax: main.tax, refunded: main.refunded, attempts: attempts.length, fetchedAt: new Date() };
    await Orders.updateOne({ _id: o._id }, { $set: { payment } });
    o.payment = payment;
  }
  return attempts;
}

// An offer for one way of paying (UPI, cards, one bank's cards): checkout shows only that way, but the browser is
// not to be trusted with it. Once the payment is known, one that came another way is marked on the order
// (coupon.payMismatch) and logged, so the discount can be looked into; the order itself goes ahead.
async function checkOfferPayment(o) {
  const need = o.coupon?.pay;
  const p = o.payment;
  if (!need || !p?.method) return;
  if (p.method === need.method && (!need.bank || p.card?.issuer === need.bank)) return;
  await Orders.updateOne({ _id: o._id }, { $set: { 'coupon.payMismatch': true } });
  console.warn(`⚠  Order ${o.orderId || o._id}: coupon ${o.coupon.code} is for ${need.bank || ''} ${need.method}, but it was paid by ${p.card?.issuer || ''} ${p.method}.`);
}

// WhatsApp update for the status an order has just reached (backend/whatsapp.js). Not awaited: an order never waits
// for WhatsApp. What happened is kept on the order (whatsapp.<status>) so the console shows whether the customer was told.
function notifyWhatsApp(order, stage) {
  sendOrderUpdate(order, stage)
    .then(async (r) => {
      if (r.skipped) return;
      if (!r.ok) console.error(`WhatsApp update not sent (order ${order.orderId}, ${stage}): ${r.error}`);
      const note = { ok: r.ok, template: r.template, at: new Date(), ...(r.ok ? { messageId: r.messageId } : { error: r.error }) };
      await Orders.updateOne({ _id: order._id }, { $set: { [`whatsapp.${stage}`]: note } });
      broadcast('whatsapp', { orderId: order.orderId, stage, ok: r.ok });
    })
    .catch((e) => console.error('WhatsApp update failed:', e.message));
}

// Mark a Razorpay order paid exactly once (browser confirmation and webhook can race) and give it an order ID.
async function markPaid(rOrder, rPay, via) {
  const now = new Date();
  const claimed = await Orders.findOneAndUpdate(
    { razorpayOrderId: rOrder, paymentStatus: { $ne: 'paid' } },
    { $set: { paymentStatus: 'paid', paymentId: rPay, paidVia: via, paidAt: now, stage: 'accepted', 'stageDates.accepted': now, updatedAt: now } },
    { returnDocument: 'after' }
  );
  if (claimed) {
    const orderId = await nextOrderId(); // the sequence only advances for real, paid orders
    await Orders.updateOne({ _id: claimed._id }, { $set: { orderId } });
    await spendTicket({ ...claimed, orderId }).catch((e) => console.error('Coupon number not marked used:', e.message));
    broadcast('order', { orderId, name: claimed.customer.name, amount: claimed.amount, qty: claimed.qty });
    // method, fee and bank reference for the Payments page; then an offer for one way of paying is checked (not awaited)
    refreshPayment(claimed).then(() => checkOfferPayment({ ...claimed, orderId })).catch(() => {});
    notifyWhatsApp({ ...claimed, orderId }, 'accepted'); // "your order is placed"
    return { ...claimed, orderId };
  }
  // already paid by the other path — wait briefly for its order ID
  for (let i = 0; i < 20; i++) {
    const o = await Orders.findOne({ razorpayOrderId: rOrder });
    if (!o) return null;
    if (o.orderId) return o;
    await new Promise((r) => setTimeout(r, 100));
  }
  return Orders.findOne({ razorpayOrderId: rOrder });
}

// A payment can go through at Razorpay while our order still says pending, cancelled or failed: the customer closed
// the payment window and then approved it in their UPI app, the page was lost on the way back from that app, or the
// webhook never arrived. Razorpay is the one that knows, so the order is looked up there and, when it holds a captured
// payment for the full amount that has not been refunded, marked paid like any other. Returns every attempt.
const UNPAID = ['pending', 'cancelled', 'failed'];
async function reconcilePayment(o) {
  const attempts = await refreshPayment(o);
  if (!UNPAID.includes(o.paymentStatus)) return attempts;
  const paise = Math.round(o.amount * 100);
  const got = attempts.find((p) => p.status === 'captured' && p.currency === 'INR' && Math.round(p.amount * 100) === paise && !p.refunded);
  if (got) {
    const paid = await markPaid(o.razorpayOrderId, got.id, 'reconcile');
    if (paid) {
      console.warn(`⚠  Payment ${got.id} was captured at Razorpay but order ${o.razorpayOrderId} said "${o.paymentStatus}" — now paid as ${paid.orderId}.`);
      Object.assign(o, paid);
    }
  }
  return attempts;
}
// Unpaid orders of the last three days are checked again: every round in their first hour, then once an hour.
async function reconcileSweep() {
  const now = Date.now();
  const open = await Orders.find({ razorpayOrderId: { $type: 'string' }, paymentStatus: { $in: UNPAID }, createdAt: { $gte: new Date(now - 3 * 86400e3) } })
    .sort({ createdAt: -1 }).limit(300).toArray();
  for (const o of open) {
    const gap = now - o.createdAt.getTime() < 3600e3 ? 4 * 60e3 : 3600e3;
    if (o.payCheckedAt && now - o.payCheckedAt.getTime() < gap) continue;
    try {
      await reconcilePayment(o);
      await Orders.updateOne({ _id: o._id }, { $set: { payCheckedAt: new Date() } });
    } catch (e) {
      console.error('Payment check failed:', e.message); // Razorpay cannot be reached: the next round tries again
      break;
    }
  }
}
if (PAYMENTS_ON) {
  const sweep = () => reconcileSweep().catch((e) => console.error('Payment check failed:', e.message));
  setTimeout(sweep, 20e3).unref();
  setInterval(sweep, 5 * 60e3).unref();
}

// The browser holds a random write token. Admin responses never expose it.
function draftId(token) {
  return typeof token === 'string' && /^[a-f0-9]{32}$/.test(token)
    ? crypto.createHash('sha256').update(token).digest('hex') : null;
}

// Express resolves the client through the configured trusted proxy chain.
function checkoutIp(req) {
  const ip = String(req.ip || '').replace(/^::ffff:/i, '');
  return isIP(ip) ? ip : null;
}

// Live user count on the home page ("1,50,113 users · still counting"): every page view of the site (the visit
// counter, /api/visit) added to ENROLLED_BASE — the users before / outside this website (kits given out at schools,
// marketplace orders): 1,50,112 unless the ENROLLED_BASE setting says otherwise. Kept for half a minute.
const baseSetting = parseInt(process.env.ENROLLED_BASE, 10);
const ENROLLED_BASE = Number.isFinite(baseSetting) && baseSetting >= 0 ? baseSetting : 150112;
let enrolled = { at: 0, count: 0 };
app.get('/api/enrolled', limit(240, 60000), async (_req, res) => {
  if (Date.now() - enrolled.at > 30e3) {
    const [row] = await VisitDays.aggregate([{ $group: { _id: null, views: { $sum: '$views' } } }]).toArray();
    enrolled = { at: Date.now(), count: ENROLLED_BASE + (row?.views || 0) };
  }
  res.set('Cache-Control', 'public, max-age=30').json({ count: enrolled.count });
});

app.post('/api/checkout-drafts', limit(180, 60000), async (req, res) => {
  const { token, revision, customer: input } = req.body || {};
  const id = draftId(token);
  // DPDP Act, 2023: a draft is kept only with the visitor's own opt-in (the consent box). Unticking it deletes the draft.
  if (id && req.body?.consent === false) {
    await Drafts.deleteOne({ _id: id });
    return res.status(204).end();
  }
  if (req.body?.consent !== true) return res.status(400).json({ error: 'Saving checkout progress needs your consent.' });
  if (!id || !Number.isSafeInteger(revision) || revision < 1 || !input || typeof input !== 'object') {
    return res.status(400).json({ error: 'Invalid checkout details.' });
  }
  const { customer } = cleanCustomer(input);
  const number = digits(str(input.phone, 20)).slice(0, 15);
  const dial = /^\+\d{1,3}$/.test(str(input.dial, 4)) ? input.dial : '+91';
  customer.phone = number ? dial + number : '';
  delete customer.phone10;
  delete customer.email;
  const now = new Date();
  const plan = PLANS[Object.hasOwn(PLANS, str(req.body.plan, 30)) ? req.body.plan : 'kit'];
  const qty = plan.kit ? Math.min(MAX_QTY, Math.max(1, parseInt(req.body.qty, 10) || 1)) : 1;
  const ipAddress = checkoutIp(req);
  const values = { revision, customer, item: plan.name, qty, consent: { agreed: true, at: now }, updatedAt: now, expiresAt: new Date(+now + 30 * 86400e3) };
  if (ipAddress) values.ipAddress = ipAddress;
  values.country = await countryOf(req); // which country's list the draft shows in (Nepal → the Nepal office's list)
  // Student offer: the student details typed so far (the admin's "Student details" page). Kept as typed, each cut to
  // its limit: they are checked in full only when the order is placed (cleanStudent).
  const st = req.body.student;
  if (st && typeof st === 'object') {
    const nepal = /^\+977/.test(str(st.phone, 20)); // a student in Nepal: the number keeps its own country code
    const number = digits(str(st.phone, 20).replace(/^\+(?:977|91)/, '')).slice(0, 10);
    values.student = {
      firstName: str(st.firstName, 60), lastName: str(st.lastName, 60), phone: number ? (nepal ? '+977' : '+91') + number : '',
      level: str(st.level, 60), institution: str(st.institution, 120),
    };
  }
  try {
    await Drafts.updateOne({ _id: id, revision: { $lt: revision } }, { $set: values }, { upsert: true });
  } catch (err) {
    if (err.code !== 11000) throw err;
    // A newer snapshot may already exist, or two first writes may race.
    await Drafts.updateOne({ _id: id, revision: { $lt: revision } }, { $set: values });
  }
  res.status(204).end();
});

// "Apply coupon" on the order summary: what the code takes off this order (the order itself is priced again in
// /api/orders/create, which is what counts)
app.post('/api/coupons/check', limit(30, 10 * 60e3), async (req, res) => {
  const plan = PLANS[Object.hasOwn(PLANS, str(req.body?.plan, 30)) ? req.body.plan : 'kit'];
  const pack = (plan.kit && !plan.single && packOf(req.body?.pack)) || null;
  const student = plan.kit && !plan.single && req.body?.student === true;
  const qty = pack ? 1 : plan.kit && !student ? Math.min(MAX_QTY, Math.max(1, parseInt(req.body?.qty, 10) || 1)) : 1;
  const kp = plan.single ? SINGLE_PRICES : kitPricesFor(plan.kit ? await countryOf(req) : 'IN');
  const amount = pack ? packPrice(pack, kp) : (plan.kit ? (student ? kp.student : kp.other) : plan.price) * qty;
  const ticket = ticketCode(req.body?.code);
  const coupon = ticket ? ticketFor(ticket, amount, { qty, pack, kit: plan.kit }) : await couponFor(req.body?.code, amount, digits(req.body?.phone).slice(-10), pack, kp, plan.kit ? (pack ? pack.students + pack.parents : qty) : 0);
  if (coupon.error) return res.status(400).json({ error: coupon.error, ...(coupon.packs ? { packs: coupon.packs } : {}) });
  const busy = ticket && (await ticketBusy(ticket, digits(req.body?.phone).slice(-10) || null));
  if (busy) return res.status(409).json({ error: busy });
  const fees = couponFees(coupon, plan);
  res.json({ ok: true, code: coupon.code, discount: coupon.discount, fees, amount: amount - coupon.discount + fees, ...(coupon.ticket ? { ticket: true } : {}), ...(coupon.pay ? { pay: coupon.pay } : {}), ...(coupon.packs ? { packs: coupon.packs } : {}), ...(coupon.each ? { each: coupon.each, kitMrp: coupon.unit } : {}), ...(pack ? { item: { name: packShort(pack.key.split(',')[0]), students: pack.students, parents: pack.parents } } : {}) });
});

// Offers shown on the site (the home page's price card and the checkout's coupon list, each with an Apply button):
// the coupon codes switched to "Show on the website" in the admin console, and the codes in COUPONS marked
// "show": true. Only codes that would work right now are listed (not paused, ended or used up). The list says what
// each code takes off; the discount itself is still worked out by /api/coupons/check and /api/orders/create.
let offersCache = { at: 0, items: [] };
const forgetOffers = () => (offersCache.at = 0);
async function shownOffers() {
  if (Date.now() - offersCache.at < 30e3) return offersCache.items;
  const saved = await Coupons.find({ show: true, active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).sort({ createdAt: -1 }).limit(12).toArray();
  const capped = saved.filter((c) => c.limit).map((c) => c._id);
  const used = capped.length
    ? await Orders.aggregate([{ $match: { 'coupon.code': { $in: capped }, 'coupon.ticket': { $ne: true }, stage: { $in: STAGES } } }, { $group: { _id: '$coupon.code', n: { $sum: 1 } } }]).toArray()
    : [];
  const open = saved.filter((c) => !c.limit || (used.find((u) => u._id === c._id)?.n || 0) < c.limit);
  // a code in COUPONS is listed only while no code of that name was made in the admin console (that one is used instead)
  const fixedCodes = Object.keys(COUPON_LIST).filter((code) => COUPON_LIST[code]?.show === true);
  const taken = fixedCodes.length ? (await Coupons.find({ _id: { $in: fixedCodes } }, { projection: { _id: 1 } }).toArray()).map((c) => c._id) : [];
  const fixed = fixedCodes.filter((code) => !taken.includes(code)).map((code) => ({ _id: code, ...COUPON_LIST[code], fees: COUPON_LIST[code].fees !== false }));
  const items = [...open, ...fixed]
    .filter((c) => c.percent > 0 || c.off > 0)
    .map((c) => ({
      code: c._id, type: c.percent ? 'percent' : 'off', value: Number(c.percent || c.off), max: (c.percent && Number(c.max)) || null, min: Number(c.min) || null,
      once: c.once === true, fees: c.fees === true, expiresAt: c.expiresAt || null, pay: cleanPay(c.pay), packs: cleanPacks(c.packs), note: str(c.note, 40) || null,
    }));
  offersCache = { at: Date.now(), items };
  return items;
}
app.get('/api/offers', limit(240, 10 * 60e3), async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  // rzpKey: Razorpay's key id (public: every checkout is opened with it) — the EMI and pay-later widget under the price needs it
  res.json({ items: await shownOffers(), fee: DELIVERY_FEE + HANDLING_FEE, rzpKey: PAYMENTS_ON ? RAZORPAY_KEY_ID : '' });
});

// 1) start an order: validate, price on the server, create the Razorpay order
app.post('/api/orders/create', limit(15, 10 * 60e3), async (req, res) => {
  if (!PAYMENTS_ON && !TEST_ORDERS) {
    return res.status(503).json({ error: 'Online payment is unavailable right now, so your order was not placed. Please try again in a little while.' });
  }
  const planKey = Object.hasOwn(PLANS, str(req.body?.plan, 30)) ? str(req.body?.plan, 30) : 'kit';
  const plan = PLANS[planKey];
  // a student offer picked on the offers page: it decides the number of kits and the price
  const pack = packOf(req.body?.pack);
  if (pack === false || (pack && (!plan.kit || plan.single))) return res.status(400).json({ error: 'That offer is no longer available. Please go back and pick an offer again.' });
  if (pack && req.body?.student == null) return res.status(400).json({ error: 'This offer is for students. Please fill in the student details to continue.' });
  const qty = pack ? pack.students + pack.parents : plan.kit ? Math.min(MAX_QTY, Math.max(1, parseInt(req.body?.qty, 10) || 1)) : 1;
  const { customer, bad } = cleanCustomer(req.body?.customer);
  if (bad.length) return res.status(400).json({ error: 'Please check: ' + bad.join(', ') });
  // the kit is sold at the regular price; the student offer applies only with complete student details
  const claimsStudent = plan.kit && !plan.single && req.body?.student != null;
  const st = claimsStudent ? cleanStudent(req.body.student) : null;
  if (claimsStudent && !st) return res.status(400).json({ error: 'To get the student offer, please fill in your name, level of education, date of birth and school or college name.' });
  const cs = cleanConsent(req.body?.consent, st?.student, Date.now());
  if (cs.error) return res.status(400).json({ error: cs.error });
  // the student offer is one kit per student; more kits are bought at the regular price
  if (st && !pack && qty > 1) return res.status(400).json({ error: 'The student offer is for one kit per student. Set the quantity to 1, or choose the standard offer to order more.' });
  if (st && !pack && (await Orders.findOne({ 'student.idKey': st.student.idKey, stage: { $in: FLOW } }, { projection: { _id: 1 } })))
    return res.status(409).json({ error: 'The student offer has already been used for this student. You can still order with the standard offer.' });
  // the kit's price follows the visitor's country (India, Nepal, or the dollar prices everywhere else); the server works it out, never the browser
  const country = plan.kit && !plan.single ? await countryOf(req) : 'IN';
  const kp = plan.single ? SINGLE_PRICES : kitPricesFor(country);
  const listAmount = pack ? packPrice(pack, kp) : (plan.kit ? (st ? kp.student : kp.other) : plan.price) * qty;
  // a coupon typed on the order summary comes off that price; a code that cannot be used stops the order, so nobody
  // pays more than the summary showed
  const ticket = ticketCode(req.body?.coupon);
  const coupon = ticket ? ticketFor(ticket, listAmount, { qty, pack, kit: plan.kit }) : str(req.body?.coupon, 30) ? await couponFor(req.body.coupon, listAmount, customer.phone10, pack, kp, plan.kit ? (pack ? pack.students + pack.parents : qty) : 0) : null;
  if (coupon?.error) return res.status(400).json({ error: `${coupon.error} Remove the coupon and try again.` });
  if (ticket && !(await holdTicket(ticket, customer.phone10)))
    return res.status(409).json({ error: `${(await ticketBusy(ticket, customer.phone10)) || 'This coupon number cannot be used right now.'} Remove the coupon and try again.` });
  const fees = couponFees(coupon, plan); // delivery + handling, charged only with a coupon
  const amount = listAmount - (coupon?.discount || 0) + fees;
  const unitPrice = listAmount / qty; // for a student offer: the price shared over its kits
  const now = new Date();
  // with payments on, the X3 order ID is created only after the payment is verified
  const orderId = PAYMENTS_ON ? null : await nextOrderId();
  const checkoutDraftId = draftId(req.body?.draftToken);
  const doc = {
    ...(orderId ? { orderId } : {}),
    ...(checkoutDraftId ? { checkoutDraftId } : {}),
    ipAddress: checkoutIp(req),
    item: plan.name,
    plan: planKey,
    qty,
    unitPrice,
    mrp: Math.round((plan.kit ? kp.mrp : plan.price) * qty * 100) / 100,
    ...(plan.kit && !plan.single && kp !== KIT_PRICES.IN ? { priceList: country } : {}),
    ...(st ? { offer: 'student', student: st.student } : {}),
    ...(pack ? { pack: { key: pack.key, name: pack.name, students: pack.students, parents: pack.parents } } : {}),
    ...(coupon ? { coupon: { code: coupon.code, discount: coupon.discount, ...(coupon.ticket ? { ticket: true } : {}), ...(coupon.pay ? { pay: coupon.pay } : {}) } } : {}),
    ...(fees ? { fees: { delivery: DELIVERY_FEE, handling: HANDLING_FEE } } : {}),
    // ordered from /sheru-bhai-checkout (the Sheru Bhai website): the club card is part of this order
    ...(req.body?.source === 'sheru-bhai' ? { source: 'sheru-bhai' } : {}),
    amount,
    currency: 'INR',
    customer,
    consent: { ...cs.consent, ip: checkoutIp(req) },
    paymentStatus: PAYMENTS_ON ? 'pending' : 'not_required',
    stage: PAYMENTS_ON ? 'payment_pending' : 'accepted',
    stageDates: PAYMENTS_ON ? {} : { accepted: now },
    createdAt: now,
    updatedAt: now,
  };
  if (PAYMENTS_ON) {
    try {
      const rp = await razorpay('/orders', { amount: amount * 100, currency: 'INR', receipt: `x3_${Date.now()}`, notes: { item: plan.name, plan: planKey, ...(pack ? { offer: pack.name } : {}), ...(coupon ? { coupon: coupon.code } : {}), qty: String(qty), customer: customer.name, mobile: customer.phone, pin: customer.pin } });
      doc.razorpayOrderId = rp.id;
    } catch (e) {
      console.error('Razorpay order failed:', e.message);
      if (ticket) await releaseTicket(ticket);
      return res.status(502).json({ error: 'Could not start the payment. Please try again.' });
    }
  }
  if (st?.photo) {
    const saved = await StudentIds.insertOne({ ...st.photo, createdAt: now });
    doc.student = { ...doc.student, photoId: String(saved.insertedId) };
  }
  await Orders.insertOne(doc);
  if (ticket && PAYMENTS_ON) await Tickets.updateOne({ _id: ticket, status: 'held' }, { $set: { razorpayOrderId: doc.razorpayOrderId } });
  if (ticket && !PAYMENTS_ON) await spendTicket(doc);
  if (!PAYMENTS_ON) broadcast('order', { orderId, name: customer.name, amount, qty });
  res.json({
    orderId, // null until paid when payments are on
    ...(orderId ? { cardToken: clubToken(orderId) } : {}),
    amount,
    qty,
    payment: PAYMENTS_ON ? { keyId: RAZORPAY_KEY_ID, razorpayOrderId: doc.razorpayOrderId, amountPaise: amount * 100, ...(coupon?.pay ? { only: coupon.pay } : {}) } : null,
  });
});

// 2) confirm the payment: verify Razorpay's signature with the secret, then mark paid
app.post('/api/orders/verify', limit(30, 10 * 60e3), async (req, res) => {
  if (!PAYMENTS_ON) return res.status(400).json({ error: 'Payments are not enabled' });
  const { razorpay_order_id: rOrder, razorpay_payment_id: rPay, razorpay_signature: rSig } = req.body || {};
  if (![rOrder, rPay, rSig].every((v) => typeof v === 'string' && v.length < 200))
    return res.status(400).json({ error: 'Invalid payment response' });
  const expected = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(`${rOrder}|${rPay}`).digest('hex');
  const valid = expected.length === rSig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(rSig));
  if (!valid) {
    await Orders.updateOne({ razorpayOrderId: rOrder }, { $set: { paymentStatus: 'failed_verification', updatedAt: new Date() } });
    return res.status(400).json({ error: 'Payment could not be verified' });
  }
  const o = await markPaid(rOrder, rPay, 'checkout');
  if (!o) return res.status(404).json({ error: 'Order not found' });
  res.json({ ok: true, orderId: o.orderId, paymentId: o.paymentId, amount: o.amount, cardToken: clubToken(o.orderId) });
});

// payment window closed / failed → keep a record
app.post('/api/orders/payment-failed', limit(30, 10 * 60e3), async (req, res) => {
  const rOrder = str(req.body?.razorpayOrderId, 100);
  if (rOrder) {
    const o = await Orders.findOneAndUpdate(
      { razorpayOrderId: rOrder, paymentStatus: 'pending' },
      { $set: { paymentStatus: str(req.body?.reason, 40) === 'cancelled' ? 'cancelled' : 'failed', updatedAt: new Date() } }
    );
    if (o?.coupon?.ticket) await releaseTicket(o.coupon.code, rOrder); // the number is free again
  }
  res.json({ ok: true });
});

// tracking: order ID or 10-digit mobile number
app.get('/api/track', limit(30, 10 * 60e3), async (req, res) => {
  const q = str(req.query.q, 40);
  if (!q) return res.status(400).json({ error: 'Enter an order ID or mobile number' });
  const phone = digits(q);
  const visible = { stage: { $in: STAGES } }; // paid (or no-payment test) orders only
  let o;
  const looksPhone = !/[a-z]/i.test(q) && (/^(91)?[6-9]\d{9}$/.test(phone) || (q.trim().startsWith('+') && phone.length >= 8 && phone.length <= 15));
  if (looksPhone) {
    o = await Orders.find({ 'customer.phone10': phone.slice(-10), ...visible }).sort({ createdAt: -1 }).limit(1).next();
  } else {
    o = await Orders.findOne({ orderId: { $regex: `^${q.replace(/[^a-z0-9-]/gi, '')}$`, $options: 'i' }, ...visible });
  }
  if (!o) return res.status(404).json({ error: 'Not found' });
  res.json(publicOrder(o));
});

// The last step of the checkout for a visitor in Nepal (frontend/src/checkout.js: isNepal): the same details as an
// order — delivery details, the student's details on the student route, the kit and offer picked — saved for the
// Nepal office instead of being paid for. No Razorpay order is made and nothing is charged. Shown at once in the
// Nepal list of the admin console and of the Nepal office manager. Submitting again from the same checkout updates
// the entry (same reference).
app.post('/api/nepal-enquiries', limit(8, 10 * 60e3), async (req, res) => {
  const b = req.body || {};
  const c = b.customer && typeof b.customer === 'object' ? b.customer : {};
  const number = digits(str(c.phone, 20)).slice(0, 15);
  const dial = /^\+\d{1,3}$/.test(str(c.dial, 4)) ? c.dial : '+977';
  const customer = {
    name: str(c.name, 80), phone: number ? dial + number : '', pin: digits(c.pin).slice(0, 6),
    state: str(c.state, 60), district: str(c.district, 60), taluk: str(c.taluk, 60), area: str(c.area, 100), address: str(c.address, 200),
  };
  const bad = [];
  if (customer.name.length < 2) bad.push('name');
  if (number.length < 6 || number.length + dial.length - 1 > 15) bad.push('mobile number');
  if (!/^\d{5,6}$/.test(customer.pin)) bad.push('postal code');
  for (const [key, label] of [['state', 'province'], ['district', 'district'], ['taluk', 'municipality'], ['area', 'area'], ['address', 'address']]) if (customer[key].length < 2) bad.push(label);
  if (bad.length) return res.status(400).json({ error: 'Please check: ' + bad.join(', ') });
  let student = null;
  if (b.student && typeof b.student === 'object') {
    const st = b.student;
    const nepal = /^\+977/.test(str(st.phone, 20));
    const mobile = digits(str(st.phone, 20).replace(/^\+(?:977|91)/, '')).slice(0, 10);
    student = { firstName: str(st.firstName, 60), lastName: str(st.lastName, 60), phone: mobile ? (nepal ? '+977' : '+91') + mobile : '', level: str(st.level, 60), institution: str(st.institution, 120) };
    if (student.firstName.length < 2 || student.level.length < 2 || student.institution.length < 3) return res.status(400).json({ error: 'Please fill in the student’s name, level of education and school or college.' });
  }
  // DPDP Act, 2023: kept only with the visitor's own tick on the order summary
  const cs = cleanConsent(b.consent, student, Date.now());
  if (cs.error) return res.status(400).json({ error: cs.error });
  const plan = PLANS[Object.hasOwn(PLANS, str(b.plan, 30)) ? b.plan : 'kit'];
  const pack = packOf(b.pack) || null;
  const qty = pack ? pack.students + pack.parents : plan.kit ? Math.min(MAX_QTY, Math.max(1, parseInt(b.qty, 10) || 1)) : 1;
  const now = new Date();
  const checkoutDraftId = draftId(b.draftToken) || crypto.randomBytes(32).toString('hex');
  const had = await NepalLeads.findOne({ checkoutDraftId }, { projection: { ref: 1 } });
  // the reference the visitor quotes to the office: five characters without the look-alikes (0/O, 1/I)
  const ref = had?.ref || 'NP-' + Array.from(crypto.randomBytes(5), (n) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join('');
  const ipAddress = checkoutIp(req);
  await NepalLeads.updateOne(
    { checkoutDraftId },
    {
      $set: {
        customer, item: plan.name, qty, country: await countryOf(req), consent: { ...cs.consent, ip: ipAddress }, updatedAt: now,
        ...(student ? { student } : {}), ...(pack ? { pack: { key: pack.key, name: pack.name } } : {}), ...(ipAddress ? { ipAddress } : {}),
      },
      $setOnInsert: { ref, createdAt: now },
    },
    { upsert: true }
  );
  broadcast('nepal', { name: customer.name, city: customer.district });
  res.json({ ok: true, ref });
});

// "Ask us" requests: name, email and the question. Listed in the admin page under Requests.
app.post('/api/requests', limit(8, 10 * 60e3), async (req, res) => {
  const name = str(req.body?.name, 80);
  const email = str(req.body?.email, 120).toLowerCase();
  const message = str(req.body?.message, 1000);
  if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || message.length < 5) return res.status(400).json({ error: 'Invalid' });
  await Requests.insertOne({ name, email, message, done: false, createdAt: new Date() });
  broadcast('request', { name });
  res.json({ ok: true });
});

/* ---------------- visitor count ----------------
   Each page of the site sends one small request when it opens. Bots and crawlers are not counted. */
const BOT_UA = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|pingdom|uptime|curl|wget|python|axios|node-fetch|go-http/i;
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
function visitorAddress(req) {
  const first = String(req.get('x-vercel-forwarded-for') || req.get('x-real-ip') || req.get('x-forwarded-for') || '').split(',')[0].trim();
  return first || String(req.ip || '');
}
app.post('/api/visit', limit(120, 10 * 60e3), async (req, res) => {
  const ua = String(req.get('user-agent') || '');
  if (!ua || BOT_UA.test(ua)) return res.status(204).end();
  const day = today();
  const hash = crypto.createHash('sha256').update(`${ADMIN_TOKEN_SECRET}|${day}|${visitorAddress(req)}|${ua}`).digest('base64url');
  let isNew = false;
  try {
    await VisitSeen.insertOne({ _id: hash, at: new Date() });
    isNew = true;
  } catch (e) {
    if (e?.code !== 11000) throw e; // 11000: already counted today
  }
  await VisitDays.updateOne({ _id: day }, { $inc: { views: 1, visitors: isNew ? 1 : 0 } }, { upsert: true });
  res.status(204).end();
});

/* ---------------- customer reviews of the kit ----------------
   Only a customer whose order has been delivered can review it, and must give the order ID together with the
   mobile number on that order. One review per order. Reviews start as "pending" and appear on the site (and in
   the product's star rating for search engines) only after an admin approves them. */
const reviewName = (full) => {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'Verified buyer';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};
const publicReview = (r) => ({ name: r.name, city: r.city || '', rating: r.rating, text: r.text, date: r.createdAt });
app.post('/api/kit-reviews', limit(8, 10 * 60e3), async (req, res) => {
  const orderId = str(req.body?.orderId, 40).replace(/^#/, '');
  const phone10 = digits(req.body?.phone).slice(-10);
  const rating = Number(req.body?.rating);
  const text = str(req.body?.text, 600).replace(/\s+\n/g, '\n');
  if (!/^[a-z0-9-]{4,40}$/i.test(orderId) || phone10.length !== 10) return res.status(400).json({ error: 'Enter your order ID and the mobile number used for the order.' });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Choose a star rating.' });
  if (text.length < 10) return res.status(400).json({ error: 'Write a few words about the kit (at least 10 characters).' });
  const o = await Orders.findOne({ orderId: { $regex: `^${orderId.replace(/[^a-z0-9-]/gi, '')}$`, $options: 'i' }, 'customer.phone10': phone10 });
  if (!o) return res.status(404).json({ error: 'We could not match that order ID and mobile number.' });
  if (o.stage !== 'delivered') return res.status(409).json({ error: 'You can review the kit once your order has been delivered.' });
  try {
    await Reviews.insertOne({
      orderId: o.orderId,
      rating,
      text,
      name: reviewName(o.customer?.name),
      city: str(o.customer?.district, 60),
      status: 'pending',
      createdAt: new Date(),
    });
  } catch (e) {
    if (e?.code === 11000) return res.status(409).json({ error: 'A review for this order has already been sent. Thank you!' });
    throw e;
  }
  broadcast('review', { name: reviewName(o.customer?.name), rating });
  res.json({ ok: true });
});
// approved reviews for the site: the latest few, plus the count and average of all approved ones
app.get('/api/kit-reviews', limit(240, 10 * 60e3), async (_req, res) => {
  const [items, [sum]] = await Promise.all([
    Reviews.find({ status: 'approved' }).sort({ createdAt: -1 }).limit(12).toArray(),
    Reviews.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: null, count: { $sum: 1 }, avg: { $avg: '$rating' } } }]).toArray(),
  ]);
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ count: sum?.count || 0, average: sum ? Math.round(sum.avg * 10) / 10 : 0, items: items.map(publicReview) });
});

/* ---------------- admin ---------------- */
app.post('/api/admin/login', limit(20, 15 * 60e3), async (req, res) => {
  const ip = req.ip;
  const a = loginAttempts.get(ip) || { n: 0, until: 0 };
  if (Date.now() < a.until) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const pw = String(req.body?.password || '');
  const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 120);
  const af = accountFails.get(email);
  if (af && af.reset > Date.now() && af.n >= ACCOUNT_FAILS) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.' });
  const admin = email && pw.length <= 200 ? await Admins.findOne({ email }) : null;
  // the slow hash check always runs, so an unknown email takes as long as a wrong password
  const ok = (await verifyPassword(pw.slice(0, 200), admin ? admin.password : NO_ADMIN)) && Boolean(admin);
  if (!ok) {
    a.n += 1;
    if (a.n >= 5) {
      a.until = Date.now() + 5 * 60e3;
      a.n = 0;
    }
    loginAttempts.set(ip, a);
    if (email) {
      if (accountFails.size > 20000) accountFails.clear();
      const f = af && af.reset > Date.now() ? af : { n: 0, reset: Date.now() + 15 * 60e3 };
      f.n += 1;
      accountFails.set(email, f);
      if (f.n === ACCOUNT_FAILS) console.warn(`⚠  ${ACCOUNT_FAILS} wrong passwords for one admin account in 15 minutes — sign-in to it is paused.`);
    }
    return res.status(401).json({ error: 'Incorrect email or password' });
  }
  loginAttempts.delete(ip);
  accountFails.delete(email);
  const role = admin.role === 'nepal' ? 'nepal' : 'admin';
  setSessionCookie(res, makeToken(role, email), SESSION_HOURS * 3600);
  res.json({ ok: true, role });
});

/* One sign-in for both admin panels (the combined website). A platform super admin already signed in to the LMS
   admin (/admin on this same address) opens this console without a second password: the browser hands over its LMS
   sign-in, and this server asks the LMS API whose it is. Nothing the browser says about itself is believed, only
   the LMS's own answer, and only a superadmin gets a session here. Off (404) unless LMS_API_URL is set. */
const LMS_API = LMS_API_URL.trim().replace(/\/+$/, '');
app.post('/api/admin/sso', limit(20, 15 * 60e3), async (req, res) => {
  if (!LMS_API) return res.status(404).json({ error: 'Not found' });
  if (req.get('X-Requested-With') !== 'x3-admin') return res.status(403).json({ error: 'Forbidden' });
  const token = String(req.body?.token || '');
  if (token.length > 2000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return res.status(401).json({ error: 'Login required' });
  let who;
  try {
    const r = await fetch(`${LMS_API}/auth/admin/me`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (r.status === 401 || r.status === 403) return res.status(401).json({ error: 'Login required' });
    if (!r.ok) throw new Error(`LMS API ${r.status}`);
    who = await r.json();
  } catch (err) {
    console.warn('⚠  Admin single sign-in: the LMS API did not answer —', err.message);
    return res.status(502).json({ error: 'The sign-in service is unavailable. Please try again shortly.' });
  }
  const email = String(who?.email || '').trim().toLowerCase().slice(0, 120);
  if (who?.role !== 'superadmin' || !email) return res.status(403).json({ error: 'Your account cannot open this.' });
  setSessionCookie(res, makeToken('admin', email), SESSION_HOURS * 3600);
  res.json({ ok: true, role: 'admin' });
});

app.get('/api/admin/me', requireStaff, (req, res) => res.json({ ok: true, role: req.role }));

app.post('/api/admin/logout', (req, res) => {
  const [payload, sig] = readCookie(req, COOKIE).split('.');
  if (sig && validToken(`${payload}.${sig}`)) {
    try {
      revoked.set(sig, JSON.parse(Buffer.from(payload, 'base64url').toString()).exp);
    } catch {}
  }
  setSessionCookie(res, '', 0);
  res.json({ ok: true });
});

/* ---------------- report periods (Indian time) ----------------
   today · yesterday · 7d (the last 7 days, today included) · 30d · all. Each period also knows the one before it
   (yesterday for today, the 7 days before for 7d …) so the dashboard can show the change. */
const PERIODS = ['today', 'yesterday', '7d', '30d', 'all'];
const istDay = (offset = 0) => new Date(Date.now() + offset * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const istStart = (day) => new Date(`${day}T00:00:00+05:30`);
function periodBounds(period) {
  const p = PERIODS.includes(period) ? period : 'all';
  if (p === 'all') return { p, from: null, to: null, prev: null, days: null };
  const span = { today: 1, yesterday: 1, '7d': 7, '30d': 30 }[p];
  const endOffset = p === 'yesterday' ? -1 : 0; // the last day in the period
  const firstDay = istDay(endOffset - span + 1);
  const from = istStart(firstDay);
  const to = p === 'yesterday' ? istStart(istDay(0)) : null;
  const prevFrom = istStart(istDay(endOffset - 2 * span + 1));
  const days = Array.from({ length: span }, (_, i) => istDay(endOffset - span + 1 + i));
  const prevDays = Array.from({ length: span }, (_, i) => istDay(endOffset - 2 * span + 1 + i));
  return { p, from, to, prev: { from: prevFrom, to: from, days: prevDays }, days };
}
const createdIn = (from, to) => (from || to ? { createdAt: { ...(from ? { $gte: from } : {}), ...(to ? { $lt: to } : {}) } } : {});

async function periodFigures(from, to, days) {
  const when = createdIn(from, to);
  const [agg] = await Orders.aggregate([
    { $match: when },
    {
      $facet: {
        confirmed: [{ $match: { stage: { $in: STAGES } } }, { $group: { _id: null, n: { $sum: 1 }, kits: { $sum: { $cond: [{ $in: [{ $ifNull: ['$plan', 'kit'] }, ['kit', 'kit-single']] }, { $ifNull: ['$qty', 1] }, 0] } } } }],
        pay: [{ $match: { razorpayOrderId: { $type: 'string' } } }, { $group: { _id: '$paymentStatus', n: { $sum: 1 }, amount: { $sum: '$amount' } } }],
        paid: [{ $match: { paymentStatus: 'paid', razorpayOrderId: { $type: 'string' } } }, { $group: { _id: null, n: { $sum: 1 }, amount: { $sum: '$amount' } } }],
        delivered: [{ $match: { stage: 'delivered' } }, { $count: 'n' }],
        returned: [{ $match: { stage: 'returned' } }, { $count: 'n' }],
        // confirmed orders by where they are from: India (the rupee price list, an Indian number) and Nepal
        india: [{ $match: { stage: { $in: STAGES }, priceList: { $in: [null, 'IN'] }, 'customer.phone': { $not: NP_PHONE } } }, { $count: 'n' }],
        nepal: [{ $match: { stage: { $in: STAGES }, $or: [{ priceList: 'NP' }, { 'customer.phone': NP_PHONE }] } }, { $count: 'n' }],
      },
    },
  ]).toArray();
  // Nepal takes no payment online: the details sent on the checkout's last step are that country's orders (admin → Nepal)
  const nepalSubmitted = await NepalLeads.countDocuments(when);
  const visitFilter = days ? { _id: { $in: days } } : {};
  const [v] = await VisitDays.aggregate([{ $match: visitFilter }, { $group: { _id: null, visitors: { $sum: '$visitors' }, views: { $sum: '$views' } } }]).toArray();
  const pay = (keys) => agg.pay.filter((g) => keys.includes(g._id)).reduce((a, g) => ({ n: a.n + g.n, amount: a.amount + g.amount }), { n: 0, amount: 0 });
  const orders = agg.confirmed[0]?.n || 0;
  const paid = agg.paid[0] || { n: 0, amount: 0 };
  const visitors = v?.visitors || 0;
  const tried = pay(['paid', 'pending', ...PAY_FAILED]);
  return {
    revenue: paid.amount,
    paidOrders: paid.n,
    orders,
    ordersIndia: agg.india[0]?.n || 0,
    ordersNepal: (agg.nepal[0]?.n || 0) + nepalSubmitted,
    kits: agg.confirmed[0]?.kits || 0,
    aov: paid.n ? Math.round(paid.amount / paid.n) : 0,
    visitors,
    views: v?.views || 0,
    conversion: visitors ? Math.round((orders / visitors) * 1000) / 10 : 0,
    pending: pay(['pending']),
    failed: pay(PAY_FAILED),
    successRate: tried.n ? Math.round((pay(['paid']).n / tried.n) * 100) : null,
    delivered: agg.delivered[0]?.n || 0,
    returned: agg.returned[0]?.n || 0,
  };
}
// the dashboard's key figures for one period, with the period before it for comparison
app.get('/api/admin/analytics', requireAdmin, async (req, res) => {
  const b = periodBounds(str(req.query.period, 10));
  const [now, prev, toDispatch, inTransit, openRequests, pendingReviews, [rating]] = await Promise.all([
    periodFigures(b.from, b.to, b.days),
    b.prev ? periodFigures(b.prev.from, b.prev.to, b.prev.days) : null,
    Orders.countDocuments({ stage: { $in: ['accepted', 'packed'] } }),
    Orders.countDocuments({ stage: 'dispatched' }),
    Requests.countDocuments({ done: { $ne: true } }),
    Reviews.countDocuments({ status: 'pending' }),
    Reviews.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]).toArray(),
  ]);
  res.json({
    period: b.p,
    ...now,
    prev: prev && { revenue: prev.revenue, orders: prev.orders, aov: prev.aov, kits: prev.kits, visitors: prev.visitors, views: prev.views, conversion: prev.conversion, successRate: prev.successRate },
    toDispatch,
    inTransit,
    openRequests,
    pendingReviews,
    rating: rating ? { avg: Math.round(rating.avg * 10) / 10, count: rating.n } : null,
  });
});

/* Microsoft Clarity: behaviour figures from its Data Export API (Clarity → Settings → Data export → API token).
   The API allows about 10 calls a day per project, so each range is cached for 3 hours. */
const CLARITY_PROJECT = process.env.CLARITY_PROJECT_ID || 'zswiqqfh02';
const CLARITY_TOKEN = process.env.CLARITY_API_TOKEN || '';
const clarityCache = new Map(); // days -> { at, data }
function clarityFigures(rows) {
  const by = {};
  for (const row of Array.isArray(rows) ? rows : []) by[row.metricName] = (row.information || [])[0] || {};
  const n = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
  const t = by.Traffic || {};
  const pct = (m) => n((by[m] || {}).sessionsWithMetricPercentage);
  return {
    sessions: n(t.totalSessionCount),
    bots: n(t.totalBotSessionCount),
    users: n(t.distantUserCount ?? t.distinctUserCount),
    pagesPerSession: n(t.pagesPerSessionPercentage ?? t.PagesPerSessionPercentage),
    scrollDepth: n((by.ScrollDepth || {}).averageScrollDepth),
    activeTime: n((by.EngagementTime || {}).activeTime),
    totalTime: n((by.EngagementTime || {}).totalTime),
    rage: pct('RageClickCount'),
    dead: pct('DeadClickCount'),
    quickBack: pct('QuickbackClick'),
    excessiveScroll: pct('ExcessiveScroll'),
    scriptErrors: pct('ScriptErrorCount'),
  };
}
app.get('/api/admin/clarity', requireAdmin, async (req, res) => {
  const link = `https://clarity.microsoft.com/projects/view/${CLARITY_PROJECT}/dashboard`;
  if (!CLARITY_TOKEN) return res.json({ configured: false, link });
  const days = [1, 2, 3].includes(Number(req.query.days)) ? Number(req.query.days) : 3;
  const hit = clarityCache.get(days);
  if (hit && Date.now() - hit.at < 3 * 3600e3) return res.json({ configured: true, link, days, at: hit.at, ...hit.data });
  try {
    const r = await fetch(`https://www.clarity.ms/export-data/api/v1/project-live-insights?numOfDays=${days}`, {
      headers: { Authorization: `Bearer ${CLARITY_TOKEN}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new Error(r.status === 429 ? 'Clarity daily limit reached, try again later' : `Clarity said ${r.status}`);
    const data = clarityFigures(await r.json());
    clarityCache.set(days, { at: Date.now(), data });
    res.json({ configured: true, link, days, at: Date.now(), ...data });
  } catch (e) {
    if (hit) return res.json({ configured: true, link, days, at: hit.at, stale: true, ...hit.data });
    res.json({ configured: true, link, days, error: e.message || 'Could not reach Clarity' });
  }
});

app.get('/api/admin/visitors', requireAdmin, async (req, res) => {
  const { days } = periodBounds(str(req.query.period, 10));
  const filter = days ? { _id: { $in: days } } : {};
  const limit = 15;
  const total = await VisitDays.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.max(1, parseInt(req.query.page, 10) || 1));
  const items = await VisitDays.find(filter, { projection: { visitors: 1, views: 1 } })
    .sort({ _id: -1 }).skip((page - 1) * limit).limit(limit).toArray();
  res.json({ items, page, pages });
});

app.get('/api/admin/stats', requireAdmin, async (_req, res) => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const [agg] = await Orders.aggregate([
    {
      $facet: {
        confirmed: [{ $match: { stage: { $in: STAGES } } }, { $group: { _id: null, orders: { $sum: 1 }, kits: { $sum: '$qty' } } }],
        revenue: [{ $match: { paymentStatus: 'paid' } }, { $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } }],
        today: [
          { $match: { stage: { $in: STAGES }, createdAt: { $gte: start } } },
          { $group: { _id: null, orders: { $sum: 1 }, amount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } } } },
        ],
        byStage: [{ $group: { _id: '$stage', n: { $sum: 1 } } }],
        daily: [
          { $match: { stage: { $in: STAGES }, createdAt: { $gte: new Date(Date.now() - 30 * 864e5) } } },
          {
            $group: {
              _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } },
              orders: { $sum: 1 },
              amount: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } },
            },
          },
        ],
      },
    },
  ]).toArray();
  // last 30 days, oldest first, zero-filled (the page shows 7, 14 or 30 of them)
  const map = Object.fromEntries(agg.daily.map((d) => [d._id, d]));
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const key = new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    days.push({ date: key, orders: map[key]?.orders || 0, amount: map[key]?.amount || 0 });
  }
  const byStage = Object.fromEntries(agg.byStage.filter((s) => STAGES.includes(s._id)).map((s) => [s._id, s.n]));
  // visitors: today, and per day for the same 30 days as the orders
  const visits = Object.fromEntries((await VisitDays.find({ _id: { $gte: days[0].date } }).toArray()).map((v) => [v._id, v]));
  days.forEach((d) => {
    d.visitors = visits[d.date]?.visitors || 0;
    d.views = visits[d.date]?.views || 0;
  });
  const last = days[days.length - 1];
  res.json({
    visitorsToday: last.visitors,
    viewsToday: last.views,
    visitors7: days.slice(-7).reduce((a, d) => a + d.visitors, 0),
    visitors30: days.reduce((a, d) => a + d.visitors, 0),
    totalOrders: agg.confirmed[0]?.orders || 0,
    totalKits: agg.confirmed[0]?.kits || 0,
    amountReceived: agg.revenue[0]?.amount || 0,
    paidOrders: agg.revenue[0]?.count || 0,
    todayOrders: agg.today[0]?.orders || 0,
    todayAmount: agg.today[0]?.amount || 0,
    byStage,
    days,
  });
});

app.get('/api/admin/checkout-drafts', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = 15;
  const [result] = await Drafts.aggregate([
    { $match: { $or: ['name', 'phone', 'address', 'pin', 'area', 'district', 'state', 'taluk'].map((key) => ({ ['customer.' + key]: { $gt: '' } })) } },
    { $sort: { updatedAt: -1, _id: 1 } },
    { $lookup: { from: Orders.collectionName, localField: '_id', foreignField: 'checkoutDraftId',
      pipeline: [{ $match: { stage: { $in: STAGES } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: 'confirmed' } },
    { $match: { 'confirmed.0': { $exists: false } } },
    { $facet: { items: [{ $skip: (page - 1) * size }, { $limit: size }, { $project: { _id: 0, customer: 1, ipAddress: 1, item: 1, qty: 1, updatedAt: 1 } }],
      count: [{ $count: 'total' }] } },
  ]).toArray();
  const total = result.count[0]?.total || 0;
  res.json({ items: result.items, page, pages: Math.max(1, Math.ceil(total / size)), total });
});

// Student details typed on the checkout's student step, newest first: everyone who started filling them in, with the
// order number once the order has been placed. Like every checkout draft, an entry is kept for 30 days after its
// last change.
app.get('/api/admin/student-details', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = 15;
  const [result] = await Drafts.aggregate([
    { $match: { $or: ['firstName', 'lastName', 'phone', 'level', 'dob', 'institution'].map((key) => ({ ['student.' + key]: { $gt: '' } })) } },
    { $sort: { updatedAt: -1, _id: 1 } },
    { $facet: {
      items: [
        { $skip: (page - 1) * size }, { $limit: size },
        { $lookup: { from: Orders.collectionName, localField: '_id', foreignField: 'checkoutDraftId',
          pipeline: [{ $match: { stage: { $in: STAGES } } }, { $limit: 1 }, { $project: { _id: 0, orderId: 1 } }], as: 'order' } },
        { $project: { _id: 0, student: 1, updatedAt: 1, ordered: { $gt: [{ $size: '$order' }, 0] }, orderId: { $arrayElemAt: ['$order.orderId', 0] } } },
      ],
      count: [{ $count: 'total' }],
    } },
  ]).toArray();
  const total = result.count[0]?.total || 0;
  res.json({ items: result.items, page, pages: Math.max(1, Math.ceil(total / size)), total });
});

/* ---------------- Nepal (admin → Nepal, which is also all a Nepal office manager sees after signing in) ----------------
   Everyone from Nepal who typed their details at checkout, newest first: details submitted on the last step
   (nepal_enquiries, via 'form') and checkouts not finished — both "entered" — and confirmed orders ("ordered"). From Nepal = the visitor was in Nepal (a draft's country, an order's Nepal price
   list) or gave a Nepal mobile number (+977). The manager sees this list and nothing else: no IP addresses, no
   payment details. */
const NP_PHONE = /^\+977/;
const NP_CONTACT = { name: 1, phone: 1, address: 1, area: 1, taluk: 1, district: 1, state: 1, pin: 1 };
const NP_STUDENT = { firstName: 1, lastName: 1, phone: 1, level: 1, institution: 1 };
const pick = (prefix, keys) => Object.fromEntries(Object.keys(keys).map((k) => [k, `$${prefix}.${k}`]));
app.get('/api/admin/nepal', requireStaff, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const size = 20;
  // show: submitted (details sent on the last step) · unfinished (left the checkout midway) · ordered (a paid order)
  const show = { submitted: { via: 'form' }, unfinished: { kind: 'entered', via: { $ne: 'form' } }, ordered: { kind: 'ordered' } }[req.query.show];
  // ?stats=1 (the manager's Overview): registrations per day for the last 30 days (Nepal time), and where and who
  // they are — by province, district, class or level and school
  const stats = req.query.stats === '1';
  const dayOf = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' });
  const dayKeys = Array.from({ length: 30 }, (_, i) => dayOf(new Date(Date.now() - (29 - i) * 86400e3)));
  // submitted (or ordered) against left unfinished: the two lines of the chart and the figures
  const TYPE = { $cond: [{ $eq: ['$via', 'form'] }, 'submitted', { $cond: [{ $eq: ['$kind', 'ordered'] }, 'ordered', 'unfinished'] }] };
  // the most common values of a typed field, however it was capitalised or spaced: [{ name, n }]
  const top = (field, most) => [
    { $group: { _id: { $toLower: { $trim: { input: { $ifNull: [`$${field}`, ''] } } } }, name: { $first: `$${field}` }, n: { $sum: 1 } } },
    { $match: { _id: { $ne: '' } } },
    { $sort: { n: -1, _id: 1 } },
    { $limit: most },
    { $project: { _id: 0, name: 1, n: 1 } },
  ];
  const q = str(req.query.q, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const narrow = [
    ...(show ? [{ $match: show }] : []),
    ...(q ? [{ $match: { $or: ['student.firstName', 'student.lastName', 'student.institution', 'student.phone', 'customer.name', 'customer.phone', 'customer.district', 'orderId', 'ref'].map((k) => ({ [k]: { $regex: q, $options: 'i' } })) } }] : []),
  ];
  const [result] = await Drafts.aggregate([
    { $match: {
      $and: [
        { $or: [{ country: 'NP' }, { 'customer.phone': NP_PHONE }] },
        { $or: [...Object.keys(NP_STUDENT).map((k) => ({ [`student.${k}`]: { $gt: '' } })), ...['name', 'phone', 'address'].map((k) => ({ [`customer.${k}`]: { $gt: '' } }))] },
      ],
    } },
    // a checkout that became an order is listed once, as that order
    { $lookup: { from: Orders.collectionName, localField: '_id', foreignField: 'checkoutDraftId',
      pipeline: [{ $match: { stage: { $in: STAGES } } }, { $limit: 1 }, { $project: { _id: 1 } }], as: 'confirmed' } },
    // …and one whose details were submitted is listed once, as that submission
    { $lookup: { from: NepalLeads.collectionName, localField: '_id', foreignField: 'checkoutDraftId', pipeline: [{ $limit: 1 }, { $project: { _id: 1 } }], as: 'submitted' } },
    { $match: { 'confirmed.0': { $exists: false }, 'submitted.0': { $exists: false } } },
    { $project: { _id: 0, key: '$_id', kind: { $literal: 'entered' }, at: '$updatedAt', student: pick('student', NP_STUDENT), customer: pick('customer', NP_CONTACT), item: 1, qty: 1 } },
    { $unionWith: { coll: Orders.collectionName, pipeline: [
      { $match: { stage: { $in: STAGES }, $or: [{ priceList: 'NP' }, { 'customer.phone': NP_PHONE }] } },
      { $project: { _id: 0, key: { $ifNull: ['$checkoutDraftId', '$orderId'] }, kind: { $literal: 'ordered' }, at: '$createdAt', student: pick('student', NP_STUDENT), customer: pick('customer', NP_CONTACT), item: 1, qty: 1, orderId: 1, stage: 1 } },
    ] } },
    // details submitted on the last step of the checkout by a visitor in Nepal (/api/nepal-enquiries)
    { $unionWith: { coll: NepalLeads.collectionName, pipeline: [
      { $project: { _id: 0, key: '$checkoutDraftId', kind: { $literal: 'entered' }, via: { $literal: 'form' }, at: '$updatedAt', student: pick('student', NP_STUDENT), customer: pick('customer', NP_CONTACT), item: 1, qty: 1, ref: 1, pack: { name: '$pack.name' } } },
    ] } },
    { $facet: {
      items: [
        ...narrow, { $sort: { at: -1 } }, { $skip: (page - 1) * size }, { $limit: size },
        // the office's follow-up on each of the rows shown: { status, note, by, updatedAt }
        { $lookup: { from: NepalFollowups.collectionName, localField: 'key', foreignField: '_id', pipeline: [{ $project: { _id: 0 } }], as: 'followup' } },
        { $set: { followup: { $arrayElemAt: ['$followup', 0] } } },
      ],
      count: [...narrow, { $count: 'total' }],
      kinds: [{ $group: { _id: TYPE, n: { $sum: 1 } } }], // the figures above the list: never narrowed
      ...(stats ? {
        days: [{ $match: { at: { $gte: new Date(Date.now() - 31 * 86400e3) } } }, { $group: { _id: { day: { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: 'Asia/Kathmandu' } }, type: TYPE }, n: { $sum: 1 } } }],
        provinces: top('customer.state', 7),
        districts: top('customer.district', 6),
        levels: top('student.level', 6),
        schools: top('student.institution', 6),
      } : {}),
    } },
  ]).toArray();
  const total = result.count[0]?.total || 0;
  const n = Object.fromEntries(result.kinds.map((k) => [k._id, k.n]));
  const totals = { submitted: n.submitted || 0, unfinished: n.unfinished || 0, ordered: n.ordered || 0 };
  totals.all = totals.submitted + totals.unfinished + totals.ordered;
  const out = { items: result.items, page, pages: Math.max(1, Math.ceil(total / size)), total, totals };
  if (stats) {
    // every one of the 30 days, the empty ones too; an old paid order counts as submitted
    const perDay = {};
    for (const d of result.days) {
      const row = (perDay[d._id.day] ||= { submitted: 0, unfinished: 0 });
      row[d._id.type === 'unfinished' ? 'unfinished' : 'submitted'] += d.n;
    }
    out.stats = {
      days: dayKeys.map((day) => ({ day, submitted: perDay[day]?.submitted || 0, unfinished: perDay[day]?.unfinished || 0 })),
      provinces: result.provinces, districts: result.districts, levels: result.levels, schools: result.schools,
    };
  }
  res.json(out);
});

// Follow-up on one person in the Nepal list: the status picked from the list and / or the note written beside it.
// By the Nepal office manager or the super admin; whoever saved it last is kept with it.
const NP_FOLLOW = ['', 'called', 'no_answer', 'callback', 'confirmed', 'delivered', 'not_interested'];
app.patch('/api/admin/nepal/followup', requireStaff, async (req, res) => {
  const b = req.body || {};
  const key = str(b.key, 80);
  if (!/^[\w-]{4,80}$/.test(key)) return res.status(400).json({ error: 'That entry was not found. Refresh the list and try again.' });
  const set = { updatedAt: new Date(), by: req.account };
  if (b.status !== undefined) {
    if (!NP_FOLLOW.includes(b.status)) return res.status(400).json({ error: 'Pick a status from the list.' });
    set.status = b.status;
  }
  if (b.note !== undefined) set.note = str(b.note, 300);
  if (set.status === undefined && set.note === undefined) return res.status(400).json({ error: 'Nothing to save.' });
  await NepalFollowups.updateOne({ _id: key }, { $set: set }, { upsert: true });
  res.json({ ok: true, updatedAt: set.updatedAt });
});

// Nepal office managers: accounts that sign in on the same page (/yatiadmin) and see the Nepal list only. Made and removed by the super admin.
app.get('/api/admin/nepal/managers', requireAdmin, async (_req, res) => {
  const items = await Admins.find({ role: 'nepal' }, { projection: { _id: 0, email: 1, createdAt: 1 } }).sort({ createdAt: 1 }).toArray();
  res.json({ items });
});
// a new manager, or a new password for one that exists
app.post('/api/admin/nepal/managers', requireAdmin, async (req, res) => {
  const email = str(req.body?.email, 120).toLowerCase();
  const pw = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (pw.length < MIN_PASSWORD || pw.length > 200) return res.status(400).json({ error: `Use a password of at least ${MIN_PASSWORD} characters.` });
  const now = new Date();
  const had = await Admins.findOne({ email }, { projection: { role: 1 } });
  if (had && had.role !== 'nepal') return res.status(409).json({ error: 'This email already belongs to a super admin.' });
  await Admins.updateOne({ email }, { $set: { password: await hashPassword(pw), role: 'nepal', updatedAt: now }, $setOnInsert: { createdAt: now } }, { upsert: true });
  res.status(had ? 200 : 201).json({ ok: true, email, updated: Boolean(had) });
});
app.delete('/api/admin/nepal/managers/:email', requireAdmin, async (req, res) => {
  const r = await Admins.deleteOne({ email: str(req.params.email, 120).toLowerCase(), role: 'nepal' });
  if (!r.deletedCount) return res.status(404).json({ error: 'That manager was not found.' });
  res.json({ ok: true });
});

app.get('/api/admin/orders', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 25;
  const filter = {};
  const stage = str(req.query.stage, 30);
  // only confirmed (paid) orders are ever listed
  filter.stage = STAGES.includes(stage) ? stage : { $in: STAGES };
  // the key figures on the overview open the list narrowed the same way they are counted
  const only = str(req.query.only, 10);
  if (only === 'paid') filter.paymentStatus = 'paid';
  if (only === 'kits') filter.plan = { $in: ['kit', 'kit-single', null] };
  // still to be labelled: an order waiting to be packed or sent with no address label printed yet
  if (only === 'nolabel') {
    filter.labelPrintedAt = null;
    if (!STAGES.includes(stage)) filter.stage = { $in: LABEL_STAGES };
  }
  if (only === 'today') {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    filter.createdAt = { $gte: start };
  }
  const per = periodBounds(str(req.query.period, 10));
  if (per.from) Object.assign(filter, createdIn(per.from, per.to));
  const q = str(req.query.q, 60);
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ph = digits(q);
    filter.$or = [
      { orderId: { $regex: safe, $options: 'i' } },
      { 'customer.name': { $regex: safe, $options: 'i' } },
      { 'customer.email': { $regex: safe, $options: 'i' } },
      { passports: { $regex: safe.replace(/\s+/g, ''), $options: 'i' } }, // the AI Passport that went in the box
      ...(ph.length >= 4 ? [{ 'customer.phone10': { $regex: ph.slice(-10) } }] : []),
    ];
  }
  const [items, total, labelTodo] = await Promise.all([
    Orders.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    Orders.countDocuments(filter),
    Orders.countDocuments({ stage: { $in: LABEL_STAGES }, labelPrintedAt: null }), // (the whole list's, whatever is shown)
  ]);
  res.json({ items: items.map(({ _id, ...o }) => o), total, page, pages: Math.max(1, Math.ceil(total / limit)), labelTodo });
});
const LABEL_STAGES = ['accepted', 'packed']; // the statuses in which an address label is still to be stuck on

/* ---------- the AI Passports that went in an order's box ----------
   Scanned or typed while packing (the console's pack dialog), kept on the order as `passports`, so a customer's
   call about a passport leads to its order (the list's search finds it). An ID is on one order only; where the
   LMS is linked (LMS_API_URL) it must also be a passport that was printed and that no student has activated. */
const passCodeOf = (v) => {
  const t = String(v ?? '').trim();
  let raw = /\/passport\/([^/?#\s]+)/i.exec(t)?.[1] || t; // the sticker's QR holds a link ending in the ID
  try { raw = decodeURIComponent(raw); } catch {}
  raw = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{5,20}$/.test(raw) ? raw : '';
};
// → 'free' | 'linked' | 'withdrawn' | 'unknown' (no such passport), or null when the LMS cannot be asked
async function passportState(code) {
  if (!LMS_API) return null;
  try {
    const r = await fetch(`${LMS_API}/auth/passport/${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(3000) });
    if (r.status === 404) return 'unknown';
    return r.ok ? (await r.json())?.state || null : null;
  } catch {
    return null;
  }
}
app.patch('/api/admin/orders/:orderId/passports', requireAdmin, async (req, res) => {
  const orderId = str(req.params.orderId, 40);
  if (!Array.isArray(req.body?.passports) || req.body.passports.length > 60) return res.status(400).json({ error: 'Send the passport IDs as a list.' });
  const codes = [];
  for (const v of req.body.passports) {
    const c = passCodeOf(v);
    if (!c) return res.status(400).json({ error: `"${str(String(v), 40)}" is not a passport ID.` });
    if (!codes.includes(c)) codes.push(c);
  }
  const o = await Orders.findOne({ orderId, stage: { $in: STAGES } }, { projection: { passports: 1 } });
  if (!o) return res.status(404).json({ error: 'Order not found' });
  const fresh = codes.filter((c) => !(o.passports || []).includes(c));
  if (fresh.length) {
    const other = await Orders.findOne({ orderId: { $ne: orderId }, passports: { $in: fresh } }, { projection: { orderId: 1, passports: 1 } });
    if (other) return res.status(409).json({ error: `${fresh.find((c) => other.passports.includes(c))} is already on order #${other.orderId}.` });
    for (const c of fresh) {
      const state = await passportState(c);
      if (state === 'unknown') return res.status(400).json({ error: `${c} is not an AI Passport that was printed. Check the ID.` });
      if (state === 'withdrawn') return res.status(400).json({ error: `${c} was withdrawn, so it cannot go in a box.` });
      if (state === 'linked') return res.status(400).json({ error: `${c} is already activated by a student, so it cannot go in a new box.` });
    }
  }
  const done = await Orders.findOneAndUpdate({ orderId }, { $set: { passports: codes, updatedAt: new Date() } }, { returnDocument: 'after' });
  broadcast('stage', { orderId, passports: true }); // every open console reloads the list
  const { _id, ...rest } = done;
  res.json(rest);
});

/* ---------- stock ----------
   A kit is 1 card, 1 passport and 1 badge, packed in 1 box (the packing box), so the shelf is counted as those four
   (settings: { _id: 'stock', value: { cards, passports, badges, boxes, low } }; a count that is null is not kept, which
   is how boxes begin on a shelf counted before they were added). The counts are typed in Settings;
   an order takes its kits off each of them once, when it is marked Packed (the order keeps `stockTaken`). Nothing is
   put back when an order is returned: the counts are corrected by hand. Every change is written to stock_log
   ({ at, kind: 'set' | 'packed', orderId?, name?, kits?, change: {…}, left: {…} }), which the Overview shows. */
const STOCK_ITEMS = ['cards', 'passports', 'badges', 'boxes'];
const StockLog = db.collection('stock_log');
const kitsOf = (o) => (['kit', 'kit-single'].includes(o.plan ?? 'kit') ? o.qty || 1 : 0);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
async function readStock() {
  const v = (await Settings.findOne({ _id: 'stock' }))?.value || {};
  const low = whole(v.low, 0, 100000) ?? 10;
  if (isNum(v.kits) && !STOCK_ITEMS.some((k) => k in v)) {
    // the single kit count this began as: the same number of each part
    const items = Object.fromEntries(STOCK_ITEMS.map((k) => [k, v.kits]));
    await Settings.updateOne({ _id: 'stock' }, { $set: { value: { ...items, low } } });
    return { items, low };
  }
  return { items: Object.fromEntries(STOCK_ITEMS.map((k) => [k, isNum(v[k]) ? Math.max(0, v[k]) : null])), low };
}
// kits: how many whole kits the counted parts make; lowItems: the parts at or under the warning level
const stockOut = ({ items, low }) => {
  const counted = STOCK_ITEMS.filter((k) => items[k] != null);
  return { items, low, tracked: counted.length > 0, kits: counted.length ? Math.min(...counted.map((k) => items[k])) : null, lowItems: counted.filter((k) => items[k] <= low) };
};
// what the console shows: the counts, the latest lines of the log, and the last count typed by hand
async function stockView(logN = 8) {
  const [now, log, lastCount] = await Promise.all([
    readStock(),
    StockLog.find({}, { projection: { _id: 0 } }).sort({ at: -1 }).limit(logN + 1).toArray(),
    StockLog.findOne({ kind: 'set' }, { sort: { at: -1 }, projection: { _id: 0, at: 1, left: 1 } }),
  ]);
  return { ...stockOut(now), log: log.slice(0, logN), logMore: log.length > logN, lastCount };
}
app.get('/api/admin/stock', requireAdmin, async (req, res) => res.json(await stockView(whole(req.query.log, 1, 100) ?? 8)));
app.put('/api/admin/stock', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const next = {};
  for (const k of STOCK_ITEMS) {
    const blank = b[k] == null || b[k] === '';
    next[k] = blank ? null : whole(b[k], 0, 1000000);
    if (!blank && next[k] == null) return res.status(400).json({ error: `Enter the ${k} you have as a whole number.` });
  }
  const low = whole(b.low == null || b.low === '' ? 10 : b.low, 0, 100000);
  if (low == null) return res.status(400).json({ error: 'The warning level must be a whole number.' });
  const before = (await readStock()).items;
  await Settings.updateOne({ _id: 'stock' }, { $set: { value: { ...next, low }, updatedAt: new Date() } }, { upsert: true });
  if (STOCK_ITEMS.some((k) => before[k] !== next[k])) {
    const change = Object.fromEntries(STOCK_ITEMS.map((k) => [k, before[k] != null && next[k] != null ? next[k] - before[k] : null]));
    await StockLog.insertOne({ at: new Date(), kind: 'set', change, left: next });
  }
  broadcast('stock', {}); // every open console reads the counts again
  res.json(await stockView());
});
async function takeStock(o) {
  const n = kitsOf(o);
  if (!n) return;
  const first = await Orders.updateOne({ _id: o._id, stockTaken: { $exists: false } }, { $set: { stockTaken: n } });
  if (!first.modifiedCount) return; // (this order's kits were taken off before)
  const { items } = await readStock();
  const counted = STOCK_ITEMS.filter((k) => items[k] != null);
  if (!counted.length) return;
  const s = await Settings.findOneAndUpdate({ _id: 'stock' }, { $inc: Object.fromEntries(counted.map((k) => [`value.${k}`, -n])), $set: { updatedAt: new Date() } }, { returnDocument: 'after' });
  const left = Object.fromEntries(STOCK_ITEMS.map((k) => [k, isNum(s?.value?.[k]) && items[k] != null ? Math.max(0, s.value[k]) : null]));
  const under = counted.filter((k) => s.value[k] < 0); // (more packed than was counted: the count stops at 0)
  if (under.length) await Settings.updateOne({ _id: 'stock' }, { $set: Object.fromEntries(under.map((k) => [`value.${k}`, 0])) });
  await StockLog.insertOne({ at: new Date(), kind: 'packed', orderId: o.orderId, name: str(o.customer?.name, 80), kits: n, change: Object.fromEntries(STOCK_ITEMS.map((k) => [k, left[k] == null ? null : left[k] - items[k]])), left });
  broadcast('stock', {});
}

app.patch('/api/admin/orders/:orderId/stage', requireAdmin, async (req, res) => {
  const stage = str(req.body?.stage, 20);
  if (!STAGES.includes(stage)) return res.status(400).json({ error: 'Unknown stage' });
  const now = new Date();
  const set = { stage, [`stageDates.${stage}`]: now, updatedAt: now };
  if (stage === 'returned') {
    const reason = str(req.body?.reason, 300);
    if (reason.length < 3) return res.status(400).json({ error: 'Please enter the reason for the return' });
    set.returnReason = reason;
  }
  const o = await Orders.findOneAndUpdate(
    // a dispatched order ends as delivered OR returned; delivered and returned orders are closed
    { orderId: str(req.params.orderId, 40), stage: { $in: stage === 'returned' || stage === 'delivered' ? ['dispatched'] : FLOW.filter((f) => f !== 'delivered') } },
    { $set: set },
    { returnDocument: 'after' }
  );
  if (!o) {
    const cur = await Orders.findOne({ orderId: str(req.params.orderId, 40) }, { projection: { stage: 1 } });
    if (!cur) return res.status(404).json({ error: 'Order not found' });
    if (cur.stage === 'returned') return res.status(409).json({ error: 'This order was returned and is closed.' });
    if (cur.stage === 'delivered') return res.status(409).json({ error: 'This order was delivered and is closed.' });
    return res.status(409).json({ error: 'Delivered or Returned can be marked only once the order is dispatched.' });
  }
  if (stage === 'packed') await takeStock(o).catch((e) => console.error('[stock]', e.message)); // the kits leave the shelf
  broadcast('stage', { orderId: o.orderId, stage });
  notifyWhatsApp(o, stage); // tells the customer on WhatsApp (packed, dispatched, delivered…)
  const { _id, ...rest } = o;
  res.json(rest);
});

// An order's address label, on the label printer plugged into this computer (label-printer.js). The Orders page draws
// the label and sends the picture: w x h mm on the roll, 8 dots a mm, a bit a dot. No printer here (a hosted server):
// printer is null and the page prints from the browser.
app.get('/api/admin/label-printer', requireAdmin, async (_req, res) => {
  const printer = await findPrinter();
  // online: false when the printer is unplugged or off, null when that cannot be told
  res.json({ printer: printer?.label || null, online: printer ? await printerOnline(printer) : null });
});
app.post('/api/admin/label-print', requireAdmin, async (req, res) => {
  const w = Number(req.body?.w);
  const h = Number(req.body?.h);
  if (!(w >= 30 && w <= 110 && h >= 30 && h <= 160)) return res.status(400).json({ error: 'That label size cannot be printed.' });
  const pw = Math.round(w * 8);
  const ph = Math.round(h * 8);
  const bits = Buffer.from(typeof req.body?.bits === 'string' ? req.body.bits : '', 'base64');
  if (bits.length !== Math.ceil(pw / 8) * ph) return res.status(400).json({ error: 'The label did not arrive whole. Try again.' });
  try {
    // copies: the same label several times over (the price sticker), 1 to 200
    const copies = whole(req.body?.copies ?? 1, 1, 200);
    if (copies == null) return res.status(400).json({ error: 'Print between 1 and 200 labels at a time.' });
    const done = await printLabel({ w, h, pw, ph, bits }, str(req.body?.title, 60) || 'Label', copies);
    res.json({ ok: true, printer: done.printer });
  } catch (err) {
    res.status(err.status || 502).json({ error: err.message, noPrinter: err.status === 409 });
  }
});

// The Orders page says an order's label was printed (whichever way it reached a printer): from then on its button
// reads "Reprint".
app.post('/api/admin/orders/:orderId/label-printed', requireAdmin, async (req, res) => {
  const now = new Date();
  const r = await Orders.updateOne({ orderId: str(req.params.orderId, 40) }, { $set: { labelPrintedAt: now }, $inc: { labelPrints: 1 } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Order not found' });
  broadcast('stage', { orderId: str(req.params.orderId, 40), label: true }); // every open console reloads the list: the button reads "Reprint" there too
  res.json({ ok: true, labelPrintedAt: now });
});

// Payments: every attempt that reached Razorpay (paid, pending, cancelled or failed), newest first
const PAY_FAILED = ['failed', 'cancelled', 'failed_verification', 'amount_mismatch'];
// Older attempts may have an address only on the linked checkout draft.
async function includeDraftIps(orders) {
  const missing = orders.filter((order) => !order.ipAddress && order.checkoutDraftId);
  if (!missing.length) return;
  const ids = missing.map((order) => order.checkoutDraftId);
  const drafts = await Drafts.find({ _id: { $in: ids } }, { projection: { ipAddress: 1 } }).toArray();
  const addresses = new Map(drafts.map((draft) => [draft._id, draft.ipAddress]));
  for (const order of missing) order.ipAddress = addresses.get(order.checkoutDraftId) || null;
}
let rzpRetryAt = 0;
app.get('/api/admin/payments', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 25;
  const per = periodBounds(str(req.query.period, 10));
  const base = { razorpayOrderId: { $type: 'string' }, ...createdIn(per.from, per.to) };
  const filter = { ...base };
  const status = str(req.query.status, 10);
  if (status === 'paid' || status === 'pending') filter.paymentStatus = status;
  else if (status === 'failed') filter.paymentStatus = { $in: PAY_FAILED };
  const q = str(req.query.q, 60);
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const ph = digits(q);
    filter.$or = [
      { paymentId: { $regex: safe, $options: 'i' } },
      { razorpayOrderId: { $regex: safe, $options: 'i' } },
      { orderId: { $regex: safe, $options: 'i' } },
      { 'customer.name': { $regex: safe, $options: 'i' } },
      ...(ph.length >= 4 ? [{ 'customer.phone10': { $regex: ph.slice(-10) } }] : []),
    ];
  }
  const [items, total, groups] = await Promise.all([
    Orders.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    Orders.countDocuments(filter),
    Orders.aggregate([{ $match: base }, { $group: { _id: '$paymentStatus', n: { $sum: 1 }, amount: { $sum: '$amount' } } }]).toArray(),
  ]);
  // paid rows that have no Razorpay details saved yet: fetch them once (they are kept on the order afterwards)
  // If Razorpay cannot be reached, stop trying for five minutes so the page stays fast.
  await includeDraftIps(items);
  if (PAYMENTS_ON && Date.now() > rzpRetryAt) {
    const r = await Promise.allSettled(items.filter((o) => o.paymentStatus === 'paid' && !o.payment).map((o) => refreshPayment(o)));
    if (r.some((x) => x.status === 'rejected')) rzpRetryAt = Date.now() + 5 * 60e3;
  }
  const sum = (keys) => groups.filter((g) => keys.includes(g._id)).reduce((a, g) => ({ n: a.n + g.n, amount: a.amount + g.amount }), { n: 0, amount: 0 });
  res.json({
    items: items.map((o) => ({
      razorpayOrderId: o.razorpayOrderId,
      ipAddress: o.ipAddress || null,
      paymentId: o.paymentId || null,
      orderId: o.orderId || null,
      paymentStatus: o.paymentStatus,
      paidVia: o.paidVia || null,
      paidAt: o.paidAt || null,
      createdAt: o.createdAt,
      amount: o.amount,
      qty: o.qty,
      name: o.customer?.name || '',
      phone: o.customer?.phone || '',
      payment: o.payment || null,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    summary: { paid: sum(['paid']), pending: sum(['pending']), failed: sum(PAY_FAILED) },
  });
});
// one payment in full: read live from Razorpay, with every attempt made for that order
app.get('/api/admin/payments/:rid', requireAdmin, async (req, res) => {
  const rid = str(req.params.rid, 60);
  if (!/^[\w-]{6,60}$/.test(rid)) return res.status(404).json({ error: 'Not found' });
  const o = await Orders.findOne({ razorpayOrderId: rid });
  if (!o) return res.status(404).json({ error: 'Not found' });
  await includeDraftIps([o]);
  let attempts = [];
  let live = false;
  let note = '';
  if (!PAYMENTS_ON) note = 'Razorpay keys are not set on this server, so only the saved record is shown.';
  else {
    try {
      attempts = await reconcilePayment(o); // also marks it paid when Razorpay holds the money and we did not know
      live = true;
    } catch (e) {
      console.error('Razorpay lookup failed:', e.message);
      note = 'Could not reach Razorpay just now, so only the saved record is shown.';
    }
  }
  const { _id, ...order } = o;
  res.json({ order, attempts, live, note });
});

// "Ask us" requests: open ones first by default; an admin marks each one done after replying
app.get('/api/admin/requests', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 20;
  const status = str(req.query.status, 10);
  const filter = status === 'done' ? { done: true } : status === 'all' ? {} : { done: { $ne: true } };
  const [items, total, open] = await Promise.all([
    Requests.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    Requests.countDocuments(filter),
    Requests.countDocuments({ done: { $ne: true } }),
  ]);
  res.json({ items: items.map(({ _id, ...r }) => ({ id: String(_id), ...r })), total, open, page, pages: Math.max(1, Math.ceil(total / limit)) });
});
app.patch('/api/admin/requests/:id', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const done = req.body?.done === true;
  const r = await Requests.updateOne({ _id: new ObjectId(req.params.id) }, { $set: { done, doneAt: done ? new Date() : null } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Not found' });
  broadcast('request-update', {});
  res.json({ ok: true, done });
});

// coupon numbers 0001–7500: used ones (paid) and ones held by a checkout in progress, newest first
app.get('/api/admin/coupons', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 25;
  const now = new Date();
  const status = str(req.query.status, 10);
  const held = { status: 'held', heldUntil: { $gt: now } };
  let filter = status === 'held' ? held : status === 'all' ? { $or: [{ status: 'paid' }, held] } : { status: 'paid' };
  const q = str(req.query.q, 40);
  if (q) {
    const n = digits(q);
    const or = [{ orderId: { $regex: `^${q.replace(/[^a-z0-9-]/gi, '')}`, $options: 'i' } }];
    if (/^\d{1,4}$/.test(q)) or.push({ _id: q.padStart(4, '0') });
    if (n.length >= 6) or.push({ phone10: { $regex: n.slice(-10) } });
    filter = { $and: [filter, { $or: or }] };
  }
  const [items, total, used, holding, conflicts] = await Promise.all([
    Tickets.find(filter).sort({ updatedAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    Tickets.countDocuments(filter),
    Tickets.countDocuments({ status: 'paid' }),
    Tickets.countDocuments(held),
    Orders.countDocuments({ 'coupon.conflict': true }),
  ]);
  // the customer's name comes from the order that used (or holds) the number
  const orders = await Orders.find(
    { $or: [{ orderId: { $in: items.map((t) => t.orderId).filter(Boolean) } }, { razorpayOrderId: { $in: items.map((t) => t.razorpayOrderId).filter(Boolean) } }] },
    { projection: { orderId: 1, razorpayOrderId: 1, 'customer.name': 1, 'customer.district': 1, amount: 1, 'coupon.conflict': 1 } }
  ).toArray();
  const orderOf = (t) => orders.find((o) => (t.orderId && o.orderId === t.orderId) || (t.razorpayOrderId && o.razorpayOrderId === t.razorpayOrderId));
  res.json({
    items: items.map((t) => {
      const o = orderOf(t);
      return { code: t._id, status: t.status, orderId: t.orderId || null, phone: t.phone10 || '', name: o?.customer?.name || '', place: o?.customer?.district || '', amount: o?.amount ?? null, paidAt: t.paidAt || null, heldUntil: t.status === 'held' ? t.heldUntil : null, updatedAt: t.updatedAt };
    }),
    total, used, held: holding, left: TICKET_MAX - used, max: TICKET_MAX, conflicts, page, pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/* ---------------- coupon codes (admin → Coupons → Coupon codes) ----------------
   Made here, typed by the buyer on the order summary. percent: per cent off (max: the most it takes off) or
   off: rupees off · min: smallest order it works on · limit: how many orders may use it · expiresAt: last moment
   it works · once: one order per mobile number · fees: charge delivery and handling with it · show: listed on the
   site as an offer with an Apply button (the home page's price card and the checkout) · pay: the one way of paying
   it is for (UPI, cards, one bank's cards — see cleanPay) · packs: the packs and combos it is kept to (see
   cleanPacks) · active: paused or not. */
const whole = (v, lo, hi) => (Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
// the fields of a coupon from the admin form; `only` (an edit) reads just the fields that were sent
function cleanCoupon(b = {}, only = false) {
  const set = {};
  const has = (k) => !only || b[k] !== undefined;
  const blank = (v) => v == null || v === '';
  if (!only) {
    const value = b.type === 'percent' ? whole(b.value, 1, 99) : whole(b.value, 1, 100000);
    if (b.type !== 'percent' && b.type !== 'off') return { error: 'Choose what the coupon takes off: a per cent or an amount in rupees.' };
    if (value == null) return { error: b.type === 'percent' ? 'The discount must be between 1% and 99%.' : 'The discount must be between ₹1 and ₹1,00,000.' };
    set[b.type] = value;
  }
  for (const [k, label, hi] of [['max', 'The largest discount', 100000], ['min', 'The smallest order', 1000000], ['limit', 'The number of uses', 1000000]]) {
    if (!has(k)) continue;
    set[k] = blank(b[k]) ? null : whole(b[k], 1, hi);
    if (!blank(b[k]) && set[k] == null) return { error: `${label} must be a whole number from 1 to ${hi.toLocaleString('en-IN')}.` };
  }
  if (has('ends')) {
    // the coupon works until the end of that day, Indian time
    const day = str(b.ends, 10);
    const t = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T23:59:59.999+05:30`) : NaN;
    if (day && !Number.isFinite(t)) return { error: 'Pick a valid end date.' };
    set.expiresAt = day ? new Date(t) : null;
  }
  for (const k of ['once', 'fees', 'active', 'show']) if (has(k)) set[k] = b[k] === true;
  if (has('pay')) set.pay = cleanPay(b.pay); // null: any way of paying
  if (has('packs')) set.packs = cleanPacks(b.packs); // null: any order
  // a few words shown to buyers on the offer ("Student offer"): one line, no control characters
  if (has('note')) set.note = str(String(b.note ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' '), 40) || null;
  return { set };
}
const couponOut = (c, used = {}) => ({
  code: c._id, type: c.percent ? 'percent' : 'off', value: c.percent || c.off || 0, max: c.max || null, min: c.min || null, limit: c.limit || null,
  expiresAt: c.expiresAt || null, once: c.once === true, fees: c.fees === true, show: c.show === true, pay: cleanPay(c.pay), packs: cleanPacks(c.packs), note: str(c.note, 40) || null, active: c.active !== false, createdAt: c.createdAt || null,
  uses: used.uses || 0, given: used.given || 0, sales: used.sales || 0, ...(c.fixed ? { fixed: true } : {}),
});
app.get('/api/admin/coupon-codes', requireAdmin, async (_req, res) => {
  const saved = await Coupons.find().sort({ createdAt: -1 }).limit(500).toArray();
  // a code set in COUPONS (the server's settings) is shown too; it can only be changed there
  const fixed = Object.entries(COUPON_LIST)
    .filter(([code]) => !saved.some((c) => c._id === code))
    .map(([code, r]) => ({ _id: code, percent: r.percent, off: r.off, max: r.max, min: r.min, fees: r.fees !== false, show: r.show === true, pay: r.pay, packs: r.packs, fixed: true }));
  const all = [...saved, ...fixed];
  const used = await Orders.aggregate([
    { $match: { 'coupon.code': { $in: all.map((c) => c._id) }, 'coupon.ticket': { $ne: true }, stage: { $in: STAGES } } },
    { $group: { _id: '$coupon.code', uses: { $sum: 1 }, given: { $sum: '$coupon.discount' }, sales: { $sum: '$amount' } } },
  ]).toArray();
  res.json({ items: all.map((c) => couponOut(c, used.find((u) => u._id === c._id))), prices: { student: PRICE, other: OTHER_PRICE }, fee: DELIVERY_FEE + HANDLING_FEE,
    // the offers a code can be kept to ("Applies to" in the coupon form), at India's prices
    packs: OFFER_PACKS.map((k) => ({ key: k, name: PACKS[k].name, price: packPrice(PACKS[k], KIT_PRICES.IN), kits: PACKS[k].students + PACKS[k].parents })),
    kitMrp: KIT_MRP, // the kit's one price: a code for any order comes off it; a code kept to an offer takes its amount off it kit by kit
  });
});
app.post('/api/admin/coupon-codes', requireAdmin, async (req, res) => {
  const code = str(req.body?.code, 30).toUpperCase();
  if (!CODE_RE.test(code)) return res.status(400).json({ error: 'The code needs 3 to 20 letters and digits, with at least one letter (for example SAVE10).' });
  const { set, error } = cleanCoupon({ ...req.body, active: true });
  if (error) return res.status(400).json({ error });
  if (set.expiresAt && set.expiresAt <= new Date()) return res.status(400).json({ error: 'The end date is in the past.' });
  if (!set.percent) set.max = null; // the largest discount only matters for a per cent
  const now = new Date();
  try {
    await Coupons.insertOne({ _id: code, ...set, createdAt: now, updatedAt: now });
    forgetOffers(); // (the site's offers list is read again)
  } catch (e) {
    if (e?.code === 11000) return res.status(409).json({ error: `The code ${code} already exists. Choose another code.` });
    throw e;
  }
  res.json(couponOut(await Coupons.findOne({ _id: code })));
});
// pause or resume a code, change its limits, or change what it takes off (sent as type and value; orders that
// already used the code keep the discount they got)
app.patch('/api/admin/coupon-codes/:code', requireAdmin, async (req, res) => {
  const code = str(req.params.code, 30).toUpperCase();
  if (!CODE_RE.test(code)) return res.status(404).json({ error: 'Not found' });
  const b = req.body || {};
  const { set, error } = cleanCoupon(b, true);
  if (error) return res.status(400).json({ error });
  const unset = {};
  if (b.type !== undefined || b.value !== undefined) {
    if (b.type !== 'percent' && b.type !== 'off') return res.status(400).json({ error: 'Choose what the coupon takes off: a per cent or an amount in rupees.' });
    const value = b.type === 'percent' ? whole(b.value, 1, 99) : whole(b.value, 1, 100000);
    if (value == null) return res.status(400).json({ error: b.type === 'percent' ? 'The discount must be between 1% and 99%.' : 'The discount must be between ₹1 and ₹1,00,000.' });
    set[b.type] = value;
    unset[b.type === 'percent' ? 'off' : 'percent'] = ''; // a code is one kind or the other
    if (b.type !== 'percent') set.max = null; // the largest discount only matters for a per cent
  }
  const c = await Coupons.findOneAndUpdate({ _id: code }, { $set: { ...set, updatedAt: new Date() }, ...(Object.keys(unset).length && { $unset: unset }) }, { returnDocument: 'after' });
  if (!c) return res.status(404).json({ error: 'This coupon no longer exists.' });
  forgetOffers();
  res.json(couponOut(c));
});
// (orders that used the code keep its name and discount)
app.delete('/api/admin/coupon-codes/:code', requireAdmin, async (req, res) => {
  const code = str(req.params.code, 30).toUpperCase();
  if (!CODE_RE.test(code)) return res.status(404).json({ error: 'Not found' });
  await Coupons.deleteOne({ _id: code });
  forgetOffers();
  res.json({ ok: true });
});

// kit reviews: pending ones first by default; an admin approves (shown on the site) or rejects each one
app.get('/api/admin/kit-reviews', requireAdmin, async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 20;
  const status = str(req.query.status, 10);
  const filter = ['approved', 'rejected', 'pending'].includes(status) ? { status } : status === 'all' ? {} : { status: 'pending' };
  const [items, total, pending] = await Promise.all([
    Reviews.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).toArray(),
    Reviews.countDocuments(filter),
    Reviews.countDocuments({ status: 'pending' }),
  ]);
  res.json({ items: items.map(({ _id, ...r }) => ({ id: String(_id), ...r })), total, pending, page, pages: Math.max(1, Math.ceil(total / limit)) });
});
app.patch('/api/admin/kit-reviews/:id', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const status = str(req.body?.status, 10);
  if (!['approved', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Invalid status' });
  const r = await Reviews.updateOne({ _id: new ObjectId(req.params.id) }, { $set: { status, reviewedAt: new Date() } });
  if (!r.matchedCount) return res.status(404).json({ error: 'Not found' });
  broadcast('review-update', {});
  res.json({ ok: true, status });
});

/* ---------------- club-card offer countdown (admin → Offer) ----------------
   on: show the offer at all · mode 'visitor': each visitor gets `hours` from their first visit (never restarts) ·
   mode 'date': one deadline for everyone (endsAt, an ISO time). The site reads it from /api/offer. */
const OFFER_DEFAULT = { on: true, mode: 'visitor', hours: 4, endsAt: null };
let offer = { ...OFFER_DEFAULT, ...((await Settings.findOne({ _id: 'offer' }))?.value || {}) };
app.get('/api/offer', limit(600, 10 * 60e3), (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(offer);
});
app.get('/api/admin/offer', requireAdmin, (_req, res) => res.json(offer));
app.put('/api/admin/offer', requireAdmin, async (req, res) => {
  const b = req.body || {};
  const on = b.on === true;
  const mode = b.mode === 'date' ? 'date' : 'visitor';
  const hours = Number(b.hours);
  if (mode === 'visitor' && !(hours >= 0.25 && hours <= 720)) return res.status(400).json({ error: 'Hours must be between 0.25 and 720.' });
  let endsAt = null;
  if (mode === 'date') {
    const t = Date.parse(String(b.endsAt || ''));
    if (!Number.isFinite(t)) return res.status(400).json({ error: 'Pick the date and time the offer ends.' });
    if (on && t <= Date.now()) return res.status(400).json({ error: 'The end time is in the past.' });
    endsAt = new Date(t).toISOString();
  }
  offer = { on, mode, hours: mode === 'visitor' ? Math.round(hours * 100) / 100 : offer.hours || 4, endsAt, restartedAt: offer.restartedAt || null };
  await Settings.updateOne({ _id: 'offer' }, { $set: { value: offer, updatedAt: new Date() } }, { upsert: true });
  res.json(offer);
});

// per-visitor mode: start every visitor's countdown again (a visitor whose clock began before this gets a fresh one)
app.post('/api/admin/offer/restart', requireAdmin, async (_req, res) => {
  offer = { ...offer, restartedAt: new Date().toISOString() };
  await Settings.updateOne({ _id: 'offer' }, { $set: { value: offer, updatedAt: new Date() } }, { upsert: true });
  res.json(offer);
});

/* ---------------- Sheru Bhai Club Card ----------------
   After paying, the buyer gives the name for the card and a photo; the card gets a member ID (SBC 2026 0001) and the
   date it was made. The page draws the card from these; the admin page lists them for printing the physical card.
   The buyer proves the order is theirs with cardToken, a signature of the order ID sent with the order confirmation. */
const ClubCards = db.collection('club_cards'); // { orderId, slot, name, memberId, since, photo: { mime, data }, status, … }
// one card for each member of the order (a Duo Pack: 2, Family Elite: 4): slot 0, 1, 2 …
await ClubCards.updateMany({ slot: { $exists: false } }, { $set: { slot: 0 } });
if (await ClubCards.indexExists('orderId_1').catch(() => false)) await ClubCards.dropIndex('orderId_1');
await ClubCards.createIndex({ orderId: 1, slot: 1 }, { unique: true });
await ClubCards.createIndex({ createdAt: -1 });
const clubToken = (orderId) => crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(`club|${orderId}`).digest('base64url').slice(0, 32);
const clubTokenOk = (orderId, token) => {
  if (typeof token !== 'string' || token.length !== 32 || !orderId) return false;
  const want = clubToken(orderId);
  return crypto.timingSafeEqual(Buffer.from(want), Buffer.from(token));
};
/* The finished card is also kept in a Google Drive folder, for printing. The page draws the card (clubcard.js), so the
   page sends the drawn JPEG here and the server passes it to the folder's Apps Script (scripts/club-drive.gs), which
   saves it as "SBC 2026 0001 - NAME (order).jpg" in place of any earlier copy of that member's card. */
const CLUB_DRIVE_ON = Boolean(CLUB_DRIVE_URL && CLUB_DRIVE_KEY);
// the drawn card sent as a data URL: a JPEG, at most 1 MB
function cleanCardImage(v) {
  const m = typeof v === 'string' && v.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const data = Buffer.from(m[1], 'base64');
  if (data.length < 20 * 1024 || data.length > 1024 * 1024) return null;
  if (data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return null;
  return data;
}
async function clubToDrive(c, jpeg) {
  const r = await fetch(CLUB_DRIVE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: CLUB_DRIVE_KEY, memberId: c.memberId, name: c.name, orderId: c.orderId, image: jpeg.toString('base64') }),
    signal: AbortSignal.timeout(30e3),
  });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.ok) throw new Error(`Drive did not save the card: ${d?.error || r.status}`);
  await ClubCards.updateOne({ _id: c._id }, { $set: { driveAt: new Date(), driveId: str(d.id, 80), driveUrl: str(d.url, 300) } });
  return d;
}
async function nextMemberId() {
  const c = await Counters.findOneAndUpdate({ _id: 'clubCards' }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' });
  return `SBC ${new Date().getFullYear()} ${String(c.seq).padStart(4, '0')}`;
}
const clubSince = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
const clubPublic = (c) => ({ slot: c.slot ?? 0, name: c.name, memberId: c.memberId, since: c.since, inDrive: !CLUB_DRIVE_ON || Boolean(c.driveAt), photo: `data:${c.photo.mime};base64,${Buffer.from(c.photo.data.buffer ?? c.photo.data).toString('base64')}` });
// a photo sent as a data URL: JPEG / PNG / WebP, at most 400 KB
function cleanPhoto(v) {
  const m = typeof v === 'string' && v.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const data = Buffer.from(m[2], 'base64');
  if (data.length < 2000 || data.length > 400 * 1024) return null;
  return { mime: m[1], data };
}
async function clubOrder(req, res) {
  const orderId = str(req.body?.orderId ?? req.query.orderId, 30);
  const token = req.body?.token ?? req.query.token;
  if (!clubTokenOk(orderId, token)) return void res.status(403).json({ error: 'This link has expired. Please contact support with your order ID.' });
  const o = await Orders.findOne({ orderId, stage: { $in: STAGES } }, { projection: { orderId: 1, qty: 1, plan: 1, pack: 1 } });
  if (!o) return void res.status(404).json({ error: 'Order not found' });
  return o;
}
// who the order's cards are for: "Student 1", "Student 2", "Parent 1" for a pack; "Member 1…n" for kits
function clubMembers(o) {
  if (o.pack) {
    const n = (k, w) => Array.from({ length: k }, (_, i) => (k > 1 ? `${w} ${i + 1}` : w));
    return [...n(o.pack.students || 0, 'Student'), ...n(o.pack.parents || 0, 'Parent')];
  }
  const qty = Math.max(1, Math.min(50, Number(o.qty) || 1));
  return Array.from({ length: qty }, (_, i) => (qty > 1 ? `Member ${i + 1}` : 'Member'));
}
app.get('/api/club-card', limit(60, 10 * 60e3), async (req, res) => {
  const o = await clubOrder(req, res);
  if (!o) return;
  const cards = await ClubCards.find({ orderId: o.orderId }).sort({ slot: 1 }).toArray();
  res.set('Cache-Control', 'no-store');
  res.json({ members: clubMembers(o), cards: cards.map(clubPublic) });
});
app.post('/api/club-card', limit(80, 10 * 60e3), async (req, res) => {
  const o = await clubOrder(req, res);
  if (!o) return;
  const name = str(req.body?.name, 40).replace(/\s+/g, ' ');
  if (name.length < 2 || !/^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u.test(name)) return res.status(400).json({ error: 'Please enter the name for the card (letters only).' });
  const photo = cleanPhoto(req.body?.photo);
  if (!photo) return res.status(400).json({ error: 'Please add a clear photo (JPEG or PNG).' });
  const slot = Number(req.body?.slot ?? 0);
  if (!Number.isInteger(slot) || slot < 0 || slot >= clubMembers(o).length) return res.status(400).json({ error: 'That card is not part of this order.' });
  const now = new Date();
  const had = await ClubCards.findOne({ orderId: o.orderId, slot }, { projection: { status: 1 } });
  if (had?.status === 'printed') return res.status(409).json({ error: 'Your card has already been printed, so it can no longer be changed.' });
  const set = { name, photo, updatedAt: now };
  const c = await ClubCards.findOneAndUpdate(
    { orderId: o.orderId, slot },
    had ? { $set: set, $unset: { driveAt: '' } } : { $set: set, $setOnInsert: { orderId: o.orderId, slot, memberId: await nextMemberId(), since: clubSince(now), status: 'new', createdAt: now } },
    { upsert: true, returnDocument: 'after' },
  );
  if (!had) broadcast('clubCard', { orderId: o.orderId, name });
  res.json(clubPublic(c));
});
// the page has drawn the card: keep that image in the Drive folder too
app.post('/api/club-card/image', limit(80, 10 * 60e3), async (req, res) => {
  const o = await clubOrder(req, res);
  if (!o) return;
  if (!CLUB_DRIVE_ON) return res.json({ ok: true, inDrive: false });
  const jpeg = cleanCardImage(req.body?.image);
  if (!jpeg) return res.status(400).json({ error: 'That card image could not be read.' });
  const c = await ClubCards.findOne({ orderId: o.orderId, slot: Number(req.body?.slot ?? 0) }, { projection: { photo: 0 } });
  if (!c) return res.status(404).json({ error: 'That card has not been made yet.' });
  try {
    await clubToDrive(c, jpeg);
    res.json({ ok: true, inDrive: true });
  } catch (e) {
    console.error('[club-card]', c.memberId, e.message);
    res.status(502).json({ error: 'The card could not be saved to Drive.' });
  }
});
// admin: the cards to print, newest first, with the order's delivery details
app.get('/api/admin/club-cards', requireAdmin, async (req, res) => {
  // ?drive=pending: the cards not in the Drive folder yet (the console saves these on its own)
  const status = req.query.drive === 'pending' ? { driveAt: { $exists: false } } : ['new', 'printed'].includes(req.query.status) ? { status: req.query.status } : {};
  const cards = await ClubCards.find(status, { projection: { photo: 0 } }).sort({ createdAt: -1 }).limit(500).toArray();
  const orders = new Map((await Orders.find({ orderId: { $in: cards.map((c) => c.orderId) } }, { projection: { orderId: 1, customer: 1, stage: 1, qty: 1, pack: 1 } }).toArray()).map((o) => [o.orderId, o]));
  res.json(cards.map((c) => {
    const o = orders.get(c.orderId);
    const cu = o?.customer || {};
    return {
      id: String(c._id), orderId: c.orderId, slot: c.slot ?? 0, of: o ? clubMembers(o).length : 1, who: o ? clubMembers(o)[c.slot ?? 0] || '' : '', name: c.name, memberId: c.memberId, since: c.since, status: c.status,
      createdAt: c.createdAt, updatedAt: c.updatedAt || c.createdAt, printedAt: c.printedAt || null, stage: o?.stage || '',
      drive: CLUB_DRIVE_ON ? { saved: Boolean(c.driveAt), url: c.driveAt ? c.driveUrl || '' : '' } : null,
      customer: { name: cu.name || '', phone: cu.phone || '', address: [cu.address, cu.area, cu.taluk, cu.district, cu.state, cu.pin].filter(Boolean).join(', ') },
    };
  }));
});
app.get('/api/admin/club-cards/:id/photo', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).end();
  const c = await ClubCards.findOne({ _id: new ObjectId(req.params.id) }, { projection: { photo: 1 } });
  if (!c?.photo) return res.status(404).end();
  res.setHeader('Content-Type', c.photo.mime);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.send(Buffer.from(c.photo.data.buffer ?? c.photo.data));
});
// admin: save a card to Drive from the console (one made before Drive was set up, or whose first save failed)
app.post('/api/admin/club-cards/:id/drive', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Not found' });
  if (!CLUB_DRIVE_ON) return res.status(400).json({ error: 'Drive is not set up on the server (CLUB_DRIVE_URL and CLUB_DRIVE_KEY).' });
  const jpeg = cleanCardImage(req.body?.image);
  if (!jpeg) return res.status(400).json({ error: 'That card image could not be read.' });
  const c = await ClubCards.findOne({ _id: new ObjectId(req.params.id) }, { projection: { photo: 0 } });
  if (!c) return res.status(404).json({ error: 'Not found' });
  if (c.driveAt) return res.json({ ok: true, url: c.driveUrl || '' }); // saved meanwhile (by the buyer's page)
  try {
    const d = await clubToDrive(c, jpeg);
    res.json({ ok: true, url: str(d.url, 300) });
  } catch (e) {
    console.error('[club-card]', c.memberId, e.message);
    res.status(502).json({ error: e.message });
  }
});
app.patch('/api/admin/club-cards/:id', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const printed = req.body?.status === 'printed';
  const r = await ClubCards.findOneAndUpdate(
    { _id: new ObjectId(req.params.id) },
    printed ? { $set: { status: 'printed', printedAt: new Date() } } : { $set: { status: 'new' }, $unset: { printedAt: '' } },
    { returnDocument: 'after', projection: { photo: 0 } },
  );
  if (!r) return res.status(404).json({ error: 'Not found' });
  res.json({ ok: true, status: r.status, printedAt: r.printedAt || null });
});

// live updates: the browser sends the session cookie with EventSource automatically
app.get('/api/admin/events', (req, res) => {
  if (sessionOf(readCookie(req, COOKIE))?.role !== 'admin') return res.status(401).end();
  if (liveClients.size >= 50) return res.status(503).end(); // far more than any real team needs
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  liveClients.add(res);
  req.on('close', () => liveClients.delete(res));
});

// CSV export of all confirmed orders
// the student ID photo attached to a student-offer order (admins only)
app.get('/api/admin/student-photo/:id', requireAdmin, async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(404).end();
  const photo = await StudentIds.findOne({ _id: new ObjectId(req.params.id) });
  if (!photo) return res.status(404).end();
  res.setHeader('Content-Type', photo.mime);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(Buffer.from(photo.data.buffer ?? photo.data));
});

app.get('/api/admin/orders.csv', requireAdmin, async (req, res) => {
  // optional ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, Indian time)
  const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const filter = { stage: { $in: STAGES } };
  if (isDay(req.query.from) || isDay(req.query.to)) {
    filter.createdAt = {};
    if (isDay(req.query.from)) filter.createdAt.$gte = new Date(`${req.query.from}T00:00:00+05:30`);
    if (isDay(req.query.to)) filter.createdAt.$lte = new Date(`${req.query.to}T23:59:59.999+05:30`);
  }
  const rows = await Orders.find(filter).sort({ createdAt: -1 }).toArray();
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['Order ID', 'Date', 'Name', 'Phone', 'Email', 'Address', 'Area', 'Taluk', 'District', 'State', 'PIN', 'Qty', 'Amount', 'Payment', 'Payment ID', 'Stage', 'Return reason', 'Student offer', 'Offer picked', 'Coupon', 'Coupon discount', 'Student name', 'Level of education', 'Date of birth', 'School / college', 'Class / course', 'Student ID no.'];
  const lines = rows.map((o) => {
    const c = o.customer || {};
    return [o.orderId, new Date(o.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }), c.name, c.phone, c.email, c.address, c.area, c.taluk, c.district, c.state, c.pin, o.qty, o.amount, o.paymentStatus, o.paymentId, o.stage, o.returnReason, o.student ? 'Yes' : 'No', o.pack?.name, o.coupon?.code, o.coupon?.discount, [o.student?.firstName, o.student?.lastName].filter(Boolean).join(' '), o.student?.level, o.student?.dob, o.student?.institution, o.student?.course, o.student?.idNumber]
      .map(q)
      .join(',');
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  const span = isDay(req.query.from) || isDay(req.query.to) ? `${req.query.from || 'start'}_to_${req.query.to || 'today'}` : 'all';
  res.setHeader('Content-Disposition', `attachment; filename="x3-orders-${span}.csv"`);
  res.send('\ufeff' + [head.map(q).join(','), ...lines].join('\n'));
});

/* ---------------- production: serve the built site ---------------- */
const dist = path.resolve(import.meta.dirname, process.env.FRONTEND_DIST || '../frontend/out');
if (fs.existsSync(dist)) {
  // old .html links → clean URLs (/checkout, /track, …)
  app.get(/^\/(?!index\.html$)([\w-]+)\.html$/, (req, res) => res.redirect(301, `/${req.params[0]}${req.originalUrl.slice(req.path.length)}`));
  // checkout, tracking and admin are private: never cached by shared caches, never indexed
  app.use(['/checkout', '/track', ADMIN_PAGE], (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  // clean URLs → the page file. Next.js also writes a folder of the same name next to each page (checkout.html +
  // checkout/), and express.static would answer that folder with a redirect to /checkout/ instead of the page.
  app.get(/^\/[\w-]+$/, (req, res, next) => {
    const file = path.join(dist, `${req.path.slice(1)}.html`);
    fs.existsSync(file) ? res.sendFile(file) : next();
  });
  app.use(
    express.static(dist, {
      redirect: false,
      extensions: ['html'],
      index: 'index.html',
      dotfiles: 'ignore',
      // Files that never change under the same address are kept by the browser, so a returning visitor
      // gets the hero video and the scripts instantly: the build's fingerprinted files (/_next/static/…) for a
      // year, videos for 30 days (bump ?v= in index.html when a video is replaced).
      setHeaders(res, file) {
        if (/[\\/]_next[\\/]static[\\/]/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        else if (/\.(mp4|webm)$/i.test(file)) res.setHeader('Cache-Control', 'public, max-age=2592000');
      },
    })
  );
}
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

/* ---------------- the combined website: the LMS student app and the LMS admin on this same address ----------------
   This site keeps / and its own pages (everything above). The LMS admin is the /admin part; the student app answers
   /login and every other address that is not a file — it is a single-page app, so one page serves all its routes.
   Each is served only if it has been built (npm run build at the repo root). Their pages go out without this
   site's content policy: they talk to the LMS API, use the camera and microphone, and frame their own games. */
const lmsPage = (res) => {
  for (const h of ['Content-Security-Policy', 'Permissions-Policy', 'X-Frame-Options', 'Cross-Origin-Opener-Policy']) res.removeHeader(h);
};
const lmsFiles = (dir) =>
  express.static(dir, {
    index: false,
    redirect: false,
    dotfiles: 'ignore',
    setHeaders(res, file) {
      lmsPage(res);
      // the build's fingerprinted scripts and styles never change under the same name
      if (/[\\/]assets[\\/][^\\/]+-[\w-]{8}\.(?:js|css|woff2)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  });
const lmsApp = (dir) => (req, res, next) => {
  if (path.extname(req.path)) return next(); // a missing file is a 404, never the app's page
  lmsPage(res);
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(dir, 'index.html'));
};
const lmsAdminDist = path.resolve(import.meta.dirname, LMS_ADMIN_DIST || '../../yaticorp-lms-admin/dist');
const lmsStudentDist = path.resolve(import.meta.dirname, LMS_STUDENT_DIST || '../../yaticorp-lms-student/dist');
if (fs.existsSync(path.join(lmsAdminDist, 'index.html'))) {
  app.use('/admin', lmsFiles(lmsAdminDist));
  app.get(/^\/admin(?:\/.*)?$/, lmsApp(lmsAdminDist));
}
if (fs.existsSync(path.join(lmsStudentDist, 'index.html'))) {
  app.use(lmsFiles(lmsStudentDist));
  app.get(/^\/(?!_next\/|assets\/).*$/, lmsApp(lmsStudentDist));
}

// never leak stack traces
app.use((err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(err.status === 400 ? 400 : 500).json({ error: err.status === 400 ? 'Bad request' : 'Something went wrong. Please try again.' });
});

// stalled connections are looked for every 5 seconds (Node's default is every 30)
const server = http.createServer({ connectionsCheckingInterval: 5000 }, app);
server.listen(PORT, () => console.log(`✓ API on http://localhost:${PORT}`));
// A client must finish sending its request headers within 15 seconds and the whole request within 30,
// otherwise the connection is closed ("slow request" attacks hold thousands of half-open connections).
server.headersTimeout = 15_000;
server.requestTimeout = 30_000;
server.maxHeadersCount = 80;
