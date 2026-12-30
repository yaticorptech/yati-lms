/**
 * AI Passport labels, straight from Chrome to a USB label printer (WebUSB), for
 * when the admin is opened from the hosted site: the server is then far from
 * the printer, but the browser sits next to it (2026-12-30, the user: "build it
 * so hosted prints direct from chrome").
 *
 * The printer is approved once ("Connect printer"); Chrome remembers it for
 * this site. A label is drawn here on a canvas at the printer's 8 dots a mm
 * (203 dpi), turned to black and white, and sent in the printer's own language
 * (ZPL), framed exactly as the Mac's driver frames it for the TVS LP 46 Neo:
 * the picture is stored (~DG), printed (^XG) and deleted (^ID).
 *
 * Chrome and Edge only, on https or localhost. On Windows the printer's own
 * driver keeps the USB port, so there the print window is used instead.
 * The layout mirrors the server's PDF: yaticorp-lms-server services/passportStickers.js labelsOf.
 */
const DOTS = 8;
const PRINTER_CLASS = 7;
const SANS = 'Helvetica, Arial, sans-serif';
const MONO = '"Courier New", Courier, monospace';

export const usbSupported = () => typeof navigator !== 'undefined' && !!navigator.usb && window.isSecureContext;

const isPrinter = (d) => (d.configurations || []).some((c) => c.interfaces.some((i) => i.alternates.some((a) => a.interfaceClass === PRINTER_CLASS)));
/** The printer this site was allowed to use earlier, if it is plugged in. */
export const pairedPrinter = async () => {
    if (!usbSupported()) return null;
    try { return (await navigator.usb.getDevices()).find(isPrinter) || null; } catch { return null; }
};
/** Chrome's "choose a device" window, printers only. Needs a click. Null when it is closed without a choice. */
export const connectPrinter = async () => {
    try { return await navigator.usb.requestDevice({ filters: [{ classCode: PRINTER_CLASS }] }); }
    catch (err) { if (err?.name === 'NotFoundError') return null; throw err; }
};
export const printerName = (d) => String(d?.productName || '').replace(/\s+/g, ' ').trim() || 'USB label printer';
export const releasePrinter = async (d) => { try { if (d?.opened) await d.close(); } catch { /* already closed */ } };
export const forgetPrinter = async (d) => { await releasePrinter(d); try { await d?.forget?.(); } catch { /* older Chrome: stays allowed */ } };

/** Why Chrome could not print, in words an admin can act on. */
export const usbErrorText = (err) => {
    if (/SecurityError|NetworkError|InvalidStateError|NotFoundError/.test(err?.name || '')) {
        return 'Chrome could not reach the printer. Check it is switched on and plugged in, and that nothing else is printing to it, then try again.';
    }
    return err?.message || 'The label could not be sent to the printer.';
};

const outOf = (device) => {
    for (const iface of device.configuration?.interfaces || []) {
        for (const alt of iface.alternates) {
            const ep = alt.interfaceClass === PRINTER_CLASS && alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
            if (ep) return { iface: iface.interfaceNumber, alt: alt.alternateSetting, ep: ep.endpointNumber };
        }
    }
    return null;
};
export const sendToPrinter = async (device, bytes) => {
    if (!device.opened) await device.open();
    if (!device.configuration) await device.selectConfiguration(1);
    const out = outOf(device);
    if (!out) throw new Error('That USB device is not a printer.');
    await device.claimInterface(out.iface);
    if (out.alt) await device.selectAlternateInterface(out.iface, out.alt);
    for (let at = 0; at < bytes.length; at += 16384) {
        const r = await device.transferOut(out.ep, bytes.subarray(at, at + 16384));
        if (r.status !== 'ok') throw new Error('The printer stopped taking the label. Check it has labels and try again.');
    }
};

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).toUpperCase().padStart(2, '0'));
/**
 * A black-and-white picture as the bytes to send: rows of bytesPerRow bytes,
 * the leftmost dot in the top bit, 1 for black. width is in dots.
 */
export const labelZpl = ({ width, bytesPerRow, rows }) => {
    let hex = '';
    for (let i = 0; i < rows.length; i += 1) hex += HEX[rows[i]];
    const zpl = `~DGR:AIP.GRF,${rows.length},${bytesPerRow},\n${hex}`
        + `^XA\n^POI\n^PW${width}\n^LH0,0\n^MNY\n^FO0,0^XGR:AIP.GRF,1,1^FS\n^XZ\n^XA\n^IDR:AIP.GRF^FS\n^XZ\n`;
    return new TextEncoder().encode(zpl);
};

