/**
 * Announcements in the organization dashboard (2026-12-22, the user: the same announcement page for the
 * organization as the HOD's and teachers'). Made from the teacher dashboard's page
 * (yaticorp-lms-student/src/teacher/pages/Department.jsx, the Announcements block): keep the two in step.
 * The notice carries the organization's own name and logo (GET /organizations/me).
 * Server: /api/organizations/me/campus/announcements (src/campus/orgAdmin.js).
 */
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, ClipboardCheck, Copy, CalendarDays, Megaphone, Pin, PinOff, Trash2, Plus, Send, Download, Users, GraduationCap, Paperclip } from 'lucide-react';
import api, { CAMPUS, errorOf } from '../api';
import { useCampus } from '../context';
import { PageHead } from '../ui';
import { useAuth } from '../../context/AuthContext';

// The teacher dashboard's look, so the page matches it.
const inputClass = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20';
const selectClass = inputClass.replace('block ', '');
const btn = {
    primary: 'inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2',
    ghost: 'inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50'
};
// eslint-disable-next-line no-unused-vars
const Select = ({ tone, children, ...rest }) => <select {...rest}>{children}</select>;
const Card = ({ className = '', children, ...rest }) => <section className={`rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] sm:p-5 ${className}`} {...rest}>{children}</section>;
const EmptyState = ({ icon: Icon, title, children }) => (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
        {Icon && <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700"><Icon size={22} aria-hidden="true" /></span>}
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        {children && <p className="mt-1 max-w-md text-sm text-slate-500">{children}</p>}
    </div>
);
const Loading = ({ label = 'Loading…' }) => <div className="flex items-center justify-center gap-2 py-16 text-sm font-semibold text-slate-500" role="status"><Loader2 size={18} className="animate-spin text-emerald-600" aria-hidden="true" /> {label}</div>;
const ErrorNote = ({ children, onRetry }) => (children ? (
    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
        <AlertCircle size={16} className="shrink-0" aria-hidden="true" /> <span className="min-w-0 flex-1">{children}</span>
        {onRetry && <button type="button" onClick={onRetry} className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100">Try again</button>}
    </div>
) : null);
const OkNote = ({ children }) => (children ? <div role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800"><CheckCircle2 size={16} className="shrink-0" aria-hidden="true" /> {children}</div> : null);
const messageOf = errorOf;
const fmtAgo = (d) => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }); };
const downloadBlob = async (blob, fileName) => {
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = fileName; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const pad = (n) => String(n).padStart(2, '0');
const useTeacherGet = (path, params) => {
    const [state, setState] = useState({ data: null, error: '', loading: true });
    const [tick, setTick] = useState(0);
    const key = JSON.stringify(params || {});
    useEffect(() => {
        let live = true;
        api.get(path, { params }).then((r) => { if (live) setState({ data: r.data, error: '', loading: false }); })
            .catch((err) => { if (live) setState({ data: null, error: errorOf(err, 'Could not load this.'), loading: false }); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [path, key, tick]);
    return { ...state, reload: () => setTick((t) => t + 1) };
};

/* ── Announcements ──────────────────────────────────────────────────────── */
// WhatsApp's own mark — the speech-bubble ring, its tail and the handset (the handset as drawn in
// influencer/landing/socialIcons.js) — in the button's colour.
const WA_HANDSET = 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z';
const WhatsAppMark = ({ size = 16 }) => (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
        <circle cx="12.6" cy="11.4" r="8.7" fill="none" stroke="currentColor" strokeWidth="2" />
        <path d="M3 21.6l1.7-5.3 3.6 3.6z" fill="currentColor" />
        <path d={WA_HANDSET} fill="currentColor" transform="translate(12.6 11.4) scale(0.42) translate(-12 -12)" />
    </svg>
);

// ── Announcements (redesigned 2026-12-22) ───────────────────────────────────
// One row on top to narrow and search what was posted; under it the composer: whom it is for, then a ready kind
// of notice whose few details (subject, date dd/mm/yyyy, time hh:mm AM/PM…) write a proper, formal notice — or a
// notice written freely — beside a live preview laid out as the printed notice. Each notice is posted, downloaded
// as a PDF on the college's letterhead (logo, name, date, the head's name), or sent to a WhatsApp group.
const isoDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dmy = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
const dmyOf = (when) => dmy(isoDay(new Date(when || Date.now())));
const weekday = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }) : '');
const on = (iso) => (iso ? `${weekday(iso)}, ${dmy(iso)}` : '__/__/____');
// A test timetable's finished rows (a date and a subject), in order of day.
const rowsOf = (rows) => (rows || []).filter((r) => r.date && String(r.subject || '').trim()).map((r) => ({ date: r.date, time: r.time || '', subject: String(r.subject).trim() })).sort((a, b) => a.date.localeCompare(b.date));
const blank = (v) => (String(v || '').trim() || '____');
// Whom it is for, as a sentence names them.
const whoOf = (a) => {
    const cls = [Number(a.semester) ? `Semester ${a.semester}` : '', a.section ? `Section ${a.section}` : ''].filter(Boolean).join(', ');
    if (a.toStudents && a.toTeachers) return cls ? `all students of ${cls} and the teachers of the department` : 'all students and teachers of the department';
    if (a.toTeachers) return 'all teachers of the department';
    return cls ? `all students of ${cls}` : 'all students of the department';
};
const audienceOf = (a) => `${[a.toStudents && 'Students', a.toTeachers && 'Teachers'].filter(Boolean).join(' & ')}${a.toStudents ? ` · ${Number(a.semester) ? `Semester ${a.semester}` : 'All semesters'}${a.section ? ` · Section ${a.section}` : ''}` : ''}`;
// The kinds of notice: the details each asks for ([key, label, type, placeholder, optional]) and the notice they write.
// The wording is the college's own (2026-12-22, the user's templates). `w`: whom it is for, with the comma that
// follows "Semester 1, Section A"; `d`: a day, with the comma after its date.
const KINDS = [
    ['general', 'General', [], null],
    ['test', 'Internal test', [['subject', 'Subject', 'text', 'Python'], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['portion', 'Syllabus', 'text', 'Chapter 1 to Chapter 4'], ['rows', 'Timetable', 'rows', '', true]],
        (v, w, d) => ({ title: `Internal Test – ${blank(v.subject)}`, body: `This is to inform ${w} that the internal test for ${blank(v.subject)} will be conducted on ${d(v.date)} at ${blank(v.time)}.\n\nThe test will cover the following topics: ${blank(v.portion)}.${rowsOf(v.rows).length ? '\n\nThe test timetable is given below.' : ''}\n\nAll students are requested to be seated at least 10 minutes before the commencement of the test and must carry their college ID cards.` })],
    ['assignment', 'Assignment', [['subject', 'Subject', 'text', 'Data Structures'], ['topic', 'Topic', 'text', 'Linked lists'], ['date', 'Last date', 'date'], ['time', 'By (time)', 'time', '', true], ['submitTo', 'Submit to', 'text', 'the subject teacher', true]],
        (v, w, d) => ({ title: `Assignment Submission – ${blank(v.subject)}`, body: `This is to inform ${w} that the assignment on "${blank(v.topic)}" for ${blank(v.subject)} must be submitted${v.submitTo ? ` to ${v.submitTo}` : ''} on or before ${v.time ? `${d(v.date)} by ${v.time}` : on(v.date)}.\n\nLate submissions will not be accepted.` })],
    ['holiday', 'Holiday', [['occasion', 'Occasion', 'text', 'Christmas'], ['date', 'From', 'date'], ['dateTo', 'To', 'date', '', true], ['resume', 'Classes resume on', 'date', '', true]],
        (v, w, d) => ({ title: `Holiday Notice – ${blank(v.occasion)}`, body: `This is to inform ${w} that the college will remain closed ${v.dateTo && v.dateTo !== v.date ? `from ${d(v.date)} to ${d(v.dateTo)}` : `on ${d(v.date)}`} on account of ${blank(v.occasion)}.${v.resume ? `\n\nRegular classes will resume on ${on(v.resume)}.` : ''}\n\nAll students are requested to take note of the holiday schedule.` })],
    ['event', 'Meeting / event', [['event', 'Event', 'text', 'Parent–Teacher Meeting'], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['venue', 'Venue', 'text', 'Seminar hall'], ['note', 'Instructions', 'text', 'Parents are requested to attend', true]],
        (v, w, d) => ({ title: blank(v.event), body: `This is to inform ${w} that ${blank(v.event)} will be held on ${d(v.date)} at ${blank(v.time)} in ${blank(v.venue)}.${v.note ? `\n\n${v.note.trim().replace(/\.?$/, '.')}` : ''}\n\nAll concerned students are requested to attend the event on time.` })],
    ['change', 'Class rescheduled', [['subject', 'Subject', 'text', 'Java'], ['was', 'Was on', 'date'], ['date', 'Now on', 'date'], ['time', 'Time', 'time'], ['venue', 'Venue', 'text', 'Lab 2', true]],
        (v, w, d) => ({ title: `Class Rescheduled – ${blank(v.subject)}`, body: `This is to inform ${w} that the ${blank(v.subject)} class originally scheduled for ${d(v.was)} has been rescheduled to ${d(v.date)} at ${blank(v.time)}${v.venue ? ` in ${v.venue}` : ''}.\n\nStudents are requested to take note of the revised schedule and make the necessary arrangements.` })],
    ['fees', 'Fees', [['fee', 'Fee type', 'text', 'Semester fee'], ['amount', 'Amount (₹)', 'text', '25,000', true], ['date', 'Last date', 'date'], ['payAt', 'Pay at', 'text', 'the college office', true], ['late', 'Late fee (₹)', 'text', '500', true]],
        (v, w, d) => ({ title: `Fee Payment Reminder – ${blank(v.fee)}`, body: `This is to inform ${w} that the ${blank(v.fee)}${v.amount ? ` of ₹${v.amount}` : ''} must be paid on or before ${v.payAt ? `${d(v.date)} at ${v.payAt}` : on(v.date)}.${v.late ? `\n\nA late fee of ₹${v.late} will be charged for payments made after the specified deadline.` : ''}\n\nStudents who have already paid the fee are requested to disregard this notice.` })],
];
const PRIORITY = { normal: ['Normal', 'bg-slate-100 text-slate-600'], important: ['Important', 'bg-amber-100 text-amber-800'], urgent: ['Urgent', 'bg-rose-100 text-rose-700'] };

// Time as hh:mm AM/PM: the hour and minute typed into one box (the colon puts itself in), AM or PM chosen beside
// it. Only a whole, real time (1–12 : 00–59) goes into the notice.
// A test timetable inside a notice: the same columns on a phone as on a desktop.
const NoticeRows = ({ rows, className = 'mt-3' }) => {
    const list = rowsOf(rows);
    if (!list.length) return null;
    return (
        <div className={`overflow-x-auto ${className}`}>
            <table className="w-full min-w-[22rem] border-collapse text-left text-xs">
                <thead><tr className="bg-emerald-700 text-white">{['Sl. No.', 'Date', 'Day', 'Time', 'Subject'].map((h) => <th key={h} className="border border-emerald-700 px-2 py-1.5 font-semibold">{h}</th>)}</tr></thead>
                <tbody>{list.map((r, i) => <tr key={`${r.date}-${r.subject}-${i}`} className="text-slate-700">{[i + 1, dmy(r.date), weekday(r.date), r.time || '—', r.subject].map((c, j) => <td key={j} className="border border-slate-200 px-2 py-1.5">{c}</td>)}</tr>)}</tbody>
            </table>
        </div>
    );
};
const TimePick = ({ id, value, onChange }) => {
    const [given = '', givenAp = 'AM'] = String(value || '').split(' ');
    const [text, setText] = useState(given);
    const [ap, setAp] = useState(givenAp);
    const whole = (t) => /^(0?[1-9]|1[0-2]):[0-5]\d$/.test(t);
    const send = (t, half) => onChange(whole(t) ? `${t.padStart(5, '0')} ${half}` : '');
    const type = (raw) => {
        const d = raw.replace(/\D/g, '').slice(0, 4);
        const t = d.length > 2 ? `${d.slice(0, 2)}:${d.slice(2)}` : raw.endsWith(':') && d ? `${d}:` : d;
        setText(t); send(t, ap);
    };
    return (
        <div className="grid grid-cols-[1fr_5.5rem] gap-1.5">
            <input id={id} value={text} onChange={(e) => type(e.target.value)} inputMode="numeric" placeholder="hh:mm" maxLength={5} aria-invalid={Boolean(text) && !whole(text)} className={`${inputClass} tabular-nums ${text && !whole(text) ? '!border-amber-500' : ''}`} />
            <Select tone="emerald" aria-label="AM or PM" value={ap} onChange={(e) => { setAp(e.target.value); send(text, e.target.value); }} className={`${selectClass} w-full`}><option value="AM">AM</option><option value="PM">PM</option></Select>
        </div>
    );
};

// The college logo as PNG for the PDF (any picture the browser can show), or nothing if it cannot be read.
const logoPng = (src, most = 600) => new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
        try {
            const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve({ data: c.toDataURL('image/png'), w: c.width, h: c.height });
        } catch { resolve(null); }
    };
    img.onerror = () => resolve(null);
    img.src = src;
});

