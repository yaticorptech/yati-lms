// Zoho SalesIQ live chat.
// The widget is loaded after the page has finished loading, so it never slows the first paint.
// (No inline <script>: the production server's Content-Security-Policy blocks inline scripts.)
const WIDGET = 'https://salesiq.zohopublic.com/widget?wc=siq6425aee784f4da12e43d4ce3e768697e96c189145a512ade2ab619208260fc3c';

window.$zoho = window.$zoho || {};
window.$zoho.salesiq = window.$zoho.salesiq || {};
// the floating chat button (the round Yaticorp logo) and its "Hey there!" greeting stay hidden on every page
// that loads this file. SalesIQ itself still loads. Older and newer widget versions name their parts
// differently, so all of them are hidden, and the API call is repeated for a while after the widget arrives.
{
  const css = document.createElement('style');
  css.textContent =
    '.zsiq_floatmain,.zsiq-float,#zsiq_float,[data-id="zsalesiq"],[id^="zsiq_float"],[class*="zsiq_flt"],' +
    '.siqembed,.siq_bR,.siq-widget,.zsiq-newtheme,[id^="titlediv"],.zls-sptwndw{display:none!important}';
  document.head.appendChild(css);
}
const hideButton = () => {
  try {
    window.$zoho.salesiq.floatbutton.visible('hide');
    window.$zoho.salesiq.floatwindow?.visible?.('hide');
  } catch {
    /* widget API not available yet */
  }
};
window.$zoho.salesiq.ready = () => {
  hideButton();
  let n = 0;
  const t = setInterval(() => (hideButton(), ++n > 20 && clearInterval(t)), 500);
};

const load = () => {
  if (document.getElementById('zsiqscript')) return;
  const s = document.createElement('script');
  s.id = 'zsiqscript';
  s.src = WIDGET;
  s.defer = true;
  document.body.appendChild(s);
};
if (document.readyState === 'complete') setTimeout(load, 800);
else window.addEventListener('load', () => setTimeout(load, 800), { once: true });

// Visitor count for the admin dashboard: every public page loads this file, so it sends one tiny request when the
// page opens. The server counts unique visitors per day without storing addresses (see /api/visit in server.js).
try {
  if (navigator.sendBeacon) navigator.sendBeacon('/api/visit');
  else fetch('/api/visit', { method: 'POST', keepalive: true }).catch(() => {});
} catch {}
