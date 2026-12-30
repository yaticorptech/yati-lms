/**
 * AI Passports (super admin): the QR IDs stuck on the last page of each AI
 * Passport book. Load the IDs once; a student's first scan links the book to
 * their card for good, verifies that card (no Verify cards step) and pays the
 * welcome reward. Scan a book here to see whose card it is.
 * Server: src/controllers/passportController.js.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookMarked, ScanLine, Keyboard, Loader2, CheckCircle2, AlertCircle, Search, Plus, Upload, ChevronLeft, ChevronRight, Link2, Gift, Ban, RotateCcw, CreditCard, User, QrCode, Download, Printer, Inbox, Check, X, Clock, FileSpreadsheet, ChevronDown, Tag, LayoutGrid, Minus, Usb } from 'lucide-react';
import api from '../utils/api';
import { useQrReader } from '../utils/qrReader';
import { saveBlob } from '../native/saveFile';
import { usbSupported, pairedPrinter, connectPrinter, forgetPrinter, releasePrinter, printerName, printLabelsUsb, usbErrorText } from '../utils/labelUsb';

const READER_ID = 'passport-reader';
const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
// Wallet amounts are points, not money (2026-12-29, the user: "its not rupees ...just points").
const inr = (n) => `${Number(n || 0).toLocaleString('en-IN')} points`;
const spaced = (n) => String(n || '').replace(/(.{4})(?=.)/g, '$1 ');
const errorOf = (err, fallback) => err.response?.data?.message || (!err.response ? 'Check your connection and try again.' : fallback);

// The list shows a few at a time, with numbered pages under it (2026-12-30, the user: "add pagination").
const PER_PAGE = 10;
/** The page numbers to offer: the first, the last and those around the current one; null is a gap. */
const pageList = (page, pages) => {
    const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
    return near.flatMap((n, i) => (i && n - near[i - 1] > 1 ? [null, n] : [n]));
};

const TABS = [['all', 'All'], ['free', 'Not scanned'], ['linked', 'Linked'], ['inactive', 'Withdrawn']];
const STATE = {
    free: ['Not scanned', 'bg-slate-100 text-slate-600'],
    linked: ['Linked', 'bg-emerald-100 text-emerald-800'],
    inactive: ['Withdrawn', 'bg-rose-100 text-rose-700']
};
const CARD_STATE = { registered: 'Registered', verified: 'Verified, not registered yet', waiting: 'Waiting', inactive: 'Inactive' };

function Scanner({ onRead }) {
    const { error, retry } = useQrReader(READER_ID, onRead, true);
    return (
        <div>
            <div id={READER_ID} className="mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-slate-900" />
            {error
                ? <p className="mt-3 flex items-start gap-2 text-sm text-rose-600"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {error} <button type="button" onClick={retry} className="font-bold underline">Try again</button></p>
                : <p className="mt-3 text-center text-xs text-slate-500">Point the camera at the QR on the passport's last page</p>}
        </div>
    );
}

/** One looked-up passport: whose card, whose account, reward paid or not. */
function LookupResult({ p }) {
    return (
        <div className="mt-3 space-y-2 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
            <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-black text-slate-900">{p.code}</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATE[p.status][1]}`}>{STATE[p.status][0]}</span>
            </div>
            {p.status === 'linked' ? (
                <dl className="space-y-1.5 text-sm">
                    <div className="flex items-center gap-2 text-slate-700"><CreditCard size={14} className="text-slate-400" /><dt className="sr-only">Card</dt><dd className="font-mono">{spaced(p.cardNumber)}</dd>{p.card && <span className="text-xs text-slate-500">· {CARD_STATE[p.card.state]}</span>}</div>
                    <div className="flex items-center gap-2 text-slate-700"><User size={14} className="text-slate-400" /><dt className="sr-only">Student</dt><dd>{p.student ? <>{p.student.name} <span className="text-xs text-slate-500">{p.student.email}</span></> : <span className="text-slate-500">No account yet</span>}</dd></div>
                    <div className="flex items-center gap-2 text-slate-700"><Gift size={14} className="text-slate-400" /><dt className="sr-only">Reward</dt><dd>{p.rewardedAt ? <>{inr(p.rewardAmount)} paid {fmt(p.rewardedAt)}</> : <span className="text-slate-500">Reward pays when the account is made</span>}</dd></div>
                    <p className="text-xs text-slate-500">Linked {fmt(p.linkedAt)} {p.linkedVia === 'signup' ? 'while signing up' : 'from the student app'}</p>
                </dl>
            ) : p.status === 'free' ? (
                <p className="text-sm text-slate-600">Not scanned by a student yet. The first student to scan it links it to their card.</p>
            ) : <p className="text-sm text-slate-600">Withdrawn: students cannot scan it.</p>}
        </div>
    );
}

// Save a PDF the API sent (the request carries the admin's token, so a plain link would not):
// saveBlob downloads it on the web and offers it through the share sheet in the app.

// Labels for a roll label printer (2026-12-30, the user: a TVS LP 46 Neo; "1 qr in left side and
// how to activate that 3 or 4 bullet points"; then "direct print when i click not download", "add
// that to list 1 by one after printing", "make ui simpler"). Sizes are mm, width x height as the
// label sits on the roll; the server lays the label out and prints it (services/passportStickers.js
// printNew, services/labelPrinter.js), the preview here only mirrors it.
// The label is always read in landscape, so its size is chosen as it is read (75 x 50) and, apart
// from that, which way it sits on the roll: the user's 75 x 50 labels come out narrow side first
// (50 across, 75 along), and a label sent as 75 across printed cut off on both sides (2026-12-30).
const READ_SIZES = ['75x50', '100x50', '100x75', '150x100', '50x50'];
const MAX_ACROSS = 110;
const DEFAULT_SIZE = '50x75';
const LABEL_KEY = 'aip-label-print-4';
const savedLabel = () => { try { return JSON.parse(localStorage.getItem(LABEL_KEY) || '{}') || {}; } catch { return {}; } };
const stepsOf = (text) => String(text || '').split(/\r?\n/).map((t) => t.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim()).filter(Boolean).slice(0, 4);
const sizeOf = (size) => { const [w, h] = String(size || '').split('x').map(Number); return { w, h, ok: w >= 50 && w <= 110 && h >= 30 && h <= 160 }; };
/** What the label carries, as last set on this computer: its size and the steps. */
const labelSetup = () => { const s = savedLabel(); return { size: sizeOf(s.size).ok ? s.size : DEFAULT_SIZE, steps: s.noSteps ? 'none' : stepsOf(s.steps) }; };

/** No printer on the server's computer: the label (a PDF in base64) goes to the browser's print window. */
const openPrintWindow = (b64, name = 'ai-passport-labels.pdf') => {
    const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'application/pdf' });
    if (window.Capacitor?.isNativePlatform?.()) return saveBlob(blob, name);
    const url = URL.createObjectURL(blob);
    const frame = document.createElement('iframe');
    frame.title = 'Label to print';
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.onload = () => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { window.open(url, '_blank', 'noopener'); } };
    frame.src = url;
    document.body.appendChild(frame);
    setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 180000);
    return undefined;
};

