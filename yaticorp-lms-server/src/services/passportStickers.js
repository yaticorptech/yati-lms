/**
 * AI Passport QR stickers: generate N new passport IDs, and print them to
 * stick on each book's last page. Three outputs of the same batch:
 *  - labelsPdf: one label a page, for a roll label printer (TVS LP 46 Neo and
 *    the like): the QR on the left, "How to activate" in steps on the right.
 *  - stickersPdf: an A4 sheet, 24 a page (QR + ID), to cut by hand.
 *  - codesSheet: the IDs and their QR links as an Excel file, for label
 *    software that prints from a spreadsheet (BarTender).
 *
 * IDs are short and in sequence: <prefix> + a number, AIP0001, AIP0002, …
 * (2026-12-30, the user: "passport id is small and sequenced needed"). They
 * were random before that (<prefix> + 8 characters) so that nobody could guess
 * a neighbour's book; a sequence can be guessed, which the user chose with the
 * shorter ID. The old random IDs stay valid.
 * The QR holds a link to <student app>/passport/<ID>: a phone camera opens the
 * app straight at the claim, and the in-app scanners read the ID off its end.
 */
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const Passport = require('../models/Passport');

const MAX_GENERATE = 2000;

// The student site a sticker's QR opens: PASSPORT_QR_BASE or FRONTEND_URL when
// they name a real site. On a developer's computer those are localhost, which
// no phone can open, so the live site stands in: a QR never holds a local
// address (2026-12-30, the user, of localhost in the address box: "still why this ??").
const LIVE_STUDENT_APP = 'https://x3.yaticorp.com';
const isLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?=[:/]|$)/i.test(String(url || ''));
const defaultLinkBase = () => {
    const set = (process.env.PASSPORT_QR_BASE || process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
    return set && !isLocal(set) ? set : LIVE_STUDENT_APP;
};
/** The address for new passports: what the admin gave, unless it is empty or local. */
const baseFor = (linkBase) => { const base = cleanBase(linkBase); return base && !isLocal(base) ? base : defaultLinkBase(); };
/** What a passport's QR holds. One made earlier with a local address is printed with the live one. */
const qrOf = (row) => (isLocal(row.qrText) ? qrTextFor(defaultLinkBase(), row.code) : row.qrText || row.code);
const cleanBase = (raw) => {
    const s = String(raw ?? '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\/[^\s/]+/i.test(s)) throw Object.assign(new Error('The QR link must start with http:// or https://'), { status: 400 });
    return s.slice(0, 200);
};
const qrTextFor = (base, code) => (base ? `${base}/passport/${code}` : code);
/** "AIP7K3M9Q2X" → "AIP 7K3M 9Q2X", for the eye; the server ignores spaces. */
const pretty = (code) => {
    const seq = /^([A-Z]+)(\d{1,7})$/.exec(code);
    if (seq) return `${seq[1]} ${seq[2]}`; // "AIP0042" → "AIP 0042"
    return code.length > 8 ? `${code.slice(0, code.length - 8)} ${code.slice(-8, -4)} ${code.slice(-4)}` : code;
};

const cleanPrefix = (prefix) => String(prefix ?? 'AIP').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
// The number has at least 4 digits and grows by itself after 9999. Only numbers
// of up to 7 digits count as part of the sequence: an old random ID that
// happens to be 8 digits must not throw the count millions ahead.
const SEQ_DIGITS = 4;
const numbered = (pre, n) => pre + String(n).padStart(SEQ_DIGITS, '0');
/** The highest number used so far with this prefix: IDs made here and IDs added by hand alike. */
const highestNumber = async (pre) => {
    const rows = await Passport.find({ code: new RegExp(`^${pre}\\d{1,7}$`) }).select('code').lean();
    return rows.reduce((top, r) => Math.max(top, Number(r.code.slice(pre.length))), 0);
};
/** The ID the next label will carry. */
const nextCode = async (prefix) => { const pre = cleanPrefix(prefix); return numbered(pre, (await highestNumber(pre)) + 1); };

/**
 * Save n new passports with the next n numbers. toDoc(code) gives the rest of
 * each one. Two admins printing at the same moment would reach for the same
 * number: the ID is unique, so the second one fails to save, takes back what
 * it did save and counts again.
 */
const createNumbered = async (n, pre, toDoc) => {
    for (let attempt = 0; ; attempt += 1) {
        const first = (await highestNumber(pre)) + 1;
        const docs = Array.from({ length: n }, (_, i) => toDoc(numbered(pre, first + i)));
        try { return { docs, saved: await Passport.insertMany(docs, { ordered: true }) }; }
        catch (error) {
            if (error?.code !== 11000 || attempt >= 4) throw error;
            const ours = (error.insertedDocs || []).map((d) => d._id);
            if (ours.length) await Passport.deleteMany({ _id: { $in: ours }, status: 'free' });
        }
    }
};

const generate = async ({ count, prefix, batch, linkBase, adminId }) => {
    const n = Math.floor(Number(count));
    if (!(n >= 1 && n <= MAX_GENERATE)) throw Object.assign(new Error(`Generate between 1 and ${MAX_GENERATE} QR codes at a time.`), { status: 400 });
    const pre = cleanPrefix(prefix);
    const base = baseFor(linkBase);
    const label = String(batch || '').trim().slice(0, 60)
        || `Batch ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`;
    if (await Passport.exists({ batch: label })) throw Object.assign(new Error(`A batch called "${label}" already exists. Use another name.`), { status: 400 });

    const { docs } = await createNumbered(n, pre, (code) => ({ code, batch: label, addedBy: adminId || null, qrText: qrTextFor(base, code) }));
    return { batch: label, count: docs.length, linkBase: base, sample: docs.slice(0, 3).map((d) => d.code) };
};

const batches = async () => {
    const rows = await Passport.aggregate([
        { $group: { _id: '$batch', total: { $sum: 1 }, linked: { $sum: { $cond: [{ $eq: ['$status', 'linked'] }, 1, 0] } }, rewarded: { $sum: { $cond: [{ $ne: ['$rewardedAt', null] }, 1, 0] } }, createdAt: { $min: '$createdAt' }, sample: { $first: '$qrText' } } },
        { $sort: { createdAt: -1 } },
        { $limit: 100 }
    ]);
    return rows.map((r) => ({ batch: r._id || '', total: r.total, linked: r.linked, rewarded: r.rewarded, createdAt: r.createdAt, qrLink: /^https?:/i.test(r.sample || '') }));
};

/**
 * The stickers of a batch (or of the given codes) as an A4 PDF: 4 across and
 * 6 down, each a cut-line box with the QR, the ID under it and a short line.
 */
const MM = 72 / 25.4;
const stickersPdf = async ({ batch, codes, onlyFree = false }) => {
    const filter = codes?.length ? { code: { $in: codes } } : { batch: String(batch || '') };
    if (onlyFree) filter.status = 'free';
    const rows = await Passport.find(filter).sort({ createdAt: 1, _id: 1 }).select('code qrText').lean();
    if (!rows.length) throw Object.assign(new Error('No QR codes to print for that batch.'), { status: 404 });
    if (rows.length > 5000) throw Object.assign(new Error('Print up to 5000 stickers at a time.'), { status: 400 });

    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `AI Passport QR stickers — ${batch || 'selection'}` } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    const cols = 4, rowsPer = 6;
    const pageW = 210 * MM, pageH = 297 * MM, margin = 10 * MM, gap = 4 * MM;
    const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
    const cellH = (pageH - margin * 2 - gap * (rowsPer - 1)) / rowsPer;
    const qrSize = Math.min(cellW - 8 * MM, cellH - 14 * MM);

    for (let i = 0; i < rows.length; i += 1) {
        const at = i % (cols * rowsPer);
        if (i > 0 && at === 0) doc.addPage();
        const x = margin + (at % cols) * (cellW + gap);
        const y = margin + Math.floor(at / cols) * (cellH + gap);
        const { code, qrText } = rows[i];
        // A light, dashed cut line.
        doc.save().lineWidth(0.5).dash(2, { space: 2 }).strokeColor('#c7ccd4').roundedRect(x, y, cellW, cellH, 6).stroke().undash().restore();
        doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(6.5).text('AI PASSPORT · SCAN TO CLAIM', x, y + 2.6 * MM, { width: cellW, align: 'center', characterSpacing: 0.6 });
        const png = await QRCode.toBuffer(qrOf({ qrText, code }), { errorCorrectionLevel: 'M', margin: 1, width: 360, color: { dark: '#0f172a', light: '#ffffff' } });
        doc.image(png, x + (cellW - qrSize) / 2, y + 6 * MM, { width: qrSize, height: qrSize });
        doc.fillColor('#0f172a').font('Courier-Bold').fontSize(9.5).text(pretty(code), x, y + 6.6 * MM + qrSize, { width: cellW, align: 'center' });
    }
    doc.end();
    return { pdf: await done, count: rows.length };
};

// ── Roll labels (2026-12-30, the user: a TVS LP 46 Neo label printer; "1 qr in
// left side and how to activate that 3 or 4 bullet points") ───────────────────
const rowsFor = async ({ batch, codes, onlyFree }) => {
    const filter = codes?.length ? { code: { $in: codes } } : { batch: String(batch || '') };
    if (onlyFree) filter.status = 'free';
    const rows = await Passport.find(filter).sort({ createdAt: 1, _id: 1 }).select('code qrText batch').lean();
    if (!rows.length) throw Object.assign(new Error('No QR codes to print for that batch.'), { status: 404 });
    if (rows.length > 5000) throw Object.assign(new Error('Print up to 5000 labels at a time.'), { status: 400 });
    return rows;
};

// The student links the passport signed in, from the popup on their dashboard (2026-12-30).
const DEFAULT_STEPS = [
    'Create your account, or sign in.',
    'Open your dashboard.',
    'Tap Scan the QR and scan this sticker.',
    'Bonus points land in your wallet.'
];
/**
 * Up to 4 lines the admin typed; the built-in PDF fonts print Latin text only.
 * 'none': the steps are switched off (2026-12-30, the user: "make this optional
 * if not selected qr in middle and down passport number") — the label is then
 * the QR alone, centred, with the passport's ID under it.
 */
const cleanSteps = (raw) => {
    if (raw === 'none') return [];
    const list = (Array.isArray(raw) ? raw : String(raw ?? '').split(/\r?\n/))
        .map((t) => String(t).replace(/[^\x20-\x7E\xA0-\xFF]/g, '').replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim().slice(0, 90))
        .filter(Boolean).slice(0, 4);
    return list.length ? list : DEFAULT_STEPS;
};
/**
 * "50x75" (mm, across the roll x along it) → { w, h }. The user's 75 x 50 labels
 * sit narrow side first on the roll, so they are 50 across and 75 along, and
 * print turned (labelsOf). The LP 46 Neo prints up to 108 mm across.
 */
const labelSize = (raw) => {
    const m = /^(\d{2,3}(?:\.\d)?)x(\d{2,3}(?:\.\d)?)$/i.exec(String(raw || '50x75').trim());
    const w = m ? Number(m[1]) : 0;
    const h = m ? Number(m[2]) : 0;
    if (!(w >= 50 && w <= 110 && h >= 30 && h <= 160)) throw Object.assign(new Error('The label must be 50 to 110 mm wide and 30 to 160 mm tall.'), { status: 400 });
    return { w, h };
};

// A 203 dpi head prints dots of 0.125 mm: a QR whose squares are a whole
// number of dots stays sharp, so the QR is drawn as shapes on that grid, not
// as a picture the driver would have to rescale.
const DOT = 0.125;
const snap = (mm) => Math.round(mm / DOT) * DOT;
const drawQr = (doc, text, xMm, yMm, boxMm) => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    const n = modules.size;
    const cell = Math.max(DOT * 2, Math.floor(boxMm / n / DOT) * DOT);
    const x0 = snap(xMm + (boxMm - cell * n) / 2);
    const y0 = snap(yMm + (boxMm - cell * n) / 2);
    for (let r = 0; r < n; r += 1) {
        for (let c = 0; c < n; c += 1) {
            if (!modules.data[r * n + c]) continue;
            let end = c;
            while (end < n && modules.data[r * n + end]) end += 1;
            doc.rect((x0 + c * cell) * MM, (y0 + r * cell) * MM, (end - c) * cell * MM, cell * MM);
            c = end;
        }
    }
    doc.fillColor('#000000').fill();
};

