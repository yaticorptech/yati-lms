// An order's address label for the label printer (a TVS LP 46 Neo): who it goes to, the address, the mobile number and
// the order number, to stick on the parcel (2026-12-30, the user: "add print button and print their name order number
// number address"). The label is drawn here on a canvas at the printer's 8 dots a mm and turned to black and white.
// It is read in landscape, so on a roll that is narrower than the label is long it is drawn turned a quarter.
//
// Three ways to the printer, the first that is there:
//   1. the printer plugged into the computer the orders server runs on (backend/label-printer.js),
//   2. straight from Chrome over USB, when the printer was connected once in the admin's AI Passports page
//      (same site, so Chrome remembers it here too),
//   3. the browser's print window.
// The size of the label on the roll is kept for each kind of label (labelSize), 50 x 75 mm unless changed.
const DOTS = 8;
const PRINTER_CLASS = 7;
const SANS = 'Helvetica, Arial, sans-serif';
const MONO = '"Courier New", Courier, monospace';

// Each kind of label keeps its own size on this computer (2026-12-30, the user: "every print size is different and
// need to change from here again and again"): kind is 'address' (an order's label) or 'mrp' (the price sticker).
// The AI Passport label's size is the admin's own, in PASSPORT_KEY; it is where a kind never set here starts from.
const PASSPORT_KEY = 'aip-label-print-4'; // { size: '<across>x<along>', steps }
const sizeKey = (kind) => `x3-label-size-${kind === 'mrp' ? 'mrp' : 'address'}`;
const parse = (size) => {
  const [w, h] = String(size || '').split('x').map(Number);
  return w >= 50 && w <= MAX_ACROSS && h >= 30 && h <= 160 ? { w, h } : null;
};
// the label on the roll, in mm: w across the roll (what the printer's head covers), h along it (the way it feeds)
export function labelSize(kind) {
  let own = '';
  let passport = '';
  try {
    own = localStorage.getItem(sizeKey(kind));
    passport = JSON.parse(localStorage.getItem(PASSPORT_KEY) || '{}')?.size;
  } catch {}
  return parse(own) || parse(passport) || { w: 50, h: 75 };
}
export const MAX_ACROSS = 110; // the widest roll the printer takes
// the label is `long` x `short` mm as read; short side first puts the short side across the roll
// (a short side under 50 mm cannot lie across the roll: that label goes long side first)
export function setLabelSize(kind, long, short, shortFirst) {
  const size = (shortFirst && short >= 50) || long > MAX_ACROSS ? `${short}x${long}` : `${long}x${short}`;
  try { localStorage.setItem(sizeKey(kind), size); } catch {} // private mode: this visit only is lost
}

// words onto lines no wider than width; a word longer than a line is cut where it stops fitting
function wrap(ctx, text, width) {
  const lines = [];
  let line = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (ctx.measureText(word).width > width && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > width) n -= 1;
      if (line) lines.push(line);
      lines.push(word.slice(0, n));
      line = '';
      word = word.slice(n);
    }
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const phoneText = (p) => String(p || '').replace(/^\+91/, '+91 ');

// → { w, h (mm, on the roll), readW, readH (mm, as read), width, height (dots), bytesPerRow, rows (a bit a dot,
//     1 = black), png (the picture as it lies on the roll, for the print window), preview (the picture as read) }
function paint(kind, draw) {
  const { w, h } = labelSize(kind);
  const pw = Math.round(w * DOTS);
  const ph = Math.round(h * DOTS);
  const turned = h > w;
  const W = turned ? ph : pw;
  const H = turned ? pw : ph;
  // drawn first the way it is read (this is also what the Orders page shows before printing)
  const read = document.createElement('canvas');
  read.width = W;
  read.height = H;
  const ctx = read.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.textBaseline = 'top';
  draw(ctx, W, H);

  // to black and white
  const img = ctx.getImageData(0, 0, W, H);
  for (let at = 0; at < img.data.length; at += 4) {
    img.data[at] = img.data[at + 1] = img.data[at + 2] = img.data[at] + img.data[at + 1] + img.data[at + 2] < 420 ? 0 : 255;
  }
  ctx.putImageData(img, 0, 0);

  // onto the roll: turned a quarter when the roll is narrower than the label is long; then a bit a dot
  const roll = document.createElement('canvas');
  roll.width = pw;
  roll.height = ph;
  const rctx = roll.getContext('2d', { willReadFrequently: true });
  rctx.fillStyle = '#fff';
  rctx.fillRect(0, 0, pw, ph);
  rctx.imageSmoothingEnabled = false;
  if (turned) {
    rctx.translate(pw, 0);
    rctx.rotate(Math.PI / 2);
  }
  rctx.drawImage(read, 0, 0);
  const px = rctx.getImageData(0, 0, pw, ph).data;
  const bytesPerRow = Math.ceil(pw / 8);
  const rows = new Uint8Array(bytesPerRow * ph);
  for (let r = 0; r < ph; r += 1) {
    for (let col = 0; col < pw; col += 1) {
      const at = (r * pw + col) * 4;
      if (px[at] + px[at + 1] + px[at + 2] < 420) rows[r * bytesPerRow + (col >> 3)] |= 0x80 >> (col & 7);
    }
  }
  return { w, h, readW: turned ? h : w, readH: turned ? w : h, width: pw, height: ph, bytesPerRow, rows, png: roll.toDataURL('image/png'), preview: read.toDataURL('image/png') };
}

