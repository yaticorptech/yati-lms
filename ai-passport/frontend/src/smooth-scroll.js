// Smooth scrolling shared by every page: the glide to a section when a link or button is clicked, and the glide
// after a finger flick on phones and tablets.

// Link / button → section: speeds up gently, cruises and settles (ease-in-out), taking longer the further it goes.
// Lenis's default (fast start, long slow finish) moved 1,500+ px in the first frame on long trips, which read as a jump.
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export function linkGlide(distance) {
  const d = Math.abs(distance);
  return { duration: Math.min(2.2, 0.7 + d / 6000), easing: easeInOutCubic };
}

// Phones and tablets: Lenis moves the page with the finger (syncTouch). The glide after a flick is worked out here, from the finger's
// speed over its last 100 ms: Lenis's own glide grows from the size of the last frame's step, so it was tiny on fast
// screens and in busy frames. The glide eases out at the speed the finger left the screen.
//
// Use it from the Lenis `virtualScroll` option:  virtualScroll: ({ event }) => glide(event)
// It returns false when it has taken over the end of the flick (Lenis then ignores that event), true otherwise.
export function touchGlide(lenis) {
  const flick = { pts: [], from: 0 };
  return function glide(event) {
    if (!event || !event.type || !event.type.startsWith('touch')) return true;
    const p = (event.type === 'touchend' || event.type === 'touchcancel' ? event.changedTouches : event.touches)?.[0];
    if (!p) return true;
    const t = event.timeStamp;
    if (event.type === 'touchstart') {
      flick.pts = [[t, p.clientY]];
      flick.from = window.scrollY;
      return true;
    }
    if (event.type === 'touchmove') {
      flick.pts.push([t, p.clientY]);
      while (flick.pts.length > 2 && t - flick.pts[0][0] > 100) flick.pts.shift();
      return true;
    }
    const pts = flick.pts;
    flick.pts = [];
    // only when this touch scrolled the page (not a sideways row, a pop-up or a tap)
    if (lenis.isStopped || pts.length < 2 || Math.abs(lenis.targetScroll - flick.from) < 8) return true;
    const [t0, y0] = pts[0];
    const [t1, y1] = pts[pts.length - 1];
    // px per ms, + is down the page; a finger that stopped before it lifted has no speed left
    const v = t - t1 > 60 || t1 - t0 < 16 ? 0 : (y0 - y1) / (t1 - t0);
    if (Math.abs(v) < 0.2) return true;
    const GLIDE = 0.04; // Lenis lerp: the glide starts at the finger's speed when it runs v / (GLIDE × 0.06) px
    const dist = Math.sign(v) * Math.min(Math.abs(v) / (GLIDE * 0.06), window.innerHeight * 2.5);
    lenis.scrollTo(lenis.targetScroll + dist, { lerp: GLIDE, programmatic: false });
    return false;
  };
}
