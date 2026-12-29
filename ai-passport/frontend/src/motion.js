// Shared smooth scroll (Lenis) + scroll animations (GSAP ScrollTrigger) for every page except the landing page,
// which runs its own richer setup in main.js. Loaded as a module on checkout, track, contact and the legal pages.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { linkGlide } from './smooth-scroll.js';

gsap.registerPlugin(ScrollTrigger);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const visible = (el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed';
const NAV_OFFSET = -88; // keeps targets clear of the sticky header

export let lenis = null;

if (!reduce) {
  let glide = () => true;
  lenis = new Lenis({
    lerp: 0.09,
    // wheel and trackpad glide; phones and tablets keep the browser's own scrolling, as on the landing page
    syncTouch: false, // phones scroll natively: smooth however busy the page is
    allowNestedScroll: true, // inner scroll areas (summary, lists) keep their own scrolling
    prevent: (node) => !!node.closest?.('dialog, [data-lenis-prevent], .razorpay-container'),
    virtualScroll: ({ event }) => glide(event),
  });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);

  // in-page links glide instead of jumping
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const target = document.querySelector(a.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    lenis.scrollTo(target, { offset: NAV_OFFSET, ...linkGlide(target.getBoundingClientRect().top + NAV_OFFSET) });
    history.replaceState(null, '', a.getAttribute('href'));
  });
}

/** Scroll to the top of the page (smooth when motion is allowed). */
export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, linkGlide(window.scrollY));
  else window.scrollTo(0, 0);
}

/** Scroll an element into view; `center` places it mid-screen. */
export function scrollToEl(el, { center = false } = {}) {
  if (!el) return;
  if (lenis) {
    const offset = center ? -(innerHeight - el.offsetHeight) / 2 : NAV_OFFSET;
    lenis.scrollTo(el, { offset, ...linkGlide(el.getBoundingClientRect().top + offset) });
  } else {
    el.scrollIntoView({ block: center ? 'center' : 'start' });
  }
}

/* ---------- Animations ---------- */
if (!reduce) {
  // 1 · page intro: header, then whatever is on the first screen
  const intro = ['.co-nav', '.co-steps', '.lg-side', '.lg-eyebrow', '.lg-doc > h1', '.lg-lead', '.lg-date', '.tr-lookup', '.co-main h1', '.co-summary']
    .flatMap((s) => [...document.querySelectorAll(s)])
    .filter((el, i, all) => visible(el) && all.indexOf(el) === i);
  if (intro.length) {
    gsap.from(intro, {
      autoAlpha: 0,
      y: 18,
      duration: 0.7,
      ease: 'power3.out',
      stagger: 0.06,
      clearProps: 'transform,opacity,visibility',
    });
  }

  // 2 · content below the fold rises in as it scrolls into view
  const rise = [...document.querySelectorAll('.lg-doc > section, .lg-foot')].filter((el) => !intro.includes(el));
  if (rise.length) {
    gsap.set(rise, { autoAlpha: 0, y: 28 });
    const show = (batch) =>
      gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, overwrite: true, clearProps: 'transform' });
    // onLeave too, so anything already scrolled past on load (deep links, restored scroll) is never left hidden
    ScrollTrigger.batch(rise, { start: 'top 90%', once: true, onEnter: show, onLeave: show });
  }

  // 3 · section headings get a soft parallax drift on long documents
  document.querySelectorAll('.lg-doc > section > h2').forEach((h) => {
    gsap.fromTo(h, { x: -10 }, { x: 0, ease: 'none', scrollTrigger: { trigger: h, start: 'top bottom', end: 'top 60%', scrub: true } });
  });

  // pages that show/hide steps change height — keep trigger positions in step
  let t;
  new ResizeObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => ScrollTrigger.refresh(), 150);
  }).observe(document.body);
}