// An order's address label: who it goes to, the address, the mobile number and the order number.
export function drawOrderLabel(o) {
  return paint('address', (ctx, W, H) => orderFace(ctx, W, H, o));
}
function orderFace(ctx, W, H, o) {
  const c = o.customer || {};
  const street = [c.address, c.area, c.taluk, c.district].filter(Boolean).join(', ');
  const region = [c.state, c.pin].filter(Boolean).join(' - ');
  const pad = Math.round(Math.max(3 * DOTS, H * 0.065));
  const tw = W - pad * 2;

  // top line: "DELIVER TO" and the order number, over a rule
  const hs = Math.round(Math.max(22, H * 0.07));
  ctx.font = `bold ${hs * 0.8}px ${SANS}`;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${hs * 0.1}px`;
  ctx.fillText('DELIVER TO', pad, pad + hs * 0.12);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  let idPx = hs * 1.15;
  ctx.font = `bold ${idPx}px ${MONO}`;
  const id = `#${o.orderId}`;
  const idRoom = tw * 0.58;
  if (ctx.measureText(id).width > idRoom) {
    idPx *= idRoom / ctx.measureText(id).width;
    ctx.font = `bold ${idPx}px ${MONO}`;
  }
  ctx.textAlign = 'right';
  ctx.fillText(id, W - pad, pad + (hs * 1.15 - idPx) / 2);
  ctx.textAlign = 'left';
  const ruleY = Math.round(pad + hs * 1.15 + hs * 0.35);
  ctx.fillRect(pad, ruleY, tw, 3);

  // bottom line: the mobile number, under a rule
  const fs0 = Math.round(Math.max(24, H * 0.085));
  const phoneY = H - pad - fs0;
  ctx.fillRect(pad, Math.round(phoneY - fs0 * 0.45), tw, 2);
  ctx.font = `${fs0 * 0.7}px ${SANS}`;
  ctx.fillText('Mobile', pad, phoneY + fs0 * 0.24);
  const labelW = ctx.measureText('Mobile').width + fs0 * 0.5;
  ctx.font = `bold ${fs0}px ${SANS}`;
  ctx.fillText(phoneText(c.phone), pad + labelW, phoneY);

  // between them: the name, the address and the state with its PIN, in the largest type that fits
  const top = ruleY + 3 + hs * 0.5;
  const room = phoneY - fs0 * 0.45 - hs * 0.4 - top;
  let fit = null;
  for (let fs = Math.round(H * 0.12); fs >= 14; fs -= 1) {
    ctx.font = `bold ${fs * 1.3}px ${SANS}`;
    const name = wrap(ctx, c.name || '', tw);
    ctx.font = `${fs}px ${SANS}`;
    const addr = wrap(ctx, street, tw);
    ctx.font = `bold ${fs * 1.1}px ${SANS}`;
    const reg = wrap(ctx, region, tw);
    const total = name.length * fs * 1.3 * 1.15 + fs * 0.3 + addr.length * fs * 1.22 + (reg.length ? fs * 0.2 + reg.length * fs * 1.1 * 1.2 : 0);
    fit = { fs, name, addr, reg, total };
    if (total <= room) break;
  }
  let y = top + Math.max(0, (room - fit.total) / 2);
  const { fs } = fit;
  ctx.font = `bold ${fs * 1.3}px ${SANS}`;
  for (const t of fit.name) {
    ctx.fillText(t, pad, y);
    y += fs * 1.3 * 1.15;
  }
  y += fs * 0.3;
  ctx.font = `${fs}px ${SANS}`;
  for (const t of fit.addr) {
    ctx.fillText(t, pad, y);
    y += fs * 1.22;
  }
  y += fs * 0.2;
  ctx.font = `bold ${fs * 1.1}px ${SANS}`;
  for (const t of fit.reg) {
    ctx.fillText(t, pad, y);
    y += fs * 1.1 * 1.2;
  }

}

