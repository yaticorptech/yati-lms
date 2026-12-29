import qrcode from 'qrcode-generator';

// Where the passport QR leads: the site's kit / pricing section.
export const SCAN_URL = `${location.origin}/?src=passport-qr#pricing`;

function matrix(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return { n, dark: (r, c) => qr.isDark(r, c) };
}

// Printed-style QR panel (white tile + gold corner brackets), as on the verification page of the book.
// cx/cy/size are in the page's own pixel space.
export function drawQrPanel(ctx, cx, cy, size, text = SCAN_URL) {
  const { n, dark } = matrix(text);
  const tile = size;
  const x0 = cx - tile / 2;
  const y0 = cy - tile / 2;
  ctx.save();
  // soft lift
  ctx.shadowColor = 'rgba(80, 60, 20, 0.14)';
  ctx.shadowBlur = size * 0.06;
  ctx.shadowOffsetY = size * 0.015;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x0, y0, tile, tile, tile * 0.07);
  ctx.fill();
  ctx.restore();

  const pad = tile * 0.09;
  const cell = (tile - pad * 2) / n;
  ctx.fillStyle = '#0d0f14';
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (dark(r, c)) ctx.fillRect(Math.floor(x0 + pad + c * cell), Math.floor(y0 + pad + r * cell), Math.ceil(cell), Math.ceil(cell));

  // gold corner brackets around the tile
  const g = tile * 0.06;
  const L = tile * 0.2;
  const R = tile * 0.1;
  const bx0 = x0 - g;
  const by0 = y0 - g;
  const bx1 = x0 + tile + g;
  const by1 = y0 + tile + g;
  ctx.strokeStyle = '#e2b25c';
  ctx.lineWidth = Math.max(2, tile * 0.016);
  ctx.lineCap = 'round';
  const corner = (x, y, sx, sy) => {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * L);
    ctx.lineTo(x, y + sy * R);
    ctx.arcTo(x, y, x + sx * R, y, R);
    ctx.lineTo(x + sx * L, y);
    ctx.stroke();
  };
  corner(bx0, by0, 1, 1);
  corner(bx1, by0, -1, 1);
  corner(bx0, by1, 1, -1);
  corner(bx1, by1, -1, -1);
}

// "Scan & get ₹1.5 lakh worth of learning access", set in the book's own print style (serif, letter-spaced caps, navy + gold).
// (cx, top) in page pixels; k = page scale (page width / 1200).
export function drawScanReward(ctx, cx, top, k) {
  const NAVY = '#13233b';
  const GOLD = '#b8893f';
  const SERIF = '"Cormorant Garamond", "EB Garamond", Georgia, "Times New Roman", serif';
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const spaced = (text, font, color, y, track) => {
    ctx.font = font;
    ctx.fillStyle = color;
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = `${track}px`;
      // letter-spacing adds trailing space after the last glyph: shift to stay centred
      ctx.fillText(text, cx + track / 2, y);
      ctx.letterSpacing = '0px';
    } else ctx.fillText(text, cx, y);
  };
  spaced('SCAN  &  GET', `500 ${30 * k}px ${SERIF}`, GOLD, top + 30 * k, 9 * k);
  spaced('\u20B91.5 LAKH', `600 ${96 * k}px ${SERIF}`, NAVY, top + 132 * k, 4 * k);
  // thin gold rules either side of the subtitle
  const y = top + 186 * k;
  spaced('LEARNING ACCESS', `500 ${30 * k}px ${SERIF}`, GOLD, y, 10 * k);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(1, 1.6 * k);
  const half = 220 * k; // half the width of "LEARNING ACCESS"
  const gap = 14 * k;
  ctx.beginPath();
  ctx.moveTo(cx - half - gap - 56 * k, y - 10 * k);
  ctx.lineTo(cx - half - gap, y - 10 * k);
  ctx.moveTo(cx + half + gap, y - 10 * k);
  ctx.lineTo(cx + half + gap + 56 * k, y - 10 * k);
  ctx.stroke();
  spaced('Activate your passport to claim', `italic 400 ${30 * k}px ${SERIF}`, NAVY, top + 250 * k, 0.5 * k);
  ctx.restore();
}

// Inline SVG of the same code (phone viewfinder).
export function qrSvg(text = SCAN_URL) {
  const { n, dark } = matrix(text);
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (dark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" aria-hidden="true"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#0d0f14"/></svg>`;
}
