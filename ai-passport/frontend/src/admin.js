import { initPullToRefresh } from './pull-refresh.js';
import { renderClubCard } from './clubcard.js';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip } from 'chart.js';
import { BANKS } from './coupon-offers.js';
import { connectPrinter, drawMrpLabel, drawOrderLabel, drawTestLabel, labelRoute, labelSize, MAX_ACROSS, printMrpLabel, printOrderLabel, printOrderLabels, printTestLabel, setLabelSize, usbSupported } from './order-label.js';
// Admin dashboard: totals + paid orders + stage buttons. Talks to /api/admin/* using an HttpOnly session cookie
// (set by the server at sign-in; scripts can't read it, so nothing secret is stored in the browser).
const $ = (s) => document.querySelector(s);

// Smooth scroll, as on the rest of the site. Dialogs and inner scroll areas (the side drawer, payment details)
// keep their own scrolling; people who ask their system for less motion get the normal scroll.
const lenis = matchMedia('(prefers-reduced-motion: reduce)').matches
  ? null
  : new Lenis({
      lerp: 0.09,
      autoRaf: true,
      allowNestedScroll: true,
      prevent: (node) => !!node.closest?.('dialog, [data-lenis-prevent]'),
    });
const STAGES = ['accepted', 'packed', 'dispatched', 'delivered'];
const LABEL = { accepted: 'Accepted', packed: 'Packed', dispatched: 'Dispatched', delivered: 'Delivered', returned: 'Returned' };
const ALL_STAGES = [...STAGES, 'returned'];
const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');

try { sessionStorage.removeItem('x3-admin'); } catch {} // old token-based sessions
let state = { stage: 'all', q: '', page: 1, pages: 1, only: '', period: 'all' }; // only: '' | 'paid' | 'today'
let role = 'admin'; // 'admin' (the super admin: every page) or 'nepal' (the Nepal office manager: the Nepal list only)
let period = 'all'; // the report period shown on Overview and Payments (header switch)
const PERIOD_LABEL = { today: 'Today', yesterday: 'Yesterday', '7d': 'Last 7 days', '30d': 'Last 30 days', all: 'All time' };

async function api(path, opts = {}) {
  const r = await fetch(path, {
    ...opts,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'x3-admin', ...(opts.headers || {}) },
  });
  if (r.status === 401) {
    signOut();
    throw new Error('Please sign in again.');
  }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}

function signOut(tellServer = false) {
  if (typeof es !== 'undefined') es?.close();
  if (tellServer) fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'X-Requested-With': 'x3-admin' } }).catch(() => {}); // keepalive: the page leaves right after
  $('#adApp').hidden = true;
  $('#adLogin').hidden = false;
  if (EMBEDDED && !tellServer) showConnect('ended'); // the orders session ran out: one press opens it again
}
function signedIn(as) {
  role = as === 'nepal' ? 'nepal' : 'admin';
  document.body.dataset.role = role; // admin.css hides everything but the Nepal list for a manager
  $('#adLogin').hidden = true;
  $('#adApp').hidden = false;
  if (role === 'nepal') return setView('nepal'); // opens the manager's Overview or Registered page; no live feed, no other page
  if (!VIEWS[document.body.dataset.view] || document.body.dataset.view === 'nepal') setView(location.hash.slice(1));
  loadAll();
  connectLive();
  if (document.body.dataset.view === 'offer') loadOffer();
  loadClubCards(); // also fills the "to print" count in the menu
}

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('#loginMsg');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('#adEmail').value.trim()) || !$('#adPw').value) {
    msg.className = 'co-msg is-error';
    msg.textContent = 'Enter your email and password.';
    return;
  }
  msg.className = 'co-msg';
  msg.textContent = 'Signing in…';
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'x3-admin' }, body: JSON.stringify({ email: $('#adEmail').value.trim(), password: $('#adPw').value }) });
    const d = await r.json().catch(() => null);
    if (!r.ok || d?.ok !== true) {
      throw new Error(d?.error || 'The sign-in service is unavailable. Please try again shortly.');
    }
    $('#adPw').value = '';
    msg.textContent = '';
    signedIn(d.role);
  } catch (err) {
    msg.className = 'co-msg is-error';
    msg.textContent = err instanceof TypeError ? 'Couldn’t connect to the sign-in service. Check your connection and try again.' : err.message;
  }
});
/* ---------- phones: the sections live in a side drawer opened from the top bar ---------- */
{
  const btn = $('#adMenu');
  const scrim = document.createElement('div');
  scrim.className = 'ad-scrim';
  document.body.append(scrim);
  const setNav = (open) => {
    document.body.classList.toggle('ad-nav-open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  btn.addEventListener('click', () => setNav(!document.body.classList.contains('ad-nav-open')));
  scrim.addEventListener('click', () => setNav(false));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && setNav(false));
  $('#adNav').addEventListener('click', (e) => e.target.closest('a') && setNav(false));
  window.matchMedia('(min-width: 821px)').addEventListener('change', (e) => e.matches && setNav(false));
}

$('#logoutBtn').addEventListener('click', () => {
  signOut(true);
  // signing out here signs out of the platform admin too, or opening this page again would sign straight back in
  try { LMS_SIGN_IN.forEach((k) => localStorage.removeItem(k)); } catch {}
  // signed out → the sign-in page (Back won't reopen the dashboard): the one admin's sign-in at /admin/login, or
  // for a Nepal office manager, who signs in on this page, this page's own form
  window.location.replace(role === 'nepal' ? '/yatiadmin' : '/admin/login');
});
$('#refreshBtn').addEventListener('click', () => loadAll());
const ymd = (d) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
const panel = $('#exportPanel');
function setRange(r) {
  const now = new Date();
  const from = new Date(now);
  if (r === 'today') {
    $('#expFrom').value = $('#expTo').value = ymd(now);
  } else if (r === '7') {
    from.setDate(from.getDate() - 6);
    $('#expFrom').value = ymd(from);
    $('#expTo').value = ymd(now);
  } else if (r === 'month') {
    $('#expFrom').value = ymd(now).slice(0, 8) + '01';
    $('#expTo').value = ymd(now);
  } else {
    $('#expFrom').value = $('#expTo').value = '';
  }
  document.querySelectorAll('.ad-quick button').forEach((b) => b.classList.toggle('is-on', b.dataset.range === r));
  $('#expErr').textContent = '';
}
function togglePanel(open) {
  panel.hidden = !open;
  $('#exportBtn').setAttribute('aria-expanded', String(open));
}
$('#exportBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  if (panel.hidden && !$('#expFrom').value && !$('#expTo').value) setRange('month');
  togglePanel(panel.hidden);
});
document.querySelectorAll('.ad-quick button').forEach((b) => b.addEventListener('click', () => setRange(b.dataset.range)));
['expFrom', 'expTo'].forEach((id) =>
  $('#' + id).addEventListener('input', () => {
    document.querySelectorAll('.ad-quick button').forEach((b) => b.classList.remove('is-on'));
    $('#expErr').textContent = '';
  })
);
document.addEventListener('click', (e) => {
  if (!panel.hidden && !e.target.closest('.ad-export')) togglePanel(false);
});
document.addEventListener('keydown', (e) => e.key === 'Escape' && togglePanel(false));
panel.addEventListener('submit', async (e) => {
  e.preventDefault();
  const from = $('#expFrom').value;
  const to = $('#expTo').value;
  if (from && to && from > to) {
    $('#expErr').textContent = '“From” must be on or before “To”.';
    return;
  }
  const q = new URLSearchParams();
  if (from) q.set('from', from);
  if (to) q.set('to', to);
  try {
    const r = await fetch(`/api/admin/orders.csv?${q}`, { credentials: 'same-origin' });
    if (r.status === 401) return signOut();
    if (!r.ok) throw new Error();
    const name = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'x3-orders.csv';
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    togglePanel(false);
  } catch {
    $('#expErr').textContent = 'Export failed. Please try again.';
  }
});
// what an order is for: the kit (with how many) or a plan
const itemOf = (o) => (o.item && o.item !== 'YaticorpX3' ? o.item : `Yaticorp X3 × ${o.qty || 1}${o.pack?.name ? ` · ${o.pack.name}` : ''}${o.coupon?.code ? ` · coupon ${o.coupon.code}${o.coupon.payMismatch ? ' (not paid the way the offer asks)' : ''}` : ''}`); // a student offer is named after the kits

function draftGroups(items) {
  let previousDay;
  return items.map((draft) => {
    const day = dayKey(draft.updatedAt);
    const heading = day === previousDay ? '' :
      `<tr class="ad-day"><td colspan="6"><b>${esc(dayLabel(draft.updatedAt))}</b></td></tr>`;
    previousDay = day;
    const c = draft.customer;
    const address = [c.address, c.area, c.taluk, c.district, c.state, c.pin].filter(Boolean).join(', ');
    const values = [timeOnly(draft.updatedAt), c.name, c.phone, address, itemOf(draft), draft.ipAddress || 'Not recorded'];
    return heading + '<tr>' + values.map((value) => `<td>${esc(value || '—')}</td>`).join('') + '</tr>';
  }).join('');
}

let draftPage = 1;
let draftLoad = 0;
async function loadDrafts() {
  if (document.body.dataset.view !== 'drafts' || !$('#draftRows')) return;
  const request = ++draftLoad;
  try {
    const d = await api(`/api/admin/checkout-drafts?page=${draftPage}`);
    if (request !== draftLoad) return;
    if (draftPage > d.pages) {
      draftPage = d.pages;
      return loadDrafts();
    }
    $('#draftRows').innerHTML = draftGroups(d.items) || '<tr><td colspan="6" class="ad-empty">No incomplete checkouts yet.</td></tr>';
    const count = `${d.total} incomplete checkout${d.total === 1 ? '' : 's'}`;
    $('#draftInfo').textContent = d.pages > 1 ? `${count} · page ${d.page} of ${d.pages}` : count;
    $('#draftPageControls').hidden = d.pages <= 1;
    $('#draftPrev').disabled = d.page <= 1;
    $('#draftNext').disabled = d.page >= d.pages;
  } catch (error) {
    if (request === draftLoad) $('#draftRows').innerHTML = `<tr><td colspan="6" class="ad-empty">${esc(error.message)}</td></tr>`;
  }
}
$('#draftPrev')?.addEventListener('click', () => { draftPage = Math.max(1, draftPage - 1); loadDrafts(); });
$('#draftNext')?.addEventListener('click', () => { draftPage++; loadDrafts(); });
setInterval(() => {
  if (!document.hidden && !$('#adApp').hidden && document.body.dataset.view === 'drafts') loadDrafts();
}, 15000);

