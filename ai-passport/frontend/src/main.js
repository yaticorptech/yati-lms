import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { linkGlide } from './smooth-scroll.js';
import { createPassport, pageUrl } from './passport.js';
import { qrSvg } from './qr.js';
import { initPullToRefresh } from './pull-refresh.js';
import { initCurrency, paintPrices, loadCurrency, money, isForeign } from './currency.js';
import { loadOffers, rankOffers, payTitle, payNeed, payIcon, esc as escOffer } from './coupon-offers.js';
import { runGiftCountdown } from './offer.js';
import { affordability } from './affordability.js';
import { initOffscreenPause } from './offscreen.js';

gsap.registerPlugin(ScrollTrigger);

// Next.js starts this script after the page is on screen, which can be after the window's "load" event —
// run load handlers right away in that case instead of waiting for an event that already happened.
const afterLoad = (fn) => (document.readyState === 'complete' ? setTimeout(fn, 0) : window.addEventListener('load', fn, { once: true }));

// visitors outside India see the price in their own currency (the charge stays in rupees) — see currency.js
initCurrency();
initOffscreenPause();

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad3 = (n) => String(n).padStart(3, '0');

// A refresh always starts at the hero (the browser would otherwise restore the old scroll position,
// which lands mid-page or at the footer once the page height settles). Section links like /#pricing
// still work — they're handled further down.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
// ScrollTrigger remembers the browser's setting from the moment it was registered ("auto") and puts it back
// after every refresh — which silently undid the line above, so a reload returned to the old scroll position
// (often the pricing section). Telling ScrollTrigger itself keeps it on "manual".
ScrollTrigger.clearScrollMemory('manual');
// ...but never against the visitor: one who has already started scrolling (scroll-start.js, in <head>, notes it)
// is left where they are, so they are not pulled back to the top when the page finishes loading.
if (!location.hash && !window.__userScrolled) {
  window.scrollTo(0, 0);
  afterLoad(() => {
    if (window.__userScrolled) return;
    window.scrollTo(0, 0);
    lenis?.scrollTo(0, { immediate: true, force: true }); // keep the smooth-scroll position in sync
  });
}

/* ---------- Smooth scroll ---------- */
let lenis = null;
const touchFlick = () => true; // let Lenis carry touch gestures through after the section-specific handlers
let viewerOpen = false; // 3D object viewer dialog
let whoCtl = null; // "Who it's for" map: no longer captures scroll gestures (kept so the dispatch code below stays inert)
let openViewer = () => {};
// Phones: the address bar showing/hiding resizes the viewport on every scroll direction change. Without this,
// ScrollTrigger re-measures the whole page each time, which is the stutter/jump felt while scrolling on mobile.
ScrollTrigger.config({ ignoreMobileResize: true });
if (!reduce) {
  // Wheel and trackpad glide smoothly (lerp: higher = follows the wheel more closely, lower = floatier).
  lenis = new Lenis({
    lerp: 0.1,
    smoothWheel: true,
    wheelMultiplier: 1,
    touchMultiplier: 1,
    // Phones scroll natively (the browser's own momentum, in step with the address bar). Eased touch (syncTouch)
    // re-drew the page from JavaScript on every frame, which glitched and jumped on phones when scrolling up and
    // down, and made fast flicks crawl. Section gates still see touch gestures: Lenis runs virtualScroll first.
    syncTouch: false,
    allowNestedScroll: true, // sideways rows and inner scroll areas keep their own scrolling
    prevent: (node) => node.nodeName === 'DIALOG', // pop-ups scroll on their own
    virtualScroll: (d) => onVirtualScroll(d),
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
// `programmatic` is true while we scroll on the visitor's behalf (menu links, chapter rail),
// so the "scroll up → back to home" rule below doesn't fight those jumps.
let programmatic = false;
let progTimer = null;
const scrollToY = (y) => {
  programmatic = true;
  clearTimeout(progTimer);
  progTimer = setTimeout(() => (programmatic = false), 2600);
  if (lenis) {
    lenis.scrollTo(y, {
      ...linkGlide(y - window.scrollY), // gentle start and finish, longer for longer trips (smooth-scroll.js)
      onComplete: () => {
        clearTimeout(progTimer);
        programmatic = false;
      },
    });
  } else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
};
/** Glide an element to the top of the screen (its CSS scroll-margin is kept), through the same smooth scroll. */
const glideTo = (el) => {
  if (!el) return;
  if (lenis) lenis.scrollTo(el, linkGlide(el.getBoundingClientRect().top));
  else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
};


/* ---------- Nav ---------- */
const nav = $('#nav');
const menuBtn = $('#menuBtn');
const navLinks = $('#navLinks');
const setMenu = (open) => {
  if (open === navLinks.classList.contains('is-open')) return;
  menuBtn.setAttribute('aria-expanded', String(open));
  menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  navLinks.classList.toggle('is-open', open);
  document.documentElement.classList.toggle('menu-open', open);
  if (lenis) open ? lenis.stop() : lenis.start();
};
menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !navLinks.classList.contains('is-open')) return;
  setMenu(false);
  menuBtn.focus({ preventScroll: true });
});
document.addEventListener('pointerdown', (e) => {
  if (!nav.contains(e.target)) setMenu(false);
});
nav.addEventListener('focusout', (e) => {
  if (e.relatedTarget && !nav.contains(e.relatedTarget)) setMenu(false);
});
window.matchMedia('(max-width: 999px)').addEventListener('change', () => setMenu(false));
window.addEventListener('pageshow', () => setMenu(false));
const navDesk = $('#navDesk'); // desktop header (the original design); #nav is the phone/tablet header
const onScroll = () => {
  nav.classList.toggle('is-scrolled', window.scrollY > 40);
  navDesk?.classList.toggle('is-scrolled', window.scrollY > 40);
};
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Highlight the navigation link for the section currently on screen.
{
  const links = $$('.site-sections a[href^="#"], .nav-desk .nav-pill a[href^="#"]');
  const pairs = links.map((l) => [l, $(l.getAttribute('href'))]).filter(([, el]) => el);
  let cur = links[0];
  let queued = false;
  const spy = () => {
    queued = false;
    const line = window.innerHeight * 0.4;
    let on = links[0];
    let best = -Infinity;
    pairs.forEach(([l, el]) => {
      const top = el.getBoundingClientRect().top;
      if (top <= line && top > best) {
        best = top;
        on = l;
      }
    });
    if (on === cur) return;
    cur = on;
    links.forEach((l) => {
      l.classList.toggle('is-current', l === on);
      if (l === on) l.setAttribute('aria-current', 'location');
      else l.removeAttribute('aria-current');
    });
  };
  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(spy);
  }, { passive: true });
  spy();
}

$$('a[href^="#"]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href');
    if (a.hasAttribute('data-track') || a.hasAttribute('data-kit')) return; // handled by dialogs
    const el = id.length > 1 && $(id);
    if (!el) return;
    e.preventDefault();
    const fromMenu = navLinks.contains(a) || !!navDesk?.contains(a);
    setMenu(false);
    if (fromMenu) {
      const heading = $('h1, h2', el) || el;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    if (id === '#journey') {
      // Home: reset the passport to its home view, then go to the top
      journeyCtl?.reset();
      scrollToY(0);
      return;
    }
    scrollToY(el.getBoundingClientRect().top + window.scrollY - (fromMenu ? (navDesk?.offsetHeight || nav.offsetHeight) : 0));
  })
);

// Arriving with a section hash (e.g. "Back" on checkout links to /#pricing): scroll there, then
// tidy the address bar so it just shows the site URL. (#track is handled by the Track-order dialog.)
if (location.hash && location.hash !== '#track') {
  let target = null;
  try {
    target = document.querySelector(location.hash);
  } catch {
    target = null;
  }
  history.replaceState(null, '', location.pathname + location.search);
  if (target) {
    const go = () => scrollToY(target.getBoundingClientRect().top + window.scrollY);
    if (document.readyState === 'complete') setTimeout(go, 50);
    else window.addEventListener('load', go, { once: true });
  }
}

/* ---------- Passport journey ---------- */
const TOTAL = 14.5;
// Contiguous caption windows: one card is always on screen. `at` = where the scene is settled (rail jumps there).
const CHAPTERS = {
  cover: { in: 0.9, out: 3.0, at: 1.8 },
  intro: { in: 3.0, out: 6.3, at: 4.7 },
  holder: { in: 6.3, out: 10.0, at: 9.9 },
  verify: { in: 10.0, out: 12.2, at: 11.75 },
  closed: { in: 12.2, out: null, at: 14.1 },
};
let journeyST = null;
let journeyCtl = null; // chapter player (set up in buildJourney)

function jumpTo(name) {
  if (!CHAPTERS[name]) return;
  if (journeyCtl) journeyCtl.goToChapter(name);
  else if (journeyST) scrollToY(journeyST.start + (CHAPTERS[name].at / TOTAL) * (journeyST.end - journeyST.start));
}
$$('[data-jump]').forEach((b) => b.addEventListener('click', () => jumpTo(b.dataset.jump)));

// Verification chapter: a phone rises, scans the QR on page 36 and the wallet is credited ₹1.5 lakh.
const scanPhone = $('#scanPhone');
const scanBal = $('#scanPhoneBal');
$('#scanPhoneQr').innerHTML = qrSvg();
let phoneOn = false;
// until when the scan → wallet animation is still playing (the book waits for it before moving on)
let phoneDoneAt = 0;
const PHONE_TOTAL_MS = 7900;
let phoneTimers = [];
let phoneRaf = 0;
function phoneStep(cls, at) {
  phoneTimers.push(setTimeout(() => scanPhone.classList.add(cls), at));
}
function countUp(to, ms) {
  const t0 = performance.now();
  const run = (now) => {
    const p = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - p, 3);
    scanBal.textContent = Math.round(to * e).toLocaleString('en-IN');
    if (p < 1) phoneRaf = requestAnimationFrame(run);
  };
  phoneRaf = requestAnimationFrame(run);
}
// on phones the chapter card sits at the bottom: keep the phone just above it
const verifyCard = $('.chap[data-chap="verify"]');
function fitScanPhone() {
  const box = verifyCard.offsetParent;
  if (!box) return;
  // distance from the stage's bottom edge to the card's top edge, plus a gap
  const cardTopFromBottom = box.clientHeight - verifyCard.offsetTop;
  scanPhone.style.setProperty('--sp-bottom', `${Math.round(cardTopFromBottom + 14)}px`);
}
window.addEventListener('resize', fitScanPhone, { passive: true });
// Line the phone's viewfinder up with the QR on printed page 36 (PDF p38) of the 3D book.
let passportApi = null;
const finder = scanPhone.querySelector('.sp-finder');
function aimScanPhone() {
  const q = passportApi?.pageToScreen(38, 600, 760);
  const box = scanPhone.offsetParent;
  if (!q || !box) return;
  const b = box.getBoundingClientRect();
  // viewfinder centre inside the phone (layout offsets, unaffected by transforms)
  let fx = finder.offsetWidth / 2;
  let fy = finder.offsetHeight / 2;
  for (let el = finder; el && el !== scanPhone; el = el.offsetParent) {
    fx += el.offsetLeft;
    fy += el.offsetTop;
  }
  let dx = q.x - b.left - (scanPhone.offsetLeft + fx);
  let dy = q.y - b.top - (scanPhone.offsetTop + fy);
  // keep the phone on screen and below the nav bar
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 64;
  dx = Math.max(dx, 8 - scanPhone.offsetLeft);
  dy = Math.max(dy, navH + 8 - scanPhone.offsetTop);
  scanPhone.style.setProperty('--scan-dx', `${Math.round(dx)}px`);
  scanPhone.style.setProperty('--scan-dy', `${Math.round(dy)}px`);
}
window.addEventListener('resize', () => phoneOn && !scanPhone.classList.contains('is-wallet') && aimScanPhone(), { passive: true });
function scanPhoneFor(active) {
  const want = active === 'verify';
  if (want === phoneOn) return;
  if (want) fitScanPhone();
  phoneOn = want;
  phoneTimers.forEach(clearTimeout);
  phoneTimers = [];
  cancelAnimationFrame(phoneRaf);
  if (!want) {
    phoneDoneAt = 0;
    scanPhone.classList.remove('is-in', 'is-scanning', 'is-found', 'is-wallet', 'is-credited');
    return;
  }
  phoneDoneAt = reduce ? 0 : performance.now() + PHONE_TOTAL_MS;
  scanBal.textContent = '0';
  if (reduce) {
    scanPhone.classList.add('is-in', 'is-found', 'is-wallet', 'is-credited');
    scanBal.textContent = (150000).toLocaleString('en-IN');
    return;
  }
  // wait for the pages to riffle to the QR, then: rise → scan → found → wallet → credited
  aimScanPhone();
  phoneTimers.push(
    setTimeout(() => {
      aimScanPhone(); // book has settled on the verification spread
      scanPhone.classList.add('is-in');
    }, 1500)
  );
  phoneStep('is-scanning', 2500);
  phoneStep('is-found', 4300);
  phoneStep('is-wallet', 5300);
  phoneTimers.push(
    setTimeout(() => {
      scanPhone.classList.add('is-credited');
      countUp(150000, 1500);
    }, 6100)
  );
}

const railBtns = $$('.rail button');
const railFill = $('#railFill');
const mobileFill = $('#mobileFill');
function updateRail(p) {
  const t = p * TOTAL;
  let active = null;
  for (const [name, c] of Object.entries(CHAPTERS)) if (t >= c.in) active = name;
  railBtns.forEach((b) => {
    const on = b.dataset.jump === active;
    b.classList.toggle('is-active', on);
    if (on) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
  scanPhoneFor(active);
  railFill.style.height = `${p * 100}%`;
  mobileFill.style.width = `${p * 100}%`;
}

const POSES = {
  desktop: {
    hero: { x: 1.3, y: 0.02, rx: -0.22, ry: -0.5, rz: -0.08, zoom: 1.55, camX: 0, camY: 0 },
    front: { x: 0.5, y: 0, rx: -0.04, ry: -0.16, rz: 0, zoom: 1.12, tilt: 0.6 },
    spread: { x: 0.42, y: 0, rx: 0, ry: 0, rz: 0, zoom: 1.32, camX: 0, camY: 0, tilt: 0.2 },
    holder: { camX: -0.2, zoom: 0.9, rx: 0, ry: 0 },
    trace: { camX: 1.03, camY: 0.47, zoom: 0.5, rx: 0, ry: 0, tilt: 0.08 },
    verify: { x: 0.42, rx: -0.03, ry: 0, zoom: 1.32, camX: 0 },
    closed: { x: 0.62, y: 0, rx: -0.14, ry: -0.42, rz: -0.06, zoom: 1.12, camX: 0, camY: 0, tilt: 1 },
  },
  mobile: {
    hero: { x: 0, y: 0, rx: -0.22, ry: -0.5, rz: -0.08, zoom: 1.12, camX: 0, camY: -0.75 },
    front: { x: 0, y: 0, rx: -0.05, ry: -0.15, rz: 0, zoom: 0.8, camY: -0.9 },
    spread: { x: 0, y: 0, rx: 0, ry: 0, rz: 0, zoom: 1.04, camX: 0, camY: -1.05, tilt: 0.2 },
    holder: { camX: -0.62, zoom: 0.74, camY: -0.62, rx: 0, ry: 0 },
    trace: { camX: 0.72, camY: 0.4, zoom: 0.47, rx: 0, ry: 0, tilt: 0.08 },
    verify: { x: 0, rx: 0, ry: 0, zoom: 1.04, camX: 0, camY: -1.05 },
    closed: { x: 0, y: 0, rx: -0.14, ry: -0.38, rz: -0.06, zoom: 0.86, camX: 0, camY: -0.8, tilt: 1 },
  },
};

function buildJourney(pp) {
  const S = pp.state;
  const mm = gsap.matchMedia();
  mm.add({ desktop: '(min-width: 900px), (orientation: landscape)', mobile: '(max-width: 899.98px) and (orientation: portrait)' }, (ctx) => {
    const P = ctx.conditions.desktop ? POSES.desktop : POSES.mobile;
    Object.assign(S, { cover: 0, flips: 0, close: 0, write: 0, fill: 0, bfill: 0, badge: 0, scan: 0, scanY: 1, float: 1, tilt: 0, spin: 0, sway: 1 }, P.hero);

    // The timeline is driven by hand (not scrubbed directly) so scrolling UP never rewinds the pages:
    // the book swings shut once, settles in the home pose and the page keeps scrolling normally.
    const tl = gsap.timeline({ defaults: { ease: 'none' }, paused: true });

    const chap = (name) => {
      const { in: inAt, out: outAt } = CHAPTERS[name];
      const el = $(`.chap[data-chap="${name}"]`);
      // previous card leaves in the last 0.25 before `in`; this one arrives right after
      tl.fromTo(el, { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out' }, inAt);
      if (outAt) tl.to(el, { autoAlpha: 0, y: -18, duration: 0.25, ease: 'power2.in' }, outAt - 0.25);
    };
    const io = 'power2.inOut';

    // 01 cover
    tl.to('.hx', { autoAlpha: 0, duration: 0.6 }, 0)
      .to('.scroll-cue', { autoAlpha: 0, duration: 0.3 }, 0)
      .fromTo('.rail', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 }, 0.8)
      .to(S, { ...P.front, float: 0.6, sway: 0, duration: 1.6, ease: 'power1.inOut' }, 0);
    chap('cover');

    // 02 open → introduction | title page
    tl.to(S, { cover: 1, duration: 2, ease: io }, 2.3).to(S, { ...P.spread, float: 0.12, duration: 2, ease: io }, 2.3);
    chap('intro');

    // 03 holder details (p4): dummy details get written in, then the verification scan
    tl.to(S, { flips: 1, duration: 1.2, ease: io }, 6.0)
      .to(S, { ...P.holder, duration: 1.2, ease: io }, 6.3)
      .to(S, { fill: 1, duration: 1.7, ease: 'none' }, 7.2)
      .to(S, { scan: 1, duration: 0.25 }, 8.9)
      .fromTo(S, { scanY: 1 }, { scanY: -1, duration: 0.9, ease: 'power1.inOut', immediateRender: false }, 8.9)
      .to(S, { scan: 0, duration: 0.25 }, 9.6);
    chap('holder');

    // 04 verification & caution: riffle straight from the holder page to the verification page
    tl.to(S, { ...P.spread, duration: 0.9, ease: io }, 9.8)
      .to(S, { flips: 18, duration: 1.6, ease: 'power1.inOut' }, 9.9)
      .to(S, { ...P.verify, duration: 1.1, ease: io }, 10.6);
    chap('verify');

    // 05 close the book
    tl.to(S, { close: 1, duration: 1.6, ease: io }, 11.9).to(S, { ...P.closed, float: 1, duration: 1.8, ease: io }, 12.3);
    chap('closed');
    tl.to({}, { duration: 0.4 }, TOTAL - 0.4);
    // Render every tween once so each records its start value from the clean home state. Otherwise a
    // tween first reached after goHome() (which sets close: 1) would record close = 1 and keep the book shut.
    tl.progress(1).progress(0);

    // ---- Chapter player: one gesture = one chapter, played at its natural speed (never skipped) ----
    const stage = $('.stage');
    // one stop per feature: cover · open · holder page · details written · scan · zoom to row 001 · traced ·
    // bronze page · badge no. + date · sticker · riffle to diamond · verification · closed
    // one stop per chapter, each played in full: cover · introduction · holder details · record & attest ·
    // bronze milestone · diamond · verification · closed
    const STOP_T = [1.8, 4.7, 9.9, 11.75, 14.1];
    const LAST = STOP_T.length - 1;
    let st = null; // ScrollTrigger (assigned below; its first onUpdate can fire during creation)
    let ci = -1; // -1 = home view, 0..LAST = chapters
    let busy = false;
    let homeTween = null;
    const yAt = (t) => st.start + (t / TOTAL) * (st.end - st.start);
    const idxFor = (t) => {
      let k = -1;
      STOP_T.forEach((s, i) => t >= s - 0.05 && (k = i));
      return k;
    };
    const moveScroll = (y, dur) => {
      programmatic = true;
      const done = () => setTimeout(() => (programmatic = false), 60);
      if (lenis) lenis.scrollTo(y, { duration: Math.max(0.01, dur), immediate: !dur, force: true, easing: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), onComplete: done });
      else {
        window.scrollTo(0, y);
        done();
      }
      // safety: never leave `programmatic` on
      setTimeout(() => (programmatic = false), dur * 1000 + 400);
    };
    let busyWatch = null;
    const markBusy = (secs) => {
      busy = true;
      clearTimeout(busyWatch);
      busyWatch = setTimeout(() => {
        busy = false;
        programmatic = false;
      }, secs * 1000 + 1500);
    };
    function goTo(i) {
      i = Math.max(-1, Math.min(LAST, i));
      if (busy || i === ci) return;
      if (i === -1) return goHome();
      stage.classList.remove('is-back');
      homeTween?.kill();
      const to = STOP_T[i];
      const dist = Math.abs(to - tl.time());
      const dur = reduce ? 0.01 : Math.min(4.6, Math.max(2, dist * 0.9)); // slow, readable pace — every feature visible
      markBusy(dur + 1);
      ci = i;
      tl.tweenTo(to, { duration: dur, ease: 'power1.inOut', overwrite: true, onComplete: () => finish() });
      moveScroll(yAt(to), dur);
    }
    function goHome(stay = false) {
      markBusy(1.2);
      ci = -1;
      gsap.killTweensOf(tl);
      stage.classList.add('is-back');
      homeTween = gsap.to(S, { ...P.hero, close: 1, scan: 0, float: 1, tilt: 0, sway: 1, duration: reduce ? 0.01 : 0.85, ease: 'power2.inOut' });
      if (!stay) moveScroll(st.start, reduce ? 0 : 1.0);
      gsap.delayedCall(reduce ? 0.05 : 1.05, () => {
        homeTween?.kill();
        tl.progress(0);
        S.close = 0;
        stage.classList.remove('is-back');
        queued = 0;
        busy = false;
      });
    }
    function exitDown() {
      markBusy(1);
      // land with the NEXT section at the top of the screen (st.end is where the pinned stage still fills
      // the viewport, so stopping there looked like the page hadn't moved)
      const j = $('#journey');
      const nextTop = j.getBoundingClientRect().bottom + window.scrollY;
      moveScroll(Math.max(st.end + 2, nextTop), reduce ? 0 : 1.1);
      gsap.delayedCall(reduce ? 0.05 : 1.15, () => {
        queued = 0;
        busy = false;
      });
    }
    let queued = 0; // a gesture made while a chapter is playing runs right after it
    let playing = false; // continuous full-book play (hero passport click)

    let phoneWait = null;
    // One scroll down plays the whole book (cover → … → closed) on its own, pausing on each chapter so it can be read.
    // Scrolling up stops it and goes back to the top; once it's closed, the next scroll moves on to the next section.
    const DWELL = [1600, 2000, 2400, 0, 0]; // ms to stay on each chapter before turning (verify waits for the phone)
    let auto = false;
    let autoTimer = null;
    let autoEndedAt = 0;
    function stopAuto() {
      auto = false;
      clearTimeout(autoTimer);
    }
    function autoStep() {
      if (!auto) return;
      if (ci >= LAST) {
        auto = false;
        autoEndedAt = performance.now();
        return;
      }
      goTo(ci + 1);
    }
    function scheduleAuto() {
      if (!auto) return;
      if (ci >= LAST) return autoStep();
      let wait = DWELL[ci] ?? 1800;
      if (ci === LAST - 1) wait = Math.max(1200, phoneDoneAt - performance.now() + 900); // let the scan → wallet finish
      clearTimeout(autoTimer);
      autoTimer = setTimeout(autoStep, wait);
    }
    function gesture(dir) {
      // during the continuous play: up stops it and goes home, down skips to the next section
      if (playing) return; // the popup tour handles its own input
      if (auto) {
        // while the book plays itself: down is ignored, up stops it and goes home
        if (dir < 0) {
          stopAuto();
          if (busy) queued = -1;
          else goHome();
        }
        return;
      }
      if (busy) {
        queued = dir;
        return;
      }
      // trackpad momentum right after the book finished shouldn't skip straight past it
      if (dir > 0 && ci >= LAST && performance.now() - autoEndedAt < 900) return;
      // Plain scrolling skips the page-by-page book tour: down goes straight to the next section,
      // up goes straight back to the hero. "Look inside" and the chapter rail still play the tour.
      if (dir > 0) {
        clearTimeout(phoneWait);
        queued = 0;
        return exitDown();
      }
      // on the verification step, let the phone finish scanning + crediting the wallet before moving on
      const wait = phoneDoneAt - performance.now();
      if (dir > 0 && wait > 0 && ci === LAST - 1) {
        clearTimeout(phoneWait);
        phoneWait = setTimeout(() => gesture(1), wait + 300);
        return;
      }
      clearTimeout(phoneWait);
      queued = 0;
      if (dir > 0) ci >= LAST ? exitDown() : goTo(ci + 1);
      else if (ci > -1 || tl.time() > 0.05) goHome();
    }
    const finish = () => {
      busy = false;
      if (auto) return scheduleAuto();
      if (queued) {
        const d = queued;
        queued = 0;
        gesture(d);
      }
    };

    const expectedY = () => (ci < 0 ? st.start : yAt(STOP_T[ci]));
    st = ScrollTrigger.create({
      trigger: '#journey',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: (self) => {
        return; // scroll no longer drives the book (no snapping / swinging it to the front)
        // eslint-disable-next-line no-unreachable
        updateRail(self.progress);
        if (!st || busy || programmatic) return; // st is null during the tracker's own first update
        if (window.scrollY >= st.end - 4 || self.progress >= 0.999) return; // below the book: normal page
        // still where the player left us (or only a layout recalculation): nothing to do
        if (Math.abs(window.scrollY - expectedY()) <= 6) return;
        const p = self.progress;
        if (p <= 0.001) {
          // at the very top: home view
          if (tl.time() > 0.05 && ci !== -1) {
            tl.progress(0);
            ci = -1;
          }
          return;
        }
        // any native scroll that lands INSIDE the book (scrollbar drag, reduced-motion wheel, momentum…):
        // going down skips past the book to the next section, going up returns to the hero
        stopAuto();
        if (self.direction > 0) exitDown();
        else goHome();
      },
    });
    journeyST = st;
    // after a layout recalculation, keep the page exactly on the current step
    const realign = () => {
      return; // nothing to keep aligned: the book isn't tied to scroll
      // eslint-disable-next-line no-unreachable
      if (busy || !journeyST) return;
      const y = window.scrollY;
      if (y < st.start - 2 || y >= st.end - 4) return; // outside the book (e.g. already scrolled past it)
      const want = expectedY();
      if (Math.abs(y - want) <= 2) return;
      programmatic = true;
      if (lenis) lenis.scrollTo(want, { immediate: true, force: true });
      else window.scrollTo(0, want);
      setTimeout(() => (programmatic = false), 80);
    };
    ScrollTrigger.addEventListener('refresh', realign);
    if (false) { // always start in the hero (gallery) state, whatever the restored scroll position
      tl.time(STOP_T[LAST]);
      ci = LAST;
    } else {
      tl.progress(0);
      ci = -1;
    }
    const goToChapter = (name) => {
      const at = CHAPTERS[name]?.at;
      if (at == null) return;
      if (stage.classList.contains('is-gallery') || !stage.classList.contains('is-tour')) return play(); // the book only plays in the popup now
      stopAuto();
      let best = 0;
      STOP_T.forEach((s, i) => Math.abs(s - at) < Math.abs(STOP_T[best] - at) && (best = i));
      goTo(best);
    };
    // Hero passport click: the whole book plays in a POPUP (the stage lifts into a modal over the page)
    // as one continuous glide, cover → … → closed, with no stops. The page itself doesn't scroll.
    let tourBackdrop = null;
    let tourUi = null;
    let tourBar = null;
    const tourKeys = (e) => e.key === 'Escape' && closeTour();
    let tourWait = null;
    function runTour() {
      gsap.killTweensOf(tl);
      clearTimeout(tourWait);
      tl.progress(0);
      updateRail(0);
      const verifyAt = STOP_T[LAST - 1];
      const to = STOP_T[LAST];
      const PACE = 1.1; // seconds per timeline unit
      playing = true;
      tourUi.classList.remove('is-done');
      const onUpdate = () => {
        updateRail(tl.time() / TOTAL);
        tourBar.style.transform = `scaleX(${tl.time() / to})`;
      };
      // 1) glide from the cover to the verification spread
      tl.tweenTo(verifyAt, {
        duration: reduce ? 0.01 : verifyAt * PACE,
        ease: 'power1.in',
        overwrite: true,
        onUpdate,
        onComplete: () => {
          // 2) let the phone rise, scan the QR and credit the wallet (₹1.5 lakh) in full
          const wait = reduce ? 600 : Math.max(800, phoneDoneAt - performance.now() + 900);
          tourWait = setTimeout(() => {
            if (!playing) return;
            // 3) then close the book
            tl.tweenTo(to, {
              duration: reduce ? 0.01 : (to - verifyAt) * PACE * 1.2,
              ease: 'power1.out',
              overwrite: true,
              onUpdate,
              onComplete: () => {
                playing = false;
                tourUi.classList.add('is-done');
              },
            });
          }, wait);
        },
      });
    }
    function buildTourUi() {
      tourBackdrop = document.createElement('div');
      tourBackdrop.className = 'tour-backdrop';
      tourBackdrop.addEventListener('click', () => closeTour());
      tourUi = document.createElement('div');
      tourUi.className = 'tour-ui';
      tourUi.innerHTML = `
        <div class="tour-head">
          <span><small>Yaticorp X3</small>Inside the X3 Passport</span>
          <button type="button" class="tour-x" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
        </div>
        <div class="tour-foot">
          <div class="tour-track"><i></i></div>
          <button type="button" class="tour-replay"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Replay</button>
        </div>`;
      tourBar = tourUi.querySelector('.tour-track i');
      tourUi.querySelector('.tour-x').addEventListener('click', () => closeTour());
      tourUi.querySelector('.tour-replay').addEventListener('click', () => runTour());
      stage.appendChild(tourUi);
      document.body.appendChild(tourBackdrop);
    }
    const play = () => {
      if (busy || playing || stage.classList.contains('is-tour')) return;
      if (!tourUi) buildTourUi();
      stopAuto();
      clearTimeout(phoneWait);
      queued = 0;
      homeTween?.kill();
      stage.classList.remove('is-back');
      viewerOpen = true; // blocks wheel / swipe / key gestures and page scroll
      lenis?.stop();
      document.documentElement.classList.add('tour-open');
      stage.classList.add('is-tour');
      window.addEventListener('keydown', tourKeys);
      requestAnimationFrame(() => {
        tourBackdrop.classList.add('is-on');
        tourUi.querySelector('.tour-x').focus({ preventScroll: true });
      });
      runTour();
    };
    function closeTour() {
      if (!stage.classList.contains('is-tour')) return;
      playing = false;
      clearTimeout(tourWait);
      gsap.killTweensOf(tl);
      window.removeEventListener('keydown', tourKeys);
      tourBackdrop.classList.remove('is-on');
      stage.classList.remove('is-tour');
      document.documentElement.classList.remove('tour-open');
      viewerOpen = false;
      lenis?.start();
      updateRail(0);
      ci = LAST; // let goHome() swing the book shut and settle it back in the hero pose
      goHome(true);
    }

    journeyCtl = {
      gesture,
      play,
      goTo,
      goToChapter,
      isBusy: () => busy,
      reset: () => {
        stopAuto();
        clearTimeout(busyWatch);
        lenis?.stop();
        lenis?.start();
        gsap.killTweensOf(tl);
        homeTween?.kill();
        queued = 0;
        busy = false;
        ci = -1;
        tl.progress(0);
        stage.classList.remove('is-back');
      },
    };

    return () => {
      stopAuto();
      ScrollTrigger.removeEventListener('refresh', realign);
      st.kill();
      gsap.killTweensOf(tl);
      homeTween?.kill();
      tl.progress(0);
      stage.classList.remove('is-back', 'is-dip');
      journeyST = null;
      journeyCtl = null;
    };
  });
}

function initPassport() {
  const canvas = $('#gl');
  const loader = $('#loader');
  const loaderText = $('#loaderText');
  let pp;
  try {
    pp = createPassport(canvas, {
      onProgress: (p) => {
        if (!loader.classList.contains('is-done')) loaderText.textContent = `Binding your passport… ${Math.round(p * 100)}%`;
      },
    });
  } catch (err) {
    console.warn('WebGL unavailable', err);
    document.documentElement.classList.add('no-webgl');
    loader.remove();
    return;
  }
  gsap.set(canvas, { autoAlpha: 0 });
  passportApi = pp;
  buildJourney(pp);
  const reveal = () => {
    loader.classList.add('is-done');
    canvas.closest('.stage')?.classList.add('is-ready');
    gsap.to(canvas, { autoAlpha: 1, duration: 1.2, ease: 'power2.out' });
  };
  pp.ready.then(reveal, reveal);

  // Phones: pin the X3 Card and the X3 badge to the book's bottom corners (measured from the 3D scene),
  // so they frame the cover instead of covering its title / globe on every screen size.
  const stageEl = canvas.closest('.stage');
  const portraitPhone = window.matchMedia('(max-width: 899.98px) and (orientation: portrait)');
  function placeHeroProps() {
    if (window.scrollY > 40) return; // only measure in the hero pose
    const rect = pp.bookScreenRect();
    const st = stageEl.getBoundingClientRect();
    if (!isFinite(rect.left) || rect.right - rect.left < 40) return;
    stageEl.style.setProperty('--bk-l', `${Math.round(rect.left - st.left)}px`);
    stageEl.style.setProperty('--bk-r', `${Math.round(st.right - rect.right)}px`);
    stageEl.style.setProperty('--bk-b', `${Math.round(rect.bottom - st.top)}px`);
    stageEl.style.setProperty('--bk-w', `${Math.round(rect.right - rect.left)}px`);
    stageEl.classList.add('has-book-rect');
  }
  const S = pp.state;
  const inHeroPose = () => window.scrollY < 40 && S.sway > 0.9;
  // The hero book turns slowly round like a globe. Measuring for the card / badge happens with the
  // spin parked at 0 so their positions don't depend on where the book happened to be facing.
  let spinParked = true;
  let heroDragging = false;
  const SPIN_RATE = (Math.PI * 2) / 18; // one turn every 18s
  let hiddenSince = 0; // when the book was last hidden (0 = showing)
  gsap.ticker.add((time, dms) => {
    // hero = image gallery (the WebGL book hides); any book motion (tour, rail, scroll) shows the real book
    const gal = !stageEl.classList.contains('is-tour'); // the book only shows inside the tour popup now
    if (gal !== stageEl.classList.contains('is-gallery')) stageEl.classList.toggle('is-gallery', gal);
    // the 3D book is drawn only while it can be seen: in the tour, and while it fades out (0.5s) after the tour.
    // In the hero it is invisible, and drawing it there every frame was the main cause of stutter when scrolling.
    if (!gal) hiddenSince = 0;
    else if (!hiddenSince) hiddenSince = time;
    pp.setDrawn(!gal || time - hiddenSince < 0.7);
    const dt = Math.min(0.05, dms / 1000);
    if (reduce || spinParked) return;
    if (inHeroPose()) {
      if (!heroDragging) S.spin += dt * SPIN_RATE;
    } else S.spin += (0 - S.spin) * Math.min(1, dt * 3); // leaving the hero: ease back to face front
    if (S.spin > Math.PI) S.spin -= Math.PI * 2; // keep it within one turn (seamless)
    else if (S.spin < -Math.PI) S.spin += Math.PI * 2;
  });
  const placeAll = () => {
    spinParked = true;
    const keep = S.spin;
    S.spin = 0;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        placeHeroProps();
        S.spin = keep;
        spinParked = false;
      })
    );
  };
  pp.ready.then(placeAll);
  let propsT = null;
  window.addEventListener('resize', () => {
    clearTimeout(propsT);
    propsT = setTimeout(placeAll, 200);
  }, { passive: true });

  // Hero book: drag (mouse) to spin it round, click / tap to open the 3D viewer
  {
    const onBook = (x, y) => {
      if (!inHeroPose()) return false;
      const r = pp.bookScreenRect();
      return x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10;
    };
    let down = null;
    canvas.addEventListener('pointermove', (e) => {
      if (down) {
        const dx = e.clientX - down.x;
        if (Math.abs(dx) > 4 || Math.abs(e.clientY - down.y) > 4) down.moved = true; // a swipe that scrolls the page is not a tap
        if (down.drag) S.spin = down.spin + dx * 0.012;
        heroDragging = !!down.drag;
        return;
      }
      canvas.classList.toggle('is-grab', e.pointerType === 'mouse' && onBook(e.clientX, e.clientY));
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (!onBook(e.clientX, e.clientY)) return;
      down = { x: e.clientX, y: e.clientY, spin: S.spin, moved: false, drag: e.pointerType === 'mouse' };
      if (down.drag) {
        canvas.setPointerCapture(e.pointerId);
        canvas.classList.add('is-grabbing');
      }
    });
    const end = (e) => {
      if (!down) return;
      const { moved, drag } = down;
      down = null;
      heroDragging = false;
      canvas.classList.remove('is-grabbing');
      if (e.type === 'pointerup' && !moved) journeyCtl?.play();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  new IntersectionObserver(([entry]) => pp.setVisible(entry.isIntersecting)).observe($('#journey'));
  window.addEventListener(
    'pointermove',
    (e) => pp.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1),
    { passive: true }
  );
  ScrollTrigger.refresh();
}
initPassport();