/** The largest type at which the heading and the steps fit the text column. */
const fitSteps = (doc, steps, width, height) => {
    let last = null;
    for (let fs = 26; fs >= 5; fs -= 0.25) {
        const numW = fs * 1.35;
        doc.font('Helvetica').fontSize(fs);
        const heights = steps.map((t) => doc.heightOfString(t, { width: width - numW, lineGap: fs * 0.08 }));
        const total = fs * 0.75 + fs * 0.4 + fs * 1.3 + fs * 0.85 + heights.reduce((a, b) => a + b, 0) + (steps.length - 1) * fs * 0.42;
        last = { fs, numW, heights, total };
        // The heading is one line: it must fit the column too.
        const titleW = doc.font('Helvetica-Bold').fontSize(fs * 1.3).widthOfString('How to activate');
        if (total <= height && titleW <= width) break;
    }
    return last;
};

/**
 * One label a page, the page the size of the label: the QR and its ID on the
 * left, "How to activate" and the steps on the right. Black only, no greys and
 * no border: a thermal head prints neither well, and a die-cut label has its
 * own edge.
 * Always landscape (2026-12-30, the user: "in landscaped i need"): a label
 * that is taller than wide on the roll is laid out sideways, turned a quarter.
 */
const labelsPdf = async ({ batch, codes, onlyFree = false, size, steps }) => labelsOf(await rowsFor({ batch, codes, onlyFree }), { size, steps, title: batch });