/* ---------- Student details: what students typed on the checkout's student step, saved as they fill it in ---------- */
const dobText = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? new Date(`${v}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
function studentGroups(items) {
  let previousDay;
  return items.map((entry) => {
    const day = dayKey(entry.updatedAt);
    const heading = day === previousDay ? '' :
      `<tr class="ad-day"><td colspan="7"><b>${esc(dayLabel(entry.updatedAt))}</b></td></tr>`;
    previousDay = day;
    const s = entry.student || {};
    const values = [timeOnly(entry.updatedAt), [s.firstName, s.lastName].filter(Boolean).join(' '), s.phone, s.level, dobText(s.dob), s.institution];
    const order = entry.ordered ? `<span class="ad-pill is-paid">Ordered${entry.orderId ? ` · ${esc(entry.orderId)}` : ''}</span>` : '<span class="ad-pill">Not ordered</span>';
    return heading + '<tr>' + values.map((value) => `<td>${esc(value || '—')}</td>`).join('') + `<td>${order}</td></tr>`;
  }).join('');
}
let studentPage = 1;
let studentLoad = 0;
async function loadStudents() {
  if (document.body.dataset.view !== 'students' || !$('#studentRows')) return;
  const request = ++studentLoad;
  try {
    const d = await api(`/api/admin/student-details?page=${studentPage}`);
    if (request !== studentLoad) return;
    if (studentPage > d.pages) {
      studentPage = d.pages;
      return loadStudents();
    }
    $('#studentRows').innerHTML = studentGroups(d.items) || '<tr><td colspan="7" class="ad-empty">No student details yet.</td></tr>';
    const count = `${d.total} student${d.total === 1 ? '' : 's'}`;
    $('#studentInfo').textContent = d.pages > 1 ? `${count} · page ${d.page} of ${d.pages}` : count;
    $('#studentPageControls').hidden = d.pages <= 1;
    $('#studentPrev').disabled = d.page <= 1;
    $('#studentNext').disabled = d.page >= d.pages;
  } catch (error) {
    if (request === studentLoad) $('#studentRows').innerHTML = `<tr><td colspan="7" class="ad-empty">${esc(error.message)}</td></tr>`;
  }
}
$('#studentPrev')?.addEventListener('click', () => { studentPage = Math.max(1, studentPage - 1); loadStudents(); });
$('#studentNext')?.addEventListener('click', () => { studentPage++; loadStudents(); });
setInterval(() => {
  if (!document.hidden && !$('#adApp').hidden && document.body.dataset.view === 'students') loadStudents();
}, 15000);

/* ---------- Nepal: everyone from Nepal who typed their details at checkout ----------
   Details submitted on the last step (no payment is taken online for Nepal) and checkouts not finished — both
   "entered" — and confirmed orders ("ordered"), newest first. The super admin sees it as the
   Nepal page, with the manager accounts under it; a Nepal office manager sees this page alone. */
const np = { show: '', q: '', page: 1, load: 0 };
const NP_TITLE = { '': 'Everyone from Nepal', submitted: 'Details submitted', unfinished: 'Not finished' };
const telLink = (n) => `<a class="ad-np-tel" href="tel:${esc(n)}">${esc(n)}</a>`;
const CALL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h3.500l1.800 4.500-2.300 1.500a11 11 0 0 0 6 6l1.500-2.300L20 15.500V19a1.500 1.500 0 0 1-1.600 1.500C10.600 20 4 13.400 3.500 5.600A1.500 1.500 0 0 1 5 4z" /></svg>';
// what the office did about a person: picked from this list, with a note written beside it (saved as soon as either changes)
const NP_FOLLOW = [['', 'New'], ['called', 'Called'], ['no_answer', 'No answer'], ['callback', 'Call back later'], ['confirmed', 'Order confirmed'], ['delivered', 'Kit delivered'], ['not_interested', 'Not interested']];
function nepalFollow(e, name) {
  if (!e.key) return '—';
  const f = e.followup || {};
  return `<div class="ad-np-fu" data-key="${esc(e.key)}">
    <select class="ad-np-fu-s" data-status="${esc(f.status || '')}" aria-label="Follow-up status for ${esc(name)}">${NP_FOLLOW.map(([v, text]) => `<option value="${v}"${v === (f.status || '') ? ' selected' : ''}>${text}</option>`).join('')}</select>
    <input class="ad-np-fu-n" type="text" maxlength="300" value="${esc(f.note || '')}" placeholder="Write a note" aria-label="Note for ${esc(name)}" />
    <small class="ad-np-fu-at">${f.updatedAt ? `Updated ${esc(fmt(f.updatedAt))}` : ''}</small>
  </div>`;
}
const nepalStatus = (e) =>
  e.kind === 'ordered'
    ? `<span class="ad-pill is-paid">Ordered${e.orderId ? ` · ${esc(e.orderId)}` : ''}</span>${LABEL[e.stage] ? `<small>${LABEL[e.stage]}</small>` : ''}`
    : e.via === 'form'
      ? `<span class="ad-pill is-sent">Details submitted</span><small>${e.ref ? `Ref ${esc(e.ref)} · ` : ''}to be called</small>`
      : '<span class="ad-pill is-wait">Not finished</span><small>left the checkout</small>';
function paintNepalTotals(t) {
  $('#npAll').textContent = t.all.toLocaleString('en-IN');
  $('#npSubmitted').textContent = t.submitted.toLocaleString('en-IN');
  $('#npUnfinished').textContent = t.unfinished.toLocaleString('en-IN');
}
function nepalRows(items) {
  let previousDay;
  return items.map((e) => {
    const day = dayKey(e.at);
    const heading = day === previousDay ? '' : `<tr class="ad-day"><td colspan="7"><b>${esc(dayLabel(e.at))}</b></td></tr>`;
    previousDay = day;
    const s = e.student || {};
    const c = e.customer || {};
    const student = [s.firstName, s.lastName].filter(Boolean).join(' ');
    const phones = [...new Set([c.phone, s.phone].filter(Boolean))];
    const address = [c.address, c.area, c.taluk, c.district, c.state, c.pin].filter(Boolean).join(', ');
    // the person to deliver to is named only when it is someone other than the student
    const contact = c.name && c.name.toLowerCase() !== student.toLowerCase() && student ? `<b>${esc(c.name)}</b>` : '';
    return `${heading}<tr>
      <td>${esc(timeOnly(e.at))}</td>
      <td><b>${esc(student || c.name || '—')}</b>${[s.level, s.institution].filter(Boolean).map((x) => `<small>${esc(x)}</small>`).join('')}</td>
      <td>${phones.length ? `<div class="ad-np-phone">${phones.map(telLink).join('')}<a class="ad-np-call" href="tel:${esc(phones[0])}" aria-label="Call ${esc(student || c.name || phones[0])}">${CALL_ICON}Call</a></div>` : '—'}</td>
      <td>${contact}${address ? `<span>${esc(address)}</span>` : contact ? '' : '—'}</td>
      <td>${esc(itemOf(e))}</td>
      <td>${nepalStatus(e)}</td>
      <td>${nepalFollow(e, student || c.name || 'this person')}</td>
    </tr>`;
  }).join('');
}
// someone is picking a status or writing a note: the list is not redrawn under them
const nepalEditing = () => $('#npRows')?.contains(document.activeElement) && document.activeElement.matches('select, input');
// the status list or the note changed: saved at once, and the cell says so
$('#npRows')?.addEventListener('change', async (e) => {
  const cell = e.target.closest('.ad-np-fu');
  if (!cell) return;
  const said = cell.querySelector('.ad-np-fu-at');
  const body = e.target.matches('select') ? { status: e.target.value } : { note: e.target.value.trim() };
  if (e.target.matches('select')) e.target.dataset.status = e.target.value; // its colour follows the status
  said.className = 'ad-np-fu-at';
  said.textContent = 'Saving…';
  try {
    const d = await api('/api/admin/nepal/followup', { method: 'PATCH', body: JSON.stringify({ key: cell.dataset.key, ...body }) });
    said.classList.add('is-ok');
    said.textContent = `Saved · ${fmt(d.updatedAt)}`;
  } catch (error) {
    said.classList.add('is-error');
    said.textContent = error.message;
  }
});
// Enter in the note saves it (the box gives up the cursor, which is what saves)
$('#npRows')?.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.matches('.ad-np-fu-n') && e.target.blur());
async function loadNepal(quiet = false) {
  if (document.body.dataset.view !== 'nepal' || !$('#npRows')) return;
  if (quiet && nepalEditing()) return; // a refresh nobody asked for waits until the follow-up being typed is saved
  const request = ++np.load;
  try {
    const d = await api(`/api/admin/nepal?page=${np.page}&show=${np.show}&q=${encodeURIComponent(np.q)}`);
    if (request !== np.load) return;
    if (np.page > d.pages) {
      np.page = d.pages;
      return loadNepal();
    }
    const none = np.q ? `No one matches “${esc(np.q)}”.` : np.show === 'submitted' ? 'No one has submitted their details yet.' : np.show === 'unfinished' ? 'No unfinished checkouts: everyone who started has submitted their details.' : 'No one from Nepal has registered yet. They will show here as soon as someone fills in the checkout.';
    if (quiet && nepalEditing()) return;
    $('#npRows').innerHTML = nepalRows(d.items) || `<tr><td colspan="7" class="ad-empty">${none}</td></tr>`;
    paintNepalTotals(d.totals);
    const count = `${d.total} ${d.total === 1 ? 'person' : 'people'}`;
    $('#npInfo').textContent = d.pages > 1 ? `${count} · page ${d.page} of ${d.pages}` : count;
    $('#npPageControls').hidden = d.pages <= 1;
    $('#npPrev').disabled = d.page <= 1;
    $('#npNext').disabled = d.page >= d.pages;
  } catch (error) {
    if (request === np.load && !quiet) $('#npRows').innerHTML = `<tr><td colspan="7" class="ad-empty">${esc(error.message)}</td></tr>`;
  }
}
// the three figures are the filter
document.querySelectorAll('[data-np-show]').forEach((btn) =>
  btn.addEventListener('click', () => {
    np.show = btn.dataset.npShow;
    np.page = 1;
    document.querySelectorAll('[data-np-show]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    $('#npTitle').textContent = NP_TITLE[np.show];
    // on the manager's Overview a figure opens the list narrowed to it
    if (role === 'nepal' && document.body.dataset.np === 'overview') setNepalPage('registered', true);
    else loadNepal();
  })
);

/* The Nepal office manager's two pages: Overview (the figures, registrations per day, the newest few) and
   Registered (the figures as the filter, and the full list). The super admin sees figures, list and manager
   access together on the one Nepal page. */
const NP_PAGES = { overview: 'Overview', registered: 'Registered' };
function setNepalPage(page, push = false) {
  if (!NP_PAGES[page]) page = 'overview';
  document.body.dataset.np = page;
  $('#viewTitle').textContent = NP_PAGES[page];
  document.querySelectorAll('.ad-side-nav a[data-np-go]').forEach((a) => a.classList.toggle('is-on', a.dataset.npGo === page));
  if (push && location.hash !== '#' + page) history.pushState(null, '', '#' + page);
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo({ top: 0 });
  if ($('#adApp').hidden) return;
  if (page === 'overview') loadNepalDash();
  else loadNepal();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-np-go]');
  if (!a) return;
  e.preventDefault();
  // the super admin has it all on one page: "View all" goes down to the list there
  if (role !== 'nepal') return lenis ? lenis.scrollTo($('.ad-np-list'), { offset: -96 }) : $('.ad-np-list').scrollIntoView({ block: 'start' }); // (-96: clear of the sticky header)
  setNepalPage(a.dataset.npGo, true);
});
let npDashLoad = 0;
let npDays = []; // the last 30 days: [{ day, submitted, unfinished }]
let npRange = 14;
let npChart = null;
// the chart's two series (checked for colour-blind separation): submitted is the solid line, not finished the dashed one
const NPC = { sub: '#2453e6', unf: '#c2620a' };
const npDayText = (day, opts) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', opts);
function renderNepalChart() {
  const canvas = $('#npCanvas');
  if (!canvas) return;
  const days = npDays.slice(-npRange);
  const both = (d) => d.submitted + d.unfinished;
  const total = days.reduce((n, d) => n + both(d), 0);
  // against the same number of days just before (only when those days are loaded: the 30-day view has none)
  const before = npDays.length >= npRange * 2 ? npDays.slice(-npRange * 2, -npRange).reduce((n, d) => n + both(d), 0) : null;
  const diff = before == null ? '' : total === before ? ' · same as the period before' : ` · ${Math.abs(total - before).toLocaleString('en-IN')} ${total > before ? 'more' : 'fewer'} than the ${npRange} days before`;
  $('#npTrendTotal').textContent = total.toLocaleString('en-IN');
  $('#npTrendMeta').textContent = `in the last ${npRange} days${diff}`;
  $('#npTrendEmpty').hidden = total > 0;
  canvas.setAttribute('aria-label', `Registrations per day for the last ${npRange} days: ${days.reduce((n, d) => n + d.submitted, 0)} submitted their details, ${days.reduce((n, d) => n + d.unfinished, 0)} did not finish`);
  const labels = days.map((d, i) => (i === days.length - 1 ? 'Today' : npDayText(d.day, { day: 'numeric', month: 'short' })));
  if (npChart) {
    npChart.$days = days;
    npChart.data.labels = labels;
    npChart.data.datasets[0].data = days.map((d) => d.submitted);
    npChart.data.datasets[1].data = days.map((d) => d.unfinished);
    npChart.update();
    return;
  }
  const dot = (colour) => ({ pointRadius: 0, pointHoverRadius: 5, pointHoverBackgroundColor: '#fff', pointHoverBorderColor: colour, pointHoverBorderWidth: 2.5, pointHitRadius: 12 });
  npChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Details submitted',
          data: days.map((d) => d.submitted),
          borderColor: NPC.sub,
          borderWidth: 2,
          cubicInterpolationMode: 'monotone',
          fill: true,
          backgroundColor: (c) => {
            const area = c.chart.chartArea;
            if (!area) return 'rgba(36, 83, 230, 0.1)';
            const g = c.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(36, 83, 230, 0.2)');
            g.addColorStop(1, 'rgba(36, 83, 230, 0)');
            return g;
          },
          ...dot(NPC.sub),
          order: 1,
        },
        { label: 'Not finished', data: days.map((d) => d.unfinished), borderColor: NPC.unf, borderWidth: 2, borderDash: [5, 4], cubicInterpolationMode: 'monotone', fill: false, ...dot(NPC.unf), order: 2 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450 },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 8, right: 8 } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: CH.axis },
          ticks: {
            autoSkip: true, autoSkipPadding: 16, maxRotation: 0, padding: 8,
            color: (c) => (c.index === c.chart.data.labels.length - 1 ? CH.ink : CH.muted),
            font: (c) => ({ size: 11, weight: c.index === c.chart.data.labels.length - 1 ? 700 : 500 }),
          },
        },
        y: { beginAtZero: true, suggestedMax: 4, border: { display: false }, grid: { color: CH.grid, drawTicks: false }, ticks: { precision: 0, maxTicksLimit: 5, padding: 12, color: CH.muted, font: { size: 11, weight: 500 } } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#fff', borderColor: CH.grid, borderWidth: 1, cornerRadius: 10, padding: 12, caretSize: 0, caretPadding: 12,
          boxWidth: 8, boxHeight: 8, usePointStyle: true,
          titleColor: CH.ink, titleFont: { size: 12.5, weight: 700 }, titleMarginBottom: 8,
          bodyColor: CH.text, bodyFont: { size: 12.5, weight: 500 }, bodySpacing: 5,
          callbacks: {
            title: (items) => npDayText(items[0].chart.$days[items[0].dataIndex].day, { weekday: 'short', day: 'numeric', month: 'short' }),
            label: (item) => ` ${Number(item.raw).toLocaleString('en-IN')} ${item.datasetIndex === 0 ? 'submitted their details' : 'did not finish'}`,
            labelColor: (item) => ({ borderColor: item.datasetIndex === 0 ? NPC.sub : NPC.unf, backgroundColor: item.datasetIndex === 0 ? NPC.sub : NPC.unf }),
          },
        },
      },
    },
    plugins: [guide],
  });
  npChart.$days = days;
}
$('#npRange')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-days]');
  if (!b) return;
  npRange = Number(b.dataset.days);
  document.querySelectorAll('#npRange button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  renderNepalChart();
});
// a ranked list of bars (province, class, district, school): the longest bar is the most common
function nepalRank(id, rows, none) {
  const most = Math.max(1, ...rows.map((r) => r.n));
  $(id).innerHTML = rows.length
    ? rows.map((r) => `<li title="${esc(r.name)}: ${r.n}"><span>${esc(r.name)}</span><b>${r.n.toLocaleString('en-IN')}</b><i><em style="width:${Math.max(2, Math.round((r.n / most) * 100))}%"></em></i></li>`).join('')
    : `<li class="ad-empty">${none}</li>`;
}
async function loadNepalDash() {
  // the manager's Overview page, or the super admin's Nepal page (which shows the charts above the list)
  if (document.body.dataset.view !== 'nepal' || (role === 'nepal' && document.body.dataset.np !== 'overview')) return;
  const request = ++npDashLoad;
  try {
    const d = await api('/api/admin/nepal?page=1&stats=1');
    if (request !== npDashLoad) return;
    paintNepalTotals(d.totals);
    npDays = d.stats.days;
    renderNepalChart();
    // form completion: of everyone who started, how many sent their details (an old paid order counts as sent)
    const sent = d.totals.submitted + d.totals.ordered;
    const left = d.totals.unfinished;
    const all = sent + left;
    $('#npRate').textContent = all ? `${Math.round((sent / all) * 100)}%` : '—';
    $('#npRateText').textContent = all ? 'of the people who started the checkout submitted their details' : 'No one has started the checkout yet';
    $('#npSplit').style.setProperty('--sub-share', all ? sent / all : 0);
    $('#npSplit').classList.toggle('is-empty', !all);
    $('#npSplit').setAttribute('aria-label', `${sent} submitted their details, ${left} did not finish`);
    $('#npKeySub').textContent = sent.toLocaleString('en-IN');
    $('#npKeyUnf').textContent = left.toLocaleString('en-IN');
    const sum = (rows) => rows.reduce((n, x) => n + x.submitted + x.unfinished, 0);
    const week = sum(npDays.slice(-7));
    const weekBefore = sum(npDays.slice(-14, -7));
    $('#npToday').textContent = sum(npDays.slice(-1)).toLocaleString('en-IN');
    $('#npWeek').textContent = week.toLocaleString('en-IN');
    $('#npWeekDelta').textContent = week === weekBefore ? 'same as the week before' : `${Math.abs(week - weekBefore)} ${week > weekBefore ? 'more' : 'fewer'} than the week before`;
    nepalRank('#npProvinces', d.stats.provinces, 'No addresses yet.');
    nepalRank('#npLevels', d.stats.levels, 'No student details yet.');
    nepalRank('#npDistricts', d.stats.districts, 'No addresses yet.');
    nepalRank('#npSchools', d.stats.schools, 'No student details yet.');
    // class and school are asked only in the student checkout: with none on record, those two cards step aside
    $('#npLevels').closest('section').hidden = !d.stats.levels.length;
    $('#npSchools').closest('section').hidden = !d.stats.schools.length;
    $('#npRecent').innerHTML = d.items.slice(0, 6).map((e) => {
      const s = e.student || {};
      const c = e.customer || {};
      const where = [c.district, s.institution].filter(Boolean).join(' · ');
      return `<li><span class="ad-np-who"><b>${esc([s.firstName, s.lastName].filter(Boolean).join(' ') || c.name || '—')}</b><small>${esc(where || c.phone || s.phone || '')}</small></span><span class="ad-np-when">${nepalStatus(e).replace(/<small>.*<\/small>/, '')}<small>${esc(fmt(e.at))}</small></span></li>`;
    }).join('') || '<li class="ad-empty">No one has registered yet. They will show here as soon as someone fills in the checkout.</li>';
  } catch (error) {
    if (request === npDashLoad) $('#npRecent').innerHTML = `<li class="ad-empty">${esc(error.message)}</li>`;
  }
}
{
  let typing;
  $('#npSearch')?.addEventListener('input', (e) => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      np.q = e.target.value.trim();
      np.page = 1;
      loadNepal();
    }, 250);
  });
}
$('#npPrev')?.addEventListener('click', () => { np.page = Math.max(1, np.page - 1); loadNepal(); });
$('#npNext')?.addEventListener('click', () => { np.page++; loadNepal(); });
setInterval(() => {
  if (document.hidden || $('#adApp').hidden || document.body.dataset.view !== 'nepal') return;
  if (role === 'nepal') return document.body.dataset.np === 'overview' ? loadNepalDash() : loadNepal(true);
  loadNepal(true); // the super admin's Nepal page shows the charts and the list together
  loadNepalDash();
}, 20000);

/* Manager access (super admin only): the accounts that sign in on this same page and see the Nepal list alone */
const NEPAL_LINK = `${location.origin}/yatiadmin`;
if ($('#npLink')) $('#npLink').textContent = NEPAL_LINK.replace(/^https?:\/\//, '');
function npSay(text, kind = '') {
  $('#npMsg').className = `ad-np-msg${kind ? ` is-${kind}` : ''}`;
  $('#npMsg').textContent = text;
}
async function loadManagers() {
  if (role !== 'admin' || document.body.dataset.view !== 'nepal' || !$('#npMgrs')) return;
  try {
    const d = await api('/api/admin/nepal/managers');
    $('#npMgrs').innerHTML = d.items.length
      ? d.items.map((m) => `<li><span class="ad-np-mgr"><b>${esc(m.email)}</b><small>Can sign in · added ${esc(fmt(m.createdAt))}</small></span><button type="button" class="ad-btn" data-np-remove="${esc(m.email)}">Remove</button></li>`).join('')
      : '<li class="ad-empty">No manager yet. Add one below to give the Nepal office its own sign-in.</li>';
  } catch (error) {
    $('#npMgrs').innerHTML = `<li class="ad-empty">${esc(error.message)}</li>`;
  }
}
$('#npCopy')?.addEventListener('click', async () => {
  const label = $('#npCopy').lastChild;
  try {
    await navigator.clipboard.writeText(NEPAL_LINK);
    label.textContent = 'Copied';
  } catch {
    label.textContent = NEPAL_LINK; // no clipboard here: show the link to copy by hand
  }
  setTimeout(() => (label.textContent = 'Copy sign-in link'), 2200);
});
$('#npGen')?.addEventListener('click', () => {
  // 12 characters without the look-alikes (0/O, 1/l/I), easy to read out over the phone
  const set = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  $('#npPw').value = Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => set[n % set.length]).join('');
  npSay('');
});
$('#npAddForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#npEmail').value.trim().toLowerCase();
  const password = $('#npPw').value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return (npSay('Enter the manager’s email address.', 'error'), $('#npEmail').focus());
  if (password.length < 8) return (npSay('Use a password of at least 8 characters, or press Suggest.', 'error'), $('#npPw').focus());
  $('#npAddBtn').disabled = true;
  npSay('Saving…');
  try {
    const d = await api('/api/admin/nepal/managers', { method: 'POST', body: JSON.stringify({ email, password }) });
    $('#npAddForm').reset();
    npSay(`${d.updated ? 'Password changed' : 'Manager added'}. Send ${email} the sign-in link and this password: ${password}`, 'ok');
    await loadManagers();
  } catch (error) {
    npSay(error.message, 'error');
  } finally {
    $('#npAddBtn').disabled = false;
  }
});
// Remove asks once more on the same button, then takes the manager's access away (and signs them out)
$('#npMgrs')?.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-np-remove]');
  if (!btn) return;
  if (!btn.classList.contains('is-armed')) {
    btn.classList.add('is-armed');
    btn.textContent = 'Remove access?';
    setTimeout(() => btn.isConnected && (btn.classList.remove('is-armed'), (btn.textContent = 'Remove')), 4000);
    return;
  }
  btn.disabled = true;
  try {
    await api(`/api/admin/nepal/managers/${encodeURIComponent(btn.dataset.npRemove)}`, { method: 'DELETE' });
    npSay(`${btn.dataset.npRemove} can no longer sign in.`, 'ok');
  } catch (error) {
    npSay(error.message, 'error');
  }
  loadManagers();
});

/* ---------- views: Overview / Orders / Requests ---------- */
const VIEWS = { overview: 'Overview', orders: 'Orders', drafts: 'Incomplete checkouts', students: 'Student details', nepal: 'Nepal students', payments: 'Payments', requests: 'Requests', reviews: 'Reviews', coupons: 'Coupons', offer: 'Offer countdown', clubcards: 'Club cards', settings: 'Settings' };
// hidden from the console (2026-12-30, the user: "hide review, requests, club card", then "hide offer countdown also"): no menu link, and their
// addresses open Overview. The pages and their data are kept; take a name out of this list to bring one back
// (and the class and `hidden` off its link in markup/yatiadmin.html).
const VIEWS_OFF = new Set(['requests', 'reviews', 'offer', 'clubcards']);
function setView(v, push = false) {
  if (!VIEWS[v] || VIEWS_OFF.has(v)) v = 'overview';
  if (role === 'nepal') {
    // a Nepal office manager has the Nepal section alone, as two pages of their own: Overview and Registered
    document.body.dataset.view = 'nepal';
    return setNepalPage(location.hash.slice(1));
  }
  document.body.dataset.view = v;
  $('#viewTitle').textContent = VIEWS[v];
  document.querySelectorAll('.ad-side-nav a[data-view]').forEach((a) => a.classList.toggle('is-on', a.dataset.view === v));
  if (push && location.hash !== '#' + v) history.pushState(null, '', '#' + v);
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo({ top: 0 });
  if (v === 'drafts' && !$('#adApp').hidden) loadDrafts();
  if (v === 'students' && !$('#adApp').hidden) loadStudents();
  if (v === 'nepal' && !$('#adApp').hidden) (loadNepal(), loadNepalDash(), loadManagers());
  if (v === 'coupons' && !$('#adApp').hidden) loadCoupons().catch((e) => cpFail(e));
  if (v === 'coupons' && !$('#adApp').hidden) loadCodes().catch((e) => ccFail(e));
  if (v === 'offer' && !$('#adApp').hidden) loadOffer();
  if (v === 'clubcards' && !$('#adApp').hidden) loadClubCards();
  if (v === 'orders') setTimeout(() => $('#adSearch').focus({ preventScroll: true }), 50);
  if (v === 'settings') setTimeout(settingsShow, 0); // (after the page's script has run through: this is also called as it starts)
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-view]');
  if (!a) return;
  e.preventDefault();
  if (a.dataset.view === 'orders' && (state.only || state.period !== 'all')) showOrders(''); // the menu always opens the full list
  else setView(a.dataset.view, true);
});

/* ---------- key figures: each one opens the orders it counts ---------- */
const ONLY_TITLE = { '': 'All orders', kits: 'Kit orders', paid: 'Paid orders', today: "Today's orders", nolabel: 'Label not printed' };
function paintOnly() {
  $('#labelTodo')?.setAttribute('aria-pressed', String(state.only === 'nolabel'));
  const base = ONLY_TITLE[state.only] || ONLY_TITLE[''];
  $('#ordersTitle').textContent = state.period !== 'all' ? `${base === 'All orders' ? 'Orders' : base} · ${PERIOD_LABEL[state.period]}` : base;
  $('#onlyClear').hidden = !state.only && state.period === 'all';
}
// opens the orders list narrowed the way a dashboard figure counts them
function showOrders(only, opts = {}) {
  state = { ...state, only: only === 'all' ? '' : only, period: opts.period || 'all', stage: opts.stage || 'all', q: '', page: 1 };
  $('#adSearch').value = '';
  document.querySelectorAll('#stageTabs [data-stage]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.stage === state.stage)));
  paintOnly();
  setView('orders', true);
  loadOrders().catch(() => {});
}
$('#onlyClear').addEventListener('click', () => showOrders(''));
window.addEventListener('popstate', () => setView(location.hash.slice(1)));
setView(location.hash.slice(1));

/* ---------- Performance: the key figures for the chosen period, each one opens what it counts ---------- */
const nf = (n) => Number(n || 0).toLocaleString('en-IN');
async function loadAnalytics() {
  const a = await api(`/api/admin/analytics?${new URLSearchParams({ period })}`);
  if (a.period !== period) return;
  for (const key of ['visitors', 'orders', 'ordersIndia', 'ordersNepal', 'kits', 'revenue']) {
    const el = $(`[data-val="${key}"]`);
    if (el) el.textContent = key === 'revenue' ? inr(a[key]) : nf(a[key]);
  }
}

/* ---------- Visitor behaviour from Microsoft Clarity (server caches it, the API allows ~10 calls a day) ---------- */
let clDays = 3;
const clFmt = {
  sessions: nf, users: nf,
  pagesPerSession: (v) => v.toFixed(1),
  scrollDepth: (v) => `${Math.round(v)}%`,
  activeTime: (v) => (v >= 60 ? `${Math.floor(v / 60)}m ${Math.round(v % 60)}s` : `${Math.round(v)}s`),
};
async function loadClarity() {
  const note = $('#clNote');
  const days = clDays;
  let d;
  try { d = await api(`/api/admin/clarity?days=${days}`); } catch (e) { note.textContent = e.message; return; }
  if (days !== clDays) return;
  if (d.link) $('#clOpen').href = d.link;
  $('#clarity').classList.toggle('is-off', !d.configured || !!d.error);
  if (!d.configured) {
    note.textContent = 'Tracking is live. To show figures here, add CLARITY_API_TOKEN on the server (Clarity → Settings → Data export).';
    return;
  }
  if (d.error) { note.textContent = d.error; return; }
  for (const el of document.querySelectorAll('[data-cl]')) {
    const key = el.dataset.cl;
    const v = d[key];
    el.textContent = v === null || v === undefined || Number.isNaN(v) ? '—' : (clFmt[key] || ((x) => `${Math.round(x * 10) / 10}%`))(v);
  }
  const when = new Date(d.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  note.textContent = `Last ${days === 1 ? '24 hours' : days + ' days'} · updated ${when}${d.stale ? ' (cached)' : ''} · % = share of sessions`;
}
document.querySelectorAll('.ad-cl-days button').forEach((b) => b.addEventListener('click', () => {
  clDays = Number(b.dataset.days);
  document.querySelectorAll('.ad-cl-days button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
  $('#clNote').textContent = 'Loading…';
  loadClarity();
}));

const visitorDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
let visitorPage = 1;
let visitorRequest = 0;
async function loadVisitorLog() {
  if ($('#visitorLog').hidden) return;
  const request = ++visitorRequest;
  const rows = $('#visitorRows');
  try {
    const d = await api(`/api/admin/visitors?${new URLSearchParams({ period, page: visitorPage })}`);
    if (request !== visitorRequest) return;
    rows.innerHTML = d.items.length
      ? d.items.map((day) => `<tr><td>${visitorDate.format(new Date(day._id + 'T00:00:00+05:30'))}</td><td>${nf(day.visitors)}</td><td>${nf(day.views)}</td></tr>`).join('')
      : '<tr><td colspan="3" class="ad-empty">No visits in this period.</td></tr>';
    visitorPage = d.page;
    $('#visitorPager').hidden = d.pages <= 1;
    $('#visitorPageInfo').textContent = `Page ${d.page} of ${d.pages}`;
    $('#visitorPrev').disabled = d.page <= 1;
    $('#visitorNext').disabled = d.page >= d.pages;
  } catch (err) {
    if (request !== visitorRequest) return;
    rows.innerHTML = `<tr><td colspan="3" class="ad-empty">${esc(err.message)}</td></tr>`;
    $('#visitorPager').hidden = true;
  }
}
function showVisitorPage(page) {
  visitorPage = page;
  $('#visitorRows').innerHTML = '<tr><td colspan="3" class="ad-empty">Loading visits…</td></tr>';
  $('#visitorPrev').disabled = $('#visitorNext').disabled = true;
  loadVisitorLog();
}
$('#visitorPrev').addEventListener('click', () => showVisitorPage(visitorPage - 1));
$('#visitorNext').addEventListener('click', () => showVisitorPage(visitorPage + 1));
const GO = {
  visitors() {
    const log = $('#visitorLog');
    log.hidden = !log.hidden;
    $('[data-go="visitors"]').setAttribute('aria-expanded', String(!log.hidden));
    if (!log.hidden) showVisitorPage(1);
  },
  orders: () => showOrders('', { period }),
  india: () => showOrders('', { period }),
  nepal: () => setView('nepal', true), // the Nepal list: who sent their details, and who ordered
  kits: () => showOrders('kits', { period }),
  revenue() {
    clearTimeout(payQt);
    $('#paySearch').value = '';
    pay = { ...pay, status: 'paid', q: '', page: 1 };
    document.querySelectorAll('#payTabs button').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.status === 'paid')));
    setView('payments', true);
    loadPayments().catch(payFail);
  },
};
$('#anGrid').addEventListener('click', (e) => {
  const c = e.target.closest('[data-go]');
  if (c) GO[c.dataset.go]?.();
});
// the period switch (Overview and Payments)
$('#periodTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-period]');
  if (!b || b.dataset.period === period) return;
  period = b.dataset.period;
  if (!$('#visitorLog').hidden) showVisitorPage(1);
  document.querySelectorAll('#periodTabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  pay.page = 1;
  loadAnalytics().catch(() => {});
  loadPayments().catch(payFail);
});

const STAGE_COLOR = { accepted: '#2350d8', packed: '#0ea5e9', dispatched: '#5b4fd6', delivered: '#1f7a5a', returned: '#b4423c' };
async function loadStats() {
  const s = await api('/api/admin/stats');
  // pipeline
  const total = ALL_STAGES.reduce((a, k) => a + (s.byStage?.[k] || 0), 0);
  $('#pipeBar').innerHTML = total
    ? ALL_STAGES.map((k) => {
        const n = s.byStage?.[k] || 0;
        return n ? `<i style="flex:${n};background:${STAGE_COLOR[k]}" title="${LABEL[k]}: ${n}"></i>` : '';
      }).join('')
    : '<i style="flex:1;background:#e8edf5"></i>';
  $('#sStages').innerHTML = ALL_STAGES.map((k) => {
    const n = s.byStage?.[k] || 0;
    const pct = total ? Math.round((n / total) * 100) : 0;
    return `<li><i style="background:${STAGE_COLOR[k]}"></i><span>${LABEL[k]}</span><b>${n}</b><small>${pct}%</small></li>`;
  }).join('');
  renderChart(s.days || []);
  renderVisits();
  $('#updatedAt').textContent = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

/* ---------- orders chart (Chart.js): orders per day as a smooth area line ----------
   Hovering or tapping a day shows its orders and the money received that day. */
Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Tooltip);
Chart.defaults.font.family = "'Manrope', system-ui, sans-serif";
const CH = { line: '#2453e6', ink: '#101828', text: '#344054', muted: '#8a94a6', grid: '#e3e6ec', axis: '#cfd5df' };
let chartDays = [];
let chartRange = 14;
let chart = null;
// a thin dashed vertical guide under the pointer
const guide = {
  id: 'guide',
  beforeDatasetsDraw(c) {
    const act = c.tooltip?.getActiveElements?.() || [];
    if (!act.length) return;
    const { ctx, chartArea } = c;
    ctx.save();
    ctx.strokeStyle = CH.axis;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(act[0].element.x, chartArea.top);
    ctx.lineTo(act[0].element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};
const dayText = (d, o) => new Date(d.date + 'T00:00:00').toLocaleDateString('en-IN', o);
function renderChart(all) {
  if (all) chartDays = all;
  const days = chartDays.slice(-chartRange);
  const orders = days.reduce((t, d) => t + d.orders, 0);
  const amount = days.reduce((t, d) => t + d.amount, 0);
  $('#chTotal').textContent = orders;
  $('#chMeta').textContent = `${inr(amount)} received · last ${chartRange} days`;
  $('#chEmpty').hidden = orders > 0;
  const canvas = $('#chartCanvas');
  canvas.setAttribute('aria-label', `Orders per day for the last ${chartRange} days: ${orders} order${orders === 1 ? '' : 's'}, ${inr(amount)} received`);
  const labels = days.map((d, i) => (i === days.length - 1 ? 'Today' : dayText(d, { day: 'numeric', month: 'short' })));
  const values = days.map((d) => d.orders);
  if (chart) {
    chart.$days = days;
    chart.data.labels = labels;
    chart.data.datasets[0].data = values;
    chart.update();
    return;
  }
  chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          data: values,
          borderColor: CH.line,
          borderWidth: 2,
          cubicInterpolationMode: 'monotone', // smooth, and never dips below zero
          fill: true,
          backgroundColor: (c) => {
            const area = c.chart.chartArea;
            if (!area) return 'rgba(36, 83, 230, 0.1)';
            const g = c.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(36, 83, 230, 0.22)');
            g.addColorStop(1, 'rgba(36, 83, 230, 0)');
            return g;
          },
          pointRadius: (c) => (c.raw ? 3 : 0), // a dot only on days that had orders
          pointBackgroundColor: '#fff',
          pointBorderColor: CH.line,
          pointBorderWidth: 2,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: CH.line,
          pointHoverBorderWidth: 2.5,
          pointHitRadius: 12,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450 },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 8, right: 8 } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: CH.axis },
          ticks: {
            autoSkip: true,
            autoSkipPadding: 16,
            maxRotation: 0,
            padding: 8,
            color: (c) => (c.index === c.chart.data.labels.length - 1 ? CH.ink : CH.muted),
            font: (c) => ({ size: 11, weight: c.index === c.chart.data.labels.length - 1 ? 700 : 500 }),
          },
        },
        y: {
          beginAtZero: true,
          suggestedMax: 4,
          border: { display: false, dash: [3, 4] },
          grid: { color: CH.grid, drawTicks: false },
          ticks: { precision: 0, maxTicksLimit: 5, padding: 12, color: CH.muted, font: { size: 11, weight: 500 } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#fff',
          borderColor: CH.grid,
          borderWidth: 1,
          cornerRadius: 10,
          padding: 12,
          caretSize: 0,
          caretPadding: 12,
          displayColors: false,
          titleColor: CH.ink,
          titleFont: { size: 12.5, weight: 700 },
          titleMarginBottom: 8,
          bodyColor: CH.text,
          bodyFont: { size: 12.5, weight: 500 },
          bodySpacing: 5,
          callbacks: {
            title: (items) => dayText(items[0].chart.$days[items[0].dataIndex], { weekday: 'short', day: 'numeric', month: 'short' }),
            label: (item) => `${item.raw} order${item.raw === 1 ? '' : 's'}`,
            afterLabel: (item) => `${inr(item.chart.$days[item.dataIndex].amount)} received`,
          },
        },
      },
    },
    plugins: [guide],
  });
  chart.$days = days;
}
/* ---------- visitors chart: unique visitors per day (green area) and page views (dashed line) ----------
   Uses the same 30 days as the orders chart; hovering a day shows its visitors, page views and orders. */
const VC = { vis: '#177a55', views: '#98a2b3' };
let visitRange = 14;
let visitChart = null;
function renderVisits() {
  const days = chartDays.slice(-visitRange);
  const nf = (n) => Number(n || 0).toLocaleString('en-IN');
  const visitors = days.reduce((t, d) => t + (d.visitors || 0), 0);
  const views = days.reduce((t, d) => t + (d.views || 0), 0);
  const orders = days.reduce((t, d) => t + d.orders, 0);
  $('#vTotal').textContent = nf(visitors);
  $('#vMeta').textContent = `unique visitors · last ${visitRange} days`;
  $('#vStats').innerHTML = [
    ['Page views', nf(views)],
    ['Avg. per day', nf(Math.round(visitors / Math.max(1, days.length)))],
    ['Pages per visitor', visitors ? (views / visitors).toFixed(1) : '—'],
    ['Ordered', visitors ? `${((orders / visitors) * 100).toFixed(1)}%` : '—'],
  ]
    .map(([k, v]) => `<li><span>${k}</span><b>${v}</b></li>`)
    .join('');
  $('#vEmpty').hidden = visitors > 0;
  const canvas = $('#visitCanvas');
  canvas.setAttribute('aria-label', `Visitors per day for the last ${visitRange} days: ${visitors} unique visitors, ${views} page views`);
  const labels = days.map((d, i) => (i === days.length - 1 ? 'Today' : dayText(d, { day: 'numeric', month: 'short' })));
  if (visitChart) {
    visitChart.$days = days;
    visitChart.data.labels = labels;
    visitChart.data.datasets[0].data = days.map((d) => d.visitors || 0);
    visitChart.data.datasets[1].data = days.map((d) => d.views || 0);
    visitChart.update();
    return;
  }
  visitChart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Unique visitors',
          data: days.map((d) => d.visitors || 0),
          borderColor: VC.vis,
          borderWidth: 2,
          cubicInterpolationMode: 'monotone',
          fill: true,
          backgroundColor: (c) => {
            const area = c.chart.chartArea;
            if (!area) return 'rgba(23, 122, 85, 0.1)';
            const g = c.chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
            g.addColorStop(0, 'rgba(23, 122, 85, 0.2)');
            g.addColorStop(1, 'rgba(23, 122, 85, 0)');
            return g;
          },
          pointRadius: 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: VC.vis,
          pointHoverBorderWidth: 2.5,
          pointHitRadius: 12,
          order: 1,
        },
        {
          label: 'Page views',
          data: days.map((d) => d.views || 0),
          borderColor: VC.views,
          borderWidth: 1.5,
          borderDash: [4, 4],
          cubicInterpolationMode: 'monotone',
          fill: false,
          pointRadius: 0,
          pointHoverRadius: 4,
          pointHoverBackgroundColor: '#fff',
          pointHoverBorderColor: VC.views,
          pointHitRadius: 12,
          order: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450 },
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 8, right: 8 } },
      scales: {
        x: {
          grid: { display: false },
          border: { color: CH.axis },
          ticks: {
            autoSkip: true,
            autoSkipPadding: 16,
            maxRotation: 0,
            padding: 8,
            color: (c) => (c.index === c.chart.data.labels.length - 1 ? CH.ink : CH.muted),
            font: (c) => ({ size: 11, weight: c.index === c.chart.data.labels.length - 1 ? 700 : 500 }),
          },
        },
        y: {
          beginAtZero: true,
          suggestedMax: 5,
          border: { display: false },
          grid: { color: CH.grid, drawTicks: false },
          ticks: { precision: 0, maxTicksLimit: 5, padding: 12, color: CH.muted, font: { size: 11, weight: 500 } },
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#fff',
          borderColor: CH.grid,
          borderWidth: 1,
          cornerRadius: 10,
          padding: 12,
          caretSize: 0,
          caretPadding: 12,
          boxWidth: 8,
          boxHeight: 8,
          usePointStyle: true,
          titleColor: CH.ink,
          titleFont: { size: 12.5, weight: 700 },
          titleMarginBottom: 8,
          bodyColor: CH.text,
          bodyFont: { size: 12.5, weight: 500 },
          bodySpacing: 5,
          callbacks: {
            title: (items) => dayText(items[0].chart.$days[items[0].dataIndex], { weekday: 'short', day: 'numeric', month: 'short' }),
            label: (item) => ` ${Number(item.raw).toLocaleString('en-IN')} ${item.datasetIndex === 0 ? (item.raw === 1 ? 'visitor' : 'visitors') : item.raw === 1 ? 'page view' : 'page views'}`,
            labelColor: (item) => ({ borderColor: item.datasetIndex === 0 ? VC.vis : VC.views, backgroundColor: item.datasetIndex === 0 ? VC.vis : VC.views }),
            afterBody: (items) => {
              const n = items[0].chart.$days[items[0].dataIndex].orders;
              return `${n} order${n === 1 ? '' : 's'} that day`;
            },
          },
        },
      },
    },
    plugins: [guide],
  });
  visitChart.$days = days;
}
$('#vRange').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-days]');
  if (!b) return;
  visitRange = Number(b.dataset.days);
  document.querySelectorAll('#vRange button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  renderVisits();
});
$('#chRange').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-days]');
  if (!b) return;
  chartRange = Number(b.dataset.days);
  document.querySelectorAll('#chRange button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  renderChart();
});

/* ---------- orders list: grouped under Today, Yesterday, then each earlier date ---------- */
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA'); // YYYY-MM-DD in this computer's time zone
const timeOnly = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—');
function dayLabel(d) {
  const now = new Date();
  const key = dayKey(d);
  if (key === dayKey(now)) return 'Today';
  if (key === dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function rowsByDay(items) {
  const when = (o) => o.paidAt || o.createdAt;
  const count = {};
  items.forEach((o) => (count[dayKey(when(o))] = (count[dayKey(when(o))] || 0) + 1));
  let last = '';
  return items
    .map((o) => {
      const key = dayKey(when(o));
      const head = key === last ? '' : `<tr class="ad-day"><td colspan="7"><b>${esc(dayLabel(when(o)))}</b><span>${count[key]} order${count[key] === 1 ? '' : 's'}</span></td></tr>`;
      last = key;
      return head + row(o);
    })
    .join('');
}

// Whether the customer was told about the order's current status on WhatsApp (nothing shown when no message was due).
function waNote(o) {
  const w = o.whatsapp?.[o.stage];
  if (!w) return '';
  return w.ok
    ? `<small class="ad-wa is-ok" title="WhatsApp update sent ${esc(fmtFull(w.at))}">WhatsApp sent</small>`
    : `<small class="ad-wa is-bad" title="${esc(w.error || 'Not sent')}">WhatsApp not sent</small>`;
}
// DPDP consent given on the checkout's order summary (orders placed before that step have none)
const guardianText = (g) => (g ? `${g.relation ? `${g.relation} · ` : ''}${g.name}${g.phone ? ` · ${g.phone.replace(/^\+91/, '+91 ')}` : ''}` : '');
function consentTag(o) {
  const k = o.consent;
  if (!k?.agreed) return '<small class="ad-consent is-none">Consent not recorded</small>';
  return k.minor
    ? `<small class="ad-consent is-minor" title="Under 18: consent given by a parent or guardian">Guardian consent · ${esc(guardianText(k.guardian))}</small>`
    : '<small class="ad-consent is-ok">Consent given · 18+</small>';
}
// A small button after a value: one click puts the value on the clipboard (the #rows click handler does the copying).
const copyBtn = (value, what) =>
  value
    ? `<button type="button" class="ad-cpy" data-copy="${esc(value)}" title="Copy ${what}" aria-label="Copy ${what}"><svg class="ad-cpy-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" /></svg><svg class="ad-cpy-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" /></svg></button>`
    : '';
// Prints the order's address label on the label printer (order-label.js); the #rows click handler does the printing.
const printBtn = (o) =>
  `<button type="button" class="ad-print${o.stage === 'accepted' && !o.labelPrintedAt ? ' is-main' : ''}" data-print title="${o.labelPrintedAt ? `Label printed ${esc(fmt(o.labelPrintedAt))}. Print it again` : 'Print the address label'} for #${esc(o.orderId)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V4h10v4" /><rect x="3.5" y="8" width="17" height="8.5" rx="2" /><path d="M7 13.5h10V20H7z" /></svg><span>${o.labelPrintedAt ? 'Reprint' : 'Print label'}</span></button>`;
const shown = new Map(); // the orders on the page, by order number: what a label is printed from
// how many kits are in an order's box (0: not a kit order)
const kitsOf = (o) => (['kit', 'kit-single'].includes(o.plan ?? 'kit') ? o.qty || 1 : 0);
const PICK_STAGES = ['accepted', 'packed']; // the orders that can be ticked: their labels are printed, then they are packed
const picked = new Set(); // the ticked orders, by order number (kept while the list reloads)
const pickBox = (o) => (PICK_STAGES.includes(o.stage) ? `<input type="checkbox" class="ad-pick" data-pick aria-label="Select order #${esc(o.orderId)}"${picked.has(o.orderId) ? ' checked' : ''} />` : '');
// the AI Passport(s) that went in the box, or the way to add them while the order is still here or on its way
function passLine(o) {
  const codes = o.passports || [];
  const open = ['accepted', 'packed', 'dispatched'].includes(o.stage);
  if (codes.length) return `<small class="ad-pass" title="The AI Passport sent with this order">Passport ${esc(codes.join(', '))}${open ? `<button type="button" class="ad-pass-edit" data-passports>Edit</button>` : ''}</small>`;
  return open && kitsOf(o) ? `<button type="button" class="ad-pass-add" data-passports>+ Add passport</button>` : '';
}
function row(o) {
  const idx = STAGES.indexOf(o.stage);
  const next = idx >= 0 ? STAGES[idx + 1] : undefined;
  const c = o.customer || {};
  const addr = [c.address, c.area, c.taluk, c.district, [c.state, c.pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return `<tr data-id="${esc(o.orderId)}">
    <td><span class="ad-cpy-line">${pickBox(o)}<b class="ad-oid">#${esc(o.orderId)}</b>${copyBtn(o.orderId, 'order number')}</span><small>${timeOnly(o.paidAt || o.createdAt)}</small>${passLine(o)}</td>
    <td><span class="ad-cpy-line"><b>${esc(c.name)}</b>${copyBtn(c.name, 'name')}</span>${c.email ? `<span class="ad-cpy-line"><small>${esc(c.email)}</small>${copyBtn(c.email, 'email')}</span>` : ''}</td>
    <td class="ad-phone"><span class="ad-cpy-line"><a href="tel:${esc(c.phone)}">${esc(c.phone).replace(/^\+91/, '+91 ')}</a>${copyBtn(c.phone, 'phone number')}</span></td>
    <td><span class="ad-cpy-line"><small class="ad-addr">${esc(addr)}</small>${copyBtn(addr, 'address')}</span></td>
    <td><b>${inr(o.amount)}</b><small>${esc(itemOf(o))}</small>${
      o.student
        ? `<small class="ad-student">Student offer · ${esc([[o.student.firstName, o.student.lastName].filter(Boolean).join(' '), o.student.phone, o.student.level, o.student.dob && `DOB ${o.student.dob}`, o.student.institution, o.student.course, o.student.idNumber && `ID ${o.student.idNumber}`].filter(Boolean).join(' · '))}${o.student.photoId ? ` · <a href="/api/admin/student-photo/${esc(o.student.photoId)}" target="_blank" rel="noopener">ID photo</a>` : ''}</small>`
        : ''
    }${consentTag(o)}</td>
    <td class="ad-pay-cell">${
      o.paymentStatus === 'paid'
        ? `<span class="ad-pill is-paid">Paid</span>
           <small class="ad-txn-l">Razorpay txn ID</small>
           <button type="button" class="ad-txn" data-copy="${esc(o.paymentId)}" title="Copy transaction ID">${esc(o.paymentId)}</button>
           ${o.razorpayOrderId ? `<small class="ad-txn-o">Order ${esc(o.razorpayOrderId)}</small>` : ''}`
        : `<span class="ad-pill">Test</span><small class="ad-txn-l">No payment (test order)</small>`
    }</td>
    <td class="ad-status-cell">
      <span class="ad-stage-pill is-${o.stage}">${LABEL[o.stage] || o.stage}</span>
      ${o.stage === 'returned' ? `<small class="ad-reason" title="${esc(o.returnReason)}">${esc(o.returnReason)}</small>` : ''}
      ${waNote(o)}
      ${
        o.stage === 'dispatched'
          ? // out for delivery: the order ends one of two ways
            `<div class="ad-outcome" role="group" aria-label="Delivery outcome for #${esc(o.orderId)}">
              <small>Outcome</small>
              <button type="button" class="ad-out is-ok" data-stage="delivered"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" /></svg>Delivered</button>
              <button type="button" class="ad-out is-ret" data-return="${esc(o.orderId)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>Returned</button>
            </div>`
          : next
            ? `<div class="ad-actions">${printBtn(o)}<button type="button" class="ad-next" data-stage="${next}">Mark ${LABEL[next]} →</button></div>`
            : ''
      }
    </td>
  </tr>`;
}

async function loadOrders() {
  const p = new URLSearchParams({ stage: state.stage, q: state.q, page: state.page, only: state.only, period: state.period });
  const d = await api(`/api/admin/orders?${p}`);
  state.pages = d.pages;
  shown.clear();
  d.items.forEach((o) => shown.set(o.orderId, o));
  $('#labelTodoN').textContent = nf(d.labelTodo);
  $('#labelTodo').hidden = !d.labelTodo && state.only !== 'nolabel';
  setTimeout(paintBulkBar, 0);
  $('#rows').innerHTML = d.items.length ? rowsByDay(d.items) : `<tr><td colspan="7" class="ad-empty">${state.only === 'today' ? 'No orders today yet.' : 'No orders yet.'}</td></tr>`;
  if (highlightId) {
    document.querySelector(`#rows tr[data-id="${CSS.escape(highlightId)}"]`)?.classList.add('is-new');
    highlightId = null;
  }
  $('#pageInfo').textContent = `${d.total} order${d.total === 1 ? '' : 's'} · page ${d.page} of ${d.pages}`;
  $('#prevPage').disabled = d.page <= 1;
  $('#nextPage').disabled = d.page >= d.pages;
}
async function loadLatest() {
  const d = await api('/api/admin/orders?stage=all&page=1');
  const items = d.items.slice(0, 5);
  $('#latest').innerHTML = items.length
    ? items
        .map(
          (o) => `<li class="${o.orderId === lastNewId ? 'is-new' : ''}">
        <div><b>#${esc(o.orderId)}</b><small>${fmt(o.paidAt || o.createdAt)}</small></div>
        <div><b>${esc(o.customer?.name)}</b><small>${esc(o.customer?.district)}, ${esc(o.customer?.state)}</small></div>
        <div class="ad-latest-amt"><b>${inr(o.amount)}</b><small>${esc(itemOf(o))}</small></div>
        <span class="ad-stage-pill is-${o.stage}">${LABEL[o.stage] || o.stage}</span>
      </li>`
        )
        .join('')
    : '<li class="ad-empty">No orders yet.</li>';
}
let lastNewId = null;
async function loadAll() {
  if (role === 'nepal') return document.body.dataset.np === 'overview' ? loadNepalDash() : loadNepal();
  try {
    await Promise.all([loadDrafts(), loadStudents(), loadNepal(), loadNepalDash(), loadManagers(), loadStats(), loadAnalytics(), loadVisitorLog(), loadOrders(), loadLatest(), loadPayments(), loadRequests(), loadReviews(), loadCoupons(), loadCodes().catch(ccFail), loadClarity(), loadStock().catch(() => {})]);
  } catch (e) {
    $('#rows').innerHTML = `<tr><td colspan="7" class="ad-empty">${esc(e.message)}</td></tr>`;
  }
}