/* ---------- Parents section: three tabs of parent features ---------- */
// Tapping a tab (or the arrow keys on one) opens its features. While the section is on screen the next tab opens
// by itself every few seconds, the line under the open tab filling as it waits. A tap stops that for good;
// the mouse resting on the box pauses it.
{
  const tabs = $$('#pzFeatures [role="tab"]');
  if (tabs.length) {
    const WAIT = 5000;
    const box = $('#pzFeatures');
    box.style.setProperty('--pz-wait', `${WAIT}ms`);
    let at = 0;
    let onScreen = false;
    let stopped = reduce;
    let paused = false;
    let timer = 0;
    const open = (n, focus) => {
      at = (n + tabs.length) % tabs.length;
      tabs.forEach((t, k) => {
        const on = k === at;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        t.classList.remove('is-timing');
        $(`#${t.getAttribute('aria-controls')}`).hidden = !on;
      });
      if (focus) tabs[at].focus();
      schedule();
    };
    const schedule = () => {
      clearTimeout(timer);
      tabs.forEach((t) => t.classList.remove('is-timing'));
      if (stopped || paused || !onScreen || document.hidden) return;
      void tabs[at].offsetWidth; // restart the fill
      tabs[at].classList.add('is-timing');
      timer = setTimeout(() => open(at + 1), WAIT);
    };
    const stop = () => {
      stopped = true;
      schedule();
    };
    tabs.forEach((t, k) => {
      t.addEventListener('click', () => {
        stopped = true;
        open(k);
      });
      t.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        e.preventDefault();
        stopped = true;
        open(at + step, true);
      });
    });
    box.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      paused = true;
      schedule();
    });
    box.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      paused = false;
      schedule();
    });
    box.addEventListener('touchstart', stop, { passive: true });
    new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      schedule();
    }, { threshold: 0.6 }).observe(box);
    document.addEventListener('visibilitychange', schedule);
  }
}

/* ---------- Parents section: the film ---------- */
// The 6.5 MB film is only fetched once the section nears the screen; it plays while on screen and pauses
// when scrolled away. With reduced motion it stays on its poster, with controls to play it by choice.
{
  const film = $('.pz-video');
  if (film) {
    let loaded = false;
    let seen = false;
    if (reduce) film.controls = true;
    const sync = () => {
      if (!loaded || reduce) return;
      if (seen) film.play().catch(() => {});
      else film.pause();
    };
    new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !loaded) {
          loaded = true;
          film.src = film.dataset.src;
          film.preload = 'auto';
          sync();
        }
      },
      { rootMargin: '600px 0px' }
    ).observe(film);
    new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting;
        sync();
      },
      { threshold: 0.25 }
    ).observe(film);
  }
}

/* ---------- Reveal on scroll ---------- */
// Uses IntersectionObserver (not precomputed scroll positions), so content can never stay hidden
// when images or layout shifts move things around — important on phones.
{
  // Turned off: blocks sliding up into place as each section arrived read as the page jumping. Content now
  // sits in its final place from the start. (Set REVEAL = true to bring the effect back.)
  const REVEAL = false;
  const els = $$('[data-reveal]');
  if (REVEAL && !reduce && 'IntersectionObserver' in window) {
    els.forEach((el) => el.classList.add('rv'));
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.classList.add('rv-in');
          io.unobserve(en.target);
        }),
      { rootMargin: '0px 0px -6% 0px', threshold: 0.01 }
    );
    els.forEach((el) => io.observe(el));
  }
}

// Keep the book's scroll positions correct when the page height changes (images, fonts, layout)
{
  let t = null;
  let lastH = document.documentElement.scrollHeight;
  new ResizeObserver(() => {
    const h = document.documentElement.scrollHeight;
    if (Math.abs(h - lastH) < 4) return;
    lastH = h;
    clearTimeout(t);
    t = setTimeout(() => ScrollTrigger.refresh(), 150);
  }).observe(document.body);
  afterLoad(() => ScrollTrigger.refresh());
}

/* ---------- Book data (from the print PDF) ---------- */
// Printed page numbers for each block of ten certificates (record page; stamp page is one before).
const RECORD_PAGES = [5, 9, 11, 15, 17, 21, 23, 27, 29, 31];
const TIERS = [
  { n: 10, metal: 'Bronze', name: 'Passport Explorer', color: 'var(--bronze)', page: 9 },
  { n: 30, metal: 'Silver', name: 'Passport Navigator', color: 'var(--silver)', page: 15 },
  { n: 50, metal: 'Gold', name: 'Passport Pioneer', color: 'var(--goldtier)', page: 21 },
  { n: 70, metal: 'Platinum', name: 'Passport Trendsetter', color: 'var(--platinum)', page: 27 },
  { n: 100, metal: 'Diamond', name: 'Passport Champion', color: 'var(--diamond)', page: 35 },
];

/* ---------- Request form ---------- */
const form = $('#waitlist');
const nameIn = $('#name');
const email = $('#email');
const ask = $('#askMsg');
const msg = $('#formMsg');
const ENDPOINT = '/api/requests'; // saved in MongoDB by our server
const setState = (state, text, bad = []) => {
  form.classList.remove('is-loading', 'has-error', 'is-success');
  if (state) form.classList.add(state);
  msg.textContent = text || '';
  [nameIn, email, ask].forEach((el) => el.setAttribute('aria-invalid', String(bad.includes(el))));
};
[nameIn, email, ask].forEach((el) => el.addEventListener('input', () => form.classList.contains('has-error') && setState(null)));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = nameIn.value.trim();
  const value = email.value.trim();
  if (name.length < 2) {
    setState('has-error', 'Please enter your full name.', [nameIn]);
    nameIn.focus();
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    setState('has-error', 'Enter a valid email so we can reply to you.', [email]);
    email.focus();
    return;
  }
  const message = ask.value.trim();
  if (message.length < 5) {
    setState('has-error', 'Please type your question.', [ask]);
    ask.focus();
    return;
  }
  setState('is-loading', 'Sending…');
  try {
    if (ENDPOINT) {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email: value, message }),
      });
      if (!res.ok) throw new Error(res.statusText);
    } else {
      // No backend configured yet: keep the request locally.
      await new Promise((r) => setTimeout(r, 700));
      try {
        const list = JSON.parse(localStorage.getItem('aip-requests') || '[]');
        list.push({ name, email: value, message, at: Date.now() });
        localStorage.setItem('aip-requests', JSON.stringify(list));
      } catch {}
    }
    setState('is-success', `Thank you, ${name.split(' ')[0]}. We've got your question and will reply to ${value}.`);
    form.reset();
  } catch {
    setState('has-error', 'Something went wrong on our side. Please try again in a moment.');
  }
});

/* ---------- Yaticorp X3: card tilt ---------- */
const kitVisual = $('.kit-visual');
const aiCard = $('#aiCard');
if (kitVisual && aiCard && !reduce) {
  kitVisual.addEventListener('pointermove', (e) => {
    const r = kitVisual.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    aiCard.style.setProperty('--rx', `${-y * 14}deg`);
    aiCard.style.setProperty('--ry', `${x * 18}deg`);
    aiCard.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
  });
  kitVisual.addEventListener('pointerleave', () => {
    aiCard.style.setProperty('--rx', '0deg');
    aiCard.style.setProperty('--ry', '0deg');
  });
}

/* ---------- Learn AI course tabs ---------- */
const courseTitles = ['How AI learns from data', 'Write a clearer prompt', 'Build your first AI project', 'Explore advanced AI tools'];
// The picture in the lesson card: a small moving diagram of what each level teaches, drawn on a 320 × 140 board.
const COURSE_ART = (() => {
  const IN = [34, 61, 88];
  const HID = [22, 48, 74, 100];
  const links = IN.flatMap((a) => HID.map((b) => `M72 ${a}L152 ${b}`)).concat(HID.map((b) => `M168 ${b}L241 61`)).join('');
  const label = (x, y, t) => `<text class="cv-t" x="${x}" y="${y}">${t}</text>`;
  const tile = (x, icon, name, k, goal) =>
    `<g class="cv-pop" style="--d:${k * 0.14}s"><rect class="${goal ? 'cv-core' : 'cv-chip'}" x="${x}" y="22" width="64" height="64" rx="16"/>` +
    `<use href="#${icon}" x="${x + 19}" y="41" width="26" height="26" class="${goal ? 'cv-ic--ink' : 'cv-ic'}"/></g>` +
    label(x + 32, 110, name);
  const pill = (x, y, name, k) =>
    `<g class="cv-pop" style="--d:${k * 0.1}s"><rect class="cv-chip" x="${x}" y="${y}" width="74" height="28" rx="14"/>${label(x + 37, y + 18, name)}</g>`;
  return [
    // Basics — data goes in, the network learns, an answer comes out
    `<path class="cv-line" d="${links}"/><path class="cv-flow" d="M72 34L152 48M72 61L152 74M72 88L152 22M168 48L241 61M168 74L241 61"/>` +
      IN.map((y, k) => `<circle class="cv-node cv-pop" style="--d:${k * 0.08}s" cx="64" cy="${y}" r="8"/>`).join('') +
      HID.map((y, k) => `<circle class="cv-node cv-pop" style="--d:${0.2 + k * 0.08}s" cx="160" cy="${y}" r="8"/>`).join('') +
      `<g class="cv-pop" style="--d:.55s"><circle class="cv-core" cx="256" cy="61" r="15"/><text class="cv-core-t" x="256" y="65">AI</text></g>` +
      label(64, 130, 'Data') + label(160, 130, 'Learns') + label(256, 130, 'Answers'),
    // Prompting — a clear question, and the answer writing itself
    `<g class="cv-pop"><rect class="cv-chip" x="16" y="14" width="176" height="34" rx="11"/><text class="cv-t cv-start" x="30" y="35">Explain gravity simply</text></g>` +
      `<g class="cv-pop" style="--d:.3s"><rect class="cv-card" x="98" y="60" width="206" height="66" rx="12"/><circle class="cv-dot" cx="118" cy="80" r="9"/>` +
      `<use href="#i-bolt" x="112" y="74" width="12" height="12" class="cv-ic"/></g>` +
      [[156, 0.6], [134, 0.85], [92, 1.1]].map(([w, d], k) => `<rect class="cv-bar" style="--d:${d}s" x="136" y="${76 + k * 14}" width="${w}" height="7" rx="3.5"/>`).join(''),
    // Build — from an idea to something that runs
    tile(36, 'i-bulb', 'Idea', 0) + tile(128, 'i-wrench', 'Build', 1) + tile(220, 'i-rocket', 'Launch', 2, true) + `<path class="cv-flow" d="M103 54H125M195 54H217"/>`,
    // Advanced — one AI core working with several tools
    `<path class="cv-flow" d="M96 42L141 60M224 42L179 60M96 98L141 80M224 98L179 80"/>` +
      pill(22, 24, 'Images', 0) + pill(224, 24, 'Voice', 1) + pill(22, 88, 'Code', 2) + pill(224, 88, 'Data', 3) +
      `<circle class="cv-ring" cx="160" cy="70" r="26"/><circle class="cv-core" cx="160" cy="70" r="20"/><text class="cv-core-t" x="160" y="74">AI</text>`,
  ];
})();
const cTabs = $$('.ai-levels [role="tab"]');
const cPanel = $('#coursePanel');
let currentLevel = 0;
function selectLevel(i, focus = false) {
  currentLevel = i;
  cTabs.forEach((t, j) => {
    t.setAttribute('aria-selected', String(j === i));
    t.tabIndex = j === i ? 0 : -1;
  });
  cPanel.setAttribute('aria-labelledby', cTabs[i].id);
  $('#courseLevel').textContent = `Level ${i + 1} of ${courseTitles.length}`;
  $('#courseTitle').textContent = courseTitles[i];
  $('#courseArt').innerHTML = `<svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid meet">${COURSE_ART[i]}</svg>`;
  if (focus) cTabs[i].focus();
}
cTabs.forEach((t, i) => {
  t.addEventListener('click', () => selectLevel(i));
  t.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    selectLevel((i + d + cTabs.length) % cTabs.length, true);
  });
});
// the course preview card was removed from the page; only run this when it is there
if (cPanel) {
selectLevel(0);

const coursePreview = $('.ai-preview');
const courseMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let courseVisible = false;
let courseTimer;
let courseManual = false;
function syncCourseCycle() {
  clearInterval(courseTimer);
  if (courseManual || !courseVisible || document.hidden || courseMotion.matches) return;
  courseTimer = setInterval(() => selectLevel((currentLevel + 1) % cTabs.length), 4000);
}
function holdCourseLevel() {
  courseManual = true;
  clearInterval(courseTimer);
}
coursePreview.addEventListener('focusin', holdCourseLevel, { once: true });
coursePreview.querySelector('[role="tablist"]').addEventListener('click', holdCourseLevel, { once: true });
new IntersectionObserver(([entry]) => {
  courseVisible = entry.intersectionRatio >= 0.25;
  syncCourseCycle();
}, { threshold: 0.25 }).observe(coursePreview);
document.addEventListener('visibilitychange', syncCourseCycle);
courseMotion.addEventListener('change', syncCourseCycle);
}

/* ---------- Career section: selectable dream-career roadmaps, drawn as a winding trail ----------
   Each stop: [label, sub-label, photo or icon, caption title, caption text]. The trail fills in stop by stop. */
function initCareerTrail(careers) {
  const trail = $('#careerTrail');
  if (trail) {
    const NS = 'http://www.w3.org/2000/svg';
    const PILOT_STOPS = [
      ['Your Stage', 'Where you are today', { img: '/pilot-1.jpg' }, 'Start where you are', 'Your X3 looks at your class, subjects and interests, and builds your Pilot roadmap from today.'],
      ['Foundation Years', 'Class 1–10', { img: '/pilot-2.jpg' }, 'Build strong basics', 'Maths, Science and English every day: the base every pilot needs.'],
      ['Science Stream', 'PCM in Class 11–12', { img: '/pilot-3.jpg' }, 'Choose the Science stream', 'Physics, Chemistry and Maths in Class 11–12, the subjects pilot training asks for.'],
      ['Pilot Training', 'Flying school', { img: '/pilot-4.jpg' }, 'Join a flying school', 'Ground classes and flying hours at a DGCA-approved flying school.'],
      ['Internships', 'Airlines & airports', { img: '/pilot-5.jpg' }, 'Learn on the ground', 'Internships at airlines and airports show how flight operations really work.'],
      ['Entrance Exams', 'DGCA licence exams', { img: '/pilot-6.jpg' }, 'Clear your licence exams', 'Prepare for the DGCA licence exams with practice tests on your roadmap.'],
      ['Placement Prep', 'Resume & interviews', { img: '/pilot-7.jpg' }, 'Get airline-ready', 'An ATS-ready resume and role-based mock interviews prepare you for airline selection.'],
      ['Pilot', 'Your dream job', { img: '/pilot-8.jpg', goal: true }, 'Become a Pilot', 'Your goal: flying as a commercial pilot.'],
    ];
    let STOPS = PILOT_STOPS;
    const picker = $('#trailCareerSelect');
    const careerMap = trail.closest('.career-map');
    picker.innerHTML = careers.map(([name], i) => `<option value="${i}">${name}</option>`).join('');
    const gLine = $('.trail-line', trail);
    const gDash = $('.trail-dashes', trail);
    const gDone = $('.trail-done', trail);
    const gStops = $('.trail-stops', trail);
    const compact = window.matchMedia('(max-width: 650px)');
    const el = (tag, attrs = {}) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    let cur = 0;
    let playing = !reduce;
    let visible = false;
    let timer = 0;

    // smooth curve through the points (Catmull-Rom → cubic Bézier), one path per segment
    const segs = (pts) => pts.slice(0, -1).map((p1, i) => {
      const p0 = pts[i - 1] || p1;
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const t = 0.18;
      const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
      const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
      return `M${p1[0]} ${p1[1]} C${c1[0]} ${c1[1]} ${c2[0]} ${c2[1]} ${p2[0]} ${p2[1]}`;
    });

    let pts = [];
    function build() {
      const narrow = compact.matches;
      trail.classList.toggle('is-scrolly', true); // every screen size: the trail fills as you scroll
      pts = narrow
        ? STOPS.map((_, i) => [i % 2 ? 178 : 68, 112 + i * 110])
        : STOPS.map((_, i) => [92 + i * 173, i % 2 ? 196 : 262]);
      trail.setAttribute('viewBox', narrow ? `0 0 450 ${112 + (STOPS.length - 1) * 110 + 36}` : '0 0 1400 345');
      [gLine, gDash, gDone, gStops].forEach((g) => g.replaceChildren());
      segs(pts).forEach((d) => {
        gLine.append(el('path', { d }));
        gDash.append(el('path', { d }));
        gDone.append(el('path', { d, pathLength: 1 }));
      });
      STOPS.forEach(([label, sub, media], i) => {
        const g = el('g', { class: `trail-stop${media.goal ? ' is-goal' : ''}`, transform: `translate(${pts[i][0]} ${pts[i][1]})` });
        if (media.goal) g.append(el('circle', { class: 'trail-goal-glow', cy: -59, r: 51 }));
        g.append(el('circle', { class: 'trail-frame', cy: -59, r: 43 }));
        if (media.img) {
          g.append(el('image', { href: media.img, x: -40, y: -99, width: 80, height: 80, 'clip-path': 'url(#trailPortrait)' }));
        } else {
          g.append(el('circle', { class: 'trail-ic-bg', cy: -59, r: 40 }));
          g.append(el('use', { class: 'trail-ic', href: `#${media.icon}`, x: -19, y: -78, width: 38, height: 38 }));
        }
        const num = el('g', { class: 'trail-num', transform: 'translate(30 -92)' });
        num.append(el('circle', { r: 12 }));
        if (media.goal) {
          num.setAttribute('class', 'trail-num trail-goal-mark');
          num.append(el('path', { d: 'M0 -6L1.8 -1.9L6.2 -1.6L2.8 1.2L3.9 5.5L0 3.2L-3.9 5.5L-2.8 1.2L-6.2 -1.6L-1.8 -1.9Z' }));
        } else {
          const nt = el('text', { 'text-anchor': 'middle', y: 4.5 }); nt.textContent = i + 1; num.append(nt);
        }
        g.append(num);
        g.append(el('circle', { class: 'trail-pin', r: 7 }));
        const side = narrow ? 'start' : 'middle';
        const tx = narrow ? 248 - pts[i][0] : 0;
        const up = !narrow && i % 2;
        const t1 = el('text', { class: 'trail-l', x: tx, y: narrow ? -62 : up ? -136 : 38, 'text-anchor': side }); t1.textContent = label;
        const t2 = el('text', { class: 'trail-s', x: tx, y: narrow ? -42 : up ? -116 : 58, 'text-anchor': side }); t2.textContent = sub;
        g.append(t1, t2);
        g.addEventListener('click', () => go(i));
        gStops.append(g);
      });
      draw();
      scrollFill();
    }

    // phones: the trail fills as you scroll; the teal line follows a point 60% down the screen
    function scrollFill() {
      if (!pts.length) return;
      const r = trail.getBoundingClientRect();
      if (!r.height) return;
      // desktop: the trail runs across the screen, so it fills from stop 1 to stop 8 while it moves up the
      // screen — empty when its top is 80% down the screen, full when its top reaches 20%
      if (!compact.matches) {
        const vh = window.innerHeight;
        const t = Math.max(0, Math.min(1, (vh * 0.8 - r.top) / (vh * 0.6)));
        const f = t * (STOPS.length - 1);
        $$('path', gDone).forEach((p, i) => (p.style.strokeDashoffset = String(1 - Math.max(0, Math.min(1, f - i)))));
        const n = Math.min(STOPS.length - 1, Math.floor(f + 0.001));
        if (n !== cur) { cur = n; draw(); }
        return;
      }
      const vb = trail.viewBox.baseVal;
      const y = ((window.innerHeight * 0.6 - r.top) / r.height) * vb.height;
      $$('path', gDone).forEach((p, i) => {
        const y0 = pts[i][1], y1 = pts[i + 1][1];
        const f = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
        p.style.strokeDashoffset = String(1 - f);
      });
      let n = 0;
      pts.forEach((pt, i) => { if (y >= pt[1] - 1) n = i; });
      if (n !== cur) { cur = n; draw(); }
    }
    let rafFill = 0;
    const onScroll = () => { if (!rafFill) rafFill = requestAnimationFrame(() => { rafFill = 0; scrollFill(); }); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    function draw() {
      $$('.trail-stop', gStops).forEach((g, i) => {
        g.classList.toggle('is-current', i === cur);
        g.classList.toggle('is-done', i < cur);
      });
      $('#trailTitle').textContent = STOPS[cur][3];
      $('#trailText').textContent = STOPS[cur][4];
    }
    function chooseCareer(index) {
      const career = careers[index];
      if (!career) return;
      const [name, , stages, nowText, nextText] = career;
      if (index === 0) {
        STOPS = PILOT_STOPS;
      } else {
        const goal = stages.at(-1)[0];
        STOPS = stages.map(([label, stageIcon], i) => {
          const isGoal = i === stages.length - 1;
          const sub = i === 0 ? 'Where you are today' : isGoal ? 'Your dream job' : 'Next milestone';
          const media = { icon: stageIcon, ...(isGoal ? { goal: true } : {}) };
          const title = isGoal ? `Your dream: ${goal}` : label;
          const text = isGoal ? `Your goal: grow into the role of ${goal}.` : i === 2 ? nowText : i === 3 ? nextText : `Build toward your dream of ${goal}.`;
          return [label, sub, media, title, text];
        });
        STOPS[0][3] = 'Start where you are';
        STOPS[0][4] = `Your X3 starts with your current class and builds a roadmap toward ${goal}.`;
      }
      cur = 0;
      trail.setAttribute('aria-label', `Example career roadmap: ${name}`);
      careerMap.setAttribute('aria-label', `Example career roadmap: ${name}`);
      build();
    }
    picker.addEventListener('change', () => chooseCareer(Number(picker.value)));
    function tick() {
      clearTimeout(timer);
      if (!playing || !visible || document.hidden || true) return; // no auto-play: the trail follows the scroll on every screen size
      const last = cur === STOPS.length - 1;
      timer = setTimeout(() => { cur = last ? 0 : cur + 1; draw(); tick(); }, last ? 5000 : 3400);
    }
    // clicking a stop jumps to it; the trail then carries on playing from there
    function go(i) { cur = Math.max(0, Math.min(STOPS.length - 1, i)); draw(); } // shows that stop's caption
    chooseCareer(0);
    compact.addEventListener('change', build);
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; tick(); }, { threshold: 0.3 }).observe(trail);
    document.addEventListener('visibilitychange', tick);
  }
}

/* ---------- Career roadmap: pick a dream career, see its road, where you are, what comes next and today's tasks ----------
   Each career: [name, icon, stops, the current stop's note, the next stop's note, three small tasks for today].
   The first two stops are done and the third is the current one in every example. */