/** The labels of the given rows ({ code, qrText }), saved or not. */
const labelsOf = async (rows, { size, steps, title }) => {
    const { w, h } = labelSize(size);
    const lines = cleanSteps(steps);

    const doc = new PDFDocument({ size: [w * MM, h * MM], margin: 0, autoFirstPage: false, info: { Title: `AI Passport QR labels — ${title || 'selection'}` } });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    // W x H: the label as it is read, its long side across.
    const turned = h > w;
    const W = turned ? h : w;
    const H = turned ? w : h;
    const plain = !lines.length; // no steps: the QR in the middle, the ID under it
    const pad = Math.max(2.5, H * 0.06);
    const idH = plain ? Math.max(5.5, H * 0.12) : Math.max(4.2, H * 0.07);
    const qr = plain ? Math.min(H - pad * 2 - idH, W - pad * 2) : Math.min(H - pad * 2 - idH, W * 0.4);
    const qrX = plain ? (W - qr) / 2 : pad;
    const gap = Math.max(3.5, W * 0.035);
    const top = (H - (qr + idH)) / 2;
    const textX = (pad + qr + gap) * MM;
    const textW = (W - pad) * MM - textX;
    const textH = (H - pad * 2) * MM;
    const fit = plain ? null : fitSteps(doc, lines, textW, textH);
    const { fs, numW } = fit || {};
    const idSizeOf = (text) => Math.min((qr * MM) / (text.length * 0.6), idH * MM * 0.8);

    for (const { code, qrText } of rows) {
        doc.addPage({ size: [w * MM, h * MM], margin: 0 });
        doc.save();
        if (turned) doc.translate(w * MM, 0).rotate(90);
        drawQr(doc, qrOf({ qrText, code }), qrX, top, qr);
        doc.fillColor('#000000').font('Courier-Bold').fontSize(idSizeOf(pretty(code)))
            .text(pretty(code), qrX * MM, (top + qr + idH * 0.25) * MM, { width: qr * MM, align: 'center', lineBreak: false });
        if (plain) { doc.restore(); continue; }

        let y = Math.max(pad * MM, (H * MM - fit.total) / 2);
        doc.font('Helvetica-Bold').fontSize(fs * 0.75).text('AI PASSPORT', textX, y, { characterSpacing: fs * 0.11, lineBreak: false });
        y += fs * 0.75 + fs * 0.4;
        doc.font('Helvetica-Bold').fontSize(fs * 1.3).text('How to activate', textX, y, { lineBreak: false });
        y += fs * 1.3 + fs * 0.3;
        doc.lineWidth(0.8).strokeColor('#000000').moveTo(textX, y).lineTo(textX + textW, y).stroke();
        y += fs * 0.55;
        lines.forEach((t, i) => {
            doc.font('Helvetica-Bold').fontSize(fs).text(`${i + 1}.`, textX, y, { width: numW, lineBreak: false });
            doc.font('Helvetica').fontSize(fs).text(t, textX + numW, y, { width: textW - numW, lineGap: fs * 0.08 });
            y += fit.heights[i] + fs * 0.42;
        });
        doc.restore();
    }
    doc.end();
    return { pdf: await done, count: rows.length, w, h };
};

