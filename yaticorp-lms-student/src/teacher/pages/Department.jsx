/**
 * My department (Campus, 2026-11-13) — for the teacher chosen as Head of department
 * (Campus → Departments). They post announcements to the department's students and set
 * each class's weekly timetable. Students see both on the Overview of their Institution page.
 * Server: /api/teacher/campus/hod (yaticorp-lms-server/src/campus/orgAdmin.js, `hod`).
 */
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Paperclip, ClipboardCheck, Copy, CalendarDays, Megaphone, CalendarRange, Pin, PinOff, Trash2, Plus, Minus, Save, Send, Eraser, Download, BookOpen, Pencil, Users, GraduationCap, Mail, Phone, ChevronRight, ChevronDown, CalendarCheck, Orbit, Trophy, ArrowLeft } from 'lucide-react';
import Select from '../../components/Select';
import { LockChip, LockedPage, LockedPreview } from '../../campus/Locked';
import teacherApi, { messageOf } from '../teacherSession';
import { useTeacher } from '../useTeacher';
import { PageHeader, Card, EmptyState, Loading, ErrorNote, OkNote, Field, Modal, TeacherAvatar } from '../ui';
import { btn, selectClass, inputClass, fmtAgo } from '../kit';
import { Table, SearchBox } from '../exams/shared';

const DAYS = [[1, 'Mon', 'Monday'], [2, 'Tue', 'Tuesday'], [3, 'Wed', 'Wednesday'], [4, 'Thu', 'Thursday'], [5, 'Fri', 'Friday'], [6, 'Sat', 'Saturday']];
const pad = (n) => String(n).padStart(2, '0');
const clock = (m) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
const defaultPeriods = (count = 6) => Array.from({ length: count }, (_, i) => { const s = 9 * 60 + i * 55 + (i >= 3 ? 15 : 0); return { start: clock(s), end: clock(s + 50) }; });
// No coloured boxes (2026-12-21): a plain ruled grid, each subject in its own dark ink, as on a printed timetable. Same order as the PDF's inks.
const TINTS = ['text-[#d9a400]', 'text-[#ff0000]', 'text-purple-900', 'text-[#0ea5e9]', 'text-[#000080]', 'text-green-900', 'text-orange-900', 'text-teal-800', 'text-pink-900', 'text-indigo-900'];
// The class labels (SEM 1 A, SEM 1 B) keep their own inks, apart from the subjects' (2026-12-21): A red, B navy.
const CLASS_TINTS = ['text-[#ff0000]', 'text-[#000080]', 'text-purple-900', 'text-green-900', 'text-orange-900', 'text-teal-800', 'text-pink-900', 'text-indigo-900'];