/* ---------- Payments: every attempt that reached Razorpay, with full details on demand ---------- */
let pay = { status: 'all', q: '', page: 1, pages: 1 };
const inr2 = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtFull = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }) : '');
const cap = (v) => String(v || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const PAY_STATUS = {
  paid: ['Paid', 'ok'],
  pending: ['Pending', 'wait'],
  cancelled: ['Cancelled', 'off'],
  failed: ['Failed', 'bad'],
  failed_verification: ['Not verified', 'bad'],
  amount_mismatch: ['Amount mismatch', 'bad'],
};
const payTag = (st) => {
  const [label, cls] = PAY_STATUS[st] || [cap(st), 'off'];
  return `<span class="ad-stage-pill is-pay-${cls}">${esc(label)}</span>`;
};
// "UPI · name@bank", "Card · Visa •••• 1111 (credit)", "Netbanking · HDFC", "Wallet · Paytm"
function methodText(p) {
  if (!p || !p.method) return '';
  if (p.method === 'upi') return `UPI${p.vpa ? ' · ' + p.vpa : ''}`;
  if (p.method === 'card') return `Card${p.card ? ` · ${p.card.network || ''} •••• ${p.card.last4 || '····'}${p.card.type ? ` (${p.card.type})` : ''}` : ''}`;
  if (p.method === 'netbanking') return `Netbanking${p.bank ? ' · ' + p.bank : ''}`;
  if (p.method === 'wallet') return `Wallet${p.wallet ? ' · ' + cap(p.wallet) : ''}`;
  return cap(p.method);
}
function payRow(p) {
  const m = methodText(p.payment);
  return `<tr data-rid="${esc(p.razorpayOrderId)}">
    <td><b>${fmt(p.paidAt || p.createdAt)}</b><small>${p.paidAt ? 'Paid' : 'Started'}</small></td>
    <td class="ad-pay-cell">${
      p.paymentId
        ? `<button type="button" class="ad-txn" data-copy="${esc(p.paymentId)}" title="Copy payment ID">${esc(p.paymentId)}</button>`
        : '<small>No payment ID — not completed</small>'
    }<small class="ad-txn-o">Order ${esc(p.razorpayOrderId)}</small></td>
    <td><b>${esc(p.name)}</b><small>${esc(p.phone).replace(/^\+91/, '+91 ')}</small><small>IP · ${esc(p.ipAddress || 'Not recorded')}</small></td>
    <td>${p.orderId ? `<b class="ad-oid">#${esc(p.orderId)}</b>` : '<b>—</b>'}<small>${esc(itemOf(p))}</small></td>
    <td><b>${inr(p.amount)}</b>${p.payment?.fee != null ? `<small>Fee ${inr2(p.payment.fee)}</small>` : ''}</td>
    <td>${m ? esc(m) : '<small>—</small>'}</td>
    <td>${payTag(p.paymentStatus)}${p.paidVia ? `<small>via ${p.paidVia === 'webhook' ? 'Razorpay webhook' : p.paidVia === 'reconcile' ? 'Razorpay check' : 'checkout page'}</small>` : ''}</td>
    <td><button type="button" class="ad-btn" data-details>Details</button></td>
  </tr>`;
}
async function loadPayments() {
  const d = await api(`/api/admin/payments?${new URLSearchParams({ status: pay.status, q: pay.q, page: pay.page, period })}`);
  document.querySelectorAll('.ad-pay-kpis [data-period-label]').forEach((el) => (el.textContent = PERIOD_LABEL[period]));
  pay.pages = d.pages;
  const s = d.summary;
  const tried = s.paid.n + s.failed.n + s.pending.n;
  $('#pyPaidAmt').textContent = inr(s.paid.amount);
  $('#pyPaidN').textContent = `${s.paid.n} successful payment${s.paid.n === 1 ? '' : 's'}`;
  $('#pyPendN').textContent = s.pending.n;
  $('#pyPendAmt').textContent = `${inr(s.pending.amount)} not completed yet`;
  $('#pyFailN').textContent = s.failed.n;
  $('#pyFailAmt').textContent = `${inr(s.failed.amount)} not received`;
  $('#pyRate').textContent = tried ? `${Math.round((s.paid.n / tried) * 100)}%` : '—';
  $('#payRows').innerHTML = d.items.length ? d.items.map(payRow).join('') : '<tr><td colspan="8" class="ad-empty">No payments here yet.</td></tr>';
  $('#payInfo').textContent = `${d.total} payment${d.total === 1 ? '' : 's'} · page ${d.page} of ${d.pages}`;
  $('#payPrev').disabled = d.page <= 1;
  $('#payNext').disabled = d.page >= d.pages;
}
const payFail = (e) => ($('#payRows').innerHTML = `<tr><td colspan="8" class="ad-empty">${esc(e.message)}</td></tr>`);
$('#payTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  pay = { ...pay, status: b.dataset.status, page: 1 };
  document.querySelectorAll('#payTabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  loadPayments().catch(payFail);
});
let payQt = null;
$('#paySearch').addEventListener('input', (e) => {
  clearTimeout(payQt);
  payQt = setTimeout(() => {
    pay = { ...pay, q: e.target.value.trim().replace(/^#/, ''), page: 1 };
    loadPayments().catch(payFail);
  }, 300);
});
$('#payPrev').addEventListener('click', () => {
  pay.page = Math.max(1, pay.page - 1);
  loadPayments().catch(payFail);
});
$('#payNext').addEventListener('click', () => {
  pay.page = Math.min(pay.pages, pay.page + 1);
  loadPayments().catch(payFail);
});

// one payment in full
const kv = (k, v, mono = false) => (v == null || v === '' ? '' : `<div><dt>${esc(k)}</dt><dd${mono ? ' class="ad-mono"' : ''}>${esc(v)}</dd></div>`);
const group = (title, rows) => (rows ? `<section class="ad-pay-sec"><h4>${esc(title)}</h4><dl>${rows}</dl></section>` : '');
function paymentHtml(d) {
  const o = d.order;
  const c = o.customer || {};
  const main = d.attempts.find((p) => p.id === o.paymentId) || d.attempts[0] || null;
  const ref = main?.ref || {};
  const where = [c.address, c.area, c.taluk, c.district, c.state, c.pin].filter(Boolean).join(', ');
  return `${d.note ? `<p class="ad-pay-note">${esc(d.note)}</p>` : ''}
    <div class="ad-pay-hero">
      <div><small>Amount</small><b>${inr(o.amount)}</b></div>
      <div class="ad-pay-hero-r">${payTag(o.paymentStatus)}<small>${d.live ? 'Live from Razorpay' : 'Saved record'}</small></div>
    </div>
    ${group(
      'Payment',
      kv('Razorpay status', main ? cap(main.status) : '') +
        kv('Method', methodText(main)) +
        kv('Card issuer', main?.card?.issuer) +
        kv('Amount paid', main ? inr2(main.amount) : '') +
        kv('Razorpay fee (GST included)', main?.fee != null ? inr2(main.fee) : '') +
        kv('GST in the fee', main?.tax != null ? inr2(main.tax) : '') +
        kv('You receive', main?.fee != null && main.status === 'captured' ? inr2(main.amount - main.fee - main.refunded) : '') +
        kv('Refunded', main?.refunded ? `${inr2(main.refunded)}${main.refundStatus ? ` (${main.refundStatus})` : ''}` : '') +
        kv('International', main ? (main.international ? 'Yes' : 'No') : '') +
        kv('Time at Razorpay', main ? fmtFull(main.createdAt) : '')
    )}
    ${group(
      'Why it failed',
      main?.error ? kv('Reason', main.error.description) + kv('Type', cap(main.error.reason)) + kv('Step', cap(main.error.step)) + kv('Source', cap(main.error.source)) + kv('Code', main.error.code, true) : ''
    )}
    ${group(
      'References',
      kv('Payment ID', o.paymentId || main?.id, true) +
        kv('Razorpay order ID', o.razorpayOrderId, true) +
        kv('Bank reference (RRN)', ref.rrn, true) +
        kv('UPI transaction ID', ref.upi, true) +
        kv('Bank transaction ID', ref.bank, true) +
        kv('Authorisation code', ref.auth, true)
    )}
    ${group(
      'Customer',
      kv('Name', c.name) + kv('Mobile', c.phone) + kv('Checkout IP address', o.ipAddress || 'Not recorded', true) +
        kv('Mobile given at payment', main?.contact && main.contact !== c.phone ? main.contact : '') + kv('Email given at payment', main?.email) + kv('Deliver to', where)
    )}
    ${group(
      'Data consent (DPDP Act)',
      o.consent?.agreed
        ? kv('Consent', o.consent.minor ? 'Given by parent or guardian' : 'Given by the customer') +
            kv('Given at', fmtFull(o.consent.at)) +
            kv('Under 18', o.consent.minor ? 'Yes' : 'No') +
            kv('Parent or guardian', o.consent.guardian ? `${o.consent.guardian.name} (${o.consent.guardian.relation})` : '') +
            kv('Guardian mobile', o.consent.guardian?.phone, true) +
            kv('Notice shown', o.consent.notice, true) +
            kv('IP address at consent', o.consent.ip, true)
        : kv('Consent', 'Not recorded — order placed before the consent step')
    )}
    ${group(
      'Order',
      kv('Order ID', o.orderId ? '#' + o.orderId : 'Not created — payment not completed') +
        kv('Items', itemOf(o)) +
        kv('Order status', LABEL[o.stage] || cap(o.stage)) +
        kv('Confirmed by', o.paidVia === 'webhook' ? 'Razorpay webhook' : o.paidVia === 'checkout' ? 'Checkout page' : o.paidVia === 'reconcile' ? 'Razorpay check (found paid later)' : '') +
        kv('Started', fmtFull(o.createdAt)) +
        kv('Paid', fmtFull(o.paidAt))
    )}
    ${
      d.attempts.length > 1
        ? `<section class="ad-pay-sec"><h4>All ${d.attempts.length} attempts for this order</h4><ul class="ad-pay-tries">${d.attempts
            .map((p) => `<li><span>${esc(fmtFull(p.createdAt))}</span><span>${esc(methodText(p) || '—')}</span><b class="is-${p.status === 'captured' ? 'ok' : p.status === 'failed' ? 'bad' : 'wait'}">${esc(cap(p.status))}</b><code>${esc(p.id)}</code></li>`)
            .join('')}</ul></section>`
        : ''
    }`;
}
const payDlg = $('#payDlg');
async function openPayment(rid) {
  $('#payBody').innerHTML = '<p class="ad-pay-loading">Getting the details from Razorpay…</p>';
  payDlg.showModal();
  try {
    $('#payBody').innerHTML = paymentHtml(await api(`/api/admin/payments/${encodeURIComponent(rid)}`));
    loadPayments().catch(() => {}); // the list now knows the method and fee too
  } catch (e) {
    $('#payBody').innerHTML = `<p class="ad-pay-note">${esc(e.message)}</p>`;
  }
}
$('#payRows').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copy]');
  if (c) {
    try {
      await navigator.clipboard.writeText(c.dataset.copy);
      c.classList.add('is-copied');
      setTimeout(() => c.classList.remove('is-copied'), 1200);
    } catch {}
    return;
  }
  if (e.target.closest('[data-details]')) openPayment(e.target.closest('tr').dataset.rid);
});
$('#payClose').addEventListener('click', () => payDlg.close());
payDlg.addEventListener('click', (e) => e.target === payDlg && payDlg.close()); // click on the backdrop

/* ---------- Requests: questions sent from the site's "Ask us" form ---------- */
let req = { status: 'open', page: 1, pages: 1 };
const EMPTY_REQ = { open: 'No open questions. You are all caught up.', done: 'Nothing marked done yet.', all: 'No questions yet.' };
async function loadRequests() {
  const d = await api(`/api/admin/requests?${new URLSearchParams({ status: req.status, page: req.page })}`);
  req.pages = d.pages;
  const badge = $('#reqCount');
  badge.textContent = d.open;
  badge.hidden = !d.open;
  $('#reqRows').innerHTML = d.items.length
    ? d.items
        .map(
          (r) => `<li class="ad-req${r.done ? ' is-done' : ''}" data-id="${esc(r.id)}">
        <div class="ad-req-who"><b>${esc(r.name)}</b><a href="mailto:${esc(r.email)}">${esc(r.email)}</a><small>${fmt(r.createdAt)}</small></div>
        <p class="ad-req-msg">${r.message ? esc(r.message) : '<i>No message — sent before the question box was added.</i>'}</p>
        <div class="ad-req-act">
          <a class="ad-btn ad-btn-primary" href="mailto:${esc(r.email)}?subject=${encodeURIComponent('Your question to Yaticorp X3')}">Reply by email</a>
          <button type="button" class="ad-btn" data-done="${r.done ? '0' : '1'}">${r.done ? 'Reopen' : 'Mark as done'}</button>
        </div>
      </li>`
        )
        .join('')
    : `<li class="ad-empty">${EMPTY_REQ[req.status]}</li>`;
  $('#reqInfo').textContent = `${d.total} question${d.total === 1 ? '' : 's'} · page ${d.page} of ${d.pages}`;
  $('#reqPrev').disabled = d.page <= 1;
  $('#reqNext').disabled = d.page >= d.pages;
}
const reqFail = (e) => ($('#reqRows').innerHTML = `<li class="ad-empty">${esc(e.message)}</li>`);
$('#reqTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  req.status = b.dataset.status;
  req.page = 1;
  document.querySelectorAll('#reqTabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  loadRequests().catch(reqFail);
});
$('#reqPrev').addEventListener('click', () => {
  req.page = Math.max(1, req.page - 1);
  loadRequests().catch(reqFail);
});
$('#reqNext').addEventListener('click', () => {
  req.page = Math.min(req.pages, req.page + 1);
  loadRequests().catch(reqFail);
});
$('#reqRows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-done]');
  if (!b) return;
  const li = b.closest('.ad-req');
  b.disabled = true;
  try {
    await api(`/api/admin/requests/${encodeURIComponent(li.dataset.id)}`, { method: 'PATCH', body: JSON.stringify({ done: b.dataset.done === '1' }) });
    await loadRequests();
  } catch (err) {
    b.disabled = false;
    toast('Could not update', err.message, '!');
  }
});

/* ---------- Coupons: numbers 0001–7500 sold at ₹599 — used ones and ones held by a checkout in progress ---------- */
let cps = { status: 'paid', q: '', page: 1, pages: 1 };
const EMPTY_CP = { paid: 'No coupon numbers used yet.', held: 'No coupon number is in a checkout right now.', all: 'No coupon numbers used yet.' };
async function loadCoupons() {
  const d = await api(`/api/admin/coupons?${new URLSearchParams({ status: cps.status, q: cps.q, page: cps.page })}`);
  cps.pages = d.pages;
  $('#cpSum').textContent = `${d.used.toLocaleString('en-IN')} used · ${d.left.toLocaleString('en-IN')} of ${d.max.toLocaleString('en-IN')} left${d.held ? ` · ${d.held} in checkout` : ''}`;
  $('#cpWarn').hidden = !d.conflicts;
  $('#cpWarn').textContent = `${d.conflicts} paid order${d.conflicts === 1 ? '' : 's'} used a number that was already used. Search orders for them and check.`;
  $('#cpRows').innerHTML = d.items.length
    ? d.items
        .map(
          (t) => `<tr>
        <td><span class="ad-cp-num">${esc(t.code)}</span></td>
        <td>${t.status === 'paid' ? '<span class="ad-pill is-paid">Used</span>' : `<span class="ad-pill">In checkout</span><small class="ad-txn-l">held till ${esc(fmt(t.heldUntil))}</small>`}</td>
        <td>${esc(t.name || '—')}${t.place ? `<small class="ad-txn-l">${esc(t.place)}</small>` : ''}</td>
        <td>${esc(t.phone || '—')}</td>
        <td>${t.orderId ? `<b>${esc(t.orderId)}</b>` : '—'}</td>
        <td>${t.amount != null && t.status === 'paid' ? inr(t.amount) : '—'}</td>
        <td>${esc(fmt(t.paidAt || t.updatedAt))}</td>
      </tr>`
        )
        .join('')
    : `<tr><td colspan="7" class="ad-empty">${cps.q ? 'No coupon number matches that search.' : EMPTY_CP[cps.status]}</td></tr>`;
  $('#cpInfo').textContent = `${d.total} number${d.total === 1 ? '' : 's'} · page ${d.page} of ${d.pages}`;
  $('#cpPrev').disabled = d.page <= 1;
  $('#cpNext').disabled = d.page >= d.pages;
}
const cpFail = (e) => ($('#cpRows').innerHTML = `<tr><td colspan="7" class="ad-empty">${esc(e.message)}</td></tr>`);
$('#cpTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  cps = { ...cps, status: b.dataset.status, page: 1 };
  document.querySelectorAll('#cpTabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  loadCoupons().catch(cpFail);
});
let cpTimer;
$('#cpSearch').addEventListener('input', (e) => {
  clearTimeout(cpTimer);
  cpTimer = setTimeout(() => {
    cps = { ...cps, q: e.target.value.trim(), page: 1 };
    loadCoupons().catch(cpFail);
  }, 300);
});
$('#cpPrev').addEventListener('click', () => {
  cps.page = Math.max(1, cps.page - 1);
  loadCoupons().catch(cpFail);
});
$('#cpNext').addEventListener('click', () => {
  cps.page = Math.min(cps.pages, cps.page + 1);
  loadCoupons().catch(cpFail);
});

/* ---------- Coupon codes: made here, typed by a buyer on the order summary ---------- */
// d: the coupon being made or edited — { type: 'percent' | 'off', value, code, ends: 'YYYY-MM-DD' | '', limit, min, max, once, fees, show, pay: '' | 'upi' | 'card', bank: '' | a key of BANKS,
//    packs: the packs and combos it is kept to (keys of cc.packs; none: any order) }
// cc.packs: the offers a code can be kept to, from the server — [{ key, name, price }]
const cc = { items: [], prices: { student: 5000, other: 5000 }, fee: 148, packs: [], mode: 'new', step: 1, d: null, typed: false, pick: 0, armed: null };
const CC_STEPS = 4;
const CC_PRESETS = { percent: [5, 10, 15, 20, 25, 50], off: [50, 100, 200, 300, 500] };
const CC_CODE = /^(?=.*[A-Z])[A-Z0-9]{3,20}$/; // keep in step with CODE_RE in backend/server.js
const istDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD, Indian time
const ccDay = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
const ccEndOf = (day) => (day ? new Date(`${day}T23:59:59.999+05:30`) : null); // a coupon works till the end of its last day
const ccValue = (c) => (c.type === 'percent' ? `${c.value}%` : inr(c.value));
// what a coupon takes off an order of `amount` rupees (the server works out the real one the same way)
function ccOff(c, amount) {
  if (c.min && amount < c.min) return 0;
  let off = c.type === 'percent' ? Math.floor((amount * c.value) / 100) : Number(c.value) || 0;
  if (c.max) off = Math.min(off, c.max);
  return Math.max(0, Math.min(off, amount - 1));
}
function ccStatus(c) {
  if (c.fixed) return ['Server setting', ''];
  if (!c.active) return ['Paused', 'is-off'];
  if (c.expiresAt && new Date(c.expiresAt) <= new Date()) return ['Expired', 'is-off'];
  if (c.limit && c.uses >= c.limit) return ['Used up', 'is-off'];
  return ['Active', 'is-paid'];
}
// the way of paying a coupon being made is for, as the server keeps it (null: any)
const ccPayOf = (d) => (d.pay === 'upi' ? { method: 'upi' } : d.pay === 'card' ? { method: 'card', ...(d.bank ? { bank: d.bank } : {}) } : null);
const ccPackName = (k) => (cc.packs.find((p) => p.key === k)?.name || k).replace(/ \(.*\)$/, ''); // "Batch Pack (10 Students)" → "Batch Pack"
const ccTerms = (c) =>
  [
    c.packs?.length ? `Only on ${c.packs.map(ccPackName).join(', ')}` : '',
    c.min ? `Orders of ${inr(c.min)} or more` : c.packs?.length ? '' : 'Any order',
    c.type === 'percent' && c.max ? `up to ${inr(c.max)} off` : '',
    c.once ? 'one per customer' : '',
    c.pay ? (c.pay.method === 'upi' ? 'UPI only' : `${c.pay.bank ? `${BANKS[c.pay.bank] || c.pay.bank} cards` : 'cards'} only`) : '',
    c.fees ? `delivery and handling charged (${inr(cc.fee)})` : 'free delivery',
  ].filter(Boolean).join(' · ');
// the two halves every coupon is drawn with: the stub (what it takes off) and its code and terms
const ccFace = (c, extra = '') => `<div class="ad-cc-stub"><b>${esc(ccValue(c))}</b><span>off</span></div>
  <div class="ad-cc-main"><p class="ad-cc-code">${extra || `<span>${esc(c.code || 'YOURCODE')}</span>`}</p>${c.note ? `<p class="ad-cc-note">${esc(c.note)}</p>` : ''}<p class="ad-cc-terms">${esc(ccTerms(c))}</p></div>`;
function ccEndsHtml(c) {
  if (!c.expiresAt) return '<small>Ends</small><b>No end date</b>';
  const over = new Date(c.expiresAt) <= new Date();
  const days = Math.round((Date.parse(istDay(c.expiresAt)) - Date.parse(istDay(Date.now()))) / 86400e3); // whole days, Indian time
  return `<small>${over ? 'Ended' : 'Ends'}</small><b>${esc(ccDay(c.expiresAt))}</b>${over ? '' : `<small>${days < 1 ? 'Last day today' : `${days} day${days === 1 ? '' : 's'} left`}</small>`}`;
}
function renderCodes() {
  const live = cc.items.filter((c) => ccStatus(c)[1] !== 'is-off').length;
  const uses = cc.items.reduce((n, c) => n + c.uses, 0);
  const given = cc.items.reduce((n, c) => n + c.given, 0);
  $('#ccSum').textContent = cc.items.length ? `${live} active · ${uses.toLocaleString('en-IN')} order${uses === 1 ? '' : 's'} · ${inr(given)} in discounts` : '';
  $('#ccRows').innerHTML = cc.items.length
    ? cc.items
        .map((c) => {
          const [label, kind] = ccStatus(c);
          const pct = c.limit ? Math.min(100, Math.round((c.uses / c.limit) * 100)) : 0;
          const copy = `<button type="button" class="ad-cc-copy" data-cc="copy" title="Copy the code"><span>${esc(c.code)}</span><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg><i class="sr-only">Copy the code</i></button><span class="ad-pill ${kind}">${label}</span>${c.show ? '<span class="ad-pill ad-cc-site" title="Listed on the website as an offer with an Apply button">On website</span>' : ''}`;
          return `<li class="ad-cc-tk ${kind === 'is-off' ? 'is-off' : ''}" data-code="${esc(c.code)}">
        ${ccFace(c, copy)}
        <div class="ad-cc-use">
          <p><b>${c.uses.toLocaleString('en-IN')}</b>${c.limit ? ` of ${c.limit.toLocaleString('en-IN')} used` : ` order${c.uses === 1 ? '' : 's'}`}</p>
          ${c.limit ? `<span class="ad-cc-bar${pct >= 90 ? ' is-full' : ''}" role="img" aria-label="${pct}% of its uses are gone"><i style="width:${pct}%"></i></span>` : ''}
          <small>${c.uses ? `${inr(c.given)} in discounts · ${inr(c.sales)} in sales` : 'Not used yet'}</small>
        </div>
        <div class="ad-cc-end">${ccEndsHtml(c)}</div>
        <div class="ad-cc-act">${
          c.fixed
            ? '<small>Set in the server&rsquo;s COUPONS setting</small>'
            : `<button type="button" class="ad-btn" data-cc="toggle">${c.active ? 'Pause' : 'Resume'}</button><button type="button" class="ad-btn" data-cc="show" aria-pressed="${c.show}" title="${c.show ? 'Take it off the website’s offers list' : 'List it on the website as an offer with an Apply button'}">${c.show ? 'Hide from website' : 'Show on website'}</button><button type="button" class="ad-btn" data-cc="edit">Edit</button><button type="button" class="ad-btn ad-cc-del" data-cc="del">Delete</button>`
        }</div>
      </li>`;
        })
        .join('')
    : `<li class="ad-cc-none"><b>No coupon codes yet</b><span>Make a code, share it, and buyers type it on the order summary to get the discount.</span><button type="button" class="ad-btn ad-btn-primary" data-cc="new">Create the first coupon</button></li>`;
}
async function loadCodes() {
  const d = await api('/api/admin/coupon-codes');
  Object.assign(cc, { items: d.items, prices: d.prices, fee: d.fee, packs: Array.isArray(d.packs) ? d.packs : [], kitMrp: Number(d.kitMrp) || 5000, armed: null });
  renderCodes();
}
const ccFail = (e) => ($('#ccRows').innerHTML = `<li class="ad-empty">${esc(e.message)}</li>`);

// codes to offer for a discount ("SAVE10", "FLAT100"…), leaving out the ones that exist
function ccIdeas(d) {
  const v = d.value || '';
  const list = d.type === 'percent' ? [`SAVE${v}`, `X3SAVE${v}`, `YATI${v}`, `GET${v}OFF`, `LEARN${v}`] : [`FLAT${v}`, `X3FLAT${v}`, `YATI${v}`, `LESS${v}`, `GET${v}OFF`];
  const free = list.filter((x) => !cc.items.some((c) => c.code === x));
  return free.length ? free : [`${list[0]}${Math.random().toString(36).slice(2, 5).toUpperCase()}`];
}
const ccDlg = $('#ccDlg');
const ccNum = (sel) => {
  const v = $(sel).value.trim();
  return v === '' ? '' : Number(v);
};
// take what is typed into the coupon being made
function ccRead() {
  const d = cc.d;
  d.value = ccNum('#ccValue');
  d.code = $('#ccCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  d.ends = $('#ccEndDate').value;
  d.limit = ccNum('#ccLimit');
  d.min = ccNum('#ccMin');
  d.max = d.type === 'percent' ? ccNum('#ccMax') : '';
  d.once = $('#ccOnce').checked;
  d.fees = $('#ccFees').checked;
  d.show = $('#ccShow').checked;
  d.note = $('#ccNote').value.replace(/\s+/g, ' ').trim();
}
// show the step, the picked chips and the coupon as it stands
function ccPaint() {
  const d = cc.d;
  const edit = cc.mode === 'edit';
  if (!edit && !cc.typed) {
    const ideas = ccIdeas(d);
    d.code = ideas[cc.pick % ideas.length];
    $('#ccCode').value = d.code;
  }
  document.querySelectorAll('#ccForm .ad-cc-step').forEach((el) => (el.hidden = edit ? !['1', '3'].includes(el.dataset.step) : Number(el.dataset.step) !== cc.step)); // an edit: the amount and the limits on one page
  $('#ccProg').hidden = edit;
  [...$('#ccProg').children].forEach((el, i) => el.classList.toggle('is-on', i < cc.step));
  $('#ccStepNo').textContent = edit ? 'Amount and limits' : `Step ${cc.step} of ${CC_STEPS}`;
  $('#ccDlgTitle').textContent = edit ? `Edit ${d.code}` : 'New coupon';
  $('#ccBack').textContent = edit || cc.step === 1 ? 'Cancel' : 'Back';
  $('#ccNext').textContent = edit ? 'Save' : cc.step === CC_STEPS ? 'Create coupon' : 'Continue';
  document.querySelectorAll('#ccType button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.type === d.type)));
  $('#ccUnit').textContent = d.type === 'percent' ? '%' : '₹';
  $('#ccValues').innerHTML = CC_PRESETS[d.type].map((v) => `<button type="button" data-v="${v}" aria-pressed="${v === d.value}">${d.type === 'percent' ? `${v}%` : inr(v)}</button>`).join('');
  document.querySelectorAll('#ccEnds button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.days) ? d.ends === istDay(Date.now() + b.dataset.days * 86400e3) : !d.ends)));
  document.querySelectorAll('#ccLimits button').forEach((b) => b.setAttribute('aria-pressed', String(String(d.limit) === b.dataset.n)));
  $('#ccMaxRow').hidden = d.type !== 'percent';
  document.querySelectorAll('#ccNotes button').forEach((b) => b.setAttribute('aria-pressed', String((d.note || '') === b.dataset.note)));
  // (the form no longer asks for a way of paying — "Works with", "Card's bank"; a code made with one keeps it: d.pay, d.bank)
  $('#ccPackRow').hidden = !cc.packs.length;
  $('#ccPacks').innerHTML = [['', 'Any order'], ...cc.packs.map((p) => [p.key, p.name])].map(([k, name]) => `<button type="button" data-pack="${esc(k)}" aria-pressed="${k ? d.packs.includes(k) : !d.packs.length}">${esc(name)}</button>`).join('');
  $('#ccPackHelp').hidden = !d.packs.length;
  $('#ccFeesHelp').textContent = `Adds ${inr(cc.fee)} for delivery and handling to kit orders that use this code. Off: they stay free.`;
  const c = { ...d, value: d.value || 0, expiresAt: ccEndOf(d.ends), pay: ccPayOf(d) };
  // (a code for any order comes off the kit's one price; a code kept to some packs and combos is shown on those —
  // there its amount is for each kit, off that price: "₹3,100 off" makes every kit ₹1,900)
  const mrp = cc.kitMrp || 5000;
  const shown = d.packs.length ? cc.packs.filter((p) => d.packs.includes(p.key)).map((p) => [p.name, p.price, p.kits || 1]) : [['Yaticorp X3 kit', mrp, 1]];
  $('#ccPreview').innerHTML = `<div class="ad-cc-tk is-preview">${ccFace(c)}<div class="ad-cc-end">${ccEndsHtml(c)}${d.limit ? `<small>${Number(d.limit).toLocaleString('en-IN')} uses</small>` : ''}</div></div>`;
  // the last step: what the orders it is for cost with the code
  $('#ccCheck').innerHTML = shown
    .map(([name, price, kits]) => {
      const fee = d.fees ? cc.fee : 0;
      if (kits) {
        const per = Math.min(c.type === 'percent' ? Math.floor((mrp * c.value) / 100) : c.value, c.max || Infinity);
        const each = Math.max(1, mrp - per);
        const off = Math.max(0, price - kits * each);
        return `<li><span>${esc(name)}<small>${off ? `${inr(each)} per kit × ${kits} (${inr(per)} off ${inr(mrp)})${fee ? ` + ${inr(fee)} delivery and handling` : ''}` : `No saving: ${inr(each)} per kit is not below this offer&rsquo;s price`}</small></span><span>${off ? `<s>${inr(mrp * kits)}</s><b>${inr(kits * each + fee)}</b>` : `<b>${inr(price)}</b>`}</span></li>`;
      }
      const off = ccOff(c, price);
      const pay = price - off + (off ? fee : 0);
      return `<li><span>${name}<small>${off ? `${inr(off)} off${fee ? ` + ${inr(fee)} delivery and handling` : ''}` : `The code does not work on this order${d.min ? ` (below ${inr(d.min)})` : ''}`}</small></span><span>${off ? `<s>${inr(price)}</s><b>${inr(pay)}</b>` : `<b>${inr(price)}</b>`}</span></li>`;
    })
    .join('');
}
function ccOpen(coupon) {
  cc.mode = coupon ? 'edit' : 'new';
  cc.step = 1;
  cc.typed = false;
  cc.pick = 0;
  cc.d = coupon
    ? { type: coupon.type, value: coupon.value, code: coupon.code, ends: coupon.expiresAt ? istDay(coupon.expiresAt) : '', limit: coupon.limit || '', min: coupon.min || '', max: coupon.max || '', once: coupon.once, fees: coupon.fees, show: coupon.show === true, pay: coupon.pay?.method || '', bank: coupon.pay?.bank || '', packs: [...(coupon.packs || [])], note: coupon.note || '' }
    : { type: 'percent', value: 10, code: '', ends: '', limit: '', min: '', max: '', once: false, fees: false, show: false, pay: '', bank: '', packs: [], note: '' };
  const d = cc.d;
  // "Applies to" lists the offers the server sent with the coupon list. Opened without them (the list had not loaded,
  // or the server was restarting): they are asked for again, and the form is drawn again when they come.
  if (!cc.packs.length)
    api('/api/admin/coupon-codes')
      .then((r) => {
        if (!Array.isArray(r.packs) || !r.packs.length) return;
        Object.assign(cc, { packs: r.packs, prices: r.prices || cc.prices, kitMrp: Number(r.kitMrp) || cc.kitMrp });
        if (cc.d === d) ccPaint();
      })
      .catch(() => {});
  $('#ccValue').value = d.value;
  $('#ccCode').value = d.code;
  $('#ccEndDate').value = d.ends;
  $('#ccEndDate').min = coupon ? '' : istDay(Date.now());
  $('#ccLimit').value = d.limit;
  $('#ccMin').value = d.min;
  $('#ccMax').value = d.max;
  $('#ccOnce').checked = d.once;
  $('#ccFees').checked = d.fees;
  $('#ccShow').checked = d.show;
  $('#ccNote').value = d.note || '';
  $('#ccMore').open = !!coupon; // an edit shows every limit on the one page
  $('#ccErr').textContent = '';
  ccPaint();
  ccDlg.showModal();
}
// what is wrong with the step being left ('' when it is fine), and the field to go back to
function ccCheckStep(step) {
  const d = cc.d;
  const int = (v, hi) => Number.isInteger(v) && v >= 1 && v <= hi;
  if (step === 1 && !int(d.value, d.type === 'percent' ? 99 : 100000)) return [d.type === 'percent' ? 'Enter a discount from 1% to 99%.' : 'Enter a discount from ₹1 to ₹1,00,000.', '#ccValue'];
  if (step === 2 && !CC_CODE.test(d.code)) return ['The code needs 3 to 20 letters and digits, with at least one letter.', '#ccCode'];
  if (step === 2 && cc.items.some((c) => c.code === d.code)) return [`The code ${d.code} already exists. Choose another code.`, '#ccCode'];
  if (step === 3) {
    if (d.ends && cc.mode === 'new' && d.ends < istDay(Date.now())) return ['The end date is in the past.', '#ccEndDate'];
    if (d.limit !== '' && !int(d.limit, 1000000)) return ['Total uses must be a whole number, 1 or more.', '#ccLimit'];
    if (d.min !== '' && !int(d.min, 1000000)) return ['The smallest order must be a whole number of rupees.', '#ccMin'];
    if (d.max !== '' && !int(d.max, 100000)) return ['The most it can take off must be a whole number of rupees.', '#ccMax'];
  }
  return ['', ''];
}
$('#ccForm').addEventListener('input', (e) => {
  const code = e.target.id === 'ccCode';
  const at = code ? [e.target.selectionStart, e.target.selectionEnd] : null; // (the caret stays where it was)
  if (code) cc.typed = true;
  ccRead();
  if (code) e.target.value = cc.d.code;
  $('#ccErr').textContent = '';
  ccPaint();
  if (code) e.target.setSelectionRange(...at);
});
$('#ccForm').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !cc.d) return;
  const d = cc.d;
  if (b.dataset.type) Object.assign(d, { type: b.dataset.type, value: b.dataset.type === 'percent' ? 10 : 100, max: '' }), ($('#ccValue').value = d.value), ($('#ccMax').value = '');
  else if (b.dataset.v) $('#ccValue').value = b.dataset.v;
  else if (b.dataset.days != null) $('#ccEndDate').value = Number(b.dataset.days) ? istDay(Date.now() + b.dataset.days * 86400e3) : '';
  else if (b.dataset.n != null) $('#ccLimit').value = b.dataset.n;
  else if (b.dataset.note != null) $('#ccNote').value = b.dataset.note;
  // (several can be picked: a press adds or takes away that one; "Any order" clears them)
  else if (b.dataset.pack != null) d.packs = !b.dataset.pack ? [] : d.packs.includes(b.dataset.pack) ? d.packs.filter((k) => k !== b.dataset.pack) : [...d.packs, b.dataset.pack];
  else if (b.id === 'ccShuffle') (cc.typed = false), cc.pick++;
  else return;
  ccRead();
  $('#ccErr').textContent = '';
  ccPaint();
});
const ccClose = () => ccDlg.close();
$('#ccClose').addEventListener('click', ccClose);
$('#ccBack').addEventListener('click', () => {
  if (cc.mode === 'edit' || cc.step === 1) return ccClose();
  cc.step--;
  $('#ccErr').textContent = '';
  ccPaint();
});
$('#ccForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  ccRead();
  const d = cc.d;
  const edit = cc.mode === 'edit';
  // (an edit is the amount and the limits on one page; before creating, every step is checked once more)
  const steps = edit ? [1, 3] : cc.step === CC_STEPS ? [1, 2, 3] : [cc.step];
  for (const step of steps) {
    const [bad, field] = ccCheckStep(step);
    if (!bad) continue;
    if (!edit) cc.step = step;
    ccPaint();
    $('#ccErr').textContent = bad;
    if (['#ccMin', '#ccMax'].includes(field)) $('#ccMore').open = true;
    return $(field).focus();
  }
  if (!edit && cc.step < CC_STEPS) {
    cc.step++;
    ccPaint();
    if (cc.step !== 2) return $('#ccNext').focus(); // (limits are optional: Enter moves on)
    $('#ccCode').focus();
    return $('#ccCode').select();
  }
  const limits = { ends: d.ends, limit: d.limit, min: d.min, max: d.max, once: d.once, fees: d.fees, show: d.show, pay: ccPayOf(d), packs: d.packs, note: d.note || '' };
  const btn = $('#ccNext');
  btn.disabled = true;
  btn.textContent = edit ? 'Saving…' : 'Creating…';
  try {
    if (edit) await api(`/api/admin/coupon-codes/${encodeURIComponent(d.code)}`, { method: 'PATCH', body: JSON.stringify({ type: d.type, value: d.value, ...limits }) });
    else await api('/api/admin/coupon-codes', { method: 'POST', body: JSON.stringify({ code: d.code, type: d.type, value: d.value, ...limits }) });
    ccClose();
    toast(edit ? `${d.code} saved` : `${d.code} is live`, edit ? `${ccValue(d)} off. The changes apply to orders from now.` : `${ccValue(d)} off. ${d.show ? 'It is listed on the website as an offer.' : 'Buyers can use it on the order summary.'}`, '%');
    await loadCodes();
  } catch (err) {
    $('#ccErr').textContent = err.message;
    ccPaint();
  } finally {
    btn.disabled = false;
  }
});
$('#ccNew').addEventListener('click', () => ccOpen());
$('#ccRows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-cc]');
  if (!b) return;
  if (b.dataset.cc === 'new') return ccOpen();
  const code = b.closest('[data-code]').dataset.code;
  const c = cc.items.find((x) => x.code === code);
  if (!c) return;
  if (b.dataset.cc === 'edit') return ccOpen(c);
  if (b.dataset.cc === 'copy') {
    const ok = await navigator.clipboard?.writeText(code).then(() => true, () => false);
    return ok ? toast('Code copied', code, '✓') : toast('Could not copy', 'Select the code and copy it yourself.', '!');
  }
  // delete asks once more: the first click arms the button
  if (b.dataset.cc === 'del' && cc.armed !== code) {
    cc.armed = code;
    renderCodes();
    const again = $(`#ccRows [data-code="${code}"] [data-cc="del"]`);
    again.textContent = 'Delete for good?';
    again.classList.add('is-armed');
    again.focus();
    return setTimeout(() => cc.armed === code && ((cc.armed = null), renderCodes()), 5000);
  }
  b.disabled = true;
  try {
    const path = `/api/admin/coupon-codes/${encodeURIComponent(code)}`;
    if (b.dataset.cc === 'del') await api(path, { method: 'DELETE' });
    else if (b.dataset.cc === 'show') {
      await api(path, { method: 'PATCH', body: JSON.stringify({ show: !c.show }) });
      toast(c.show ? `${code} is off the website` : `${code} is on the website`, c.show ? 'The code still works for anyone who types it.' : 'Listed as an offer with an Apply button on the home page and at checkout.', '%');
      return await loadCodes();
    } else await api(path, { method: 'PATCH', body: JSON.stringify({ active: !c.active }) });
    toast(b.dataset.cc === 'del' ? `${code} deleted` : c.active ? `${code} paused` : `${code} is live again`, b.dataset.cc === 'del' ? 'Orders that used it keep their discount.' : c.active ? 'Buyers cannot use it until you resume it.' : 'Buyers can use it again.', '%');
    await loadCodes();
  } catch (err) {
    b.disabled = false;
    toast('Could not update', err.message, '!');
  }
});

