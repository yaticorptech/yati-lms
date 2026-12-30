/**
 * The label printer plugged into the computer this server runs on (a TVS LP 46
 * Neo), through the system print queue (CUPS: lp, lpstat, cancel). A label is
 * sent as a PDF the size of the label; the queue's driver does the rest.
 *
 * Only where the server and the printer share a computer: on a hosted server
 * there is no queue, find() answers null, and the admin page prints through
 * the browser instead (pages/AIPassports.jsx).
 * LABEL_PRINTER in .env names the queue; without it, the first queue that
 * looks like a label printer is used.
 */
const { execFile } = require('child_process');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const run = (cmd, args, timeout = 8000) => new Promise((resolve) => {
    execFile(cmd, args, { timeout }, (error, stdout, stderr) => resolve({ ok: !error, out: String(stdout || ''), err: String(stderr || error?.message || '') }));
});
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

const LOOKS_LIKE = /tvs|lp[ _-]?4[56]|snbc|label|zebra|thermal/i;
/** { name, label } of the label printer's queue, or null when this computer has none. */
const find = async () => {
    const { ok, out } = await run('lpstat', ['-v']);
    if (!ok) return null;
    const queues = out.split('\n').map((l) => /^device for (.+?):\s*(.+)$/.exec(l.trim())).filter(Boolean).map((m) => ({ name: m[1], device: decodeURIComponent(m[2]) }));
    const wanted = String(process.env.LABEL_PRINTER || '').trim();
    const q = wanted ? queues.find((x) => x.name === wanted) : queues.find((x) => LOOKS_LIKE.test(`${x.name} ${x.device}`));
    return q ? { name: q.name, label: q.name.replace(/_/g, ' ') } : null;
};

const fail = (message, status = 502) => Object.assign(new Error(message), { status });

/**
 * Print one PDF (a label a page, each w x h mm) and wait until the printer has
 * taken it. A job that is still waiting after a while (the printer is off,
 * unplugged or paused) is taken back, so nothing prints later by surprise.
 */
const print = async (pdf, { w, h, title = 'AI Passport label', pages = 1 }) => {
    const printer = await find();
    if (!printer) throw fail('No label printer is set up on this computer.', 409);
    const file = path.join(os.tmpdir(), `aip-label-${crypto.randomBytes(6).toString('hex')}.pdf`);
    await fs.writeFile(file, pdf);
    let sent;
    try { sent = await run('lp', ['-d', printer.name, '-o', `media=Custom.${w}x${h}mm`, '-t', title.replace(/[^\w .-]/g, ' ').slice(0, 60), file], 15000); }
    finally { fs.unlink(file).catch(() => {}); }
    const id = /request id is (\S+)/.exec(sent.out)?.[1];
    if (!sent.ok || !id) throw fail(`${printer.label} did not accept the label. Check it is switched on and connected.`);

    const waitUntil = Date.now() + 12000 + pages * 3000;
    while (Date.now() < waitUntil) {
        await sleep(500);
        const { ok, out } = await run('lpstat', ['-o', printer.name]);
        if (ok && !out.split('\n').some((l) => l.startsWith(`${id} `))) return { printer: printer.label, job: id };
    }
    await run('cancel', [id]);
    throw fail(`${printer.label} did not print the label. Check it is switched on, connected and has labels, then try again.`);
};

module.exports = { find, print };
