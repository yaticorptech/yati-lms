// "Share with friends" in the pricing panel: sends the site link, the list of what the kit includes and a picture
// of the kit box.
//  · phones and tablets: the device's own share sheet (WhatsApp, Telegram, Messages, email — any app), with the
//    picture attached and the message as its text
//  · computers, and browsers without a share sheet: a small menu — WhatsApp, Copy message, Save image
// The picture is a share card drawn here from the box photo: the features and the site address are written on it,
// because some apps keep only the picture and drop the text that was sent with it.

const btn = document.getElementById('kitShare');
const menu = document.getElementById('kitShareMenu');
const msg = document.getElementById('kitShareMsg');

if (btn && menu) {
  // the main site's address, also on the product domains' copies of this page (the share picture's tag carries it)
  let site = location.origin;
  try {
    site = new URL(document.querySelector('meta[property="og:image"]').content).origin;
  } catch {}
  const host = site.replace(/^https?:\/\//, '');
  const price = Number(document.querySelector('.kop-price [data-inr]')?.dataset.inr) || 0;
  const priceText = price ? `₹${price.toLocaleString('en-IN')}` : '';

  const FEATURES = ['X3 Passport, X3 Card and X3 Badge', '₹1.5 lakh worth of learning access', '20+ languages and a career roadmap', 'Lifetime access, free delivery in India'];
  const TITLE = 'Yaticorp X3: AI learning kit for students';
  const TEXT = [
    'Have a look at the Yaticorp X3 kit for students.',
    '',
    ...FEATURES.map((f) => `• ${f}`),
    ...(priceText ? [`• One payment of ${priceText}, no hidden charges`] : []),
    '',
    `See it here: ${site}/`,
  ].join('\n');

  /* ---------- the share card: box photo on top, features and address below (1080 × 1350) ---------- */
  let card = null; // File, once drawn
  let cardJob = null;
  const loadImage = (src) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  async function drawCard() {
    const W = 1080;
    const H = 1350;
    const PHOTO_H = 810; // the photo band is 4:3; the box photo is cropped to fill it
    const PAD = 72;
    const NAVY = '#0c203a';
    const GOLD = '#ffb224';
    const head = "'Bricolage Grotesque', 'Manrope', system-ui, sans-serif";
    const body = "'Manrope', system-ui, sans-serif";
    const [img] = await Promise.all([
      loadImage('/kit-box-x3.jpg'), // the new X3 box
      // the page's own fonts, if they have not been used at these weights yet (the card still draws without them)
      Promise.all([document.fonts?.load(`800 60px ${head}`), document.fonts?.load(`600 34px ${body}`)]).catch(() => {}),
    ]);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = NAVY;
    x.fillRect(0, 0, W, H);
    // fill the band without stretching: crop the photo's top and bottom (or sides) evenly
    const k = Math.max(W / img.naturalWidth, PHOTO_H / img.naturalHeight);
    const sw = W / k;
    const sh = PHOTO_H / k;
    x.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, W, PHOTO_H);
    // the photo fades into the panel below it
    const fade = x.createLinearGradient(0, PHOTO_H - 150, 0, PHOTO_H);
    fade.addColorStop(0, 'rgba(12, 32, 58, 0)');
    fade.addColorStop(1, NAVY);
    x.fillStyle = fade;
    x.fillRect(0, PHOTO_H - 150, W, 150);

    // text that never runs past the right edge: the size steps down until the line fits
    const line = (text, y, { size, weight, family, color, max = W - PAD * 2, left = PAD }) => {
      let s = size;
      do {
        x.font = `${weight} ${s}px ${family}`;
        s -= 2;
      } while (x.measureText(text).width > max && s > 18);
      x.fillStyle = color;
      x.fillText(text, left, y);
    };
    x.textBaseline = 'alphabetic';
    line('YATICORP X3', 872, { size: 26, weight: 800, family: body, color: GOLD });
    line('AI learning kit for students', 936, { size: 58, weight: 800, family: head, color: '#ffffff' });
    FEATURES.forEach((f, i) => {
      const y = 1012 + i * 56;
      // a small gold tick before each line
      x.strokeStyle = GOLD;
      x.lineWidth = 5;
      x.lineCap = 'round';
      x.lineJoin = 'round';
      x.beginPath();
      x.moveTo(PAD + 2, y - 11);
      x.lineTo(PAD + 12, y - 1);
      x.lineTo(PAD + 30, y - 21);
      x.stroke();
      line(f, y, { size: 34, weight: 600, family: body, color: '#e1eafa', left: PAD + 50, max: W - PAD * 2 - 50 });
    });
    // bottom row: the price on the left, the site address in a pill on the right
    if (priceText) line(priceText, 1292, { size: 60, weight: 800, family: head, color: '#ffffff', max: 380 });
    x.font = `800 30px ${body}`;
    const pillW = x.measureText(host).width + 56;
    const pillX = W - PAD - pillW;
    const pillY = 1244;
    x.fillStyle = GOLD;
    x.beginPath();
    if (x.roundRect) x.roundRect(pillX, pillY, pillW, 62, 31);
    else x.rect(pillX, pillY, pillW, 62);
    x.fill();
    x.fillStyle = NAVY;
    x.fillText(host, pillX + 28, pillY + 42);

    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('no image');
    return new File([blob], 'yaticorp-x3-kit.jpg', { type: 'image/jpeg' });
  }
  // Drawn ahead of the tap (when the button comes into view): the share sheet must open straight from the tap,
  // with no waiting in between, or phones refuse to open it.
  const prepare = () => (cardJob ||= drawCard().then((f) => (card = f)).catch(() => (cardJob = null)));
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          prepare();
        }
      },
      { rootMargin: '300px' }
    );
    io.observe(btn);
  }
  btn.addEventListener('pointerenter', prepare, { once: true });

  /* ---------- messages under the button ---------- */
  let msgTimer = 0;
  const say = (text) => {
    if (!msg) return;
    msg.textContent = text;
    clearTimeout(msgTimer);
    if (text) msgTimer = setTimeout(() => (msg.textContent = ''), 4000);
  };
  const setMenu = (open) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  };

  /* ---------- the button ---------- */
  const touch = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  btn.addEventListener('click', async () => {
    if (touch && navigator.share) {
      const withCard = card && navigator.canShare?.({ files: [card] });
      try {
        await navigator.share(withCard ? { title: TITLE, text: TEXT, files: [card] } : { title: TITLE, text: TEXT });
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return; // the share sheet was closed without choosing an app
      }
    }
    setMenu(menu.hidden); // no share sheet here (or it could not open): the menu
    if (!menu.hidden) menu.querySelector('.kit-share-opt')?.focus();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      setMenu(false);
      btn.focus();
    }
  });

  /* ---------- the menu ---------- */
  const wa = document.getElementById('kitShareWa');
  if (wa) wa.href = `https://wa.me/?text=${encodeURIComponent(TEXT)}`;

  document.getElementById('kitShareCopy')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(TEXT);
      say('Message copied. Paste it into any chat.');
    } catch {
      // older browsers, or a page that is not allowed to use the clipboard: copy through a hidden text box
      const t = document.createElement('textarea');
      t.value = TEXT;
      t.setAttribute('readonly', '');
      t.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(t);
      t.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch {}
      t.remove();
      say(ok ? 'Message copied. Paste it into any chat.' : 'Could not copy. Please select the link and copy it yourself.');
    }
  });

  document.getElementById('kitShareSave')?.addEventListener('click', async () => {
    say('Preparing the image…');
    await prepare();
    if (!card) return say('Could not prepare the image. Please try again.');
    const url = URL.createObjectURL(card);
    const a = document.createElement('a');
    a.href = url;
    a.download = card.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say('Image saved. Attach it to your message.');
  });
}
