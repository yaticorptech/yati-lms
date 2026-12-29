// Video talks (home page, after the reviews): a card shows its cover picture until it is clicked, then the YouTube
// video plays in its place. The player is youtube-nocookie and is only loaded on that click, so the section costs
// nothing until a visitor chooses a video. Starting one video stops the one playing before it.
const section = document.getElementById('video-talks');
if (section) {
  let playing = null;
  const stop = (btn) => {
    const frame = btn.parentElement.querySelector('.vt-frame');
    if (frame) frame.remove();
    btn.hidden = false;
  };
  section.addEventListener('click', (e) => {
    const btn = e.target.closest('.vt-play');
    if (!btn) return;
    const id = btn.dataset.yt;
    if (!/^[\w-]{11}$/.test(id)) return;
    if (playing && playing !== btn) stop(playing);
    const frame = document.createElement('iframe');
    frame.className = 'vt-frame';
    frame.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
    frame.title = btn.getAttribute('aria-label').replace(/^Play /, '');
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    btn.hidden = true;
    btn.after(frame);
    frame.focus();
    playing = btn;
  });

  // Auto-scroll, like the reviews row above: the row drifts on smoothly and endlessly (a second, hidden copy of the
  // cards follows the first, so the last card runs straight into the first). It slows right down under the mouse, so
  // a card is easy to click, and it waits while a video plays, while the visitor is touching the row or tabbing
  // through it with the keyboard, while it is off screen, and for a few seconds after they have scrolled it
  // themselves (swipe, trackpad). Nothing moves with "reduce motion" on.
  const row = section.querySelector('.vt-window');
  const track = row && row.querySelector('.vt-track');
  const cards = track ? [...track.children] : [];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Same speed as the reviews row above (55 px/s), but the opposite way: the reviews drift left, these drift right.
  const SPEED = 55; // px per second
  const HOVER = 0.25; // share of that speed under the mouse
  if (row && cards.length > 1) {
    for (const card of cards) {
      const copy = card.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelectorAll('button, a').forEach((el) => (el.tabIndex = -1));
      track.append(copy);
    }
    let cycle = 0; // width of one full set of cards
    const measure = () => (cycle = track.children[cards.length].offsetLeft - track.children[0].offsetLeft);
    measure();
    // start on the copy, so there is room to drift right straight away (it looks exactly like the first set)
    row.scrollLeft = cycle;
    window.addEventListener('resize', measure);

    let onScreen = false;
    let hovered = false;
    let touched = false;
    let restUntil = 0;
    let pos = row.scrollLeft; // kept with decimals here: browsers round scrollLeft
    let speed = 0;
    let last = 0;
    const rest = (ms = 4000) => (restUntil = performance.now() + ms);
    const keyboardInside = () => !!row.querySelector(':focus-visible') || row.matches(':focus-visible');
    const run = () =>
      !still.matches && onScreen && !touched && !document.hidden && cycle > 0 &&
      performance.now() >= restUntil && !section.querySelector('.vt-frame') && !keyboardInside();
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      // the visitor moved the row themselves: carry on from where they left it, after a pause
      if (Math.abs(row.scrollLeft - pos) > 2) {
        pos = row.scrollLeft;
        rest();
      }
      const target = run() ? SPEED * (hovered ? HOVER : 1) : 0;
      speed += (target - speed) * (1 - Math.exp(-dt / 0.35)); // eases in and out instead of starting with a jolt
      if (speed > 0.5) {
        pos -= speed * dt; // moving right: the cards slide towards the right edge
        if (pos <= 0) pos += cycle; // the copy is in exactly the place of the first set: no visible jump
        row.scrollLeft = pos;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    new IntersectionObserver(([e]) => (onScreen = e.isIntersecting), { threshold: 0.2 }).observe(row);
    row.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && (hovered = true));
    row.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && (hovered = false));
    row.addEventListener('touchstart', () => (touched = true), { passive: true });
    const lift = () => ((touched = false), rest());
    row.addEventListener('touchend', lift, { passive: true });
    row.addEventListener('touchcancel', lift, { passive: true });
  }
}