// ── Print, then list (2026-12-30, the user: "direct print when i click not
// download", "add that to list 1 by one after printing") ──────────────────────
const labelPrinter = require('./labelPrinter');
/** The day's batch for labels printed one at a time: "Labels 30 Dec 2026". */
const dayBatch = () => `Labels ${new Date().toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}`;

/** A QR as its squares, for a browser that draws the label itself: n a side, bits row by row. */
const qrSquares = (text) => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    return { n: modules.size, bits: Array.from(modules.data, (b) => (b ? '1' : '0')).join('') };
};
/** What Chrome needs to draw and send a label over USB (admin utils/labelUsb.js). */
const usbLabels = (rows, { size, steps }) => ({
    label: { ...labelSize(size), steps: cleanSteps(steps) },
    qr: rows.map((r) => ({ code: r.code, printed: pretty(r.code), ...qrSquares(qrOf(r)) }))
});

/**
 * New passports, printed as they are made.
 *  - On the printer of this computer (the default): one passport, and it stays
 *    only if its label printed: a failed print leaves nothing in the list, and
 *    no label can exist without its passport.
 *  - via 'usb' (a hosted server, the printer on the admin's computer): one
 *    passport and what its label holds; Chrome draws it and sends it to the
 *    printer over USB, and calls undoPrint if that fails.
 *  - via 'browser' (neither): the passports are made and their labels come
 *    back as a PDF for the browser's print window.
 */