const CAREERS = [
  ['Pilot', 'i-plane',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Science Stream', 'i-flask'], ['Pilot Training', 'i-cap'], ['Internships', 'i-users'], ['Entrance Exams', 'i-check'], ['Placement Prep', 'i-send'], ['Pilot', 'i-plane']],
    'Physics, Chemistry and Maths — the base every pilot needs.', 'Flying school and the DGCA licence exams, step by step.',
    ['Revise one Physics concept', 'Learn 5 aviation terms', '15 minutes of fitness']],
  ['Doctor', 'i-steth',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Science Stream (PCB)', 'i-flask'], ['NEET Preparation', 'i-search'], ['MBBS', 'i-cap'], ['Internship', 'i-users'], ['Specialisation', 'i-badge'], ['Doctor', 'i-steth']],
    'Physics, Chemistry and Biology — the base for medicine.', 'A NEET plan with daily practice and mock tests.',
    ['Revise one Biology chapter', 'Solve 20 NEET-style questions', 'Read 10 minutes of anatomy']],
  ['Engineer', 'i-wrench',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Science Stream (PCM)', 'i-flask'], ['JEE Preparation', 'i-search'], ['B.Tech / B.E.', 'i-cap'], ['Projects & Internships', 'i-users'], ['Placement Prep', 'i-send'], ['Engineer', 'i-wrench']],
    'Physics, Chemistry and Maths, with strong problem-solving.', 'A JEE plan with topic-wise practice and mock tests.',
    ['Solve 15 Physics problems', 'Practise one Maths topic', 'Watch one engineering explainer']],
  ['Software Engineer', 'i-code',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Maths & Computer Science', 'i-chip'], ['Coding Basics', 'i-code'], ['Degree or Bootcamp', 'i-cap'], ['Projects & Internships', 'i-users'], ['Interview Prep', 'i-send'], ['Software Engineer', 'i-code']],
    'Maths and computer science — logic first, languages next.', 'Your first programming language and small projects.',
    ['Code for 30 minutes', 'Solve 2 logic puzzles', 'Try one new AI tool']],
  ['Designer', 'i-bulb',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Arts or Any Stream', 'i-palette'], ['Design Fundamentals', 'i-bulb'], ['Design Degree', 'i-cap'], ['Portfolio & Internships', 'i-case'], ['Placement Prep', 'i-send'], ['Designer', 'i-bulb']],
    'Any stream works — drawing, observation and curiosity matter most.', 'Colour, layout and type basics, and the NID / NIFT entrance tests.',
    ['Sketch for 20 minutes', 'Study one design you admire', 'Try one AI design tool']],
  ['Business Startup', 'i-rocket',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Commerce or Any Stream', 'i-chart'], ['Business Basics', 'i-wallet'], ['BBA or Degree', 'i-cap'], ['Idea & Prototype', 'i-bulb'], ['Launch & Funding', 'i-rocket'], ['Founder', 'i-trophy']],
    'Commerce or any stream, plus how money and markets work.', 'Business basics: customers, costs, pricing and pitching.',
    ['Read one founder story', 'Note one problem worth solving', 'Learn one finance basic']],
  ['Government Officer', 'i-shield',
    [['Your Stage', 'i-home'], ['Foundation Years', 'i-book'], ['Any Stream', 'i-book'], ['Graduation', 'i-cap'], ['UPSC / State Exam Prep', 'i-search'], ['Interview', 'i-chat'], ['Training Academy', 'i-badge'], ['Officer', 'i-shield']],
    'Any stream — reading widely and current affairs matter most.', 'Graduation, with exam preparation alongside.',
    ['Read the newspaper editorial', 'Revise one GK topic', 'Practise 10 aptitude questions']],
];
initCareerTrail(CAREERS);
{
  const pick = $('#crPick');
  const road = $('#road');
  if (pick && road) {
    const CURRENT = 2; // index of the "You are here" stop
    function centerCurrentStop() {
      if (road.scrollWidth <= road.clientWidth + 4) return;
      const current = road.children[CURRENT];
      road.scrollLeft += current.getBoundingClientRect().left - road.getBoundingClientRect().left
        + (current.offsetWidth - road.clientWidth) / 2;
    }
    const routes = road.closest('details');
    routes.addEventListener('toggle', () => {
      if (routes.open) centerCurrentStop();
    });
    pick.innerHTML = CAREERS.map(
      ([name, icon, stops], i) =>
        `<button type="button" role="tab" id="cr-tab-${i}" aria-controls="crPanel" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><span class="cr-pick-ic"><svg><use href="#${icon}" /></svg></span><span class="cr-pick-t"><b>${name}</b><small>${stops.length} milestones</small></span></button>`
    ).join('');
    const tabs = $$('[role="tab"]', pick);
    const show = (i, focus = false) => {
      const [name, icon, stops, nowText, nextText, tasks] = CAREERS[i];
      tabs.forEach((t, k) => {
        t.setAttribute('aria-selected', String(k === i));
        t.tabIndex = k === i ? 0 : -1;
      });
      if (focus) tabs[i].focus();
      $('#crPanel').setAttribute('aria-labelledby', `cr-tab-${i}`);
      $('#crGoal').textContent = name;
      $('#crGoalIc').setAttribute('href', `#${icon}`);
      const done = CURRENT / (stops.length - 1); // share of the road behind you
      $('#crStep').textContent = `Step ${CURRENT + 1} of ${stops.length}`;
      $('#crPct').textContent = `${Math.round(done * 100)}% of the way`;
      $('#crBar').style.width = `${done * 100}%`;
      road.style.setProperty('--done', `${done * 100}%`);
      road.innerHTML = stops
        .map(([label, ic], k) => {
          const st = k < CURRENT ? 'done' : k === CURRENT ? 'current' : k === stops.length - 1 ? 'goal' : '';
          const sr = { done: '(completed)', current: '(current stage)', goal: '(your goal)', '': '(upcoming)' }[st];
          return `<li class="${st ? 'is-' + st : ''}" style="--i:${k}">
          <span class="stop"><svg><use href="#${ic}" /></svg>${st === 'done' ? '<i class="tick" aria-hidden="true"></i>' : ''}</span>
          <b>${st === 'goal' ? 'Goal: ' : ''}${label.replace(/&/g, '&amp;')}</b>${st === 'current' ? '<em>You are here</em>' : ''}<span class="sr">${sr}</span>
        </li>`;
        })
        .join('');
      $('#crNow').textContent = stops[CURRENT][0];
      $('#crNowText').textContent = nowText;
      $('#crNext').textContent = stops[CURRENT + 1][0];
      $('#crNextText').textContent = nextText;
      $('#crTasks').innerHTML = tasks
        .map((t, k) => `<li><label><input type="checkbox" id="crT${k}" /><span class="cr-check" aria-hidden="true"></span><span>${t}</span></label></li>`)
        .join('');
      $('#crTaskCount').textContent = `0 of ${tasks.length} done`;
      requestAnimationFrame(centerCurrentStop);
      if (!reduce) {
        road.classList.remove('is-in');
        void road.offsetWidth; // restart the draw-in
        road.classList.add('is-in');
      }
    };
    pick.addEventListener('click', (e) => {
      const t = e.target.closest('[role="tab"]');
      if (t) show(tabs.indexOf(t));
    });
    pick.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const cur = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      show((cur + d + tabs.length) % tabs.length, true);
    });
    $('#crTasks').addEventListener('change', () => {
      const boxes = $$('#crTasks input');
      const n = boxes.filter((b) => b.checked).length;
      $('#crTaskCount').textContent = n === boxes.length ? 'All done — great day!' : `${n} of ${boxes.length} done`;
      $('.cr-tasks').classList.toggle('is-complete', n === boxes.length);
    });
    show(0);
  }
}

/* Reviews: an auto-scrolling row where the card reaching the middle pops up */
{
  const viewport = $('#studentStoryTrack');
  const track = $('.student-story-track', viewport);
  const cards = [...track.children];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const pixelsPerSecond = 55;
  const popWithin = 0; // no centre pop: the row flows evenly like the partners strip
  const hoverSpeed = 0; // the row holds still under the mouse so the enlarged card can be read
  const easeSeconds = 0.12; // how quickly the row speeds up or glides to a stop
  const touchResumeMs = 4000; // after a swipe, wait this long before scrolling again
  const pickHoldMs = 8000; // a tapped card stays popped (and the row waits) this long
  let paused = motion.matches;
  let hovered = false;
  let touched = false;
  let resumeTimer = 0;
  let visible = false;
  let stride = 0; // one card plus the gap
  let cycle = 0; // one full set of cards
  let halfCard = 0;
  let moving = false; // true while a transform (not native scrolling) holds the position
  let offset = 0; // position while moving
  let speed = 0;
  let frame = 0;
  let lastTime = 0;
  let centred = -1; // which review (0..cards.length-1) is popped, or -1
  let picked = -1; // review the visitor tapped: it pops and the row waits for them
  let pickTimer = 0;

  // A second visual copy lets the last card slide directly into the first.
  for (const card of cards) {
    const copy = card.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    for (const link of copy.querySelectorAll('a')) link.tabIndex = -1;
    track.append(copy);
  }
  const all = [...track.children];

  const position = () => (moving ? offset : viewport.scrollLeft);

  // Is either copy of review `index` at least partly in view?
  function onScreen(index) {
    const x = position();
    return [index, index + cards.length].some((i) => {
      const left = i * stride - x;
      return left < viewport.clientWidth && left + 2 * halfCard > 0;
    });
  }

  // Pop the tapped card, or else the card that reaches the middle of the row
  // (CSS springs it up with .is-center). The class goes on both the card and its
  // copy so nothing re-animates when the loop wraps.
  function updateFocus() {
    if (!stride) return;
    if (picked >= 0 && !onScreen(picked)) {
      picked = -1; // swiped out of view: go back to popping the middle card
      clearTimeout(pickTimer);
      queueMicrotask(syncPlayback);
    }
    let next = picked;
    if (next < 0) {
      const middle = position() + viewport.clientWidth / 2;
      const i = Math.min(all.length - 1, Math.max(0, Math.round((middle - halfCard) / stride)));
      const distance = Math.abs(i * stride + halfCard - middle) / stride;
      next = distance < popWithin ? i % cards.length : -1;
    }
    if (next === centred) return;
    for (const index of [centred, next]) {
      if (index < 0) continue;
      const on = index === next;
      all[index].classList.toggle('is-center', on);
      all[index + cards.length].classList.toggle('is-center', on);
    }
    centred = next;
  }

  // Keyboard users tabbing through the reviews need the row to hold still (a mouse click does not).
  const keyboardInside = () => viewport.matches(':focus-visible') || !!viewport.querySelector(':focus-visible');

  const shouldRun = () =>
    !paused && !touched && picked < 0 && visible && !document.hidden && !keyboardInside() && cycle > 0;

  // Hand the position from the transform back to native scrolling (swipes, trackpads).
  function release() {
    if (!moving) return;
    moving = false;
    track.style.transform = '';
    viewport.scrollLeft = offset;
  }

  function stopNow() {
    cancelAnimationFrame(frame);
    frame = 0;
    speed = 0;
    release();
    updateFocus();
  }

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const target = shouldRun() ? pixelsPerSecond * (hovered ? hoverSpeed : 1) : 0;
    speed += (target - speed) * (1 - Math.exp(-dt / easeSeconds));
    if (!target && speed < 0.5) {
      frame = 0;
      speed = 0;
      release();
      updateFocus();
      return;
    }
    offset = (offset + speed * dt) % cycle;
    track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    updateFocus();
    frame = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    // Nobody is watching or keyboard focus needs the real position: stop at once.
    if (!visible || document.hidden || keyboardInside() || !cycle) {
      stopNow();
      return;
    }
    if (shouldRun() && !moving) {
      offset = viewport.scrollLeft % cycle;
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
      viewport.scrollLeft = 0;
      moving = true;
    }
    // While moving, the loop eases between full speed, hover speed and a stop.
    if (moving && !frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  new ResizeObserver(() => {
    const width = parseFloat(getComputedStyle(cards[0]).width);
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    if (!width || width + gap === stride) return;
    const fraction = cycle ? (position() % cycle) / cycle : 0;
    stride = width + gap;
    halfCard = width / 2;
    cycle = stride * cards.length;
    if (moving) offset = fraction * cycle;
    else viewport.scrollLeft = fraction * cycle;
    updateFocus();
    syncPlayback();
  }).observe(viewport);

  let focusFrame = 0;
  viewport.addEventListener('scroll', () => {
    if (moving || focusFrame) return;
    focusFrame = requestAnimationFrame(() => { focusFrame = 0; updateFocus(); });
  }, { passive: true });

  viewport.addEventListener('pointerenter', (event) => {
    hovered = event.pointerType === 'mouse';
    syncPlayback();
  });
  viewport.addEventListener('pointerleave', (event) => {
    hovered = false;
    if (event.pointerType === 'mouse' && picked >= 0) pick(-1);
    else syncPlayback();
  });

  // Tapping or clicking a review pops it and lets the row glide to a stop so it can be read.
  function pick(index) {
    clearTimeout(pickTimer);
    picked = index;
    if (index >= 0) pickTimer = setTimeout(() => pick(-1), pickHoldMs);
    // the tapped / clicked review grows a little so it is easy to read (CSS: .is-picked)
    all.forEach((c, i) => c.classList.toggle('is-picked', index >= 0 && i % cards.length === index));
    updateFocus();
    syncPlayback();
  }
  track.addEventListener('click', (event) => {
    if (event.target.closest('a')) return; // the YouTube / Google icons just open their link
    const card = event.target.closest('.student-story-card');
    if (!card) return;
    const index = all.indexOf(card) % cards.length;
    pick(index === picked ? -1 : index);
  });
  document.addEventListener('click', (event) => {
    if (picked >= 0 && !viewport.contains(event.target)) pick(-1);
  });
  // Sideways trackpad swipes move the row along while it is scrolling by itself.
  viewport.addEventListener('wheel', (event) => {
    if (!moving || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    event.preventDefault();
    offset = (((offset + event.deltaX) % cycle) + cycle) % cycle;
    track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    updateFocus();
  }, { passive: false });
  // A finger on the row stops it at once so it can be swiped; it carries on a little after.
  viewport.addEventListener('touchstart', () => {
    touched = true;
    clearTimeout(resumeTimer);
    stopNow();
  }, { passive: true });
  const resumeAfterTouch = () => {
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { touched = false; syncPlayback(); }, touchResumeMs);
  };
  viewport.addEventListener('touchend', resumeAfterTouch, { passive: true });
  viewport.addEventListener('touchcancel', resumeAfterTouch, { passive: true });
  viewport.addEventListener('focusin', (event) => {
    syncPlayback();
    if (keyboardInside()) event.target.closest('li')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  });
  viewport.addEventListener('focusout', () => requestAnimationFrame(syncPlayback));
  document.addEventListener('visibilitychange', syncPlayback);
  motion.addEventListener('change', () => { paused = motion.matches; syncPlayback(); });
  // ----- Manual control, on top of the automatic glide (desktop and phones) -----
  // 1) click-and-drag with a mouse (phones and trackpads already swipe natively)
  let drag = null;
  let dragged = false;
  viewport.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('a')) return;
    touched = true;
    clearTimeout(resumeTimer);
    stopNow();
    drag = { x: e.clientX, left: viewport.scrollLeft };
    dragged = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!dragged && Math.abs(dx) > 5) { dragged = true; viewport.classList.add('is-dragging'); }
    if (dragged) viewport.scrollLeft = drag.left - dx;
  });
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    drag = null;
    viewport.classList.remove('is-dragging');
    resumeAfterTouch();
  });
  // a drag is not a click: do not pop the card it ended on
  viewport.addEventListener('click', (e) => { if (dragged) { e.stopPropagation(); e.preventDefault(); dragged = false; } }, true);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncPlayback(); }).observe(viewport);
}

/* Logo strips (partners, featured in, clients): they run on their own at the reviews row's speed, each in its own
   direction (partners and clients one way, featured in the other — set in the CSS), and can be moved by hand: drag
   with the mouse, swipe on phones, or scroll sideways on a trackpad. A second after you let go they run on again,
   easing back up to speed. The list is doubled, so the strip loops without a gap. Off screen they rest.
   (Under "reduce motion" the CSS keeps a plain sideways-scrolling row instead.) */
{
  const STRIP_SPEED = 55; // px per second — keep in step with pixelsPerSecond in the reviews row
  const RESUME_AFTER = 1200; // ms after the last manual move
  if (!reduce) {
    $$('.partners-marquee').forEach((box) => {
      const track = $('.partners-track', box);
      if (!track) return;
      // its CSS direction: "reverse" runs left → right
      const dir = getComputedStyle(track).animationDirection === 'reverse' ? 1 : -1;
      track.style.animation = 'none';
      box.classList.add('is-manual');
      let loop = track.scrollWidth / 2;
      let x = dir > 0 ? -loop : 0;
      let pace = 1; // 0 … 1: eases back up after a manual move
      let held = false;
      let lastMove = 0;
      let visible = false;
      let raf = 0;
      let then = 0;
      const wrap = () => {
        if (!loop) return;
        while (x <= -loop) x += loop;
        while (x > 0) x -= loop;
      };
      const paint = () => {
        track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;
      };
      const tick = (now) => {
        raf = 0;
        const dt = then ? Math.min(0.05, (now - then) / 1000) : 0;
        then = now;
        const resting = held || now - lastMove < RESUME_AFTER;
        pace = resting ? 0 : Math.min(1, pace + dt / 0.6);
        if (pace) {
          x += dir * STRIP_SPEED * pace * dt;
          wrap();
          paint();
        }
        if (visible) raf = requestAnimationFrame(tick);
      };
      const run = () => {
        if (!raf && visible) {
          then = 0;
          raf = requestAnimationFrame(tick);
        }
      };
      const moved = (by) => {
        x += by;
        wrap();
        paint();
        lastMove = performance.now();
        pace = 0;
      };
      new IntersectionObserver(([e]) => {
        visible = e.isIntersecting;
        run();
      }).observe(box);
      new ResizeObserver(() => {
        const was = loop;
        loop = track.scrollWidth / 2;
        if (was && loop) x = (x / was) * loop;
        wrap();
        paint();
      }).observe(track);

      // drag / swipe: the strip follows the pointer; a mostly vertical move is left to the page (touch-action: pan-y)
      let pid = null;
      let sx = 0;
      let sy = 0;
      let px = 0;
      let dragging = false;
      let dragged = false;
      box.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        pid = e.pointerId;
        sx = px = e.clientX;
        sy = e.clientY;
        dragging = false;
        dragged = false;
      });
      box.addEventListener('pointermove', (e) => {
        if (e.pointerId !== pid) return;
        if (!dragging) {
          if (Math.abs(e.clientX - sx) < 6 || Math.abs(e.clientX - sx) < Math.abs(e.clientY - sy)) return;
          dragging = dragged = held = true;
          box.classList.add('is-dragging');
          box.setPointerCapture?.(pid);
        }
        moved(e.clientX - px);
        px = e.clientX;
      });
      const release = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        if (!dragging) return;
        dragging = held = false;
        box.classList.remove('is-dragging');
        lastMove = performance.now();
      };
      box.addEventListener('pointerup', release);
      box.addEventListener('pointercancel', release);
      // a drag is not a click on a logo link
      box.addEventListener('click', (e) => {
        if (dragged) {
          e.preventDefault();
          e.stopPropagation();
          dragged = false;
        }
      }, true);
      // trackpad sideways scroll (or Shift + wheel)
      box.addEventListener('wheel', (e) => {
        const by = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
        if (!by) return;
        e.preventDefault();
        moved(-by);
      }, { passive: false });
      paint();
    });
  }
}

/* ---------- Beyond the classroom ---------- */
{
  const slides = $('#activitySlides');
  const choices = $$('.activity-choices button');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const gallery = slides.closest('.activity-feature');
  let active = 0;
  let visible = false;
  let timer;
  // Phones: a story-style progress bar (one segment per activity, the current one filling while it auto-advances)
  // and a "04 / 08" counter on the photo; the chips below are one row that keeps the chosen chip in view.
  const rail = $('.activity-choices');
  const scene = slides.parentElement;
  const pad = (n) => String(n).padStart(2, '0');
  const progress = document.createElement('div');
  progress.className = 'activity-progress';
  progress.setAttribute('aria-hidden', 'true');
  progress.innerHTML = choices.map(() => '<i></i>').join('');
  const count = document.createElement('span');
  count.className = 'activity-count';
  count.setAttribute('aria-hidden', 'true');
  scene.append(progress, count);
  const segs = [...progress.children];
  let shown = -1;
  function markActivity(running) {
    if (shown !== active) {
      shown = active;
      count.innerHTML = `<b>${pad(active + 1)}</b> / ${pad(choices.length)}`;
      segs.forEach((seg, i) => seg.classList.toggle('is-done', i < active));
      // the chosen chip slides to the middle of the row (the row only, never the page)
      const chip = choices[active];
      if (rail.scrollWidth > rail.clientWidth) {
        rail.scrollTo({ left: chip.offsetLeft - (rail.clientWidth - chip.offsetWidth) / 2, behavior: motion.matches ? 'instant' : 'smooth' });
      }
    }
    // restart the filling segment each time the timer is (re)started
    segs.forEach((seg) => seg.classList.remove('is-on', 'is-run'));
    const seg = segs[active];
    void seg.offsetWidth;
    seg.classList.add('is-on');
    if (running) seg.classList.add('is-run');
  }

  function scrollToActivity(index) {
    // A neighbouring card slides in; anything further crossfades, so a click on the last chip does not sweep
    // across every card in between. The current card is cloned as a ghost on top, the strip jumps to the
    // target underneath, and the ghost fades away.
    if (!motion.matches && Math.abs(index - active) > 1 && slides.children[active]) {
      const ghost = slides.children[active].cloneNode(true);
      ghost.className = 'activity-ghost';
      ghost.setAttribute('aria-hidden', 'true');
      slides.parentElement.appendChild(ghost);
      slides.scrollTo({ left: slides.clientWidth * index, behavior: 'instant' });
      requestAnimationFrame(() => requestAnimationFrame(() => { ghost.style.opacity = '0'; }));
      ghost.addEventListener('transitionend', () => ghost.remove(), { once: true });
      setTimeout(() => ghost.remove(), 700);
      return;
    }
    slides.scrollTo({ left: slides.clientWidth * index, behavior: motion.matches ? 'instant' : 'smooth' });
  }
  function scheduleActivity() {
    clearTimeout(timer);
    // keeps cycling after a mouse or touch click; pauses only during keyboard use (a visible focus ring) and when the tab is hidden.
    // Under "reduce motion" it still cycles, jumping instead of sliding (see scrollToActivity).
    const running = visible && !document.hidden && !gallery.querySelector(':focus-visible');
    if (running) {
      timer = setTimeout(() => scrollToActivity((active + 1) % choices.length), 4500);
    }
    markActivity(running);
  }
  slides.addEventListener('scroll', () => {
    active = Math.max(0, Math.min(choices.length - 1, Math.round(slides.scrollLeft / slides.clientWidth)));
    choices.forEach((choice, i) => choice.setAttribute('aria-pressed', String(i === active)));
    scheduleActivity();
  }, { passive: true });
  choices.forEach((choice, i) => choice.addEventListener('click', () => scrollToActivity(i)));
  gallery.addEventListener('focusin', scheduleActivity);
  gallery.addEventListener('focusout', () => requestAnimationFrame(scheduleActivity));
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    scheduleActivity();
  }).observe(slides);
  document.addEventListener('visibilitychange', scheduleActivity);
  motion.addEventListener('change', scheduleActivity);

  const puzzle = $('.shape-puzzle');
  const feedback = puzzle && $('.puzzle-feedback', puzzle);
  (puzzle ? $$('.shape-answers button', puzzle) : []).forEach(button => button.addEventListener('click', () => {
    const solved = button.dataset.shape === 'square';
    feedback.textContent = solved ? 'Correct! Circle, triangle, square repeats.' : 'Try again. Look at the first three shapes.';
    puzzle.classList.toggle('is-solved', solved);
    if (solved) {
      $('.shape-sequence', puzzle).setAttribute('aria-label', 'Circle, triangle, square, repeated twice');
      $$('.shape-answers button', puzzle).forEach(choice => { choice.disabled = true; });
    }
  }));
}

/* ---------- X3 360° Growth Score: a flip card ----------
   Front: the X3 360° core with the 8 areas orbiting it. Back: one area's photo, large, with its name.
   Every flip moves on to the next area (its orbit point lights up on the front). Clicking pauses the flipping. */
{
  // last entry (optional): --fx where a square photo is centred across when it fills a card narrower than itself
  // (keeps the person in view), --pc where the orbit circle is centred; for the wide photos, --ar the shape they are
  // shown whole in (trimmed just enough to keep the person and the board/screen) and --p where that trim sits.
  // Then (optional) a tall version of the photo, used instead when the card is taller than wide (phones); --tx is
  // where that one is centred across
  const CATS = [
    ['Academics', 88, '#1b3fae', '/g3-academics.jpg', 'Student studying in a library', 'i-book', '--fx:55%'],
    ['Languages', 82, '#2f6fe0', '/g3-languages.jpg', 'Student pointing at hello written in several languages', 'i-globe', '--ar:1.3;--p:71%;--pc:5%;--tx:92%', '/g3-languages-tall.jpg'],
    ['AI Course', 91, '#5b4fd6', '/g3-ai-course.jpg', 'Student learning AI with a laptop and a small robot', 'i-chip', '--fx:64%'],
    ['Career Skills', 76, '#0f8a7a', '/g3-career-skills.jpg', 'Student presenting career skills to classmates', 'i-route', '--ar:1.4;--p:93%;--pc:34%', '/g3-career-skills-tall.jpg'],
    ['Job Ready', 70, '#1f9d6a', '/g3-job-ready.jpg', 'Graduate shaking hands at a job interview', 'i-case', '--fx:42%'],
    ['Activities', 85, '#c9852b', '/g3-activities.jpg', 'Students performing a Bharatanatyam group dance', 'i-palette'],
    ['Competitions', 64, '#c2563a', '/g3-competitions.jpg', 'Student team lifting a trophy', 'i-trophy'],
    ['Brain Games', 93, '#b03a78', '/g3-brain-games.jpg', 'Student playing chess', 'i-bolt', '--fx:44%'],
  ];
  const card = document.getElementById('g3');
  if (card) {
    document.getElementById('g3Orbit').innerHTML = CATS.map(([name, v, col, image, alt, icon, pos = ''], i) =>
      `<span class="g3-node${i === 0 ? ' is-active' : ''}" data-index="${i}" style="--a:${i * 45 - 90}deg;--c:${col};${pos}"><span class="g3-chip"><i><img src="${image}" alt="${alt}" width="900" height="900" data-ar loading="lazy" decoding="async"><svg class="g3-photo-logo" aria-hidden="true"><use href="#${icon}" /></svg></i><small>${name}</small></span></span>`).join('');
    // back face: each flip shows one category's photo large, in turn, with its name
    document.getElementById('g3Back').innerHTML = CATS.map(([name, v, col, image, alt, icon, pos = '', tall = ''], i) =>
      `<figure class="g3-shot${i === 0 ? ' is-on' : ''}${pos.includes('--ar') ? ' is-wide' : ''}${tall ? ' has-tall' : ''}" style="--c:${col};--img:url(${image});${pos}"><img src="${image}" alt="${alt}" decoding="async">${tall ? `<img class="g3-tall" src="${tall}" alt="" loading="lazy" decoding="async">` : ''}<figcaption><span class="g3-shot-ic"><svg aria-hidden="true"><use href="#${icon}" /></svg></span><span class="g3-shot-t"><small>X3 360° · ${i + 1}/${CATS.length}</small><b>${name}</b></span></figcaption></figure>`).join('');
    const shots = [...card.querySelectorAll('.g3-shot')];
    let back = false;
    const orbitNodes = [...card.querySelectorAll('.g3-node')];
    let timer = 0;
    let visible = false;
    let point = 0;
    // the orbit point changes at once, but the back photo is swapped only after the card has finished turning to the
    // front (0.9s), so the next area's photo never shows through while the current one is still turning away
    const SWAP_MS = 950;
    let swapTimer = 0;
    const showShot = () => shots.forEach((shot, n) => shot.classList.toggle('is-on', n === point));
    const showPoint = (i) => {
      point = i;
      orbitNodes.forEach((node, n) => node.classList.toggle('is-active', n === i));
      clearTimeout(swapTimer);
      swapTimer = setTimeout(showShot, SWAP_MS);
    };
    const set = (b) => {
      // turning to the back: make sure the photo matches the lit point before it comes into view
      if (b) { clearTimeout(swapTimer); showShot(); }
      // each return to the front moves to the next point, so every flip shows a new photo
      if (!b && back) showPoint((point + 1) % CATS.length);
      back = b;
      card.classList.toggle('is-back', b);
    };
    // the card flips every 2s. A click (or tap) pauses it on the side showing so it can be read; it starts flipping
    // again when the mouse moves off the card (on touch, after a short reading pause).
    const FLIP_MS = 2000;
    const TAP_HOLD_MS = 6000;
    let held = false;
    const loop = (wait = FLIP_MS) => {
      clearTimeout(timer);
      if (!visible || reduce || held) return;
      timer = setTimeout(() => { set(!back); loop(); }, wait);
    };
    card.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && held) { held = false; loop(); } });
    card.addEventListener('click', (e) => {
      held = true;
      clearTimeout(timer);
      if (e.pointerType && e.pointerType !== 'mouse') timer = setTimeout(() => { held = false; set(!back); loop(); }, TAP_HOLD_MS);
    });
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      card.classList.toggle('is-live', visible);
      if (!visible) { clearTimeout(timer); held = false; set(false); } else loop();
    }, { threshold: 0.35 }).observe(card);
  }
}

/* ---------- Job readiness: clickable tabs that also rotate on their own ---------- */
{
  const tabs = $$('#readyTabs [role="tab"]');
  const views = tabs.map((t) => $('#' + t.getAttribute('aria-controls')));
  const mock = $('#readyMock');
  const interview = $('#rp-1');
  const audio = $('#mockAudio');
  const listen = $('#mockListen');
  let cur = 1;
  let timer = null;
  let inView = false;
  let holdInterview = false;
  let phaseTimer;
  let seconds = 0;
  function setPhase(answer) {
    seconds = 0;
    interview.classList.toggle('is-answer', answer);
    $('#mockStatus').textContent = answer ? 'Your turn — answer out loud' : 'Interviewer is asking…';
    $('#mockFoot').textContent = answer ? 'Practice time' : 'Speaking';
    $('#mockTime').textContent = '0:00';
  }
  function syncInterview() {
    clearInterval(phaseTimer);
    audio.pause();
    setPhase(false);
    if (!inView || interview.hidden || document.hidden) return;
    phaseTimer = setInterval(() => {
      if (!audio.paused) return;
      seconds++;
      if (interview.classList.contains('is-answer')) {
        if (seconds >= 5) setPhase(false);
        else $('#mockTime').textContent = `0:${String(seconds).padStart(2, '0')}`;
      } else if (seconds >= 3) setPhase(true);
    }, 1000);
  }
  listen.addEventListener('click', () => {
    if (!audio.paused) {
      audio.pause();
      setPhase(true);
      return;
    }
    holdInterview = true;
    restart();
    setPhase(false);
    audio.currentTime = 0;
    audio.play().catch((error) => {
      if (error.name !== 'AbortError') listen.textContent = 'Retry audio';
    });
  });
  audio.addEventListener('play', () => { listen.textContent = 'Stop audio'; });
  audio.addEventListener('pause', () => { listen.textContent = 'Hear question'; });
  audio.addEventListener('ended', () => setPhase(true));
  document.addEventListener('visibilitychange', syncInterview);
  function show(i, focus = false) {
    cur = (i + tabs.length) % tabs.length;
    holdInterview = false;
    tabs.forEach((t, j) => {
      const on = j === cur;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      views[j].hidden = !on;
    });
    if (focus) tabs[cur].focus();
    if (!reduce) gsap.fromTo(views[cur], { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: 0.4, ease: 'power2.out' });
    syncInterview();
    restart();
  }
  function restart() {
    clearTimeout(timer);
    // restart the progress bar animation on the active tab
    tabs.forEach((t) => t.classList.remove('is-timing'));
    if (!inView || holdInterview) return;
    const interval = interview.hidden ? 7500 : 8000;
    void tabs[cur].offsetWidth;
    tabs[cur].classList.add('is-timing');
    tabs[cur].style.setProperty('--rt', `${interval}ms`);
    timer = setTimeout(() => show(cur + 1), interval);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(i));
    t.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      show(i + d, true);
    });
  });
  new IntersectionObserver(([en]) => {
    if (inView === en.isIntersecting) return;
    inView = en.isIntersecting;
    syncInterview();
    restart();
  }, { threshold: 0.35 }).observe(mock);
  show(1);
}


/* ---------- Footer year ---------- */
{
  const y = $('#year');
  if (y) y.textContent = new Date().getFullYear();
}

/* ---------- FAQ: topic filter + one answer open at a time ---------- */
{
  const btns = $$('.faq-filter button');
  const items = $$('.faq-list details');
  const more = $('#faqMore');
  // "All" shows the first six questions (three per column on wide screens, so neither column is left short)
  // and a "Show all" button; a topic shows all of its questions
  const FIRST_FEW = 6;
  let cat = 'all';
  let expanded = false;
  const paint = () => {
    const inCat = items.filter((d) => cat === 'all' || d.dataset.cat === cat);
    const cut = cat === 'all' && !expanded && inCat.length > FIRST_FEW + 1;
    items.forEach((d) => {
      const show = inCat.includes(d) && (!cut || inCat.indexOf(d) < FIRST_FEW);
      d.hidden = !show;
      if (!show) d.open = false;
    });
    if (more) {
      more.hidden = !(cat === 'all' && inCat.length > FIRST_FEW + 1);
      more.setAttribute('aria-expanded', String(expanded));
      more.textContent = expanded ? 'Show fewer questions' : `Show all ${inCat.length} questions`;
    }
  };
  btns.forEach((b) =>
    b.addEventListener('click', () => {
      cat = b.dataset.cat;
      expanded = false;
      btns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      paint();
    })
  );
  more?.addEventListener('click', () => {
    expanded = !expanded;
    paint();
    if (!expanded) glideTo($('#faq'));
  });
  paint();
  items.forEach((d) =>
    d.addEventListener('toggle', () => {
      if (d.open) items.forEach((o) => o !== d && (o.open = false));
    })
  );
}


