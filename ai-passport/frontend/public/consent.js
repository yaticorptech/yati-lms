/* Analytics consent (DPDP Act, 2023). Banner: "Allow cookies? We use cookies for site analytics."
   Google Tag Manager, Google Analytics, the Meta Pixel and Microsoft Clarity load only after the visitor taps "Accept". Until then nothing is sent to
   Google and no analytics cookie is set. The choice is kept in localStorage; "Cookie settings" (any element with
   data-consent-open, or window.ycConsent.open()) shows the banner again, and declining after accepting removes the
   Google Analytics cookies and reloads the page so the tags stop. */
(function () {
  var GTM = ['GTM-K6Q5NKMV', 'GTM-KLM3HQGR'];
  var GA = 'G-NEQJV0GJNK';
  var PIXEL = '1142744218657833';
  var CLARITY = 'zswiqqfh02';
  var KEY = 'yc-consent';
  // the banner is switched off for now: it does not pop up on its own. "Cookie settings" links (data-consent-open)
  // still open it. Set back to true to show it again to new visitors.
  var AUTO_BANNER = false;
  var w = window, d = document;

  w.dataLayer = w.dataLayer || [];
  w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };
  w.gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function save(ok) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, analytics: ok, at: new Date().toISOString() })); } catch (e) {}
  }

  var loaded = false;
  function load() {
    if (loaded) return;
    loaded = true;
    w.gtag('consent', 'update', { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    w.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
    GTM.forEach(function (id) { add('https://www.googletagmanager.com/gtm.js?id=' + id); });
    add('https://www.googletagmanager.com/gtag/js?id=' + GA);
    w.gtag('js', new Date());
    w.gtag('config', GA);
    pixel();
    clarity();
  }
  // Microsoft Clarity (heatmaps, session recordings), same consent as analytics
  function clarity() {
    if (w.clarity) return;
    w.clarity = function () { (w.clarity.q = w.clarity.q || []).push(arguments); };
    add('https://www.clarity.ms/tag/' + CLARITY);
    w.clarity('consent');
  }
  // Meta Pixel (Facebook / Instagram ads), same consent as analytics
  function pixel() {
    if (w.fbq) return;
    var n = w.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!w._fbq) w._fbq = n;
    n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    add('https://connect.facebook.net/en_US/fbevents.js');
    w.fbq('consent', 'grant');
    w.fbq('init', PIXEL);
    w.fbq('track', 'PageView');
  }
  function add(src) {
    var s = d.createElement('script');
    s.async = true;
    s.src = src;
    d.head.appendChild(s);
  }
  function clearCookies() {
    var host = location.hostname.split('.');
    d.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (!/^(_ga|_gid|_gat|_gcl|_fbp|_fbc|_clck|_clsk)/.test(name)) return;
      for (var i = 0; i < host.length - 1; i++) {
        var dom = host.slice(i).join('.');
        d.cookie = name + '=; Max-Age=0; path=/; domain=.' + dom;
      }
      d.cookie = name + '=; Max-Age=0; path=/';
    });
  }

  var CSS =
    '.ycc{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;max-width:440px;margin-left:auto;padding:18px 18px 16px;border-radius:16px;background:#fff;color:#0b1020;border:1px solid #e3e8f4;box-shadow:0 18px 48px rgba(11,16,32,.18),0 2px 6px rgba(11,16,32,.06);font:500 14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;transform:translateY(12px);opacity:0;transition:transform .35s cubic-bezier(.2,.8,.2,1),opacity .35s}' +
    '.ycc.is-in{transform:none;opacity:1}' +
    '.ycc h2{margin:0 0 4px;font-size:15px;font-weight:800;letter-spacing:-.005em}' +
    '.ycc p{margin:0;color:#3c4a60;font-size:13.5px}' +
    '.ycc a{color:#1b3fae;font-weight:700;text-decoration:underline;text-underline-offset:3px}' +
    '.ycc-row{display:flex;gap:8px;margin-top:14px}' +
    '.ycc button{flex:1;min-height:44px;padding:0 16px;border-radius:999px;font:inherit;font-size:14px;font-weight:800;cursor:pointer;transition:background .2s,border-color .2s}' +
    '.ycc-no{border:1.5px solid #d9e0f0;background:#fff;color:#0b1020}.ycc-no:hover{border-color:#b9c5e4}' +
    '.ycc-yes{border:1.5px solid #2447d6;background:#2447d6;color:#fff}.ycc-yes:hover{background:#1b3fae;border-color:#1b3fae}' +
    '.ycc button:focus-visible{outline:none;box-shadow:0 0 0 4px rgba(36,71,214,.25)}' +
    '@media (max-width:599.98px){.ycc{left:10px;right:10px;bottom:10px;padding:16px}}' +
    '@media (prefers-reduced-motion:reduce){.ycc{transition:none}}';

  var box = null;
  function show() {
    if (box) return;
    if (!d.getElementById('ycc-css')) {
      var st = d.createElement('style');
      st.id = 'ycc-css';
      st.textContent = CSS;
      d.head.appendChild(st);
    }
    box = d.createElement('section');
    box.className = 'ycc';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-labelledby', 'yccT');
    box.setAttribute('aria-describedby', 'yccD');
    box.innerHTML =
      '<h2 id="yccT">Allow cookies?</h2>' +
      '<p id="yccD">We use cookies for site analytics. <a href="/data-privacy">Learn more</a></p>' +
      '<div class="ycc-row"><button type="button" class="ycc-no">Decline</button><button type="button" class="ycc-yes">Accept</button></div>';
    d.body.appendChild(box);
    requestAnimationFrame(function () { requestAnimationFrame(function () { box && box.classList.add('is-in'); }); });
    box.querySelector('.ycc-yes').addEventListener('click', function () { choose(true); });
    box.querySelector('.ycc-no').addEventListener('click', function () { choose(false); });
  }
  function hide() {
    if (!box) return;
    box.remove();
    box = null;
  }
  function choose(ok) {
    var was = read();
    save(ok);
    hide();
    if (ok) return load();
    w.gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    clearCookies();
    if (loaded || (was && was.analytics)) location.reload();
  }

  w.ycConsent = { open: show, get: read };
  d.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-consent-open]');
    if (!t) return;
    e.preventDefault();
    show();
  });

  var saved = read();
  if (saved && saved.analytics) load();
  // the banner joins <body> only once the page has loaded, so it never gets in the way of React taking over the page
  else if (!saved && AUTO_BANNER) {
    var later = function () { setTimeout(show, 400); };
    if (d.readyState === 'complete') later();
    else w.addEventListener('load', later);
  }
})();