const printNew = async ({ count = 1, prefix, linkBase, size, steps, via, adminId }) => {
    const browser = via === 'browser';
    const usb = via === 'usb';
    const n = browser ? Math.floor(Number(count)) : 1;
    if (!(n >= 1 && n <= 200)) throw Object.assign(new Error('Print between 1 and 200 labels at a time.'), { status: 400 });
    labelSize(size);
    if (!browser && !usb && !(await labelPrinter.find())) throw Object.assign(new Error('No label printer is set up on this computer.'), { status: 409, noPrinter: true });
    const base = baseFor(linkBase);
    const batch = dayBatch();
    const { docs, saved } = await createNumbered(n, cleanPrefix(prefix), (code) => ({ code, batch, addedBy: adminId || null, qrText: qrTextFor(base, code) }));
    if (usb) return { passports: saved, batch, ...usbLabels(docs, { size, steps }) };
    const { pdf, w, h } = await labelsOf(docs, { size, steps, title: batch });
    if (browser) return { passports: saved, batch, pdf };
    try { await labelPrinter.print(pdf, { w, h, title: `AI Passport ${docs[0].code}` }); }
    catch (error) {
        await Passport.deleteMany({ _id: { $in: saved.map((p) => p._id) }, status: 'free' });
        throw error;
    }
    return { passports: saved, batch };
};

/** One more label of a passport already in the list (a spoiled or lost sticker). */
const reprint = async ({ id, size, steps, via }) => {
    const p = await Passport.findById(id).select('code qrText status').lean();
    if (!p) throw Object.assign(new Error('That AI Passport was not found.'), { status: 404 });
    if (p.status === 'inactive') throw Object.assign(new Error('That AI Passport is withdrawn. Restore it before printing its label.'), { status: 400 });
    if (via === 'usb') return { passports: [p], ...usbLabels([p], { size, steps }) };
    const { pdf, w, h } = await labelsOf([p], { size, steps, title: p.code });
    if (via === 'browser') return { passports: [p], pdf };
    if (!(await labelPrinter.find())) throw Object.assign(new Error('No label printer is set up on this computer.'), { status: 409, noPrinter: true });
    await labelPrinter.print(pdf, { w, h, title: `AI Passport ${p.code}` });
    return { passports: [p] };
};

/** Chrome could not print the labels it was given: take those passports back out (only fresh, unscanned ones). */
const undoPrint = async ({ ids }) => {
    const list = (Array.isArray(ids) ? ids : []).filter((id) => /^[a-f0-9]{24}$/i.test(String(id))).slice(0, 200);
    if (!list.length) return { removed: 0 };
    const r = await Passport.deleteMany({ _id: { $in: list }, status: 'free', createdAt: { $gte: new Date(Date.now() - 15 * 60 * 1000) } });
    return { removed: r.deletedCount || 0 };
};

/** The batch as a spreadsheet: one row a passport, for label software (BarTender) to print from. */
const codesSheet = async ({ batch, codes, onlyFree = false }) => {
    const XLSX = require('xlsx');
    const rows = await rowsFor({ batch, codes, onlyFree });
    const sheet = XLSX.utils.json_to_sheet(rows.map((r, i) => ({ No: i + 1, PassportID: r.code, PrintedID: pretty(r.code), QRLink: qrOf(r), Batch: r.batch || '' })));
    sheet['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 18 }, { wch: 52 }, { wch: 30 }];
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, 'AI Passports');
    return { xlsx: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }), count: rows.length };
};

module.exports = { generate, batches, stickersPdf, labelsPdf, codesSheet, printNew, reprint, undoPrint, nextCode, printer: labelPrinter.find, defaultLinkBase, DEFAULT_STEPS, MAX_GENERATE };