/* ---------- Book input: wheel / swipe / keys → one chapter per gesture ---------- */
// Inside the book the page does not free-scroll: every gesture plays exactly one chapter at its own pace.
let gestureUntil = 0;
let lastWheelAt = 0;
function inBook() {
  return false; // the book plays only in the tour popup; page scroll is never captured
  // eslint-disable-next-line no-unreachable
  const st = journeyST;
  if (!st) return false;
  const y = window.scrollY;
  return y >= st.start - 2 && y < st.end - 4;
}
function bookGesture(dir) {
  if (viewerOpen) return true;
  if (!journeyCtl || !inBook()) return false;
  journeyCtl.gesture(dir);
  return true;
}
/* ---------- First section -> second section ----------
   Plain scrolling: no snap to the second section and no hold. Its story (evolve.js) plays by itself once half
   of the section is on screen, while the page keeps scrolling as usual. */

// Lenis hook (wheel/trackpad/touch). Return false = swallow.
function onVirtualScroll({ deltaY, event }) {
  if (viewerOpen || navLinks.classList.contains('is-open')) return true; // The overlay handles its own input.
  // A sideways swipe over the hero strip (trackpad, or Shift + wheel) moves the strip and nothing else. Without
  // this, the little up/down drift in every sideways swipe scrolled the page, and the strip itself stayed put.
  if (event && event.type === 'wheel' && event.target instanceof Element) {
    const strip = event.target.closest('.hx-ticker.is-manual');
    if (strip && Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      if (event.cancelable) event.preventDefault();
      strip.scrollLeft += event.deltaX;
      return false;
    }
  }
  // The gallery globe: while a sideways swipe or a finger is turning it (gallery.js marks it), the page stays put.
  if (event && event.target instanceof Element && event.type !== 'touchend' && event.type !== 'touchcancel') {
    const turning = event.target.closest('#glGlobe');
    if (turning && (turning.classList.contains('is-drag') || turning.classList.contains('is-wheel'))) {
      if (event.cancelable) event.preventDefault();
      return false;
    }
  }
  if (whoCtl && whoCtl(deltaY, event)) return false; // the "Who it's for" map plays one step per gesture
  if (event && event.type && event.type.startsWith('touch')) return touchFlick(event);
  if (!journeyCtl || !inBook()) return true;
  // Lenis returns early when we return false WITHOUT cancelling the event, so the browser would still
  // scroll natively underneath the chapter player — cancel it here.
  if (event && event.cancelable) event.preventDefault();
  // entering the book with smooth-scroll momentum (e.g. coming up from below): stop the glide right here
  if (lenis && !programmatic && !journeyCtl.isBusy() && lenis.isScrolling === 'smooth') lenis.scrollTo(window.scrollY, { immediate: true, force: true });
  // While a chapter plays, input is ignored. As soon as it finishes, continued scrolling plays the next one
  // (tiny momentum tails are ignored so a trackpad flick doesn't run on by itself).
  if (Math.abs(deltaY) < 4) return false; // ignore faint momentum tails
  const now = performance.now();
  // one flick = one step: events closer than 260ms belong to the same flick
  const newFlick = now - lastWheelAt > 260;
  lastWheelAt = now;
  if (newFlick || !journeyCtl.isBusy()) {
    if (now >= gestureUntil) {
      bookGesture(deltaY > 0 ? 1 : -1);
      gestureUntil = now + 280;
    }
  }
  return false;
}
// Touch: no native scrolling inside the book; a swipe decides the direction
{
  let y0 = null;
  window.addEventListener(
    'touchstart',
    (e) => {
      y0 = e.touches[0].clientY;
    },
    { passive: true }
  );
  window.addEventListener(
    'touchmove',
    (e) => {
      if (journeyCtl && inBook()) e.preventDefault();
    },
    { passive: false }
  );
  window.addEventListener(
    'touchend',
    (e) => {
      if (y0 == null) return;
      const dy = y0 - e.changedTouches[0].clientY;
      y0 = null;
      if (Math.abs(dy) > 30) bookGesture(dy > 0 ? 1 : -1);
    },
    { passive: true }
  );
}
// Keyboard
window.addEventListener('keydown', (e) => {
  const down = ['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key);
  const up = ['ArrowUp', 'PageUp'].includes(e.key);
  if (!down && !up) return;
  if (e.target.closest('input, textarea, select, button, a, [contenteditable]')) return;
  if (!inBook()) return;
  e.preventDefault();
  bookGesture(down ? 1 : -1);
});

/* ---------- X3 Card thickness: a solid rounded slab of stacked layers (no separate edge strips,
   which left gaps at the rounded corners and showed as a loose border while turning) ---------- */
$$('.v3-card').forEach((card) => {
  card.querySelectorAll('.v3-edge-l, .v3-edge-r, .v3-edge-t, .v3-edge-b').forEach((e) => e.remove());
  const N = 8;
  for (let i = 1; i < N; i++) {
    const l = document.createElement('span');
    l.className = 'v3-f v3-layer';
    l.style.setProperty('--i', String(i / N));
    card.appendChild(l);
  }
});

/* ---------- 3D viewer: X3 Passport, X3 Card, X3 badge ---------- */
{
  const dlg = $('#v3Dlg');
  const stage = $('#v3Stage');
  const rig = $('#v3Rig');
  const nameEl = $('#v3Name');
  const NAMES = { passport: 'X3 Passport', card: 'X3 Card', badge: 'AI Pin Badge' };
  const POSE = { passport: { rx: -8, ry: -26 }, card: { rx: -14, ry: -22 }, badge: { rx: -6, ry: -18 } };
  const V = { rx: 0, ry: 0 };
  let cur = 'passport';
  let auto = !reduce;
  let raf = 0;
  let last = 0;
  let idleUntil = 0;
  let vel = 0;
  let drag = null;

  // the badge gets a solid rim from stacked discs
  const badge = $('.v3-badge', dlg);
  for (let i = 1; i < 14; i++) {
    const l = document.createElement('div');
    l.className = 'v3-f v3-layer';
    l.style.setProperty('--i', String(i / 14));
    badge.appendChild(l);
  }

  const apply = () => {
    V.rx = Math.max(-60, Math.min(60, V.rx));
    rig.style.transform = `rotateX(${V.rx}deg) rotateY(${V.ry}deg)`;
    const a = ((V.ry % 360) + 360) % 360;
    rig.style.setProperty('--sh', `${100 - (a / 360) * 200}%`);
  };
  const turn = (to, dur = 0.9) => {
    gsap.killTweensOf(V);
    vel = 0;
    idleUntil = performance.now() + (dur + 2) * 1000;
    gsap.to(V, { ...to, duration: reduce ? 0.01 : dur, ease: 'power3.out', onUpdate: apply });
  };

  function show(which) {
    cur = which;
    $$('.v3-obj', dlg).forEach((o) => (o.hidden = o.dataset.obj !== which));
    $$('[data-v3-tab]', dlg).forEach((t) => {
      const on = t.dataset.v3Tab === which;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    nameEl.textContent = NAMES[which];
    gsap.killTweensOf(V);
    Object.assign(V, { rx: POSE[which].rx, ry: 0 }); // facing front
    apply();
    vel = 0;
    idleUntil = performance.now() + 900; // a beat on the front, then the slow turn begins
  }

  function tick(now) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    if (drag || gsap.isTweening(V)) return;
    if (Math.abs(vel) > 2) {
      V.ry += vel * dt; // fling momentum
      vel *= Math.pow(0.05, dt);
      apply();
    } else if (auto && now > idleUntil) {
      V.ry += 32 * dt; // brisk turn: one full spin about every 11s
      V.rx += (POSE[cur].rx - V.rx) * Math.min(1, dt * 1.5);
      apply();
    }
  }

  openViewer = (which = 'passport') => {
    if (dlg.open) return show(which);
    setMenu(false);
    viewerOpen = true;
    lenis?.stop();
    dlg.showModal();
    show(which);
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
    stage.focus({ preventScroll: true });
  };
  dlg.addEventListener('close', () => {
    viewerOpen = false;
    cancelAnimationFrame(raf);
    gsap.killTweensOf(V);
    lenis?.start();
  });
  $('[data-v3-close]', dlg).addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => e.target === dlg && dlg.close()); // click outside the panel

  $$('[data-view3d]').forEach((el) =>
    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openViewer(el.dataset.view3d);
    })
  );

  // tabs (click + arrow keys)
  const tabs = $$('[data-v3-tab]', dlg);
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.v3Tab));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus();
      show(n.dataset.v3Tab);
    });
  });


  // drag to rotate (mouse, pen, touch)
  stage.addEventListener('pointerdown', (e) => {
    gsap.killTweensOf(V);
    drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    vel = 0;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const now = performance.now();
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    V.ry += dx * 0.5;
    V.rx -= dy * 0.3;
    const dt = Math.max(8, now - drag.t) / 1000;
    vel = vel * 0.6 + ((dx * 0.5) / dt) * 0.4;
    Object.assign(drag, { x: e.clientX, y: e.clientY, t: now });
    apply();
  });
  const release = () => {
    if (!drag) return;
    if (performance.now() - drag.t > 120) vel = 0; // held still before letting go: no fling
    vel = Math.max(-900, Math.min(900, vel));
    drag = null;
    idleUntil = performance.now() + 2500;
    stage.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  // keyboard: left/right turn 45deg, up/down tilt
  stage.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: { ry: V.ry - 45 }, ArrowRight: { ry: V.ry + 45 }, ArrowUp: { rx: V.rx + 15 }, ArrowDown: { rx: V.rx - 15 } }[e.key];
    if (!k) return;
    e.preventDefault();
    turn(k, 0.6);
  });
}

/* ---------- Hero ---------- */
// Hero kit card: the kit and "Check price", with no price and no offers on it (both are in the pricing section alone);
// its button is a link to that section, written in the page (#pricing).
// Under the pricing section's price, the offers (coupon codes shown on the site — see coupon-offers.js), as shopping apps list them:
// one ticket per offer with what it takes off and its code (or, for a bank or UPI offer, the way of paying it is
// for) — no description line and no prices here. Apply shows that offer's price in the price card above, and
// Buy now then opens checkout with the code already applied (…&coupon=CODE). Only the codes switched to "Show on the
// website" in the admin console are listed; the strip stays hidden while there are none. The tickets arrive when the
// strip (#kopOffers) scrolls into view. Under them a code can be typed (#kopCode): it does the same.
{
  // Set to false to hide the offer tickets on the home page (checkout still lists them; a typed code still works here).
  const OFFERS_ON_HOME = true;
  const box = $('#kopOffers');
  const list = $('#kopOffersList');
  const count = $('#kopOffersCount');
  const buy = $('#pricing .kit-offer-order');
  const card = $('#pricing .kop-one');
  const price = Number($('#pricing .kop-one [data-inr]')?.dataset.inr) || 5000; // the kit's price, as the pricing section has it
  affordability({ amount: () => price })(); // EMI and pay later for that price, inside the price card (Razorpay's widget; rupee prices only)
  if (buy && card) {
    // An offer — Apply on a ticket, or a code typed under them — does not leave the page: the price card shows the
    // offer price (the price it was, struck off, with what is saved beside it) and Buy now opens checkout with that
    // code already applied. Pressing the applied ticket again, or Remove, takes it off.
    const plainHref = buy.getAttribute('href');
    const priceEl = card.querySelector('.kop-price > b');
    const wasEl = card.querySelector('.kop-was');
    const saveEl = card.querySelector('.kop-save');
    const fxNote = $('#pricing [data-fx-note]');
    const thumb = card.querySelector('img.kop-thumb');
    const whoB = card.querySelector('.kop-who b');
    const whoS = card.querySelector('.kop-who small');
    const plain = { was: wasEl?.innerHTML, save: saveEl?.textContent, name: whoB?.textContent, has: whoS?.textContent };
    // a code kept to one offer (a pack or a family combo): the card becomes that offer — its boxes, name and price
    const kitsPic = (it) => {
      const n = Math.min(12, it.students + it.parents);
      const cols = n <= 2 ? n : n <= 4 ? 2 : n <= 6 ? 3 : 5;
      return `<span class="kop-thumb kop-kits" style="--c:${cols}" aria-hidden="true">${'<img src="/kit-box-closed-x3.webp" alt="" width="400" height="311" decoding="async" />'.repeat(n)}</span>`;
    };
    const whoOf = (it) => [it.students && `${it.students} Student${it.students > 1 ? 's' : ''}`, it.parents && `${it.parents} Parent${it.parents > 1 ? 's' : ''}`].filter(Boolean).join(' + ');
    const form = $('#kopCode');
    const input = $('#kopCodeInput');
    const codeBtn = $('#kopCodeBtn');
    const codeMsg = $('#kopCodeMsg');
    const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>';
    const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.600 4.600 4.600L19 7.400" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>';
    const offText = (o) => (o.type === 'percent' ? `${o.value}%` : money(o.value));
    const nameOf = (o) => (o.pay ? payTitle(o.pay) : o.code);
    let applied = null; // the offer in the price card: { code, saving, fee (delivery and handling charged with it, rupees), pay, base and item (a code kept to one offer: that offer's price, and its name and kits) }
    const say = (text, kind = '') => {
      if (!codeMsg) return;
      codeMsg.textContent = text;
      codeMsg.className = `kop-code-msg${kind ? ` is-${kind}` : ''}`;
    };
    const paint = () => {
      const o = applied;
      list?.querySelectorAll('.hxo-tk').forEach((tk) => {
        const on = tk.dataset.code === o?.code;
        const b = tk.querySelector('.hxo-apply');
        tk.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', String(on));
        b.innerHTML = on ? `${TICK}Applied` : `Apply${ARROW}`;
      });
      // (a code for any order is used on the kit at this card's price — the student price takes no code on top; a
      // code kept to an offer opens the student offers, with that offer already in the order)
      const to = new URL(plainHref, location.origin);
      if (o) to.searchParams.set('coupon', o.code);
      buy.setAttribute('href', to.pathname + to.search);
      // under the code box: what is applied, with Remove
      if (codeMsg && o) {
        codeMsg.className = 'kop-code-msg is-ok';
        codeMsg.innerHTML = `<span>${TICK}<b>${escOffer(nameOf(o))}</b> applied · you save ${escOffer(money(o.saving))}</span><button type="button" class="kop-code-x" data-remove>Remove</button>`;
      }
      if (!priceEl || !wasEl) return;
      // (a code set to charge delivery and handling adds them, as checkout does)
      const base = o?.base ?? price;
      const pay = o ? base - o.saving + o.fee : price;
      priceEl.dataset.inr = pay;
      priceEl.textContent = money(pay);
      wasEl.innerHTML = o ? `<s>${escOffer(money(base))}</s><em>${escOffer(money(o.saving))} off</em>` : plain.was;
      // a pack: what one kit comes to after the coupon, under the pack's price ("₹1,846.50 per kit · 4 kits")
      card.querySelector('.kop-each')?.remove();
      const kits = o?.item ? o.item.students + o.item.parents : 0;
      if (kits > 1) {
        const each = pay / kits;
        // (paise only when a kit does not come to whole rupees; other currencies are rounded as all prices are)
        const eachText = isForeign() || Number.isInteger(each) ? money(Math.round(each)) : '₹' + each.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        // (a row of its own under the price, so that the pack's name keeps its room on a phone)
        priceEl.parentElement.insertAdjacentHTML('afterend', `<span class="kop-each"><b>${escOffer(eachText)}</b> per kit · ${kits} kits</span>`);
      }
      // the picture and the name: the offer the code is for, or the kit again
      card.querySelector('.kop-kits')?.remove();
      if (thumb) thumb.hidden = !!o?.item;
      if (o?.item && thumb) thumb.insertAdjacentHTML('afterend', kitsPic(o.item));
      if (whoB) whoB.textContent = o?.item ? o.item.name : plain.name;
      // (on a phone only who it is for: the list of what is inside would crowd the price)
      if (whoS) whoS.innerHTML = o?.item ? `${escOffer(whoOf(o.item))}<span class="kop-has"> · ${o.item.students ? 'X3 Card · X3 Passport · X3 Badge' : 'X3 Card'}</span>` : escOffer(plain.has);
      if (saveEl) saveEl.textContent = o ? `${nameOf(o)} applied${o.pay ? ` · ${payNeed(o.pay)}` : ''}${o.fee ? ` · incl. ${money(o.fee)} delivery and handling` : ''}` : plain.save;
      if (fxNote) (fxNote.dataset.fxNote = pay), paintPrices(fxNote.parentElement);
      card.classList.toggle('has-offer', !!o);
      if (o) {
        // the new price lands with a small pop (not with "reduce motion": the stylesheet leaves it still)
        priceEl.classList.remove('is-new');
        void priceEl.offsetWidth;
        priceEl.classList.add('is-new');
      }
    };
    const setOffer = (o) => {
      applied = o;
      if (!o) say('');
      paint();
    };
    priceEl?.parentElement.setAttribute('aria-live', 'polite'); // (the new price is read out)

    // A typed code: the server says what it takes off this kit (/api/coupons/check — the same check checkout makes),
    // so a code that is not listed on the site works too.
    // A code kept to one offer (the server names it: packs) is not an error here: it is asked again for that offer,
    // and the card shows that offer at its final price. Checkout then opens with that offer already in the order.
    let asking = 0;
    const ask = (body) => fetch('/api/coupons/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ r, d: await r.json().catch(() => ({})) }));
    async function tryCode(code) {
      const mine = ++asking;
      if (codeBtn) (codeBtn.disabled = true), (codeBtn.textContent = 'Checking…');
      try {
        await loadCurrency(); // (the saving is shown in the visitor's currency)
        let { r, d } = await ask({ code, plan: 'kit-single' });
        if (!r.ok && Array.isArray(d.packs) && d.packs.length) ({ r, d } = await ask({ code, plan: 'kit', student: true, pack: d.packs[0] }));
        if (mine !== asking) return;
        if (!r.ok || !d.discount) {
          if (applied) setOffer(null);
          say(d.error || (r.status === 429 ? 'Too many tries. Please wait a few minutes and try again.' : 'Could not check this coupon. Please try again.'), 'bad');
          input?.select();
        } else {
          if (input) input.value = '';
          const fee = Number(d.fees) || 0;
          // a code kept to an offer sets a kit's price off the kit's one price (₹5,000 → ₹1,900): the card strikes
          // that price for every kit of the offer, and shows what the kits come to with the code
          const kits = d.item ? d.item.students + d.item.parents : 0;
          const base = d.item ? (d.each && d.kitMrp ? d.kitMrp * kits : d.amount + d.discount - fee) : 0;
          setOffer({ code: d.code, saving: d.item ? base - (d.amount - fee) : d.discount, fee, pay: d.pay || null, ...(d.item ? { base, item: d.item } : {}) });
        }
      } catch {
        if (mine === asking) say('Could not check this coupon. Check your connection and try again.', 'bad');
      } finally {
        if (mine === asking && codeBtn) (codeBtn.disabled = false), (codeBtn.textContent = 'Apply');
      }
    }
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = input.value.trim().toUpperCase();
      if (!code) {
        say('Enter a coupon code.', 'bad');
        return input.focus();
      }
      tryCode(code);
    });
    input?.addEventListener('input', () => !applied && say(''));
    form?.addEventListener('click', (e) => {
      if (!e.target.closest('[data-remove]')) return;
      setOffer(null);
      input.focus();
    });

    // A ticket is a coupon: scissors on its tear line, and the code in a dashed slip that copies it when pressed
    // ("Copied" shows in the caption for a moment).
    const CUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3" /><path d="M8.12 8.12 12 12" /><path d="M20 4 8.12 15.88" /><circle cx="6" cy="18" r="3" /><path d="M14.8 14.8 20 20" /></svg>';
    const COPY = '<svg class="hxo-cp" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.2" /><path d="M5 15V6.2A2.2 2.2 0 0 1 7.2 4H15" /></svg><svg class="hxo-ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>';
    const copyCode = async (slip) => {
      const code = slip.dataset.copy;
      let ok = false;
      try {
        await navigator.clipboard.writeText(code);
        ok = true;
      } catch {
        // (no clipboard here: the older way, through a hidden field)
        const t = document.createElement('textarea');
        t.value = code;
        t.setAttribute('readonly', '');
        t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.append(t);
        t.select();
        try { ok = document.execCommand('copy'); } catch {}
        t.remove();
      }
      if (!ok) return;
      const main = slip.closest('.hxo-main');
      [slip, main].forEach((el) => el.classList.add('is-copied'));
      slip.setAttribute('aria-label', `Copied coupon code ${code}`);
      clearTimeout(slip.copyTimer);
      slip.copyTimer = setTimeout(() => {
        [slip, main].forEach((el) => el.classList.remove('is-copied'));
        slip.setAttribute('aria-label', `Copy coupon code ${code}`);
      }, 1600);
    };

    // The tickets: only the codes switched to "Show on the website" in the admin console.
    if (OFFERS_ON_HOME && box && list) {
      Promise.all([loadOffers(), loadCurrency()]).then(([{ items, fee }]) => {
        const offers = rankOffers(items, price).filter((o) => o.saving > 0 || o.packs?.length).slice(0, 6); // (a code kept to an offer: its saving is asked for on Apply)
        if (!offers.length) return;
        list.innerHTML = offers
          .map((o, i) => `<li class="hxo-tk" style="--i:${i}" data-code="${escOffer(o.code)}">
            <span class="hxo-stub"><b>${escOffer(offText(o))}</b><small>OFF</small></span>
            <span class="hxo-main"><span class="hxo-cut" aria-hidden="true">${CUT}</span>${o.note ? `<small class="hxo-note">${escOffer(o.note)}</small>` : ''}${o.pay
              ? `<b class="hxo-code is-pay">${payIcon(o.pay)}${escOffer(payTitle(o.pay))}</b>`
              : `<button type="button" class="hxo-code" data-copy="${escOffer(o.code)}" aria-label="Copy coupon code ${escOffer(o.code)}">${escOffer(o.code)}${COPY}</button>`}</span>
            <button type="button" class="hxo-apply" data-code="${escOffer(o.code)}" aria-pressed="false" aria-label="${escOffer(nameOf(o))}: ${escOffer(offText(o))} off${o.pay ? `, ${escOffer(payNeed(o.pay).toLowerCase())}` : ''}">Apply${ARROW}</button>
          </li>`)
          .join('');
        list.addEventListener('click', (e) => {
          const slip = e.target.closest('button.hxo-code');
          if (slip) return void copyCode(slip);
          const b = e.target.closest('.hxo-apply');
          if (!b) return;
          const o = offers.find((x) => x.code === b.dataset.code);
          ++asking; // (a typed code still being checked no longer counts)
          if (input) input.value = '';
          if (!o || applied?.code === o.code) return setOffer(null);
          if (o.packs?.length) return void tryCode(o.code);
          setOffer({ code: o.code, saving: o.saving, fee: o.fees ? fee : 0, pay: o.pay || null });
        });
        if (applied) paint(); // (a code typed before the tickets arrived)
        if (count) count.textContent = offers.length > 1 ? `${offers.length} offers · swipe` : '';
        box.classList.toggle('is-many', offers.length > 1);
        box.hidden = false;
        const show = () => requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('is-in'))); // opens, then the tickets arrive in turn
        if ('IntersectionObserver' in window) {
          const io = new IntersectionObserver((seen) => {
            if (!seen.some((e) => e.isIntersecting)) return;
            io.disconnect();
            show();
          }, { threshold: 0.25 });
          io.observe(box);
        } else show();
      });
    }
  }
}
// Hero eyebrow: the live number of users — the number of kits in paid orders, from the server (/api/enrolled). The box is on the
// page from the start: it shows the number this browser saw last time straight away (or a soft placeholder on a
// first visit), then the fresh number as soon as the server answers. It is asked for again every minute and whenever
// the tab is looked at again, so it goes up as orders are paid; a rise counts up on screen.
{
  const box = $('#hxEnrolled');
  const num = $('#hxEnrolledNum');
  if (box && num) {
    const KEY = 'x3-enrolled';
    let shown = 0;
    let frame = 0;
    let onScreen = 0; // the figure on screen right now (mid-count included)
    const paint = (n) => {
      onScreen = n;
      num.textContent = Math.round(n).toLocaleString('en-IN'); // "1,50,001"
    };
    const show = (count) => {
      if (!Number.isFinite(count) || count < 1 || count === shown) return;
      box.hidden = false;
      box.classList.remove('is-wait');
      $('#hxEnrolledWord').textContent = count === 1 ? 'user' : 'users';
      cancelAnimationFrame(frame);
      const from = shown;
      shown = count;
      // counts up when it first appears (from 0, 2.8 s) and on every later rise (from the figure on screen, 1.2 s);
      // a fresher figure arriving mid-count carries on from wherever the count has got to
      const at = from ? onScreen : 0;
      if (reduce || count < at) return paint(count);
      const dur = from ? 1200 : 2800;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / dur);
        paint(at + (count - at) * (1 - (1 - t) ** 3));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    try {
      show(Number(localStorage.getItem(KEY)));
    } catch {}
    const load = () =>
      fetch('/api/enrolled')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const count = Number(d?.count);
          if (count >= 1) {
            show(count);
            try {
              localStorage.setItem(KEY, String(count));
            } catch {}
          } else if (!shown) box.hidden = true; // no number at all: no empty box
        })
        .catch(() => {
          if (!shown) box.hidden = true;
        });
    load();
    setInterval(() => !document.hidden && load(), 60000);
    document.addEventListener('visibilitychange', () => !document.hidden && load());
  }
}
// hero quantity + orange Order Now (the quantity carries through to checkout)
{
  const MAX = 10;
  let q = 1;
  const out = $('#hxQty');
  const buy = $('#hxBuy');
  const minus = $('#hxQtyMinus');
  const plus = $('#hxQtyPlus');
  if (out && buy) {
    const paint = () => {
      out.textContent = q;
      buy.href = `/checkout?qty=${q}`;
      buy.setAttribute('aria-label', `Order now — ${q} kit${q > 1 ? 's' : ''}`);
      minus.disabled = q <= 1;
      plus.disabled = q >= MAX;
    };
    minus.addEventListener('click', () => ((q = Math.max(1, q - 1)), paint()));
    plus.addEventListener('click', () => ((q = Math.min(MAX, q + 1)), paint()));
    paint();
  }
}
// Hero strip: it runs by itself, and can also be moved by hand — swipe on a phone, drag with the mouse,
// two-finger scroll on a trackpad, arrow keys when it has focus. It carries on a moment after you let go.
// (With "reduce motion" on, the CSS already leaves it still and swipeable, so nothing is needed here.)
{
  const strip = $('.hx-ticker');
  const first = strip && $('.hx-feats', strip);
  if (strip && first && !reduce) {
    const phone = window.matchMedia('(max-width: 899.98px) and (orientation: portrait)');
    let W = 0; // width of one copy of the list
    let pos = 0; // where the row is — kept here with decimals, because browsers round scrollLeft
    let hover = false;
    let press = false;
    let focus = false;
    let seen = true;
    let idleUntil = 0; // stand still until then (just after a swipe or a trackpad scroll)
    let drag = null; // mouse drag: { x, from, id, held }
    let moved = 0; // how far the mouse travelled during the last press
    let last = 0;

    // The row is kept between half a list and one and a half lists in, so there is always more to pull
    // in either direction; stepping one whole list left or right shows exactly the same picture.
    const centre = () => {
      while (pos < W / 2) pos += W;
      while (pos >= W * 1.5) pos -= W;
    };
    const put = () => (strip.scrollLeft = pos);
    const measure = () => {
      const w = first.getBoundingClientRect().width;
      if (!w) return;
      // enough copies to fill the width from the furthest position
      const need = Math.ceil(1.5 + strip.clientWidth / w);
      while (strip.children.length < need) strip.append(strip.lastElementChild.cloneNode(true));
      pos = W ? (pos / W) * w : w;
      W = w;
      centre();
      put();
    };
    strip.classList.add('is-manual');
    strip.tabIndex = 0;
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'What you get — scroll sideways for more');
    measure();
    new ResizeObserver(measure).observe(first);
    window.addEventListener('resize', measure);
    new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(strip);

    // any scrolling that is not ours is the visitor's: follow it and wait a moment before moving on
    strip.addEventListener(
      'scroll',
      () => {
        const x = strip.scrollLeft;
        if (Math.abs(x - pos) < 2) return;
        pos = x;
        idleUntil = performance.now() + 1600;
        // reached an end of the copies: step one list over (same picture) so it never runs out
        const max = strip.scrollWidth - strip.clientWidth;
        const jump = x < 1 ? W : x > max - 1 ? -W : 0;
        if (jump) {
          pos += jump;
          if (drag) drag.from += jump;
          put();
        }
      },
      { passive: true }
    );
    strip.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (hover = true));
    strip.addEventListener('pointerleave', () => (hover = false));
    // only keyboard focus holds the row still: a click or tap also focuses it, and it then stayed paused
    // until the visitor clicked somewhere else
    strip.addEventListener('focusin', (e) => (focus = e.target.matches(':focus-visible')));
    strip.addEventListener('focusout', () => (focus = false));
    strip.addEventListener('touchstart', () => (press = true), { passive: true });
    const release = () => {
      press = false;
      idleUntil = performance.now() + 1600;
    };
    strip.addEventListener('touchend', release, { passive: true });
    strip.addEventListener('touchcancel', release, { passive: true });
    // mouse: grab the row and pull it
    strip.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      centre();
      put();
      drag = { x: e.clientX, from: pos, id: e.pointerId, held: false };
      moved = 0;
      press = true;
    });
    strip.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      moved = Math.max(moved, Math.abs(dx));
      // the row is only "grabbed" once the mouse has really moved, so a plain click still reaches a link in it
      if (!drag.held && moved > 4) {
        drag.held = true;
        strip.setPointerCapture(drag.id);
        strip.classList.add('is-dragging');
      }
      if (drag.held) strip.scrollLeft = drag.from - dx;
    });
    const drop = () => {
      if (!drag) return;
      drag = null;
      strip.classList.remove('is-dragging');
      release();
    };
    strip.addEventListener('pointerup', drop);
    strip.addEventListener('pointercancel', drop);
    window.addEventListener('pointerup', drop);
    strip.addEventListener('dragstart', (e) => e.preventDefault());
    // letting go after a drag is not a click on whatever happens to be under the mouse
    strip.addEventListener(
      'click',
      (e) => {
        if (moved > 6) {
          e.preventDefault();
          e.stopPropagation();
        }
        moved = 0;
      },
      true
    );

    const run = (now) => {
      const dt = Math.min(50, now - last);
      last = now;
      if (W && seen && !document.hidden && !hover && !press && !focus && now > idleUntil) {
        pos += (W / (phone.matches ? 36 : 44)) * (dt / 1000); // one full list in 44 s (36 s on phones), as before
        centre();
        put();
      }
      requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }
}
// Google reviews in the strip: the real rating and review count from Google, when the server has them
// (GOOGLE_PLACES_API_KEY + GOOGLE_PLACE_ID in backend/.env). Otherwise the written text stays.
fetch('/api/reviews')
  .then((r) => (r.ok ? r.json() : null))
  .then((g) => {
    if (!(g?.rating > 0) || !(g?.count > 0)) return;
    $$('[data-greviews]').forEach((li) => {
      const b = $('b', li);
      const star = document.createElement('i');
      star.className = 'hf-star';
      star.textContent = '★';
      b.replaceChildren(`${g.rating.toFixed(1)} `, star, ' on Google');
      b.nextSibling.textContent = `${g.count.toLocaleString('en-IN')} reviews from our users`;
    });
  })
  .catch(() => {});
{
  // Phones and tablets (portrait): the first screen ends exactly with the rating / live users cards. The CSS sizes
  // the photo frame from a guess of how tall everything else is (so nothing jumps while the page loads); here the
  // real heights are measured and the frame is made exactly as big as the screen allows: full width (--hw) and the
  // height that is left (--hh); the pictures inside are never cropped. The price card and everything after it
  // start on the next screen (--hx-push, the room under the cards). Re-measured when the width changes, not on
  // scroll, so the address bar can't make it jump.
  const art = $('.hx-art.has-video');
  const foot = $('.hx-rating.hx-proof') || $('.hx-foot');
  const after = $('#hxpOne');
  const portrait = window.matchMedia('(max-width: 899.98px) and (orientation: portrait)');
  if (art && foot) {
    const RATIO = 1280 / 1014;
    const MIN_W = 160;
    const GAP = 10; // breathing room under the cards
    let lastW = 0;
    const pageY = (el, edge) => el.getBoundingClientRect()[edge] + window.scrollY;
    const fit = () => {
      art.style.removeProperty('--hw');
      art.style.removeProperty('--hh');
      foot.style.removeProperty('--hx-push');
      if (!portrait.matches) return;
      // the frame runs out to the screen's edges (it sits centred over the page padding), and the CSS has already
      // given it about the right height (100svh less a guess at the rest); here that guess is corrected to the px
      const box = art.parentElement;
      const cs = getComputedStyle(box);
      const maxW = Math.max(box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), document.documentElement.clientWidth);
      art.style.setProperty('--hw', `${Math.floor(maxW)}px`);
      const over = pageY(foot, 'bottom') + GAP - window.innerHeight;
      art.style.setProperty('--hh', `${Math.floor(Math.max(MIN_W / RATIO, art.getBoundingClientRect().height - over))}px`);
      // the next part starts exactly at the screen's foot
      if (after) foot.style.setProperty('--hx-push', `${Math.max(0, Math.round(window.innerHeight - pageY(after, 'top')) + 4)}px`);
    };
    let lastH = 0;
    const refit = () => {
      // a phone's address bar showing or hiding changes the height by up to about 120px: not worth a jump
      if (window.innerWidth === lastW && Math.abs(window.innerHeight - lastH) < 120) return;
      lastW = window.innerWidth;
      lastH = window.innerHeight;
      fit();
    };
    refit();
    document.fonts?.ready.then(fit);
    afterLoad(fit);
    window.addEventListener('resize', refit);
    portrait.addEventListener?.('change', fit);
  }
}
/* ---------- Hero photos: the open box, a student with the X3 Card, and "everything inside the kit" (the box with
   its 15 features appearing round it, see heroEco below). They slide sideways in a loop: on their own every 4 s (a
   slide with data-hold stays that many ms; a film stays until it has played), or by hand — swipe on phones, drag
   with the mouse, or the dots. Auto-play pauses while the pointer is over them, during keyboard use, off screen and
   in a hidden tab, and is off under "reduce motion". The extra photos load after the page. ---------- */