/** GET /campus/hod`path`: { data, error, loading, reload }. */
const useHod = (path, params) => useTeacherGet(`/campus/hod${path}`, params);
/** Any GET of the teacher API, read again on reload(). */
const useTeacherGet = (path, params) => {
    const [state, setState] = useState({ data: null, error: '', loading: true });
    const [tick, setTick] = useState(0);
    const key = JSON.stringify(params || {});
    useEffect(() => {
        let live = true;
        setState((s) => ({ ...s, loading: true, error: '' }));
        teacherApi.get(path, { params }).then((r) => { if (live) setState({ data: r.data, error: '', loading: false }); })
            .catch((err) => { if (live) setState({ data: null, error: messageOf(err, 'Could not load this.'), loading: false }); });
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
    ['test', 'Internal test', [['subject', 'Subject', 'text', 'Python'], ['date', 'Date', 'date'], ['time', 'Time', 'time'], ['portion', 'Syllabus', 'text', 'Chapter 1 to Chapter 4']],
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
    const [{ jsPDF }, { saveBlob }, logo] = await Promise.all([import('jspdf'), import('../../native/saveFile'), logoPng(n.logo)]);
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
export const Announcements = ({ dept, base = '/campus/hod', role = 'Head of Department', semesterList }) => {
    const { teacher } = useTeacher();
    const list = useTeacherGet(`${base}/announcements`, { departmentId: dept._id });
    const [org, setOrg] = useState(null);
    // The department's subjects, for the Subject box: those of the semester the notice is for (all, with their
    // semester, when it is for every semester).
    const subjectList = useTeacherGet(`${base}/subjects`, { departmentId: dept._id });
    useEffect(() => { teacherApi.get('/organization').then((r) => setOrg(r.data?.organization || null)).catch(() => {}); }, []);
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
        const ok = await act(() => teacherApi.post(`${base}/announcements`, { title, body, kind: f.kind, priority: f.priority, eventDate: f.v.date || '', rows: draft.rows, pinned: f.pinned, toStudents: f.toStudents, toTeachers: f.toTeachers, departmentId: dept._id, semester: f.toStudents ? Number(f.semester) || 0 : 0, section: f.toStudents ? f.section : '' }));
        if (ok) { setF(empty); setTab('view'); }
        setBusy('');
    };
    // A notice posted before, back in the composer to send again with changes.
    const again = (a) => {
        setF({ ...empty, title: a.title, body: a.body || '', ownTitle: true, ownBody: true, semester: a.semester ? String(a.semester) : '', section: a.section || '', priority: a.priority || 'normal', toStudents: a.toStudents, toTeachers: a.toTeachers });
        setTab('new');
        top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const remove = (a) => { if (window.confirm(`Remove “${a.title}”? Students will no longer see it.`)) act(() => teacherApi.delete(`${base}/announcements/${a._id}`, { params: { departmentId: dept._id } })); };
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
                                            <button type="button" className={btn.ghost} onClick={() => act(() => teacherApi.put(`${base}/announcements/${a._id}/pin`, { departmentId: dept._id }))} aria-label={a.pinned ? 'Unpin' : 'Pin'} title={a.pinned ? 'Unpin' : 'Pin to the top'}>{a.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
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

/* ── Students (read-only): section by section, with every admission detail ── */
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const pctTone = (p) => (p === null || p === undefined ? 'bg-slate-100 text-slate-500' : p < 75 ? 'bg-rose-50 text-rose-700' : p < 85 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700');

/** One headed card on a student's details page, the full width: two details a row, each a label over its value; a dash is a detail not set. */
// `three` (Academic management, 2026-12-23): three details a row on a wide screen.
export const DetailBlock = ({ title, rows, three = false }) => (
    <Card className="!p-0">
        <h3 className="border-b border-slate-200 px-5 py-3 text-sm font-bold text-slate-900">{title}</h3>
        <dl className={`grid gap-x-10 px-5 text-sm sm:grid-cols-2 ${three ? 'lg:grid-cols-3' : ''}`}>
            {rows.map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-6 border-b border-slate-100 py-3">
                    <dt className="shrink-0 font-medium text-emerald-700">{k}</dt>
                    <dd className={`min-w-0 break-words text-right font-semibold ${v ? 'text-slate-900' : 'text-slate-300'}`}>{v || '—'}</dd>
                </div>
            ))}
        </dl>
    </Card>
);

// A student's full details as a page of its own (2026-12-22), opened from a row of the list. Redesigned the same
// day to read at a glance: who they are and three figures on top, then one tab at a time, so every detail is
// there without the page being a wall of boxes.
// `extra` (Academic management, 2026-12-23): more tabs after these, [[id, name, content]], in the same look.
// `oneTab` (Academic management, 2026-12-23): Personal holds the family too, with no Family tab.
export const StudentDetails = ({ student: st, fields, dept, extra = [], actions = null, first = 'overview', oneTab = false }) => {
    const [tab, setTab] = useState(first);
    // Read live, so the badge on top and the Attendance tab always show the same, current figures.
    const att = useHod(`/students/${st._id}/attendance`, { departmentId: dept._id });
    const livePct = att.data?.summary ? (att.data.summary.held ? att.data.summary.percent : null) : st.attendance;
    const label = Object.fromEntries(fields.map((f) => [f.key, f.label]));
    const rowsOf = (keys) => keys.filter((k) => label[k]).map((k) => [label[k], String(st.details?.[k] ?? '').trim()]);
    const grouped = ['dob', 'gender', 'bloodGroup', 'category', 'nationality', 'religion', 'motherTongue', 'fatherName', 'fatherPhone', 'fatherOccupation', 'motherName', 'motherPhone', 'guardianName', 'guardianPhone', ...(oneTab ? ['emergencyContact'] : []), 'address', 'city', 'state', 'pincode', 'previousInstitution', 'previousBoard', 'previousPercentage', 'quota', 'hostel', 'transport'];
    const other = fields.map((f) => f.key).filter((k) => !grouped.includes(k));
    const TABS = [
        ['overview', 'Overview', [
            ['College record', [['Roll number', st.rollNo], ['Admission number', st.admissionNo], ['Class', dept.code || dept.name], ['Semester', st.semester ? `Semester ${st.semester}` : ''], ['Section', st.section], ['Academic year', st.academicYear], ['Admitted on', st.admittedAt ? fmtDay(st.admittedAt) : ''], ['Card number', st.cardNumber]]],
            ['Contact', [['Phone', st.phone], ['Email', st.email], ['Mentor', st.mentor], ['Mentor phone number', st.mentorPhone]]],
        ]],
        ['personal', 'Personal', [['Personal', rowsOf(['dob', 'gender', 'bloodGroup', 'category', 'nationality', 'religion', 'motherTongue'])], ['Address', rowsOf(['address', 'city', 'state', 'pincode'])],
            ...(oneTab ? [['Father', rowsOf(['fatherName', 'fatherPhone', 'fatherOccupation'])], ['Mother & guardian', rowsOf(['motherName', 'motherPhone', 'guardianName', 'guardianPhone', 'emergencyContact'])]] : [])]],
        ...(oneTab ? [] : [['family', 'Family', [['Father', rowsOf(['fatherName', 'fatherPhone', 'fatherOccupation'])], ['Mother & guardian', rowsOf(['motherName', 'motherPhone', 'guardianName', 'guardianPhone'])]]]]),
        ['education', 'Education & admission', [['Previous education', rowsOf(['previousInstitution', 'previousBoard', 'previousPercentage'])], ['Admission', rowsOf(['quota', 'hostel', 'transport'])], ['Other details', rowsOf(other)]]],
    ].map(([id, name, blocks]) => [id, name, blocks.filter(([, rows]) => rows.length)]).filter(([, , blocks]) => blocks.length);
    TABS.splice(1, 0, ['attendance', 'Attendance', []]);
    for (const [id, name] of extra) TABS.push([id, name, []]);
    const extraNow = extra.find(([id]) => id === tab);
    const blocks = (TABS.find(([id]) => id === tab) || TABS[0])[2];
    const stat = 'rounded-xl border border-slate-200 px-4 py-2.5';
    const statLabel = 'text-[11px] font-semibold uppercase tracking-wider text-emerald-700';
    return (
        <div className="space-y-4">
            {/* On top only the picture and the name; under them one row of five figures. */}
            <Card className="space-y-4">
                <div className="flex items-center gap-4">
                    {st.picture ? <img src={st.picture} alt="" className="h-16 w-16 shrink-0 rounded-full object-cover" /> : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xl font-bold text-white">{(st.name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>}
                    <h2 className="min-w-0 flex-1 truncate text-xl font-bold text-slate-900">{st.name}</h2>
                    {actions}
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div className={stat}><span className={`block ${statLabel}`}>Roll no</span><span className="mt-1 block truncate font-mono text-sm font-bold text-slate-900">{st.rollNo || '—'}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Class</span><span className="mt-1 block truncate text-sm font-bold text-slate-900">{dept.code || dept.name || '—'}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Semester</span><span className="mt-1 block truncate text-sm font-bold text-slate-900">{st.semester ? `Semester ${st.semester}` : '—'}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Section</span><span className="mt-1 block truncate text-sm font-bold text-slate-900">{st.section || '—'}</span></div>
                    <div className={`${stat} col-span-2 sm:col-span-1`}>
                        <span className={`block ${statLabel}`}>Attendance</span>
                        <span className="mt-1 block"><span className={`rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ${pctTone(livePct)}`}>{livePct ?? 0}%</span></span>
                    </div>
                </div>
            </Card>
            <div role="tablist" aria-label="Student details" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
                {TABS.map(([id, name]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                        className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{name}</button>
                ))}
            </div>
            {extraNow ? extraNow[2] : tab === 'attendance' ? <Card><AttendanceTable student={st} dept={dept} data={att} /></Card> : blocks.map(([title, rows]) => <DetailBlock key={title} title={title} rows={rows} />)}
        </div>
    );
};

// A student's attendance report as a page of its own (2026-12-22), from "View report" in the list, apart from their details
// page: the percentage beside the heading, the subject table, then every class day by day — narrowed by subject
// and date, to see when they were present or absent — and the leave noted for them, with its reason.
const STATUS = { present: ['Present', 'bg-emerald-50 text-emerald-700'], absent: ['Absent', 'bg-rose-50 text-rose-700'], excused: ['Excused (leave)', 'bg-amber-50 text-amber-700'], remedial: ['Remedial attended', 'bg-sky-50 text-sky-700'], 'remedial-absent': ['Remedial missed', 'bg-slate-100 text-slate-600'], 'leave-absent': ['Absent (leave)', 'bg-rose-50 text-rose-700'], 'leave-excused': ['Excused (leave)', 'bg-amber-50 text-amber-700'], 'leave-present': ['Present (leave)', 'bg-emerald-50 text-emerald-700'] };
// A page opened from a list (a student's details, their attendance report, a teacher's details) is a step in the
// browser's history (2026-12-22), so every Back — the page's own, the arrow on top, the browser's, the phone's —
// returns to the list it was opened from, with its searches as they were. Only who is open is kept: { kind, id }.
const useSubPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const here = `${location.pathname}${location.search}`;
    const open = (kind, id) => navigate(here, { state: { sub: { kind, id } } });
    const close = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate(here, { replace: true, state: null }));
    return [location.state?.sub || null, open, close];
};

const yearOf = (sem) => { const y = Math.ceil((Number(sem) || 1) / 2); return `${y}${['th', 'st', 'nd', 'rd'][y > 3 ? 0 : y]} year`; };
const AttendanceReport = ({ student, dept }) => {
    const data = useHod(`/students/${student._id}/attendance`, { departmentId: dept._id });
    const [subject, setSubject] = useState('');
    const [date, setDate] = useState('');
    const [leave, setLeave] = useState({ from: '', to: '', status: 'absent', reason: '' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // One semester at a time, the whole page: the badge, the table and the day-by-day list all show the semester
    // chosen, so a student moved up to semester 2 does not show semester 1's classes under semester 2's zeros.
    const [semester, setSemester] = useState(student.semester || 1);
    const allSubjects = data.data?.subjects || [];
    const subjects = allSubjects.filter((x) => x.semester === semester);
    const inSemester = new Set(subjects.map((x) => x._id));
    const held = subjects.reduce((n, x) => n + x.held, 0);
    const pct = !data.data ? student.attendance : held ? Math.round((subjects.reduce((n, x) => n + Math.min(x.held, x.present + x.excused + x.remedial), 0) / held) * 1000) / 10 : null;
    const nameOf = Object.fromEntries(subjects.map((x) => [x._id, x.code ? `${x.code} · ${x.name}` : x.name]));
    const leaves = data.data?.leaves || [];
    // A leave's days up to today are written into the attendance by the server. Its days still to come are shown
    // here from the timetable — only that weekday's subjects, each in its period — and count once they arrive.
    // A class a leave wrote (no teacher marked it) reads as "… (leave)".
    const taken = (data.data?.log || []).filter((r) => inSemester.has(r.subjectId)).map((r) => (r.leave ? { ...r, status: `leave-${r.status}` } : r));
    const marked = new Set(taken.map((r) => `${r.date}|${r.subjectId}`));
    const week = data.data?.timetable || [];
    const onLeave = [];
    const seen = new Set();
    for (const l of leaves) {
        const end = new Date(`${l.to}T00:00:00Z`);
        for (let d = new Date(`${l.from}T00:00:00Z`), n = 0; d <= end && n < 366; d.setUTCDate(d.getUTCDate() + 1), n += 1) {
            const day = d.toISOString().slice(0, 10);
            if (seen.has(day)) continue;
            seen.add(day);
            for (const x of week) if (x.day === d.getUTCDay() && inSemester.has(x.subjectId) && !marked.has(`${day}|${x.subjectId}`)) onLeave.push({ date: day, period: x.period, subjectId: x.subjectId, status: `leave-${l.status || 'absent'}` });
        }
    }
    // Every day the student was away joins the subject's Absent Dates in the table on top: a leave's days, absent
    // or excused alike (excused counts as attended, but they were not there), and classes marked excused.
    const leaveAbsent = {};
    for (const r of taken) if (['leave-absent', 'leave-excused', 'excused'].includes(r.status)) (leaveAbsent[r.subjectId] ||= []).push(r.date);
    // One row a subject a day: its periods together ("1, 3") and how many classes that is. A subject present in
    // one period and absent in another keeps a row for each.
    const log = Object.values([...taken, ...onLeave].filter((r) => (!subject || r.subjectId === subject) && (!date || r.date === date))
        .reduce((by, r) => { const k = `${r.date}|${r.subjectId}|${r.status}`; (by[k] ||= { ...r, periods: [] }).periods.push(r.period); return by; }, {}))
        .map((r) => ({ ...r, periods: r.periods.sort((a, b) => a - b) }))
        .sort((a, b) => b.date.localeCompare(a.date) || (a.periods[0] || 99) - (b.periods[0] || 99));
    const reasonOn = (day) => leaves.find((l) => l.from <= day && day <= l.to)?.reason || '';
    const act = async (call) => {
        setBusy(true); setError('');
        try { await call(); data.reload(); return true; } catch (e) { setError(e.response?.data?.message || 'That did not work. Try again.'); return false; } finally { setBusy(false); }
    };
    const saveLeave = async () => {
        const ok = await act(() => teacherApi.post(`/campus/hod/students/${student._id}/leaves`, { ...leave, to: leave.to || leave.from, departmentId: dept._id }));
        if (ok) setLeave({ from: '', to: '', status: 'absent', reason: '' });
        return ok;
    };
    const addLeave = (e) => { e.preventDefault(); saveLeave(); };
    // Leave is added for days still to come: tomorrow onwards.
    const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA');
    // Said the moment a day is entered, not only on Save.
    const dateError = leave.from && leave.from < tomorrow ? `From must be ${fmtDay(tomorrow)} or later: leave is for upcoming days only.`
        : leave.to && leave.to < (leave.from || tomorrow) ? 'To cannot be before From.' : '';
    const th = 'whitespace-nowrap border border-emerald-800 px-2.5 py-2 text-center font-bold text-white';
    const td = 'border border-slate-300 px-2.5 py-2';
    const lab = 'mb-1 block text-xs font-semibold text-slate-600';
    const head = 'text-sm font-bold text-slate-900';
    return (
        <div className="space-y-4">
            <Card className="space-y-5">
                <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold text-slate-900">Attendance <span className={`rounded-full px-2 py-0.5 text-sm font-bold tabular-nums ${pctTone(pct)}`}>{pct ?? 0}%</span></h2>
                {/* The name; under it the class by year (semesters 1–2 are 1st year, 3–4 2nd…) and semester; then section and roll no. */}
                <div className="text-sm text-slate-600">
                    <p className="text-base font-bold text-slate-900">{student.name}</p>
                    <p className="mt-1">Class <b className="text-slate-900">{yearOf(student.semester)}</b> · Semester <b className="text-slate-900">{student.semester}</b></p>
                    <p className="mt-0.5">Section <b className="text-slate-900">{student.section || '—'}</b> · Roll no <b className="text-slate-900">{student.rollNo || '—'}</b></p>
                </div>
                <AttendanceTable student={student} dept={dept} data={data} leaveAbsent={leaveAbsent} semester={semester} onSemester={(n) => { setSemester(n); setSubject(''); }} />
                {data.data && (
                    <>
                        <section className="space-y-3">
                            <h3 className={head}>Day by day</h3>
                            <div className="grid gap-3 sm:grid-cols-2">
                                <label className="block"><span className={lab}>Subject</span>
                                    <Select tone="emerald" value={subject} onChange={(e) => setSubject(e.target.value)} className={`${selectClass} w-full`}><option value="">All subjects</option>{subjects.map((x) => <option key={x._id} value={x._id}>{nameOf[x._id]}</option>)}</Select></label>
                                <label className="block"><span className={lab}>Date</span>
                                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} /></label>
                            </div>
                            <div className="max-h-72 overflow-auto">
                                <table className="w-full min-w-[640px] border-collapse border border-slate-300 text-sm tabular-nums text-black">
                                    <thead className="sticky top-0"><tr className="bg-emerald-700">{['Date', 'Period', 'Subject', 'Total classes', 'Status', 'Reason'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                                    <tbody>{log.length ? log.map((r, i) => (
                                        <tr key={i}>
                                            <td className={`${td} whitespace-nowrap`}>{fmtDay(r.date)}</td><td className={`${td} text-center`}>{r.periods.join(', ') || '—'}</td><td className={td}>{nameOf[r.subjectId] || 'Subject'}</td><td className={`${td} text-center`}>{r.periods.length}</td>
                                            <td className={`${td} text-center`}><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${(STATUS[r.status] || STATUS.absent)[1]}`}>{(STATUS[r.status] || STATUS.absent)[0]}</span></td>
                                            <td className={td}>{r.status === 'absent' || r.status === 'excused' || r.status.startsWith('leave') || leaves.some((l) => l.status === 'present' && l.from <= r.date && r.date <= l.to) ? reasonOn(r.date) : ''}</td>
                                        </tr>
                                    )) : <tr><td colSpan={6} className={`${td} py-6 text-center text-slate-500`}>{subject || date ? 'No class for this subject and date.' : 'No attendance taken yet.'}</td></tr>}</tbody>
                                </table>
                            </div>
                        </section>
                        <section className="space-y-3">
                            <h3 className={head}>Upcoming leave and reason</h3>
                            {leaves.length ? (
                                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                    {leaves.map((l) => (
                                        <li key={l._id || `${l.from}${l.to}${l.reason}`} className="px-3 py-2.5 text-sm">
                                            <div className="flex items-center gap-3">
                                            <b className="min-w-0 flex-1 text-slate-900">{fmtDay(l.from)}{l.to !== l.from ? ` – ${fmtDay(l.to)}` : ''}</b>
                                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold capitalize ${STATUS[l.status]?.[1] || STATUS.absent[1]}`}>{l.status}</span>
                                            <button type="button" disabled={busy} aria-label="Remove this leave" title="Remove" className={`${btn.ghost} shrink-0 hover:text-red-600`} onClick={() => act(() => teacherApi.delete(`/campus/hod/students/${student._id}/leaves`, { params: { departmentId: dept._id, leaveId: l._id || undefined, from: l.from, to: l.to, reason: l.reason } }))}><Trash2 size={15} /></button>
                                            </div>
                                            <p className="mt-0.5 break-words text-slate-600">{l.reason}</p>
                                        </li>
                                    ))}
                                </ul>
                            ) : <p className="text-sm text-slate-500">No upcoming leave for this student.</p>}
                            <form onSubmit={addLeave} className="grid gap-3 sm:grid-cols-[10rem_10rem_9rem_1fr_auto] sm:items-end">
                                <label className="block"><span className={lab}>From</span><input type="date" required min={tomorrow} value={leave.from} onChange={(e) => setLeave({ ...leave, from: e.target.value })} aria-invalid={Boolean(leave.from && leave.from < tomorrow)} className={`${inputClass} ${leave.from && leave.from < tomorrow ? '!border-rose-500' : ''}`} /></label>
                                <label className="block"><span className={lab}>To</span><input type="date" value={leave.to} min={leave.from || tomorrow} onChange={(e) => setLeave({ ...leave, to: e.target.value })} className={inputClass} /></label>
                                <label className="block"><span className={lab}>Status</span>
                                    <Select tone="emerald" value={leave.status} onChange={(e) => setLeave({ ...leave, status: e.target.value })} className={`${selectClass} w-full`}><option value="absent">Absent</option><option value="excused">Excused</option><option value="present">Present</option></Select></label>
                                <label className="block"><span className={lab}>Reason</span><input required maxLength={300} value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} placeholder="Why the student was away" className={inputClass} /></label>
                                <button type="submit" disabled={busy || Boolean(dateError)} className={btn.primary}>Save</button>
                            </form>
                            {(dateError || error) && <p role="alert" className="text-sm font-semibold text-rose-700">{dateError || error}</p>}
                        </section>
                    </>
                )}
            </Card>
        </div>
    );
};

// The subject-by-subject table: the Attendance tab on a student's page, and the top of the report above.
const AttendanceTable = ({ student, dept, data, leaveAbsent = {}, semester: given, onSemester }) => {
    const all = data.data?.subjects || [];
    // One semester at a time (2026-12-22): every subject belongs to a semester, so each semester's attendance
    // stays its own. Opens on the student's present semester; the box on top turns to any other.
    // The report page holds the semester itself, so its day-by-day list turns with the table.
    const [own, setOwn] = useState(student.semester || 1);
    const semester = given ?? own;
    const setSemester = onSemester || setOwn;
    const semesters = [...new Set([...Array.from({ length: dept?.semesters || 0 }, (_, i) => i + 1), ...all.map((x) => x.semester), student.semester].filter(Boolean))].sort((x, y) => x - y);
    const rows = all.filter((x) => x.semester === semester);
    const pct = (n, held) => (held ? Math.round((Math.min(held, n) / held) * 100) : 0);
    const held = rows.reduce((n, x) => n + x.held, 0);
    const credited = rows.reduce((n, x) => n + Math.min(x.held, x.present + x.excused + x.remedial), 0);
    const overall = held ? Math.round((credited / held) * 1000) / 10 : null;
    const short = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const th = 'border border-emerald-800 px-2.5 py-2 text-center font-bold whitespace-nowrap text-white';
    const td = 'border border-slate-300 px-2.5 py-2';
    const num = `${td} text-center`;
    return (
        <>
            {data.loading && !data.data ? <Loading label="Loading attendance…" /> : data.error ? <ErrorNote onRetry={data.reload}>{data.error}</ErrorNote> : (
                <div className="space-y-3">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <label className="block text-xs font-semibold text-slate-600">Semester
                            <Select tone="emerald" value={String(semester)} onChange={(e) => setSemester(Number(e.target.value))} className={`${selectClass} mt-1 block w-44`}>{semesters.map((n) => <option key={n} value={String(n)} disabled={n > (student.semester || 1)}>Semester {n}{n === student.semester ? ' (current)' : ''}</option>)}</Select>
                        </label>
                        <p className="text-sm text-slate-600">Semester {semester} attendance <b className={overall !== null && overall < 75 ? 'text-rose-700' : 'text-emerald-700'}>{overall ?? 0}%</b> <span className="text-slate-400">({credited}/{held})</span></p>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1100px] border-collapse border border-slate-300 text-sm tabular-nums text-black">
                            <thead><tr className="bg-emerald-700">
                                {['Code', 'Subject', 'Conducted', 'Attended', '%', 'Excused', 'Allowed', '%', 'Remedial', '% for Attendance', 'Absent Dates', 'Last Attended'].map((h, i) => <th key={i} className={th}>{h}</th>)}
                            </tr></thead>
                            <tbody>{rows.length ? rows.map((x) => {
                                const days = [...new Set([...x.absent.map((a) => String(a.date).slice(0, 10)), ...(leaveAbsent[x._id] || [])])].sort();
                                const final = pct(x.present + x.excused + x.remedial, x.held);
                                return (
                                    <tr key={x._id} className="align-top">
                                        <td className={`${td} whitespace-nowrap`}>{x.code || '—'}</td>
                                        <td className={td}>{x.name}</td>
                                        <td className={num}>{x.held}</td><td className={num}>{x.present}</td>
                                        <td className={num}>{pct(x.present, x.held)}</td>
                                        <td className={num}>{x.excused}</td><td className={num}>{x.allowed}</td>
                                        <td className={num}>{pct(x.present + x.excused, x.held)}</td>
                                        <td className={num}>{x.remedial}</td>
                                        <td className={`${num} font-bold ${x.held && final < 75 ? 'text-rose-700' : ''}`}>{final}</td>
                                        <td className={td}>{days.map(short).join(', ')}</td>
                                        <td className={`${td} whitespace-nowrap`}>{x.lastAttended ? new Date(x.lastAttended).toLocaleDateString('en-GB') : ''}</td>
                                    </tr>
                                );
                            }) : <tr><td colSpan={12} className={`${td} py-6 text-center text-slate-500`}>No subjects in semester {semester} yet.</td></tr>}</tbody>
                        </table>
                    </div>
                </div>
            )}
        </>
    );
};

// The department's students as one ruled list (2026-12-22): name and roll no. searches, then semester and
// section, over the columns Sl no, Roll no, Name, Class, Semester, Section, Mentor. A blank is a detail not yet set.
const Students = ({ dept, view = 'details' }) => {
    const [semester, setSemester] = useState('');
    const list = useHod('/students', { departmentId: dept._id, semester: semester || undefined });
    const [section, setSection] = useState('');
    const [name, setName] = useState('');
    const [roll, setRoll] = useState('');
    const [sub, openSub] = useSubPage();
    // On the Attendance report page a row opens the report popup; on the Students page, the student's details.
    const pick = (st) => openSub(view === 'attendance' ? 'report' : 'student', st._id);
    const students = list.data?.students || [];
    const sections = [...new Set([...(dept.sections || []), ...students.map((x) => x.section).filter(Boolean)])].sort();
    const has = (text, term) => !term.trim() || String(text || '').toLowerCase().includes(term.trim().toLowerCase());
    // The number box, from its first character on: a roll number holding what was typed, or an admission number
    // that starts with it or whose own serial (the part after the last /) holds it. The year inside every
    // admission number (BCA21CS/2026/0005) does not count, or "26" would find the whole class.
    const numberHit = (x) => {
        const term = roll.trim().toLowerCase();
        if (!term) return true;
        const adm = String(x.admissionNo || '').toLowerCase();
        return String(x.rollNo || '').toLowerCase().includes(term) || adm.startsWith(term) || adm.split('/').pop().includes(term);
    };
    // In alphabetical order.
    const rows = students.filter((x) => (!section || x.section === section) && has(x.name, name) && numberHit(x))
        .sort((x, y) => String(x.name || '').localeCompare(String(y.name || ''), 'en', { sensitivity: 'base' }));
    const lab = 'mb-1 block text-xs font-semibold text-slate-500';
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600';
    const td = 'whitespace-nowrap px-4 py-3 text-slate-700';
    // A row opens the student's full details in place of the list; Back returns to it with the searches as they were.
    // The row opens the student's details; View report opens their attendance report; each a page of its own.
    const opened = sub ? students.find((x) => x._id === sub.id) : null;
    if (opened && sub.kind === 'student') return <StudentDetails student={opened} fields={list.data?.detailFields || []} dept={dept} />;
    if (opened && sub.kind === 'report') return <AttendanceReport student={opened} dept={dept} />;
    return (
        <div className="space-y-4">
            <Card className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
                <label className="col-span-2 block sm:col-span-1"><span className={lab}>Name</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Search by name" className={inputClass} /></label>
                <label className="col-span-2 block sm:col-span-1"><span className={lab}>Roll no / Admission no</span>
                    <input value={roll} onChange={(e) => setRoll(e.target.value)} placeholder="Search by roll or admission no." className={inputClass} /></label>
                <label className="block"><span className={lab}>Semester</span>
                    <Select tone="emerald" value={semester} onChange={(e) => setSemester(e.target.value)} className={`${selectClass} w-full`}><option value="">All semesters</option>{Array.from({ length: dept.semesters || 0 }, (_, i) => i + 1).map((n) => <option key={n} value={String(n)}>Semester {n}</option>)}</Select></label>
                <label className="block"><span className={lab}>Section</span>
                    <Select tone="emerald" value={section} onChange={(e) => setSection(e.target.value)} className={`${selectClass} w-full`}><option value="">All sections</option>{sections.map((x) => <option key={x} value={x}>Section {x}</option>)}</Select></label>
            </Card>
            {list.loading && !list.data ? <Loading label="Loading students…" /> : list.error ? <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote> : !rows.length ? (
                <Card><EmptyState icon={Users} title={students.length ? 'No one matches' : 'No students yet'} color="emerald">{students.length ? 'Try another name, number, semester or section.' : 'Students appear once the admission office admits them to your department.'}</EmptyState></Card>
            ) : (
                <Card className="overflow-hidden !p-0">
                    <p className="border-b border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600"><b className="text-slate-900">{rows.length} student{rows.length === 1 ? '' : 's'}</b>{semester ? ` · Semester ${semester}` : ''}{section ? ` · Section ${section}` : ''}</p>
                    <div className="relative overflow-x-auto overscroll-x-contain">
                        <table className="w-full min-w-[1040px] border-collapse text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50">
                                <tr><th className={`${th} w-16`}>Sl no</th><th className={th}>Roll no</th><th className={th}>Name</th><th className={th}>Class</th><th className={th}>Semester</th><th className={th}>Section</th><th className={th}>Mentor</th><th className={th}>Phone number</th><th className={th}>Attendance</th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {rows.map((st, i) => (
                                    <tr key={st._id} onClick={() => pick(st)} className="cursor-pointer hover:bg-emerald-50/50">
                                        <td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td>
                                        <td className={`${td} font-mono text-xs`}>{st.rollNo || ''}</td>
                                        <td className="px-4 py-3">
                                            <button type="button" onClick={(e) => { e.stopPropagation(); pick(st); }} className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:underline">
                                                {st.picture ? <img src={st.picture} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" /> : <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">{(st.name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>}
                                                <span className="font-semibold text-slate-900">{st.name}</span>
                                            </button>
                                        </td>
                                        <td className={td}>{dept.code || dept.name || ''}</td>
                                        <td className={td}>{st.semester ? `Semester ${st.semester}` : ''}</td>
                                        <td className={td}>{st.section || ''}</td>
                                        <td className={td}>{st.mentor || ''}</td>
                                        <td className={`${td} tabular-nums`}>{st.phone || ''}</td>
                                        {/* Two pages share this list: Students keeps the percentage badge; only the Attendance report page has View report. */}
                                        <td className={td}>{view === 'attendance'
                                            ? <button type="button" onClick={(e) => { e.stopPropagation(); openSub('report', st._id); }} title="See the attendance report" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800">View report</button>
                                            : <span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${pctTone(st.attendance)}`}>{st.attendance ?? 0}%</span>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}
        </div>
    );
};

/* ── Mentors: which teacher mentors which students ────────────────────── */
const MentorDialog = ({ dept, teacher, students, mentorOf, onClose, onDone }) => {
    const [picked, setPicked] = useState(new Set(teacher.studentIds));
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const term = q.trim().toLowerCase();
    // Students another mentor already has are not offered (2026-11-14): only the free ones and this mentor's own.
    const free = students.filter((x) => teacher.studentIds.includes(String(x._id)) || !(mentorOf[String(x._id)] || []).some((n) => n !== teacher.name));
    const taken = students.length - free.length;
    const list = free.filter((x) => !term || `${x.name} ${x.rollNo}`.toLowerCase().includes(term));
    const toggle = (id) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const save = async () => {
        setBusy(true); setError('');
        try { onDone((await teacherApi.put(`/campus/hod/mentors/${teacher._id}`, { departmentId: dept._id, studentIds: [...picked] })).data.message); }
        catch (err) { setError(messageOf(err, 'Could not save.')); setBusy(false); }
    };
    return (
        <Modal title={`${teacher.name} mentors`} onClose={onClose} wide labelId="mentor-title"
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} onClick={save} disabled={busy}>{busy ? 'Saving…' : `Save · ${picked.size}`}</button></>}>
            <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or roll" aria-label="Search students" className={`${inputClass} sm:flex-1`} />
                    <div className="flex gap-1.5">
                        <button type="button" className={btn.ghost} onClick={() => setPicked(new Set([...picked, ...list.map((x) => String(x._id))]))}>Select shown</button>
                        <button type="button" className={btn.ghost} onClick={() => setPicked(new Set())}>Clear</button>
                    </div>
                </div>
                {taken > 0 && <p className="text-xs text-slate-500">{taken} student{taken === 1 ? ' has' : 's have'} another mentor already.</p>}
                {!list.length && <p className="rounded-lg border border-dashed border-slate-200 px-3 py-6 text-center text-sm text-slate-500">{term ? 'No one matches.' : 'Every student in the department has a mentor.'}</p>}
                <ul className="grid max-h-[55vh] gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {list.map((x) => {
                        const id = String(x._id); const on = picked.has(id);
                        const other = (mentorOf[id] || []).filter((n) => n !== teacher.name);
                        return (
                            <li key={id}>
                                <label className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 ${on ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-emerald-300'}`}>
                                    <input type="checkbox" checked={on} onChange={() => toggle(id)} className="h-4 w-4 accent-emerald-700" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-semibold text-slate-900">{x.name}</span>
                                        <span className="block truncate font-mono text-[11px] text-slate-500">Roll {x.rollNo || '—'} · Sem {x.semester}{x.section ? ` ${x.section}` : ''}{other.length ? ` · ${other.join(', ')}` : ''}</span>
                                    </span>
                                </label>
                            </li>
                        );
                    })}
                    {!list.length && <li className="p-3 text-sm text-slate-500">No student matches.</li>}
                </ul>
                <ErrorNote>{error}</ErrorNote>
            </div>
        </Modal>
    );
};

// Redesigned 2026-12-26 (the user): mentors in a table with filters; a row opens that mentor — their details on
// top, their mentees below in a table (reg no, name, semester, section, contact).
const regSort = (a, b) => String(a.rollNo).localeCompare(String(b.rollNo), 'en', { numeric: true });
const Stat = ({ label, value, tone = 'text-slate-900', sub }) => (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className={`mt-0.5 text-2xl font-semibold tabular-nums ${tone}`}>{value}</p>
        {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
);

const MentorView = ({ t, students, className, onManage }) => {
    const [q, setQ] = useState('');
    const [sem, setSem] = useState('');
    const [sec, setSec] = useState('');
    const mine = students.filter((x) => t.studentIds.includes(String(x._id))).sort(regSort);
    const sems = [...new Set(mine.map((x) => x.semester))].sort((a, b) => a - b);
    const secs = [...new Set(mine.map((x) => x.section).filter(Boolean))].sort();
    const term = q.trim().toLowerCase();
    const rows = mine.filter((x) => (!term || `${x.name} ${x.rollNo}`.toLowerCase().includes(term)) && (!sem || String(x.semester) === sem) && (!sec || x.section === sec));
    // Mentees class by class: one table per semester and section (2026-12-26, the user).
    const groups = [];
    [...rows].sort((a, b) => (a.semester - b.semester) || String(a.section || '').localeCompare(String(b.section || '')) || regSort(a, b)).forEach((x) => {
        const key = `${x.semester}:${x.section || ''}`;
        const g = groups[groups.length - 1];
        if (g && g.key === key) g.rows.push(x); else groups.push({ key, semester: x.semester, section: x.section, rows: [x] });
    });
    return (
        <div className="space-y-4">
            <Card className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-4">
                        <TeacherAvatar teacher={{ name: t.name, profilePicture: t.picture }} className="h-14 w-14 text-lg" />
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2"><h2 className="truncate text-lg font-bold text-slate-900">{t.name}</h2><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.inDepartment ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{t.inDepartment ? 'This department' : 'Other department'}</span></div>
                            <p className="mt-0.5 text-sm text-slate-500">{t.designation || 'Faculty'}</p>
                            {t.email && <a href={`mailto:${t.email}`} className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-emerald-700"><Mail size={12} aria-hidden="true" />{t.email}</a>}
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-emerald-50 px-4 py-2 text-center"><p className="text-xl font-semibold tabular-nums text-emerald-700">{mine.length}</p><p className="text-[11px] font-medium text-emerald-700/80">Mentees</p></div>
                        <button type="button" className={btn.primary} onClick={onManage}><Users size={15} /> Manage mentees</button>
                    </div>
                </div>
            </Card>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchBox value={q} onChange={setQ} placeholder="Search name or register no" />
                <Select tone="emerald" value={sem} onChange={(e) => setSem(e.target.value)} className={`${selectClass} sm:w-40`} aria-label="Semester"><option value="">All semesters</option>{sems.map((n) => <option key={n} value={String(n)}>Semester {n}</option>)}</Select>
                <Select tone="emerald" value={sec} onChange={(e) => setSec(e.target.value)} className={`${selectClass} sm:w-36`} aria-label="Section"><option value="">All sections</option>{secs.map((n) => <option key={n} value={n}>Section {n}</option>)}</Select>
            </div>
            {!groups.length ? <Card className="p-6"><EmptyState icon={GraduationCap} title={mine.length ? 'No mentee matches' : 'No mentees yet'}>{mine.length ? 'Change the search or filters.' : 'Use Manage mentees to assign students.'}</EmptyState></Card>
                : groups.map((g) => (
                    <section key={g.key} className="space-y-2">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-900">{className ? `${className} · ` : ''}Semester {g.semester}{g.section ? ` · Section ${g.section}` : ''}</h3>
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{g.rows.length} mentee{g.rows.length === 1 ? '' : 's'}</span>
                        </div>
                        <Table ruled headClass="bg-slate-100 text-slate-600" rows={g.rows} pageSize={100} minWidth="44rem"
                            columns={[
                                { key: 'i', label: 'Sl. no', align: 'center', render: (s) => <span className="tabular-nums text-slate-500">{g.rows.indexOf(s) + 1}</span> },
                                { key: 'roll', label: 'Reg no', render: (s) => <span className="font-semibold tabular-nums text-emerald-700">{s.rollNo || '—'}</span> },
                                { key: 'name', label: 'Name', render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
                                { key: 'email', label: 'Email', render: (s) => <span className="text-slate-600">{s.email || '—'}</span> },
                                { key: 'phone', label: 'Phone', render: (s) => <span className="tabular-nums text-slate-600">{s.phone || '—'}</span> }
                            ]} />
                    </section>
                ))}
        </div>
    );
};

const Mentors = ({ dept }) => {
    const data = useHod('/mentors', { departmentId: dept._id });
    const [manage, setManage] = useState(null);
    const [viewId, setViewId] = useState(null);
    const [note, setNote] = useState('');
    const [q, setQ] = useState('');
    const [where, setWhere] = useState('');
    const [load, setLoad] = useState('');
    const students = data.data?.students || [];
    const teachers = data.data?.teachers || [];
    const mentorOf = {};
    teachers.forEach((t) => t.studentIds.forEach((id) => { (mentorOf[id] = mentorOf[id] || []).push(t.name); }));
    const without = students.filter((x) => !mentorOf[String(x._id)]).length;
    const active = teachers.filter((t) => t.studentIds.length).length;
    const term = q.trim().toLowerCase();
    const rows = teachers.filter((t) => (!term || `${t.name} ${t.email} ${t.designation}`.toLowerCase().includes(term))
        && (!where || (where === 'here') === t.inDepartment) && (!load || (load === 'has') === Boolean(t.studentIds.length)));
    const viewing = teachers.find((t) => String(t._id) === String(viewId));
    if (data.loading && !data.data) return <Loading label="Loading mentors…" />;
    if (data.error) return <ErrorNote onRetry={data.reload}>{data.error}</ErrorNote>;
    const dialog = manage && <MentorDialog dept={dept} teacher={manage} students={students} mentorOf={mentorOf} onClose={() => setManage(null)} onDone={(m) => { setManage(null); setNote(m); data.reload(); }} />;
    if (viewing) return <><OkNote>{note}</OkNote><MentorView t={viewing} students={students} className={dept.name} onBack={() => { setViewId(null); setNote(''); }} onManage={() => setManage(viewing)} />{dialog}</>;
    return (
        <div className="space-y-4">
            <OkNote>{note}</OkNote>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Students" value={students.length} />
                <Stat label="With a mentor" value={students.length - without} tone="text-emerald-700" />
                <Stat label="Without a mentor" value={without} tone={without ? 'text-amber-600' : 'text-slate-400'} />
                <Stat label="Active mentors" value={active} sub={`of ${teachers.length} teachers`} />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchBox value={q} onChange={setQ} placeholder="Search mentor name or email" />
                <Select tone="emerald" value={where} onChange={(e) => setWhere(e.target.value)} className={`${selectClass} sm:w-48`} aria-label="Department"><option value="">All departments</option><option value="here">This department</option><option value="other">Other department</option></Select>
                <Select tone="emerald" value={load} onChange={(e) => setLoad(e.target.value)} className={`${selectClass} sm:w-44`} aria-label="Mentees"><option value="">All mentors</option><option value="has">With mentees</option><option value="none">No mentees</option></Select>
            </div>
            <Table ruled headClass="bg-slate-100 text-slate-600" rows={rows} pageSize={50} minWidth="52rem" onRow={(t) => { setViewId(t._id); setNote(''); }}
                empty={<Card className="p-6"><EmptyState icon={Users} title="No mentor matches">Change the search or filters.</EmptyState></Card>}
                columns={[
                    { key: 'i', label: 'Sl. no', align: 'center', render: (t) => <span className="tabular-nums text-slate-500">{rows.indexOf(t) + 1}</span> },
                    { key: 'name', label: 'Mentor name', render: (t) => <span className="font-semibold text-slate-900">{t.name}</span> },
                    { key: 'des', label: 'Designation', render: (t) => <span className="text-slate-600">{t.designation || '—'}</span> },
                    { key: 'email', label: 'Email', render: (t) => <span className="text-slate-600">{t.email || '—'}</span> },
                    { key: 'dept', label: 'Department', render: (t) => <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${t.inDepartment ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{t.inDepartment ? 'This department' : 'Other'}</span> },
                    { key: 'n', label: 'Mentees', align: 'center', render: (t) => <span className={`inline-block min-w-[2rem] rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${t.studentIds.length ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{t.studentIds.length}</span> },
                    { key: 'go', label: '', align: 'right', render: () => <ChevronRight size={16} className="inline text-slate-300" aria-hidden="true" /> }
                ]} />
            {dialog}
        </div>
    );
};

/* ── X3 Ranking: the department's marks and top three (read-only) ── */
const MEDAL = ['bg-amber-400 text-white', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-900'];
const Ranking = ({ dept }) => {
    const data = useHod('/ranking', { departmentId: dept._id });
    const [q, setQ] = useState('');
    if (data.loading && !data.data) return <Loading label="Loading the ranking…" />;
    if (data.error) return <ErrorNote onRetry={data.reload}>{data.error}</ErrorNote>;
    const title = data.data?.title || 'X3 Ranking';
    if (!data.data?.enabled) return <Card><EmptyState icon={Orbit} title={`${title} is not on`} color="teal">Your organization has not unlocked it yet.</EmptyState></Card>;
    const all = data.data.students || [];
    const top = all.filter((x) => x.marks > 0).slice(0, 3);
    const term = q.trim().toLowerCase();
    const rows = all.filter((x) => !term || `${x.name} ${x.rollNo}`.toLowerCase().includes(term));
    const fmt = (n) => (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-IN');
    return (
        <div className="space-y-4">
            {top.length > 0 && (
                <ol className="grid gap-3 sm:grid-cols-3">
                    {top.map((x, i) => (
                        <li key={x._id} className={`flex items-center gap-3 rounded-2xl border p-4 ${i === 0 ? 'border-amber-200 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-black ${MEDAL[i]}`}>{i + 1}</span>
                            <TeacherAvatar teacher={{ name: x.name, profilePicture: x.picture }} className="h-10 w-10 text-xs" />
                            <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-900">{x.name}</span><span className="block truncate text-xs text-slate-500">Sem {x.semester}{x.section ? ` ${x.section}` : ''}</span></span>
                            <span className="shrink-0 text-right"><span className="block text-xl font-black tabular-nums text-slate-900">{fmt(x.marks)}</span><span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">marks</span></span>
                        </li>
                    ))}
                </ol>
            )}
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or roll" aria-label="Search students" className={`${inputClass} sm:max-w-xs`} />
            <Card className="overflow-hidden !p-0">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                        <thead><tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500"><th className="px-4 py-2.5">#</th><th className="px-4 py-2.5">Student</th><th className="px-4 py-2.5">Mentor</th><th className="px-4 py-2.5 text-right">Marks</th></tr></thead>
                        <tbody>{rows.map((x) => (
                            <tr key={x._id} className="border-b border-slate-100 last:border-0">
                                <td className="px-4 py-2.5 font-bold tabular-nums text-slate-400">{all.indexOf(x) + 1}</td>
                                <td className="px-4 py-2.5"><span className="block font-semibold text-slate-900">{x.name}</span><span className="font-mono text-[11px] text-slate-500">Roll {x.rollNo || '—'} · Sem {x.semester}{x.section ? ` ${x.section}` : ''}</span></td>
                                <td className="px-4 py-2.5 text-slate-600">{x.mentors.length ? x.mentors.join(', ') : <span className="text-amber-600">No mentor</span>}{x.waiting > 0 && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">{x.waiting} to check</span>}</td>
                                <td className="px-4 py-2.5 text-right text-base font-bold tabular-nums text-slate-900">{fmt(x.marks)}</td>
                            </tr>
                        ))}</tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
};

/* ── Teachers (read-only): who teaches in the department, and what ─────── */
// A teacher's full details as a page of its own (2026-12-22), opened from a row of the list and shaped like a
// student's: who they are and four figures on top, then one tab at a time: their details, the classes and
// subjects they teach, and the students they mentor.
const TeacherDetails = ({ teacher: t, dept, onClose }) => {
    const [tab, setTab] = useState('overview');
    const role = t.designation && t.designation !== 'HOD' ? t.designation : t.hod ? 'Head of department' : 'Teacher';
    const cls = dept.code || dept.name || '';
    const sems = [...new Set(t.subjects.map((x) => x.semester))].sort((x, y) => x - y);
    const students = t.students || [];
    const TABS = [['overview', 'Overview'], ['classes', 'Classes & subjects'], ['students', 'Students']];
    const stat = 'rounded-xl border border-slate-200 px-4 py-2.5';
    const statLabel = 'text-[11px] font-semibold uppercase tracking-wider text-emerald-700';
    const value = 'mt-1 block truncate text-sm font-bold text-slate-900';
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600';
    const td = 'whitespace-nowrap px-4 py-3 text-slate-700';
    return (
        <div className="space-y-4">
            <button type="button" className={btn.ghost} onClick={onClose}><ChevronRight size={14} className="rotate-180" /> Back to teachers</button>
            <Card className="space-y-4">
                <div className="flex items-center gap-4">
                    {t.picture && <TeacherAvatar teacher={{ name: t.name, profilePicture: t.picture }} className="h-16 w-16 shrink-0 text-xl" />}
                    <h2 className="flex min-w-0 flex-1 items-center gap-2 text-xl font-bold text-slate-900"><span className="truncate">{t.name}</span>{t.hod && <span className="shrink-0 rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">HOD</span>}</h2>
                </div>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className={stat}><span className={`block ${statLabel}`}>Designation</span><span className={value}>{role}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Classes</span><span className={value}>{sems.length}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Subjects</span><span className={value}>{t.subjects.length}</span></div>
                    <div className={stat}><span className={`block ${statLabel}`}>Students</span><span className={value}>{students.length}</span></div>
                </div>
            </Card>
            <div role="tablist" aria-label="Teacher details" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
                {TABS.map(([id, name]) => (
                    <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                        className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === id ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{name}</button>
                ))}
            </div>
            {tab === 'overview' && (
                <>
                    <DetailBlock title="Contact" rows={[['Phone number', t.phone], ['Email', t.email]]} />
                    <DetailBlock title="College record" rows={[['Designation', role], ['Department', t.department || dept.name], ['Research area', t.researchArea], ['Joined on', t.joinedAt ? fmtDay(t.joinedAt) : '']]} />
                </>
            )}
            {tab === 'classes' && (
                <Card className="overflow-hidden !p-0">
                    <p className="border-b border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600"><b className="text-slate-900">{t.subjects.length} subject{t.subjects.length === 1 ? '' : 's'}</b> in {sems.length} class{sems.length === 1 ? '' : 'es'}</p>
                    {t.subjects.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[640px] border-collapse text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50"><tr><th className={`${th} w-16`}>Sl no</th><th className={th}>Class</th><th className={th}>Semester</th><th className={th}>Code</th><th className={th}>Subject</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {t.subjects.map((x, i) => (
                                        <tr key={x._id}><td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td><td className={td}>{cls}</td><td className={td}>Semester {x.semester}</td><td className={`${td} font-mono text-xs`}>{x.code || ''}</td><td className={`${td} font-semibold text-slate-900`}>{x.name}</td></tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p className="px-4 py-6 text-center text-sm text-slate-500">No subjects yet. Assign them in the Subjects tab.</p>}
                </Card>
            )}
            {tab === 'students' && (
                <Card className="overflow-hidden !p-0">
                    <p className="border-b border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600"><b className="text-slate-900">{students.length} student{students.length === 1 ? '' : 's'}</b> mentored by {t.name}</p>
                    {students.length ? (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[760px] border-collapse text-sm">
                                <thead className="border-b border-slate-200 bg-slate-50"><tr><th className={`${th} w-16`}>Sl no</th><th className={th}>Roll no</th><th className={th}>Name</th><th className={th}>Class</th><th className={th}>Semester</th><th className={th}>Section</th><th className={th}>Phone number</th></tr></thead>
                                <tbody className="divide-y divide-slate-100">
                                    {students.map((st, i) => (
                                        <tr key={st._id}>
                                            <td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td><td className={`${td} font-mono text-xs`}>{st.rollNo || ''}</td>
                                            <td className={`${td} font-semibold text-slate-900`}>{st.name}</td><td className={td}>{cls}</td><td className={td}>Semester {st.semester}</td><td className={td}>{st.section || ''}</td><td className={`${td} tabular-nums`}>{st.phone || ''}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <p className="px-4 py-6 text-center text-sm text-slate-500">No students yet. Give this teacher students in the Mentors tab.</p>}
                </Card>
            )}
        </div>
    );
};

const Teachers = ({ dept }) => {
    const list = useHod('/teachers', { departmentId: dept._id });
    const [sub, openSub, closeSub] = useSubPage();
    const rows = list.data?.teachers || [];
    const open = sub?.kind === 'teacher' ? rows.find((x) => x._id === sub.id) : null;
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600';
    const td = 'whitespace-nowrap px-4 py-3 text-slate-700';
    if (open) return <TeacherDetails teacher={open} dept={dept} onClose={closeSub} />;
    if (list.loading && !list.data) return <Loading label="Loading teachers…" />;
    if (list.error) return <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote>;
    if (!rows.length) return <Card><EmptyState icon={Users} title="No teachers yet" color="emerald">Teachers appear here once you assign them to subjects in the Subjects tab.</EmptyState></Card>;
    return (
        <>
            {/* One ruled list, the same shape as the students' (2026-12-22): a row a teacher; the row opens their details. */}
            <Card className="overflow-hidden !p-0">
                <p className="border-b border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-600"><b className="text-slate-900">{rows.length} teacher{rows.length === 1 ? '' : 's'}</b></p>
                <div className="relative overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[960px] border-collapse text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50">
                            <tr><th className={`${th} w-16`}>Sl no</th><th className={th}>Name</th><th className={th}>Designation</th><th className={th}>Email</th><th className={th}>Phone number</th><th className={th}>Subjects</th></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {rows.map((t, i) => (
                                <tr key={t._id} onClick={() => openSub('teacher', t._id)} className="cursor-pointer hover:bg-emerald-50/50">
                                    <td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td>
                                    <td className="px-4 py-3">
                                        <button type="button" onClick={(e) => { e.stopPropagation(); openSub('teacher', t._id); }} aria-label={`${t.name}: more details`} className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:underline">
                                            {t.picture && <TeacherAvatar teacher={{ name: t.name, profilePicture: t.picture }} className="h-9 w-9 shrink-0 text-xs" />}
                                            <span className="whitespace-nowrap font-semibold text-slate-900">{t.name}</span>
                                            {t.hod && <span className="shrink-0 rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">HOD</span>}
                                        </button>
                                    </td>
                                    <td className={td}>{t.designation && t.designation !== 'HOD' ? t.designation : t.hod ? 'Head of department' : 'Teacher'}</td>
                                    <td className={td}>{t.email || ''}</td>
                                    <td className={`${td} tabular-nums`}>{t.phone || ''}</td>
                                    <td className="px-4 py-3 text-slate-700">{t.subjects.length ? t.subjects.map((x) => x.code || x.name).join(', ') : <span className="text-slate-400">No subjects yet</span>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
        </>
    );
};

/* ── Subjects ───────────────────────────────────────────────────────────── */
const KIND = { theory: 'Theory', practical: 'Practical', both: 'Theory + Practical' };
const Subjects = ({ dept: given, depts = [], onDept, onChanged }) => {
    const list = useHod('/subjects', { departmentId: given._id });
    // The department as the server has it now: a semester added here shows at once.
    const dept = list.data?.department || given;
    const total = dept.semesters || 0;
    // Class, then semester, then one table of subjects (2026-12-21). 'all' lists every semester.
    const [sem, setSem] = useState('all');
    const semNow = sem !== 'all' && Number(sem) <= total ? Number(sem) : 'all';
    const [adding, setAdding] = useState(false);
    // The subject being added or edited, filled in right in the table (2026-12-21); id '' is a new one.
    const [draft, setDraft] = useState(null);
    const [saving, setSaving] = useState(false);
    const blank = (semester) => ({ id: '', semester, code: '', name: '', credits: 4, kind: 'theory', teacherIds: [] });
    const edit = (x) => setDraft({ id: x._id, semester: x.semester, code: x.code || '', name: x.name, credits: x.credits ?? 4, kind: x.kind || 'theory', teacherIds: (x.teacherIds || []).map(String) });
    const save = async () => {
        if (saving) return;
        if (!draft.name.trim()) { setNote({ ok: '', error: 'Give the subject a name.' }); return; }
        setSaving(true);
        try {
            const body = { ...draft, departmentId: dept._id, credits: Number(draft.credits) };
            done((draft.id ? await teacherApi.put(`/campus/hod/subjects/${draft.id}`, body) : await teacherApi.post('/campus/hod/subjects', body)).data.message);
        } catch (err) { setNote({ ok: '', error: messageOf(err, 'The subject could not be saved.') }); }
        finally { setSaving(false); }
    };
    const [note, setNote] = useState({ ok: '', error: '' });
    const addSemester = async () => {
        if (adding) return;
        setAdding(true);
        try {
            const r = await teacherApi.post('/campus/hod/semesters', { departmentId: dept._id });
            setNote({ ok: r.data.message, error: '' });
            setSem(String(r.data.semesters));
            list.reload(); onChanged?.();
        } catch (err) { setNote({ ok: '', error: messageOf(err, 'The semester could not be added.') }); }
        finally { setAdding(false); }
    };
    const subjects = list.data?.subjects || [];
    const teachers = list.data?.teachers || [];
    const rows = subjects.filter((x) => semNow === 'all' || x.semester === semNow).sort((x, y) => x.semester - y.semester);
    const credits = rows.reduce((t, x) => t + (x.credits || 0), 0);
    const done = (m) => { setDraft(null); setNote({ ok: m, error: '' }); list.reload(); };
    const remove = async (sub) => {
        if (!window.confirm(`Remove ${sub.name}? It leaves the timetable. Attendance already taken stays on students’ records.`)) return;
        try { done((await teacherApi.delete(`/campus/hod/subjects/${sub._id}`, { params: { departmentId: dept._id } })).data.message); }
        catch (err) { setNote({ ok: '', error: messageOf(err, 'The subject could not be removed.') }); }
    };
    const removeSemester = async (n, count) => {
        if (!window.confirm(`Remove Semester ${n}?${count ? ` Its ${count} subject${count === 1 ? '' : 's'} and its timetable are removed too.` : ''} This cannot be undone.`)) return;
        try {
            const r = await teacherApi.delete(`/campus/hod/semesters/${n}`, { params: { departmentId: dept._id } });
            setNote({ ok: r.data.message, error: '' });
            setSem('all');
            list.reload(); onChanged?.();
        } catch (err) { setNote({ ok: '', error: messageOf(err, 'The semester could not be removed.') }); }
    };
    const classes = depts.length ? depts : [given];
    const cell = `${inputClass} !py-1.5`;
    const set = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
    // The same fields twice: across one table row on a wide screen, stacked in a card on a phone.
    const onKeys = (e) => { if (e.key === 'Escape') setDraft(null); if (e.key === 'Enter' && e.target.tagName === 'INPUT') save(); };
    const inp = draft && {
        code: <input value={draft.code} onChange={set('code')} maxLength={20} placeholder="CS201" aria-label="Sub code" className={`${cell} font-mono uppercase`} />,
        name: <input value={draft.name} onChange={set('name')} maxLength={120} placeholder="Subject name" aria-label="Subject name" className={cell} />,
        semester: <Select tone="emerald" value={draft.semester} onChange={(e) => setDraft({ ...draft, semester: Number(e.target.value) })} aria-label="Semester" className={`${selectClass} w-full`}>{Array.from({ length: total }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Semester {n}</option>)}</Select>,
        kind: <Select tone="emerald" value={draft.kind} onChange={set('kind')} aria-label="Type" className={`${selectClass} w-full`}><option value="theory">Theory</option><option value="practical">Practical / lab</option><option value="both">Theory + Practical / lab</option></Select>,
        teacher: (
            <>
                <Select tone="emerald" value="" onChange={(e) => e.target.value && setDraft({ ...draft, teacherIds: [...draft.teacherIds, e.target.value] })} aria-label="Add a teacher" className={`${selectClass} w-full`}>
                    <option value="">{draft.teacherIds.length ? 'Add another teacher' : 'Choose teacher'}</option>
                    {teachers.filter((t) => !draft.teacherIds.includes(String(t._id))).map((t) => <option key={t._id} value={t._id}>{[t.name, t.department].filter(Boolean).join(' · ')}</option>)}
                </Select>
                {draft.teacherIds.length > 0 && <span className="mt-1.5 flex flex-wrap gap-1">{draft.teacherIds.map((id) => (
                    <button key={id} type="button" onClick={() => setDraft({ ...draft, teacherIds: draft.teacherIds.filter((v) => v !== id) })} title="Remove" className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-red-100 hover:text-red-700">{teachers.find((t) => String(t._id) === id)?.name || 'Teacher'} ×</button>
                ))}</span>}
            </>
        ),
        credits: <input type="number" min={0} max={20} step="0.5" value={draft.credits} onChange={set('credits')} aria-label="Credits" className={cell} />,
        actions: (
            <>
                <button type="button" className={btn.primary} onClick={save} disabled={saving}><Save size={14} /> {saving ? 'Saving…' : 'Save'}</button>
                <button type="button" className={btn.ghost} onClick={() => setDraft(null)}>Cancel</button>
            </>
        ),
    };
    const formRow = (no) => draft && (
        <tr key={draft.id || 'new'} className="bg-emerald-50/50 align-top" onKeyDown={onKeys}>
            <td className="whitespace-nowrap px-4 py-3.5 text-slate-500">{no}</td>
            <td className="w-28 px-2 py-2">{inp.code}</td>
            <td className="min-w-40 px-2 py-2">{inp.name}</td>
            <td className="px-2 py-2">{inp.semester}</td>
            <td className="px-2 py-2">{inp.kind}</td>
            <td className="px-2 py-2">{inp.teacher}</td>
            <td className="w-24 px-2 py-2">{inp.credits}</td>
            <td className="whitespace-nowrap px-2 py-2 text-right">{inp.actions}</td>
        </tr>
    );
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
    return (
        <div className="space-y-4">
            <OkNote>{note.ok}</OkNote>
            <ErrorNote>{note.error}</ErrorNote>
            <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap sm:items-end">
                <label className="block sm:w-64"><span className="mb-1 block text-xs font-semibold text-slate-500">Class</span>
                    <Select tone="emerald" value={given._id} onChange={(e) => onDept?.(e.target.value)} className={`${selectClass} w-full`} aria-label="Class">{classes.map((d) => <option key={d._id} value={d._id}>{[d.code, d.name].filter(Boolean).join(' · ')}</option>)}</Select>
                </label>
                <label className="block sm:w-52"><span className="mb-1 block text-xs font-semibold text-slate-500">Semester</span>
                    <Select tone="emerald" value={String(semNow)} onChange={(e) => setSem(e.target.value)} className={`${selectClass} w-full`} aria-label="Semester"><option value="all">All semesters</option>{Array.from({ length: total }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Semester {n}</option>)}</Select>
                </label>
                <button type="button" className={btn.secondary} onClick={addSemester} disabled={adding || total >= 12} title={total >= 12 ? '12 semesters at most' : undefined}><Plus size={14} /> {adding ? 'Adding…' : 'Add semester'}</button>
                {semNow !== 'all' && <button type="button" className={`${btn.ghost} hover:text-red-600`} onClick={() => removeSemester(semNow, rows.length)} title="Remove this semester"><Trash2 size={14} /> Delete semester</button>}
                <button type="button" className={`${btn.primary} sm:ml-auto`} onClick={() => setDraft(blank(semNow === 'all' ? 1 : semNow))} disabled={!total || !!draft}><Plus size={14} /> Add subject</button>
            </Card>
            {list.loading && !list.data ? <Loading label="Loading subjects…" /> : list.error ? <ErrorNote onRetry={list.reload}>{list.error}</ErrorNote> : (
                <Card className="overflow-hidden !p-0">
                    {/* The same columns on a phone (2026-12-21): the table slides sideways inside its card; the page stays put. */}
                    <div className="relative overflow-x-auto overscroll-x-contain">
                        <table className="w-full min-w-[760px] text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50">
                                <tr><th className={`${th} w-12`}>No</th><th className={th}>Sub code</th><th className={th}>Subject</th><th className={th}>Semester</th><th className={th}>Type</th><th className={th}>Teacher</th><th className={th}>Credits</th><th className={`${th} text-right`}><span className="sr-only">Actions</span></th></tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {draft && !draft.id && formRow('')}
                                {rows.map((x, i) => (draft?.id === x._id ? formRow(i + 1) : (
                                    <tr key={x._id}>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-500">{i + 1}</td>
                                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-amber-700">{x.code || '—'}</td>
                                        <td className="px-4 py-3 font-semibold text-slate-900">{x.name}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">Semester {x.semester}</td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{KIND[x.kind] || 'Theory'}</td>
                                        <td className="px-4 py-3"><span className="flex flex-wrap gap-1">{x.teachers?.length ? x.teachers.map((t) => <span key={t._id} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">{t.name}</span>) : <span className="text-xs font-semibold text-amber-700">No teacher yet</span>}</span></td>
                                        <td className="whitespace-nowrap px-4 py-3 text-slate-600">{x.credits}</td>
                                        <td className="whitespace-nowrap px-2 py-2 text-right">
                                            <button type="button" className={btn.ghost} onClick={() => edit(x)} aria-label={`Edit ${x.name}`}><Pencil size={14} /> Edit</button>
                                            <button type="button" className={`${btn.ghost} hover:text-red-600`} onClick={() => remove(x)} aria-label={`Remove ${x.name}`}><Trash2 size={14} /></button>
                                        </td>
                                    </tr>
                                )))}
                                {!rows.length && !draft && <tr><td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500">{semNow === 'all' ? 'No subjects yet.' : `No subjects in Semester ${semNow} yet.`} Use Add subject to put the first one in.</td></tr>}
                            </tbody>
                            {rows.length > 0 && <tfoot className="border-t border-slate-200 bg-slate-50"><tr><td colSpan={6} className="px-4 py-2.5 text-xs font-semibold text-slate-500">{rows.length} subject{rows.length === 1 ? '' : 's'}</td><td className="px-4 py-2.5 text-sm font-bold text-slate-900">{credits}</td><td /></tr></tfoot>}
                        </table>
                    </div>
                </Card>
            )}
        </div>
    );
};

/* Times read 12-hour (1:00 PM, not 13:00) whatever the device is set to (2026-12-21); they are still kept as HH:MM. */
const BREAKS = { 'brk:lunch': 'Lunch break', 'brk:interval': 'Short break' };
const time12 = (t) => { const [h, m] = String(t || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}` : ''; };
/**
 * A time the head types (2026-12-21): hour and minute boxes that take digits only, the colon fixed between
 * them, and an AM/PM switch. Nothing else can be typed, so it cannot hold a time that is not one: the hour is
 * held to 1–12 and the minutes to 0–59 on leaving the box. Kept as HH:MM (24-hour), as before.
 */
const TimeEdit = ({ value, onChange, label, className = '' }) => {
    const [h24, m] = /^\d{1,2}:\d{2}$/.test(value || '') ? value.split(':').map(Number) : [9, 0];
    const pm = h24 >= 12; const h12 = h24 % 12 || 12;
    const [hh, setHh] = useState(null);
    const [mm, setMm] = useState(null);
    const put = (hour, min, isPm) => { const v = `${pad((hour % 12) + (isPm ? 12 : 0))}:${pad(min)}`; if (v !== value) onChange(v); };
    // Read from the box itself, not from state: moving on to the minutes leaves the box before the second digit has reached state.
    const leaveHour = (e) => { const t = e.target.value.replace(/\D/g, ''); const n = Number(t); if (t !== '' && n >= 1) put(Math.min(12, n), m, pm); setHh(null); };
    const leaveMin = (e) => { const t = e.target.value.replace(/\D/g, ''); if (t !== '') put(h12, Math.min(59, Number(t)), pm); setMm(null); };
    const digits = (e) => e.target.value.replace(/\D/g, '').slice(0, 2);
    const box = 'h-full w-[1.6em] bg-transparent p-0 font-bold tabular-nums text-slate-900 focus:outline-none';
    const onEnter = (e) => { if (e.key === 'Enter') e.target.blur(); };
    return (
        <span role="group" aria-label={label} className={`inline-flex h-8 items-center justify-center gap-0.5 rounded-md border border-slate-600 bg-white px-1 text-xs focus-within:border-emerald-600 ${className}`}>
            <input value={hh ?? String(h12)} onChange={(e) => { const v = digits(e); setHh(v); if (v.length === 2 || Number(v) > 1) e.target.nextElementSibling?.nextElementSibling?.focus(); }} onBlur={leaveHour} onKeyDown={onEnter} onFocus={(e) => e.target.select()}
                inputMode="numeric" aria-label={`${label}, hour`} className={`${box} text-right`} />
            <span aria-hidden="true" className="font-bold text-slate-900">:</span>
            <input value={mm ?? pad(m)} onChange={(e) => setMm(digits(e))} onBlur={leaveMin} onKeyDown={onEnter} onFocus={(e) => e.target.select()}
                inputMode="numeric" aria-label={`${label}, minutes`} className={`${box} text-left`} />
            <button type="button" onClick={() => put(h12, m, !pm)} aria-label={`${label}: ${pm ? 'PM' : 'AM'}, press to change`} className="rounded px-0.5 font-bold text-slate-900 hover:bg-slate-100">{pm ? 'PM' : 'AM'}</button>
        </span>
    );
};

/* ── Timetable ──────────────────────────────────────────────────────────── */
// One sheet for one semester or several at once (2026-12-21): under each day a row a class, as on a
// printed department timetable. The periods and their times are shared by the semesters on the sheet;
// each is still saved as its own timetable, so one can be opened and changed alone later.
const slotKey = (sem, d, p) => `${sem}|${d}-${p}`;
const Timetable = ({ dept }) => {
    const total = dept.semesters || 0;
    // Work not yet saved is kept on this device (2026-12-21): a refresh brings the sheet back as it was left.
    const draftKey = `yx3-timetable-draft:${dept._id}`;
    const readDraft = () => { try { return JSON.parse(localStorage.getItem(draftKey) || 'null'); } catch { return null; } };
    const dropDraft = () => { try { localStorage.removeItem(draftKey); } catch { /* storage is off: nothing kept, nothing to drop */ } };
    const [begun] = useState(readDraft);
    const [sems, setSems] = useState(() => (begun?.sems?.[0] >= 1 && begun.sems[0] <= total ? [begun.sems[0]] : [1]));
    // Sections too can be ticked together (2026-12-21): every semester with every section chosen is a class on the sheet.
    const [secs, setSecs] = useState(() => {
        if (!(dept.sections?.length > 1)) return [''];
        const kept = (begun?.secs || []).filter((x) => dept.sections.includes(x));
        return kept.length ? kept : [dept.sections[0]];
    });
    const classes = sems.flatMap((n) => secs.map((x) => `${n}~${x}`));
    const semOf = (c) => Number(c.split('~')[0]);
    const secOf = (c) => c.split('~')[1] || '';
    const secText = secs.filter(Boolean).join(', ');
    const [tick, setTick] = useState(0);
    const want = `${dept._id}:${classes.join(',')}:${tick}`;
    const [got, setGot] = useState({ key: '', full: '', data: null, error: '' });
    // A whole reload is for another semester or after saving; ticking a section only fetches that one class (2026-12-21).
    const fullKey = `${dept._id}:${sems[0]}:${tick}`;
    const [date, setDate] = useState(() => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
    const [periods, setPeriods] = useState(defaultPeriods());
    const [slots, setSlots] = useState({});
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [making, setMaking] = useState(false);
    const [secOpen, setSecOpen] = useState(false);
    const [note, setNote] = useState({ ok: '', error: '' });
    useEffect(() => {
        let live = true;
        const whole = got.full !== fullKey || !got.data;
        const need = whole ? classes : classes.filter((c) => !got.data[c]);
        Promise.all(need.map((c) => teacherApi.get('/campus/hod/timetable', { params: { departmentId: dept._id, semester: semOf(c), section: secOf(c) } }).then((r) => [c, r.data])))
            .then((rows) => {
                if (!live) return;
                if (!whole) {
                    // The sheet stays as it is; the new class's saved periods go in beside it, under anything already there.
                    setSlots((s) => ({ ...Object.fromEntries(rows.flatMap(([n, v]) => (v.timetable?.slots || []).map((x) => [slotKey(n, x.day, x.p), { subjectId: x.brk ? `brk:${x.brk}` : String(x.subjectId), room: x.room || '' }]))), ...s }));
                    setGot((g) => ({ key: want, full: fullKey, data: { ...g.data, ...Object.fromEntries(rows) }, error: '' }));
                    return;
                }
                const data = Object.fromEntries(rows);
                const first = rows.map(([, v]) => v.timetable).find((t) => t?.periods?.length);
                setPeriods(first ? first.periods.map((x) => ({ start: x.start || '', end: x.end || '' })) : defaultPeriods());
                setSlots(Object.fromEntries(rows.flatMap(([n, v]) => (v.timetable?.slots || []).map((x) => [slotKey(n, x.day, x.p), { subjectId: x.brk ? `brk:${x.brk}` : String(x.subjectId), room: x.room || '' }]))));
                const dated = rows.map(([, v]) => v.timetable?.date).find(Boolean);
                if (dated) setDate(dated);
                setDirty(false);
                // Unsaved work left on this sheet before a refresh goes back on top of what the server has.
                const draft = readDraft();
                if (draft?.classes === classes.join(',') && Array.isArray(draft.periods) && draft.periods.length && draft.slots) {
                    setPeriods(draft.periods); setSlots(draft.slots); if (draft.date) setDate(draft.date);
                    setDirty(true);
                }
                setGot({ key: want, full: fullKey, data, error: '' });
            })
            .catch((err) => { if (live) setGot({ key: want, full: '', data: null, error: messageOf(err, 'Could not load the timetable.') }); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [want]);
    const loading = got.key !== want;
    useEffect(() => {
        if (!dirty || loading) return;
        try { localStorage.setItem(draftKey, JSON.stringify({ sems, secs, classes: classes.join(','), periods, slots, date })); } catch { /* storage is full or off: the sheet still works */ }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dirty, loading, periods, slots, date, want]);
    const subjectsOf = (n) => got.data?.[n]?.subjects || [];
    const anySubjects = classes.some((n) => subjectsOf(n).length);
    const many = classes.length > 1;
    // A clear gap before the section letter (SEM 1   A); `gap` is plain spaces for the PDF, which keeps them.
    const className = (c, gap = '\u00a0\u00a0\u00a0') => `SEM ${semOf(c)}${secOf(c) ? `${gap}${secOf(c)}` : ''}`;
    // An ink a subject, the same in every class's row (2026-12-21); a break is a light band with black lettering.
    const ink = (n, id) => (BREAKS[id] ? 'text-black' : TINTS[Math.max(0, subjectsOf(n).findIndex((x) => x._id === id)) % TINTS.length]);
    const change = (fn) => { fn(); setDirty(true); setNote({ ok: '', error: '' }); };
    const pick = (n) => {
        if (n === sems[0] || (dirty && !window.confirm('Change the semester? Changes you have not saved are lost.'))) return;
        dropDraft(); setNote({ ok: '', error: '' }); setSems([n]);
    };
    const pickSection = (v) => {
        const next = secs.includes(v) ? secs.filter((x) => x !== v) : dept.sections.filter((x) => x === v || secs.includes(x));
        const gone = secs.includes(v);
        if (!next.length || (gone && dirty && !window.confirm(`Take Section ${v} off the sheet? Its changes you have not saved are lost.`))) return;
        const c = `${sems[0]}~${v}`;
        // At once, with no reload: a class leaving takes its periods with it; one joining gets the sheet's breaks.
        setSlots((s) => {
            if (gone) return Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith(`${c}|`)));
            const out = { ...s };
            strip.forEach((b, i) => { if (b) DAYS.forEach(([d]) => { out[slotKey(c, d, i + 1)] = { subjectId: s[slotKey(classes[0], 1, i + 1)].subjectId, room: '' }; }); });
            return out;
        });
        // Forgotten when it leaves, so ticking it again reads its saved timetable afresh.
        if (gone) setGot((g) => ({ ...g, data: g.data && Object.fromEntries(Object.entries(g.data).filter(([k]) => k !== c)) }));
        setNote({ ok: '', error: '' }); setSecs(next);
    };
    // A break is for the whole week and every class on the sheet: choosing one fills that period, and it shows as one strip.
    const setSlot = (n, d, p, v) => change(() => setSlots((s) => {
        const next = { ...s };
        if (BREAKS[v.subjectId]) classes.forEach((m) => DAYS.forEach(([dd]) => { next[slotKey(m, dd, p)] = { subjectId: v.subjectId, room: '' }; }));
        else if (!v.subjectId) delete next[slotKey(n, d, p)]; else next[slotKey(n, d, p)] = v;
        return next;
    }));
    const periodOf = (k) => Number(k.split('-')[1]);
    const clearPeriod = (i) => change(() => setSlots((s) => Object.fromEntries(Object.entries(s).filter(([k]) => periodOf(k) !== i + 1))));
    const setTime = (i, k, v) => change(() => setPeriods((ps) => ps.map((x, j) => (j === i ? { ...x, [k]: v } : x))));
    const addPeriod = () => change(() => setPeriods((ps) => { const [h, m] = (ps[ps.length - 1]?.end || '15:00').split(':').map(Number); const st = h * 60 + m + 5; return [...ps, { start: clock(st), end: clock(st + 50) }].slice(0, 12); }));
    // The last teaching period goes, and with it a break left standing at the end of the day.
    const removePeriod = () => change(() => {
        let keep = periods.length - 1;
        while (keep > 1 && strip[keep - 1]) keep -= 1;
        setPeriods((ps) => ps.slice(0, keep)); setSlots((s) => Object.fromEntries(Object.entries(s).filter(([k]) => periodOf(k) <= keep)));
    });
    // The red + on the line between two periods (2026-12-21): puts a short break or the lunch break there, with its own times.
    const mins = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m; };
    const [brk, setBrk] = useState(null);   // { after, kind, start, end, error }
    // A strip is too thin for time boxes: clicking it opens the same popup to change its kind and times.
    const editBreak = (i) => setBrk({ edit: i, after: i - 1, kind: slots[slotKey(classes[0], 1, i + 1)]?.subjectId || 'brk:interval', start: periods[i].start, end: periods[i].end, error: '' });
    const openBreak = (i) => { const start = periods[i].end || '11:00'; setBrk({ after: i, kind: 'brk:interval', start, end: clock(mins(start) + 15), error: '' }); };
    const addBreak = () => {
        if (!brk.start || !brk.end || brk.end <= brk.start) { setBrk({ ...brk, error: 'The break must end after it starts.' }); return; }
        const before = periods[brk.after];
        if (brk.after >= 0 && before?.end && brk.start < before.end) { setBrk({ ...brk, error: `The break cannot start before period ${num[brk.after]} ends (${time12(before.end)}).` }); return; }
        if (mins(brk.end) - mins(brk.start) > 180) { setBrk({ ...brk, error: 'A break can be 3 hours at most.' }); return; }
        if (brk.edit !== undefined) {
            const next = periods[brk.edit + 1];
            if (next?.start && brk.end > next.start) { setBrk({ ...brk, error: `The break cannot run past ${time12(next.start)}, when the next period starts.` }); return; }
            change(() => {
                setPeriods((ps) => ps.map((x, j) => (j === brk.edit ? { start: brk.start, end: brk.end } : x)));
                setSlots((s) => { const out = { ...s }; classes.forEach((n) => DAYS.forEach(([d]) => { out[slotKey(n, d, brk.edit + 1)] = { subjectId: brk.kind, room: '' }; })); return out; });
            });
            setBrk(null); return;
        }
        const at = brk.after + 1;   // the new period's place, counting from 0
        change(() => {
            // Later periods move on by whatever the break runs into them, keeping their lengths.
            const push = Math.max(0, mins(brk.end) - mins(periods[at]?.start || brk.end));
            setPeriods((ps) => [...ps.slice(0, at), { start: brk.start, end: brk.end }, ...ps.slice(at).map((x) => (push && x.start && x.end ? { start: clock(mins(x.start) + push), end: clock(mins(x.end) + push) } : x))]);
            setSlots((s) => {
                const next = Object.fromEntries(Object.entries(s).map(([k, v]) => { const [sem, rest] = k.split('|'); const [d, pp] = rest.split('-').map(Number); return [slotKey(sem, d, pp > at ? pp + 1 : pp), v]; }));
                classes.forEach((n) => DAYS.forEach(([d]) => { next[slotKey(n, d, at + 1)] = { subjectId: brk.kind, room: '' }; }));
                return next;
            });
        });
        setBrk(null);
    };
    // Fill (2026-12-21): every free period gets a subject, taken in turn so a class's day is mixed. Set periods are left alone.
    const fillFree = () => change(() => setSlots((s) => {
        const next = { ...s };
        classes.forEach((c, ci) => { const list = subjectsOf(c); if (!list.length) return; DAYS.forEach(([d]) => periods.forEach((_, i) => {
            const key = slotKey(c, d, i + 1);
            if (!next[key]) next[key] = { subjectId: String(list[(d * 2 + i + ci) % list.length]._id), room: '' };
        })); });
        return next;
    }));
    const strip = periods.map((_, i) => { const b = slots[slotKey(classes[0], 1, i + 1)]?.subjectId; return BREAKS[b] && classes.every((n) => DAYS.every(([d]) => slots[slotKey(n, d, i + 1)]?.subjectId === b)) ? BREAKS[b] : ''; });
    const filled = Object.keys(slots).filter((k) => !strip[periodOf(k) - 1]).length;
    // Teaching periods are numbered without the breaks (1, 2, break, 3, 4), as on a printed timetable; a break is 0.
    const num = strip.reduce((list, v) => [...list, v ? 0 : list.filter(Boolean).length + 1], []);
    // The red + stands after every second teaching period, where no break follows yet.
    // Periods a day counts lessons only (2026-12-21): a short break or the lunch break is not a period.
    const taught = num.filter(Boolean).length;
    const canBreak = (i) => num[i] > 0 && num[i] % 2 === 0 && i < periods.length - 1 && !strip[i + 1] && periods.length < 12;
    const save = async () => {
        // Times in order before anything is sent: each period ends after it starts and starts no earlier than the one before ends.
        for (const [i, x] of periods.entries()) {
            const name = strip[i] ? `The ${strip[i].toLowerCase()}` : `Period ${num[i]}`;
            if (!x.start || !x.end || x.end <= x.start) { setNote({ ok: '', error: `${name} must end after it starts.` }); return; }
            if (i && periods[i - 1].end > x.start) { setNote({ ok: '', error: `${name} starts at ${time12(x.start)}, before the one before it ends (${time12(periods[i - 1].end)}).` }); return; }
        }
        setSaving(true); setNote({ ok: '', error: '' });
        try {
            for (const n of classes) {
                const mine = Object.entries(slots).filter(([k]) => k.startsWith(`${n}|`)).map(([k, v]) => { const [d, pp] = k.split('|')[1].split('-').map(Number); return { day: d, p: pp, ...v }; });
                const body = { departmentId: dept._id, semester: semOf(n), section: secOf(n), date, periods, slots: mine };
                // The server not answering (restarting, a dropped connection) gets two more tries before the head is told.
                for (let go = 0; ; go += 1) {
                    try { await teacherApi.put('/campus/hod/timetable', body); break; }
                    catch (err) { if (err?.response || go >= 2) throw err; await new Promise((r) => setTimeout(r, 2500)); }
                }
            }
            setNote({ ok: `Timetable saved for semester ${sems.join(', ')}${secText ? `, section ${secText}` : ''}. Students see it on their Institution page.`, error: '' });
            dropDraft(); setDirty(false); setTick((t) => t + 1);
        } catch (err) { setNote({ ok: '', error: err?.response ? messageOf(err, 'The timetable could not be saved.') : 'The server did not answer, so nothing was saved. Your timetable is still here; press Save timetable again in a moment.' }); } finally { setSaving(false); }
    };
    // The sheet as it is on screen, as a landscape PDF. The library loads only when asked for.
    const download = async () => {
        if (making) return;
        setMaking(true);
        try {
            const [{ jsPDF }, { default: autoTable }, { saveBlob }] = await Promise.all([import('jspdf'), import('jspdf-autotable'), import('../../native/saveFile')]);
            const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
            const wide = doc.internal.pageSize.getWidth();
            const BLACK = [0, 0, 0];
            const INK = [[217, 164, 0], [255, 0, 0], [88, 28, 135], [14, 165, 233], [0, 0, 128], [20, 83, 45], [124, 45, 18], [17, 94, 89], [131, 24, 67], [49, 46, 129]];
            const CLASS_INK = [[255, 0, 0], [0, 0, 128], [88, 28, 135], [20, 83, 45], [124, 45, 18], [17, 94, 89], [131, 24, 67], [49, 46, 129]];
            const grey = [241, 245, 249];
            const BAND = [255, 255, 255];   // a break is a thin white strip, its name in pure red
            const RED = [255, 0, 0];
            doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(0, 0, 0);
            doc.text(`${String(dept.name || dept.code || 'Department').toUpperCase()} - TIME TABLE`, wide / 2, 44, { align: 'center' });
            doc.setFontSize(11);
            doc.text([`Class: ${dept.code || dept.name}`, `Semester ${sems.join(', ')}`, secText && `Section ${secText}`, date && `Date: ${new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join('   |   '), wide / 2, 62, { align: 'center' });
            const head = { fontStyle: 'bold', textColor: BLACK, fillColor: grey };
            const small = classes.length > 2 || periods.length > 8;
            autoTable(doc, {
                startY: 78, margin: { left: 30, right: 30 }, theme: 'grid',
                head: [
                    [{ content: 'PERIOD', colSpan: 2, styles: head }, ...periods.map((_, i) => ({ content: strip[i] ? '' : String(num[i]), styles: { ...head, fontSize: 12, ...(strip[i] ? { fillColor: BAND } : {}) } }))],
                    [{ content: 'DAY', styles: head }, { content: 'CLASS', styles: head }, ...periods.map((x, i) => ({ content: strip[i] ? '' : `${time12(x.start)} -\n${time12(x.end)}`, styles: strip[i] ? { ...head, fillColor: BAND } : head }))],
                ],
                body: DAYS.flatMap(([d, , name], row) => classes.map((n, k) => [
                    ...(k ? [] : [{ content: name.toUpperCase(), rowSpan: classes.length, styles: { fontStyle: 'bold', textColor: BLACK, fillColor: grey } }]),
                    { content: className(n, '   '), styles: { fontStyle: 'bold', textColor: many ? CLASS_INK[k % CLASS_INK.length] : BLACK } },
                    ...periods.flatMap((_, i) => {
                        if (strip[i]) return row || k ? [] : [{ content: strip[i].toUpperCase().split('').join('\n'), rowSpan: DAYS.length * classes.length, styles: { fontStyle: 'bold', fontSize: 9, textColor: RED, cellPadding: 2, fillColor: BAND } }];
                        const x = slots[slotKey(n, d, i + 1)]; const list = subjectsOf(n); const at = x ? list.findIndex((v) => v._id === x.subjectId) : -1;
                        if (x && BREAKS[x.subjectId]) return [{ content: BREAKS[x.subjectId].toUpperCase(), styles: { fontStyle: 'bold', textColor: RED } }];
                        if (at < 0) return [''];
                        const sub = list[at]; const name2 = String(sub.name).toUpperCase();
                        return [{ content: many ? name2 : [name2, sub.code].filter(Boolean).join('\n'), styles: { fontStyle: 'bold', textColor: INK[at % INK.length] } }];
                    }),
                ])),
                styles: { font: 'helvetica', fontSize: small ? 7 : 9, cellPadding: small ? 3 : 5, halign: 'center', valign: 'middle', lineColor: BLACK, lineWidth: 0.8, textColor: BLACK, minCellHeight: Math.max(14, Math.min(46, Math.floor(400 / (DAYS.length * classes.length)))), overflow: 'linebreak' },
                headStyles: { minCellHeight: 24 },
                columnStyles: { 0: { cellWidth: 78 }, 1: { cellWidth: 54 }, ...Object.fromEntries(strip.map((v, i) => [i + 2, v ? { cellWidth: 20 } : {}])) },
            });
            doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(71, 85, 105);
            doc.text(`Downloaded ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`, wide - 30, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
            await saveBlob(doc.output('blob'), `timetable-${dept.code || dept.name}-sem${sems.join('-')}${secText ? `-${secs.join('')}` : ''}.pdf`, { title: 'Class timetable' });
        } catch { setNote({ ok: '', error: 'The timetable could not be downloaded. Try again.' }); }
        finally { setMaking(false); }
    };
    const side = 'border-r border-slate-800 px-3 py-2 text-left text-xs font-extrabold uppercase tracking-wider text-slate-900';
    const options = (n) => (
        <>
            <option value="">— Free —</option>
            {subjectsOf(n).map((x) => <option key={x._id} value={x._id}>{`${x.code ? `${x.code} · ` : ''}${x.name}`.toUpperCase()}</option>)}
        </>
    );
    return (
        <>
            <Card className="mb-4 grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
                {/* One semester at a time; sections are ticked, one or several (2026-12-21). */}
                <label className="col-span-2 block sm:col-auto"><span className="mb-1 block text-xs font-semibold text-slate-500">Semester</span>
                    <Select tone="emerald" value={sems[0]} onChange={(e) => pick(Number(e.target.value))} className={`${selectClass} w-full sm:w-52`}>{Array.from({ length: total }, (_, i) => i + 1).map((n) => <option key={n} value={n}>Semester {n}</option>)}</Select></label>
                {dept.sections?.length > 1 && (
                    <div className="relative col-span-2 sm:col-auto"><span className="mb-1 block text-xs font-semibold text-slate-500">Section</span>
                        <button type="button" onClick={() => setSecOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={secOpen} className={`${selectClass} flex w-full items-center justify-between gap-2 text-left sm:w-48`}>
                            <span className="truncate">{secs.length === dept.sections.length ? 'All sections' : `Section ${secText}`}</span><ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-slate-500 transition-transform ${secOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {secOpen && (
                            <>
                                <div className="fixed inset-0 z-20" onClick={() => setSecOpen(false)} aria-hidden="true" />
                                <ul role="listbox" aria-multiselectable="true" aria-label="Sections" className="absolute left-0 top-full z-30 mt-1 max-h-72 w-full min-w-48 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                                    {dept.sections.map((x) => (
                                        <li key={x} role="option" aria-selected={secs.includes(x)}>
                                            <label className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm ${secs.includes(x) ? 'bg-emerald-50 font-semibold text-emerald-900' : 'hover:bg-slate-50'}`}>
                                                <input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={secs.includes(x)} onChange={() => pickSection(x)} /> Section {x}
                                            </label>
                                        </li>
                                    ))}
                                    <li className="border-t border-slate-100 px-2.5 pb-1 pt-2 text-[11px] text-slate-500">Tick more than one to set them on one sheet.</li>
                                </ul>
                            </>
                        )}
                    </div>
                )}
                <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-500">Date</span>
                    <input type="date" value={date} onChange={(e) => change(() => setDate(e.target.value))} className={`${inputClass} sm:w-44`} /></label>
                <div className="col-span-2 sm:col-auto"><span className="mb-1 block text-xs font-semibold text-slate-500">Periods a day</span>
                    <div className="flex items-center gap-2">
                        <button type="button" className={`${btn.secondary} !px-2.5`} onClick={removePeriod} disabled={taught <= 1} aria-label="One period fewer"><Minus size={14} /></button>
                        <span className="w-6 text-center text-sm font-bold tabular-nums">{taught}</span>
                        <button type="button" className={`${btn.secondary} !px-2.5`} onClick={addPeriod} disabled={periods.length >= 12} aria-label="One period more"><Plus size={14} /></button>
                        <button type="button" className={btn.ghost} onClick={() => { if (window.confirm('Clear every period? Nothing changes for students until you save.')) change(() => setSlots({})); }} disabled={!filled}><Eraser size={14} /> Clear</button>
                        <button type="button" className={btn.ghost} onClick={fillFree} disabled={loading || !anySubjects} title="Put a subject in every free period"><BookOpen size={14} /> Fill free periods</button>
                    </div>
                </div>
                <div className="col-span-2 flex gap-2 sm:col-auto sm:ml-auto">
                    <button type="button" className={`${btn.secondary} flex-1 sm:flex-none`} onClick={download} disabled={!filled || making}><Download size={15} /> {making ? 'Preparing…' : 'Download'}</button>
                    <button type="button" className={`${btn.primary} flex-1 sm:flex-none`} onClick={save} disabled={saving || !dirty || loading || !got.data}><Save size={15} /> {saving ? 'Saving…' : 'Save timetable'}</button>
                </div>
            </Card>
            <OkNote>{note.ok}</OkNote>
            <ErrorNote>{note.error}</ErrorNote>
            {loading && !got.data ? <Loading label="Loading the timetable…" /> : got.error ? <ErrorNote onRetry={() => setTick((t) => t + 1)}>{got.error}</ErrorNote> : loading && got.full !== fullKey ? <Loading label="Loading the timetable…" /> : !anySubjects ? (
                <Card><EmptyState icon={CalendarRange} title={`No subjects in semester ${sems.join(', ')} yet`} color="amber">Add them in the Subjects tab first; then place them in the week here.</EmptyState></Card>
            ) : (
                <>
                {/* The same sheet on a phone (2026-12-21): the coloured grid, sliding sideways inside its card. */}
                <Card className="overflow-hidden !p-0">
                    <p className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600"><b className="text-slate-900">Semester {sems.join(', ')}{secText ? ` · Section ${secText}` : ''}</b> · {filled} of {num.filter(Boolean).length * 6 * classes.length} periods set{dirty ? ' · unsaved changes' : ''}</p>
                    <div className="relative overflow-x-auto overscroll-x-contain">
                        <table className="w-full border-collapse border-t border-slate-800 text-sm" style={{ minWidth: `${250 + strip.reduce((t, v) => t + (v ? 40 : 180), 0)}px` }}>
                            {/* Period numbers on top, their times under them; then under each day a row a class. */}
                            <thead>
                                <tr className="bg-slate-50">
                                    <th scope="row" colSpan={2} className={`${side} border-b`}>Period</th>
                                    {periods.map((_, i) => (strip[i]
                                        ? <th key={i} scope="col" className="w-10 border-b border-l border-slate-800 bg-white px-0 py-1 text-center"><button type="button" onClick={() => clearPeriod(i)} title={`Remove the ${strip[i].toLowerCase()}`} aria-label={`Remove the ${strip[i].toLowerCase()}`} className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 size={13} /></button></th>
                                        : (
                                            <th key={i} scope="col" className="relative border-b border-l border-slate-800 px-2 py-2 text-center text-lg font-black text-black">{num[i]}
                                                {/* On the line after every second period, where no break stands yet. */}
                                                {canBreak(i) && (
                                                    <button type="button" onClick={() => openBreak(i)} title={`Add a short break or lunch break after period ${num[i]}`} aria-label={`Add a short break or lunch break after period ${num[i]}`}
                                                        className="absolute right-0 top-1/2 z-10 flex h-2.5 w-2.5 -translate-y-1/2 translate-x-1/2 items-center justify-center bg-slate-50 text-red-600 hover:text-red-800"><Plus size={9} strokeWidth={4} /></button>
                                                )}
                                            </th>
                                        )))}
                                </tr>
                                <tr>
                                    <th scope="col" className={`${side} w-32 border-b-2 bg-white align-bottom`}><span className="block">Time</span><span className="mt-2 block border-t border-slate-800 pt-2">Day</span></th>
                                    <th scope="col" className={`${side} w-24 border-b-2 bg-white align-bottom`}>Class</th>
                                    {periods.map((x, i) => (
                                        strip[i] ? <th key={i} className="w-10 border-b-2 border-l border-slate-800 bg-white" /> : (
                                        <th key={i} className="border-b-2 border-l border-slate-800 px-2 py-2 align-middle">
                                            <span className="flex items-center gap-1">
                                                <TimeEdit value={x.start} onChange={(v) => setTime(i, 'start', v)} label={`Period ${i + 1} starts`} className="w-full min-w-0" />
                                                <span className="font-bold text-slate-900">–</span>
                                                <TimeEdit value={x.end} onChange={(v) => setTime(i, 'end', v)} label={`Period ${i + 1} ends`} className="w-full min-w-0" />
                                            </span>
                                        </th>
                                        )
                                    ))}
                                </tr>
                            </thead>
                            <tbody>{DAYS.map(([d, , long]) => classes.map((n, k) => (
                                <tr key={`${d}-${n}`}>
                                    {k === 0 && <th scope="rowgroup" rowSpan={classes.length} className="border-b-2 border-r border-slate-800 bg-white px-3 py-2 text-left font-extrabold uppercase text-slate-900">{long}</th>}
                                    <th scope="row" className={`whitespace-nowrap border-r border-slate-800 bg-white px-3 py-2 text-left text-xs font-extrabold ${k === classes.length - 1 ? 'border-b-2' : 'border-b'} ${many ? CLASS_TINTS[k % CLASS_TINTS.length] : 'text-slate-900'}`}>{className(n)}</th>
                                    {periods.map((_, i) => {
                                        const key = slotKey(n, d, i + 1); const v = slots[key];
                                        // A week-long break: one tall cell from the first row down, its name written top to bottom.
                                        if (strip[i]) return d !== 1 || k ? null : (
                                            <td key={key} rowSpan={DAYS.length * classes.length} className="w-10 border-b-2 border-l border-r border-slate-800 bg-white p-0 text-center align-middle">
                                                <button type="button" onClick={() => editBreak(i)} title={`${strip[i]}: ${time12(periods[i].start)} – ${time12(periods[i].end)}. Click to change.`} className="inline-flex h-full w-full flex-col items-center justify-center py-2 text-sm font-extrabold leading-tight text-[#ff0000] hover:bg-red-50" aria-label={`${strip[i]}, ${time12(periods[i].start)} to ${time12(periods[i].end)}. Change`}>{strip[i].toUpperCase().split('').map((ch, j) => <span key={j} aria-hidden="true">{ch === ' ' ? ' ' : ch}</span>)}</button>
                                            </td>
                                        );
                                        return (
                                            <td key={key} className={`border-l border-slate-800 bg-white p-2 align-top ${k === classes.length - 1 ? 'border-b-2' : 'border-b'}`}>
                                                <div className={v ? ink(n, v.subjectId) : 'text-slate-700'}>
                                                    <Select tone="emerald" value={v?.subjectId || ''} onChange={(e) => setSlot(n, d, i + 1, { subjectId: e.target.value, room: v?.room || '' })} aria-label={`${long}, ${className(n)}, period ${i + 1}`} className="w-full cursor-pointer bg-transparent text-[13px] font-black tracking-wide focus:outline-none">{options(n)}</Select>
                                                </div>
                                            </td>
                                        );
                                    })}
                                </tr>
                            )))}</tbody>
                        </table>
                    </div>
                </Card>
                </>
            )}
            {brk && (
                <Modal title={brk.edit !== undefined ? 'Change this break' : `Add a break after period ${num[brk.after]}`} onClose={() => setBrk(null)} labelId="tt-break-title"
                    footer={<><button type="button" className={btn.secondary} onClick={() => setBrk(null)}>Cancel</button>{brk.edit !== undefined && <button type="button" className={`${btn.ghost} mr-auto hover:text-red-600`} onClick={() => { clearPeriod(brk.edit); setBrk(null); }}><Trash2 size={14} /> Remove break</button>}<button type="button" className={btn.primary} onClick={addBreak}>{brk.edit !== undefined ? 'Save' : 'Add break'}</button></>}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="sm:col-span-2"><Field id="tt-break-kind" label="Break"><Select tone="emerald" id="tt-break-kind" value={brk.kind} onChange={(e) => setBrk({ ...brk, kind: e.target.value, end: clock(mins(brk.start) + (e.target.value === 'brk:lunch' ? 45 : 15)), error: '' })} className={`${selectClass} w-full`}><option value="brk:interval">Short break</option><option value="brk:lunch">Lunch break</option></Select></Field></div>
                        <Field id="tt-break-from" label="From"><TimeEdit value={brk.start} onChange={(v) => setBrk((b) => ({ ...b, start: v, end: clock(mins(v) + Math.max(5, mins(b.end) - mins(b.start))), error: '' }))} label="Break starts" className="!h-10 w-full !text-sm" /></Field>
                        <Field id="tt-break-to" label="To"><TimeEdit value={brk.end} onChange={(v) => setBrk((b) => ({ ...b, end: v, error: '' }))} label="Break ends" className="!h-10 w-full !text-sm" /></Field>
                        <p className="text-xs text-slate-500 sm:col-span-2">It applies to every day and every class on this sheet; later periods move on if the break runs into them.</p>
                        {brk.error && <div className="sm:col-span-2"><ErrorNote>{brk.error}</ErrorNote></div>}
                    </div>
                </Modal>
            )}
        </>
    );
};

export default function Department() {
    const [info, setInfo] = useState({ loading: true, depts: [], error: '' });
    // Read again after the head adds a semester, so every tab has the new count.
    const [again, setAgain] = useState(0);
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus').then((r) => { if (live) setInfo({ loading: false, depts: r.data?.hodOf || [], error: '' }); })
            .catch((err) => { if (live) setInfo({ loading: false, depts: [], error: messageOf(err, 'Could not load your department.') }); });
        return () => { live = false; };
    }, [again]);
    const [deptId, setDeptId] = useState('');
    // Each part is its own item in the sidebar's Department section (2026-11-14): /teacher/department/:part.
    const tab = useParams().part || 'subjects';
    const dept = info.depts.find((d) => d._id === deptId) || info.depts[0];
    const TABS = [['subjects', 'Subjects', BookOpen, 'from-emerald-400 to-teal-600'], ['attendance', 'Attendance', CalendarCheck, 'from-teal-400 to-emerald-600'], ['timetable', 'Timetable', CalendarRange, 'from-sky-400 to-blue-600'], ['announcements', 'Announcements', Megaphone, 'from-amber-400 to-orange-500'], ['students', 'Students', GraduationCap, 'from-indigo-400 to-violet-600'], ['teachers', 'Teachers', Users, 'from-rose-400 to-pink-600'], ['mentors', 'Mentors', Orbit, 'from-cyan-400 to-sky-600'], ['ranking', 'X3 Ranking', Trophy, 'from-amber-400 to-orange-500']];
    // Only attendance is open (2026-11-14), with the subjects and teachers it needs; the rest is locked.
    const LOCKED = {};
    return (
        <div className="space-y-5">
            <PageHeader icon={Megaphone} color="amber" title="My department" subtitle={dept ? `${dept.name} · Head of department. Run its subjects and teachers, timetable and announcements.` : 'For the head of a department.'}
                actions={info.depts.length > 1 && <Select tone="emerald" value={dept?._id || ''} onChange={(e) => setDeptId(e.target.value)} className={`${selectClass} w-full sm:w-56`} aria-label="Department">{info.depts.map((d) => <option key={d._id} value={d._id}>{d.name}</option>)}</Select>} />
            {info.loading ? <Loading label="Loading your department…" /> : info.error ? <ErrorNote>{info.error}</ErrorNote> : !dept ? (
                <Card><EmptyState icon={Megaphone} title="You are not a head of department" color="amber">Your organization chooses the head of each department in Campus → Departments.</EmptyState></Card>
            ) : (
                <>
                    {LOCKED[tab] ? (
                        // Locked for now, but shown whole (2026-11-14): the real page, greyed, under a lock.
                        tab === 'timetable' ? <LockedPreview title="Timetable"><Timetable key={dept._id} dept={dept} /></LockedPreview>
                            : tab === 'announcements' ? <LockedPreview title="Announcements"><Announcements key={dept._id} dept={dept} /></LockedPreview>
                                : tab === 'teachers' ? <LockedPreview title="Teachers"><Teachers key={dept._id} dept={dept} /></LockedPreview>
                                    : <Card><LockedPage icon={TABS.find((t) => t[0] === tab)?.[2]} title={TABS.find((t) => t[0] === tab)?.[1]} text={LOCKED[tab]} /></Card>
                    ) : tab === 'attendance' ? <Students key={`a-${dept._id}`} dept={dept} view="attendance" /> : tab === 'mentors' ? <Mentors key={`m-${dept._id}`} dept={dept} /> : tab === 'ranking' ? <Ranking key={`r-${dept._id}`} dept={dept} /> : tab === 'students' ? <Students key={dept._id} dept={dept} /> : tab === 'teachers' ? <Teachers key={dept._id} dept={dept} /> : tab === 'subjects' ? <Subjects key={dept._id} dept={dept} depts={info.depts} onDept={setDeptId} onChanged={() => setAgain((n) => n + 1)} /> : tab === 'announcements' ? <Announcements key={dept._id} dept={dept} /> : <Timetable key={dept._id} dept={dept} />}
                </>
            )}
        </div>
    );
}