/* ---------- Reviews: customers' reviews of the kit, shown on the site once approved ---------- */
let rev = { status: 'pending', page: 1, pages: 1 };
const EMPTY_REV = { pending: 'No reviews waiting. You are all caught up.', approved: 'No reviews on the site yet.', rejected: 'Nothing rejected.', all: 'No reviews yet.' };
const REV_TAG = { pending: 'To check', approved: 'On the site', rejected: 'Rejected' };
const starText = (n) => '★'.repeat(n) + `<i>${'★'.repeat(5 - n)}</i>`;
async function loadReviews() {
  const d = await api(`/api/admin/kit-reviews?${new URLSearchParams({ status: rev.status, page: rev.page })}`);
  rev.pages = d.pages;
  const badge = $('#revCount');
  badge.textContent = d.pending;
  badge.hidden = !d.pending;
  $('#revRows').innerHTML = d.items.length
    ? d.items
        .map(
          (r) => `<li class="ad-req${r.status === 'pending' ? '' : ' is-done'}" data-id="${esc(r.id)}">
        <div class="ad-req-who"><span class="ad-rev-stars" aria-label="${r.rating} out of 5">${starText(r.rating)}</span><b>${esc(r.name)}${r.city ? ` · ${esc(r.city)}` : ''}</b><small>Order #${esc(r.orderId)} · ${fmt(r.createdAt)}</small><span class="ad-rev-tag is-${esc(r.status)}">${REV_TAG[r.status] || esc(r.status)}</span></div>
        <p class="ad-req-msg">${esc(r.text)}</p>
        <div class="ad-req-act">
          ${r.status !== 'approved' ? '<button type="button" class="ad-btn ad-btn-primary" data-rev="approved">Approve</button>' : ''}
          ${r.status !== 'rejected' ? `<button type="button" class="ad-btn" data-rev="rejected">${r.status === 'approved' ? 'Take down' : 'Reject'}</button>` : ''}
        </div>
      </li>`
        )
        .join('')
    : `<li class="ad-empty">${EMPTY_REV[rev.status]}</li>`;
  $('#revInfo').textContent = `${d.total} review${d.total === 1 ? '' : 's'} · page ${d.page} of ${d.pages}`;
  $('#revPrev').disabled = d.page <= 1;
  $('#revNext').disabled = d.page >= d.pages;
}
const revFail = (e) => ($('#revRows').innerHTML = `<li class="ad-empty">${esc(e.message)}</li>`);
$('#revTabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  rev.status = b.dataset.status;
  rev.page = 1;
  document.querySelectorAll('#revTabs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  loadReviews().catch(revFail);
});
$('#revPrev').addEventListener('click', () => {
  rev.page = Math.max(1, rev.page - 1);
  loadReviews().catch(revFail);
});
$('#revNext').addEventListener('click', () => {
  rev.page = Math.min(rev.pages, rev.page + 1);
  loadReviews().catch(revFail);
});
$('#revRows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-rev]');
  if (!b) return;
  const li = b.closest('.ad-req');
  b.disabled = true;
  try {
    await api(`/api/admin/kit-reviews/${encodeURIComponent(li.dataset.id)}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.rev }) });
    toast(b.dataset.rev === 'approved' ? 'Review approved' : 'Review hidden', b.dataset.rev === 'approved' ? 'It now shows on the website.' : 'It no longer shows on the website.');
    await loadReviews();
  } catch (err) {
    b.disabled = false;
    toast('Could not update', err.message, '!');
  }
});

$('#rows').addEventListener('click', async (e) => {
  const c = e.target.closest('[data-copy]');
  if (c) {
    try {
      await navigator.clipboard.writeText(c.dataset.copy);
      c.classList.add('is-copied');
      setTimeout(() => c.classList.remove('is-copied'), 1200);
    } catch {}
    return;
  }
  const r = e.target.closest('[data-return]');
  if (r) {
    openReturn(r.dataset.return);
    return;
  }
  if (e.target.closest('[data-pick]')) return; // (a tick-box: the change handler below)
  const ps = e.target.closest('[data-passports]');
  if (ps) {
    openLink(shown.get(ps.closest('tr').dataset.id));
    return;
  }
  const p = e.target.closest('[data-print]');
  if (p) {
    openLabel(shown.get(p.closest('tr').dataset.id));
    return;
  }
  const b = e.target.closest('[data-stage]');
  if (!b) return;
  const tr = b.closest('tr');
  const id = tr.dataset.id;
  const stage = b.dataset.stage;
  if (!confirm(`Mark order #${id} as ${LABEL[stage]}?`)) return;
  tr.classList.add('is-saving');
  try {
    await api(`/api/admin/orders/${encodeURIComponent(id)}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) });
    await loadAll();
  } catch (err) {
    alert(err.message);
    tr.classList.remove('is-saving');
  }
});
document.querySelectorAll('#stageTabs [data-stage]').forEach((t) =>
  t.addEventListener('click', () => {
    document.querySelectorAll('#stageTabs [data-stage]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
    state = { ...state, stage: t.dataset.stage, page: 1 };
    loadOrders().catch(() => {});
  })
);
let qt = null;
$('#adSearch').addEventListener('input', (e) => {
  clearTimeout(qt);
  qt = setTimeout(() => {
    state = { ...state, q: e.target.value.trim().replace(/^#/, ''), page: 1 };
    loadOrders().catch(() => {});
  }, 300);
});
$('#prevPage').addEventListener('click', () => {
  state.page = Math.max(1, state.page - 1);
  loadOrders().catch(() => {});
});
$('#nextPage').addEventListener('click', () => {
  state.page = Math.min(state.pages, state.page + 1);
  loadOrders().catch(() => {});
});
/* ---------- live updates ---------- */
let es = null;
let reloadT = null;
const reloadSoon = () => {
  clearTimeout(reloadT);
  reloadT = setTimeout(() => loadAll(), 250);
};
function toast(title, sub, icon = '₹') {
  const t = document.createElement('div');
  t.className = 'ad-toast';
  t.innerHTML = `<span class="ad-toast-ic">${esc(icon)}</span><div><b>${esc(title)}</b><small>${esc(sub)}</small></div>`;
  $('#toasts').appendChild(t);
  requestAnimationFrame(() => t.classList.add('is-in'));
  setTimeout(() => {
    t.classList.remove('is-in');
    setTimeout(() => t.remove(), 400);
  }, 6000);
}
// Settings → Alerts, kept on this computer: the sound, and the pop-ups for new questions and reviews
const ALERT_KEY = 'x3-alerts';
const alerts = { sound: true, extras: true };
try { Object.assign(alerts, JSON.parse(localStorage.getItem(ALERT_KEY) || '{}')); } catch {}
function chime(always = false) {
  if (!alerts.sound && !always) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + i * 0.14 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.14 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.14);
      o.stop(ctx.currentTime + i * 0.14 + 0.4);
    });
  } catch {}
}
let highlightId = null;
function setLive(on) {
  $('#liveBadge').classList.toggle('is-on', on);
  $('#liveText').textContent = on ? 'Live' : 'Reconnecting…';
}
function connectLive() {
  es?.close();
  es = new EventSource('/api/admin/events', { withCredentials: true });
  es.onopen = () => setLive(true);
  es.onerror = () => setLive(false);
  es.addEventListener('order', (e) => {
    const d = JSON.parse(e.data);
    highlightId = d.orderId;
    lastNewId = d.orderId;
    toast(`New order #${d.orderId}`, `${d.name} · ${inr(d.amount)} · ${itemOf(d)}`);
    chime();
    reloadSoon();
    loadCoupons().catch(() => {}); // a paid order may have used a coupon number (coupon codes reload with the rest)
  });
  es.addEventListener('stage', reloadSoon);
  es.addEventListener('stock', () => loadStock().catch(() => {})); // the counts were changed in Settings, or an order was packed
  es.addEventListener('whatsapp', reloadSoon); // the "WhatsApp sent" note under the status
  es.addEventListener('request', (e) => {
    if (alerts.extras) {
      toast('New question', `From ${JSON.parse(e.data).name}`, '?');
      chime();
    }
    loadRequests().catch(() => {});
  });
  es.addEventListener('request-update', () => loadRequests().catch(() => {}));
  es.addEventListener('review', (e) => {
    const d = JSON.parse(e.data);
    if (alerts.extras) {
      toast('New review to check', `${d.name} · ${'★'.repeat(d.rating)}`, '★');
      chime();
    }
    loadReviews().catch(() => {});
  });
  es.addEventListener('review-update', () => loadReviews().catch(() => {}));
  es.addEventListener('clubCard', () => loadClubCards()); // a buyer has just made a card
  es.addEventListener('nepal', (e) => {
    loadNepalDash();
    const d = JSON.parse(e.data); // a visitor in Nepal has just filled in the form
    toast('New from Nepal', `${d.name} · ${d.city} submitted their details`, 'NP');
    chime();
    loadNepal(true);
    loadAnalytics().catch(() => {}); // the "Nepal orders" card on Overview counts it
  });
}
// fallback refresh only while the live connection is down
setInterval(() => !$('#adApp').hidden && !$('#liveBadge').classList.contains('is-on') && loadAll(), 30000);


$('#pwToggle').addEventListener('click', () => {
  const pw = $('#adPw');
  const show = pw.type === 'password';
  pw.type = show ? 'text' : 'password';
  $('#pwToggle').setAttribute('aria-pressed', String(show));
  $('#pwToggle').setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});

// One admin, one sign-in (the combined website). The LMS admin at /admin on this same address is the admin panel;
// this console is its Order Management page: /admin/orders frames it. A platform super admin signed in there is let in
// here without a second password: the server checks that sign-in with the LMS itself (/api/admin/sso).
const LMS_SIGN_IN = ['adminToken', 'adminData'];
const ORDERS_PAGE = '/admin/orders';
const EMBEDDED = window.self !== window.top; // inside the admin's Order Management page
if (EMBEDDED) document.body.classList.add('ad-embedded'); // the admin's own top bar signs out and switches pages
const lmsToken = () => {
  try { return localStorage.getItem('adminToken') || ''; } catch { return ''; }
};
// → { ok, role } when let in; otherwise { why } — 'none' (not signed in to the admin), 'expired', 'refused' (not a
// super admin), 'off' (this server is not joined to the LMS) or 'down'
async function signInFromPlatform() {
  const token = lmsToken();
  if (!token) return { why: 'none' };
  try {
    const r = await fetch('/api/admin/sso', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'x3-admin' }, body: JSON.stringify({ token }) });
    if (r.ok) return r.json();
    return { why: { 401: 'expired', 403: 'refused', 404: 'off' }[r.status] || 'down' };
  } catch {
    return { why: 'down' };
  }
}
const WHY = {
  none: ['You are signed out', 'Sign in to the admin again to open Order Management.'],
  expired: ['Your sign-in has expired', 'Sign in to the admin again to open Order Management.'],
  refused: ['Only a super admin can open Order Management', 'Your account can use the rest of the admin. Ask a super admin if you need orders.'],
  off: ['Order Management is not linked to this sign-in yet', 'The orders server has to be updated and given the admin’s address (LMS_API_URL) before one sign-in opens both.'],
  down: ['Couldn’t reach the sign-in service', 'Check your connection and try again.'],
  ended: ['Your orders session ended', 'Open it again to carry on where you were.'],
};
// the state shown in place of the email and password form inside the admin (markup: #adConnect)
function showConnect(why) {
  $('#loginForm').hidden = true;
  $('#adConnect').hidden = false;
  const [title, text] = why ? WHY[why] : ['Opening Order Management…', 'Checking your admin sign-in.'];
  $('#connectTitle').textContent = title;
  $('#connectText').textContent = text;
  $('#connectSpin').hidden = Boolean(why);
  $('#connectActions').hidden = !why;
  const again = why === 'none' || why === 'expired';
  $('#connectRetry').textContent = again ? 'Sign in again' : 'Try again';
  $('#connectRetry').dataset.go = again ? 'login' : 'retry';
  $('#connectRetry').hidden = why === 'refused';
  $('#connectForm').hidden = again; // the orders server's own password: a way in while the two are not linked
}
$('#connectRetry').addEventListener('click', (e) => {
  if (e.currentTarget.dataset.go === 'login') window.top.location.assign('/admin/login');
  else start();
});
$('#connectForm').addEventListener('click', () => {
  $('#adConnect').hidden = true;
  $('#loginForm').hidden = false;
  $('#adEmail').focus();
});