// The price sticker for a product's box: its name, the M.R.P. (inclusive of all taxes), the quantity, when it was
// packed, who markets it, customer care and the country of origin.
// m: { product, price (₹), qty, packed ('YYYY-MM'), by, care, origin }
export function drawMrpLabel(m) {
  return paint('mrp', (ctx, W, H) => {
    const pad = Math.round(Math.max(3 * DOTS, H * 0.06));
    const tw = W - pad * 2;
    const price = `₹${Number(m.price || 0).toLocaleString('en-IN')}`;
    const packed = /^\d{4}-\d{2}$/.test(m.packed || '') ? `${m.packed.slice(5)}/${m.packed.slice(0, 4)}` : '';
    // what is in the box (as on a phone's box: each thing and how many), in place of a bare net quantity
    const facts = [m.box && `In the box: ${m.box}`, packed && `Packed: ${packed}`, m.by, m.care, m.origin && `Country of origin: ${m.origin}`].filter(Boolean);
    // the largest type at which it all fits: the name, the price twice as large, the small print
    let fit = null;
    for (let fs = Math.round(H * 0.11); fs >= 11; fs -= 1) {
      ctx.font = `bold ${fs * 1.15}px ${SANS}`;
      const name = wrap(ctx, m.product || '', tw);
      const small = fs * 0.72;
      ctx.font = `${small}px ${SANS}`;
      const lines = facts.map((t) => wrap(ctx, t, tw));
      const total = name.length * fs * 1.15 * 1.18 + fs * 0.55 + fs * 2 * 1.08 + small * 1.5 + fs * 0.5 + lines.reduce((n, l) => n + l.length * small * 1.25 + small * 0.25, 0);
      fit = { fs, small, name, lines, total };
      if (total <= H - pad * 2) break;
    }
    const { fs, small } = fit;
    let y = pad + Math.max(0, (H - pad * 2 - fit.total) / 2);
    ctx.font = `bold ${fs * 1.15}px ${SANS}`;
    for (const t of fit.name) {
      ctx.fillText(t, pad, y);
      y += fs * 1.15 * 1.18;
    }
    y += fs * 0.15;
    ctx.fillRect(pad, Math.round(y), tw, 3);
    y += fs * 0.4;
    // "M.R.P." small beside the price, which may be shrunk to stay on the line
    ctx.font = `bold ${fs * 0.95}px ${SANS}`;
    const tagW = ctx.measureText('M.R.P.').width + fs * 0.45;
    let big = fs * 2;
    ctx.font = `bold ${big}px ${SANS}`;
    if (ctx.measureText(price).width > tw - tagW) big *= (tw - tagW) / ctx.measureText(price).width;
    ctx.font = `bold ${fs * 0.95}px ${SANS}`;
    ctx.fillText('M.R.P.', pad, y + fs * 2 * 0.86 - fs * 0.95);
    ctx.font = `bold ${big}px ${SANS}`;
    ctx.fillText(price, pad + tagW, y + (fs * 2 - big) * 0.86);
    y += fs * 2 * 1.08;
    ctx.font = `${small}px ${SANS}`;
    ctx.fillText('(Inclusive of all taxes)', pad, y);
    y += small * 1.5;
    ctx.fillRect(pad, Math.round(y), tw, 2);
    y += fs * 0.5;
    for (const l of fit.lines) {
      for (const t of l) {
        ctx.fillText(t, pad, y);
        y += small * 1.25;
      }
      y += small * 0.25;
    }
  });
}

/* ---------- 1. the printer on the orders server's computer ---------- */
// → { name, online } (online: false when it is unplugged or off, null when that cannot be told), or null: no printer there
const serverPrinter = (api) => api('/api/admin/label-printer').then((d) => (d.printer ? { name: d.printer, online: d.online ?? null } : null), () => null);
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}

