/**
 * window.alert(), the app's way (2026-12-19, the user: "don't give Something went wrong, give a proper popup —
 * everywhere"). Every alert('…') on the site, bare or window.alert, now opens a styled popup with an OK button
 * instead of the browser's grey box. Plain DOM (no React) so it works from any file, including helpers outside
 * components. One popup at a time; more wait their turn; the same message twice shows once.
 *
 * Unlike the browser's box it does not stop the page while it shows — every caller only shows a message and
 * carries on, so nothing relies on that.
 */
const queue = [];
let showing = false;

const titleFor = (msg) => {
  if (/^(success|imported|saved|done)/i.test(msg) || /successfully/i.test(msg)) return 'Done';
  if (/offline|network error|failed to fetch/i.test(msg)) return "You're offline";
  if (/required|must|at least|invalid|check/i.test(msg)) return 'Please check this';
  return "That didn't work";
};

const showNext = () => {
  if (showing || !queue.length) return;
  showing = true;
  const msg = queue[0];
  const ok = titleFor(msg) === 'Done';

  const wrap = document.createElement('div');
  wrap.setAttribute('data-loop-avoid', '');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.5);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);font-family:inherit';
  const box = document.createElement('div');
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-modal', 'true');
  box.style.cssText = 'width:100%;max-width:24rem;overflow:hidden;border-radius:24px;background:#fff;box-shadow:0 25px 50px -12px rgba(0,0,0,.35)';
  const head = document.createElement('div');
  head.style.cssText = `padding:22px 24px 18px;color:#fff;background:${ok ? 'linear-gradient(135deg,#059669,#0d9488)' : 'linear-gradient(135deg,#4338ca,#4f46e5 50%,#c026d3)'}`;
  const icon = document.createElement('div');
  icon.textContent = ok ? '✓' : '!';
  icon.setAttribute('aria-hidden', 'true');
  icon.style.cssText = 'width:44px;height:44px;border-radius:14px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;background:rgba(255,255,255,.18);box-shadow:inset 0 0 0 1px rgba(255,255,255,.3)';
  const h = document.createElement('h2');
  h.id = `alert-t-${Date.now()}`;
  h.textContent = titleFor(msg);
  h.style.cssText = 'margin:14px 0 0;font-size:20px;line-height:1.2;font-weight:900';
  head.append(icon, h);
  const body = document.createElement('div');
  body.style.cssText = 'padding:18px 24px 22px';
  const p = document.createElement('p');
  p.textContent = msg;
  p.style.cssText = 'margin:0;max-height:12rem;overflow-y:auto;white-space:pre-line;word-break:break-word;font-size:14px;line-height:1.6;color:#475569';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = 'OK';
  btn.style.cssText = `margin-top:18px;width:100%;border:0;cursor:pointer;border-radius:16px;padding:12px 20px;font:inherit;font-size:14px;font-weight:900;color:#fff;background:${ok ? 'linear-gradient(90deg,#059669,#0d9488)' : 'linear-gradient(90deg,#4f46e5,#4338ca 50%,#c026d3)'}`;
  body.append(p, btn);
  box.append(head, body);
  box.setAttribute('aria-labelledby', h.id);
  wrap.append(box);

  const close = () => {
    document.removeEventListener('keydown', onKey, true);
    wrap.remove();
    queue.shift();
    showing = false;
    showNext();
  };
  const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close(); } };
  btn.addEventListener('click', close);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(wrap);
  btn.focus();
};

export const popupAlert = (message) => {
  const msg = String(message ?? '');
  if (queue.includes(msg)) return;
  queue.push(msg);
  showNext();
};

if (typeof window !== 'undefined' && !window.__yatiAlert) {
  window.__yatiAlert = true;
  window.alert = popupAlert;
}
