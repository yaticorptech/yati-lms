// The Sheru Bhai Club Card offer countdown, shared by the home page (main.js) and checkout (checkout.js).
// Its settings come from the admin panel (Admin → Offer, served at /api/offer):
//   on      — show the offer at all
//   mode    — 'visitor': every visitor gets `hours` from their first visit (kept in this browser, never restarts)
//             'date':    one deadline for everyone (`endsAt`)
//   restartedAt — set by Admin → Restart for everyone: clocks that began before it start again
// Until the settings arrive the offer shows as a loading placeholder; if the server can't be reached the default is used.
const DEFAULT = { on: true, mode: 'visitor', hours: 4, endsAt: null };
const START_KEY = 'x3GiftStart';
const OLD_KEY = 'x3GiftUntil'; // earlier versions stored the end of a fixed 4-hour window

let settings;
function loadSettings() {
  settings ||= fetch('/api/offer', { cache: 'no-store', signal: AbortSignal.timeout(6000) })
    .then((r) => (r.ok ? r.json() : DEFAULT))
    .catch(() => DEFAULT);
  return settings;
}

function visitorStart(restartedAt) {
  let start = 0;
  try {
    start = Number(localStorage.getItem(START_KEY)) || 0;
    // the admin restarted everyone's countdown after this visitor's clock began: it starts again now
    const restart = Date.parse(restartedAt || '');
    if (start && Number.isFinite(restart) && start < restart) {
      localStorage.removeItem(OLD_KEY);
      start = Date.now();
      localStorage.setItem(START_KEY, String(start));
    }
    if (!start) {
      const oldUntil = Number(localStorage.getItem(OLD_KEY)) || 0;
      start = oldUntil ? oldUntil - 4 * 3600e3 : Date.now();
      localStorage.setItem(START_KEY, String(start));
    }
  } catch {
    start = Date.now();
  }
  return start;
}

const pad = (n) => String(n).padStart(2, '0');
const fmt = (s) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor(s / 3600) % 24;
  const t = `${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  return d ? `${d}d ${h}:${t}` : `${Math.floor(s / 3600)}:${t}`;
};

/** shows `els` while the offer runs and writes the time left into `clocks`; hides `els` when it is off or over */
export async function runGiftCountdown(els, clocks) {
  if (!els.length) return;
  // while the settings load, the offer shows as a grey shimmering placeholder (html:not(.offer-ready) in the CSS)
  const o = { ...DEFAULT, ...(await loadSettings()) };
  const ready = () => document.documentElement.classList.add('offer-ready');
  const off = () => { els.forEach((el) => { el.hidden = true; }); ready(); };
  if (!o.on) return off();
  const until = o.mode === 'date' ? Date.parse(o.endsAt) : visitorStart(o.restartedAt) + Number(o.hours) * 3600e3;
  if (!Number.isFinite(until)) return off();
  let timer = 0;
  const tick = () => {
    const s = Math.floor((until - Date.now()) / 1000);
    if (s <= 0) {
      els.forEach((el) => { el.hidden = true; });
      clearInterval(timer);
      return;
    }
    const t = fmt(s);
    clocks.forEach((c) => { if (c.textContent !== t) c.textContent = t; });
    els.forEach((el) => { if (el.hidden) el.hidden = false; });
  };
  tick();
  ready();
  timer = setInterval(tick, 1000);
}
