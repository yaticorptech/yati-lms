// Pull-to-refresh for touch screens: pull down at the very top of the page, release to refresh.
// Works the same on iPhone, Android and home-screen (installed) web apps, and on pages where the
// browser's own pull-to-refresh can't fire (e.g. the passport section captures touch to turn pages).
//
//   initPullToRefresh()                          → reloads the page
//   initPullToRefresh({ onRefresh: async () => … }) → runs your refresh instead (e.g. reload data)

const THRESHOLD = 72; // px of (damped) pull needed to trigger
const MAX = 120;

export function initPullToRefresh({ onRefresh, enabled = () => true } = {}) {
  if (!window.matchMedia('(pointer: coarse)').matches) return; // touch devices only

  const style = document.createElement('style');
  style.textContent = `
  html.ptr-on { overscroll-behavior-y: contain; } /* our own refresh replaces the browser's */
  .ptr {
    position: fixed; left: 50%; top: 0; z-index: 9999;
    width: 44px; height: 44px; margin-left: -22px; border-radius: 50%;
    display: grid; place-items: center;
    background: #fff; color: #0e2640;
    box-shadow: 0 10px 24px -8px rgba(14, 38, 64, .35), 0 0 0 1px rgba(14, 38, 64, .06);
    transform: translateY(-60px); opacity: 0; pointer-events: none;
  }
  .ptr.is-settling { transition: transform .3s cubic-bezier(.2,.8,.2,1), opacity .3s; }
  .ptr svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; transition: color .2s; }
  .ptr.is-ready { color: #2350d8; }
  .ptr.is-busy svg { animation: ptr-spin .8s linear infinite; color: #2350d8; }
  @keyframes ptr-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .ptr.is-busy svg { animation-duration: 2s; } }
  `;
  document.head.appendChild(style);
  document.documentElement.classList.add('ptr-on');

  const el = document.createElement('div');
  el.className = 'ptr';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" /><path d="M20 4v5h-5" /></svg><span class="ptr-sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></span>';
  document.body.appendChild(el);
  const icon = el.querySelector('svg');
  const sr = el.querySelector('.ptr-sr');

  let startY = null;
  let pull = 0;
  let busy = false;

  const place = (p, settle = false) => {
    el.classList.toggle('is-settling', settle);
    el.style.transform = `translateY(${p - 52}px)`;
    el.style.opacity = String(Math.min(1, p / 40));
    icon.style.transform = busy ? '' : `rotate(${(p / THRESHOLD) * 270}deg)`;
    el.classList.toggle('is-ready', p >= THRESHOLD);
  };
  const reset = () => {
    pull = 0;
    startY = null;
    place(0, true);
  };

  window.addEventListener(
    'touchstart',
    (e) => {
      if (busy || e.touches.length !== 1 || !enabled()) return;
      if (window.scrollY > 2 || document.documentElement.classList.contains('menu-open')) return;
      if (e.target.closest('dialog[open], [data-no-ptr], input, select, textarea')) return;
      startY = e.touches[0].clientY;
      pull = 0;
    },
    { passive: true }
  );
  window.addEventListener(
    'touchmove',
    (e) => {
      if (startY == null || busy) return;
      const dy = e.touches[0].clientY - startY;
      if (dy <= 0 || window.scrollY > 2) {
        if (pull) reset();
        return;
      }
      pull = Math.min(MAX, dy * 0.5); // resistance
      place(pull);
    },
    { passive: true }
  );
  window.addEventListener(
    'touchend',
    async () => {
      if (startY == null || busy) return;
      startY = null;
      if (pull < THRESHOLD) return reset();
      busy = true;
      el.classList.add('is-busy');
      sr.textContent = 'Refreshing…';
      place(THRESHOLD, true);
      if (!onRefresh) {
        location.reload();
        return;
      }
      try {
        await onRefresh();
      } finally {
        busy = false;
        el.classList.remove('is-busy');
        sr.textContent = 'Updated';
        reset();
      }
    },
    { passive: true }
  );
  window.addEventListener('touchcancel', () => !busy && reset(), { passive: true });
}
