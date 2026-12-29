import { initPullToRefresh } from './pull-refresh.js';
import { scrollToEl } from './motion.js';
// Order tracking page.
// Data comes from our server: GET /api/track?q=<order id or mobile> → { id, name, stage, city, state, pin, qty, total, dates:{stage:iso} }

const $ = (s) => document.querySelector(s);
const TRACK_API = process.env.APP_TRACK_API;
const STAGES = ['accepted', 'packed', 'dispatched', 'delivered'];
const LABEL = { accepted: 'Accepted', packed: 'Packed', dispatched: 'Dispatched', delivered: 'Delivered' };
const STATUS_TEXT = {
  accepted: 'Order accepted — we are preparing your kit.',
  packed: 'Packed and ready to leave.',
  dispatched: 'On the way to you.',
  delivered: 'Delivered. Enjoy your Yaticorp X3!',
};
// where the passport sits on the route for each stage
const AT = { accepted: 0.04, packed: 0.3, dispatched: 0.66, delivered: 1 };
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
$('#coYear').textContent = new Date().getFullYear();

const lookup = $('#trLookup');
const result = $('#trResult');
const msg = $('#trMsg');

function stageFromStatus(status = '') {
  const s = status.toLowerCase();
  return STAGES.slice().reverse().find((k) => s.includes(k)) || 'accepted';
}

const digits = (v) => String(v || '').replace(/\D/g, '');
const isPhone = (q) => /^(\+?91)?[6-9]\d{9}$/.test(q.replace(/[\s-]/g, ''));