/**
 * A label through Chrome's own USB link to the printer (utils/labelUsb.js): the server says what
 * the label holds, Chrome draws and sends it. A new passport whose label fails is taken back out.
 */
const printOverUsb = async (device, body) => {
    const { data } = await api.post('/admin/passports/print', { ...body, via: 'usb' });
    try { await printLabelsUsb(device, data.label, data.qr); }
    catch (err) {
        if (!body.id) await api.post('/admin/passports/print/undo', { ids: data.passports.map((p) => p._id) }).catch(() => {});
        throw new Error(usbErrorText(err));
    }
    return data;
};

/** One more label of a passport already in the list: by the route that prints here (Chrome's USB link, the server's printer, or the print window). */
const reprintLabel = async (id) => {
    const body = { id, ...labelSetup() };
    const device = await pairedPrinter();
    if (device) { try { return await printOverUsb(device, body); } finally { await releasePrinter(device); } }
    try { return (await api.post('/admin/passports/print', body)).data; }
    catch (err) {
        if (!err.response?.data?.noPrinter) throw err;
        const data = (await api.post('/admin/passports/print', { ...body, via: 'browser' })).data;
        openPrintWindow(data.pdf);
        return data;
    }
};

/**
 * The label as it is read: the QR and its ID on the left, the steps on the right. Always
 * landscape: a label taller than wide on the roll is printed sideways (the server turns it).
 */
function LabelPreview({ w: rollW, h: rollH, steps, code }) {
    const turned = rollH > rollW;
    const w = turned ? rollH : rollW;
    const h = turned ? rollW : rollH;
    // The type is sized from the label's own width (cqw), so the preview keeps its proportions.
    return (
        <div className="flex justify-center">
            <div className="overflow-hidden rounded-b-lg bg-white text-black shadow-[0_10px_22px_-10px_rgba(15,23,42,0.35)] ring-1 ring-slate-200"
                style={{ aspectRatio: `${w} / ${h}`, width: `${Math.min(100, Math.round((w / h) * 54))}%`, maxWidth: '21rem', containerType: 'inline-size' }}>
                {!steps.length ? (
                    // Steps switched off: the QR in the middle, the ID under it.
                    <div className="flex h-full flex-col items-center justify-center text-center" style={{ padding: '4cqw' }}>
                        <QrCode aria-hidden strokeWidth={1.7} className="h-auto" style={{ width: `${Math.min(74, Math.round((h / w) * 74))}%` }} />
                        <p className="whitespace-nowrap font-mono font-bold" style={{ fontSize: '6.4cqw', lineHeight: 1.1 }}>{code}</p>
                    </div>
                ) : (
                <div className="flex h-full items-center" style={{ padding: '5cqw', gap: '4cqw' }}>
                    <div className="shrink-0 text-center" style={{ width: '38%' }}>
                        <QrCode aria-hidden strokeWidth={1.7} className="h-auto w-full" />
                        <p className="whitespace-nowrap font-mono font-bold" style={{ fontSize: '4.6cqw' }}>{code}</p>
                    </div>
                    <div className="min-w-0 flex-1" style={{ fontSize: '3.5cqw', lineHeight: 1.2 }}>
                        <p className="font-bold" style={{ fontSize: '0.75em', letterSpacing: '0.12em' }}>AI PASSPORT</p>
                        <p className="whitespace-nowrap border-b border-black font-bold" style={{ fontSize: '1.25em', paddingBottom: '0.15em', marginBottom: '0.35em' }}>How to activate</p>
                        <ol>
                            {steps.map((t, i) => <li key={i} className="flex" style={{ gap: '0.4em', marginTop: i ? '0.25em' : 0 }}><span className="font-bold">{i + 1}.</span><span>{t}</span></li>)}
                        </ol>
                    </div>
                </div>
                )}
            </div>
        </div>
    );
}

/** The ID k places further on in the sequence: ("AIP0003", 2) → "AIP0005". */
const idAfter = (code, k) => String(code || '').replace(/(\d+)$/, (d) => String(Number(d) + k).padStart(d.length, '0'));
/** An ID in two tones, the prefix quiet and the number loud; a random ID in one. */
function PassportId({ code, quiet, loud, className = '' }) {
    const m = /^([A-Z]+?)(\d{1,7})$/.exec(code || '');
    return <span className={`font-mono font-bold ${className}`}>{m ? <><span className={quiet}>{m[1]}</span><span className={loud}>{m[2]}</span></> : <span className={loud}>{code}</span>}</span>;
}
/** The register's columns from a tablet up: passport, status, date, actions. */
const ROW = 'md:grid-cols-[9rem_minmax(0,1fr)_6.5rem_5.5rem]';

const chip = (on) => `rounded-full px-3 py-1 text-xs font-bold tabular-nums ring-1 transition-colors ${on ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-600 ring-slate-200 hover:ring-emerald-300'}`;
const field = 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100';

/** A section that stays closed until it is wanted, so the panel shows one job at a time. */
function Fold({ title, hint, open, onToggle, children }) {
    return (
        <div>
            <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center justify-between gap-3 py-3.5 text-left">
                <span className="min-w-0">
                    <span className="block text-xs font-black text-slate-700">{title}</span>
                    {hint && <span className="block truncate text-[11px] text-slate-500">{hint}</span>}
                </span>
                <ChevronDown size={15} aria-hidden className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && <div className="space-y-3 pb-4">{children}</div>}
        </div>
    );
}

/**
 * Print passport labels: each press makes a new passport, prints its label on
 * the label printer and only then adds it to the list, one by one. Everything
 * else is folded away: the label's size and text, and the sheets and files of
 * a whole batch (A4 stickers, a PDF of labels, an Excel list).
 */
