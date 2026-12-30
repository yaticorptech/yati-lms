// The label printer plugged into the computer this server runs on (a TVS LP 46 Neo), through the system print queue
// (CUPS: lp, lpstat, cancel). The Orders page draws an order's address label as a black-and-white picture and sends it
// here; it goes to the queue as a one-page PDF the size of the label. Only where the server and the printer share a
// computer: a hosted server has no queue, findPrinter() answers null, and the page prints from the browser instead.
// LABEL_PRINTER in .env names the queue; without it, the first queue that looks like a label printer is used.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const run = (cmd, args, timeout = 8000) =>
  new Promise((resolve) => {
    execFile(cmd, args, { timeout }, (error, stdout, stderr) => resolve({ ok: !error, out: String(stdout || ''), err: String(stderr || error?.message || '') }));
  });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (message, status = 502) => Object.assign(new Error(message), { status });

const LOOKS_LIKE = /tvs|lp[ _-]?4[56]|snbc|label|zebra|thermal/i;
// → { name, label } of the label printer's queue, or null when this computer has none
export async function findPrinter() {
  const { ok, out } = await run('lpstat', ['-v']);
  if (!ok) return null;
  const queues = out
    .split('\n')
    .map((l) => /^device for (.+?):\s*(.+)$/.exec(l.trim()))
    .filter(Boolean)
    .map((m) => ({ name: m[1], device: m[2] }));
  const wanted = String(process.env.LABEL_PRINTER || '').trim();
  const q = wanted ? queues.find((x) => x.name === wanted) : queues.find((x) => LOOKS_LIKE.test(`${x.name} ${x.device}`));
  return q ? { name: q.name, label: q.name.replace(/_/g, ' '), device: q.device } : null;
}

// Whether a USB printer's cable is in and it is switched on: true, false, or null when that cannot be told (the
// queue is not a USB one, or this computer will not list its USB printers). Asked of the print system, which lists
// the printers on USB right now; the port a printer is on (?location=) may change, so it is left out of the match.
export async function printerOnline(printer) {
  if (!/^usb:\/\//i.test(printer?.device || '')) return null;
  const { ok, out } = await run('lpinfo', ['--include-schemes', 'usb', '-v'], 6000);
  if (!ok) return null;
  const plain = (uri) => uri.split('?')[0];
  return out.split('\n').some((l) => plain(l.trim().replace(/^\S+\s+/, '')) === plain(printer.device));
}

// A one-page PDF, w x h mm, filled by the picture: pw x ph dots, a bit a dot (1 = black), each row padded to a byte.
export function labelPdf({ w, h, pw, ph, bits }) {
  const pt = (mm) => ((mm * 72) / 25.4).toFixed(3);
  const image = zlib.deflateSync(bits);
  const draw = Buffer.from(`q ${pt(w)} 0 0 ${pt(h)} 0 0 cm /Im0 Do Q`);
  const objects = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pt(w)} ${pt(h)}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`],
    [`<< /Type /XObject /Subtype /Image /Width ${pw} /Height ${ph} /ColorSpace /DeviceGray /BitsPerComponent 1 /Decode [1 0] /Interpolate false /Filter /FlateDecode /Length ${image.length} >>`, image],
    [`<< /Length ${draw.length} >>`, draw],
  ];
  const parts = [Buffer.from('%PDF-1.4\n')];
  const at = [];
  let size = parts[0].length;
  const add = (b) => {
    parts.push(b);
    size += b.length;
  };
  objects.forEach(([dict, stream], i) => {
    at.push(size);
    add(Buffer.from(`${i + 1} 0 obj\n${dict}\n`));
    if (stream) {
      add(Buffer.from('stream\n'));
      add(stream);
      add(Buffer.from('\nendstream\n'));
    }
    add(Buffer.from('endobj\n'));
  });
  const xref = size;
  add(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(parts);
}

// Print one label and wait until the printer has taken it. A job still waiting after a while (the printer is off,
// unplugged or paused) is taken back, so nothing prints later by surprise.
export async function printLabel(label, title = 'Order label', copies = 1) {
  const printer = await findPrinter();
  if (!printer) throw fail('No label printer is set up on this computer.', 409);
  // unplugged or switched off: said at once, in place of a job that waits and is then taken back
  if ((await printerOnline(printer)) === false) throw fail(`${printer.label} is not connected. Plug in its USB cable and switch it on, then try again.`, 503);
  const file = path.join(os.tmpdir(), `x3-label-${crypto.randomBytes(6).toString('hex')}.pdf`);
  await fs.writeFile(file, labelPdf(label));
  let sent;
  try {
    sent = await run('lp', ['-d', printer.name, '-o', `media=Custom.${label.w}x${label.h}mm`, '-n', String(copies), '-t', title.replace(/[^\w .-]/g, ' ').slice(0, 60), file], 15000);
  } finally {
    fs.unlink(file).catch(() => {});
  }
  const id = /request id is (\S+)/.exec(sent.out)?.[1];
  if (!sent.ok || !id) throw fail(`${printer.label} did not accept the label. Check it is switched on and connected.`);
  const waitUntil = Date.now() + 15000 + (copies - 1) * 3000;
  while (Date.now() < waitUntil) {
    await sleep(500);
    const { ok, out } = await run('lpstat', ['-o', printer.name]);
    if (ok && !out.split('\n').some((l) => l.startsWith(`${id} `))) return { printer: printer.label, job: id };
  }
  await run('cancel', [id]);
  throw fail(`${printer.label} did not print the label. Check it is switched on, connected and has labels, then try again.`);
}