// q = order ID (#X3-…) or a 10-digit mobile number — looked up on our server
async function findOrder(q) {
  const res = await fetch(`/api/track?q=${encodeURIComponent(q.replace(/^#/, ''))}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(res.statusText);
  return res.json();
}


/* ---------- route geometry ---------- */
const svg = $('.tr-map-svg');
const routeDone = $('#routeDone');
const passport = $('#trPassport');
const map = $('.tr-map');
const LEN = routeDone.getTotalLength();
routeDone.style.strokeDasharray = `${LEN} ${LEN}`;
routeDone.style.strokeDashoffset = LEN;
// stage dots
$('#stageDots').innerHTML = STAGES.slice(1, 3)
  .map((k) => {
    const pt = routeDone.getPointAtLength(LEN * AT[k]);
    return `<circle cx="${pt.x}" cy="${pt.y}" r="6" fill="#fff" stroke="rgba(14,38,64,.35)" stroke-width="2" data-dot="${k}" />`;
  })
  .join('');

let routeHold = null; // when set, the outbound route stays drawn to this fraction
const routeBack = $('#routeBack');
const routeBackBase = $('#routeBackBase');
let path = routeDone; // the road the truck is currently driving on
let pathLen = LEN;
let returning = false;
// viewBox point → pixel position inside the map
function toPx(x, y) {
  const box = svg.getBoundingClientRect();
  const mbox = map.getBoundingClientRect();
  const scale = Math.min(box.width / 800, box.height / 340); // xMidYMid meet
  return [box.left - mbox.left + (box.width - 800 * scale) / 2 + x * scale, box.top - mbox.top + (box.height - 340 * scale) / 2 + y * scale];
}
function placePassport(frac) {
  const pt = path.getPointAtLength(pathLen * frac);
  const ahead = path.getPointAtLength(Math.min(pathLen, pathLen * frac + 4));
  let angle = (Math.atan2(ahead.y - pt.y, ahead.x - pt.x) * 180) / Math.PI;
  if (returning) angle = angle > 0 ? angle - 180 : angle + 180; // truck is flipped to face left
  const [px, py] = toPx(pt.x, pt.y);
  passport.style.left = `${px}px`;
  passport.style.top = `${py}px`;
  const maxTilt = returning ? 12 : 25;
  passport.style.setProperty('--tilt', `${Math.max(-maxTilt, Math.min(maxTilt, angle * 0.4))}deg`);
  if (returning) {
    routeDone.style.strokeDashoffset = LEN * (1 - routeHold);
    routeBack.style.strokeDashoffset = pathLen * (1 - frac);
  } else {
    routeDone.style.strokeDashoffset = LEN * (1 - (routeHold ?? frac));
  }
  placeRetMark();
}
let retPoint = null;
function placeRetMark() {
  const m = $('#retMark');
  if (!retPoint || m.hidden) return;
  const [px, py] = toPx(retPoint.x, retPoint.y);
  m.style.left = `${px}px`;
  m.style.top = `${py}px`;
}

let current = 0;
let raf = null;
function travelTo(target) {
  cancelAnimationFrame(raf);
  if (reduce) {
    current = target;
    placePassport(current);
    return;
  }
  const from = current;
  const t0 = performance.now();
  const dur = 1400 + Math.abs(target - from) * 1800;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const step = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    current = from + (target - from) * ease(t);
    placePassport(current);
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}
window.addEventListener('resize', () => placePassport(current));

/* ---------- render ---------- */
const fmtDate = (iso) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function show(order) {
  const returned = order.stage === 'returned';
  // a returned order keeps the furthest step it reached on the timeline
  const reached = returned ? STAGES.filter((k) => order.dates?.[k]).pop() || 'accepted' : order.stage;
  const stage = STAGES.includes(reached) ? reached : 'accepted';
  const idx = STAGES.indexOf(stage);
  lookup.hidden = true;
  result.hidden = false;
  $('#rId').textContent = '#' + order.id;
  $('#rStatus').textContent = returned
    ? `Returned · ${order.returnReason || 'This order was returned.'}`
    : `${LABEL[stage]} · ${STATUS_TEXT[stage]}`;
  $('#rStatus').classList.toggle('is-returned', returned);
  map.classList.toggle('is-returned', returned);
  $('#rCity').textContent = order.city || 'Your city';
  $('#rName').textContent = order.name || '—';
  const first = String(order.name || '').trim().split(/\s+/)[0];
  $('#rHello').hidden = !first;
  $('#rHello').textContent = first ? `Hi ${first}, here's your order` : '';
  $('#rItem').textContent = order.item && order.item !== 'YaticorpX3' ? order.item : `Yaticorp X3 × ${order.qty || 1}`;
  $('#rTotal').textContent = inr(order.total || 600);
  $('#rAddr').textContent = [order.city, order.state, order.pin].filter(Boolean).join(', ') || '—';
  renderSteps(order, returned, idx);
  document.querySelectorAll('[data-dot]').forEach((c) => {
    const reached = STAGES.indexOf(c.dataset.dot) <= idx;
    c.setAttribute('fill', reached ? '#2350d8' : '#fff');
    c.setAttribute('stroke', reached ? '#fff' : 'rgba(14,38,64,.35)');
  });
  map.classList.toggle('is-delivered', stage === 'delivered' && !returned);
  $('#fromLabel').textContent = returned ? 'Returned to' : 'From';
  cancelAnimationFrame(raf);
  if (returned) {
    // a separate return road from where it got to, back to Yaticorp X3
    routeHold = AT[stage];
    retPoint = routeDone.getPointAtLength(LEN * routeHold);
    const o = routeDone.getPointAtLength(0);
    const sx = retPoint.x;
    const sy = retPoint.y;
    const d = `M ${sx} ${sy} C ${sx - 40} ${Math.min(330, sy + 150)}, ${o.x + 260} 330, ${o.x} ${o.y}`;
    routeBack.setAttribute('d', d);
    routeBackBase.setAttribute('d', d);
    path = routeBack;
    pathLen = routeBack.getTotalLength();
    routeBack.style.strokeDasharray = `${pathLen} ${pathLen}`;
    returning = true;
    $('#retMark').hidden = false;
    $('#retCity').textContent = order.city || 'customer';
    current = 0;
    placePassport(0);
    setTimeout(() => travelTo(1), 450);
  } else {
    routeBack.setAttribute('d', '');
    routeBackBase.setAttribute('d', '');
    path = routeDone;
    pathLen = LEN;
    returning = false;
    retPoint = null;
    $('#retMark').hidden = true;
    routeHold = null;
    current = 0;
    placePassport(0);
    setTimeout(() => travelTo(AT[stage]), 250);
  }
  document.title = `Order ${order.id} — ${returned ? 'Returned' : LABEL[stage]} · Yaticorp X3`;
  showReview(order, !returned && order.stage === 'delivered');
}

/* ---------- review the kit (delivered orders only) ---------- */
const rvForm = $('#trReview');
const rvMsg = $('#rvMsg');
const WORDS = ['Tap a star', 'Bad', 'Poor', 'Okay', 'Good', 'Excellent'];
let rvOrder = null;
function showReview(order, can) {
  rvOrder = can ? order.id : null;
  rvForm.hidden = !can;
  $('#trReviewDone').hidden = true;
  if (!can) return;
  const q = $('#tQuery').value.trim();
  if (isPhone(q) && !$('#rvPhone').value) $('#rvPhone').value = digits(q).slice(-10);
}
rvForm.addEventListener('change', (e) => {
  if (e.target.name === 'rvRating') $('#rvWord').textContent = WORDS[Number(e.target.value)];
});
$('#rvText').addEventListener('input', (e) => ($('#rvCount').textContent = `${e.target.value.length} / 600`));
rvForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const rating = Number(rvForm.querySelector('input[name="rvRating"]:checked')?.value || 0);
  const text = $('#rvText').value.trim();
  const phone = digits($('#rvPhone').value).slice(-10);
  rvMsg.className = 'co-msg is-error';
  if (!rating) return (rvMsg.textContent = 'Choose a star rating.'), $('#rvS5').focus();
  if (text.length < 10) return (rvMsg.textContent = 'Write a few words about the kit (at least 10 characters).'), $('#rvText').focus();
  if (!/^[6-9]\d{9}$/.test(phone)) return (rvMsg.textContent = 'Enter the 10-digit mobile number used for this order.'), $('#rvPhone').focus();
  const btn = $('#rvSend');
  btn.disabled = true;
  rvMsg.className = 'co-msg';
  rvMsg.textContent = 'Sending…';
  try {
    const r = await fetch('/api/kit-reviews', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: rvOrder, phone, rating, text }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Could not send your review. Please try again.');
    rvForm.hidden = true;
    rvMsg.textContent = '';
    $('#trReviewDone').hidden = false;
    scrollToEl($('#trReviewDone'), { center: true });
  } catch (err) {
    rvMsg.className = 'co-msg is-error';
    rvMsg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

$('#trForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('#tQuery').value.trim().replace(/^#/, '');
  msg.className = 'co-msg is-error';
  if (!q) {
    msg.textContent = 'Enter your order ID or mobile number.';
    $('#tQuery').focus();
    return;
  }
  if (!isPhone(q) && !/^[a-z][a-z0-9]{1,3}(-?[a-z0-9]{2,}){1,4}$/i.test(q)) {
    msg.textContent = 'That doesn’t look like an order ID (e.g. X3-26-1001) or a 10-digit mobile number.';
    $('#tQuery').focus();
    return;
  }
  msg.className = 'co-msg';
  msg.textContent = 'Searching…';
  try {
    const order = await findOrder(q);
    if (!order) {
      msg.className = 'co-msg is-error';
      msg.textContent = isPhone(q)
        ? 'No orders found for that mobile number.'
        : 'No order found with that ID. Check the number on your confirmation.';
      return;
    }
    msg.textContent = '';
    history.replaceState(null, '', `?q=${encodeURIComponent(q)}`);
    show(order);
  } catch {
    msg.className = 'co-msg is-error';
    msg.textContent = 'Tracking is unavailable right now. Please try again shortly.';
  }
});

// arriving with ?q=… (or ?order=…) from the checkout confirmation
{
  const p = new URLSearchParams(location.search);
  const q = p.get('q') || p.get('order');
  if (q) {
    $('#tQuery').value = q;
    $('#trForm').requestSubmit();
  }
}

/* ---------- timeline steps ---------- */
const STEP_ICON = { accepted: 't-accept', packed: 't-pack', dispatched: 't-truck', delivered: 't-home', returned: 't-return' };
function renderSteps(order, returned, idx) {
  // normal: the 4 delivery steps. returned: the steps that actually happened, then "Returned".
  const keys = returned ? [...STAGES.filter((k) => order.dates?.[k]), 'returned'] : STAGES;
  const list = $('#trStages');
  list.style.setProperty('--n', keys.length);
  list.classList.toggle('is-returned', returned);
  list.innerHTML = keys
    .map((k, i) => {
      const d = order.dates?.[k];
      let cls = '';
      let when = d ? fmtDate(d) : 'Pending';
      if (returned) cls = k === 'returned' ? 'is-returned' : 'is-done';
      else if (i < idx) cls = 'is-done';
      else if (i === idx) {
        cls = 'is-now';
        if (!d) when = 'In progress';
      }
      return `<li data-k="${k}" class="${cls}"><span class="tr-ic"><svg><use href="#${STEP_ICON[k]}" /></svg></span><b>${k === 'returned' ? 'Returned' : LABEL[k]}</b><small data-date>${when}</small></li>`;
    })
    .join('');
}

// swipe down at the top of the page to refresh the order status (touch screens)
initPullToRefresh();