// already signed in? (the session cookie is checked by the server)
async function start() {
  if (EMBEDDED) showConnect();
  let d = null;
  try {
    const r = await fetch('/api/admin/me', { credentials: 'same-origin' });
    d = r.ok ? await r.json() : await signInFromPlatform();
  } catch {
    d = { why: 'down' };
  }
  if (d?.ok) {
    // opened on its own address by an admin who is signed in to the admin panel: its place is the panel's page
    if (!EMBEDDED && d.role !== 'nepal' && lmsToken()) return window.location.replace(ORDERS_PAGE + location.hash);
    return signedIn(d.role);
  }
  if (EMBEDDED) showConnect(d?.why || 'down');
}
start();
// Inside the admin the address bar is the admin's: it is told which section is open, so a reload comes back to it.
if (EMBEDDED) {
  const tell = () => window.parent.postMessage({ type: 'x3-orders-view', hash: location.hash }, location.origin);
  for (const fn of ['pushState', 'replaceState']) {
    const was = history[fn];
    history[fn] = function (...args) {
      const out = was.apply(this, args);
      tell();
      return out;
    };
  }
  window.addEventListener('popstate', tell);
  // On a phone the menu button is in the admin's bar above: it asks for the drawer, and is told whether it is open.
  let wasOpen = false;
  new MutationObserver(() => {
    const open = document.body.classList.contains('ad-nav-open');
    if (open === wasOpen) return;
    wasOpen = open;
    window.parent.postMessage({ type: 'x3-orders-menu', open }, location.origin);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent || e.data?.type !== 'x3-orders-menu-toggle') return;
    if (!$('#adApp').hidden) $('#adMenu').click();
  });
}