// The notice as an A4 PDF on the college's letterhead.
const noticePdf = async (given) => {
    // The PDF's built-in font has no ₹: written as Rs. there.
    const n = { ...given, title: given.title.replace(/₹\s?/g, 'Rs. '), body: String(given.body || '').replace(/₹\s?/g, 'Rs. ') };
    const [{ jsPDF }, { saveBlob }, logo] = await Promise.all([import('jspdf'), Promise.resolve({ saveBlob: downloadBlob }), logoPng(n.logo)]);
    const rows = rowsOf(n.rows);
    const autoTable = rows.length ? (await import('jspdf-autotable')).default : null;
    const sheet = n.fileUrl && !/\.pdf$/i.test(n.fileUrl) ? await logoPng(n.fileUrl, 1600) : null;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(); const H = doc.internal.pageSize.getHeight(); const M = 56;
    const GREEN = [4, 120, 87]; const INK = [15, 23, 42]; const GREY = [100, 116, 139];
    // A double black border round every page, like a printed letterhead.
    const frame = () => { doc.setDrawColor(...INK); doc.setLineWidth(1.4); doc.rect(22, 22, W - 44, H - 44); doc.setLineWidth(0.5); doc.rect(27, 27, W - 54, H - 54); };
    frame();
    let y = 44;
    if (logo) { const h = 56; const w = Math.min(160, (logo.w / logo.h) * h); doc.addImage(logo.data, 'PNG', (W - w) / 2, y, w, h); y += h + 14; }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.setTextColor(...INK);
    doc.splitTextToSize(n.college || 'College', W - 2 * M).forEach((l) => { doc.text(l, W / 2, y + 12, { align: 'center' }); y += 20; });
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(...INK);
    doc.text(`Department of ${n.dept}`, W / 2, y + 8, { align: 'center' }); y += 22;
    doc.setDrawColor(...GREEN); doc.setLineWidth(1.6); doc.line(M, y, W - M, y); doc.setLineWidth(0.5); doc.line(M, y + 3.5, W - M, y + 3.5); y += 28;
    doc.setFontSize(10.5); doc.setTextColor(...INK);
    if (n.priority && n.priority !== 'normal') { doc.setFont('helvetica', 'bold'); doc.setTextColor(...(n.priority === 'urgent' ? [190, 18, 60] : [180, 83, 9])); doc.text(n.priority.toUpperCase(), M, y); doc.setTextColor(...INK); }
    doc.setFont('helvetica', 'normal'); doc.text(`Date: ${n.date}`, W - M, y, { align: 'right' }); y += 30;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...GREEN);
    doc.text('NOTICE', W / 2, y, { align: 'center' }); const nw = doc.getTextWidth('NOTICE'); doc.setLineWidth(0.8); doc.line(W / 2 - nw / 2, y + 3, W / 2 + nw / 2, y + 3); y += 28;
    doc.setFontSize(12.5); doc.setTextColor(...INK);
    doc.splitTextToSize(n.title, W - 2 * M).forEach((l) => { doc.text(l, W / 2, y, { align: 'center' }); y += 17; });
    y += 10;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5);
    const page = () => { if (y > H - 110) { doc.addPage(); frame(); y = 64; } };
    for (const para of String(n.body || '').split('\n')) {
        if (!para.trim()) { y += 8; continue; }
        doc.splitTextToSize(para, W - 2 * M).forEach((l) => { page(); doc.text(l, M, y); y += 17; });
    }
    // The test timetable, in columns, inside the notice.
    if (rows.length) {
        y += 6; page();
        autoTable(doc, { startY: y, margin: { left: M, right: M, bottom: 150 }, theme: 'grid', didDrawPage: (d) => { if (d.pageNumber > 1) frame(); }, head: [['Sl. No.', 'Date', 'Day', 'Time', 'Subject']], body: rows.map((r, i) => [i + 1, dmy(r.date), weekday(r.date), r.time || '—', r.subject]),
            styles: { font: 'helvetica', fontSize: 10.5, cellPadding: 6, textColor: INK, lineColor: [203, 213, 225], lineWidth: 0.5 }, headStyles: { fillColor: GREEN, textColor: 255, fontStyle: 'bold' }, columnStyles: { 0: { cellWidth: 48, halign: 'center' } } });
        y = doc.lastAutoTable.finalY + 14; doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...INK);
    }
    if (n.fileUrl) { y += 10; page(); doc.setFont('helvetica', 'bold'); doc.text('Attached:', M, y); doc.setFont('helvetica', 'normal'); doc.setTextColor(...GREEN); doc.textWithLink(n.fileName || 'Timetable', M + 58, y, { url: n.fileUrl }); doc.setTextColor(...INK); y += 17; }
    y += 16; page();
    // Signed straight after the notice, not at the foot of an empty page.
    y += 46; if (y > H - 110) { doc.addPage(); frame(); y = 80; }
    doc.setFont('helvetica', 'bold'); doc.text(n.by || n.role || 'Head of Department', W - M, y, { align: 'right' });
    doc.setFont('helvetica', 'normal'); doc.setTextColor(...INK);
    doc.text(n.role || 'Head of Department', W - M, y + 15, { align: 'right' }); doc.text(`Department of ${n.dept}`, W - M, y + 30, { align: 'right' });
    doc.setDrawColor(226, 232, 240); doc.line(M, H - 52, W - M, H - 52);
    doc.setFontSize(8.5); doc.text(`${n.college || ''} · Department of ${n.dept} · Issued on ${n.date}`, W / 2, H - 38, { align: 'center' });
    // The attached timetable, when it is a picture, on a page of its own.
    if (sheet) {
        doc.addPage(); frame(); doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...GREEN); doc.text('TIMETABLE', W / 2, 60, { align: 'center' });
        const k = Math.min((W - 2 * M) / sheet.w, (H - 140) / sheet.h); doc.addImage(sheet.data, 'PNG', (W - sheet.w * k) / 2, 84, sheet.w * k, sheet.h * k);
    }
    await saveBlob(doc.output('blob'), `Notice - ${n.title.replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 80)}.pdf`, { title: n.title });
};

