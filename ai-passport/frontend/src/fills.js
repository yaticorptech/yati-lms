// Handwritten dummy entries drawn over the printed pages, revealed progressively ("written") as you scroll.
// All coordinates are in the 1200 × 1672 page space measured from /public/pages/hi.

export const PAGE_W = 1200;
export const PAGE_H = 1672;
const INK = '#1d3f9e';
const HAND = '"Caveat", "Segoe Print", "Bradley Hand", cursive';
const SIGN = '"Mrs Saint Delafield", "Brush Script MT", cursive';

// Real holder photo (Pexels, free licence), drawn into the passport photo box.
const PHOTO = new Image();
const photoReady = new Promise((r) => { PHOTO.onload = PHOTO.onerror = r; });
PHOTO.src = '/student.jpg';
// crop of the source (948 × 982) framing head & shoulders
const PHOTO_CROP = { sx: 168, sy: 40, sw: 695, sh: 900 };

export function fillFontsReady() {
  if (!document.fonts) return photoReady;
  return Promise.race([
    Promise.all([
      document.fonts.load(`600 56px "Caveat"`),
      document.fonts.load(`400 80px "Mrs Saint Delafield"`),
      document.fonts.load(`800 60px "Bricolage Grotesque"`),
      document.fonts.load(`800 24px "Manrope"`),
      photoReady,
    ]),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});
}

function layerCanvas(scale) {
  const c = document.createElement('canvas');
  c.width = Math.round(PAGE_W * scale);
  c.height = Math.round(PAGE_H * scale);
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  return { c, ctx };
}

// Text written "upwards" (the holder page is printed sideways): glyph tops point to −x.
function upText(text, font, baseX, startY, size) {
  return {
    weight: Math.max(0.35, text.length / 14),
    draw(ctx) {
      ctx.save();
      ctx.font = font;
      ctx.fillStyle = INK;
      ctx.translate(baseX, startY);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(text, 0, 0);
      this.len = ctx.measureText(text).width;
      ctx.restore();
      this.box = { x0: baseX - size * 1.05, x1: baseX + size * 0.45, y0: startY - this.len - 6, y1: startY + 6 };
    },
    clip(p) {
      const b = this.box;
      const y = b.y1 - (b.y1 - b.y0) * p;
      return { rect: [b.x0, y, b.x1 - b.x0, b.y1 - y], pen: [baseX - size * 0.3, y] };
    },
  };
}

function boxChar(ch, cx, cy, size, rotated = false) {
  return {
    weight: 0.22,
    draw(ctx) {
      ctx.save();
      ctx.font = `600 ${size}px ${HAND}`;
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.translate(cx, cy);
      if (rotated) ctx.rotate(-Math.PI / 2);
      ctx.fillText(ch, 0, 3);
      ctx.restore();
      const h = size * 0.6;
      this.box = rotated ? { x0: cx - h, x1: cx + h, y0: cy - h, y1: cy + h } : { x0: cx - h, x1: cx + h, y0: cy - h, y1: cy + h };
    },
    clip(p) {
      const b = this.box;
      if (rotated) {
        const y = b.y1 - (b.y1 - b.y0) * p;
        return { rect: [b.x0, y, b.x1 - b.x0, b.y1 - y], pen: [cx, y] };
      }
      const x = b.x0 + (b.x1 - b.x0) * p;
      return { rect: [b.x0, b.y0, x - b.x0, b.y1 - b.y0], pen: [x, cy] };
    },
  };
}