/* ---------- address label: see it, print it, then "mark as packed?" ---------- */
const labelDlg = $('#labelDlg');
const packDlg = $('#packDlg');
let labelFor = null;
let packFor = null;
// "Print label" on a row: the label as it will print, at the size of the roll, with where it will print
function openLabel(o) {
  if (!o) return;
  labelFor = o;
  labelMode = 'order';
  $('#mrpForm').hidden = true;
  $('#labelTitle').textContent = 'Address label';
  $('#labelId').textContent = '#' + o.orderId;
  $('#labelName').textContent = o.customer?.name || '';
  $('#labelErr').textContent = '';
  $('#labelConnect').hidden = true;
  labelCustom = false;
  $('#labelCustomErr').textContent = '';
  showLabel();
  labelDlg.showModal();
  setTimeout(() => $('#labelPrint').focus(), 30);
}
// The label at the size set, the sizes to pick from, and which side of it leaves the printer first. The choice is
// kept on this computer for each kind of label: the address label and the MRP label each remember their own.
const LABEL_SIZES = [[75, 50], [100, 50], [100, 75], [150, 100], [50, 50]]; // as read: long x short, mm
function showLabel() {
  const label = labelMode === 'mrp' ? drawMrpLabel(mrpRead()) : labelMode === 'test' ? drawTestLabel() : drawOrderLabel(labelFor);
  const { w, h } = labelSize(labelMode);
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  const shortFirst = h >= w;
  $('#labelImg').src = label.preview;
  $('#labelImg').style.aspectRatio = `${label.readW} / ${label.readH}`;
  $('#labelWell').dataset.shape = long === short ? 'square' : long / short > 1.8 ? 'wide' : '';
  labelSizeText = `${label.readW} × ${label.readH} mm`;
  $('#labelMeta').textContent = labelSizeText;
  // "Other": a size typed in mm, for a roll that is none of the usual ones
  const listed = LABEL_SIZES.some(([l, s]) => l === long && s === short);
  if (!listed) labelCustom = true;
  $('#labelSizes').innerHTML =
    LABEL_SIZES.map(([l, s]) => `<button type="button" class="ad-chip" data-size="${l}x${s}" aria-pressed="${!labelCustom && l === long && s === short}">${l} × ${s}</button>`).join('') +
    `<button type="button" class="ad-chip" data-size="other" aria-pressed="${labelCustom}" aria-controls="labelCustom">Other</button>`;
  $('#labelCustom').hidden = !labelCustom;
  if (labelCustom && !$('#labelCustom').contains(document.activeElement)) {
    $('#labelCustomW').value = long;
    $('#labelCustomH').value = short;
  }
  $('#labelSideRow').hidden = long === short;
  $('#labelSides').innerHTML = [[true, `Short side (${short} mm)`], [false, `Long side (${long} mm)`]]
    .map(([first, text]) => `<button type="button" class="ad-chip" data-first="${first ? 1 : 0}" aria-pressed="${shortFirst === first}"${!first && long > MAX_ACROSS ? ' disabled title="Too wide for this printer"' : first && short < 50 ? ' disabled title="Too narrow to go across the roll"' : ''}>${text}</button>`)
    .join('');
  showLabelRoute();
}
let labelCustom = false; // "Other" is open: the size is typed
$('#labelSizes')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-size]');
  if (!b) return;
  $('#labelCustomErr').textContent = '';
  if (b.dataset.size === 'other') {
    labelCustom = true;
    showLabel();
    return $('#labelCustomW').focus();
  }
  labelCustom = false;
  const [l, s] = b.dataset.size.split('x').map(Number);
  const { w, h } = labelSize(labelMode);
  setLabelSize(labelMode, l, s, h >= w); // keeps the side that leaves first
  showLabel();
});
// a typed size: its longer side is the width as read. The printer takes a roll 50 to 110 mm across, up to 160 mm long.
$('#labelCustom')?.addEventListener('input', () => {
  const a = Number($('#labelCustomW').value);
  const b = Number($('#labelCustomH').value);
  const long = Math.max(a, b);
  const short = Math.min(a, b);
  const ok = Number.isInteger(a) && Number.isInteger(b) && long >= 50 && long <= 160 && short >= 30 && short <= MAX_ACROSS && (short >= 50 || long <= MAX_ACROSS);
  $('#labelCustomErr').textContent = ok || !a || !b ? '' : 'Use whole millimetres: the longer side 50 to 160, the shorter side 30 to 110 (and one side between 50 and 110, to fit across the roll).';
  if (!ok) return;
  const { w, h } = labelSize(labelMode);
  setLabelSize(labelMode, long, short, h >= w);
  showLabel();
});
$('#labelSides')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-first]');
  if (!b || b.disabled) return;
  const { w, h } = labelSize(labelMode);
  setLabelSize(labelMode, Math.max(w, h), Math.min(w, h), b.dataset.first === '1');
  showLabel();
});
// under the label: its size and where it will print; with no printer yet, Chrome can be given the USB printer once
let labelSizeText = '';
async function showLabelRoute() {
  const o = labelFor;
  const r = await labelRoute(api);
  if (labelFor !== o) return;
  const off = r.how === 'printer' && r.online === false; // the server's printer is unplugged or switched off
  $('#labelMeta').textContent = `${labelSizeText} · ${off ? `${r.name} is not connected` : r.how === 'printer' ? `prints on ${r.name}` : r.how === 'usb' ? `prints from Chrome on ${r.name}` : 'opens the print window'}`;
  // the printer row: what is connected, and the ways to connect one
  const usb = usbSupported();
  const [title, hint] = off
    ? ['Printer not connected', `Plug in the ${r.name}'s USB cable and switch it on, then check again${usb ? ', or connect it in Chrome' : ''}.`]
    : r.how === 'printer'
      ? [`${r.name} is ready`, 'Not printing? Connect the USB printer in Chrome instead.']
      : r.how === 'usb'
        ? [`Connected in Chrome: ${r.name}`, 'Labels print straight from this browser.']
        : ['Print without the print window', 'Connect the USB label printer once, in Chrome.'];
  $('#labelConnectTitle').textContent = title;
  $('#labelConnectHint').textContent = hint;
  $('#labelConnect').classList.toggle('is-off', off);
  $('#labelRecheck').hidden = !off;
  $('#labelConnectBtn').hidden = !usb;
  $('#labelConnectBtn').textContent = r.how === 'usb' ? 'Change printer' : 'Connect printer';
  $('#labelConnect').hidden = !off && !usb;
}
$('#labelRecheck')?.addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  $('#labelErr').textContent = '';
  await showLabelRoute();
  e.currentTarget.disabled = false;
});
$('#labelConnectBtn')?.addEventListener('click', async () => {
  $('#labelErr').textContent = '';
  try {
    if (await connectPrinter()) await showLabelRoute();
  } catch (err) {
    $('#labelErr').textContent = err.message || 'The printer could not be connected.';
  }
});
// errEl: the dialog's line for what went wrong (a toast would sit behind the open dialog)
async function printLabel(o, btn, errEl) {
  if (!o || btn.disabled) return;
  const was = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Printing…';
  errEl.textContent = '';
  try {
    const how = await printOrderLabel(o, api);
    if (labelDlg.open) labelDlg.close();
    // remembered on the order, so its button reads "Reprint" from now on (here and on any other computer)
    api(`/api/admin/orders/${encodeURIComponent(o.orderId)}/label-printed`, { method: 'POST' })
      .then((d) => {
        o.labelPrintedAt = d.labelPrintedAt;
        const tr = document.querySelector(`#rows tr[data-id="${CSS.escape(o.orderId)}"]`);
        if (tr && shown.get(o.orderId) === o) tr.outerHTML = row(o);
      })
      .catch(() => {});
    // an accepted order is packed next: asked straight after its label; a later reprint only says it printed
    if (o.stage === 'accepted') openPack(o, how);
    else if (how !== 'window') toast('Label printed', `#${o.orderId} · ${o.customer?.name || ''}`, '✓');
  } catch (err) {
    errEl.textContent = err.message;
    if (labelDlg.open) showLabelRoute(); // the printer row says what to do: check again, or connect it in Chrome
  } finally {
    btn.disabled = false;
    btn.textContent = was;
  }
}
$('#labelCancel')?.addEventListener('click', () => labelDlg.close());
labelDlg?.addEventListener('click', (e) => e.target === labelDlg && labelDlg.close());
$('#labelPrint')?.addEventListener('click', (e) => (labelMode === 'mrp' ? printMrp(e.currentTarget) : labelMode === 'test' ? printTest(e.currentTarget) : printLabel(labelFor, e.currentTarget, $('#labelErr'))));