const wrap = (ctx, text, width) => {
    const lines = [];
    let line = '';
    for (const word of String(text).split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; } else line = next;
    }
    if (line) lines.push(line);
    return lines;
};
/** The largest type (in dots) at which the heading and the steps fit the text column. */
const fitSteps = (ctx, steps, width, height) => {
    let last = null;
    for (let fs = 72; fs >= 14; fs -= 0.5) {
        const numW = fs * 1.35;
        ctx.font = `${fs}px ${SANS}`;
        const lines = steps.map((t) => wrap(ctx, t, width - numW));
        const lineH = fs * 1.2;
        const total = fs * 0.75 + fs * 0.4 + fs * 1.3 + fs * 0.85 + lines.reduce((a, l) => a + l.length * lineH, 0) + (steps.length - 1) * fs * 0.42;
        ctx.font = `bold ${fs * 1.3}px ${SANS}`;
        last = { fs, numW, lines, lineH, total };
        if (total <= height && ctx.measureText('How to activate').width <= width) break;
    }
    return last;
};

/**
 * The label as a black-and-white picture: the QR and its ID on the left, "How
 * to activate" and the steps on the right; always read in landscape, so a label
 * taller than wide is drawn turned a quarter.
 * label: { w, h (mm), steps }, qr: { printed, n, bits } from POST /admin/passports/print (via: 'usb').
 */
export const drawLabel = ({ w, h, steps }, { printed, n, bits }) => {
    const pw = Math.round(w * DOTS);
    const ph = Math.round(h * DOTS);
    const canvas = document.createElement('canvas');
    canvas.width = pw; canvas.height = ph;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pw, ph);
    const turned = h > w;
    const W = turned ? ph : pw;
    const H = turned ? pw : ph;
    if (turned) { ctx.translate(pw, 0); ctx.rotate(Math.PI / 2); }
    ctx.fillStyle = '#000'; ctx.textBaseline = 'top';

    const plain = !steps?.length; // no steps: the QR in the middle, the ID under it
    const pad = Math.max(2.5 * DOTS, H * 0.06);
    const idH = plain ? Math.max(5.5 * DOTS, H * 0.12) : Math.max(4.2 * DOTS, H * 0.07);
    const box = plain ? Math.min(H - pad * 2 - idH, W - pad * 2) : Math.min(H - pad * 2 - idH, W * 0.4);
    const left = plain ? (W - box) / 2 : pad;
    const gap = Math.max(3.5 * DOTS, W * 0.035);
    const top = (H - (box + idH)) / 2;

    // The QR: every square a whole number of dots, so the print stays sharp.
    const cell = Math.max(2, Math.floor(box / n));
    const qx = Math.round(left + (box - cell * n) / 2);
    const qy = Math.round(top + (box - cell * n) / 2);
    for (let r = 0; r < n; r += 1) for (let c = 0; c < n; c += 1) if (bits[r * n + c] === '1') ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell);

    let idPx = idH * 0.8;
    ctx.font = `bold ${idPx}px ${MONO}`;
    const idW = ctx.measureText(printed).width;
    if (idW > box) { idPx *= box / idW; ctx.font = `bold ${idPx}px ${MONO}`; }
    ctx.textAlign = 'center';
    ctx.fillText(printed, left + box / 2, top + box + idH * 0.2);
    ctx.textAlign = 'left';

    if (!plain) {
        const tx = Math.round(pad + box + gap);
        const tw = W - pad - tx;
        const { fs, numW, lines, lineH, total } = fitSteps(ctx, steps, tw, H - pad * 2);
        let y = Math.max(pad, (H - total) / 2);
        ctx.font = `bold ${fs * 0.75}px ${SANS}`;
        if ('letterSpacing' in ctx) ctx.letterSpacing = `${fs * 0.11}px`;
        ctx.fillText('AI PASSPORT', tx, y);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        y += fs * 0.75 + fs * 0.4;
        ctx.font = `bold ${fs * 1.3}px ${SANS}`;
        ctx.fillText('How to activate', tx, y);
        y += fs * 1.3 + fs * 0.3;
        ctx.fillRect(tx, Math.round(y), tw, 2);
        y += fs * 0.55;
        lines.forEach((stepLines, i) => {
            ctx.font = `bold ${fs}px ${SANS}`;
            ctx.fillText(`${i + 1}.`, tx, y);
            ctx.font = `${fs}px ${SANS}`;
            stepLines.forEach((t, k) => ctx.fillText(t, tx + numW, y + k * lineH));
            y += stepLines.length * lineH + fs * 0.42;
        });
    }

    // To black and white, a bit a dot.
    const px = ctx.getImageData(0, 0, pw, ph).data;
    const bytesPerRow = Math.ceil(pw / 8);
    const rows = new Uint8Array(bytesPerRow * ph);
    for (let r = 0; r < ph; r += 1) {
        for (let c = 0; c < pw; c += 1) {
            const at = (r * pw + c) * 4;
            if (px[at] + px[at + 1] + px[at + 2] < 420) rows[r * bytesPerRow + (c >> 3)] |= 0x80 >> (c & 7);
        }
    }
    return { width: pw, height: ph, bytesPerRow, rows };
};

/** Draw and send each label; the printer is left free for other programs afterwards by the caller (releasePrinter). */
export const printLabelsUsb = async (device, label, qrs) => {
    for (const qr of qrs) await sendToPrinter(device, labelZpl(drawLabel(label, qr)));
};