// The third hero slide. The 15 features are the ones of the "Made for Your Dreams" scene (.ev-node): their pictures
// and names are copied from there, placed evenly along an oval round the open box, each joined to the box by a line.
// When the slide comes on they appear one after another, the newest lit and named under the ring; after the last
// they all stay for a moment, then it starts again from the first. Without that scene on the page the slide and its dot are taken out.
const heroEco = (() => {
  const el = $('.hx-eco');
  if (!el) return null;
  const src = $$('.ev-eco .ev-node');
  if (!src.length) {
    el.parentNode.removeChild(el);
    const dots = $$('.hx-pager button');
    const last = dots.pop();
    last?.parentNode.removeChild(last);
    dots.forEach((b) => b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/of [0-9]+/, `of ${dots.length}`)));
    return null;
  }
  const ring = $('.hx-eco-ring', el);
  const lines = $('.hx-eco-lines', el);
  const box = $('.hx-eco-box', el);
  const cap = $('.hx-eco-cap', el);
  const NS = 'http://www.w3.org/2000/svg';
  const items = src.map((n) => {
    const li = document.createElement('li');
    const th = n.querySelector('.ev-thumb').cloneNode(true);
    th.className = 'hx-eco-th';
    th.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    li.append(th);
    ring.append(li);
    const line = document.createElementNS(NS, 'line');
    line.setAttribute('pathLength', '1');
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '2');
    lines.append(line, dot);
    return { li, line, dot, name: n.querySelector('b')?.textContent || '', say: n.querySelector('small')?.textContent || '' };
  });
  // pictures: asked for once the page has loaded (they are off screen until the slide comes round)
  let asked = false;
  const load = () => {
    if (asked) return;
    asked = true;
    box.src = box.dataset.src;
    ring.querySelectorAll('img').forEach((img) => (img.loading = 'eager'));
  };
  afterLoad(() => setTimeout(load, 800));

  function layout() {
    const W = el.clientWidth;
    const H = el.clientHeight;
    if (!W || !H) return;
    const T = Math.max(16, Math.min(W * 0.118, 74)); // a picture's size
    const edge = T * 0.4; // room for the lit picture's glow inside the frame (the frame clips)
    const top = edge;
    const bottom = cap.offsetTop - 2 - edge * 0.5; // down to the name under the ring (the slideshow's dots are under that)
    const rx = W / 2 - T / 2 - edge;
    const ry = Math.max(T, (bottom - top) / 2 - T / 2);
    const cx = W / 2;
    const cy = (top + bottom) / 2;
    el.style.setProperty('--t', `${T.toFixed(1)}px`);
    el.style.setProperty('--cy', `${cy.toFixed(1)}px`);
    // the box stays inside the ring, clear of the pictures above and below it (on a small frame it keeps two thirds
    // of the ring's height, which still leaves a little air)
    const bh = Math.min(Math.max(2 * ry - T * 1.9, 2 * ry * 0.66), (2 * rx - T * 2.4) * (960 / 900));
    el.style.setProperty('--bh', `${bh.toFixed(1)}px`);
    lines.setAttribute('viewBox', `0 0 ${W} ${H}`);
    // angles that share the oval's length out equally, the first picture at the top, going round clockwise
    const STEPS = 720;
    const len = [0];
    for (let j = 1; j <= STEPS; j++) {
      const a = (j / STEPS) * 2 * Math.PI;
      len.push(len[j - 1] + Math.hypot(rx * Math.cos(a), ry * Math.sin(a)));
    }
    let j = 0;
    items.forEach((it, i) => {
      const want = (i / items.length) * len[STEPS];
      while (j < STEPS && len[j + 1] < want) j++;
      const a = -Math.PI / 2 + ((j + (want - len[j]) / Math.max(1e-6, len[j + 1] - len[j])) / STEPS) * 2 * Math.PI;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      it.li.style.left = `${x.toFixed(1)}px`;
      it.li.style.top = `${y.toFixed(1)}px`;
      // the line runs from near the box out to the picture's rim, with a small bead part of the way along
      const d = Math.hypot(x - cx, y - cy);
      const ux = (x - cx) / d;
      const uy = (y - cy) / d;
      const r0 = d * 0.3;
      const r1 = d - T / 2;
      [['x1', cx + ux * r0], ['y1', cy + uy * r0], ['x2', cx + ux * r1], ['y2', cy + uy * r1]].forEach(([k, v]) => it.line.setAttribute(k, v.toFixed(1)));
      it.dot.setAttribute('cx', (cx + ux * (r0 + (r1 - r0) * 0.62)).toFixed(1));
      it.dot.setAttribute('cy', (cy + uy * (r0 + (r1 - r0) * 0.62)).toFixed(1));
    });
  }
  layout();
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(el);
  else window.addEventListener('resize', layout);
  document.fonts?.ready.then(layout);

  let timer;
  let now = -1;
  const light = (i) => {
    items[now]?.li.classList.remove('is-now');
    now = i;
    const it = items[i];
    it.li.classList.add('is-now');
    cap.children[0].textContent = `${String(i + 1).padStart(2, '0')} / ${items.length}`;
    cap.children[1].textContent = it.name;
    cap.children[2].textContent = it.say;
  };
  const bring = (i) => [items[i].li, items[i].line, items[i].dot].forEach((x) => x.classList.add('is-in'));
  // back to the start with nothing fading: only the box, the first name under it
  const clear = (now) => {
    if (now) el.classList.add('is-reset');
    items.forEach((it) => [it.li, it.line, it.dot].forEach((x) => x.classList.remove('is-in')));
    light(0);
    if (now) {
      void el.offsetWidth;
      el.classList.remove('is-reset');
    }
  };
  // the slide is leaving: it keeps its look while it slides out, then goes back to the start out of sight, so it
  // never comes in (or is pulled in by hand) showing the end of the last round
  function stop() {
    clearTimeout(timer);
    if (!reduce) timer = setTimeout(() => clear(true), 700);
  }
  function play(again) {
    clearTimeout(timer);
    load();
    if (reduce) {
      // no motion: everything is there at once
      items.forEach((_, i) => bring(i));
      light(0);
      return;
    }
    clear(!again); // a new round on screen fades the pictures out; coming on, it starts clean at once
    let i = 0;
    const step = () => {
      bring(i);
      light(i);
      i++;
      // after the last one: a pause with all of them there, then they go and it starts again from the first
      timer = i < items.length ? setTimeout(step, 400) : setTimeout(() => play(true), 2600);
    };
    timer = setTimeout(step, 550); // after the slide has come in
  }
  light(0);
  return { el, play, stop };
})();
{
  const art = $('.hx-art');
  const slides = art ? $$('.hx-slide', art) : [];
  const dots = art ? $$('.hx-pager button', art) : [];
  if (slides.length > 1 && dots.length === slides.length) {
    const n = slides.length;
    let at = 0;
    let timer;
    let visible = true;
    let hover = false;
    let loaded = false;
    const pos = slides.map(() => 99); // each slide's place: 0 = on show, -1 left of it, 1 right of it … (99: not placed yet, so the first placing is not animated)
    art.classList.add('is-slider');
    slides.forEach((el) => el.setAttribute('draggable', 'false'));
    const isFilm = (el) => el.tagName === 'VIDEO';
    const load = () => {
      if (loaded) return;
      loaded = true;
      slides.forEach((el) => {
        // the box slide: its pictures (box and the three products) come in with the photos
        if (el.classList.contains('hx-pop')) return void el.querySelectorAll('img[data-src]').forEach((img) => (img.src = img.dataset.src));
        if (!el.dataset.src) return;
        // shown only once its picture is in (no empty frame or alt text in the meantime)
        const ready = () => {
          el.classList.add('is-ready');
          if (el.dataset.alt) el.alt = el.dataset.alt;
        };
        if (el.tagName === 'VIDEO') {
          // the film shows its first frame (poster) as soon as that picture is in, so it never slides in empty
          const still = new Image();
          still.addEventListener('load', ready, { once: true });
          still.src = el.dataset.poster;
          el.poster = el.dataset.poster;
          el.addEventListener('loadeddata', ready, { once: true });
          el.src = el.dataset.src;
        } else {
          el.addEventListener('load', ready, { once: true });
          el.src = el.dataset.src;
        }
      });
    };
    afterLoad(() => setTimeout(load, 800));
    // each photo's own resting offset from the CSS (the box photo is centred with translate: -50% -50%); the slide
    // position is added to it, never put in its place
    const base = slides.map(() => ['0px', '0px']);
    const readBase = () => {
      slides.forEach((el, k) => {
        const prev = el.style.translate;
        el.style.translate = '';
        const t = getComputedStyle(el).translate;
        el.style.translate = prev;
        const parts = !t || t === 'none' ? ['0px', '0px'] : t.split(' ');
        base[k] = [parts[0], parts[1] || '0px'];
      });
    };
    // the shift goes through --sx (see style.css: the photos' edge fade is held still against the frame with it)
    const at_x = (k, x) => {
      slides[k].style.setProperty('--sx', `${x}px`);
      return `calc(${base[k][0]} + var(--sx)) ${base[k][1]}`;
    };
    readBase();
    const offset = (k) => {
      let d = (((k - at) % n) + n) % n;
      if (d > n / 2) d -= n;
      return d;
    };
    // lay the slides out side by side around the one on show; `drag` shifts them all while a finger/mouse pulls
    function place(drag = 0) {
      const w = art.clientWidth;
      slides.forEach((el, k) => {
        const d = offset(k);
        // a slide that has to cross from one side to the other goes there unseen (no animation)
        const jump = Math.abs(d - pos[k]) > 1 || drag !== 0;
        // (important: the slider's CSS transition is !important, a plain inline value would lose and the photo
        // would be seen flying across the frame)
        if (jump) el.style.setProperty('transition', 'none', 'important');
        else el.style.removeProperty('transition');
        el.style.translate = at_x(k, d * w + drag);
        pos[k] = d;
      });
    }
    const schedule = () => {
      clearTimeout(timer);
      if (reduce || !visible || hover || dragging || document.hidden || art.querySelector(':focus-visible')) return;
      timer = setTimeout(() => show(at + 1), Number(slides[at].dataset.hold) || (isFilm(slides[at]) ? 6500 : 4000));
    };
    function playFilm(el) {
      if (reduce) {
        // no motion: show the last frame, with the badge already pinned
        const toEnd = () => {
          el.currentTime = Math.max(0, el.duration - 0.05);
        };
        if (el.readyState >= 1) toEnd();
        else {
          el.preload = 'auto';
          el.addEventListener('loadedmetadata', toEnd, { once: true });
        }
      } else {
        el.currentTime = 0;
        el.play().catch(() => {});
      }
    }
    function show(i) {
      load();
      const from = at;
      at = (i + n) % n;
      // a far jump with the dots: bring the new photo in from the side it lies on, like a single step
      const d0 = pos[at];
      if (Math.abs(d0) > 1) {
        slides[at].style.setProperty('transition', 'none', 'important');
        slides[at].style.translate = at_x(at, Math.sign(d0) * art.clientWidth);
        pos[at] = Math.sign(d0);
        void slides[at].offsetWidth;
      }
      place();
      slides.forEach((el, k) => {
        const on = k === at;
        el.classList.toggle('is-on', on);
        el.setAttribute('aria-hidden', String(!on));
        if (isFilm(el) && (on || k === from)) {
          if (on) playFilm(el);
          else el.pause();
        }
      });
      if (heroEco && from !== at) {
        if (slides[at] === heroEco.el) heroEco.play();
        else if (slides[from] === heroEco.el) heroEco.stop();
      }
      dots.forEach((d, k) => {
        d.classList.toggle('is-on', k === at);
        if (k === at) d.setAttribute('aria-current', 'true');
        else d.removeAttribute('aria-current');
      });
      schedule();
    }
    dots.forEach((d, k) => d.addEventListener('click', () => show(k)));
    $$('.hx-arrow', art).forEach((b) => b.addEventListener('click', () => show(at + Number(b.dataset.dir))));
    art.addEventListener('mouseenter', () => {
      hover = true;
      schedule();
    });
    art.addEventListener('mouseleave', () => {
      hover = false;
      schedule();
    });
    art.addEventListener('focusin', schedule);
    art.addEventListener('focusout', () => requestAnimationFrame(schedule));
    document.addEventListener('visibilitychange', schedule);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      schedule();
    }, { threshold: 0.3 }).observe(art);
    window.addEventListener('resize', () => {
      readBase();
      place();
    });

    // by hand: the photos follow the finger / mouse sideways; let go past a fifth of the width to move on.
    // A mostly vertical move is left to the page (touch-action: pan-y), so scrolling still works.
    // The page's smooth scrolling (Lenis) leaves touches on the photos to the browser (data-lenis-prevent-touch), so a
    // vertical swipe there still scrolls the page natively; once a swipe is sideways it belongs to the photos alone and
    // the page does not move.
    let dragging = false;
    let sx = 0;
    let sy = 0;
    let dx = 0;
    let pid = null;
    let lockY = false; // this gesture started as a vertical scroll: leave it to the page
    art.setAttribute('data-lenis-prevent-touch', '');
    art.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.hx-pager, .hx-arrow')) return;
      pid = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      dx = 0;
      lockY = false;
    });
    art.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid || lockY) return;
      const mx = e.clientX - sx;
      const my = e.clientY - sy;
      if (!dragging) {
        if (Math.max(Math.abs(mx), Math.abs(my)) < 8) return;
        if (Math.abs(mx) <= Math.abs(my)) {
          lockY = true;
          return;
        }
        dragging = true;
        art.classList.add('is-dragging');
        art.setPointerCapture?.(pid);
        clearTimeout(timer);
      }
      dx = mx;
      place(dx);
    });
    const release = (e) => {
      if (e.pointerId !== pid) return;
      pid = null;
      if (!dragging) return;
      dragging = false;
      art.classList.remove('is-dragging');
      const far = Math.abs(dx) > art.clientWidth * 0.2;
      if (far) show(at + (dx < 0 ? 1 : -1));
      else {
        place();
        schedule();
      }
    };
    art.addEventListener('pointerup', release);
    art.addEventListener('pointercancel', release);
    // while the photos are being swiped sideways the page itself must not move
    art.addEventListener('touchmove', (e) => {
      if (dragging && e.cancelable) e.preventDefault();
    }, { passive: false });
    // trackpad: a two-finger sideways swipe moves the photos with the fingers; when the swipe stops they settle on
    // the next photo (past a fifth of the width) or slide back
    let wheelDx = 0;
    let wheelEnd;
    art.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      e.stopPropagation(); // not to the page's smooth scrolling either
      const w = art.clientWidth;
      wheelDx = Math.max(-w, Math.min(w, wheelDx - e.deltaX));
      dragging = true;
      clearTimeout(timer);
      art.classList.add('is-dragging');
      place(wheelDx);
      clearTimeout(wheelEnd);
      wheelEnd = setTimeout(() => {
        dragging = false;
        art.classList.remove('is-dragging');
        const dx = wheelDx;
        wheelDx = 0;
        if (Math.abs(dx) > w * 0.2) show(at + (dx < 0 ? 1 : -1));
        else {
          place();
          schedule();
        }
      }, 140);
    }, { passive: false });
    place();
    schedule();
  }
}
{
  // Hero video: the page starts in video mode (src + poster are in the HTML, so there's no flash of the
  // illustrated scene on refresh). If the video can't load, fall back to the illustrated scene.
  {
    const art = $('.hx-art');
    const vid = $('#hxVideo');
    if (vid && vid.tagName !== 'VIDEO') {
      // Open-box image with a CSS lid animation: only keep the background shading lined up with it.
      const stage = art.closest('.stage');
      const placeFilm = () => {
        const s = stage.getBoundingClientRect();
        // Measured from the frame, not the box: the photo slider moves the box sideways, and the shading has to stay
        // put (it covers the corner wave). The box is always centred in the frame.
        const a = art.getBoundingClientRect();
        const v = { width: vid.offsetWidth, height: vid.offsetHeight };
        v.left = a.left + a.width / 2 - v.width / 2;
        v.top = a.top + a.height / 2 - v.height / 2;
        stage.style.setProperty('--hv-x', `${(v.left - s.left + v.width / 2).toFixed(1)}px`);
        stage.style.setProperty('--hv-y', `${(v.top - s.top + v.height / 2).toFixed(1)}px`);
        stage.style.setProperty('--hv-rx', `${(v.width / 2).toFixed(1)}px`);
        stage.style.setProperty('--hv-ry', `${(v.height / 2).toFixed(1)}px`);
      };
      placeFilm();
      stage.classList.add('hv-ready');
      if ('ResizeObserver' in window) new ResizeObserver(placeFilm).observe(stage);
      window.addEventListener('resize', placeFilm);
      vid.querySelector('img')?.addEventListener('load', placeFilm, { once: true });
      afterLoad(placeFilm);
      // The animated box is only 720px, so once it has opened (≈1.3s, it plays once) swap in a sharp still of the
      // same open box, framed identically, so the box that stays on screen is crisp.
      if (vid.classList.contains('hx-box-anim')) {
        const SHARP = '/kit-box-open-sharp.webp';
        // The still is laid over the animation and faded in (no hard cut, which showed as a small jump), and only
        // once it is fully decoded, so it never flashes in half-drawn.
        const swap = () =>
          setTimeout(() => {
            const pre = new Image();
            pre.src = SHARP;
            (pre.decode ? pre.decode() : new Promise((ok) => (pre.onload = ok)))
              .then(() => {
                const still = vid.cloneNode(false);
                still.removeAttribute('id');
                still.classList.add('hx-box-still');
                still.src = SHARP;
                vid.after(still);
                requestAnimationFrame(() => requestAnimationFrame(() => still.classList.add('is-in')));
                still.addEventListener('transitionend', () => vid.classList.add('is-under'), { once: true });
              })
              .catch(() => {});
          }, 1700);
        if (vid.complete) swap();
        else vid.addEventListener('load', swap, { once: true });
      }
    } else if (vid) {
      // The hero film is the unboxing film with its background cut out (closed box → open box with passport, card
      // and badge), in two transparent versions: HEVC with alpha for Safari and every iPhone/iPad browser (all
      // WebKit), WebM (VP9 with alpha) for the rest. Chrome on a Mac can also play HEVC but drops its transparency,
      // so the version is picked here rather than by <source> order.
      if (!vid.getAttribute('src') && vid.dataset.webm) {
        const ua = navigator.userAgent;
        const webkit =
          /iP(hone|ad|od)/.test(ua) ||
          (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ||
          (/Safari\//.test(ua) && !/(Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg|OPR|Firefox)\//.test(ua));
        vid.src = webkit && vid.dataset.hevc && vid.canPlayType('video/mp4; codecs="hvc1"') ? vid.dataset.hevc : vid.dataset.webm;
        // the film's first seconds are the closed box standing still: it starts just before the lid lifts
        // (data-start-at, a media fragment, so not even the first frame plays from 0)
        if (+vid.dataset.startAt > 0) vid.src += `#t=${+vid.dataset.startAt}`;
      }
      // It plays once and stops on the open box (data-open-at, in seconds). In the film the closed box turns into the
      // open one in under half a second; played a little slower (data-rate) that change takes about one second, so it
      // reads as one smooth opening rather than a quick cut.
      const OPEN_AT = +vid.dataset.openAt || 17.4;
      const RATE = +vid.dataset.rate || 1;
      if (RATE !== 1) {
        const slow = () => {
          vid.defaultPlaybackRate = RATE;
          vid.playbackRate = RATE;
        };
        slow();
        vid.addEventListener('loadedmetadata', slow); // a new source resets the speed in some browsers
        vid.addEventListener('play', slow);
      }
      let opened = false;
      const showOpen = () => {
        opened = true;
        vid.pause();
        if (vid.readyState >= 1) vid.currentTime = OPEN_AT;
        else vid.addEventListener('loadedmetadata', () => (vid.currentTime = OPEN_AT), { once: true });
      };
      vid.addEventListener('ended', showOpen);
      // The hero background repeats the film's own background shading around it (see "Hero film" in style.css).
      // For that it needs the film's centre and half-size, measured here and kept up to date.
      const stage = art.closest('.stage');
      const placeFilm = () => {
        const on = art.classList.contains('has-video');
        const s = stage.getBoundingClientRect();
        const el = art.querySelector('img.hx-video') || vid;
        const a = art.getBoundingClientRect();
        const v = { width: el.offsetWidth, height: el.offsetHeight }; // frame centre: the slider moves the box itself
        v.left = a.left + a.width / 2 - v.width / 2;
        v.top = a.top + a.height / 2 - v.height / 2;
        stage.style.setProperty('--hv-x', `${(v.left - s.left + v.width / 2).toFixed(1)}px`);
        stage.style.setProperty('--hv-y', `${(v.top - s.top + v.height / 2).toFixed(1)}px`);
        stage.style.setProperty('--hv-rx', on ? `${(v.width / 2).toFixed(1)}px` : '0px');
        stage.style.setProperty('--hv-ry', on ? `${(v.height / 2).toFixed(1)}px` : '0px');
      };
      placeFilm();
      stage.classList.add('hv-ready'); // the corner waves wait for this (see .hx-waves in style.css)
      if ('ResizeObserver' in window) {
        const ro = new ResizeObserver(placeFilm);
        ro.observe(stage);
        ro.observe(vid);
      }
      window.addEventListener('resize', placeFilm);
      afterLoad(placeFilm);
      // If the film can't play (e.g. some phones), show its still frame (the open box) in its place.
      const fallback = () => {
        if (art.querySelector('img.hx-video')) return;
        const img = new Image();
        img.className = vid.className;
        img.src = vid.dataset.still || vid.getAttribute('poster');
        img.alt = '';
        img.setAttribute('aria-hidden', 'true');
        vid.pause();
        vid.style.display = 'none';
        vid.after(img);
        img.addEventListener('load', placeFilm, { once: true });
      };
      vid.addEventListener('error', fallback);
      if (vid.error) fallback();
      if (reduce) {
        // no animation: go straight to the open box
        vid.removeAttribute('autoplay');
        showOpen();
      } else vid.play().catch(() => {});
      let onScreen = true;
      new IntersectionObserver(([e]) => (onScreen = e.isIntersecting)).observe(vid);
      gsap.ticker.add(() => {
        if (opened || !art.classList.contains('has-video')) return;
        if (vid.currentTime >= OPEN_AT) {
          // the box is fully open: freeze here for good
          opened = true;
          vid.pause();
          return;
        }
        const hold = reduce || !onScreen || viewerOpen || document.querySelector('.stage.is-tour');
        if (hold && !vid.paused) vid.pause();
        else if (!hold && vid.paused) vid.play().catch(() => {});
      });
    }
  }
  // passport → the book tour popup; card / badge → the 3D viewer
  $$('.hx [data-open]').forEach((el) =>
    el.addEventListener('click', () => (el.dataset.open === 'tour' ? journeyCtl?.play() : openViewer(el.dataset.open)))
  );
  // (the hero text used to slide up into place on load; it now shows in place, like every other section)
}

/* ---------- Sticky buy bar / "Order Now" (phones): shows once the hero buttons scroll away, hides at the footer ---------- */
{
  const fab = $('#buyFab');
  const bar = $('#buyBar'); // the docked bar that holds the Buy now button (no price in it: the button only)
  const hero = $('#journey'); // the whole hero section
  const foot = $('footer.footer'); // the site footer (a bare 'footer' matched a testimonial card's footer first)
  if (fab) {
    // never inside the hero: hidden while any part of it is on screen, shown once it has scrolled away,
    // hidden again at the footer
    let heroOnScreen = true;
    let tickerOnScreen = false;
    let proofOnScreen = false; // the hero's rating / live users cards
    const proofEl = $('.hx-rating.hx-proof');
    let globeCardOnScreen = false; // the blue card under the home page's photo globe
    const phoneQ = window.matchMedia('(max-width: 899.98px)');
    let footVisible = false;
    let mapOnScreen = false; // the "Who it's for" map fills the screen while it plays: no button over it
    let offerButtonVisible = false;
    const cfab = $('#contactFab');
    let said = false;
    const sync = () => {
      // the footer: also measured directly (the observer below can miss on phones); hidden just before it arrives
      if (foot) footVisible = foot.getBoundingClientRect().top < window.innerHeight + 80;
      // every section between the hero and the footer (the map and the pricing section included)
      const on = !heroOnScreen && !footVisible && !viewerOpen;
      fab.classList.toggle('is-on', on);
      bar?.classList.toggle('is-on', on);
      bar?.toggleAttribute('inert', !on); // hidden bar: its button can't be tabbed to
      // WhatsApp shows from the hero onwards (Order Now waits until the hero has scrolled away) and stays over
      // every section, the "Who it's for" map included: only the footer hides it. While Order Now is showing it
      // sits beside it.
      // phones: not while the hero's feature strip is on screen — the button sat over its Google rating chip
      // phones: nor while the globe section's blue "Start learning" card is on screen (it sat over its words and button)
      const waOn = !footVisible && !viewerOpen && !((tickerOnScreen || globeCardOnScreen) && phoneQ.matches);
      cfab?.classList.toggle('is-on', waOn);
      cfab?.classList.toggle('with-buy', on);
      // phones, first screen: lifted above the rating / live users cards, which reach the screen's foot
      // measured live: lifted just clear of the cards' top while they reach down into the button's corner
      let lift = 0;
      if (cfab && proofOnScreen && phoneQ.matches) {
        const r = proofEl.getBoundingClientRect();
        if (r.bottom > window.innerHeight - 76) lift = Math.round(window.innerHeight - r.top + 12);
      }
      cfab?.classList.toggle('over-cards', lift > 0);
      if (lift) cfab.style.setProperty('--fab-lift', `${lift}px`);
      // its "Any doubts? Chat with us" bubble: once, the first time the button appears
      if (cfab && waOn && !said) {
        said = true;
        cfab.classList.add('say');
        $('.hcf-label', cfab)?.addEventListener('animationend', () => cfab.classList.remove('say'), { once: true });
      }
    };
    new IntersectionObserver(([entry]) => {
      offerButtonVisible = entry.isIntersecting;
      sync();
    }).observe($('.kit-offer-order'));
    const globeCard = $('.gl-home .gl-cta');
    if (globeCard) new IntersectionObserver(([e]) => ((globeCardOnScreen = e.isIntersecting), sync())).observe(globeCard);
    const proof = proofEl;
    if (proof) new IntersectionObserver(([e]) => ((proofOnScreen = e.isIntersecting), sync())).observe(proof);
    const ticker = $('.hx-ticker');
    if (ticker) new IntersectionObserver(([e]) => ((tickerOnScreen = e.isIntersecting), sync())).observe(ticker);
    phoneQ.addEventListener('change', sync);
    const who = $('#who');
    if (who) new IntersectionObserver(([e]) => ((mapOnScreen = e.isIntersecting), sync())).observe(who);
    if (hero)
      new IntersectionObserver(([e]) => {
        heroOnScreen = e.isIntersecting;
        sync();
      }).observe(hero);
    sync();
    if (foot) new IntersectionObserver(([e]) => ((footVisible = e.isIntersecting), sync()), { rootMargin: '0px 0px 80px 0px' }).observe(foot); // hide just before the footer arrives
    document.addEventListener('close', sync, true);
    let rafFoot = 0;
    window.addEventListener('scroll', () => {
      if (!rafFoot) rafFoot = requestAnimationFrame(() => { rafFoot = 0; sync(); });
    }, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
    setInterval(sync, 800); // also catches the 3D viewer opening / closing
  }
}

/* ---------- Who it's for: reveal Student on scroll, select other audiences on demand ---------- */
{
  const sec = $('#who');
  const desktop = window.matchMedia('(min-width: 900px)');
  // the same map on every screen: wide layout on desktop, a tall layout on phones/tablets
  const map = sec && $(desktop.matches ? '.xm-svg--d' : '.xm-svg--m', sec);
  // The map is built once for the screen it opens on: the wide or the tall layout, scroll-wheel or touch steps.
  // If the window later crosses into the other layout (a tablet turned round, or a browser's phone preview
  // switched on), the map on screen would have no animation behind it and stay blank — so the page reloads once
  // the window settles in the new layout, and the right map is built.
  if (sec) {
    const touchQ = window.matchMedia('(hover: none) and (pointer: coarse)');
    const was = `${desktop.matches}|${touchQ.matches}`;
    let t = null;
    const check = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (`${desktop.matches}|${touchQ.matches}` !== was) location.reload();
      }, 400);
    };
    desktop.addEventListener('change', check);
    touchQ.addEventListener('change', check);
  }
  if (map) {
    const root = $('.xm-root', map);
    const ring = $('.xm-ring', map);
    const word = $$('.xm-intro', map);
    const audiences = $$('.xm-aud', map);
    // each audience's feature list, by its data-i (0 student, 3 parent; teacher and institution were taken out)
    const LIST_OF = ['.xm-feat', '.xm-tfeat', '.xm-ifeat', '.xm-pfeat'];
    const lists = audiences.map(button => $$(LIST_OF[Number(button.dataset.i)], map));
    const origin = desktop.matches ? '179 320' : '200 50';
    const intro = desktop.matches ? { x: 683.35, y: -8.35, scale: 1.5 } : { x: 140.8, y: 116, scale: 1.69 };
    map.removeAttribute('aria-hidden');
    map.setAttribute('role', 'group');
    map.setAttribute('aria-label', 'Explore Yaticorp X3 features by audience');

    function selectAudience(index) {
      sec.dataset.active = index < 0 ? '-1' : audiences[index].dataset.i; // the CSS keys on data-i
      lists.forEach((items, i) => {
        const selected = i === index;
        gsap.set(items, { display: selected ? 'inline' : 'none' });
        audiences[i].setAttribute('aria-pressed', String(selected));
        if (selected && !reduce) {
          gsap.fromTo(items.map(item => $('.xm-pill', item)), { opacity: 0, x: 8 },
            { opacity: 1, x: 0, duration: 0.24, stagger: 0.025, overwrite: true });
        }
      });
    }

    audiences.forEach((button, i) => {
      button.setAttribute('role', 'button');
      button.setAttribute('aria-label', 'Show ' + $('.xm-aud-label', button).textContent.trim() + ' features');
      button.addEventListener('click', () => selectAudience(i));
      button.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectAudience(i);
        }
      });
    });
    $$('.xm-spark', map).forEach(spark => spark.classList.add('is-live'));

    if (reduce) {
      selectAudience(0);
      audiences.forEach(button => button.setAttribute('tabindex', '0'));
    } else {
      const branches = audiences.map(button => $('.xm-line', button));
      // smoothOrigin off: with it on, re-playing the intro (scroll back up, then down) could leave a sideways offset
      // on the X3, parking it outside the circle
      gsap.set(root, { svgOrigin: origin, smoothOrigin: false });
      gsap.set(ring, { svgOrigin: origin, smoothOrigin: false });
      const reveal = gsap.timeline({ paused: true });
      reveal.fromTo(word, { opacity: 1 }, { opacity: 0, duration: 0.25 }, 0)
        .fromTo(root, intro, { x: 0, y: 0, scale: 1, duration: 0.7, ease: 'power2.inOut' }, 0)
        .fromTo(ring, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.35 }, 0.5)
        .fromTo(audiences, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0.65)
        .fromTo(branches, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.4 }, 0.65)
        .call(() => {
          gsap.set(root, { x: 0, y: 0, scale: 1 }); // the X3 exactly in the middle of the circle
          if (sec.dataset.active === '-1') selectAudience(0);
          audiences.forEach(button => button.setAttribute('tabindex', '0'));
        });

      // phones: wait until the section fills the screen, then hold the intro briefly
      const playAt = desktop.matches ? 0.45 : 0.6;
      const introHold = desktop.matches ? 0 : 0.35;
      let opened = false;
      let holdCall = null;
      function reset() {
        holdCall?.kill();
        reveal.pause(0, true);
        selectAudience(-1);
        audiences.forEach(button => button.setAttribute('tabindex', '-1'));
        opened = false;
      }
      reset();
      // The page scrolls naturally through this section (no wheel capture, no snapping). The map plays itself
      // once the section is about half on screen, and rewinds when the visitor scrolls back up above it so it
      // plays again on the way down.
      new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.intersectionRatio >= playAt) {
            if (!opened) {
              opened = true;
              // let the "Yaticorp X3 · Think beyond Ai" intro be seen before it folds into the map
              holdCall = gsap.delayedCall(introHold, () => reveal.play());
            }
          } else if (!entry.isIntersecting && entry.boundingClientRect.top > 0) {
            reset();
          }
        });
      }, { threshold: [0, playAt] }).observe(sec);
    }
  }
}