/* ---------- MRP label: the price sticker for a product's box, in the same dialog ---------- */
let labelMode = 'order'; // what the label dialog is showing: an order's address label, the price sticker ('mrp') or the sample ('test'); also the kind whose size is kept (the sample uses the address label's)
const MRP_KEY = 'x3-mrp-label'; // the sticker's wording as last printed on this computer
const MRP_PRODUCTS = ['Yaticorp X3 Student Kit', 'Yaticorp X3 Parent Kit'];
const mrpStart = () => ({
  product: MRP_PRODUCTS[0],
  price: cc.kitMrp || 5000,
  box: '1 Card, 1 AI Passport, 1 Badge', // a kit is one of each
  by: 'Marketed by: Yaticorp India Pvt Ltd, 1st Floor, 677, Suite 899, 13th Cross, Sector-1, HSR Layout, Bengaluru, Karnataka 560102',
  care: 'Customer care: +91 95354 40195 · contact@yaticorp.com',
  origin: 'India',
});
const mrpRead = () => ({
  product: $('#mrpProduct').value.replace(/\s+/g, ' ').trim(),
  price: Number($('#mrpPrice').value),
  box: $('#mrpBox').value.replace(/\s+/g, ' ').trim(),
  packed: $('#mrpPacked').value,
  by: $('#mrpBy').value.replace(/\s+/g, ' ').trim(),
  care: $('#mrpCare').value.trim(),
  origin: $('#mrpOrigin').value.trim(),
});
function mrpChips() {
  const now = $('#mrpProduct').value.trim();
  $('#mrpProducts').innerHTML = MRP_PRODUCTS.map((p) => `<button type="button" class="ad-chip" data-product="${esc(p)}" aria-pressed="${p === now}">${esc(p.replace(/^Yaticorp /, ''))}</button>`).join('');
}
// Settings: the switches as they stand, and what the MRP label says
function settingsShow() {
  $('#setSound').checked = alerts.sound;
  $('#setExtras').checked = alerts.extras;
  mrpNow();
  printerShow();
}
// Settings → Label printer: which printer labels go to, whether it is connected, and the ways to connect one
async function printerShow() {
  const state = $('#setPrinterState');
  state.textContent = 'Checking the printer…';
  state.dataset.state = '';
  $('#setPrinterHint').textContent = '';
  const r = await labelRoute(api);
  const usb = usbSupported();
  const off = r.how === 'printer' && r.online === false;
  const [text, hint, mark] = off
    ? [`${r.name} is not connected`, `Plug in its USB cable and switch it on, then check again${usb ? ', or connect it in Chrome' : ''}.`, 'off']
    : r.how === 'printer'
      ? [`${r.name} is ready`, 'Labels print straight to it from this computer.', 'ok']
      : r.how === 'usb'
        ? [`Connected in Chrome: ${r.name}`, 'Labels print straight from this browser.', 'ok']
        : ['No label printer connected', usb ? 'Labels open the browser’s print window. Connect the USB label printer once in Chrome to print without it.' : 'Labels open the browser’s print window. To print without it, use Chrome on a computer with the printer plugged in.', 'none'];
  state.textContent = text;
  state.dataset.state = mark;
  $('#setPrinterHint').textContent = hint;
  $('#setPrinterConnect').hidden = !usb;
  $('#setPrinterConnect').textContent = r.how === 'usb' ? 'Change printer' : 'Connect printer';
}
$('#setPrinterCheck')?.addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  await printerShow();
  e.currentTarget.disabled = false;
});
$('#setPrinterConnect')?.addEventListener('click', async () => {
  try {
    if (await connectPrinter()) await printerShow();
  } catch (err) {
    $('#setPrinterHint').textContent = err.message || 'The printer could not be connected.';
  }
});
$('#settings')?.addEventListener('change', (e) => {
  if (e.target.id !== 'setSound' && e.target.id !== 'setExtras') return;
  alerts.sound = $('#setSound').checked;
  alerts.extras = $('#setExtras').checked;
  try { localStorage.setItem(ALERT_KEY, JSON.stringify(alerts)); } catch {}
  if (e.target.id === 'setSound' && alerts.sound) chime(true); // (so the sound is heard as it is switched on)
});
// Settings → Test print: the sample label, in the label dialog (its size is the address label's)
function openTest() {
  labelMode = 'test';
  labelFor = null;
  $('#mrpForm').hidden = true;
  $('#labelTitle').textContent = 'Test label';
  $('#labelId').textContent = 'Sample';
  $('#labelName').textContent = 'checks the roll and the alignment';
  $('#labelErr').textContent = '';
  $('#labelConnect').hidden = true;
  labelCustom = false;
  $('#labelCustomErr').textContent = '';
  showLabel();
  labelDlg.showModal();
}
$('#testBtn')?.addEventListener('click', openTest);
async function printTest(btn) {
  if (btn.disabled) return;
  const was = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Printing…';
  $('#labelErr').textContent = '';
  try {
    const how = await printTestLabel(api);
    labelDlg.close();
    if (how !== 'window') toast('Test label printed', 'All four sides of the frame should show on the label.', '✓');
  } catch (err) {
    $('#labelErr').textContent = err.message;
    if (labelDlg.open) showLabelRoute();
  } finally {
    btn.disabled = false;
    btn.textContent = was;
  }
}
// Settings → MRP label: what the sticker says as last printed on this computer
function mrpNow() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(MRP_KEY) || '{}') || {}; } catch {}
  const m = { ...mrpStart(), ...saved };
  $('#mrpNow').textContent = `Now: ${m.product} · M.R.P. ${inr(m.price)}`;
}
function openMrp() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(MRP_KEY) || '{}') || {}; } catch {}
  const m = { ...mrpStart(), ...saved };
  labelMode = 'mrp';
  labelFor = null;
  $('#mrpForm').hidden = false;
  $('#labelTitle').textContent = 'MRP label';
  $('#labelId').textContent = 'Price sticker';
  $('#labelName').textContent = 'for the product box';
  $('#mrpProduct').value = m.product;
  $('#mrpPrice').value = m.price;
  $('#mrpCopies').value = 1;
  $('#mrpBox').value = m.box;
  $('#mrpPacked').value = istDay(Date.now()).slice(0, 7); // this month, each time
  $('#mrpBy').value = m.by;
  $('#mrpCare').value = m.care;
  $('#mrpOrigin').value = m.origin;
  $('#labelErr').textContent = '';
  $('#labelConnect').hidden = true;
  labelCustom = false;
  $('#labelCustomErr').textContent = '';
  mrpChips();
  showLabel();
  labelDlg.showModal();
}
$('#mrpBtn')?.addEventListener('click', openMrp);
$('#mrpForm')?.addEventListener('input', (e) => {
  if (e.target.id === 'mrpCopies') return; // (the count is not on the label)
  $('#labelErr').textContent = '';
  mrpChips();
  showLabel();
});
$('#mrpProducts')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-product]');
  if (!b) return;
  $('#mrpProduct').value = b.dataset.product;
  mrpChips();
  showLabel();
});
async function printMrp(btn) {
  if (btn.disabled) return;
  const m = mrpRead();
  const copies = Number($('#mrpCopies').value);
  const bad = !m.product ? ['Enter the product name.', '#mrpProduct'] : !(Number.isInteger(m.price) && m.price >= 1 && m.price <= 1000000) ? ['Enter the M.R.P. in whole rupees.', '#mrpPrice'] : !(Number.isInteger(copies) && copies >= 1 && copies <= 200) ? ['Print between 1 and 200 labels at a time.', '#mrpCopies'] : null;
  if (bad) {
    $('#labelErr').textContent = bad[0];
    return $(bad[1]).focus();
  }
  const was = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Printing…';
  $('#labelErr').textContent = '';
  try {
    const how = await printMrpLabel(m, copies, api);
    const { packed, ...keep } = m; // (the month is this month again next time)
    try { localStorage.setItem(MRP_KEY, JSON.stringify(keep)); } catch {}
    labelDlg.close();
    mrpNow();
    if (how !== 'window') toast(copies === 1 ? 'MRP label printed' : `${copies} MRP labels printed`, `${m.product} · M.R.P. ${inr(m.price)}`, '✓');
  } catch (err) {
    $('#labelErr').textContent = err.message;
    if (labelDlg.open) showLabelRoute();
  } finally {
    btn.disabled = false;
    btn.textContent = was;
  }
}
// The pack dialog, two ways: 'pack' after an order's label is printed (mark it packed?), and 'link' from a row's
// "Add passport" (only the passports in the box are saved).
let packMode = 'pack';
let packCodes = []; // the passports scanned or typed for this box
function openPack(o, how, mode = 'pack') {
  const again = packDlg.open && packFor === o; // (Print again: what was scanned stays)
  packFor = o;
  packMode = mode;
  const link = mode === 'link';
  $('#packTitle').textContent = link ? 'AI Passport in this box' : how === 'window' ? 'Label sent to print' : 'Label printed';
  $('#packId').textContent = '#' + o.orderId;
  $('#packName').textContent = o.customer?.name || '';
  $('#packQ').hidden = link;
  $('#packAgain').hidden = link;
  $('#packLater').textContent = link ? 'Cancel' : 'Not now';
  $('#packYes').textContent = link ? 'Save' : 'Mark as packed';
  $('#packErr').textContent = '';
  $('#packYes').disabled = false;
  if (!again) {
    packCodes = [...(o.passports || [])];
    $('#packPassIn').value = '';
  }
  const kits = kitsOf(o);
  $('#packPass').hidden = !kits && !packCodes.length;
  $('#packPassCam').hidden = !CAM_OK;
  // the stock once this order is packed
  const stockLine = !link && stock.tracked && kits > 0 && !o.stockTaken;
  $('#packStock').hidden = !stockLine;
  if (stockLine) $('#packStock').textContent = `Stock after this order: ${STOCK_ITEMS.filter(([k]) => stock.items[k] != null).map(([k]) => `${nf(Math.max(0, stock.items[k] - kits))} ${stockName(k)}`).join(' · ')}.`;
  paintPass();
  if (!packDlg.open) packDlg.showModal();
  setTimeout(() => (kits && packCodes.length < kits ? $('#packPassIn') : $('#packYes')).focus(), 30);
}
const openLink = (o) => o && openPack(o, '', 'link');
// the sticker's QR holds a link ending in the ID; a typed ID may have spaces
function passCode(text) {
  const t = String(text || '').trim();
  let raw = /\/passport\/([^/?#\s]+)/i.exec(t)?.[1] || t;
  try { raw = decodeURIComponent(raw); } catch {}
  raw = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{5,20}$/.test(raw) ? raw : '';
}
function paintPass() {
  const kits = kitsOf(packFor || {});
  $('#packPassNeed').textContent = kits > 1 || packCodes.length > 1 ? `${packCodes.length} of ${kits} added` : '';
  $('#packPassList').innerHTML = packCodes.map((c) => `<li><b>${esc(c)}</b><button type="button" data-drop="${esc(c)}" aria-label="Remove ${esc(c)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg></button></li>`).join('');
}
// → true when what was scanned or typed is now in the list (or there was nothing to add)
function addPass(text) {
  if (!String(text || '').trim()) return true;
  const c = passCode(text);
  if (!c) {
    $('#packErr').textContent = 'That is not a passport ID. Scan the sticker again or type the ID printed under it.';
    return false;
  }
  $('#packErr').textContent = packCodes.includes(c) ? `${c} is already added.` : '';
  if (!packCodes.includes(c)) packCodes.push(c);
  $('#packPassIn').value = '';
  paintPass();
  return true;
}
$('#packPassIn')?.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return; // (a hand scanner types the sticker's text, then Enter)
  e.preventDefault();
  addPass(e.target.value);
});
$('#packPassAdd')?.addEventListener('click', () => {
  addPass($('#packPassIn').value);
  $('#packPassIn').focus();
});
$('#packPassList')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-drop]');
  if (!b) return;
  packCodes = packCodes.filter((c) => c !== b.dataset.drop);
  $('#packErr').textContent = '';
  paintPass();
});
// the computer's camera reads the sticker, where the browser can (Chrome on a Mac or an Android phone)
const CAM_OK = 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
let camStream = null;
let camTimer = 0;
function camStop() {
  clearInterval(camTimer);
  camStream?.getTracks().forEach((t) => t.stop());
  camStream = null;
  $('#packPassVideo').hidden = true;
  $('#packPassCam').textContent = 'Use camera';
}
async function camStart() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const video = $('#packPassVideo');
    video.srcObject = camStream;
    video.hidden = false;
    await video.play();
    $('#packPassCam').textContent = 'Stop camera';
    const reader = new window.BarcodeDetector({ formats: ['qr_code'] });
    let last = '';
    camTimer = setInterval(async () => {
      const hit = (await reader.detect(video).catch(() => []))[0];
      if (!hit || hit.rawValue === last) return;
      last = hit.rawValue;
      addPass(last);
    }, 300);
  } catch {
    camStop();
    $('#packErr').textContent = 'The camera could not be opened. Allow it for this site, or type the ID.';
  }
}
$('#packPassCam')?.addEventListener('click', () => (camStream ? camStop() : camStart()));
packDlg?.addEventListener('close', camStop);
// saves the passports of this box when they are not the ones the order has
async function savePass() {
  const had = packFor.passports || [];
  if (had.length === packCodes.length && had.every((c, i) => c === packCodes[i])) return;
  const saved = await api(`/api/admin/orders/${encodeURIComponent(packFor.orderId)}/passports`, { method: 'PATCH', body: JSON.stringify({ passports: packCodes }) });
  packFor.passports = saved.passports || [];
}
// "Not now": the order stays as it is, and what was scanned is kept all the same
$('#packLater')?.addEventListener('click', async () => {
  if (packMode === 'pack' && packFor) {
    try {
      if (!addPass($('#packPassIn').value)) return;
      await savePass();
    } catch (err) {
      return void ($('#packErr').textContent = err.message);
    }
  }
  packDlg.close();
});
packDlg?.addEventListener('click', (e) => e.target === packDlg && packDlg.close());
$('#packAgain')?.addEventListener('click', (e) => printLabel(packFor, e.currentTarget, $('#packErr')));
$('#packYes')?.addEventListener('click', async () => {
  if (!packFor || !addPass($('#packPassIn').value)) return; // (an ID typed and not yet added is added first)
  $('#packYes').disabled = true;
  $('#packErr').textContent = '';
  try {
    await savePass();
    if (packMode === 'link') {
      packDlg.close();
      toast(packCodes.length ? 'Passport saved' : 'Passport removed', `#${packFor.orderId} · ${packCodes.join(', ') || 'none'}`, '✓');
      return void (await loadOrders());
    }
    await api(`/api/admin/orders/${encodeURIComponent(packFor.orderId)}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: 'packed' }) });
    packDlg.close();
    toast('Marked as packed', `#${packFor.orderId} · ${packFor.customer?.name || ''}`, '✓');
    await loadAll();
  } catch (err) {
    $('#packErr').textContent = err.message;
    $('#packYes').disabled = false;
  }
});

/* ---------- "Label not printed": the orders still to be labelled ---------- */
$('#labelTodo')?.addEventListener('click', () => showOrders(state.only === 'nolabel' ? '' : 'nolabel'));

/* ---------- several orders at once: tick them, print their labels in one run, mark them packed ---------- */
const pickable = () => [...shown.values()].filter((o) => PICK_STAGES.includes(o.stage));
function paintBulkBar() {
  const can = pickable();
  for (const id of [...picked]) if (!can.some((o) => o.orderId === id)) picked.delete(id); // (gone from the page, or past packing)
  const n = picked.size;
  $('#bulkBar').hidden = !can.length;
  $('#bulkAll').checked = n > 0 && n === can.length;
  $('#bulkAll').indeterminate = n > 0 && n < can.length;
  $('#bulkAllText').textContent = `Select all ${can.length} to pack on this page`;
  $('#bulkCount').textContent = n ? `${n} selected` : '';
  $('#bulkBtns').hidden = !n;
  const toPack = can.filter((o) => picked.has(o.orderId) && o.stage === 'accepted').length;
  $('#bulkPrint').textContent = n === 1 ? 'Print 1 label' : `Print ${n} labels`;
  $('#bulkPack').hidden = !toPack;
  $('#bulkPack').textContent = `Mark ${toPack} packed`;
}
$('#rows').addEventListener('change', (e) => {
  const box = e.target.closest('[data-pick]');
  if (!box) return;
  const id = box.closest('tr').dataset.id;
  if (box.checked) picked.add(id);
  else picked.delete(id);
  paintBulkBar();
});
$('#bulkAll')?.addEventListener('change', (e) => {
  picked.clear();
  if (e.target.checked) pickable().forEach((o) => picked.add(o.orderId));
  document.querySelectorAll('#rows [data-pick]').forEach((box) => (box.checked = picked.has(box.closest('tr').dataset.id)));
  paintBulkBar();
});
$('#bulkClear')?.addEventListener('click', () => {
  picked.clear();
  document.querySelectorAll('#rows [data-pick]').forEach((box) => (box.checked = false));
  paintBulkBar();
});
// the run: 'ready' (print?) → 'printing' → 'ask' (mark them packed?) → 'packing'
const bulkDlg = $('#bulkDlg');
const bulk = { orders: [], phase: 'ready', done: new Set(), printed: 0, stop: false, route: '' };
const plural = (n, one, many = `${one}s`) => `${nf(n)} ${n === 1 ? one : many}`;
function paintBulk() {
  const { orders, phase, done } = bulk;
  const toPack = orders.filter((o) => o.stage === 'accepted');
  const busy = phase === 'printing' || phase === 'packing';
  const list = phase === 'ask' || phase === 'packing' ? toPack : orders;
  $('#bulkTitle').textContent =
    phase === 'ready' ? `Print ${plural(orders.length, 'address label')}`
      : phase === 'printing' ? 'Printing labels…'
        : phase === 'packing' ? 'Marking as packed…'
          : bulk.printed ? `${plural(bulk.printed, 'label')} ${bulk.route === 'window' ? 'sent to print' : 'printed'}` : `Mark ${plural(toPack.length, 'order')} as packed`;
  $('#bulkSub').textContent =
    phase === 'ready' ? bulk.where || 'Checking the printer…'
      : phase === 'printing' ? `${done.size} of ${orders.length} printed`
        : phase === 'packing' ? `${done.size} of ${toPack.length} marked`
          : toPack.length ? `Mark ${toPack.length === 1 ? 'this accepted order' : `these ${toPack.length} accepted orders`} as packed? Each customer gets the usual update.` : 'None of these orders is waiting to be packed.';
  $('#bulkList').innerHTML = list.map((o) => `<li class="${done.has(o.orderId) ? 'is-done' : ''}"><b>#${esc(o.orderId)}</b><span>${esc(o.customer?.name || '')}</span><i aria-hidden="true"></i></li>`).join('');
  $('#bulkProgWrap').hidden = !busy;
  $('#bulkProg').style.width = `${list.length ? Math.round((done.size / list.length) * 100) : 0}%`;
  $('#bulkCancel').textContent = phase === 'printing' ? 'Stop' : phase === 'ask' ? (toPack.length ? 'Not now' : 'Close') : 'Cancel';
  $('#bulkCancel').disabled = phase === 'packing';
  $('#bulkGo').hidden = phase === 'ask' && !toPack.length;
  $('#bulkGo').disabled = busy;
  $('#bulkGo').textContent = phase === 'ready' ? `Print ${plural(orders.length, 'label')}` : phase === 'printing' ? 'Printing…' : phase === 'packing' ? 'Marking…' : `Mark ${toPack.length} as packed`;
}
function openBulk(kind) {
  const orders = pickable().filter((o) => picked.has(o.orderId));
  if (!orders.length) return;
  Object.assign(bulk, { orders, phase: kind === 'pack' ? 'ask' : 'ready', done: new Set(), printed: 0, stop: false, route: '', where: '' });
  $('#bulkErr').textContent = '';
  paintBulk();
  bulkDlg.showModal();
  if (kind === 'pack') return;
  // where the labels will print, and at what size (the address label's)
  const { w, h } = labelSize('address');
  const size = `${Math.max(w, h)} × ${Math.min(w, h)} mm`;
  labelRoute(api).then((r) => {
    bulk.where = `${size} · ${r.how === 'printer' ? (r.online === false ? `${r.name} is not connected: plug it in and switch it on` : `prints on ${r.name}`) : r.how === 'usb' ? `prints from Chrome on ${r.name}` : 'opens the print window, all in one job'}`;
    if (bulk.phase === 'ready') paintBulk();
  });
}
$('#bulkPrint')?.addEventListener('click', () => openBulk('print'));
$('#bulkPack')?.addEventListener('click', () => openBulk('pack'));
bulkDlg?.addEventListener('click', (e) => e.target === bulkDlg && bulk.phase !== 'printing' && bulk.phase !== 'packing' && bulkDlg.close());
$('#bulkCancel')?.addEventListener('click', () => {
  if (bulk.phase === 'printing') return void (bulk.stop = true); // (the label being printed finishes)
  bulkDlg.close();
});
$('#bulkGo')?.addEventListener('click', async () => {
  $('#bulkErr').textContent = '';
  if (bulk.phase === 'ready') {
    Object.assign(bulk, { phase: 'printing', done: new Set(), stop: false });
    paintBulk();
    try {
      bulk.route = await printOrderLabels(bulk.orders, api, (o) => {
        bulk.done.add(o.orderId);
        bulk.printed += 1;
        o.labelPrintedAt = new Date().toISOString();
        api(`/api/admin/orders/${encodeURIComponent(o.orderId)}/label-printed`, { method: 'POST' }).catch(() => {});
        paintBulk();
        return !bulk.stop;
      });
    } catch (err) {
      $('#bulkErr').textContent = `${err.message}${bulk.done.size ? ` ${bulk.done.size} of ${bulk.orders.length} printed before that.` : ''}`;
    }
    // what is left can be tried again; with everything printed (or the run stopped), on to packing
    const left = bulk.orders.filter((o) => !bulk.done.has(o.orderId));
    if (left.length && !bulk.stop && $('#bulkErr').textContent) Object.assign(bulk, { orders: left, phase: 'ready', done: new Set() });
    else Object.assign(bulk, { orders: bulk.orders.filter((o) => bulk.done.has(o.orderId)), phase: 'ask', done: new Set() });
    if (!bulk.orders.length) return void bulkDlg.close();
    return paintBulk();
  }
  if (bulk.phase === 'ask') {
    const toPack = bulk.orders.filter((o) => o.stage === 'accepted');
    Object.assign(bulk, { phase: 'packing', done: new Set() });
    paintBulk();
    try {
      for (const o of toPack) {
        await api(`/api/admin/orders/${encodeURIComponent(o.orderId)}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: 'packed' }) });
        o.stage = 'packed';
        bulk.done.add(o.orderId);
        paintBulk();
      }
      bulkDlg.close();
      toast(`${plural(toPack.length, 'order')} marked as packed`, 'Each customer has been sent the usual update.', '✓');
      picked.clear();
    } catch (err) {
      $('#bulkErr').textContent = `${err.message}${bulk.done.size ? ` ${bulk.done.size} marked before that.` : ''}`;
      Object.assign(bulk, { phase: 'ask', done: new Set() });
      paintBulk();
    }
    await loadAll();
  }
});

/* ---------- stock: cards, passports, badges and packing boxes (a kit is one of each), typed in Settings, taken off as orders are packed ---------- */
const STOCK_ITEMS = [
  ['cards', 'Cards', '<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10.5h18M7 15h4" />'],
  ['passports', 'Passports', '<rect x="5" y="3" width="14" height="18" rx="2" /><circle cx="12" cy="10" r="3" /><path d="M9 17h6" />'],
  ['badges', 'Badges', '<circle cx="12" cy="9" r="5" /><path d="m9 13.5-1.500 7L12 18l4.500 2.500-1.500-7" />'],
  ['boxes', 'Boxes', '<path d="M2 4h20v4H2z" /><path d="M4 8v11a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V8M10 12h4" />'], // the packing box a kit is sent in
];
const STOCK_STATE = { ok: 'In stock', low: 'Low', out: 'Out of stock', none: 'Not counted' };
let stock = { tracked: false, kits: null, low: 10, items: {}, lowItems: [], log: [], logMore: false, lastCount: null };
let stockLogN = 8; // the lines of the log shown
async function loadStock() {
  stock = await api(`/api/admin/stock?log=${stockLogN}`);
  paintStock();
}
const stockName = (k) => STOCK_ITEMS.find((i) => i[0] === k)?.[1].toLowerCase() || k;
const dayOnly = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
function paintStock() {
  const { items, low, lowItems } = stock;
  const lowText = lowItems.map((k) => `${nf(items[k])} ${stockName(k)}`).join(', ');
  // the warning on the Overview
  $('#stockAlert').hidden = !lowItems.length;
  $('#stockAlertText').textContent = lowItems.length ? `Low stock: ${lowText} left.` : '';
  // Settings
  const state = $('#stockState');
  state.textContent = !stock.tracked ? 'Not counted yet' : lowItems.length ? `Low: ${lowText} left` : `Enough for ${plural(stock.kits, 'kit')}`;
  state.dataset.state = !stock.tracked ? '' : lowItems.length ? 'off' : 'ok';
  if (!$('#stockForm').contains(document.activeElement)) {
    document.querySelectorAll('#stockForm [data-stock]').forEach((el) => (el.value = items[el.dataset.stock] ?? ''));
    $('#stockLow').value = low;
  }
  // the Overview: the four parts, then the log
  const sum = $('#stkSum');
  sum.textContent = stock.tracked ? `Enough for ${plural(stock.kits, 'kit')}` : 'Not counted yet';
  sum.dataset.state = !stock.tracked ? 'none' : !stock.kits ? 'out' : lowItems.length ? 'low' : 'ok';
  const last = stock.lastCount;
  $('#stkGrid').innerHTML = STOCK_ITEMS.map(([k, label, icon]) => {
    const v = items[k];
    const base = last?.left?.[k];
    const st = v == null ? 'none' : v === 0 ? 'out' : v <= low ? 'low' : 'ok';
    const pct = v == null ? 0 : base > 0 ? Math.min(100, Math.round((v / base) * 100)) : v ? 100 : 0;
    const note = v == null ? 'Add the count in Settings to keep track.' : base != null ? `${nf(base)} at the last count (${dayOnly(last.at)}) · ${nf(Math.max(0, base - v))} sent since` : `Warns at ${nf(low)}`;
    return `<article class="ad-stk-card is-${st}">
      <header><span class="ad-an-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></span><span class="ad-an-label">${label}</span><span class="ad-stk-pill">${STOCK_STATE[st]}</span></header>
      <b class="ad-stk-val">${v == null ? '—' : nf(v)}<small>${v == null ? '' : 'left'}</small></b>
      <div class="ad-stk-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
      <p class="ad-stk-note">${esc(note)}</p>
    </article>`;
  }).join('');
  const cell = (e, k) => {
    const left = e.left?.[k];
    const ch = e.change?.[k];
    if (left == null) return '<td class="ad-stk-num">—</td>';
    return `<td class="ad-stk-num"><b>${nf(left)}</b>${ch ? `<small class="${ch < 0 ? 'is-down' : 'is-up'}">${ch < 0 ? '−' : '+'}${nf(Math.abs(ch))}</small>` : ''}</td>`;
  };
  const what = (e) => {
    if (e.kind === 'packed') return `<b>Order #${esc(e.orderId)} packed</b><small>${esc([e.name, plural(e.kits, 'kit')].filter(Boolean).join(' · '))}</small>`;
    const started = STOCK_ITEMS.every(([k]) => e.change?.[k] == null);
    return `<b>${started ? 'Count typed in' : 'Count corrected by hand'}</b><small>In Settings</small>`;
  };
  $('#stkLogRows').innerHTML = stock.log.length
    ? stock.log.map((e) => `<tr><td>${esc(fmt(e.at))}</td><td>${what(e)}</td>${STOCK_ITEMS.map(([k]) => cell(e, k)).join('')}</tr>`).join('')
    : `<tr><td colspan="${2 + STOCK_ITEMS.length}" class="ad-empty">Nothing yet. The log starts when you save the counts in Settings, then adds a line for every packed order.</td></tr>`;
  $('#stkLogMore').hidden = !stock.logMore;
}
$('#stkLogMore')?.addEventListener('click', () => {
  stockLogN = 40;
  loadStock().catch(() => {});
});
$('#stockForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#stockSave');
  $('#stockErr').textContent = '';
  btn.disabled = true;
  try {
    const body = { low: $('#stockLow').value.trim() };
    document.querySelectorAll('#stockForm [data-stock]').forEach((el) => (body[el.dataset.stock] = el.value.trim()));
    await api('/api/admin/stock', { method: 'PUT', body: JSON.stringify(body) });
    document.activeElement?.blur?.();
    await loadStock();
    toast('Stock saved', stock.tracked ? `Enough for ${plural(stock.kits, 'kit')} · warns at ${stock.low}` : 'The stock is not counted.', '✓');
  } catch (err) {
    $('#stockErr').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

/* ---------- returned: reason dialog ---------- */
const retDlg = $('#returnDlg');
let retFor = null;
function openReturn(id) {
  retFor = id;
  $('#retId').textContent = '#' + id;
  $('#retReason').value = '';
  $('#retErr').textContent = '';
  retDlg.showModal();
  setTimeout(() => $('#retReason').focus(), 30);
}
$('#retCancel').addEventListener('click', () => retDlg.close());
retDlg.addEventListener('click', (e) => e.target === retDlg && retDlg.close());
$('#returnForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const reason = $('#retReason').value.trim();
  if (reason.length < 3) {
    $('#retErr').textContent = 'Please enter the reason for the return.';
    $('#retReason').focus();
    return;
  }
  const btn = e.submitter || $('#returnForm button[type=submit]');
  btn.disabled = true;
  try {
    await api(`/api/admin/orders/${encodeURIComponent(retFor)}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: 'returned', reason }) });
    retDlg.close();
    await loadAll();
  } catch (err) {
    $('#retErr').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// swipe down at the top to refresh: reloads the orders when signed in, the page otherwise
initPullToRefresh({ onRefresh: async () => ($('#adApp').hidden ? location.reload() : loadAll()) });


/* ---------- Offer countdown (the Sheru Bhai Club Card tag on the site): on/off, per visitor or a fixed end ---------- */
const of = { saved: null, mode: 'visitor' };
const ofLocal = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const ofHoursText = (h) => (h % 24 === 0 && h >= 24 ? `${h / 24} day${h === 24 ? '' : 's'}` : `${h} hour${h === 1 ? '' : 's'}`);
function ofSetMode(m) {
  of.mode = m;
  document.querySelectorAll('#ofMode button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === m)));
  $('#ofHoursRow').hidden = m !== 'visitor';
  $('#ofDateRow').hidden = m !== 'date';
  $('#ofModeHelp').textContent = m === 'visitor'
    ? 'Each visitor\'s clock starts on their first visit and never restarts for them.'
    : 'One deadline for everyone. The offer disappears for all visitors at this time.';
  ofPreview();
}
function ofPreview() {
  const on = $('#ofOn').checked;
  const h = Number($('#ofHours').value);
  document.querySelectorAll('#ofPresets button').forEach((b) => b.setAttribute('aria-selected', String(Number(b.dataset.h) === h)));
  $('#ofModeRow').disabled = !on;
  $('#ofHoursRow').classList.toggle('is-off', !on);
  $('#ofDateRow').classList.toggle('is-off', !on);
  let t;
  if (!on) t = 'The offer is hidden on the site.';
  else if (of.mode === 'visitor') t = h > 0 ? `Visitors see "Offer ends in" counting down from ${ofHoursText(h)}.` : 'Enter how many hours each visitor gets.';
  else {
    const d = new Date($('#ofEnds').value);
    t = isNaN(d) ? 'Pick when the offer ends.' : `Everyone sees the same countdown, ending ${d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`;
  }
  $('#ofPreview').textContent = t;
}
function ofFill(o) {
  $('#ofOn').checked = !!o.on;
  $('#ofHours').value = o.hours ?? 4;
  $('#ofEnds').value = ofLocal(o.endsAt);
  ofSetMode(o.mode === 'date' ? 'date' : 'visitor');
  $('#ofMsg').textContent = '';
  ofRestartReset();
  $('#ofRestartInfo').textContent = o.restartedAt
    ? `Last restarted ${new Date(o.restartedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. Restart again to give every visitor the full time from now.`
    : 'Every visitor gets the full time again, starting now. Visitors whose time ran out see the offer again.';
}
// Restart for everyone: a second tap within 5 seconds confirms it
let ofRestartArm = 0;
function ofRestartReset() {
  clearTimeout(ofRestartArm);
  ofRestartArm = 0;
  const b = $('#ofRestart');
  if (b) { b.textContent = 'Restart for everyone'; b.classList.remove('is-armed'); }
}
$('#ofRestart')?.addEventListener('click', async () => {
  const b = $('#ofRestart');
  if (!ofRestartArm) {
    b.textContent = 'Tap again to restart';
    b.classList.add('is-armed');
    ofRestartArm = setTimeout(ofRestartReset, 5000);
    return;
  }
  clearTimeout(ofRestartArm);
  b.disabled = true;
  b.textContent = 'Restarting…';
  try {
    of.saved = await api('/api/admin/offer/restart', { method: 'POST' });
    ofFill(of.saved);
    $('#ofMsg').textContent = 'Restarted. Every visitor\'s countdown starts again from now (on their next page load).';
  } catch (err) {
    ofRestartReset();
    $('#ofMsg').textContent = err.message;
  } finally {
    b.disabled = false;
  }
});
async function loadOffer() {
  $('#ofMsg').textContent = 'Loading…';
  try {
    of.saved = await api('/api/admin/offer');
    ofFill(of.saved);
  } catch (e) {
    $('#ofMsg').textContent = e.message;
  }
}
$('#ofMode')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-mode]');
  if (b) ofSetMode(b.dataset.mode);
});
$('#ofPresets')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-h]');
  if (!b) return;
  $('#ofHours').value = b.dataset.h;
  ofPreview();
});
['#ofOn', '#ofHours', '#ofEnds'].forEach((s) => $(s)?.addEventListener('input', ofPreview));
$('#ofCancel')?.addEventListener('click', () => { if (of.saved) ofFill(of.saved); });
$('#ofForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = { on: $('#ofOn').checked, mode: of.mode, hours: Number($('#ofHours').value) };
  if (of.mode === 'date') {
    const d = new Date($('#ofEnds').value);
    body.endsAt = isNaN(d) ? '' : d.toISOString();
  }
  const btn = $('#ofSave');
  btn.disabled = true;
  $('#ofMsg').textContent = 'Saving…';
  try {
    of.saved = await api('/api/admin/offer', { method: 'PUT', body: JSON.stringify(body) });
    ofFill(of.saved);
    $('#ofMsg').textContent = 'Saved. The site uses it on the next page load.';
  } catch (err) {
    $('#ofMsg').textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});


/* ---------- Sheru Bhai Club Cards: name + photo given after payment → print the physical card ---------- */
const club = { status: 'new', rows: [] };
const clubEsc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clubDate = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
async function loadClubCards() {
  const list = $('#clubRows');
  try {
    const [rows, toPrint] = await Promise.all([
      api(`/api/admin/club-cards${club.status === 'all' ? '' : `?status=${club.status}`}`),
      club.status === 'new' ? null : api('/api/admin/club-cards?status=new'),
    ]);
    club.rows = rows;
    clubDriveSync();
    const n = (toPrint || rows).length;
    $('#clubCount').hidden = !n;
    $('#clubCount').textContent = n;
    if (!list) return;
    if (!rows.length) {
      list.innerHTML = `<li class="ad-empty">${club.status === 'new' ? 'No cards waiting to be printed.' : club.status === 'printed' ? 'No cards printed yet.' : 'No club cards yet. They appear here once a buyer adds their name and photo after paying.'}</li>`;
      return;
    }
    list.innerHTML = rows.map((c) => `<li class="ad-club-row${c.status === 'printed' ? ' is-printed' : ''}" data-id="${c.id}">
      <img class="ad-club-photo" src="/api/admin/club-cards/${c.id}/photo" alt="Photo of ${clubEsc(c.name)}" loading="lazy" width="96" height="148" />
      <div class="ad-club-main">
        <p class="ad-club-name">${clubEsc(c.name)}${c.of > 1 ? `<small>${clubEsc(c.who)} · card ${c.slot + 1} of ${c.of}</small>` : ''}</p>
        <p class="ad-club-meta"><b>${clubEsc(c.memberId)}</b><span>Member since ${clubEsc(c.since)}</span><span>Order <a href="#orders" data-view="orders" data-q="${clubEsc(c.orderId)}">${clubEsc(c.orderId)}</a></span></p>
        <p class="ad-club-to"><span>${clubEsc(c.customer.name)} · ${clubEsc(c.customer.phone)}</span><span>${clubEsc(c.customer.address)}</span></p>
        <p class="ad-club-when">Made ${clubDate(c.createdAt)}${c.printedAt ? ` · printed ${clubDate(c.printedAt)}` : ''}${c.drive ? ` · ${c.drive.saved ? (c.drive.url ? `<a href="${clubEsc(c.drive.url)}" target="_blank" rel="noopener">Saved in Drive ↗</a>` : 'Saved in Drive') : 'Not in Drive yet'}` : ''}</p>
      </div>
      <div class="ad-club-act">
        <button type="button" class="ad-btn" data-club="download">Download card</button>
        ${c.drive && !c.drive.saved ? '<button type="button" class="ad-btn" data-club="drive">Save to Drive</button>' : ''}
        <button type="button" class="ad-btn${c.status === 'printed' ? '' : ' ad-btn-primary'}" data-club="${c.status === 'printed' ? 'unprint' : 'print'}">${c.status === 'printed' ? 'Mark not printed' : 'Mark printed'}</button>
      </div>
    </li>`).join('');
  } catch (e) {
    if (list) list.innerHTML = `<li class="ad-empty">${clubEsc(e.message)}</li>`;
  }
}
// draw one card (as the buyer sees it) and save it in the Drive folder
async function clubToDrive(c) {
  const blob = await renderClubCard({ ...c, photo: `/api/admin/club-cards/${c.id}/photo?v=${encodeURIComponent(c.updatedAt || '')}` });
  const image = await new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.onerror = () => no(new Error('The card could not be prepared.'));
    fr.readAsDataURL(blob);
  });
  return api(`/api/admin/club-cards/${c.id}/drive`, { method: 'POST', body: JSON.stringify({ image }) });
}
/* Every card that is not in Drive yet is saved there on its own while the console is open: the cards made before Drive
   was set up, and any whose save from the buyer's own page did not go through. One at a time, oldest request first. */
const clubSync = { busy: false, timer: 0 };
async function clubDriveSync() {
  if (clubSync.busy) return;
  clubSync.busy = true;
  clearTimeout(clubSync.timer);
  let saved = 0;
  let later = false;
  let fails = 0;
  try {
    const rows = await api('/api/admin/club-cards?drive=pending');
    for (const c of rows) {
      if (!c.drive) break; // Drive is not set up on the server
      // just made or edited: the buyer's own page is saving it right now
      if (Date.now() - new Date(c.updatedAt || c.createdAt).getTime() < 90e3) { later = true; continue; }
      try {
        await clubToDrive(c);
        saved += 1;
        fails = 0;
      } catch {
        fails += 1;
        if (fails >= 3) { later = true; break; } // Drive is not answering: try again in a while
      }
    }
  } catch {}
  clubSync.busy = false;
  if (later) clubSync.timer = setTimeout(clubDriveSync, fails ? 10 * 60e3 : 100e3);
  if (saved) loadClubCards();
}
$('#clubTabs')?.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  club.status = b.dataset.status;
  $('#clubTabs').querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  $('#clubRows').innerHTML = '<li class="ad-empty">Loading…</li>';
  loadClubCards();
});
$('#clubRows')?.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-club]');
  if (!b) return;
  const c = club.rows.find((r) => r.id === b.closest('[data-id]').dataset.id);
  if (!c) return;
  const label = b.textContent;
  b.disabled = true;
  try {
    if (b.dataset.club === 'download') {
      b.textContent = 'Preparing…';
      // the same card the buyer sees, full size (1536 × 960) for printing
      const blob = await renderClubCard({ ...c, photo: `/api/admin/club-cards/${c.id}/photo` });
      const url = URL.createObjectURL(blob);
      const a = Object.assign(document.createElement('a'), { href: url, download: `club-card-${c.memberId.replace(/\s+/g, '-')}-${c.orderId}.jpg` });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } else if (b.dataset.club === 'drive') {
      // a card made before Drive was set up, or whose first save did not go through
      b.textContent = 'Saving to Drive…';
      await clubToDrive(c);
      await loadClubCards();
      return;
    } else {
      b.textContent = 'Saving…';
      await api(`/api/admin/club-cards/${c.id}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.club === 'print' ? 'printed' : 'new' }) });
      await loadClubCards();
      return;
    }
  } catch (err) {
    alert(err.message);
  }
  b.disabled = false;
  b.textContent = label;
});