/* ---------- 2. straight from Chrome over USB (the printer's own language, ZPL) ---------- */
export const usbSupported = () => typeof navigator !== 'undefined' && !!navigator.usb && window.isSecureContext;
// Chrome's "choose a device" window, printers only (needs a click). Chrome then remembers the printer for this site.
// → true when one was chosen, false when the window was closed without a choice.
// A printer connected here is then the one used, ahead of the orders server's own (kept on this computer).
const USB_FIRST = 'x3-label-usb-first';
const usbFirst = () => {
  try { return localStorage.getItem(USB_FIRST) === '1'; } catch { return false; }
};
export async function connectPrinter() {
  try {
    await navigator.usb.requestDevice({ filters: [{ classCode: PRINTER_CLASS }] });
    try { localStorage.setItem(USB_FIRST, '1'); } catch {}
    return true;
  } catch (err) {
    if (err?.name === 'NotFoundError') return false;
    throw err;
  }
}
const isPrinter = (d) => (d.configurations || []).some((cfg) => cfg.interfaces.some((i) => i.alternates.some((a) => a.interfaceClass === PRINTER_CLASS)));
async function pairedPrinter() {
  if (!usbSupported()) return null;
  try { return (await navigator.usb.getDevices()).find(isPrinter) || null; } catch { return null; }
}
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).toUpperCase().padStart(2, '0'));
// the picture is stored (~DG), printed (^XG) and deleted (^ID), framed as the Mac's driver frames it for this printer
function zpl({ width, bytesPerRow, rows }, copies = 1) {
  let hex = '';
  for (let i = 0; i < rows.length; i += 1) hex += HEX[rows[i]];
  return new TextEncoder().encode(`~DGR:X3.GRF,${rows.length},${bytesPerRow},\n${hex}^XA\n^POI\n^PW${width}\n^LH0,0\n^MNY\n^FO0,0^XGR:X3.GRF,1,1^FS\n^PQ${copies}\n^XZ\n^XA\n^IDR:X3.GRF^FS\n^XZ\n`);
}
async function sendUsb(device, bytes) {
  try {
    if (!device.opened) await device.open();
    if (!device.configuration) await device.selectConfiguration(1);
    let out = null;
    for (const iface of device.configuration?.interfaces || []) {
      for (const alt of iface.alternates) {
        const ep = alt.interfaceClass === PRINTER_CLASS && alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
        if (ep && !out) out = { iface: iface.interfaceNumber, alt: alt.alternateSetting, ep: ep.endpointNumber };
      }
    }
    if (!out) throw new Error('That USB device is not a printer.');
    await device.claimInterface(out.iface);
    if (out.alt) await device.selectAlternateInterface(out.iface, out.alt);
    for (let at = 0; at < bytes.length; at += 16384) {
      const r = await device.transferOut(out.ep, bytes.subarray(at, at + 16384));
      if (r.status !== 'ok') throw new Error('The printer stopped taking the label. Check it has labels and try again.');
    }
  } catch (err) {
    if (/SecurityError|NetworkError|InvalidStateError|NotFoundError/.test(err?.name || '')) throw new Error('Chrome could not reach the printer. Check it is switched on and plugged in, then try again.');
    throw err;
  } finally {
    try { if (device.opened) await device.close(); } catch {} // left free for other programs
  }
}

/* ---------- 3. the browser's print window ---------- */
// labels: the pictures to print, a page each (all one size)
function printWindow(labels) {
  const label = labels[0];
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    frame.srcdoc = `<!doctype html><html><head><style>@page{size:${label.w}mm ${label.h}mm;margin:0}html,body{margin:0}img{display:block;break-after:page;width:${label.w}mm;height:${label.h}mm}</style></head><body>${labels.map((l) => `<img src="${l.png}" alt="">`).join('')}</body></html>`;
    frame.onload = () => {
      const win = frame.contentWindow;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        setTimeout(() => frame.remove(), 500);
        resolve();
      };
      win.addEventListener('afterprint', finish);
      win.focus();
      win.print(); // Chrome waits here until the window is closed; others answer at once and tell afterprint
      setTimeout(finish, 1500);
    };
    document.body.append(frame);
  });
}