function photo(x0, y0, x1, y1) {
  return {
    weight: 1.1,
    fade: true,
    box: { x0, y0, x1, y1 },
    draw(ctx) {
      const w = x1 - x0;
      const h = y1 - y0;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0 + 5, y0 + 5, w - 10, h - 10, 16);
      ctx.clip();
      // portrait is printed sideways too: draw in a rotated frame (head towards −x)
      ctx.translate(x0 + w / 2, y0 + h / 2);
      ctx.rotate(-Math.PI / 2);
      const W = h; // portrait width (along page y)
      const H = w; // portrait height (along page x)
      if (PHOTO.complete && PHOTO.naturalWidth) {
        const { sx, sy, sw, sh } = PHOTO_CROP;
        const k = Math.max(W / sw, H / sh);
        const dw = sw * k;
        const dh = sh * k;
        ctx.drawImage(PHOTO, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
        return;
      }
      const bg = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
      bg.addColorStop(0, '#dfe9f5');
      bg.addColorStop(1, '#b9cbe2');
      ctx.fillStyle = bg;
      ctx.fillRect(-W / 2, -H / 2, W, H);
      // shoulders / blazer
      ctx.fillStyle = '#1b2f4d';
      ctx.beginPath();
      ctx.ellipse(0, H * 0.52, W * 0.46, H * 0.3, 0, Math.PI, 0);
      ctx.fill();
      // shirt collar
      ctx.fillStyle = '#f4f6fa';
      ctx.beginPath();
      ctx.moveTo(-W * 0.09, H * 0.23);
      ctx.lineTo(0, H * 0.36);
      ctx.lineTo(W * 0.09, H * 0.23);
      ctx.closePath();
      ctx.fill();
      // neck
      ctx.fillStyle = '#b47c58';
      ctx.fillRect(-W * 0.07, H * 0.08, W * 0.14, H * 0.16);
      // face
      ctx.fillStyle = '#c98f69';
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.06, W * 0.2, H * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      // hair
      ctx.fillStyle = '#231813';
      ctx.beginPath();
      ctx.ellipse(0, -H * 0.17, W * 0.215, H * 0.12, 0, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-W * 0.04, -H * 0.15, W * 0.2, H * 0.07, -0.2, 0, Math.PI * 2);
      ctx.fill();
      // eyes + smile
      ctx.fillStyle = '#2a1c15';
      ctx.beginPath();
      ctx.arc(-W * 0.07, -H * 0.05, W * 0.016, 0, Math.PI * 2);
      ctx.arc(W * 0.07, -H * 0.05, W * 0.016, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a4d34';
      ctx.lineWidth = W * 0.012;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, H * 0.01, W * 0.06, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
      ctx.restore();
    },
  };
}

function makeWriter(scale, items) {
  const out = layerCanvas(scale);
  // Each entry is drawn once on a scratch page, then only its small bounding box is kept.
  // That keeps full resolution (crisp handwriting) at a fraction of the memory.
  const scratch = layerCanvas(scale);
  const PAD = 18;
  const layers = items.map((it) => {
    scratch.ctx.clearRect(0, 0, PAGE_W, PAGE_H);
    it.draw(scratch.ctx);
    const b = it.box || { x0: 0, y0: 0, x1: PAGE_W, y1: PAGE_H };
    const px0 = Math.max(0, Math.floor((b.x0 - PAD) * scale));
    const py0 = Math.max(0, Math.floor((b.y0 - PAD) * scale));
    const px1 = Math.min(scratch.c.width, Math.ceil((b.x1 + PAD) * scale));
    const py1 = Math.min(scratch.c.height, Math.ceil((b.y1 + PAD) * scale));
    const c = document.createElement('canvas');
    c.width = Math.max(1, px1 - px0);
    c.height = Math.max(1, py1 - py0);
    c.getContext('2d').drawImage(scratch.c, px0, py0, c.width, c.height, 0, 0, c.width, c.height);
    return { it, c, px0, py0 };
  });
  scratch.c.width = scratch.c.height = 1; // free the scratch page
  const total = items.reduce((a, it) => a + it.weight, 0);
  let last = -1;
  // draw a layer (or part of it, in page coordinates) onto the output page
  const blit = (L, x, y, w, h) => {
    const sx = x * scale - L.px0;
    const sy = y * scale - L.py0;
    const sw = w * scale;
    const sh = h * scale;
    const cx = Math.max(0, sx);
    const cy = Math.max(0, sy);
    const cw = Math.min(L.c.width, sx + sw) - cx;
    const ch = Math.min(L.c.height, sy + sh) - cy;
    if (cw <= 0 || ch <= 0) return;
    out.ctx.drawImage(L.c, cx, cy, cw, ch, (cx + L.px0) / scale, (cy + L.py0) / scale, cw / scale, ch / scale);
  };
  const full = (L) => blit(L, L.px0 / scale, L.py0 / scale, L.c.width / scale, L.c.height / scale);
  function render(progress) {
    const p = Math.min(1, Math.max(0, progress));
    if (Math.abs(p - last) < 0.0008) return false;
    last = p;
    const ctx = out.ctx;
    ctx.clearRect(0, 0, PAGE_W, PAGE_H);
    let acc = 0;
    let pen = null;
    for (const L of layers) {
      const { it } = L;
      const lp = Math.min(1, Math.max(0, (p * total - acc) / it.weight));
      acc += it.weight;
      if (lp <= 0) break;
      if (lp >= 1) {
        full(L);
        continue;
      }
      if (it.fade) {
        ctx.globalAlpha = lp;
        full(L);
        ctx.globalAlpha = 1;
        continue;
      }
      const { rect, pen: pp } = it.clip(lp);
      const [x, y, w, h] = rect;
      if (w > 0 && h > 0) blit(L, x, y, w, h);
      pen = pp;
    }
    if (pen && p < 0.999) {
      ctx.fillStyle = 'rgba(29,63,158,0.18)';
      ctx.beginPath();
      ctx.arc(pen[0], pen[1], 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(pen[0], pen[1], 5, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }
  return { canvas: out.c, render };
}

// Holder details page (PDF p4). Lines/boxes measured: name x=394, address x=560/640/718 (y 518–995),
// postal boxes x 840–921 (6 rows), photo x 278–857 / y 1072–1519, signature x 932–1075 / y 1072–1519.
export function holderWriter(scale) {
  const POSTAL_Y = [961.5, 879.5, 799.5, 717.5, 635.5, 553.5]; // bottom → top, the reading order
  const items = [
    upText('Aarav Sharma', `600 60px ${HAND}`, 386, 988, 60),
    upText('12, MG Road, Indiranagar', `600 46px ${HAND}`, 553, 988, 46),
    upText('Bengaluru, Karnataka', `600 46px ${HAND}`, 633, 988, 46),
    upText('India', `600 46px ${HAND}`, 711, 988, 46),
    ...'560038'.split('').map((d, i) => boxChar(d, 880, POSTAL_Y[i], 62, true)),
    photo(278, 1072, 857, 1519),
    upText('Aarav Sharma', `400 92px ${SIGN}`, 1036, 1470, 70),
  ];
  return makeWriter(scale, items);
}

// Bronze milestone page (PDF p8): badge number + date boxes.
export function bronzeWriter(scale) {
  const BADGE_X = [307, 390.5, 474, 558, 641, 725, 808.5, 892];
  const DATE_X = [286.5, 370, 474, 558, 662, 745, 828.5, 912.5];
  const items = [
    ...'10270418'.split('').map((d, i) => boxChar(d, BADGE_X[i], 564.5, 66)),
    ...'16112026'.split('').map((d, i) => boxChar(d, DATE_X[i], 751, 66)),
  ];
  return makeWriter(scale, items);
}

// The bronze "Passport Explorer" badge sticker that gets stuck on the page.
export const STICKER = { cx: 600, cy: 1150, w: 420, h: 492 };
export function stickerCanvas() {
  const W = 512;
  const H = 600;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const shield = (s) => {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(s, s);
    ctx.translate(-W / 2, -H / 2);
    ctx.beginPath();
    ctx.moveTo(40, 92);
    ctx.quadraticCurveTo(256, -6, 472, 92);
    ctx.bezierCurveTo(492, 210, 476, 430, 256, 588);
    ctx.bezierCurveTo(36, 430, 20, 210, 40, 92);
    ctx.closePath();
    ctx.restore();
  };
  // rim
  shield(1);
  ctx.fillStyle = '#5a2c10';
  ctx.fill();
  // body
  shield(0.965);
  const g = ctx.createLinearGradient(60, 40, 460, 560);
  g.addColorStop(0, '#f0b98a');
  g.addColorStop(0.35, '#c77a43');
  g.addColorStop(0.7, '#9a5524');
  g.addColorStop(1, '#6e3613');
  ctx.fillStyle = g;
  ctx.fill();
  // inner border
  shield(0.86);
  ctx.strokeStyle = 'rgba(255, 236, 214, 0.75)';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  // gloss
  ctx.save();
  shield(0.965);
  ctx.clip();
  const gl = ctx.createLinearGradient(0, 0, W, H * 0.7);
  gl.addColorStop(0.25, 'rgba(255,255,255,0)');
  gl.addColorStop(0.42, 'rgba(255,255,255,0.32)');
  gl.addColorStop(0.5, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // star
  ctx.save();
  ctx.translate(W / 2, 112);
  ctx.fillStyle = '#fff3e2';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 11 : 26;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // text
  ctx.fillStyle = '#fff3e2';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(70, 30, 5, 0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.font = '800 24px Manrope, sans-serif';
  ctx.fillText('A I   P A S S P O R T', W / 2, 186);
  ctx.font = '800 64px "Bricolage Grotesque", Manrope, sans-serif';
  ctx.fillText('EXPLORER', W / 2, 262);
  ctx.font = '800 150px "Bricolage Grotesque", Manrope, sans-serif';
  ctx.fillText('10', W / 2, 410);
  ctx.font = '800 24px Manrope, sans-serif';
  ctx.fillText('C E R T I F I C A T E S', W / 2, 456);
  ctx.font = '800 18px Manrope, sans-serif';
  ctx.fillText('BRONZE', W / 2, 500);
  return c;
}