/* ---------- Who it's for (phones): the blue lines draw in as you scroll ---------- */
{
  const phone = window.matchMedia('(max-width: 899.98px)');
  const flows = $$('.xm-m-flow'); // students + parents
  const flow = flows[0];
  if (flow && phone.matches && !reduce) {
    // each flowchart's spine grows with scroll
    flows.forEach((fl) =>
      ScrollTrigger.create({
        trigger: fl,
        start: 'top 85%',
        end: 'bottom 70%',
        scrub: 0.4,
        onUpdate: (st) => fl.style.setProperty('--grow', st.progress.toFixed(3)),
      })
    );
    // each connector + card links up as it reaches the line
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-linked');
        io.unobserve(e.target);
      }),
      { rootMargin: '0px 0px -18% 0px' }
    );
    $$('.xm-m-flow li, .xm-m-link').forEach((el) => io.observe(el));
  } else if (flow) {
    flows.forEach((fl) => fl.style.setProperty('--grow', '1'));
    $$('.xm-m-flow li, .xm-m-link').forEach((el) => el.classList.add('is-linked'));
  }
}

// keyboard: arrows / page keys step the map too
window.addEventListener('keydown', (e) => {
  if (!whoCtl || e.defaultPrevented || nav.contains(e.target)) return;
  const down = ['ArrowDown', 'PageDown', ' ', 'Spacebar'].includes(e.key);
  const up = ['ArrowUp', 'PageUp'].includes(e.key);
  if ((!down && !up) || e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (whoCtl(down ? 120 : -120, e)) e.preventDefault();
});

// phones: the audience cards in "Who it's for" jump to their feature lists
{
  const chips = $$('#who .xm-m-aud li');
  const titles = $$('#who .xm-m-title');
  chips.forEach((li, i) => {
    const t = titles[i];
    if (!t) return;
    li.setAttribute('tabindex', '0');
    li.setAttribute('role', 'button');
    const jump = () => {
      const y = t.getBoundingClientRect().top + window.scrollY - (nav?.offsetHeight || 64) - 12;
      if (lenis) lenis.scrollTo(y, { duration: 0.9 });
      else window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
    };
    li.addEventListener('click', jump);
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        jump();
      }
    });
  });
}

/* ---------- Track order ---------- */
{
  const dlg = $('#trackDlg');
  const form = $('#trackForm');
  const msg = $('#trackMsg');
  const TRACK_URL = process.env.APP_TRACK_URL;
  $$('[data-track]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      setMenu(false);
      msg.textContent = '';
      msg.className = 'track-msg';
      dlg.showModal();
      lenis?.stop();
      setTimeout(() => $('#trackId').focus(), 50);
    })
  );
  dlg.addEventListener('close', () => lenis?.start());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
  // arriving from the checkout confirmation: /?order=…&email=…#track
  if (location.hash === '#track') {
    const q = new URLSearchParams(location.search);
    setTimeout(() => {
      dlg.showModal();
      lenis?.stop();
      if (q.get('order')) $('#trackId').value = q.get('order');
      if (q.get('email')) $('#trackEmail').value = q.get('email');
      if (q.get('order') && q.get('email')) form.requestSubmit();
    }, 400);
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = $('#trackId').value.trim();
    const email = $('#trackEmail').value.trim();
    if (id.length < 4) {
      msg.className = 'track-msg is-error';
      msg.textContent = 'Please enter your order number.';
      $('#trackId').focus();
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      msg.className = 'track-msg is-error';
      msg.textContent = 'Please enter the email you used for the order.';
      $('#trackEmail').focus();
      return;
    }
    let local = null;
    try {
      local = JSON.parse(localStorage.getItem('x3-orders') || '[]').find(
        (o) => o.id.toLowerCase() === id.toLowerCase() && o.customer?.email?.toLowerCase() === email.toLowerCase()
      );
    } catch {}
    if (local) {
      msg.className = 'track-msg is-ok';
      msg.textContent = `${local.id} · ${local.status} · Yaticorp X3 × ${local.qty} · ₹${local.total.toLocaleString('en-IN')} · placed ${new Date(local.at).toLocaleDateString('en-IN')}`;
      return;
    }
    if (TRACK_URL) {
      window.open(`${TRACK_URL}?order=${encodeURIComponent(id)}&email=${encodeURIComponent(email)}`, '_blank', 'noopener');
      msg.className = 'track-msg is-ok';
      msg.textContent = 'Opening your order status in a new tab…';
    } else {
      msg.className = 'track-msg';
      msg.textContent = `Online tracking is not connected yet. Please contact Yaticorp X3 support with order ${id}.`;
    }
  });
}

/* ---------- Get the kit (request form in a dialog) ---------- */
{
  const dlg = $('#kitDlg');
  $$('[data-kit]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      setMenu(false);
      dlg.showModal();
      lenis?.stop();
      setTimeout(() => $('#name').focus(), 50);
    })
  );
  dlg.addEventListener('close', () => lenis?.start());
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
}

/* ---------- Pricing kit: 3D tilt with the pointer ---------- */
{
  const v = $('#pkVisual');
  if (v && !reduce) {
    v.addEventListener('pointermove', (e) => {
      const r = v.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      v.style.setProperty('--ry', `${-12 + x * 22}deg`);
      v.style.setProperty('--rx', `${8 - y * 14}deg`);
    });
    v.addEventListener('pointerleave', () => {
      v.style.removeProperty('--ry');
      v.style.removeProperty('--rx');
    });
  }
}

/* ---------- Customer reviews (verified buyers, approved by the team) ----------
   Fills the reviews section and adds the same rating to the product's structured data, so search engines see
   exactly what visitors see. Nothing is shown — and no rating is claimed — until at least one review is approved. */
{
  const sec = $('#reviews');
  const STAR_PATH = 'm12 2.6 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z';
  const stars = (n) =>
    [1, 2, 3, 4, 5]
      .map((i) => {
        const fill = Math.max(0, Math.min(1, n - (i - 1)));
        return `<svg viewBox="0 0 24 24"><path class="kr-s-off" d="${STAR_PATH}"/><path class="kr-s-on" d="${STAR_PATH}" style="clip-path:inset(0 ${100 - fill * 100}% 0 0)"/></svg>`;
      })
      .join('');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const when = (iso) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  if (sec) {
    fetch('/api/kit-reviews')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d || !d.count || !d.items?.length) return;
        $('#krAvg').textContent = d.average.toFixed(1);
        $('#krAvgStars').innerHTML = stars(d.average);
        $('#krCount').textContent = `${d.count} verified review${d.count === 1 ? '' : 's'}`;
        $('#krScore').setAttribute('aria-label', `Rated ${d.average.toFixed(1)} out of 5 from ${d.count} verified review${d.count === 1 ? '' : 's'}`);
        $('#krList').innerHTML = d.items
          .slice(0, 6)
          .map(
            (r) => `<li class="kr-card">
          <span class="kr-stars" role="img" aria-label="${r.rating} out of 5 stars">${stars(r.rating)}</span>
          <blockquote>${esc(r.text)}</blockquote>
          <footer><b>${esc(r.name)}</b>${r.city ? `<span>${esc(r.city)}</span>` : ''}<small><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>Verified buyer · ${when(r.date)}</small></footer>
        </li>`
          )
          .join('');
        sec.hidden = false;
        // the product's structured data gets the same rating and reviews that are now on the page
        const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].find((s) => s.textContent.includes('"@type":"Product"'));
        if (!ld) return;
        try {
          const data = JSON.parse(ld.textContent);
          data.aggregateRating = { '@type': 'AggregateRating', ratingValue: d.average.toFixed(1), reviewCount: d.count, bestRating: '5', worstRating: '1' };
          data.review = d.items.slice(0, 6).map((r) => ({
            '@type': 'Review',
            reviewRating: { '@type': 'Rating', ratingValue: String(r.rating), bestRating: '5', worstRating: '1' },
            author: { '@type': 'Person', name: r.name },
            datePublished: String(r.date).slice(0, 10),
            reviewBody: r.text,
          }));
          ld.textContent = JSON.stringify(data);
        } catch {}
      })
      .catch(() => {});
  }
}

/* ---------- The kit section's hinged-box loop plays only while it is on screen.
   The film is not on every version of the page; without the guard, observe(null) throws and stops
   everything below it (the kit gallery's arrows, flip and dots among them). ---------- */
if (!reduce && $('#kitFilm')) {
  const boxObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const film = entry.target;
      if (entry.intersectionRatio >= 0.35) {
        film.play().catch(() => {});
      } else {
        film.pause();
      }
    }
  }, { threshold: 0.35 });
  const kitFilm = $('#kitFilm'); // not on the page in the current kit layout
  if (kitFilm) boxObserver.observe(kitFilm);
}

/* ---------- Pricing: swipeable kit photos (the box closed and open first, then card, a student holding the card, passport, a student holding the passport, badge, a short film of the badge pinning onto a student's blazer), like a shop's product gallery.
   Swiping is native scroll-snap; this keeps the arrows and dots in step and adds arrow keys + clicks.
   Tapping the card or the passport turns it over; it turns back once you swipe on.
   The photos also advance on their own every 4 s while on screen, pausing during keyboard use, while a
   photo is turned over, and when the tab is hidden (under "reduce motion" they jump instead of sliding). ---------- */
{
  const track = $('#kitGalleryTrack');
  const gallery = track.closest('.kit-gallery');
  const slides = $$('.kit-gallery-slide', track);
  const arrows = $$('[data-kit-step]');
  const dots = $$('.kit-gallery-dots i');
  const flippable = slides.filter((slide) => slide.querySelector('.kit-flip'));
  const last = slides.length - 1;
  let active = 0;

  let kitVisible = false;
  let kitTimer;

  function scheduleKitPhoto() {
    clearTimeout(kitTimer);
    const resting = kitVisible && !document.hidden
      && !gallery.querySelector(':focus-visible')
      && !flippable.some((slide) => slide.classList.contains('is-flipped'));
    // a slide can ask to stay up longer (the badge film needs time to finish)
    const hold = Number(slides[active].dataset.hold) || 4000;
    if (resting) kitTimer = setTimeout(() => showKitPhoto((active + 1) % slides.length), hold);
  }
  // Film slides (the badge flying onto a student's blazer) play from the start each time they come up and rewind
  // when you move on. Under "reduce motion" they skip straight to the last frame, with the badge already pinned.
  let filmAt = -1;
  function syncKitFilm() {
    if (active === filmAt) return;
    filmAt = active;
    slides.forEach((slide, i) => {
      const film = slide.querySelector('video');
      if (!film) return;
      if (i !== active) {
        film.pause();
        if (film.currentTime) film.currentTime = 0;
      } else if (reduce) {
        const toEnd = () => { film.currentTime = Math.max(0, film.duration - 0.05); };
        if (film.readyState >= 1) toEnd();
        else {
          film.addEventListener('loadedmetadata', toEnd, { once: true });
          film.preload = 'auto';
          film.load();
        }
      } else {
        film.currentTime = 0;
        film.play().catch(() => {});
      }
    });
  }
  function setFlipped(slide, on) {
    slide.classList.toggle('is-flipped', on);
    $$('.kit-flip, .kit-flip-hint', slide).forEach((button) => button.setAttribute('aria-pressed', String(on)));
    scheduleKitPhoto();
  }

  function showKitPhoto(index) {
    // wrap around: past the last photo comes the first again, and back from the first goes to the last
    const next = ((index % slides.length) + slides.length) % slides.length;
    // wrapping (last -> first or first -> last) jumps straight there instead of sliding across every photo
    const wraps = Math.abs(next - active) > 1;
    track.scrollTo({ left: track.clientWidth * next, behavior: reduce || wraps ? 'instant' : 'smooth' });
  }
  function syncKitPhoto() {
    active = Math.max(0, Math.min(last, Math.round(track.scrollLeft / track.clientWidth)));
    dots.forEach((dot, i) => dot.classList.toggle('is-on', i === active));
    // the cut-out student photos blend their white away, so the stage ring would show through a white shirt: hide it
    gallery.classList.toggle('is-cutout', slides[active].classList.contains('kit-gallery-cutout'));
    flippable.forEach((slide) => { if (slides.indexOf(slide) !== active) setFlipped(slide, false); });
    syncKitFilm();
    scheduleKitPhoto();
  }
  track.addEventListener('scroll', syncKitPhoto, { passive: true });
  new IntersectionObserver(([entry]) => { kitVisible = entry.isIntersecting; scheduleKitPhoto(); }, { threshold: 0.4 }).observe(gallery);
  document.addEventListener('visibilitychange', scheduleKitPhoto);
  gallery.addEventListener('focusin', scheduleKitPhoto);
  gallery.addEventListener('focusout', () => requestAnimationFrame(scheduleKitPhoto));
  $$('.kit-flip, .kit-flip-hint', track).forEach((button) => button.addEventListener('click', () => {
    const slide = button.closest('.kit-gallery-slide');
    setFlipped(slide, !slide.classList.contains('is-flipped'));
  }));
  arrows.forEach((arrow) => arrow.addEventListener('click', () => showKitPhoto(active + Number(arrow.dataset.kitStep))));
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showKitPhoto(active + (event.key === 'ArrowRight' ? 1 : -1));
  });
  // keep the current photo in place when the stage changes width (orientation change, window resize)
  window.addEventListener('resize', () => track.scrollTo({ left: track.clientWidth * active, behavior: 'instant' }));
  syncKitPhoto();
}

/* ---------- Card-number veil: blur the last four digits of the X3 Card number in the kit film ----------
   YATICORP_X3_Video_final_v7.mp4 (and v9, the same film frame for frame with the X3 PASSPORT cover painted over the
   AI PASSPORT one at 0:11.0–0:11.67) shows the X3 Card's number (2401 0003 4477 0001) twice: as the card comes out of the
   box and turns to face the camera (0:00.9–0:04.6), and on the wallet card in the phone (0:18.0–0:19.3). Each track
   below holds keyframes of [film seconds, centre x, centre y, width, height, angle°] in 1920×1080 film pixels for a box
   round the "0001" (found from the card's corners, frame by frame), linear in between; a veil shows from its first
   keyframe to its last. The veils sit on top of the <video>, follow its rendered frame (object-fit cover or contain,
   any transform) and move on every video frame.
   The kit film card plays YATICORP_X3_Video_final1_newbox.mp4: the hero's square box opening, then the rest of v7
   54 frames later.
   It passes { from, shift }: only v7 times from `from` on are shown, `shift` seconds later. */
function cardVeil(video, { from = 0, shift = 0 } = {}) {
  if (!video) return;
  const CARD_VEILS = [
    // the X3 Card: in the open box (0:00.9), lifted out and turned to face the camera, held, then turned over (0:04.6)
    [
      [0.9, 1134.9, 628.9, 36.3, 28, -79.5], [1.2, 1136.4, 626.4, 36.2, 28, -80.8], [1.6, 1141, 618.8, 34.6, 29.2, -86.1], [2.067, 1147, 606.3, 37, 29.8, -94.9], [2.167, 1140.1, 601.4, 35.7, 30.6, -90], [2.2, 1139.6, 595.1, 34.8, 30.8, -85.1],
      [2.267, 1127.2, 582.7, 44, 30.9, -71.6], [2.367, 1103.7, 559.7, 59.5, 30.5, -49.1], [2.4, 1092.6, 549.8, 59.5, 31.3, -41.4], [2.467, 1082, 538.1, 61.6, 32.6, -27.9], [2.533, 1071.7, 540.8, 63.1, 33.6, -16.3], [2.6, 1071.8, 545.9, 62.9, 35.2, -6.7],
      [2.667, 1076.5, 554.2, 63.2, 37.2, -3.2], [2.7, 1072, 548.5, 69.5, 38.7, -1.8], [2.767, 1073.2, 547.6, 83.3, 45.3, -4.3], [2.8, 1081.7, 545.9, 91.1, 49.6, -5.2], [2.867, 1080, 543.5, 110.5, 60, -6.8], [2.9, 1089.8, 542.3, 119.8, 65.3, -7.8],
      [3.067, 1102, 536, 165.5, 89, -10], [3.133, 1105, 533.8, 175.2, 94.8, -10.2], [3.2, 1109.1, 533.4, 178.7, 97, -10.4], [3.267, 1093.3, 555.4, 181.8, 98.7, -6.2], [3.333, 1084.2, 576, 184.2, 99.3, -3.2], [3.367, 1074.7, 580.7, 186.3, 100.2, -1.4],
      [3.5, 1072.3, 588.1, 186.6, 100.6, -0.2], [4.333, 1071.2, 587.9, 185.6, 101.1, -0.1], [4.367, 1072.2, 589.5, 183.1, 101.6, -0.2], [4.433, 1061.8, 589, 176.8, 102, -0.2], [4.5, 1041.1, 591.3, 140.7, 103.7, -0.6], [4.533, 1029, 587.2, 118.3, 104.1, -0.7],
      [4.567, 1011, 591.7, 87.8, 104.5, -0.6], [4.6, 987.6, 590.4, 51.4, 105.2, -2.2],
    ],
    // the wallet card on the phone: fades in at 0:18.0, holds, then slides out to the right with the scene (0:19.3)
    [
      [17.99, 1421.1, 672, 48.4, 26, 0], [18.233, 1421.1, 654, 48.4, 26, 0], [19.067, 1421.1, 654, 48.4, 26, 0], [19.1, 1431.1, 654, 48.4, 26, 0], [19.133, 1465.1, 654, 48.4, 26, 0], [19.167, 1521.1, 654, 48.4, 26, 0],
      [19.2, 1615.1, 654, 48.4, 26, 0], [19.233, 1751.1, 654, 48.4, 26, 0], [19.267, 1911.1, 654, 48.4, 26, 0],
    ],
  ];
  const host = video.parentElement;
  const FRAME = [1920, 1080];
  const FPS = 30;
  const veils = CARD_VEILS.map(() => {
    const el = document.createElement('span');
    el.className = 'num-veil';
    el.setAttribute('aria-hidden', 'true');
    host.appendChild(el);
    return el;
  });
  // where the film's pixels land inside the host: offset and scale
  const frame = () => {
    const vr = video.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    if (!vr.width || !hr.width) return null;
    const cover = getComputedStyle(video).objectFit !== 'contain';
    const s = (cover ? Math.max : Math.min)(vr.width / FRAME[0], vr.height / FRAME[1]);
    return { s, x: vr.left - hr.left - host.clientLeft + (vr.width - FRAME[0] * s) / 2, y: vr.top - hr.top - host.clientTop + (vr.height - FRAME[1] * s) / 2 };
  };
  const boxAt = (track, t) => {
    if (t < track[0][0] - 1e-3 || t > track[track.length - 1][0] + 1e-3) return null;
    let i = 1;
    while (i < track.length - 1 && track[i][0] < t) i++;
    const a = track[i - 1];
    const b = track[i];
    const p = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
    return a.slice(1).map((v, k) => v + (b[k + 1] - v) * p);
  };
  let t = 0; // film time of the frame on screen
  const update = () => {
    const f = frame();
    if (!f) return;
    const ft = Math.floor(t * FPS + 0.01) / FPS - shift; // v7 time of the frame on screen
    veils.forEach((el, i) => {
      const b = ft < from - 1e-3 ? null : boxAt(CARD_VEILS[i], ft);
      el.classList.toggle('is-on', !!b);
      if (!b) return;
      const [cx, cy, w, h, deg] = b;
      el.style.width = `${w * f.s}px`;
      el.style.height = `${h * f.s}px`;
      el.style.transform = `translate(${f.x + (cx - w / 2) * f.s}px, ${f.y + (cy - h / 2) * f.s}px) rotate(${deg}deg)`;
      el.style.setProperty('--veil', `${Math.max(2.5, 0.16 * h * f.s).toFixed(1)}px`);
    });
  };
  const now = () => { t = video.currentTime; update(); };
  if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
    // in step with the frames as they are shown
    const onFrame = (_, meta) => { t = meta.mediaTime; update(); video.requestVideoFrameCallback(onFrame); };
    video.requestVideoFrameCallback(onFrame);
  } else {
    let raf = 0;
    const loop = () => { now(); raf = video.paused || video.ended ? 0 : requestAnimationFrame(loop); };
    video.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(loop); });
  }
  video.addEventListener('seeked', now);
  video.addEventListener('loadedmetadata', now);
  const ro = new ResizeObserver(() => { if (video.isConnected) update(); else ro.disconnect(); });
  ro.observe(host);
  now();
}

/* ---------- Kit film: play only 0:03 → 0:30 of the kit film, on a loop ---------- */
{
  const film = document.getElementById('kitFilm');
  if (film) {
    const START = 3;
    const END = 30;
    const restart = () => {
      film.currentTime = START;
      if (!reduce) film.play().catch(() => {});
    };
    film.addEventListener('loadedmetadata', () => {
      if (film.currentTime < START) film.currentTime = START;
    });
    film.addEventListener('timeupdate', () => {
      if (film.currentTime >= END - 0.15) restart();
    });
    film.addEventListener('ended', restart);
  }
}

/* ---------- Passport at a glance ---------- */
{
  const dots = $('#gDots');
  if (dots) {
    dots.innerHTML = Array.from({ length: 100 }, (_, i) => `<i style="--i:${i}"></i>`).join('');
    new IntersectionObserver(
      ([en], obs) => {
        if (!en.isIntersecting) return;
        dots.classList.add('is-on');
        obs.disconnect();
      },
      { threshold: 0.4 }
    ).observe(dots);
  }
  // decorative QR-style pattern
  const qr = $('#gQr');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = 17;
  const inFinder = (x, y) => [[0, 0], [N - 7, 0], [0, N - 7]].find(([fx, fy]) => x >= fx && x < fx + 7 && y >= fy && y < fy + 7);
  let cells = '';
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const f = inFinder(x, y);
      let on;
      if (f) {
        const dx = x - f[0];
        const dy = y - f[1];
        const ring = dx === 0 || dy === 0 || dx === 6 || dy === 6;
        const core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
        on = ring || core;
      } else on = rnd() < 0.46;
      if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
  qr.innerHTML = `<svg viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${cells}</svg>`;
}

/* ---------- Government certificate: the small preview opens the full sample ---------- */
{
  const dlg = $('#certDlg');
  const btn = $('#gvCertBtn');
  if (dlg && btn) {
    btn.addEventListener('click', () => {
      dlg.showModal();
      lenis?.stop();
    });
    dlg.addEventListener('close', () => lenis?.start());
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); // backdrop or the close button
    });
  }
}

// swipe down at the top of the page to refresh (touch screens)
initPullToRefresh();

/* ---------- Kit feature cards: open the matching Job-readiness tab ---------- */
document.querySelectorAll('.kit-flow a[data-tab]').forEach((a) => {
  a.addEventListener('click', () => {
    document.getElementById(a.dataset.tab)?.click();
  });
});

/* ---------- Kit cards: the tiny tapping hand on card 1 goes away once any card has been clicked ---------- */
{
  const flow = document.getElementById('kitFlow');
  flow?.addEventListener('click', (e) => { if (e.target.closest('li')) flow.classList.add('is-tapped'); }, true);
}

/* ---------- Kit cards on phones: "Show 10 more" / "Show less" ---------- */
{
  const more = document.getElementById('kitMore');
  const flow = document.getElementById('kitFlow');
  if (more && flow) {
    more.addEventListener('click', () => {
      const open = flow.classList.toggle('is-open');
      more.setAttribute('aria-expanded', String(open));
      more.querySelector('.kit-more-label').textContent = open ? 'Show less' : 'Show 10 more';
      if (!open) glideTo(flow);
    });
  }
}

/* ---------- Language guide video: plays only while the section is on screen, muted by default ----------
   It always starts silent; only the speaker button turns the sound on (and it then stays on until muted again). */
{
  const v = document.getElementById('greetVideo');
  const btn = document.getElementById('greetSound');
  const playBtn = document.getElementById('greetPlay');
  if (v) {
    let wantSound = false; // muted by default: true once the visitor turns the sound on with the speaker button
    let onScreen = false;
    let userPaused = false; // true once the visitor pauses it themselves: it then stays paused until they press play
    const paint = () => {
      if (!btn) return;
      btn.setAttribute('aria-pressed', String(!v.muted));
      btn.setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off');
    };
    const start = () => {
      v.muted = !wantSound;
      v.play().catch(() => {
        // sound was blocked (no tap yet): play silently for now
        v.muted = true;
        v.play().catch(() => {});
      });
    };
    v.addEventListener('volumechange', paint);
    paint();
    // play / pause button: shows the pause icon while the film is playing
    const paintPlay = () => {
      if (!playBtn) return;
      playBtn.setAttribute('aria-pressed', String(!v.paused));
      playBtn.setAttribute('aria-label', v.paused ? 'Play video' : 'Pause video');
    };
    v.addEventListener('play', paintPlay);
    v.addEventListener('pause', paintPlay);
    v.addEventListener('ended', paintPlay);
    paintPlay();
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        if (v.paused) {
          userPaused = false;
          start();
        } else {
          userPaused = true;
          v.pause();
        }
      });
    }
    if (btn) {
      btn.addEventListener('click', () => {
        wantSound = v.muted;
        v.muted = !wantSound;
        if (wantSound && v.paused && !userPaused) v.play().catch(() => {});
      });
    }
    if (reduce) {
      v.removeAttribute('loop');
    } else {
      new IntersectionObserver(([en]) => {
        onScreen = en.isIntersecting;
        if (onScreen) return start();
        // scrolled away from the section: stop and rewind, so coming back always plays from the beginning
        v.pause();
        userPaused = false;
        try {
          v.currentTime = 0;
        } catch {}
      }, { threshold: 0.25 }).observe(v);
      // the first tap / key press on the page unlocks sound for a video that had to start silently
      const unlock = (e) => {
        if ((btn && btn.contains(e.target)) || (playBtn && playBtn.contains(e.target))) return;
        if (onScreen && wantSound && v.muted) v.muted = false;
      };
      window.addEventListener('pointerdown', unlock);
      window.addEventListener('keydown', unlock);
    }
  }
}