function QrGenerator({ onCreated }) {
    const [saved] = useState(savedLabel);
    const [size, setSize] = useState(sizeOf(saved.size).ok ? saved.size : DEFAULT_SIZE);
    const [otherSize, setOtherSize] = useState(false);
    const [stepsText, setStepsText] = useState(saved.steps || '');
    const [withSteps, setWithSteps] = useState(!saved.noSteps); // off: the label is the QR and the ID alone
    const [defaultSteps, setDefaultSteps] = useState(''); // the server's wording; kept out of storage so a later change to it reaches this computer
    const [count, setCount] = useState(1);
    const [prefix, setPrefix] = useState('AIP');
    const [next, setNext] = useState(''); // the ID the next label will carry: short and in sequence (AIP0001, AIP0002, …)
    const [printer, setPrinter] = useState(undefined); // the server's own printer. undefined: not known yet, null: none there
    const [usb, setUsb] = useState(null); // the printer Chrome may print to directly, once connected
    useEffect(() => { pairedPrinter().then(setUsb); }, []);
    const [run, setRun] = useState(null); // { done, total } while labels print
    const stop = useRef(false);
    const [open, setOpen] = useState(''); // 'label' | 'bulk'
    const [note, setNote] = useState(null);

    // Whole batches (the fold at the bottom).
    const [bulkCount, setBulkCount] = useState(100);
    const [batch, setBatch] = useState('');
    const [max, setMax] = useState(2000);
    const [batches, setBatches] = useState(null);
    const [busy, setBusy] = useState('');

    const loadBatches = useCallback(() => api.get('/admin/passports/batches', { params: { prefix } }).then((r) => {
        setBatches(r.data.batches); setMax(r.data.max || 2000); setPrinter(r.data.printer || null); setNext(r.data.next || '');
        setDefaultSteps((r.data.steps || []).join('\n'));
        setStepsText((t) => t || (r.data.steps || []).join('\n'));
    }).catch(() => { setBatches([]); setPrinter(null); }), [prefix]);
    useEffect(() => { loadBatches(); }, [loadBatches]);

    const { w: labelW, h: labelH, ok: sizeOk } = sizeOf(size);
    // As it is read (long x short), and whether it sits sideways on the roll (its long side along the roll).
    const long = Math.max(labelW || 0, labelH || 0);
    const short = Math.min(labelW || 0, labelH || 0);
    const sideways = labelH > labelW;
    const readSize = `${long}x${short}`;
    const place = (l, s, turn) => setSize(turn || l > MAX_ACROSS ? `${s}x${l}` : `${l}x${s}`);
    const steps = withSteps ? stepsOf(stepsText) : [];
    const stepsSent = withSteps ? steps : 'none'; // what the server is told: the lines, or that there are none
    useEffect(() => { try { localStorage.setItem(LABEL_KEY, JSON.stringify({ size, steps: stepsText === defaultSteps ? '' : stepsText, noSteps: !withSteps })); } catch { /* private mode */ } }, [size, stepsText, defaultSteps, withSteps]);
    const labels = (n) => `${n.toLocaleString('en-IN')} label${n === 1 ? '' : 's'}`;

    const print = async () => {
        if (!sizeOk) { setOpen('label'); return setNote({ ok: false, text: 'The label must be 50 to 110 mm wide and 30 to 160 mm tall.' }); }
        if (!(count >= 1 && count <= 200)) return setNote({ ok: false, text: 'Print between 1 and 200 labels at a time.' });
        stop.current = false; setNote(null); setRun({ done: 0, total: count });
        const body = { prefix, size, steps: stepsSent }; // the QR's address is the server's: always the live student site
        let done = 0;
        try {
            if (usb || printer) {
                // One at a time: a passport joins the list only once its label has printed.
                for (; done < count && !stop.current; ) {
                    const made = usb ? await printOverUsb(usb, body) : (await api.post('/admin/passports/print', body)).data;
                    done += 1; setRun({ done, total: count }); onCreated?.(made.passports);
                }
                setNote({ ok: true, text: `${labels(done)} printed and added to the list.${done < count ? ' Stopped.' : ''}` });
            } else {
                const r = await api.post('/admin/passports/print', { ...body, via: 'browser', count });
                done = r.data.passports.length; onCreated?.(r.data.passports);
                openPrintWindow(r.data.pdf);
                setNote({ ok: true, text: `${labels(done)} added to the list. In the print window choose the label printer, paper size ${labelW} × ${labelH} mm, scale 100%.` });
            }
        } catch (err) {
            if (err.response?.data?.noPrinter) setPrinter(null);
            setNote({ ok: false, text: `${done ? `${labels(done)} printed. ` : ''}${err.response || !err.message ? errorOf(err, 'The label could not be printed.') : err.message}` });
        } finally { setRun(null); loadBatches(); if (usb) releasePrinter(usb); }
        return undefined;
    };

    // A whole batch as a file. kind: 'label' (a PDF, one label a page), 'a4' (24 stickers a sheet) or 'xlsx' (the ID list).
    const download = async (name, kind, onlyFree = false) => {
        if (kind === 'label' && !sizeOk) { setOpen('label'); return setNote({ ok: false, text: 'The label must be 50 to 110 mm wide and 30 to 160 mm tall.' }); }
        setBusy(`${kind}:${name}`); setNote(null);
        try {
            const format = kind === 'xlsx' ? { format: 'xlsx' } : kind === 'label' ? { format: 'label', size, steps: stepsSent } : {};
            const r = await api.get('/admin/passports/stickers', { params: { batch: name, ...(onlyFree ? { free: 1 } : {}), ...format }, responseType: 'blob' });
            saveBlob(r.data, `ai-passport-qr-${name.replace(/[^\w-]+/g, '-')}${kind === 'xlsx' ? '.xlsx' : kind === 'label' ? '-labels.pdf' : '.pdf'}`);
        } catch (err) {
            let text = 'The file could not be downloaded.';
            try { text = JSON.parse(await err.response.data.text()).message || text; } catch { /* not JSON */ }
            setNote({ ok: false, text });
        } finally { setBusy(''); }
        return undefined;
    };

    const createBatch = async (e) => {
        e.preventDefault();
        if (!(bulkCount >= 1 && bulkCount <= max)) return setNote({ ok: false, text: `Choose between 1 and ${max} QR codes.` });
        setBusy('create'); setNote(null);
        try {
            const r = await api.post('/admin/passports/generate', { count: bulkCount, prefix, batch });
            setNote({ ok: true, text: r.data.message }); setBatch('');
            await loadBatches(); onCreated?.();
            await download(r.data.batch, 'a4');
        } catch (err) { setNote({ ok: false, text: errorOf(err, 'The QR codes could not be created.') }); }
        finally { setBusy(''); }
        return undefined;
    };

    // Chrome's own link to the printer: approved once, remembered for this site.
    const connect = async () => {
        setNote(null);
        try {
            const device = await connectPrinter();
            if (device) { setUsb(device); setNote({ ok: true, text: `${printerName(device)} is connected. Labels now print straight from Chrome.` }); }
        } catch (err) { setNote({ ok: false, text: usbErrorText(err) }); }
    };
    const forget = async () => { await forgetPrinter(usb); setUsb(null); setNote(null); };

    const printing = !!run;
    const direct = !!(usb || printer);
    const route = usb ? printerName(usb) : printer ? printer.label : 'Print window';
    // The ID on the label about to print: it moves on as each one of a run comes out.
    const upNext = next ? idAfter(next, run?.done || 0) : '';
    const lastOfRun = next && count > 1 ? idAfter(next, count - 1) : '';
    return (
        <div className="space-y-4 xl:sticky xl:top-6">
        {/* The print station: the next ID, the label coming out of the slot, one button. */}
        <section aria-labelledby="print-station-title" className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-b from-emerald-50/80 via-white to-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center justify-between gap-3">
                <h2 id="print-station-title" className="text-[11px] font-black uppercase tracking-[0.2em] text-emerald-700">Print station</h2>
                {printer !== undefined && (
                    <span className={`inline-flex min-w-0 shrink items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ${direct ? 'bg-white text-emerald-800 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}
                        title={usb ? 'Labels go straight from Chrome to this printer.' : printer ? 'Labels go straight to this printer.' : 'No label printer is connected: labels open in the print window.'}>
                        <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${direct ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]' : 'bg-amber-500'}`} /> <span className="truncate">{route}</span>
                    </span>
                )}
            </div>

            <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">{printing ? 'Printing now' : 'Next passport'}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                {upNext ? <PassportId code={upNext} quiet="text-slate-400" loud="text-slate-900" className="text-4xl leading-none tracking-tight" /> : <span className="h-9 w-40 animate-pulse rounded-lg bg-slate-100" />}
                {!printing && lastOfRun && <span className="text-xs font-semibold text-slate-500">to <PassportId code={lastOfRun} quiet="text-slate-400" loud="text-emerald-700" /></span>}
            </p>

            {/* The slot, and the label feeding out of it: it feeds again for each label of a run. */}
            <div className="mt-6">
                <div aria-hidden className="relative z-10 h-2.5 rounded-full bg-slate-200 shadow-[inset_0_1px_3px_rgba(15,23,42,0.18)] ring-1 ring-slate-300/70" />
                <div className="-mt-1.5 overflow-hidden rounded-b-2xl bg-slate-100 px-4 pb-6">
                    {sizeOk ? (
                        <div key={run ? run.done : 'idle'} className={printing ? 'animate-[label-feed_.7s_cubic-bezier(.22,1,.36,1)] motion-reduce:animate-none' : ''}>
                            <LabelPreview w={labelW} h={labelH} steps={steps} code={(upNext || `${prefix}0001`).replace(/^([A-Z]+)(\d+)$/, '$1 $2')} />
                        </div>
                    ) : <p className="mt-6 rounded-xl bg-amber-50 p-4 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">Set the label size in Label settings: 50 to 110 mm wide, 30 to 160 mm tall.</p>}
                </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
                <div className="flex items-center rounded-xl bg-white ring-1 ring-slate-200" role="group" aria-label="How many labels">
                    <button type="button" onClick={() => setCount((c) => Math.max(1, c - 1))} disabled={printing || count <= 1} aria-label="One label fewer" className="flex h-12 w-10 items-center justify-center rounded-l-xl text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-40"><Minus size={15} /></button>
                    <input type="number" min={1} max={200} value={count || ''} disabled={printing} aria-label="Number of labels" onChange={(e) => setCount(Math.min(200, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
                        className="h-12 w-12 border-x border-slate-200 bg-transparent text-center text-base font-black tabular-nums text-slate-900 outline-none focus:bg-emerald-50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                    <button type="button" onClick={() => setCount((c) => Math.min(200, c + 1))} disabled={printing || count >= 200} aria-label="One label more" className="flex h-12 w-10 items-center justify-center rounded-r-xl text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-40"><Plus size={15} /></button>
                </div>
                {printing && direct ? (
                    <button type="button" onClick={() => { stop.current = true; }} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-black text-white hover:bg-slate-800">
                        <Loader2 size={16} className="animate-spin" /> {Math.min(run.done + 1, run.total)} of {run.total} · Stop
                    </button>
                ) : (
                    <button type="button" onClick={print} disabled={printing || !count || printer === undefined} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 text-sm font-black text-white shadow-md shadow-emerald-600/25 transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 disabled:opacity-50">
                        {printing ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />} Print {count ? labels(count) : ''}
                    </button>
                )}
            </div>
            {printing && direct && (
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={run.total} aria-valuenow={run.done}>
                    <div className="h-full rounded-full bg-emerald-500 transition-all duration-300" style={{ width: `${(run.done / run.total) * 100}%` }} />
                </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Each label is a new passport, numbered in order. It joins the register once it has printed.</p>

            {printer === null && !usb && usbSupported() && (
                <button type="button" onClick={connect} disabled={printing} className="mt-3 flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white"><Usb size={15} aria-hidden /></span>
                    <span className="min-w-0">
                        <span className="block text-xs font-black text-slate-800">Connect the label printer</span>
                        <span className="block text-[11px] text-slate-500">Once, in Chrome. After that every label prints with one click.</span>
                    </span>
                </button>
            )}
            {note && (
                <p role="status" className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-semibold ring-1 ${note.ok ? 'bg-emerald-50 text-emerald-800 ring-emerald-100' : 'bg-rose-50 text-rose-700 ring-rose-100'}`}>
                    {note.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertCircle size={14} className="mt-0.5 shrink-0" />} {note.text}
                </p>
            )}
        </section>

        {/* Set up once, then left alone. */}
        <section aria-label="Label set-up and files" className="divide-y divide-slate-100 rounded-3xl bg-white px-5 shadow-sm ring-1 ring-slate-200">
                <Fold title="Label settings" hint={`${long || '?'} × ${short || '?'} mm${sideways ? ', sideways on the roll' : ''} · IDs start with ${prefix || '—'}`} open={open === 'label'} onToggle={() => setOpen((o) => (o === 'label' ? '' : 'label'))}>
                    {(usb || usbSupported()) && (
                        <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3">
                            <p className="min-w-0 text-xs text-slate-600">
                                <span className="block font-bold text-slate-700">Printer</span>
                                <span className="block truncate">{usb ? `${route}, straight from Chrome` : printer ? `${route}, on the server's computer` : 'None connected: the print window opens'}</span>
                            </p>
                            <button type="button" onClick={usb ? forget : connect} disabled={printing} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:ring-emerald-200 disabled:opacity-50">
                                <Usb size={12} aria-hidden /> {usb ? 'Disconnect' : 'Connect in Chrome'}
                            </button>
                        </div>
                    )}
                    <div>
                        <p className="mb-1.5 text-xs font-bold text-slate-600">Label size (mm)</p>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Label size in millimetres, as it is read">
                            {READ_SIZES.map((r) => {
                                const [l, sh] = r.split('x').map(Number);
                                return <button key={r} type="button" onClick={() => { place(l, sh, sideways); setOtherSize(false); }} aria-pressed={!otherSize && readSize === r} className={chip(!otherSize && readSize === r)}>{l} × {sh}</button>;
                            })}
                            <button type="button" onClick={() => setOtherSize(true)} aria-pressed={otherSize} className={chip(otherSize)}>Other</button>
                        </div>
                        {otherSize && (
                            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
                                <input type="number" aria-label="Label width in mm, across the roll" min={50} max={MAX_ACROSS} value={labelW || ''} onChange={(e) => setSize(`${Math.floor(Number(e.target.value) || 0)}x${labelH || 0}`)} className={`${field} w-20 font-bold tabular-nums`} />
                                <span aria-hidden>×</span>
                                <input type="number" aria-label="Label length in mm, along the roll" min={30} max={160} value={labelH || ''} onChange={(e) => setSize(`${labelW || 0}x${Math.floor(Number(e.target.value) || 0)}`)} className={`${field} w-20 font-bold tabular-nums`} />
                                <span>across × along the roll</span>
                            </div>
                        )}
                    </div>
                    {!otherSize && long !== short && (
                        <div>
                            <p className="mb-1.5 text-xs font-bold text-slate-600">Which side comes out of the printer first?</p>
                            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="How the label sits on the roll">
                                {[[true, `Short side (${short} mm)`], [false, `Long side (${long} mm)`]].map(([turn, text]) => (
                                    <button key={text} type="button" onClick={() => place(long, short, turn)} disabled={!turn && long > MAX_ACROSS} aria-pressed={sideways === turn}
                                        className={`rounded-lg py-2 text-xs font-bold transition-colors disabled:opacity-40 ${sideways === turn ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{text}</button>
                                ))}
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">{sideways ? 'The label is printed turned, so it still reads in landscape.' : 'Pick the short side if the print comes out cut off at both sides.'}</p>
                        </div>
                    )}
                    <div>
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                            <label htmlFor="qr-steps" className="block text-xs font-bold text-slate-600">Steps on the label</label>
                            <button type="button" role="switch" aria-checked={withSteps} aria-label="Print the steps on the label" onClick={() => setWithSteps((v) => !v)}
                                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${withSteps ? 'bg-emerald-600' : 'bg-slate-300'}`}>
                                <span aria-hidden className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${withSteps ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                            </button>
                        </div>
                        {withSteps ? (
                            <>
                                <textarea id="qr-steps" rows={4} value={stepsText} onChange={(e) => setStepsText(e.target.value)} className={`${field} text-xs leading-relaxed`} />
                                <p className="mt-1 text-[11px] text-slate-500">One per line, up to 4. Shorter lines print larger.</p>
                            </>
                        ) : <p className="text-[11px] text-slate-500">Off: the label is the QR in the middle with the passport ID under it.</p>}
                    </div>
                    <div>
                        <label htmlFor="qr-prefix" className="mb-1 block text-xs font-bold text-slate-600">ID prefix</label>
                        <input id="qr-prefix" value={prefix} maxLength={6} onChange={(e) => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className={`${field} w-28 font-mono`} />
                    </div>
                </Fold>

                <Fold title="Sheets and files" hint="A4 stickers, label PDF or Excel for a whole batch" open={open === 'bulk'} onToggle={() => setOpen((o) => (o === 'bulk' ? '' : 'bulk'))}>
                    <form onSubmit={createBatch} className="space-y-2 rounded-xl bg-slate-50 p-3">
                        <p className="text-xs font-bold text-slate-600">New batch on A4 (24 stickers a sheet)</p>
                        <div className="grid grid-cols-[5.5rem_1fr] gap-2">
                            <input type="number" min={1} max={max} value={bulkCount || ''} aria-label="How many QR codes" onChange={(e) => setBulkCount(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className={`${field} font-bold tabular-nums`} />
                            <input value={batch} maxLength={60} aria-label="Batch name (optional)" onChange={(e) => setBatch(e.target.value)} placeholder="Batch name (optional)" className={field} />
                        </div>
                        <button type="submit" disabled={!!busy || !bulkCount} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
                            {busy === 'create' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Create {bulkCount ? bulkCount.toLocaleString('en-IN') : ''} & download the A4 sheet
                        </button>
                    </form>
                    {!batches ? <div className="h-16 animate-pulse rounded-xl bg-slate-100" /> : batches.length === 0 ? (
                        <p className="text-xs text-slate-500">No batches yet.</p>
                    ) : (
                        <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                            {batches.map((b) => (
                                <li key={b.batch || '(none)'} className="rounded-xl p-3 ring-1 ring-slate-200">
                                    <p className="truncate text-sm font-bold text-slate-800">{b.batch || 'No batch name'}</p>
                                    <p className="text-[11px] text-slate-500">{b.total.toLocaleString('en-IN')} codes · {b.linked.toLocaleString('en-IN')} linked · {fmt(b.createdAt)}</p>
                                    <div className="mt-2 flex flex-wrap gap-1.5">
                                        {[['label', 'Labels PDF', Tag, `One label a page, ${long} × ${short} mm`], ['a4', 'A4 sheet', LayoutGrid, '24 stickers a sheet'], ['xlsx', 'Excel', FileSpreadsheet, 'IDs and QR links, for label software such as BarTender']].map(([kind, text, Icon, title]) => (
                                            <button key={kind} type="button" onClick={() => download(b.batch, kind)} disabled={!!busy} title={title}
                                                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:ring-emerald-200 disabled:opacity-50">
                                                {busy === `${kind}:${b.batch}` ? <Loader2 size={12} className="animate-spin" /> : <Icon size={12} />} {text}
                                            </button>
                                        ))}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Fold>
        </section>
        </div>
    );
}

const REQ_TABS = [['pending', 'Waiting'], ['approved', 'Approved'], ['rejected', 'Declined']];
function BonusRequests() {
    const [tab, setTab] = useState('pending');
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');
    const [declining, setDeclining] = useState(null);
    const [note, setNote] = useState('');
    const [flash, setFlash] = useState('');

    const load = useCallback(() => api.get('/admin/passport-requests', { params: { status: tab } })
        .then((r) => { setData(r.data); setError(''); })
        .catch((err) => setError(errorOf(err, 'Could not load the requests.'))), [tab]);
    useEffect(() => {
        load();
        // New requests come in while the page is open.
        const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000);
        return () => clearInterval(t);
    }, [load]);

    const approve = async (row) => {
        setBusy(row._id); setError(''); setFlash('');
        try {
            const r = await api.post(`/admin/passport-requests/${row._id}/approve`);
            setFlash(`${inr(r.data.reward?.amount)} credited to ${row.userId?.name || 'the student'}.`);
            load();
            window.dispatchEvent(new Event('admin-balance-requests-changed'));
        } catch (err) { setError(errorOf(err, 'The balance could not be credited.')); load(); } finally { setBusy(''); }
    };
    const decline = async (e) => {
        e.preventDefault();
        const row = declining;
        setBusy(row._id); setError(''); setFlash('');
        try {
            await api.post(`/admin/passport-requests/${row._id}/reject`, { note });
            setDeclining(null); setNote('');
            load();
            window.dispatchEvent(new Event('admin-balance-requests-changed'));
        } catch (err) { setError(errorOf(err, 'The request could not be declined.')); } finally { setBusy(''); }
    };

    const rows = data?.rows || [];
    return (
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200" aria-labelledby="bonus-requests-title">
            <div className="flex flex-wrap items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Inbox size={19} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                    <h2 id="bonus-requests-title" className="flex items-center gap-2 text-sm font-black text-slate-900">
                        Wallet-balance requests
                        {data?.pending > 0 && <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">{data.pending}</span>}
                    </h2>
                    <p className="text-xs text-slate-500">Students with a card but no AI Passport book. Approving adds {data ? inr(data.reward) : 'the balance'} to their wallet — they see it instantly.</p>
                </div>
                <div role="tablist" aria-label="Request status" className="flex rounded-xl bg-slate-100 p-1">
                    {REQ_TABS.map(([key, label]) => (
                        <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setData(null); setFlash(''); }}
                            className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition-colors ${tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{label}</button>
                    ))}
                </div>
            </div>

            {flash && <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800"><CheckCircle2 size={16} aria-hidden /> {flash}</p>}
            {error && <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700"><AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden /> {error}</p>}

            <div className="mt-4">
                {!data && !error ? (
                    <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Loading…</p>
                ) : rows.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-500">{tab === 'pending' ? 'No one is waiting. New requests show up here on their own.' : 'Nothing here yet.'}</p>
                ) : (
                    <ul className="divide-y divide-slate-100">
                        {rows.map((row) => {
                            const u = row.userId || {};
                            return (
                                <li key={row._id} className="flex flex-wrap items-center gap-3 py-3">
                                    {u.profilePicture
                                        ? <img src={u.profilePicture} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-slate-200" />
                                        : <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500"><User size={17} aria-hidden /></span>}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-bold text-slate-900">{u.name || 'Deleted student'}</p>
                                        <p className="truncate text-xs text-slate-500">
                                            <span className="font-mono">{spaced(row.cardNumber || u.cardNumber)}</span>{u.email ? <> · {u.email}</> : null}{u.phone ? <> · {u.phone}</> : null}
                                        </p>
                                        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                                            <Clock size={11} aria-hidden /> Asked {fmt(row.createdAt)}
                                            {row.decidedAt && <> · {row.status === 'approved' ? 'approved' : 'declined'} {fmt(row.decidedAt)}{row.decidedBy?.name ? ` by ${row.decidedBy.name}` : ''}</>}
                                            {row.status === 'approved' && row.amount > 0 && <> · {inr(row.amount)}</>}
                                            {row.note && <> · “{row.note}”</>}
                                        </p>
                                    </div>
                                    {row.status === 'pending' && (
                                        declining?._id === row._id ? (
                                            <form onSubmit={decline} className="flex w-full items-center gap-2 sm:w-auto">
                                                <input autoFocus value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Reason (optional)" aria-label="Reason for declining"
                                                    className="min-h-[38px] flex-1 rounded-xl border border-slate-200 px-3 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-rose-400 sm:w-52" />
                                                <button type="submit" disabled={busy === row._id} className="min-h-[38px] rounded-xl bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60">Decline</button>
                                                <button type="button" onClick={() => { setDeclining(null); setNote(''); }} className="min-h-[38px] px-2 text-xs font-semibold text-slate-500 hover:text-slate-800">Cancel</button>
                                            </form>
                                        ) : (
                                            <div className="flex items-center gap-2">
                                                <button type="button" onClick={() => { setDeclining(row); setNote(''); }} disabled={!!busy}
                                                    className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"><X size={14} aria-hidden /> Decline</button>
                                                <button type="button" onClick={() => approve(row)} disabled={!!busy}
                                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60">
                                                    {busy === row._id ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Check size={14} aria-hidden />} Approve {data ? inr(data.reward) : ''}
                                                </button>
                                            </div>
                                        )
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </section>
    );
}

export default function AIPassports() {
    const [state, setState] = useState('all');
    const [q, setQ] = useState('');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [listError, setListError] = useState('');

    const [codes, setCodes] = useState('');
    const [batch, setBatch] = useState('');
    const [adding, setAdding] = useState(false);
    const [addNote, setAddNote] = useState(null);

    const [mode, setMode] = useState('type');
    const [lookupCode, setLookupCode] = useState('');
    const [looking, setLooking] = useState(false);
    const [found, setFound] = useState(null);
    const [lookupError, setLookupError] = useState('');
    const [busyRow, setBusyRow] = useState('');

    const load = useCallback(() => {
        setListError('');
        return api.get('/admin/passports', { params: { state, q: query, page, limit: PER_PAGE } })
            .then((r) => setData(r.data))
            .catch((e) => { setListError(errorOf(e, 'Could not load the AI Passports.')); setData((d) => d || { passports: [], counts: {}, pages: 1, total: 0 }); });
    }, [state, query, page]);
    useEffect(() => { load(); }, [load]);
    // Search as you type, a moment after the last key.
    useEffect(() => { const t = setTimeout(() => { setPage(1); setQuery(q.trim()); }, 300); return () => clearTimeout(t); }, [q]);

    const pending = codes.split(/[\s,;]+/).filter(Boolean).length;
    const add = async (e) => {
        e.preventDefault();
        if (!pending) return;
        setAdding(true); setAddNote(null);
        try {
            const r = await api.post('/admin/passports', { codes, batch });
            setAddNote({ ok: true, text: r.data.message }); setCodes(''); load();
        } catch (err) { setAddNote({ ok: false, text: errorOf(err, 'The IDs could not be added.') }); }
        finally { setAdding(false); }
    };
    const fileRef = useRef(null);
    const readFile = async (file) => {
        if (!file) return;
        let text = '';
        if (/\.(xlsx|xls)$/i.test(file.name)) {
            const XLSX = await import('xlsx');
            const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
            const rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], { header: 1 });
            text = rows.map((r) => r[0]).filter((v) => v !== undefined && !/^(code|id|passport|qr)/i.test(String(v))).join('\n');
        } else {
            text = (await file.text()).split(/\r?\n/).map((l) => l.split(',')[0].trim()).filter((v) => v && !/^(code|id|passport|qr)/i.test(v)).join('\n');
        }
        setCodes((c) => [c.trim(), text].filter(Boolean).join('\n'));
        if (fileRef.current) fileRef.current.value = '';
    };

    const lastRead = useRef({ code: '', at: 0 });
    const lookup = async (raw) => {
        const v = String(raw || '').trim(); if (!v) return;
        if (lastRead.current.code === v && Date.now() - lastRead.current.at < 4000) return;
        lastRead.current = { code: v, at: Date.now() };
        setLooking(true); setLookupError(''); setFound(null);
        try { setFound((await api.post('/admin/passports/lookup', { code: v })).data); navigator.vibrate?.(50); }
        catch (err) { setLookupError(errorOf(err, 'That passport could not be checked.')); }
        finally { setLooking(false); }
    };

    const setStatus = async (p, status) => {
        if (status === 'inactive' && !window.confirm(`Withdraw ${p.code}? Students will not be able to scan it until you restore it.`)) return;
        setBusyRow(p._id);
        try { await api.post(`/admin/passports/${p._id}/status`, { status }); load(); }
        catch (err) { setListError(errorOf(err, 'Could not change that passport.')); }
        finally { setBusyRow(''); }
    };

    // Passports that have just printed: marked "New" in the register for a few seconds, so each one
    // is seen to arrive (the user: "add that to list 1 by one after printing").
    const [fresh, setFresh] = useState([]);
    const printed = (made) => {
        load();
        const ids = (made || []).map((m) => m._id);
        if (!ids.length) return;
        setState('free'); setPage(1); setQ(''); // "Not scanned": the newest are at its top
        setFresh((f) => [...f, ...ids]);
        setTimeout(() => setFresh((f) => f.filter((id) => !ids.includes(id))), 12000);
    };

    // One more label of a passport in the list (a spoiled sticker). Only while it is not scanned yet:
    // a linked passport is in a student's hands, sticker and all (2026-12-30, the user: "after linked why print ??").
    const [printingRow, setPrintingRow] = useState('');
    const reprint = async (p) => {
        setPrintingRow(p._id); setListError('');
        try { await reprintLabel(p._id); }
        catch (err) { setListError(errorOf(err, 'That label could not be printed.')); }
        finally { setPrintingRow(''); }
    };

    const counts = data?.counts || {};

    // The page's views, as tabs in its header, so the first one is only printing and the list
    // (2026-12-30, the user, of the requests box above everything: "on top why this add on that top
    // nav"; of the add-IDs and check cards under the print panel: "add it inside page nav"). ?view= opens one.
    const [params, setParams] = useSearchParams();
    const view = ['requests', 'check', 'add'].includes(params.get('view')) ? params.get('view') : 'passports';
    const [waiting, setWaiting] = useState(0); // wallet-balance requests not yet answered
    useEffect(() => {
        const count = () => api.get('/admin/passport-requests', { params: { status: 'pending' } }).then((r) => setWaiting(r.data.pending || 0)).catch(() => {});
        count();
        const t = setInterval(() => { if (document.visibilityState === 'visible') count(); }, 30000);
        window.addEventListener('admin-balance-requests-changed', count);
        return () => { clearInterval(t); window.removeEventListener('admin-balance-requests-changed', count); };
    }, []);

    return (
        <div className="space-y-6 pb-10 animate-fade-in">
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-amber-50 p-6 ring-1 ring-emerald-100 sm:p-8">
                <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 h-48 w-48 rounded-full bg-amber-200/50 blur-3xl" />
                <div className="relative flex flex-wrap items-start gap-4">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30"><BookMarked size={24} /></span>
                    <div className="min-w-0 flex-1">
                        <h1 className="text-2xl font-black text-slate-900">AI Passports</h1>
                    </div>
                    <nav aria-label="AI Passports views" className="flex max-w-full overflow-x-auto rounded-xl bg-white/80 p-1 ring-1 ring-slate-200 backdrop-blur">
                        {[['passports', 'Passports', BookMarked], ['check', 'Check a passport', ScanLine], ['add', 'Add IDs', Plus], ['requests', 'Wallet requests', Inbox]].map(([id, label, Icon]) => (
                            <button key={id} type="button" onClick={() => setParams(id === 'passports' ? {} : { view: id }, { replace: true })} aria-current={view === id ? 'page' : undefined}
                                className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors ${view === id ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}>
                                <Icon size={14} aria-hidden /> {label}
                                {id === 'requests' && waiting > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${view === id ? 'bg-white text-emerald-700' : 'bg-amber-500 text-white'}`} aria-label={`${waiting} waiting`}>{waiting}</span>}
                            </button>
                        ))}
                    </nav>
                </div>
                <dl className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[['Not scanned', counts.free, 'text-slate-900'], ['Linked to a card', counts.linked, 'text-emerald-700'], ['Rewards paid', counts.rewarded, 'text-amber-700'], ['Withdrawn', counts.inactive, 'text-rose-700']].map(([label, n, tone]) => (
                        <div key={label} className="rounded-2xl bg-white/80 p-4 ring-1 ring-slate-200 backdrop-blur">
                            <dt className="text-xs font-bold text-slate-500">{label}</dt>
                            <dd className={`mt-1 text-2xl font-black tabular-nums ${tone}`}>{data ? (n || 0).toLocaleString('en-IN') : '…'}</dd>
                        </div>
                    ))}
                </dl>
            </div>

            {view === 'requests' ? <BonusRequests /> : view === 'check' ? (
                <div className="mx-auto max-w-xl">
                    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Link2 size={16} className="text-emerald-600" /> Check a passport</h2>
                        <p className="mt-1 text-xs text-slate-500">See which card and student a book belongs to.</p>
                        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                            {[['camera', 'Scan', ScanLine], ['type', 'Type ID', Keyboard]].map(([id, label, Icon]) => (
                                <button key={id} type="button" onClick={() => setMode(id)} aria-pressed={mode === id}
                                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all ${mode === id ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'}`}>
                                    <Icon size={14} /> {label}
                                </button>
                            ))}
                        </div>
                        <div className="mt-4">
                            {mode === 'camera' ? <Scanner onRead={lookup} /> : (
                                <form onSubmit={(e) => { e.preventDefault(); lastRead.current = { code: '', at: 0 }; lookup(lookupCode); }} className="flex gap-2">
                                    <input value={lookupCode} onChange={(e) => setLookupCode(e.target.value)} placeholder="Passport ID" aria-label="Passport ID"
                                        className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100" />
                                    <button type="submit" disabled={looking || !lookupCode.trim()} className="rounded-xl bg-slate-900 px-4 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50">Check</button>
                                </form>
                            )}
                        </div>
                        {looking && <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><Loader2 size={15} className="animate-spin" /> Checking…</p>}
                        {lookupError && <p role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {lookupError}</p>}
                        {found && <LookupResult p={found} />}
                    </section>
                </div>
            ) : view === 'add' ? (
                <div className="mx-auto max-w-xl">
                    <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                        <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Plus size={16} className="text-emerald-600" /> Already printed? Add their IDs</h2>
                        <p className="mt-1 text-xs text-slate-500">For stickers printed somewhere else. Labels printed here are added by themselves.</p>
                        <form onSubmit={add} className="mt-3 space-y-3">
                            <div>
                                <label htmlFor="passport-codes" className="sr-only">Passport IDs</label>
                                <textarea id="passport-codes" rows={6} value={codes} onChange={(e) => setCodes(e.target.value)} placeholder={'One ID per line, or separated by commas\nAIP000001\nAIP000002'}
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100" />
                                <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                                    <span>{pending ? `${pending.toLocaleString('en-IN')} ID${pending === 1 ? '' : 's'}` : 'Paste the IDs printed under the QR stickers'}</span>
                                    <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"><Upload size={12} /> From file</button>
                                    <input ref={fileRef} type="file" accept=".csv,.txt,.xlsx,.xls" className="hidden" onChange={(e) => readFile(e.target.files?.[0])} />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="passport-batch" className="mb-1 block text-xs font-bold text-slate-600">Batch label (optional)</label>
                                <input id="passport-batch" value={batch} maxLength={60} onChange={(e) => setBatch(e.target.value)} placeholder="e.g. Print run Nov 2026"
                                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100" />
                            </div>
                            <button type="submit" disabled={adding || !pending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50">
                                {adding && <Loader2 size={16} className="animate-spin" />} Add {pending ? pending.toLocaleString('en-IN') : ''} ID{pending === 1 ? '' : 's'}
                            </button>
                        </form>
                        {addNote && (
                            <p role="status" className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-sm font-semibold ${addNote.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
                                {addNote.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> : <AlertCircle size={16} className="mt-0.5 shrink-0" />} {addNote.text}
                            </p>
                        )}
                    </section>
                </div>
            ) : (
            <div className="grid items-start gap-6 xl:grid-cols-[23rem_minmax(0,1fr)]">
                <QrGenerator onCreated={printed} />

                {/* The register: every passport, a row each. */}
                <section aria-labelledby="register-title" className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200">
                    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 pt-5 sm:px-6">
                        <div>
                            <h2 id="register-title" className="text-lg font-black tracking-tight text-slate-900">Passport register</h2>
                            <p className="text-xs text-slate-500">{data ? `${data.total.toLocaleString('en-IN')} ${query ? 'found' : state === 'all' ? 'in all' : 'in this view'}` : 'Loading…'}</p>
                        </div>
                        <div className="relative w-full sm:w-72">
                            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
                            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ID, card, student or batch" aria-label="Search passports"
                                className="w-full rounded-xl bg-slate-50 py-2.5 pr-9 pl-9 text-sm outline-none ring-1 ring-slate-200 transition-shadow placeholder:text-slate-400 focus:bg-white focus:ring-2 focus:ring-emerald-400" />
                            {q && <button type="button" onClick={() => setQ('')} aria-label="Clear the search" className="absolute top-1/2 right-2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700"><X size={13} /></button>}
                        </div>
                    </div>
                    <div role="tablist" aria-label="Filter passports" className="mt-4 flex gap-6 overflow-x-auto border-b border-slate-200 px-5 sm:px-6">
                        {TABS.map(([id, label]) => {
                            const n = id === 'all' ? (counts.free || 0) + (counts.linked || 0) + (counts.inactive || 0) : counts[id];
                            return (
                                <button key={id} role="tab" type="button" aria-selected={state === id} onClick={() => { setState(id); setPage(1); }}
                                    className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 pb-3 text-sm font-bold transition-colors ${state === id ? 'border-emerald-600 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                                    {label}
                                    {data && <span className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${state === id ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{(n || 0).toLocaleString('en-IN')}</span>}
                                </button>
                            );
                        })}
                    </div>
                    {listError && <p role="alert" className="mx-5 mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700 sm:mx-6"><AlertCircle size={16} className="mt-0.5 shrink-0" /> {listError}</p>}

                    {!data ? (
                        <div className="space-y-3 p-5 sm:p-6" aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="h-10 animate-pulse rounded-xl bg-slate-100" />)}</div>
                    ) : data.passports.length === 0 ? (
                        <div className="px-5 py-16 text-center">
                            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><BookMarked size={22} /></span>
                            <p className="mt-3 text-sm font-bold text-slate-700">{query ? 'No passport matches that search' : state === 'all' ? 'No passports yet' : 'Nothing here'}</p>
                            <p className="mt-1 text-xs text-slate-500">{query ? 'Try the ID, a card number or a student name.' : state === 'all' ? 'Print the first label at the print station.' : 'Passports in this state will show here.'}</p>
                        </div>
                    ) : (
                        <>
                            <div aria-hidden className={`hidden gap-x-4 border-b border-slate-100 px-6 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 md:grid ${ROW}`}>
                                <span>Passport</span><span>Status</span><span>Date</span><span />
                            </div>
                            <ul>
                                {data.passports.map((p) => {
                                    const isNew = fresh.includes(p._id);
                                    return (
                                        <li key={p._id} className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-slate-100 px-5 py-3 transition-colors last:border-b-0 sm:px-6 ${ROW} ${isNew ? 'bg-emerald-50/70' : 'hover:bg-slate-50/80'}`}>
                                            {isNew && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-emerald-500" />}
                                            <p className="flex items-center gap-2">
                                                <PassportId code={p.code} quiet="text-slate-400" loud="text-slate-900" className="text-[15px] tracking-tight" />
                                                {isNew && <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">New</span>}
                                            </p>
                                            <div className="order-3 col-span-2 min-w-0 md:order-none md:col-span-1">
                                                {p.status === 'linked' ? (
                                                    <>
                                                        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                                                            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                                                            <span className={`truncate font-bold ${p.student ? 'text-slate-900' : 'text-slate-500'}`}>{p.student ? p.student.name : 'No account yet'}</span>
                                                            {p.rewardedAt && <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-bold text-amber-800"><Gift size={11} aria-hidden /> {inr(p.rewardAmount)}</span>}
                                                        </p>
                                                        <p className="mt-0.5 truncate pl-4 text-xs text-slate-500">Linked · card <span className="font-mono">{spaced(p.cardNumber)}</span></p>
                                                    </>
                                                ) : (
                                                    <>
                                                        <p className="flex items-center gap-2 text-sm">
                                                            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${p.status === 'free' ? 'bg-slate-300' : 'bg-rose-500'}`} />
                                                            <span className={`font-semibold ${p.status === 'free' ? 'text-slate-700' : 'text-rose-700'}`}>{STATE[p.status][0]}</span>
                                                        </p>
                                                        {p.batch && <p className="mt-0.5 truncate pl-4 text-xs text-slate-500">{p.batch}</p>}
                                                    </>
                                                )}
                                            </div>
                                            <p className="order-4 col-span-2 pl-4 text-xs tabular-nums text-slate-500 md:order-none md:col-span-1 md:pl-0">{fmt(p.status === 'linked' ? p.linkedAt : p.createdAt)}</p>
                                            <div className="flex items-center justify-end gap-1">
                                                {p.status === 'free' && (
                                                    <button type="button" disabled={!!printingRow} onClick={() => reprint(p)} aria-label={`Print the label of ${p.code} again`} title="Print this label again"
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-40">
                                                        {printingRow === p._id ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
                                                    </button>
                                                )}
                                                {p.status === 'free' && (
                                                    <button type="button" disabled={busyRow === p._id} onClick={() => setStatus(p, 'inactive')} aria-label={`Withdraw ${p.code}`} title="Withdraw: students cannot scan it"
                                                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-40">
                                                        {busyRow === p._id ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />}
                                                    </button>
                                                )}
                                                {p.status === 'inactive' && (
                                                    <button type="button" disabled={busyRow === p._id} onClick={() => setStatus(p, 'free')}
                                                        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-emerald-500 disabled:opacity-40">
                                                        {busyRow === p._id ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Restore
                                                    </button>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        </>
                    )}

                    {data && data.total > 0 && (
                        <nav aria-label="Passport pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-4 sm:px-6">
                            <p className="text-xs tabular-nums text-slate-500">
                                {((data.page - 1) * PER_PAGE + 1).toLocaleString('en-IN')}–{Math.min(data.page * PER_PAGE, data.total).toLocaleString('en-IN')} of {data.total.toLocaleString('en-IN')}
                            </p>
                            {data.pages > 1 && (
                                <div className="flex items-center gap-1">
                                    <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page <= 1} aria-label="Previous page" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft size={16} /></button>
                                    {pageList(data.page, data.pages).map((n, i) => (n === null
                                        ? <span key={`gap-${i}`} aria-hidden className="px-1 text-xs text-slate-400">…</span>
                                        : (
                                            <button key={n} type="button" onClick={() => setPage(n)} aria-label={`Page ${n}`} aria-current={n === data.page ? 'page' : undefined}
                                                className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums transition-colors ${n === data.page ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{n}</button>
                                        )))}
                                    <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= data.pages} aria-label="Next page" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"><ChevronRight size={16} /></button>
                                </div>
                            )}
                        </nav>
                    )}
                </section>
            </div>
            )}
        </div>
    );
}