// Where a label will go (shown under the label before it is printed):
// { how: 'printer', name, online } the orders server's own printer (online: false = unplugged or off),
// { how: 'usb', name, device } straight from Chrome, or { how: 'window' } the browser's print window.
// Chrome's printer goes first when it was connected on this page, or when the server's is missing or not connected.
export async function labelRoute(api) {
  const [here, device] = await Promise.all([serverPrinter(api), pairedPrinter()]);
  if (device && (usbFirst() || !here || here.online === false)) return { how: 'usb', name: String(device.productName || '').replace(/\s+/g, ' ').trim() || 'USB label printer', device };
  if (here) return { how: 'printer', name: here.name, online: here.online };
  return { how: 'window', name: '' };
}

// Prints the order's label. → 'printer' or 'usb' (it printed) or 'window' (the print window was shown).
export const printOrderLabel = (order, api) => printPicture(drawOrderLabel(order), api, { title: `Order ${order.orderId}` });
// Prints the price sticker, `copies` of it (1 to 200). → as above.
// A sample to check the roll and the alignment before a real label: a frame a millimetre inside every edge (all
// four sides show when the size and the roll agree), the size, and when it was printed. It is the address label's size.
export function drawTestLabel() {
  return paint('address', (ctx, W, H) => {
    const edge = DOTS;
    ctx.fillRect(edge, edge, W - edge * 2, 3);
    ctx.fillRect(edge, H - edge - 3, W - edge * 2, 3);
    ctx.fillRect(edge, edge, 3, H - edge * 2);
    ctx.fillRect(W - edge - 3, edge, 3, H - edge * 2);
    // a mark in each corner, to see a slant or a shift at a glance
    const arm = Math.round(H * 0.09);
    for (const [x, y] of [[edge * 3, edge * 3], [W - edge * 3 - arm, edge * 3], [edge * 3, H - edge * 3 - arm], [W - edge * 3 - arm, H - edge * 3 - arm]]) ctx.fillRect(x, y, arm, arm);
    const big = Math.round(H * 0.15);
    const small = Math.round(H * 0.065);
    const lines = [[`bold ${big}px ${SANS}`, 'TEST LABEL', big * 1.25], [`bold ${big * 0.62}px ${MONO}`, `${W / DOTS} x ${H / DOTS} mm`, big * 0.95], [`${small}px ${SANS}`, 'All four sides of the frame should show.', small * 1.5], [`${small}px ${SANS}`, new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }), small * 1.3]];
    let y = (H - lines.reduce((n, l) => n + l[2], 0)) / 2;
    ctx.textAlign = 'center';
    for (const [font, text, step] of lines) {
      ctx.font = font;
      let size = 1;
      if (ctx.measureText(text).width > W - edge * 8) size = (W - edge * 8) / ctx.measureText(text).width;
      if (size < 1) ctx.font = font.replace(/([\d.]+)px/, (_, n) => `${n * size}px`);
      ctx.fillText(text, W / 2, y);
      y += step;
    }
    ctx.textAlign = 'left';
  });
}
export const printTestLabel = (api) => printPicture(drawTestLabel(), api, { title: 'Test label' });
export const printMrpLabel = (m, copies, api) => printPicture(drawMrpLabel(m), api, { title: `MRP ${m.product}`, copies });
async function printPicture(label, api, { title, copies = 1 }) {
  const route = await labelRoute(api);
  if (route.how === 'printer') await api('/api/admin/label-print', { method: 'POST', body: JSON.stringify({ title, copies, w: label.w, h: label.h, bits: base64(label.rows) }) });
  else if (route.how === 'usb') await sendUsb(route.device, zpl(label, copies));
  else await printWindow(Array(copies).fill(label));
  return route.how;
}
// Prints the address labels of several orders, one after another. onStep(order) is called as each is done, and
// stops the run by answering false. With only the print window to go to, they are all sent to it as one job.
export async function printOrderLabels(orders, api, onStep) {
  const route = await labelRoute(api);
  if (route.how === 'window') {
    await printWindow(orders.map(drawOrderLabel));
    orders.forEach(onStep);
    return 'window';
  }
  for (const order of orders) {
    const label = drawOrderLabel(order);
    if (route.how === 'printer') await api('/api/admin/label-print', { method: 'POST', body: JSON.stringify({ title: `Order ${order.orderId}`, w: label.w, h: label.h, bits: base64(label.rows) }) });
    else await sendUsb(route.device, zpl(label));
    if (onStep(order) === false) break;
  }
  return route.how;
}