/* ---------- Certificate section: auto-playing step demo ----------
   The mascot walks the viewer through Step 1 → 4 on a loop while the section is on screen (pauses only
   off-screen). Clicking or pressing Enter on a step jumps to it. Reduced motion: no autoplay, final scene stays. */
{
  const split = document.querySelector('.cert-split');
  const stage = document.getElementById('certDemo');
  const steps = [...document.querySelectorAll('#certSteps li[data-step]')];
  if (split && stage && steps.length === 4) {
    const scenes = [...stage.querySelectorAll('.cd-scene')];
    const bubble = document.getElementById('certBubble');
    const timerEl = document.getElementById('certTimer');
    const LINES = [
      ['Step 1 · Unlock', 'Scan your X3 Card, log in, and your whole platform unlocks!'],
      ['Step 2 · Learn', 'Now complete your course at your own pace. I’ll guide you!'],
      ['Step 3 · Exam', 'Take your exam online. Don’t worry, I’m right behind you!'],
      ['You did it!', 'Congratulations! You’re now Government certified.'],
    ];
    const DUR = [13000, 6500, 6000, 12000];
    // step 4: the mascot walks off, comes back carrying the certificate and hands it to the students
    const CARRY_LINE = ['Step 4 · Certificate', 'Here I come with your certificate!'];
    const guide = stage.querySelector('.cd-guide');
    const carry = stage.querySelector('.cd-carry');
    const students = stage.querySelector('.cd-students');
    let giveT = 0;
    // step 1 plays 0:06–0:19 of the kit film on a loop while that scene is showing
    const film = document.getElementById('certFilm');
    const CLIP = [6, 19];
    const playFilm = (on) => {
      if (!film) return;
      if (!on || reduce) { film.pause(); return; }
      if (film.preload !== 'auto') film.preload = 'auto';
      const go = () => { film.currentTime = CLIP[0]; film.play().catch(() => {}); };
      if (film.readyState >= 1) go(); else film.addEventListener('loadedmetadata', go, { once: true });
    };
    if (film) {
      cardVeil(film);
      film.addEventListener('timeupdate', () => { if (film.currentTime >= CLIP[1]) film.currentTime = CLIP[0]; });
      if (reduce) { film.preload = 'metadata'; film.addEventListener('loadedmetadata', () => { film.currentTime = 8.5; }, { once: true }); }
    }
    let cur = -1;
    let timer = 0;
    let started = 0;
    let remaining = 0;
    let visible = false;
    let hovering = false;
    let clock = 0;

    const runClock = () => {
      clearInterval(clock);
      if (!timerEl) return;
      let sec = 45 * 60;
      const draw = () => { timerEl.textContent = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`; };
      draw();
      if (reduce) return;
      clock = setInterval(() => { sec -= 7; draw(); }, 120);
    };

    const countUp = (el) => {
      const target = +el.dataset.count;
      const dur = +el.dataset.dur || 2000;
      const t0 = performance.now() + (reduce ? 0 : +el.dataset.delay || 0);
      const scene = el.closest('.cd-scene');
      el.textContent = reduce ? String(target) : '0';
      if (reduce) return;
      const tick = (now) => {
        const p = Math.min(1, Math.max(0, (now - t0) / dur));
        el.textContent = String(Math.round(target * (0.5 - Math.cos(Math.PI * p) / 2)));
        if (p < 1 && scene.classList.contains('is-on')) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const say = (line) => {
      if (!bubble) return;
      bubble.querySelector('small').textContent = line[0];
      bubble.querySelector('span').textContent = line[1];
      bubble.classList.remove('is-pop');
      void bubble.offsetWidth;
      bubble.classList.add('is-pop');
    };
    // the mascot, off-stage on the right, picks up the certificate and walks all the way to the students
    const bringOver = () => {
      const st = stage.getBoundingClientRect();
      const s = students.getBoundingClientRect();
      const home = st.left + guide.offsetLeft + carry.offsetLeft + carry.offsetWidth / 2; // where the certificate sits when the mascot is in its usual spot
      const to = Math.min(0, s.left + s.width * 0.8 - home);
      guide.style.setProperty('--to', `${to.toFixed(1)}px`);
      stage.dataset.give = 'carry';
      giveT = setTimeout(handOver, 2300);
    };
    // the certificate leaves the mascot's hands and lands exactly on the one in the students' photo
    const handOver = () => {
      const g = guide.getBoundingClientRect();
      const s = students.getBoundingClientRect();
      const w = carry.offsetWidth;
      const h = carry.offsetHeight;
      const finish = () => { stage.dataset.give = 'done'; };
      if (!w || !h) { finish(); say(LINES[3]); return; }
      carry.style.setProperty('--gx', `${(s.left + s.width * 0.372 - (g.left + carry.offsetLeft)).toFixed(1)}px`);
      carry.style.setProperty('--gy', `${(s.top + s.height * 0.455 - (g.top + carry.offsetTop)).toFixed(1)}px`);
      carry.style.setProperty('--gsx', ((s.width * 0.314) / w).toFixed(4));
      carry.style.setProperty('--gsy', ((s.height * 0.436) / h).toFixed(4));
      stage.dataset.give = 'pass';
      giveT = setTimeout(() => {
        stage.dataset.give = 'back';
        say(LINES[3]);
        giveT = setTimeout(finish, 1300);
      }, 900);
    };

    const show = (i) => {
      cur = i;
      stage.dataset.scene = String(i);
      steps.forEach((li, k) => {
        li.classList.toggle('is-active', k === i);
        li.classList.toggle('is-done', k < i);
        li.setAttribute('aria-pressed', String(k === i));
        li.style.setProperty('--cd-dur', `${DUR[k]}ms`);
        const bar = li.querySelector('.cd-bar');
        if (bar) { bar.style.display = 'none'; void bar.offsetWidth; bar.style.display = ''; }
      });
      scenes.forEach((sc) => sc.classList.toggle('is-on', +sc.dataset.scene === i));
      clearTimeout(giveT);
      const bring = i === 3 && !reduce && guide && carry && students;
      if (bring) {
        // leave → carry (walks right up to the students) → pass (hands it over) → back (walks home) → done (jumps)
        stage.dataset.give = 'leave';
        giveT = setTimeout(bringOver, 1150);
      } else {
        delete stage.dataset.give;
      }
      say(bring ? CARRY_LINE : LINES[i]);
      if (i === 2) runClock(); else clearInterval(clock);
      scenes[i].querySelectorAll('[data-count]').forEach(countUp);
      playFilm(i === 0 && visible);
      remaining = DUR[i];
    };

    const stop = () => { clearTimeout(timer); timer = 0; };
    const run = () => {
      stop();
      if (reduce || !visible || hovering) return;
      started = performance.now();
      timer = setTimeout(() => { show((cur + 1) % 4); run(); }, remaining);
    };
    const pause = () => {
      if (timer) remaining = Math.max(400, remaining - (performance.now() - started));
      stop();
      split.classList.add('is-paused');
    };
    const resume = () => { split.classList.remove('is-paused'); run(); };

    steps.forEach((li, k) => {
      const go = () => { show(k); run(); };
      li.addEventListener('click', go);
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
    });

    if (reduce) {
      show(3);
    } else {
      show(0);
      // gentle 3D parallax that follows the mouse
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        let raf = 0;
        stage.addEventListener('pointermove', (e) => {
          if (raf) return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            const r = stage.getBoundingClientRect();
            stage.style.setProperty('--px', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
            stage.style.setProperty('--py', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
          });
        });
        stage.addEventListener('pointerleave', () => {
          stage.style.setProperty('--px', '0');
          stage.style.setProperty('--py', '0');
        });
      }
      new IntersectionObserver(([en]) => {
        const was = visible;
        visible = en.isIntersecting;
        if (visible && !was) {
          if (!stage.dataset.played) { stage.dataset.played = '1'; show(0); }
          else if (cur === 0) playFilm(true);
          resume();
        } else if (!visible && was) {
          playFilm(false);
          pause();
        }
      }, { threshold: 0.35 }).observe(split);
    }
  }
}

/* ---------- Kit section: feature spotlight ----------
   All 15 cards show first; 2s after the grid comes on screen, each card in turn flies forward (from its own
   spot in the grid) as a navy card that plays a screen recording of the real platform, while the rest blur. Loops
   while on screen (it does not pause on hover). Clicking a card plays that card's demo. */
{
  const stage = document.getElementById('kfStage');
  const spot = document.getElementById('kfSpot');
  const flow = document.getElementById('kitFlow');
  if (stage && spot && flow && !reduce) {
    const items = [...flow.querySelectorAll(':scope > li')];
    const ic = (id) => `<svg><use href="#${id}" /></svg>`;
    /* The centre stage plays a screen recording of the real X3 platform (the yati-lms student app) for every card:
       the app itself, signed in with a demo card and recorded at the panel's own shape (1152 × 810, no sound).
       Each recording starts on the feature's own screen (the app's bottom nav bar is left out) and then uses it.
       REC[i] is card i's file in public/lms (x3-<name>.mp4 and its first frame, x3-<name>.jpg).
       Cards 02–07 are the six AI and data courses: each film opens that course from My Courses, answers its
       first quick check and shows its curriculum. A card with no recording (null) is passed over by the cycle,
       and a click on it does nothing here. */
    const REC = ['career', 'ai-basic', 'ai-foundations', 'ai-tools', 'ai-applied', 'data-analytics', 'power-bi', 'lingo', 'games', 'extra', 'comp', 'resume', 'aptitude', 'interview', 'jobs'];
    // the next card after i that has a recording, or -1 when i was the last one
    const nextRec = (i) => { for (let n = i + 1; n < REC.length; n++) if (REC[n]) return n; return -1; };
    const REC_MAX = 45000; // ms: a card moves on when its recording ends; this is only the limit if it never does
    // shown in the centre stage before the cycle starts (wide layout only)
    // the centre card's resting state: "Everything inside Yaticorp X3" with the kit film playing
    const INTRO = `<div class="kf-intro2"><div class="kf-intro-h"><span class="chip gold">${ic('i-star')} 15 features · 1 card</span><b>Everything inside Yaticorp X3</b></div>
      <div class="kf-film is-box is-zoom"><img class="kf-shut" src="/x3-film-poster-newbox.jpg" alt="The Yaticorp X3 kit box, closed" width="1280" height="720" decoding="async" /></div></div>`;
    const INTRO_HOLD = 1400; // ms the closed box shows before card 01 starts
    const CLIP = [0, 31.8]; // seconds of the kit film to play (all of it): the box opens, the X3 Card turns over, …
    // newbox = the hero's square box (hero-reveal.webm 1.5–6.6 s, cut out) opening on final1's grey backdrop (frames 0–142),
    // a dissolve (143–152), then v7 from its frame 99 on (+54 frames)
    const BOX_END = 148 / 30; // the space above/below the film takes the box scene's grey until here (the middle of the dissolve)
    const VEIL_MAP = { from: 89 / 30, shift: 54 / 30 }; // v7's card number shows from the dissolve on (newbox frame 143)
    // close-up of the box: while it opens, the film is zoomed so the open box (BOX_FRAME, in film pixels, with a little of
    // its shadow) fills BOX_FILL of the card's height; from ZOOM_END it pulls back to the whole 16:9 frame (CSS transition)
    const BOX_FRAME = [556, 100, 1360, 965];
    const BOX_FILL = 0.9;
    const ZOOM_END = 137 / 30; // just before the dissolve, so the card scene arrives at full frame
    const FILM_SPEED = 1.5; // the film plays faster than real time

    // every round starts with the heading and the closed kit box for a moment, then cards 01, 02, 03 … 15 play
    const wide = window.matchMedia('all');
    let k = -1;
    let timer = 0;
    let visible = false;
    let anim = null;
    let single = false; // true while showing a card the visitor clicked

    const fill = (i) => {
      const li = items[i];
      const icon = li.querySelector('.ic use')?.getAttribute('href') || '#i-star';
      const title = li.querySelector('b').textContent;
      spot.innerHTML = `<div class="kf-head"><span class="kf-ic"><svg><use href="${icon}" /></svg></span>
        <div><b>${title}</b><small>${li.querySelector('small').textContent}</small></div>
        <span class="kf-n">${String(i + 1).padStart(2, '0')} / ${items.length}</span></div>
        <div class="kf-rec"><video src="/lms/x3-${REC[i]}.mp4" poster="/lms/x3-${REC[i]}.jpg" muted playsinline preload="auto" aria-label="${title}: screen recording of the Yaticorp X3 platform"></video>
          <span class="kf-rec-live"><i></i>Live on X3</span><span class="kf-rec-bar"><i></i></span></div>
        <div class="kf-dots">${items.map((_, n) => `<i class="${n === i ? 'on' : ''}"></i>`).join('')}</div>`;
    };
    const rec = () => spot.querySelector('.kf-rec video');
    // play the card's recording from the start; the card moves on when it ends (or cannot load)
    const play = () => {
      const v = rec();
      if (!v) return;
      const bar = spot.querySelector('.kf-rec-bar i');
      const next = (wait) => { if (!v.isConnected) return; clearTimeout(timer); timer = setTimeout(after, wait); };
      v.addEventListener('timeupdate', () => { if (v.duration) bar.style.transform = `scaleX(${Math.min(1, v.currentTime / v.duration)})`; });
      v.addEventListener('ended', () => next(700));
      v.addEventListener('error', () => next(2500));
      v.currentTime = 0;
      v.play().catch(() => {});
    };
    const fromCard = (i) => {
      // no card is selected while the intro film hands over to card 1 (k is -1 then): use a neutral fade.
      // Without this guard, scrolling the section back into view at that moment threw a TypeError.
      if (!items[i]) return 'translate(0, 30px) scale(0.6)';
      const c = items[i].getBoundingClientRect();
      const s = spot.getBoundingClientRect();
      if (!c.width) return 'translate(0, 30px) scale(0.6)';
      return `translate(${c.left + c.width / 2 - (s.left + s.width / 2)}px, ${c.top + c.height / 2 - (s.top + s.height / 2)}px) scale(${Math.max(0.3, c.width / s.width)})`;
    };
    const film = () => spot.querySelector('.kf-film video');

    // after a card: the next card in the cycle, or back to the film (after card 15, or after a clicked card)
    // after a card: carry on to the next card in order (also after a clicked card); after card 15, the film
    const after = () => {
      single = false;
      const n = nextRec(k);
      if (n < 0) hide(); // after the last recording: back to the kit film
      else hide(() => show(n));
    };
    const show = (i) => {
      k = i;
      film()?.pause();
      items.forEach((li, n) => li.classList.toggle('is-src', n === i));
      stage.classList.add('is-spot');
      fill(i);
      spot.classList.remove('is-intro');
      spot.classList.add('is-on');
      anim?.cancel();
      anim = spot.animate([{ opacity: 0, transform: fromCard(i) }, { opacity: 1, transform: 'none' }],
        { duration: 650, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'forwards' });
      clearTimeout(timer);
      timer = setTimeout(after, REC_MAX);
      play();
    };
    const hide = (then) => {
      if (!spot.classList.contains('is-on')) { then ? then() : intro(); return; }
      if (spot.classList.contains('is-intro')) {
        if (!then) return;
        film()?.pause();
        anim = spot.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 300, fill: 'forwards' });
        anim.onfinish = () => { spot.classList.remove('is-on', 'is-intro'); then(); };
        return;
      }
      anim?.cancel();
      anim = spot.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: fromCard(k) }],
        { duration: 380, easing: 'cubic-bezier(0.5, 0, 0.8, 0.4)', fill: 'forwards' });
      anim.onfinish = () => {
        spot.classList.remove('is-on');
        if (then) then();
        else { stage.classList.remove('is-spot'); items.forEach((li) => li.classList.remove('is-src')); intro(); }
      };
    };
    // show the film card and play the clip from the start; when it ends, the 15 cards play one after another
    const intro = () => {
      if (!wide.matches) return;
      clearTimeout(timer);
      spot.style.height = '';
      spot.innerHTML = INTRO;
      spot.classList.add('is-on', 'is-intro');
      anim?.cancel();
      anim = spot.animate([{ opacity: 0, transform: 'scale(0.97)' }, { opacity: 1, transform: 'none' }], { duration: 450, easing: 'ease-out' });
      const box = spot.querySelector('.kf-film');
      // the zoom that puts the closed box in the middle of the card at BOX_FILL of its height (never below the whole frame)
      const zoomToBox = () => {
        const W = box.clientWidth;
        const H = box.clientHeight;
        if (!W || !H) return;
        const s = Math.min(W / 1920, H / 1080); // object-fit: contain (the picture is the film's first frame, 16:9)
        const [x0, y0, x1, y1] = BOX_FRAME;
        const z = Math.min(2.2, Math.max(1, Math.min((BOX_FILL * H) / ((y1 - y0) * s), (BOX_FILL * W) / ((x1 - x0) * s))));
        const dx = ((x0 + x1) / 2 - 960) * s; // box centre from the card's centre
        const dy = ((y0 + y1) / 2 - 540) * s;
        box.style.setProperty('--box-zoom', `translate(${(-dx * z).toFixed(1)}px, ${(-dy * z).toFixed(1)}px) scale(${z.toFixed(4)})`);
      };
      zoomToBox();
      const ro = new ResizeObserver(() => { if (box.isConnected) zoomToBox(); else ro.disconnect(); });
      ro.observe(box);
      k = -1;
      // on screen: card 01 follows straight after (off screen: resume() starts it when the section comes into view)
      if (visible) timer = setTimeout(startCards, INTRO_HOLD);
    };
    const startCards = () => { if (spot.classList.contains('is-intro')) hide(() => show(0)); };
    const stop = () => { clearTimeout(timer); timer = 0; film()?.pause(); rec()?.pause(); };
    const resume = () => {
      if (!visible) return;
      if (wide.matches) {
        // back on screen: the closed box, then card 01 straight after
        if (spot.classList.contains('is-intro')) { clearTimeout(timer); timer = setTimeout(startCards, INTRO_HOLD); }
        else { single = false; hide(); }
      } else {
        clearTimeout(timer);
        timer = setTimeout(() => show(Math.max(0, nextRec(k))), 2000);
      }
    };

    // clicking a card: hide the film and play that card's demo, then continue in card order (… 15, then the film)
    flow.addEventListener('click', (e) => {
      const li = e.target.closest('li');
      if (!li || !items.includes(li)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const i = items.indexOf(li);
      if (!REC[i]) return; // no recording for this card yet
      clearTimeout(timer);
      single = true;
      if (spot.classList.contains('is-on') && k === i && !spot.classList.contains('is-intro')) {
        timer = setTimeout(after, REC_MAX); // the card already showing: play its recording again from the start
        play();
        return;
      }
      hide(() => show(i));
    }, true);
    wide.addEventListener('change', () => { if (wide.matches && !spot.classList.contains('is-on')) intro(); });
    intro();
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) resume(); else stop();
    }, { threshold: 0.3 }).observe(stage);
  }
}

/* ---------- Certification partners: on phones the 4 partners are separate cards that glide left → right ----------
   The list is duplicated once (clones hidden from desktop and from screen readers) so the loop is seamless. */
{
  const strip = document.querySelector('.cert-partners');
  if (strip && !strip.dataset.loop) {
    strip.dataset.loop = '1';
    const originals = [...strip.children];
    // three extra copies (4 sets in all), so the strip is always wider than twice any screen and loops seamlessly
    [...originals, ...originals, ...originals].forEach((li) => {
      const c = li.cloneNode(true);
      c.classList.add('cp-clone');
      c.setAttribute('aria-hidden', 'true');
      strip.appendChild(c);
    });
  }
}

/* ---------- Brain games: five games play one after another in the same frame ----------
   Tug of War (Blue team against Gold team), then four games played alone: Running Total (Arjun), Jigsaw (Meera), Sudoku
   Challenge (Arjun) and Rule Switch (Meera). Each game is a short scripted scene: reset() sets its
   start state and `steps` ([delay ms, fn]) play it out, then the next game starts by itself. The tabs show which
   game is on and can also jump to one. Runs while any part of the card is on screen (the game restarts when the card
   comes back into view). Reduced motion: no rotation; a game shows its end state, and the tabs still switch. */
{
  const root = document.getElementById('bgChess');
  const stage = document.getElementById('bgStage');
  if (root && stage) {
    const strip = document.getElementById('bgTabs');
    const tabs = [...strip.querySelectorAll('.bg-tab')];
    const label = document.getElementById('bgMove');
    const players = [...root.querySelectorAll('.bg-player')];
    const subs = players.map((p) => p.querySelector('small'));
    const NAME = ['Arjun', 'Meera'];
    const PHOTO = ['/chess-boy.jpg', '/chess-girl.jpg'];

    // scheduler: every pending timeout lives in `timers` so switching games cancels the old scene cleanly
    let timers = [];
    let instant = false;
    const later = (fn, ms) => { if (instant) fn(); else timers.push(setTimeout(fn, ms)); };
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const say = (t) => { label.textContent = t; };
    const turn = (who) => players.forEach((p, i) => p.classList.toggle('is-turn', i === who)); // 0 Arjun, 1 Meera, -1 neither
    const sub = (a, b) => { if (a != null) subs[0].textContent = a; if (b != null) subs[1].textContent = b; };
    const mine = (who, text) => { subs[who].textContent = text; };
    const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
    const pin = (el, who) => { const p = document.createElement('img'); p.className = `bg-pin${who ? ' m' : ''}`; p.src = PHOTO[who]; p.alt = ''; el.append(p); };
    const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
    const head = (name, d, meta) => `<div class="bg-hd"><b>${icon(d)}${name}</b><span data-k="meta">${meta}</span></div>`;
    const screen = (html) => { const s = document.createElement('div'); s.className = 'bg-screen bg-scr'; s.innerHTML = html; stage.append(s); return s; };
    const $k = (s, k) => s.querySelector(`[data-k="${k}"]`);

    /* Tug of War (Red team against Blue team): the students are split into two teams of three, drawn as stick figures
       leaning back on a rope. A quick question appears; the first member on either side to answer pulls the rope one
       step towards their team. The team that drags the rope's marker past its line (three steps) wins. */
    const tug = () => {
      const WIN = 3;
      // members: [name, team (0 Red, 1 Blue), shirt initial, skin, hair style]
      const MEM = [['Dev', 0, 'D', '#d9a066', 'short'], ['Riya', 0, 'R', '#e8b48a', 'pony'], ['Arjun', 0, 'A', '#c68a5a', 'wavy'],
        ['Meera', 1, 'M', '#e2a878', 'long'], ['Kabir', 1, 'K', '#b97a4e', 'spiky'], ['Sana', 1, 'S', '#efc29c', 'pony']];
      const TEAM = ['Red', 'Blue'];
      // rounds: [question, answer, the member who answers first]. Red, Red, Blue, Red, Red → the marker ends 3 steps left
      const R = [['12 × 3', '36', 2], ['45 + 27', '72', 1], ['100 − 37', '63', 3], ['7 × 6', '42', 0], ['81 ÷ 9', '9', 2]];
      // a cartoon player facing the rope (the right team is mirrored in CSS, so its shirt initial is flipped back):
      // shoes, legs braced in a pull, shorts, a shaded team jersey with a collar and initial, both hands reaching for
      // the rope, a big head with a team sweatband, hair, eyes, a gritted grin. The rope itself is one line drawn
      // behind all six players through their front hands (drawCord below), so it never breaks as they lean
      const HAIR = {
        short: '<path d="M15.6 13 Q14.6 2.2 26 2 Q35.6 2.2 36.4 10.4 Q31.4 6.6 25 7.6 Q20.4 8.6 19.6 14 Z" />',
        wavy: '<path d="M15.4 14 Q13.6 3.4 24 1.8 Q34 1 36.6 9.6 Q33.6 6.2 30 7.4 Q27 5.6 23.6 7.6 Q20 8 19.8 14.6 Q17 15.6 15.4 14 Z" />',
        spiky: '<path d="M15.8 13.6 L15 6 L18.6 7.4 L19 1.6 L23 5 L25.6 0 L28.4 4.6 L32.4 1.6 L32.6 6 L36.6 5.4 L35.8 10.2 Q30.6 6.8 25 7.8 Q20.6 8.8 19.8 14.4 Z" />',
        pony: '<path d="M15.6 13.4 Q14.6 2.4 26 2 Q35.8 2.2 36.4 10.2 Q31.2 6.4 25 7.4 Q20.4 8.4 19.6 14 Z" /><path d="M16.4 8 Q8.6 7.4 7.4 15.6 Q7 21 9.6 24 Q10 18.6 13.4 15.6 Q16 13.8 17.4 12 Z" /><circle cx="15.6" cy="9.4" r="1.6" fill="#f472b6" />',
        long: '<path d="M15.6 13.4 Q14.6 2.4 26 2 Q35.8 2.2 36.4 10.2 Q31.2 6.4 25 7.4 Q20.4 8.4 19.6 14 Z" /><path d="M16 9 Q12.4 16 14 25.6 Q16.6 27 19.4 25.4 L19.4 14 Z" />',
      };
      const shade = (hex, f) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')}`;
      const face = (m) => {
        const [, team, initial, skin, hair] = m;
        const skin2 = shade(skin, 0.86); // the far arm and the neck, in shadow
        const [hi, lo, dark] = team ? ['#60a5fa', '#2563eb', '#1e3a8a'] : ['#f87171', '#dc2626', '#7f1d1d'];
        const ink = 'stroke="#0f172a" stroke-opacity=".5" stroke-width=".8"';
                return `<svg viewBox="0 0 55 75"><defs><linearGradient id="tw-${initial}" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${hi}" /><stop offset="1" stop-color="${lo}" /></linearGradient></defs>
          <path d="M23.4 46 Q19.6 52.6 17.6 58 T12.6 67.6" stroke="${dark}" stroke-width="6.6" stroke-linecap="round" fill="none" />
          <path d="M8 70.4 Q8 66.6 12.6 66.6 Q16.8 66.8 17.4 70.6 Z" fill="#111827" /><path d="M7.6 70.6h10.2" stroke="#e5e7eb" stroke-width="1.3" stroke-linecap="round" />
          <path d="M30 29.4 Q40 33.4 49.4 36.2" stroke="${skin2}" stroke-width="4.8" stroke-linecap="round" fill="none" /><path d="M29.6 29.2 L35 31.6" stroke="${lo}" stroke-width="6" stroke-linecap="round" />
          <circle cx="50" cy="36.6" r="3" fill="${skin2}" ${ink} />
          <path d="M29.4 46 Q35.6 51.4 35.4 57 T31.4 67.4" stroke="${lo}" stroke-width="6.6" stroke-linecap="round" fill="none" />
          <path d="M26.8 70.4 Q26.8 66.4 31.4 66.4 Q35.8 66.6 36.4 70.6 Z" fill="#111827" /><path d="M26.4 70.6h10.4" stroke="#e5e7eb" stroke-width="1.3" stroke-linecap="round" />
          <rect x="17.4" y="43.4" width="19.2" height="7.6" rx="2.6" fill="${dark}" ${ink} />
          <path d="M18.4 27.6 Q18.4 21.6 24.6 21.6 H30.6 Q36.6 21.6 36.6 28 V44.6 Q36.6 48 32.6 48 H22 Q17.6 48 17.6 44 Z" fill="url(#tw-${initial})" ${ink} />
          <path d="M20.8 25 V44.6" stroke="#fff" stroke-opacity=".28" stroke-width="2" stroke-linecap="round" />
          <path d="M23.6 21.8 L27.6 26 L31.6 21.8" stroke="#fff" stroke-width="1.7" stroke-linejoin="round" fill="none" />
          <text x="28" y="40.6" text-anchor="middle" font-size="9.5" font-weight="900" fill="#fff" font-family="inherit"${team ? ' transform="translate(56 0) scale(-1 1)"' : ''}>${initial}</text>
          <rect x="24" y="17.6" width="5.4" height="5" rx="1.6" fill="${skin2}" />
          <path d="M22.4 28.4 Q31 37.4 49.8 38.4" stroke="${skin}" stroke-width="5.2" stroke-linecap="round" fill="none" /><path d="M22.2 28.2 L27.6 32.4" stroke="${hi}" stroke-width="6.6" stroke-linecap="round" />
          <circle class="hn" cx="51.6" cy="38" r="3.3" fill="${skin}" ${ink} />
          <circle class="hd" cx="26.4" cy="12.6" r="9.8" fill="${skin}" ${ink} />
          <ellipse cx="18.6" cy="13.4" rx="2.1" ry="2.7" fill="${skin}" ${ink} />
          <g fill="#2a1b14">${HAIR[hair]}</g>
          <path d="M16.8 9.6 Q26.4 5 36 8.8" stroke="${hi}" stroke-width="2.6" stroke-linecap="round" fill="none" /><path d="M16.8 9.6 Q26.4 5 36 8.8" stroke="#fff" stroke-opacity=".5" stroke-width=".8" fill="none" />
          <path d="M27.6 10.6 L31 11.4M32.8 11.2 L35.6 10.4" stroke="#2a1b14" stroke-width="1.1" stroke-linecap="round" />
          <ellipse cx="29.8" cy="13.8" rx="1.25" ry="1.65" fill="#111827" /><ellipse cx="34.2" cy="13.6" rx="1.1" ry="1.55" fill="#111827" />
          <circle cx="30.2" cy="13.2" r=".45" fill="#fff" /><circle cx="34.5" cy="13" r=".4" fill="#fff" />
          <path d="M35.8 14.4 q1.6 1.4 -.4 2.2" stroke="#0f172a" stroke-opacity=".35" stroke-width=".8" fill="none" stroke-linecap="round" />
          <path d="M29.6 17.4 Q32.6 20.6 35.4 17 Z" fill="#7a1f1f" /><path d="M30.2 17.6 Q32.6 18.6 35 17.3" stroke="#fff" stroke-width=".9" fill="none" />
          <circle cx="29" cy="16.4" r="1.7" fill="#fb7185" fill-opacity=".35" /></svg>`;
      };
      const s = screen(`${head('Tug of War', '<path d="M3 12h18M6 9v6M18 9v6M12 10v4" />', `Round 1/${R.length}`)}
        <div class="tw-score"><b class="l">Red <i data-k="sl">0</i></b><span>pulls</span><b class="r"><i data-k="sr">0</i> Blue</b></div>
        <p class="tw-q" data-k="q">Fastest answer pulls the rope</p>
        <div class="bg-timer" data-k="timer"><i></i></div>
        <div class="tw-field" data-k="field" style="--pull:0"><i class="tw-line l"></i><i class="tw-pole"></i><i class="tw-line r"></i>
          <div class="tw-row"><svg class="tw-cord" aria-hidden="true"><path class="c1" /><path class="c2" /><path class="c3" /></svg><div class="tw-team l">${MEM.slice(0, 3).map((m, i) => `<span class="tw-m" data-m="${i}">${face(m)}</span>`).join('')}</div>
          <i class="tw-rope"><em></em></i>
          <div class="tw-team r">${MEM.slice(3).map((m, i) => `<span class="tw-m" data-m="${i + 3}">${face(m)}</span>`).join('')}</div></div></div>`);
      const meta = $k(s, 'meta');
      const q = $k(s, 'q');
      const timer = $k(s, 'timer');
      const field = $k(s, 'field');
      const score = [$k(s, 'sl'), $k(s, 'sr')];
      const mems = [...s.querySelectorAll('.tw-m')];
      // The rope: one line through the six players' front hands (left to right: Dev, Riya, Arjun | Meera, Kabir, Sana),
      // running on behind each back player's body, with the marker sitting on it halfway between the two teams. The
      // players lean and bounce with CSS, so while anything moves it is redrawn every frame from where the hands are.
      const row = s.querySelector('.tw-row');
      const cord = [...s.querySelectorAll('.tw-cord path')];
      const mark = s.querySelector('.tw-rope em');
      const hands = mems.map((el) => el.querySelector('.hn'));
      const drawCord = () => {
        const rr = row.getBoundingClientRect();
        if (!rr.width || !row.offsetWidth) return;
        const k = rr.width / row.offsetWidth; // the screen fades in from a slight zoom: work in the row's own pixels
        const p = hands.map((h) => { const b = h.getBoundingClientRect(); return [(b.left + b.width / 2 - rr.left) / k, (b.top + b.height / 2 - rr.top) / k]; });
        const w = mems[0].offsetWidth;
        const back = 0.5 * w; // the rope runs on this far past each back player's hands, ending behind their jersey
        const pts = [[p[0][0] - back, p[0][1]], ...p, [p[5][0] + back, p[5][1]]];
        const d = `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
        const sw = w * 0.095;
        cord.forEach((c) => c.setAttribute('d', d));
        cord[0].setAttribute('stroke-width', sw.toFixed(2));
        cord[1].setAttribute('stroke-width', sw.toFixed(2));
        cord[1].setAttribute('stroke-dasharray', `${(sw * 0.55).toFixed(2)} ${(sw * 0.8).toFixed(2)}`);
        cord[2].setAttribute('stroke-width', (sw * 0.28).toFixed(2));
        cord[2].setAttribute('transform', `translate(0 ${(-sw * 0.2).toFixed(2)})`);
        // the marker: on the stretch between the two front hands, at the middle of its own slot
        const mb = mark.parentElement.getBoundingClientRect();
        const mx = (mb.left + mb.width / 2 - rr.left) / k;
        const my = (mb.top + mb.height / 2 - rr.top) / k;
        const [[x1, y1], [x2, y2]] = [p[2], p[3]];
        const y = x2 === x1 ? y1 : y1 + ((mx - x1) / (x2 - x1)) * (y2 - y1);
        mark.style.setProperty('--ry', `${(y - my).toFixed(2)}px`);
      };
      let cordRaf = 0;
      let cordUntil = 0;
      const cordTick = (now) => {
        drawCord();
        const busy = now < cordUntil || (s.classList.contains('is-on') && (field.classList.contains('win-l') || field.classList.contains('win-r')));
        cordRaf = busy ? requestAnimationFrame(cordTick) : 0;
      };
      const follow = (ms = 1000) => {
        cordUntil = performance.now() + ms;
        if (!cordRaf) cordRaf = requestAnimationFrame(cordTick);
      };
      s.addEventListener('transitionrun', () => follow());
      s.addEventListener('animationstart', () => follow());
      if ('ResizeObserver' in window) new ResizeObserver(() => follow(60)).observe(field);
      let pull = 0; // steps towards Red (left) when positive, Blue (right) when negative
      let pulls = [0, 0];
      const clear = () => { mems.forEach((el) => { el.classList.remove('buzz'); el.querySelector('.tw-say')?.remove(); }); field.classList.remove('pull-l', 'pull-r'); };
      const ask = (n) => () => {
        clear();
        q.textContent = `${R[n][0]} = ?`;
        q.classList.remove('win');
        restart(q, 'pop');
        timer.classList.remove('hit');
        restart(timer, 'run');
        meta.textContent = `Round ${n + 1}/${R.length}`;
        turn(-1);
        say(n ? 'Next question! Who answers first?' : 'Quick! Who answers first?');
      };
      const buzz = (n) => () => {
        const [, a, who] = R[n];
        const m = MEM[who];
        const t = m[1];
        const el = mems[who];
        el.classList.add('buzz');
        const bub = document.createElement('b');
        bub.className = 'tw-say';
        bub.textContent = `${a}!`;
        el.append(bub);
        timer.classList.add('hit');
        pull += t ? -1 : 1;
        pulls[t] += 1;
        score[t].textContent = pulls[t];
        field.style.setProperty('--pull', pull);
        field.classList.add(t ? 'pull-r' : 'pull-l');
        turn(t);
        sub(`Red team · ${pulls[0]}`, `Blue team · ${pulls[1]}`);
        say(`${m[0]} (${TEAM[t]}): ${a}! ${TEAM[t]} pulls`);
        follow();
      };
      const win = () => {
        const t = pull > 0 ? 0 : 1;
        field.classList.add(t ? 'win-r' : 'win-l');
        q.textContent = `${TEAM[t]} team wins! 🏆`;
        q.classList.add('win');
        restart(q, 'pop');
        meta.textContent = 'Winner';
        turn(t);
        mine(t, 'Winners');
        say(`${TEAM[t]} team wins the tug of war ${pulls[t]}–${pulls[1 - t]}!`);
        follow();
      };
      const steps = [];
      R.forEach((_, n) => steps.push([n ? 1500 : 300, ask(n)], [1500, buzz(n)]));
      steps.push([1200, win]);
      return {
        reset() {
          pull = 0;
          pulls = [0, 0];
          clear();
          field.classList.remove('win-l', 'win-r');
          field.style.setProperty('--pull', 0);
          score.forEach((el) => { el.textContent = '0'; });
          q.textContent = 'Fastest answer pulls the rope';
          q.classList.remove('win', 'pop');
          timer.classList.remove('run', 'hit');
          meta.textContent = `Round 1/${R.length}`;
          sub('Red team', 'Blue team');
          turn(-1);
          say(`Tug of War: first team to pull ${WIN} steps wins`);
          follow();
        },
        steps,
        hold: 2600,
      };
    };

    /* The four games below are played alone: `solo` says who plays (0 Arjun, 1 Meera) and the other player is hidden. */
    const plusOn = (el, text) => { const plus = document.createElement('em'); plus.className = 'bg-plus'; plus.textContent = text; el.append(plus); };

    /* Running Total (Arjun): numbers flash one at a time; keep the total in your head, then pick it */
    const total = () => {
      const who = 0;
      const OPS = ['7', '+ 5', '− 3', '+ 8', '− 4']; // 7 + 5 − 3 + 8 − 4 = 13
      const OPT = ['11', '13', '15', '17'];
      const RIGHT = 1;
      const s = screen(`${head('Running Total', '<path d="M12 5v14M5 12h14" />', 'Step 1/5')}
        <p class="rt-card" data-k="card"></p><div class="rt-dots" data-k="dots">${'<i></i>'.repeat(OPS.length)}</div>
        <div class="bg-opts wait" data-k="opts"><span></span><span></span><span></span><span></span></div>`);
      const meta = $k(s, 'meta');
      const card = $k(s, 'card');
      const dots = [...$k(s, 'dots').children];
      const box = $k(s, 'opts');
      const opts = [...box.children];
      const show = (n) => () => {
        card.textContent = OPS[n];
        card.classList.remove('ask');
        restart(card, 'pop');
        dots[n].classList.add('on');
        meta.textContent = `Step ${n + 1}/${OPS.length}`;
        turn(who);
        say(n ? 'Arjun: keeping the total in his head…' : 'Start with 7');
      };
      const ask = () => { card.textContent = 'Total = ?'; card.classList.add('ask'); restart(card, 'pop'); box.classList.remove('wait'); meta.textContent = 'Answer'; say('What is the total?'); };
      const hit = () => { opts[RIGHT].classList.add('ok'); pin(opts[RIGHT], who); plusOn(opts[RIGHT], '+10'); mine(who, '10 pts'); say('Arjun: 13, correct! +10'); };
      return {
        solo: who,
        reset() {
          card.textContent = '?';
          card.classList.remove('ask', 'pop');
          dots.forEach((d) => { d.className = ''; });
          box.classList.add('wait');
          opts.forEach((el, i) => { el.className = ''; el.textContent = OPT[i]; });
          meta.textContent = `Step 1/${OPS.length}`;
          mine(who, '0 pts');
          turn(who);
          say('Running Total: add the numbers as they flash');
        },
        steps: [[300, show(0)], [1200, show(1)], [1200, show(2)], [1200, show(3)], [1200, show(4)], [1300, ask], [1700, hit]],
        hold: 2400,
      };
    };

    /* Jigsaw (Meera): a 3×3 picture puzzle; the pieces slide to their places one after another */
    const jigsaw = () => {
      const who = 1;
      const START = [4, 7, 2, 0, 8, 5, 1, 3, 6]; // START[piece] = the slot it begins in (piece n belongs in slot n)
      const s = screen(`${head('Jigsaw', '<path d="M4 8h5a2 2 0 1 1 4 0h5v5a2 2 0 1 0 0 4v3H4z" />', '0/9')}
        <div class="jg-board" data-k="board">${START.map((_, n) => `<span class="jg-pc" style="--px:${n % 3};--py:${Math.floor(n / 3)}"><i></i></span>`).join('')}</div>`);
      const meta = $k(s, 'meta');
      const boardEl = $k(s, 'board');
      const pcs = [...boardEl.children];
      const pos = [];
      const place = (n, slot) => { pos[n] = slot; pcs[n].style.setProperty('--x', slot % 3); pcs[n].style.setProperty('--y', Math.floor(slot / 3)); pcs[n].classList.toggle('ok', slot === n); };
      const count = () => pos.filter((slot, n) => slot === n).length;
      // the moves: for each slot in turn, its own piece swaps places with whatever piece is sitting there
      const sim = [...START];
      const swaps = [];
      sim.forEach((_, k) => { if (sim[k] !== k) { const other = sim.indexOf(k); swaps.push([k, other]); sim[other] = sim[k]; sim[k] = k; } });
      const swap = ([k, other]) => () => {
        place(other, pos[k]);
        place(k, k);
        pcs.forEach((el, n) => el.classList.toggle('mv', n === k));
        meta.textContent = `${count()}/9`;
        turn(who);
        say(`Meera: ${count()} of 9 pieces in place`);
      };
      const done = () => { pcs.forEach((el) => el.classList.remove('mv')); boardEl.classList.add('done'); mine(who, 'Solved'); say('Meera: puzzle complete!'); };
      return {
        solo: who,
        reset() {
          boardEl.classList.remove('done');
          START.forEach((slot, n) => { place(n, slot); pcs[n].classList.remove('mv'); });
          meta.textContent = `${count()}/9`;
          mine(who, '9 pieces');
          turn(who);
          say('Jigsaw: put the picture together');
        },
        steps: [...swaps.map((sw) => [1000, swap(sw)]), [1100, done]],
        hold: 2600,
      };
    };

    /* Sudoku Challenge (Arjun): a 4×4 grid; the empty cells are filled one by one, with one slip put right */
    const sudoku = () => {
      const who = 0;
      const SOL = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
      const BLANK = [1, 4, 7, 10, 13, 15];
      const SLIP = [10, 3]; // cell 10: tries 3 first (3 is already in that row), then the right 4
      const s = screen(`${head('Sudoku Challenge', '<rect x="4" y="4" width="16" height="16" rx="2" /><path d="M12 4v16M4 12h16" />', `${BLANK.length} left`)}
        <div class="sd-grid" data-k="grid">${SOL.map((_, i) => `<i data-b="${(Math.floor(i / 8) + Math.floor((i % 4) / 2)) % 2 ? '' : 'alt'}"></i>`).join('')}</div>`);
      const meta = $k(s, 'meta');
      const grid = $k(s, 'grid');
      const cells = [...grid.children];
      let left = BLANK.length;
      const fill = (n) => () => {
        const i = BLANK[n];
        cells[i].textContent = SOL[i];
        cells[i].className = `${cells[i].dataset.b} fill`;
        restart(cells[i], 'pop');
        left -= 1;
        meta.textContent = left ? `${left} left` : 'Solved';
        turn(who);
        say(`Arjun: ${SOL[i]} fits here`);
      };
      const slip = () => { cells[SLIP[0]].textContent = SLIP[1]; cells[SLIP[0]].className = `${cells[SLIP[0]].dataset.b} no`; say(`Arjun: ${SLIP[1]} is already in that row!`); };
      const done = () => { grid.classList.add('done'); mine(who, 'Solved'); say('Arjun: Sudoku solved! +50'); };
      return {
        solo: who,
        reset() {
          left = BLANK.length;
          grid.classList.remove('done');
          cells.forEach((el, i) => { const blank = BLANK.includes(i); el.textContent = blank ? '' : SOL[i]; el.className = `${el.dataset.b}${blank ? '' : ' given'}`; });
          meta.textContent = `${left} left`;
          mine(who, '4 × 4 grid');
          turn(who);
          say('Sudoku: each row, column and box needs 1–4');
        },
        steps: [[900, fill(0)], [950, fill(1)], [950, fill(2)], [950, slip], [1100, fill(3)], [950, fill(4)], [950, fill(5)], [900, done]],
        hold: 2600,
      };
    };

    /* Rule Switch (Meera): a colour word printed in a different ink colour. The rule says which one to answer with —
       what the word says, or the ink it is printed in — and halfway through the rule changes. */
    const rule = () => {
      const who = 1;
      const COL = { Red: '#ef4444', Blue: '#3b82f6', Green: '#16a34a' };
      const draw = ([word, ink]) => `<b style="color:${COL[ink]}">${word}</b>`;
      // [rule, [the word, its ink colour], the two choices, the right choice]
      const R = [
        ['word', ['Red', 'Blue'], ['Red', 'Blue'], 0],
        ['word', ['Green', 'Red'], ['Red', 'Green'], 1],
        ['ink', ['Blue', 'Green'], ['Green', 'Blue'], 0],
        ['ink', ['Green', 'Blue'], ['Green', 'Blue'], 1],
      ];
      const s = screen(`${head('Rule Switch', '<path d="M4 8h13l-3-3M20 16H7l3 3" />', `Round 1/${R.length}`)}
        <p class="rs-rule" data-k="rule"></p><div class="rs-target" data-k="target"><span></span></div>
        <div class="rs-opts" data-k="opts"><span></span><span></span></div>`);
      const meta = $k(s, 'meta');
      const ruleEl = $k(s, 'rule');
      const target = $k(s, 'target').firstElementChild;
      const opts = [...$k(s, 'opts').children];
      let streak = 0;
      const show = (n) => () => {
        const [r, card, choices] = R[n];
        const switched = n > 0 && R[n - 1][0] !== r;
        ruleEl.textContent = `Match the ${r}`;
        ruleEl.dataset.rule = r;
        if (switched) restart(ruleEl, 'sw');
        target.innerHTML = draw(card);
        restart(target, 'pop');
        opts.forEach((el, i) => { el.className = ''; el.textContent = ''; el.style.setProperty('--c', COL[choices[i]]); }); // the answers are colour swatches, not words
        meta.textContent = `Round ${n + 1}/${R.length}`;
        turn(who);
        say(switched ? `Rule switch! Now match the ${r}` : `Match the ${r}`);
      };
      const pick = (n) => () => { const c = R[n][3]; opts[c].classList.add('ok'); pin(opts[c], who); streak += 1; mine(who, `${streak} in a row`); say(`Meera: correct! ${streak} in a row`); };
      const steps = [];
      R.forEach((_, n) => steps.push([n ? 1400 : 300, show(n)], [1300, pick(n)]));
      steps.push([1400, () => say(`Meera: ${R.length}/${R.length}. Sharp focus!`)]);
      return {
        solo: who,
        reset() { streak = 0; show(0)(); ruleEl.classList.remove('sw'); mine(who, '0 in a row'); say('Rule Switch: the rule changes. Stay sharp'); },
        steps,
        hold: 2200,
      };
    };

    const ids = ['tug', 'total', 'jigsaw', 'sudoku', 'rule'];
    const GAMES = [tug(), total(), jigsaw(), sudoku(), rule()];
    const screens = [...stage.children];
    let cur = 0;
    let visible = false;

    const play = (i) => {
      stop();
      cur = i;
      const g = GAMES[i];
      root.dataset.game = ids[i];
      if (g.solo == null) delete root.dataset.solo; else root.dataset.solo = g.solo; // a solo game shows only its own player
      screens.forEach((s, k) => s.classList.toggle('is-on', k === i));
      tabs.forEach((t, k) => { t.classList.toggle('is-on', k === i); t.setAttribute('aria-pressed', String(k === i)); });
      const tab = tabs[i];
      if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
      g.reset();
      if (reduce) { instant = true; g.steps.forEach(([, fn]) => fn()); instant = false; return; }
      if (!visible) return;
      let t = 0;
      g.steps.forEach(([d, fn]) => { t += d; later(fn, t); });
      later(() => play((i + 1) % GAMES.length), t + g.hold);
    };

    tabs.forEach((t, i) => t.addEventListener('click', () => play(i)));
    play(0);
    // Only a real change counts: on screen at all → play, fully off screen → stop. (A 30% threshold let small layout
    // shifts, like the move label wrapping to two lines, flip it back and forth and restart the same game.)
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting === visible) return;
      visible = en.isIntersecting;
      if (visible) play(cur);
      else stop();
    }).observe(root);
  }
}

/* ---------- "1 step" tile: fit the 250×300 verification demo scene to its tile ---------- */
{
  const box = $('.g-tile-demo .g-verify');
  if (box && 'ResizeObserver' in window) {
    new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      box.style.setProperty('--gv', Math.max(0.3, Math.min(width / 250, height / 300)).toFixed(3));
    }).observe(box);
  }
}

/* ---------- X3 Passport film tile: plays (muted, looping) only while on screen; reduced motion keeps the poster ---------- */
{
  const v = $('.g-film');
  if (v && !reduce) {
    new IntersectionObserver(([en]) => {
      if (en.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.25 }).observe(v);
  }
}

/* ---------- "36 pages" tile: fit the 250×300 "verified anywhere" scene to its tile ---------- */
{
  const box = $('.g-world');
  if (box && 'ResizeObserver' in window) {
    new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      box.style.setProperty('--gw', Math.max(0.3, Math.min(width / 250, height / 300)).toFixed(3));
    }).observe(box);
  }
}

/* ---------- Footer: back to top ---------- */
document.getElementById('toTop')?.addEventListener('click', () => {
  scrollToY(0);
  const main = document.getElementById('main');
  if (main) {
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.style.outline = 'none';
    main.focus({ preventScroll: true });
  }
});

/* ---------- Razorpay Trusted Business badge (hero price card) ----------
   Razorpay's own widget. It needs the live Razorpay key id (public) in VITE_RAZORPAY_KEY_ID and only renders for
   businesses Razorpay has marked eligible; with no key set, nothing loads and the slot stays hidden. */
{
  const slot = document.getElementById('rzpTrusted');
  const key = process.env.APP_RAZORPAY_KEY_ID;
  if (slot && key) {
    const badge = document.createElement('razorpay-trusted-business');
    badge.setAttribute('key', key);
    slot.append(badge);
    slot.hidden = false;
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://cdn.razorpay.com/widgets/trusted-badge.js';
    document.head.append(script);
    // our own "Secured by Razorpay" badge stays unless Razorpay's widget actually renders something
    setTimeout(() => {
      if (badge.offsetHeight > 0) document.getElementById('rzpBadge')?.setAttribute('hidden', '');
      else slot.hidden = true;
    }, 4000);
  }
}

/* ---------- Welcome credit: entrance, balance count-up, card tilt, and the Plan → Prove → Earn spotlight ---------- */
{
  const stage = document.querySelector('.credit-stage');
  if (stage) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const card = stage.querySelector('.credit-card');
    const wallet = stage.querySelector('.cs-wallet');
    const num = stage.querySelector('.cc-num');
    const uses = stage.querySelector('.cs-uses');
    const groups = [...stage.querySelectorAll('.cs-group')];
    const TOTAL = 150000;
    let lit = -1, timer = 0, seen = false, hovering = false, visible = false;
    // gold spotlight: walks 01 → 02 → 03 while on screen; hovering a panel holds it there
    const light = (i) => { lit = i; groups.forEach((g, j) => g.classList.toggle('is-lit', j === i)); };
    const halt = () => { clearInterval(timer); timer = 0; };
    const cycle = () => {
      if (timer || still || hovering || !visible || !seen) return;
      timer = setInterval(() => light((lit + 1) % groups.length), 2800);
    };
    groups.forEach((g, i) => g.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      hovering = true;
      halt();
      light(i);
    }));
    uses?.addEventListener('pointerleave', () => { hovering = false; cycle(); });
    // the balance counts up from 0 the first time the card is seen
    const countUp = () => {
      const t0 = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - t0) / 1700);
        num.textContent = Math.round(TOTAL * (1 - Math.pow(1 - p, 4))).toLocaleString('en-IN');
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    if (!still) {
      stage.classList.add('cs-anim');
      if (num) num.textContent = '0';
    }
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (!visible) return halt();
      if (seen) return cycle();
      seen = true;
      stage.classList.add('is-in');
      if (num && !still) setTimeout(countUp, 450);
      setTimeout(() => { if (!hovering) light(0); cycle(); }, still ? 0 : 1500);
    }, { threshold: 0.2 }).observe(stage);
    // the card leans toward the pointer (mouse only)
    if (card && wallet && !still && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const clamp = (n) => Math.max(-0.5, Math.min(0.5, n));
      wallet.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const x = clamp((e.clientX - r.left) / r.width - 0.5);
        const y = clamp((e.clientY - r.top) / r.height - 0.5);
        card.classList.add('is-tilt');
        card.style.setProperty('--ry', `${(x * 18).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${(-y * 14).toFixed(2)}deg`);
      });
      wallet.addEventListener('pointerleave', () => {
        card.classList.remove('is-tilt');
        card.style.removeProperty('--ry');
        card.style.removeProperty('--rx');
      });
    }
  }
}

/* ---------- Welcome credit: Plan / Prove / Earn tabs (phones only; on wider screens all groups show) ---------- */
{
  const tabs = [...document.querySelectorAll('.cs-tab')];
  const select = (tab) => {
    tabs.forEach((b) => {
      const on = b === tab;
      b.setAttribute('aria-pressed', String(on));
      document.getElementById(b.getAttribute('aria-controls'))?.classList.toggle('is-active', on);
    });
  };
  // auto-advance every 4s while the section is on screen (phones only); a tap or key press hands control to the user
  const bar = tabs[0]?.parentElement;
  const phone = window.matchMedia('(max-width: 640px)');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer = 0, visible = false, userPicked = false;
  const stop = () => { clearInterval(timer); timer = 0; bar?.classList.remove('is-auto'); };
  const start = () => {
    if (timer || userPicked || !visible || !phone.matches || still.matches) return;
    bar?.classList.add('is-auto');
    timer = setInterval(() => {
      const i = tabs.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
      select(tabs[(i + 1) % tabs.length]);
    }, 4000);
  };
  const takeOver = () => { userPicked = true; stop(); };
  tabs.forEach((b, i) => {
    b.addEventListener('click', () => { takeOver(); select(b); });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      takeOver();
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      select(next);
    });
  });
  if (tabs[0]) {
    select(tabs[0]);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }, { threshold: 0.3 }).observe(bar.parentElement);
    phone.addEventListener('change', () => (phone.matches ? start() : stop()));
  }
}

// Pricing section: one price, the same as the hero card; its Buy now link is written in the page (/checkout?plan=kit-single).

// Order Now buttons: on click the arrow shoots forward, then the page moves on to checkout
document.addEventListener('click', (e) => {
  const a = e.target instanceof Element && e.target.closest('a.hxp-buy');
  if (a?.getAttribute('href')?.startsWith('#')) return; // (the hero's "Check price" stays on the page: it scrolls to the pricing section)
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.classList.contains('is-going')) return e.preventDefault();
  e.preventDefault();
  // an arrow runs from the start of the button to its end, filling the button behind it, then checkout opens
  const run = document.createElement('span');
  run.className = 'hxp-runner';
  run.setAttribute('aria-hidden', 'true');
  run.innerHTML = '<i></i><b><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" /></svg></b><em><span class="hxp-spin"></span>Opening checkout…</em>';
  a.append(run);
  a.classList.add('is-going');
  a.setAttribute('aria-busy', 'true');
  // when the arrow reaches the end, a loading spinner shows in the button until checkout has opened
  // (stays visible on a slow network); with "reduce motion" the spinner shows straight away
  const go = () => { a.classList.add('is-loading'); location.href = a.href; };
  if (reduce) go();
  else setTimeout(go, 640);
});
// coming back with the browser's back button: the button is reset
window.addEventListener('pageshow', () => document.querySelectorAll('a.hxp-buy.is-going').forEach((a) => { a.classList.remove('is-going', 'is-loading'); a.removeAttribute('aria-busy'); a.querySelector('.hxp-runner')?.remove(); }));

/* ---------- AI courses: the flying laptop and its course cards (set up last, after everything above it) ---------- */

/* ---------- 4-hour gift offer above the Order now buttons: "Order within 3:59:12 & get a Sheru Bhai Club Card" ---------- */
// The same 4 hours as on the checkout offer screens (src/checkout.js, same browser key): they start on the visitor's
// first visit and are kept in this browser. When they run out the strips go away and do not start again.
// the club-card tag + countdown box (settings from Admin → Offer; see offer.js)
runGiftCountdown(document.querySelectorAll('.urg2-tag, .urg2-timer, .bb-bonus'), document.querySelectorAll('.urg-clock'));

/* ---------- Show the page: everything above has laid itself out (see the "boot" note in index.html's head) ---------- */
// Waits for the web fonts too (they arrive after the page and re-flow the text), but never more than 1.5 s.
// Floating buttons take their places without gliding until the page has settled (html:not(.settled) in style.css).
{
  const r = document.documentElement;
  const fonts = document.fonts?.ready ?? Promise.resolve();
  Promise.race([fonts, new Promise((res) => setTimeout(res, 1500))]).then(() =>
    requestAnimationFrame(() => requestAnimationFrame(() => {
      r.classList.remove('boot');
      r.classList.add('booted');
      setTimeout(() => r.classList.add('settled'), 900);
    }))
  );
}

/* ---------- Red offer box (hero + kit): the time left as small flip-clock tiles — Hours · Minutes · Seconds (Days only
   past 24 h). The plain clock text stays for screen readers; the tiles follow it and flip when a number changes. ---------- */
{
  document.querySelectorAll('.urg2:is(.urg2-hero, .urg2-kit) .urg2-flip-a .urg-clock, .urg2-bar .bb-strip-time .urg-clock').forEach((clock) => {
    const tiles = document.createElement('span');
    tiles.className = 'urg2-tiles';
    tiles.setAttribute('aria-hidden', 'true');
    tiles.innerHTML = [['d', 'Days'], ['h', 'Hrs'], ['m', 'Min'], ['s', 'Sec']]
      .map(([u, l]) => `<span class="urg2-tile" data-u="${u}"${u === 'd' ? ' hidden' : ''}><b>00</b><small>${l}</small></span>`).join('');
    clock.after(tiles);
    clock.classList.add('sr-only');
    const get = (u) => tiles.querySelector(`[data-u="${u}"]`);
    const put = (u, v) => {
      const b = get(u).querySelector('b');
      if (b.textContent === v) return;
      b.textContent = v;
      b.classList.remove('is-flip');
      void b.offsetWidth; // restart the flip
      b.classList.add('is-flip');
    };
    const paint = () => {
      const m = clock.textContent.match(/(?:(\d+)d )?(\d+):(\d{2}):(\d{2})/);
      if (!m) return;
      const d = Number(m[1] || 0);
      get('d').hidden = !d;
      put('d', String(d).padStart(2, '0'));
      put('h', String(Number(m[2])).padStart(2, '0'));
      put('m', m[3]);
      put('s', m[4]);
    };
    new MutationObserver(paint).observe(clock, { childList: true, characterData: true, subtree: true });
    paint();
  });
}

/* ---------- Sheru Bhai Club Card: a tap anywhere on the offer box (hero + kit) shows the card big ---------- */
{
  let dlg = null;
  const open = (from) => {
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.className = 'sbc-dlg';
      dlg.setAttribute('aria-labelledby', 'sbcTitle');
      dlg.innerHTML = `<button type="button" class="sbc-x" aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 3 10 10M13 3 3 13" /></svg></button>
        <img class="sbc-img" src="/sheru-club-card-lg.webp" width="1200" height="750" alt="The Sheru Bhai Club Card: a white lion in sunglasses and a cream suit, with the member's photo, name and ID" decoding="async" />
        <p class="sbc-cap"><b id="sbcTitle">Sheru Bhai Club Card</b><span><em>Free</em> with your Yaticorp X3 order · a one-time gift, no subscription</span></p>
        <ul class="sbc-what" aria-label="What you get">
          <li>Your name and photo on the card</li>
          <li>Your own member ID</li>
          <li>Made right after you pay, to download and share</li>
          <li>A printed card delivered with your X3 kit</li>
        </ul>
        <div class="sbc-time" role="timer" aria-live="off" aria-label="Time left to get the bonus">
          <p class="sbc-time-h">Bonus ends in</p>
          <div class="sbc-segs" aria-hidden="true"><span class="sbc-tile" data-k="d" hidden><b data-u="d">00</b><small>Days</small></span><span class="sbc-tile"><b data-u="h">04</b><small>Hours</small></span><span class="sbc-tile"><b data-u="m">00</b><small>Minutes</small></span><span class="sbc-tile"><b data-u="s">00</b><small>Seconds</small></span></div>
          <span class="sbc-clock sr-only">4:00:00</span>
        </div>
        <a class="sbc-buy" href="${document.querySelector('#pricing .kit-offer-order')?.getAttribute('href') || '/checkout?plan=kit-single'}">Order Yaticorp X3 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>`;
      document.body.append(dlg);
      paintPrices(dlg); // the worth in the visitor's currency
      runGiftCountdown([dlg.querySelector('.sbc-time')], [dlg.querySelector('.sbc-clock')]); // the same countdown as the box
      // the clock's text ("3:32:20", or "2d 4:05:09") split into hours / minutes / seconds
      const clock = dlg.querySelector('.sbc-clock');
      const segs = Object.fromEntries([...dlg.querySelectorAll('.sbc-segs b')].map((b) => [b.dataset.u, b]));
      const dayTile = dlg.querySelector('.sbc-tile[data-k="d"]');
      // each changed number flips down on its tile (like a split-flap clock)
      const put = (u, v) => {
        const b = segs[u];
        if (b.textContent === v) return;
        b.textContent = v;
        b.classList.remove('is-flip');
        void b.offsetWidth; // restart the flip
        b.classList.add('is-flip');
      };
      const split = () => {
        const m = clock.textContent.match(/(?:(\d+)d )?(\d+):(\d{2}):(\d{2})/);
        if (!m) return;
        const d = Number(m[1] || 0);
        dayTile.hidden = !d; // the Days tile only when more than a day is left
        put('d', String(d).padStart(2, '0'));
        put('h', String(Number(m[2])).padStart(2, '0'));
        put('m', m[3]);
        put('s', m[4]);
      };
      new MutationObserver(split).observe(clock, { childList: true, characterData: true, subtree: true });
      split();
      dlg.querySelector('.sbc-x').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // the dimmed backdrop
      dlg.addEventListener('close', () => from?.focus?.({ preventScroll: true }));
    }
    dlg.showModal();
  };
  // the bonus rows' "What's included?": a short panel under the row, in plain words (one-time gift, no subscription)
  document.querySelectorAll('.urg2 > .urg2-box').forEach((box, i) => {
    const more = box.querySelector('.urg2-bonus-more');
    if (!more || more.dataset.ready) return; // set up once
    more.dataset.ready = '1';
    const info = document.createElement('div');
    info.className = 'urg2-info';
    info.id = `urg2Info${i}`;
    info.hidden = true;
    info.innerHTML = `<ul>
        <li>A <b>Sheru Bhai Club Card</b> made out to you: your name, your photo and your own member ID</li>
        <li>Made right after you pay, ready to download and share</li>
        <li>A <b>printed card</b> delivered in the box with your X3 kit</li>
        <li>A <b>one-time gift</b> with your Yaticorp X3 order: no subscription, nothing to renew, no extra charge</li>
      </ul>
      <button type="button" class="urg2-info-see">View the card</button>`;
    box.after(info);
    more.setAttribute('aria-controls', info.id);
    const toggle = (show) => {
      info.hidden = !show;
      more.setAttribute('aria-expanded', String(show));
    };
    more.addEventListener('click', () => toggle(info.hidden));
    // a tap, click or focus anywhere else closes it (capture phase: before any other handler can stop it), and so do
    // Esc and scrolling the page away
    const outside = (e) => {
      if (!info.hidden && !info.contains(e.target) && !more.contains(e.target)) toggle(false);
    };
    ['pointerdown', 'touchstart', 'focusin'].forEach((t) => document.addEventListener(t, outside, { capture: true, passive: true }));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !info.hidden) { toggle(false); more.focus({ preventScroll: true }); }
    });
    let openY = 0;
    more.addEventListener('click', () => { openY = window.scrollY; });
    window.addEventListener('scroll', () => {
      if (!info.hidden && Math.abs(window.scrollY - openY) > 40) toggle(false);
    }, { passive: true });
    info.querySelector('.urg2-info-see').addEventListener('click', (e) => open(e.currentTarget));
  });
  document.querySelectorAll('.urg2 > .urg2-box').forEach((box) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'urg2-view';
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', 'View the Sheru Bhai Club Card');
    b.addEventListener('click', () => open(b));
    box.append(b);
  });
}
