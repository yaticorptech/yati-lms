/* Play only what is on screen.
   - Every <video>: paused as soon as it leaves the viewport (or the tab is hidden), and resumed when it comes back —
     but only if it was playing when we paused it. A play() fired while it is off screen (a timer, a loop restart)
     is held until the video is visible. A pause made by the page or the user is respected (never auto-resumed).
   - Every <section>: CSS animations inside it are frozen while the section is off screen (class "is-offscreen"). */

const state = new WeakMap(); // video -> { onScreen, resume, guard }

function guardPause(v, s) {
  s.guard = true;
  v.pause();
  s.guard = false;
}

function track(v, io) {
  if (state.has(v)) return;
  const s = { onScreen: false, resume: !v.paused || v.autoplay, guard: false };
  state.set(v, s);
  v.addEventListener('play', () => {
    if (!s.onScreen || document.hidden) {
      s.resume = true;
      guardPause(v, s);
    }
  });
  v.addEventListener('pause', () => {
    if (!s.guard) s.resume = false;
  });
  v.addEventListener('ended', () => (s.resume = false));
  io.observe(v);
}

export function initOffscreenPause() {
  if (!('IntersectionObserver' in window)) return;

  const videoIO = new IntersectionObserver((entries) => {
    for (const { target: v, isIntersecting } of entries) {
      const s = state.get(v);
      if (!s) continue;
      s.onScreen = isIntersecting;
      if (!isIntersecting) {
        if (!v.paused) {
          s.resume = true;
          guardPause(v, s);
        }
      } else if (s.resume && v.paused && !document.hidden) {
        v.play().catch(() => {});
      }
    }
  });

  const scan = (root) => root.querySelectorAll?.('video').forEach((v) => track(v, videoIO));
  scan(document);
  new MutationObserver((muts) => {
    for (const m of muts) m.addedNodes.forEach((n) => (n.nodeName === 'VIDEO' ? track(n, videoIO) : scan(n)));
  }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener('visibilitychange', () => {
    document.querySelectorAll('video').forEach((v) => {
      const s = state.get(v);
      if (!s) return;
      if (document.hidden) {
        if (!v.paused) {
          s.resume = true;
          guardPause(v, s);
        }
      } else if (s.onScreen && s.resume && v.paused) v.play().catch(() => {});
    });
  });

  // CSS animations: freeze sections that are off screen (small margin so nothing visibly "starts" at the edge)
  const sectionIO = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('is-offscreen', !e.isIntersecting)),
    { rootMargin: '150px 0px' }
  );
  document.querySelectorAll('section').forEach((s) => sectionIO.observe(s));
}