// The announcement page (2026-12-22): the HOD's (base /campus/hod) and every subject teacher's (base
// /campus/notices, ./Notices.jsx) — the same page; a teacher writes only to the semesters they teach.
const Announcements = ({ dept, base = CAMPUS, role = 'Administration', semesterList, me: signer }) => {
    const teacher = { name: signer };
    const list = useTeacherGet(`${base}/announcements`, { departmentId: dept._id });
    const [org, setOrg] = useState(null);
    // The department's subjects, for the Subject box: those of the semester the notice is for (all, with their
    // semester, when it is for every semester).
    const subjectList = useTeacherGet(`${base}/subjects`, { departmentId: dept._id });
    useEffect(() => { api.get('/organizations/me').then((r) => setOrg(r.data?.organization || null)).catch(() => {}); }, []);
    const empty = { kind: 'general', v: {}, title: '', body: '', ownTitle: false, ownBody: false, semester: semesterList?.length ? String(semesterList[0]) : '', section: '', pinned: false, priority: 'normal', toStudents: true, toTeachers: false };
    const [f, setF] = useState(empty);
    const [busy, setBusy] = useState('');
    const [note, setNote] = useState({ ok: '', error: '' });
    // Two tabs (2026-12-22): New announcement, to write and post one; View announcements, everything posted,
    // narrowed by status, date and semester (all of them at first).
    const [tab, setTab] = useState('new');
    const [show, setShow] = useState('all');
    const [onDay, setOnDay] = useState('');
    const [forSem, setForSem] = useState('');
    const [find, setFind] = useState('');
    const [today] = useState(() => isoDay());
    const top = useRef(null);
    const semesters = semesterList || Array.from({ length: dept.semesters || 0 }, (_, i) => i + 1);
    const college = org?.name || teacher?.institution || '';
    const me = teacher?.name || role;
    const deptName = `${dept.name}${dept.code && dept.code !== dept.name ? ` (${dept.code})` : ''}`;
    const act = async (fn) => {
        setNote({ ok: '', error: '' });
        try { setNote({ ok: (await fn()).data.message, error: '' }); list.reload(); return true; } catch (err) { setNote({ ok: '', error: messageOf(err, 'That did not work.') }); return false; }
    };
    // The notice being written: a kind's details write the title and message until the head types their own.
    const kind = KINDS.find((k) => k[0] === f.kind) || KINDS[0];
    const who = whoOf(f);
    const auto = kind[3] ? kind[3](f.v, who.includes(',') ? `${who},` : who, (iso) => `${on(iso)},`) : { title: '', body: '' };
    const title = kind[3] && !f.ownTitle ? auto.title : f.title;
    const body = kind[3] && !f.ownBody ? auto.body : f.body;
    const draft = { ...f, title, body, eventDate: f.v.date || '', rows: rowsOf(f.v.rows), by: me, at: null };
    const setRow = (id, part) => setF((p) => ({ ...p, v: { ...p.v, rows: p.v.rows.map((r) => (r.id === id ? { ...r, ...part } : r)) } }));
    const ready = title.trim() && !title.includes('____') && (f.toStudents || f.toTeachers);
    const setV = (k, val) => setF({ ...f, v: { ...f.v, [k]: val } });
    const subjectsFor = (subjectList.data?.subjects || []).filter((x) => !Number(f.semester) || x.semester === Number(f.semester)).sort((a, b) => a.semester - b.semester || String(a.name).localeCompare(String(b.name)));
    const notice = (a) => ({ college, logo: org?.logo, dept: deptName, title: a.title, body: a.body || '', to: audienceOf(a), by: a.by || me, date: dmyOf(a.at), priority: a.priority, role, fileUrl: a.fileUrl || '', fileName: a.fileName || '', rows: a.rows || [] });
    const whatsapp = (a) => {
        const n = notice(a);
        // A plain chat message (2026-12-22, the user): the title and message, signed — no letterhead, NOTICE or date lines.
        const text = [`*${n.title}*`, ...(n.body.trim() ? ['', n.body.trim()] : []), ...(rowsOf(n.rows).length ? ['', '*Timetable*', ...rowsOf(n.rows).map((r, i) => `${i + 1}. ${on(r.date)}${r.time ? `, ${r.time}` : ''} – ${r.subject}`)] : []), ...(n.fileUrl ? ['', `Timetable: ${n.fileUrl}`] : []), '', `– ${n.by}, ${n.role || 'Head of Department'}`].join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    };
    const download = async (a, key) => {
        setBusy(key);
        try { await noticePdf(notice(a)); } catch { setNote({ ok: '', error: 'The PDF could not be made. Try again.' }); } finally { setBusy(''); }
    };
    const post = async (e) => {
        e.preventDefault();
        if (!ready || busy) return;
        setBusy('post');
        const ok = await act(() => api.post(`${base}/announcements`, { title, body, kind: f.kind, priority: f.priority, eventDate: f.v.date || '', rows: draft.rows, pinned: f.pinned, toStudents: f.toStudents, toTeachers: f.toTeachers, departmentId: dept._id, semester: f.toStudents ? Number(f.semester) || 0 : 0, section: f.toStudents ? f.section : '' }));
        if (ok) { setF(empty); setTab('view'); }
        setBusy('');
    };
    // A notice posted before, back in the composer to send again with changes.
    const again = (a) => {
        setF({ ...empty, title: a.title, body: a.body || '', ownTitle: true, ownBody: true, semester: a.semester ? String(a.semester) : '', section: a.section || '', priority: a.priority || 'normal', toStudents: a.toStudents, toTeachers: a.toTeachers });
        setTab('new');
        top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const remove = (a) => { if (window.confirm(`Remove “${a.title}”? Students will no longer see it.`)) act(() => api.delete(`${base}/announcements/${a._id}`, { params: { departmentId: dept._id } })); };
    // How far off the day a notice is about: Today, Tomorrow, In 3 days, Over.
    const countdown = (iso) => {
        if (!iso) return null;
        const d = Math.round((new Date(`${iso}T00:00:00`) - new Date(`${today}T00:00:00`)) / 864e5);
        return d < 0 ? ['Over', 'bg-slate-100 text-slate-500'] : d === 0 ? ['Today', 'bg-rose-100 text-rose-700'] : d === 1 ? ['Tomorrow', 'bg-amber-100 text-amber-800'] : [`In ${d} days`, 'bg-emerald-50 text-emerald-800'];
    };
    const all = list.data?.announcements || [];
    const FILTERS = [['all', 'All', () => true], ['students', 'Students', (a) => a.toStudents], ['teachers', 'Teachers', (a) => a.toTeachers], ['pinned', 'Pinned', (a) => a.pinned], ['upcoming', 'Upcoming', (a) => a.eventDate && a.eventDate >= today]];
    const rows = all.filter(FILTERS.find(([id]) => id === show)[2])
        .filter((a) => !onDay || isoDay(new Date(a.at)) === onDay || a.eventDate === onDay)
        .filter((a) => !forSem || (a.toStudents && (!a.semester || a.semester === Number(forSem))))
        .filter((a) => !find.trim() || `${a.title} ${a.body || ''}`.toLowerCase().includes(find.trim().toLowerCase()));
    const label = 'mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500';
    const wa = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#25D366] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#1eb658] disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2';
    const pdfBtn = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition-colors hover:border-emerald-500 hover:text-emerald-800 disabled:opacity-50';
    return (
        <div className="space-y-5">
            <div ref={top} role="tablist" aria-label="Announcements" className="flex scroll-mt-4 gap-1 rounded-xl border border-slate-200 bg-white p-1">
                {[['new', 'New announcement', Megaphone], ['view', 'View announcements', ClipboardCheck]].map(([id, name, Icon]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-semibold transition ${tab === id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>
                        <Icon size={16} aria-hidden="true" />{name}{id === 'view' && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${tab === id ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{all.length}</span>}
                    </button>
                ))}
            </div>
            {tab === 'new' && <><OkNote>{note.ok}</OkNote><ErrorNote>{note.error}</ErrorNote></>}

            {/* New announcement: the composer, the live notice beside it. */}
            {tab === 'new' && <Card className="!p-0">
                <div className="flex items-center gap-2.5 rounded-t-[inherit] bg-emerald-700 px-5 py-3.5 text-white">
                    <Megaphone size={18} aria-hidden="true" />
                    <h2 className="text-[15px] font-semibold">New announcement</h2>
                </div>
                <form onSubmit={post}>
                    <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div><label htmlFor="a-sem" className={label}>Semester</label><Select tone="emerald" id="a-sem" disabled={!f.toStudents} value={f.semester} onChange={(e) => setF({ ...f, semester: e.target.value, v: { ...f.v, subject: '' } })} className={`${selectClass} w-full`}>{!semesterList && <option value="">All semesters</option>}{semesters.map((n) => <option key={n} value={n}>Semester {n}</option>)}</Select></div>
                                <div><label htmlFor="a-sec" className={label}>Section</label><Select tone="emerald" id="a-sec" disabled={!f.toStudents || !(dept.sections?.length > 1)} value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} className={`${selectClass} w-full`}><option value="">All sections</option>{(dept.sections || []).map((x) => <option key={x} value={x}>Section {x}</option>)}</Select></div>
                            </div>
                            <fieldset>
                                <legend className={label}>Send to</legend>
                                <div className="grid grid-cols-2 gap-2">
                                    {[['toStudents', 'Students', 'Institution page', GraduationCap], ['toTeachers', 'Teachers', 'Attendance page', Users]].map(([k, name, where, Icon]) => (
                                        <label key={k} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 transition ${f[k] ? 'border-emerald-600 bg-emerald-50/60' : 'border-slate-300 hover:border-emerald-300'}`}>
                                            <input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} className="sr-only" />
                                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${f[k] ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-500'}`}><Icon size={16} aria-hidden="true" /></span>
                                            <span className="min-w-0"><span className="block text-sm font-semibold text-slate-800">{name}</span><span className="block truncate text-xs text-slate-500">{where}</span></span>
                                        </label>
                                    ))}
                                </div>
                                {!f.toStudents && !f.toTeachers && <p className="mt-1 text-xs font-semibold text-red-600">Choose students, teachers or both.</p>}
                            </fieldset>
                            <div>
                                <span className={label}>Quick start</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {KINDS.map(([id, name]) => (
                                        <button key={id} type="button" aria-pressed={f.kind === id} onClick={() => setF({ ...f, kind: id, v: {}, ownTitle: false, ownBody: false, title: id === 'general' ? f.title : '', body: id === 'general' ? f.body : '' })}
                                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${f.kind === id ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800'}`}>{name}</button>
                                    ))}
                                </div>
                            </div>
                            {kind[2].length > 0 && (
                                <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-2">
                                    {kind[2].map(([k, name, type, hint, optional]) => (
                                        <div key={`${f.kind}-${k}`} className={type === 'rows' ? 'sm:col-span-2' : ''}>
                                            <label htmlFor={`a-${k}`} className={label}>{name}{optional && <span className="font-medium normal-case tracking-normal text-slate-400"> (optional)</span>}</label>
                                            {k === 'subject' && subjectsFor.length ? (
                                                <Select tone="emerald" id={`a-${k}`} value={f.v[k] || ''} onChange={(e) => setV(k, e.target.value)} className={`${selectClass} w-full`}>
                                                    <option value="">Choose a subject</option>
                                                    {subjectsFor.map((x) => <option key={x._id} value={x.name}>{x.code ? `${x.code} · ` : ''}{x.name}{f.semester ? '' : ` (Sem ${x.semester})`}</option>)}
                                                </Select>
                                            ) : type === 'rows' ? (
                                                <div className="space-y-2">
                                                    {(f.v.rows || []).length > 0 && <div className="overflow-x-auto"><div className="min-w-[30rem] space-y-2">
                                                        <div className="grid grid-cols-[9.5rem_10.5rem_minmax(0,1fr)_2rem] gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500"><span>Date</span><span>Time</span><span>Subject</span><span /></div>
                                                        {f.v.rows.map((r) => (
                                                            <div key={r.id} className="grid grid-cols-[9.5rem_10.5rem_minmax(0,1fr)_2rem] items-center gap-2">
                                                                <input type="date" aria-label="Date" value={r.date} onChange={(e) => setRow(r.id, { date: e.target.value })} className={inputClass} />
                                                                <TimePick id={`a-row-${r.id}`} value={r.time} onChange={(val) => setRow(r.id, { time: val })} />
                                                                {subjectsFor.length ? (
                                                                    <Select tone="emerald" aria-label="Subject" value={r.subject} onChange={(e) => setRow(r.id, { subject: e.target.value })} className={`${selectClass} w-full`}>
                                                                        <option value="">Choose a subject</option>
                                                                        {subjectsFor.map((x) => <option key={x._id} value={x.name}>{x.code ? `${x.code} · ` : ''}{x.name}</option>)}
                                                                    </Select>
                                                                ) : <input aria-label="Subject" value={r.subject} onChange={(e) => setRow(r.id, { subject: e.target.value })} placeholder="Subject" className={inputClass} />}
                                                                <button type="button" onClick={() => setF((p) => ({ ...p, v: { ...p.v, rows: p.v.rows.filter((x) => x.id !== r.id) } }))} aria-label="Remove this row" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={15} /></button>
                                                            </div>
                                                        ))}
                                                    </div></div>}
                                                    <button type="button" onClick={() => setF((p) => ({ ...p, v: { ...p.v, rows: [...(p.v.rows || []), { id: `${Date.now()}${Math.random()}`, date: '', time: '', subject: '' }] } }))} disabled={(f.v.rows || []).length >= 30} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 transition hover:border-emerald-500 hover:text-emerald-800 disabled:opacity-50"><Plus size={15} aria-hidden="true" /> Add a test to the timetable</button>
                                                </div>
                                            ) : type === 'time' ? <TimePick id={`a-${k}`} value={f.v[k]} onChange={(val) => setV(k, val)} />
                                                : <input id={`a-${k}`} type={type} value={f.v[k] || ''} onChange={(e) => setV(k, e.target.value)} placeholder={hint} className={inputClass} />}
                                        </div>
                                    ))}
                                </div>
                            )}
                            <div>
                                <label htmlFor="a-title" className={`${label} flex justify-between`}><span>Title</span>{kind[3] && f.ownTitle && <button type="button" onClick={() => setF({ ...f, ownTitle: false })} className="font-semibold normal-case tracking-normal text-emerald-700 hover:underline">Write from details</button>}</label>
                                <input id="a-title" value={title} onChange={(e) => setF({ ...f, title: e.target.value, ownTitle: true })} maxLength={150} placeholder="Internal test on Monday" className={inputClass} />
                            </div>
                            <div>
                                <label htmlFor="a-body" className={`${label} flex justify-between gap-2`}><span>Message</span><span className="flex gap-3 font-medium normal-case tracking-normal">{kind[3] && f.ownBody && <button type="button" onClick={() => setF({ ...f, ownBody: false })} className="font-semibold text-emerald-700 hover:underline">Write from details</button>}<span className="tabular-nums text-slate-400">{body.length}/3000</span></span></label>
                                <textarea id="a-body" value={body} onChange={(e) => setF({ ...f, body: e.target.value, ownBody: true })} maxLength={3000} rows={7} placeholder="This is to inform all students that…" className={inputClass} />
                                {kind[3] && <p className="mt-1 text-xs text-slate-500">Written from the details above; edit it freely.</p>}
                            </div>
                        </div>

                        {/* The live notice: as it will print and send. */}
                        <div className="lg:sticky lg:top-4 lg:self-start">
                            <span className={label}>Live preview</span>
                            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                <div className="text-center">
                                    {org?.logo && <img src={org.logo} alt="" className="mx-auto mb-2 h-12 w-auto object-contain" />}
                                    <p className="text-base font-bold uppercase tracking-wide text-slate-900">{college || 'College'}</p>
                                    <p className="text-xs text-slate-900">Department of {deptName}</p>
                                </div>
                                <div className="my-3 border-t-2 border-emerald-700" />
                                <div className="flex items-center justify-between text-xs">
                                    {f.priority !== 'normal' ? <span className={`rounded-full px-2 py-0.5 font-bold uppercase ${PRIORITY[f.priority][1]}`}>{PRIORITY[f.priority][0]}</span> : <span />}
                                    <span className="text-slate-900">Date: {dmy(today)}</span>
                                </div>
                                <p className="mt-3 text-center text-sm font-bold tracking-[0.2em] text-emerald-700 underline underline-offset-4">NOTICE</p>
                                <p className="mt-2 break-words text-center font-semibold text-slate-900">{title || <span className="text-slate-300">Title of the notice</span>}</p>
                                <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-slate-900">{body || <span className="text-slate-300">The message appears here as you write it.</span>}</p>
                                <NoticeRows rows={draft.rows} />
                                <div className="mt-6 text-right text-xs text-slate-900"><p className="text-sm font-semibold text-slate-900">{me}</p><p>{role}</p></div>
                            </div>
                            {title.includes('____') && <p className="mt-2 text-xs font-semibold text-amber-700">Fill the blanks (____) in the details to finish the notice.</p>}
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 px-5 py-4">
                        <button type="button" className={pdfBtn} disabled={!ready || Boolean(busy)} onClick={() => download(draft, 'draft')}><Download size={15} /> {busy === 'draft' ? 'Making PDF…' : 'Download'}</button>
                        <button type="button" className={wa} disabled={!ready} onClick={() => whatsapp(draft)}><WhatsAppMark /> WhatsApp</button>
                        <button type="submit" className={`${btn.primary} min-w-[7rem]`} disabled={!ready || Boolean(busy)}><Send size={15} /> {busy === 'post' ? 'Posting…' : 'Post'}</button>
                    </div>
                </form>
            </Card>}

            {/* View announcements: all of them, narrowed by status, date and semester. */}
            {tab === 'view' && <div className="space-y-3">
                <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div><label htmlFor="v-status" className={label}>Status</label><Select tone="emerald" id="v-status" value={show} onChange={(e) => setShow(e.target.value)} className={`${selectClass} w-full`}>{FILTERS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Select></div>
                    <div><label htmlFor="v-date" className={label}>Date</label><input id="v-date" type="date" value={onDay} onChange={(e) => setOnDay(e.target.value)} className={inputClass} /></div>
                    <div><label htmlFor="v-sem" className={label}>Semester</label><Select tone="emerald" id="v-sem" value={forSem} onChange={(e) => setForSem(e.target.value)} className={`${selectClass} w-full`}><option value="">All semesters</option>{semesters.map((n) => <option key={n} value={n}>Semester {n}</option>)}</Select></div>
                    <div><label htmlFor="v-find" className={label}>Search</label><input id="v-find" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search announcements" className={inputClass} /></div>
                </Card>
                <OkNote>{note.ok}</OkNote>
                <ErrorNote>{note.error}</ErrorNote>
                {list.loading && !list.data ? <Loading label="Loading announcements…" /> : list.error ? <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote> : !all.length ? (
                    <Card><EmptyState icon={Megaphone} title="No announcements yet" color="amber">Students see announcements on their Institution page (Overview); teachers on their Attendance page.</EmptyState></Card>
                ) : !rows.length ? (
                    <Card><p className="py-4 text-center text-sm text-slate-500">No announcement matches.</p></Card>
                ) : (
                    <div className="grid gap-3 xl:grid-cols-2">
                        {rows.map((a) => {
                            const due = countdown(a.eventDate);
                            return (
                                <Card key={a._id} className={`flex flex-col border-l-4 ${a.priority === 'urgent' ? 'border-l-rose-500' : a.pinned || a.priority === 'important' ? 'border-l-amber-400' : 'border-l-emerald-600'} ${a.pinned ? 'bg-amber-50/30' : ''}`}>
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="break-words text-[15px] font-semibold text-slate-900">{a.pinned && <Pin size={13} className="mr-1.5 inline -translate-y-px text-amber-600" />}{a.title}</p>
                                            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                                                {a.priority && a.priority !== 'normal' && <span className={`rounded-full px-2 py-0.5 uppercase ${PRIORITY[a.priority][1]}`}>{PRIORITY[a.priority][0]}</span>}
                                                {due && <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${due[1]}`}><CalendarDays size={11} aria-hidden="true" />{dmy(a.eventDate)} · {due[0]}</span>}
                                                {a.toStudents && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-800">Students</span>}
                                                {a.toTeachers && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-800">Teachers</span>}
                                                {a.toStudents && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{a.semester ? `Semester ${a.semester}` : 'All semesters'}</span>}
                                                {a.toStudents && a.section && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Section {a.section}</span>}
                                            </div>
                                        </div>
                                        <div className="flex shrink-0 gap-0.5">
                                            <button type="button" className={btn.ghost} onClick={() => again(a)} aria-label="Use again" title="Use again: copy into the composer"><Copy size={14} /></button>
                                            <button type="button" className={btn.ghost} onClick={() => act(() => api.put(`${base}/announcements/${a._id}/pin`, { departmentId: dept._id }))} aria-label={a.pinned ? 'Unpin' : 'Pin'} title={a.pinned ? 'Unpin' : 'Pin to the top'}>{a.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
                                            <button type="button" className={`${btn.ghost} hover:text-red-600`} onClick={() => remove(a)} aria-label="Remove" title="Remove"><Trash2 size={14} /></button>
                                        </div>
                                    </div>
                                    {a.body && <p className="mb-3 mt-2.5 whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{a.body}</p>}
                                    <NoticeRows rows={a.rows} className="mb-3" />
                                    {a.fileUrl && <a href={a.fileUrl} target="_blank" rel="noreferrer" className="mb-3 inline-flex max-w-full items-center gap-1.5 self-start rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:border-emerald-500"><Paperclip size={13} aria-hidden="true" /><span className="truncate">{a.fileName || 'Timetable'}</span></a>}
                                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                                        <p className="text-xs text-slate-500">Issued by <b className="text-slate-700">{a.by || 'Department'}</b> · {dmyOf(a.at)} · {fmtAgo(a.at)}</p>
                                        <div className="flex gap-1.5">
                                            <button type="button" onClick={() => download(a, a._id)} disabled={Boolean(busy)} className={`${pdfBtn} !px-2.5 !py-1.5 !text-xs`} title="Download as PDF"><Download size={13} /> {busy === a._id ? 'Making…' : 'PDF'}</button>
                                            <button type="button" onClick={() => whatsapp(a)} className={`${wa} !px-2.5 !py-1.5 !text-xs`} title="Opens WhatsApp with this notice written; choose the group there"><WhatsAppMark size={14} /> WhatsApp</button>
                                        </div>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </div>}
        </div>
    );
};


export default function AnnouncementsPage() {
    const { dept, role } = useCampus();
    const { admin } = useAuth();
    const signer = role === 'department' ? 'Department Office' : role === 'admission' ? 'Admission Office' : 'Administration';
    return (
        <>
            <PageHead eyebrow={dept.name} title="Announcements" sub="Notices to this department’s students, its teachers, or both. Students see them on their Institution page; teachers on their Attendance page." />
            <Announcements key={dept._id} dept={dept} role={signer} me={admin?.name || signer} />
        </>
    );
}
