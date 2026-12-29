/**
 * Exam Timetable (HOD → Exam management): every paper of the department's examinations — in a month calendar or a table — with conflicts found by the server (the same students, a room or an invigilator twice at
 * once, a paper outside the examination's dates, subjects with no time yet). The head schedules an examination's
 * papers in a drawer, saves a draft or publishes; and downloads (PDF, Excel) or prints the timetable.
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Plus, CalendarRange, CalendarClock, CalendarDays, AlertTriangle, Pencil, Trash2, Download, Printer, ChevronLeft, ChevronRight,
    Send, Save, Clock, MapPin, UserRound, Table2, LayoutGrid
} from 'lucide-react';
import Select from '../../components/Select';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import { printDocs, esc } from '../../campus/print';
import {
    Shell, DeptGate, Toolbar, Filter, Table, RowActions, IconBtn, Status, Drawer
} from './shared';
import { useDepartment, useHod, hodSend, fmtDate, fmtDay, fmtTime, addMinutes, minutesBetween, todayIST, useExamList } from './examKit';

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (date, n) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const ISSUE = { students: 'Student clash', room: 'Room clash', invigilator: 'Invigilator clash', range: 'Outside exam period', time: 'Time error', unscheduled: 'Not scheduled' };

/** A field with its error under it. */
const Fe = ({ msg, children, className = '' }) => <div className={`min-w-0 ${className}`}>{children}{msg && <p className="mt-1 text-[11px] font-semibold text-rose-600">{msg}</p>}</div>;

// ── The editor ──────────────────────────────────────────────────────────────
const Editor = ({ dept, examId: startId, exams, teachers, onClose, onSaved }) => {
    const [examId, setExamId] = useState(startId || exams.find((e) => e.writable)?._id || '');
    const detail = useHod(dept, examId ? `/exams/${examId}` : null);
    const e = detail.data?.exam;
    const [edits, setEdits] = useState({});   // examId → the rows as edited
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [conflicts, setConflicts] = useState([]);
    // Every subject, scheduled or not, so nothing is left out; edits kept per examination.
    const rows = e && e._id === examId ? edits[examId] || e.subjects.map((s) => ({ subjectId: s._id, name: s.name, code: s.code, duration: s.duration, on: true, date: s.slot?.date || '', start: s.slot?.start || '', end: s.slot?.end || '', room: s.slot?.room || '', invigilatorId: s.slot?.invigilatorId || '', instructions: s.slot?.instructions || '' })) : null;
    const setRows = (fn) => setEdits((m) => ({ ...m, [examId]: fn(rows) }));
    const current = detail.data?.exam;
    const set = (i, k, v) => setRows((list) => list.map((r, j) => {
        if (j !== i) return r;
        const n = { ...r, [k]: v };
        if (k === 'start' && v) n.end = addMinutes(v, r.duration || current?.duration || 180);
        return n;
    }));
    const live = (rows || []).filter((r) => r.on);
    // A first look before the server's: two papers of this examination at the same time.
    const local = [];
    live.forEach((a, i) => live.slice(i + 1).forEach((b) => { if (a.date && a.date === b.date && a.start && b.start && a.start < b.end && b.start < a.end) local.push(`${a.name} and ${b.name} overlap on ${fmtDate(a.date)}.`); }));
    const outside = live.filter((r) => r.date && current?.startDate && (r.date < current.startDate || (current.endDate && r.date > current.endDate)));
    const issueOf = (id) => conflicts.filter((c) => c.subjectId === id);
    // Every field checked before anything is sent (2026-12-23, the user); the server checks the same again.
    const [tried, setTried] = useState(false);
    const today = todayIST();
    const saved = Object.fromEntries((e?.subjects || []).map((x) => [x._id, x.slot?.date || '']));
    const ROOM = /^[\p{L}\p{N}][\p{L}\p{N}\s\-/.,#()&]*$/u;
    const fieldErrors = {};
    live.forEach((r) => {
        const x = {};
        if (!r.date) x.date = 'Choose the date.';
        else if (current?.startDate && r.date < current.startDate) x.date = `Before the examination starts (${fmtDate(current.startDate)}).`;
        else if (current?.endDate && r.date > current.endDate) x.date = `After the examination ends (${fmtDate(current.endDate)}).`;
        else if (r.date < today && r.date !== saved[r.subjectId]) x.date = 'This date has passed.';
        if (!r.start) x.start = 'Set the start time.';
        if (!r.end) x.end = 'Set the end time.';
        else if (r.start && r.end <= r.start) x.end = 'Must be after the start.';
        else if (r.start && minutesBetween(r.start, r.end) < 10) x.end = 'At least 10 minutes.';
        else if (r.start && minutesBetween(r.start, r.end) > 600) x.end = 'At most 10 hours.';
        const room = (r.room || '').trim();
        if (!room) x.room = 'Enter the room number.';
        else if (!ROOM.test(room)) x.room = 'Letters, numbers, spaces and - / . , # ( ) & only.';
        if (!r.invigilatorId) x.invigilatorId = 'Choose the invigilator.';
        if ((r.instructions || '').length > 500) x.instructions = 'At most 500 characters.';
        if (Object.keys(x).length) fieldErrors[r.subjectId] = x;
    });
    // Within this examination: the same class twice at once, a room or an invigilator in two papers at once.
    const overlap = (a, b) => a.date && a.date === b.date && a.start && b.start && a.end && b.end && a.start < b.end && b.start < a.end;
    live.forEach((a, i) => live.slice(i + 1).forEach((b) => {
        if (!overlap(a, b)) return;
        const put = (r, k, m) => { fieldErrors[r.subjectId] = { ...(fieldErrors[r.subjectId] || {}), [k]: fieldErrors[r.subjectId]?.[k] || m }; };
        put(a, 'start', `Overlaps ${b.code || b.name}: the same students.`); put(b, 'start', `Overlaps ${a.code || a.name}: the same students.`);
        if (a.room.trim() && a.room.trim().toLowerCase() === b.room.trim().toLowerCase()) { put(a, 'room', `Also used by ${b.code || b.name} then.`); put(b, 'room', `Also used by ${a.code || a.name} then.`); }
        if (a.invigilatorId && a.invigilatorId === b.invigilatorId) { put(a, 'invigilatorId', `Also invigilating ${b.code || b.name} then.`); put(b, 'invigilatorId', `Also invigilating ${a.code || a.name} then.`); }
    }));
    const errorCount = Object.values(fieldErrors).reduce((t, x) => t + Object.keys(x).length, 0);
    const formError = !examId ? 'Choose an examination.' : rows && !live.length ? 'Tick at least one subject to schedule.' : '';
    const fe = (id, k) => (tried ? fieldErrors[id]?.[k] : '');
    const save = async (publish) => {
        setTried(true);
        if (formError) { setError(formError); return; }
        if (errorCount) { setError(`Correct ${errorCount} field${errorCount === 1 ? '' : 's'} marked in red.`); return; }
        setBusy(true); setError(''); setConflicts([]);
        try {
            const r = await hodSend(dept, 'put', `/exams/${examId}/timetable`, { publish, entries: live.map(({ subjectId, date, start, end, room, invigilatorId, instructions }) => ({ subjectId, date, start, end, room: room.trim(), invigilatorId: invigilatorId || null, instructions: instructions.trim() })) });
            onSaved(r.message);
        } catch (err) { setError(err.message); setConflicts(err.conflicts || []); } finally { setBusy(false); }
    };
    const writable = exams.filter((x) => x.writable);
    return (
        <Drawer wide title="Schedule examination papers" onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.secondary} disabled={busy || !rows} onClick={() => save(false)}><Save size={16} /> Save as Draft</button><button type="button" className={btn.primary} disabled={busy || !rows} onClick={() => save(true)}><Send size={15} /> {busy ? 'Checking…' : 'Publish Timetable'}</button></>}>
            <div className="space-y-4">
                <label className="block"><span className="mb-1 block text-xs font-semibold text-slate-600">Examination</span>
                    <Select tone="emerald" value={examId} onChange={(x) => { setExamId(x.target.value); setConflicts([]); setError(''); setTried(false); }} className={`${selectClass} w-full`}>
                        {!examId && <option value="">Choose an examination</option>}
                        {writable.map((x) => <option key={x._id} value={x._id}>{x.name} — Sem {x.semester}{x.section ? ` ${x.section}` : ''} ({x.type})</option>)}
                    </Select>
                </label>
                {!writable.length && <EmptyState icon={CalendarRange} title="No examination to schedule" color="emerald">Create an examination in Examination Setup first.</EmptyState>}
                {detail.loading && <Loading />}
                <ErrorNote>{detail.error}</ErrorNote>
                {current && (
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">Examination period: <b>{current.startDate ? `${fmtDate(current.startDate)} – ${fmtDate(current.endDate)}` : 'not set'}</b> · {current.timetablePublished ? 'Timetable is published' : 'Timetable not published'}{current.storedStatus === 'draft' ? ' · The examination is a draft: you can save, but publish once it is created.' : ''}</p>
                )}
                {error && (
                    <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                        <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={16} /> {error}</p>
                        {conflicts.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-6 text-xs">{conflicts.map((c, i) => <li key={i}><b>{ISSUE[c.type]}:</b> {c.message}</li>)}</ul>}
                    </div>
                )}
                {(local.length > 0 || outside.length > 0) && !error && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <p className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle size={14} /> Check before saving</p>
                        <ul className="list-disc space-y-0.5 pl-5">{local.map((t) => <li key={t}>{t}</li>)}{outside.map((r) => <li key={r.subjectId}>{r.name} is outside the examination period.</li>)}</ul>
                    </div>
                )}
                {rows && (
                    <div className="space-y-3">
                        {rows.map((r, i) => {
                            const bad = issueOf(r.subjectId);
                            return (
                                <div key={r.subjectId} className={`rounded-xl border p-3 ${bad.length ? 'border-rose-300 bg-rose-50/40' : r.on ? 'border-slate-200' : 'border-dashed border-slate-200 opacity-60'}`}>
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                        <label className="flex min-w-0 items-center gap-2"><input type="checkbox" checked={r.on} onChange={(x) => set(i, 'on', x.target.checked)} className="h-4 w-4 accent-emerald-600" /><span className="truncate text-sm font-semibold text-slate-900">{r.code ? `${r.code} · ` : ''}{r.name}</span></label>
                                        <span className="shrink-0 text-xs text-slate-500">{r.start && r.end ? `${minutesBetween(r.start, r.end)} min` : `${r.duration} min paper`}</span>
                                    </div>
                                    {r.on && (
                                        <div className="grid gap-2 sm:grid-cols-[9.5rem_7rem_7rem_1fr]">
                                            <Fe msg={fe(r.subjectId, 'date')}><input type="date" value={r.date} min={current?.startDate || undefined} max={current?.endDate || undefined} onChange={(x) => set(i, 'date', x.target.value)} className={`${inputClass} ${fe(r.subjectId, 'date') ? 'border-rose-400' : ''}`} aria-label={`${r.name} date`} aria-invalid={Boolean(fe(r.subjectId, 'date'))} /></Fe>
                                            <Fe msg={fe(r.subjectId, 'start')}><input type="time" value={r.start} onChange={(x) => set(i, 'start', x.target.value)} className={`${inputClass} ${fe(r.subjectId, 'start') ? 'border-rose-400' : ''}`} aria-label={`${r.name} start time`} aria-invalid={Boolean(fe(r.subjectId, 'start'))} /></Fe>
                                            <Fe msg={fe(r.subjectId, 'end')}><input type="time" value={r.end} onChange={(x) => set(i, 'end', x.target.value)} className={`${inputClass} ${fe(r.subjectId, 'end') ? 'border-rose-400' : ''}`} aria-label={`${r.name} end time`} aria-invalid={Boolean(fe(r.subjectId, 'end'))} /></Fe>
                                            <Fe msg={fe(r.subjectId, 'room')}><input value={r.room} onChange={(x) => set(i, 'room', x.target.value)} placeholder="Room number" maxLength={60} className={`${inputClass} ${fe(r.subjectId, 'room') ? 'border-rose-400' : ''}`} aria-label={`${r.name} room`} aria-invalid={Boolean(fe(r.subjectId, 'room'))} /></Fe>
                                            <Fe msg={fe(r.subjectId, 'invigilatorId')} className="sm:col-span-2">
                                                <Select tone="emerald" value={r.invigilatorId} onChange={(x) => set(i, 'invigilatorId', x.target.value)} className={`${selectClass} w-full ${fe(r.subjectId, 'invigilatorId') ? 'border-rose-400' : ''}`} aria-label={`${r.name} invigilator`}>
                                                    <option value="">Choose the invigilator</option>{teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
                                                </Select>
                                            </Fe>
                                            <Fe msg={fe(r.subjectId, 'instructions')} className="sm:col-span-2"><input value={r.instructions} onChange={(x) => set(i, 'instructions', x.target.value)} placeholder="Additional instructions (optional)" maxLength={500} className={inputClass} aria-label={`${r.name} instructions`} /></Fe>
                                        </div>
                                    )}
                                    {bad.map((c, j) => <p key={j} className="mt-2 flex items-start gap-1.5 text-xs font-medium text-rose-700"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{c.message}</p>)}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </Drawer>
    );
};

// ── Views ───────────────────────────────────────────────────────────────────
// ── Calendar ────────────────────────────────────────────────────────────────
// A compact month calendar (2026-12-23, the user's picture): Monday to Sunday, today filled, the chosen day
// shaded, a dot under each day for every examination with a paper that day (coloured by its type, with a
// legend), and the chosen day's papers in full beside it.
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('en-IN', { month: 'long' }));
const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
const TYPE_DOT = {
    'Internal Assessment 1': '#257de0', 'Internal Assessment 2': '#f47230', 'Internal Assessment 3': '#8b5cf6', 'Internal Assessment 4': '#ec4899',
    'Model Examination': '#00b894', 'Semester Examination': '#f2a600', 'Practical Examination': '#0ea5e9', 'Supplementary Examination': '#64748b'
};
const dotOf = (type) => TYPE_DOT[type] || '#94a3b8';
const Month = ({ rows, exams, onPick }) => {
    const today = todayIST();
    const first = rows.find((x) => x.date >= today)?.date || rows[0]?.date || today;
    const [month, setMonth] = useState(first.slice(0, 7));
    const [day, setDay] = useState(first);
    const start = mondayOf(`${month}-01`);
    const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    const weeks = days[35].startsWith(month) ? 6 : 5;
    const shift = (n) => { const d = new Date(`${month}-01T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); setMonth(iso(d).slice(0, 7)); };
    const [y, m] = month.split('-').map(Number);
    const typeOf = (x) => exams.find((e) => e._id === x.examId)?.type || 'Other';
    const byDay = {};
    for (const x of rows) (byDay[x.date] = byDay[x.date] || []).push(x);
    Object.values(byDay).forEach((l) => l.sort((a, b) => a.start.localeCompare(b.start)));
    const shownTypes = [...new Set(rows.filter((x) => x.date.startsWith(month)).map(typeOf))];
    const chosen = byDay[day] || [];
    return (
        <div className="grid items-start gap-4 lg:grid-cols-[26rem_1fr]">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900"><CalendarDays size={22} className="text-emerald-600" /> Calendar</h3>
                <div className="mt-4 flex items-center justify-between">
                    <button type="button" onClick={() => shift(-1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50" aria-label="Previous month"><ChevronLeft size={18} /></button>
                    <button type="button" onClick={() => { setMonth(today.slice(0, 7)); setDay(today); }} title="Back to today" className="text-lg font-bold text-slate-900">{MONTHS[m - 1]} {y}</button>
                    <button type="button" onClick={() => shift(1)} className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 hover:bg-slate-50" aria-label="Next month"><ChevronRight size={18} /></button>
                </div>
                <div className="mt-4 grid grid-cols-7 gap-y-1 text-center">
                    {WEEKDAYS.map((d) => <div key={d} className="pb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{d}</div>)}
                    {days.slice(0, weeks * 7).map((d) => {
                        if (!d.startsWith(month)) return <div key={d} />;
                        const list = byDay[d] || [];
                        const types = [...new Set(list.map(typeOf))];
                        const isToday = d === today;
                        const picked = d === day;
                        return (
                            <button key={d} type="button" onClick={() => setDay(d)} aria-label={`${fmtDate(d)}: ${list.length} paper${list.length === 1 ? '' : 's'}`} aria-pressed={picked}
                                className={`mx-auto flex h-12 w-12 flex-col items-center justify-center rounded-xl text-base font-semibold transition ${isToday ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30' : picked ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'}`}>
                                <span className="leading-none">{Number(d.slice(8))}</span>
                                {types.length > 0 && (
                                    <span className="mt-1 flex gap-0.5">
                                        {types.slice(0, 3).map((t) => <span key={t} className={`h-1.5 w-1.5 rounded-full ${isToday ? 'ring-1 ring-white' : ''}`} style={{ background: dotOf(t) }} />)}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
                {shownTypes.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-100 pt-4">
                        {shownTypes.map((t) => <span key={t} className="flex items-center gap-1.5 text-xs text-slate-600"><span className="h-2.5 w-2.5 rounded-full" style={{ background: dotOf(t) }} />{t}</span>)}
                    </div>
                )}
            </div>
            <Card className="h-fit p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{fmtDay(day)}</p>
                <p className="text-lg font-semibold text-slate-900">{fmtDate(day, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                {!chosen.length ? <p className="mt-3 text-sm text-slate-500">No papers on this day.</p> : (
                    <ul className="mt-3 space-y-2">
                        {chosen.map((x) => (
                            <li key={`${x.examId}:${x.subjectId}`}>
                                <button type="button" onClick={() => onPick(x)} className="w-full rounded-lg border-l-4 bg-slate-50 p-3 text-left hover:bg-slate-100" style={{ borderLeftColor: dotOf(typeOf(x)) }}>
                                    <p className="flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-600"><Clock size={12} /> {fmtTime(x.start)} – {fmtTime(x.end)}</p>
                                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{x.code ? `${x.code} · ` : ''}{x.subject}</p>
                                    <p className="text-xs text-slate-500">{x.exam} · {typeOf(x)} · Sem {x.semester}{x.section ? ` ${x.section}` : ''}</p>
                                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
                                        <span className="flex items-center gap-1"><MapPin size={11} /> {x.room || 'No room'}</span>
                                        <span className="flex items-center gap-1"><UserRound size={11} /> {x.invigilator || 'No invigilator'}</span>
                                    </p>
                                    {!x.published && <p className="mt-1 text-[11px] font-semibold text-slate-500">Draft — not published</p>}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
};
// ── The page ────────────────────────────────────────────────────────────────
const Page = ({ dept, deptState }) => {
    const [params] = useSearchParams();
    const [f, setF] = useState({ examId: params.get('examId') || '', year: '', semester: '' });
    const [view, setView] = useState('table');
    const [editor, setEditor] = useState(null);
    const [note, setNote] = useState({ ok: '', error: '' });
    const list = useExamList(dept);
    const meta = useHod(dept, '/meta');
    const q = useHod(dept, '/timetable', f.examId ? { examId: f.examId } : {});
    const teachers = meta.data?.teachers || [];
    const exams = list.exams;
    const years = [...new Set(exams.map((e) => e.academicYear).filter(Boolean))];
    const inYear = (id) => !f.year || exams.find((e) => e._id === id)?.academicYear === f.year;
    const rows = useMemo(() => (q.data?.entries || []).filter((x) => inYear(x.examId) && (!f.semester || x.semester === Number(f.semester))), [q.data, f]);   // eslint-disable-line react-hooks/exhaustive-deps
    const issues = (q.data?.issues || []).filter((x) => inYear(x.examId));
    const pending = [...new Set(issues.filter((x) => x.type === 'unscheduled' && !(q.data?.entries || []).some((y) => y.examId === x.examId)).map((x) => x.examId))].map((id) => exams.find((e) => e._id === id) || { _id: id, type: issues.find((x) => x.examId === id)?.exam });
    const remove = async (x) => {
        if (!window.confirm(`Remove ${x.subject} from ${x.exam}'s timetable?${x.published ? ' The timetable goes back to draft until every subject is scheduled again.' : ''}`)) return;
        setNote({ ok: '', error: '' });
        try {
            const keep = (q.data?.entries || []).filter((y) => y.examId === x.examId && y.subjectId !== x.subjectId).map(({ subjectId, date, start, end, room, invigilatorId, instructions }) => ({ subjectId, date, start, end, room, invigilatorId, instructions }));
            const r = await hodSend(dept, 'put', `/exams/${x.examId}/timetable`, { entries: keep, publish: false });
            setNote({ ok: r.message, error: '' }); q.reload();
        } catch (err) { setNote({ ok: '', error: err.message }); }
    };
    const pdf = async (rows, title) => {
        const [{ jsPDF }, { default: autoTable }, { saveBlob }] = await Promise.all([import('jspdf'), import('jspdf-autotable'), import('../../native/saveFile')]);
        const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
        doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(title, 40, 40);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(100); doc.text(`${dept.name} · generated ${fmtDate(todayIST())}`, 40, 56);
        autoTable(doc, {
            startY: 70, styles: { fontSize: 8.5, cellPadding: 5 }, headStyles: { fillColor: [4, 120, 87] },
            head: [['Date', 'Day', 'Time', 'Subject', 'Code', 'Examination', 'Sem', 'Room', 'Invigilator']],
            body: rows.map((x) => [fmtDate(x.date), fmtDay(x.date), `${fmtTime(x.start)} – ${fmtTime(x.end)}`, x.subject, x.code, x.exam, `${x.semester}${x.section ? ` ${x.section}` : ''}`, x.room, x.invigilator])
        });
        await saveBlob(doc.output('blob'), 'exam-timetable.pdf', { title });
    };
    const print = (rows, title) => printDocs(title, [`<div class="doc"><div class="title">${esc(title)}</div><table><thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Subject</th><th>Code</th><th>Examination</th><th>Sem</th><th>Room</th><th>Invigilator</th></tr></thead><tbody>${rows.map((x) => `<tr><td>${esc(fmtDate(x.date))}</td><td>${esc(fmtDay(x.date))}</td><td>${esc(`${fmtTime(x.start)} – ${fmtTime(x.end)}`)}</td><td>${esc(x.subject)}</td><td>${esc(x.code)}</td><td>${esc(x.exam)}</td><td>${esc(x.semester)}${esc(x.section ? ` ${x.section}` : '')}</td><td>${esc(x.room)}</td><td>${esc(x.invigilator)}</td></tr>`).join('')}</tbody></table></div>`]);
    const columns = [
        { key: 'date', label: 'Exam date', render: (x) => <span className="whitespace-nowrap font-medium text-slate-900">{fmtDate(x.date)}</span> },
        { key: 'day', label: 'Day', render: (x) => fmtDay(x.date) },
        { key: 'start', label: 'Start', render: (x) => <span className="whitespace-nowrap">{fmtTime(x.start)}</span> },
        { key: 'end', label: 'End', render: (x) => <span className="whitespace-nowrap">{fmtTime(x.end)}</span> },
        { key: 'subject', label: 'Subject', render: (x) => <span className="block min-w-[9rem] font-medium text-slate-900">{x.subject}</span> },
        { key: 'code', label: 'Code', render: (x) => x.code || '—' },
        { key: 'room', label: 'Room', render: (x) => x.room || <span className="text-slate-400">—</span> },
        { key: 'inv', label: 'Invigilator', render: (x) => x.invigilator || <span className="text-slate-400">—</span> },
        { key: 'status', label: 'Status', render: (x) => <Status value={x.published ? 'published' : 'draft'} /> },
        { key: 'act', label: <span className="sr-only">Actions</span>, align: 'right', render: (x) => x.writable && (
            <RowActions><IconBtn label="Edit" onClick={() => setEditor(x.examId)}><Pencil size={15} /></IconBtn><IconBtn label="Delete" danger onClick={() => remove(x)}><Trash2 size={15} /></IconBtn></RowActions>
        ) }
    ];
    return (
        <Shell dept={deptState} crumbs={[]}>
            <Toolbar active={Boolean(f.examId || f.year || f.semester)} onClear={() => setF({ examId: '', year: '', semester: '' })}>
                <Filter label="Examination" value={f.examId} onChange={(v) => setF((x) => ({ ...x, examId: v }))} className="sm:w-64"><option value="">All examinations</option>{exams.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}</Filter>
                <Filter label="Academic year" value={f.year} onChange={(v) => setF((x) => ({ ...x, year: v }))} className="sm:w-36"><option value="">All years</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Filter>
                <Filter label="Semester" value={f.semester} onChange={(v) => setF((x) => ({ ...x, semester: v }))} className="sm:w-36"><option value="">All semesters</option>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Filter>
                <button type="button" className={`${btn.primary} sm:ml-auto`} onClick={() => setEditor(f.examId || '')}><Plus size={16} /> Create Timetable</button>
            </Toolbar>
            <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
            {/* One small green row per examination with no timetable yet (2026-12-23, the user). */}
            {pending.length > 0 && (
                <div className="space-y-1.5">
                    {pending.map((e) => (
                        <div key={e._id} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                            <b>Timetable not scheduled:</b> {e.type}{e.semester ? ` for Sem ${e.semester}` : ''}{e.startDate ? ` dated ${fmtDate(e.startDate)} to ${fmtDate(e.endDate || e.startDate)}` : ''}
                        </div>
                    ))}
                </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div role="tablist" aria-label="View" className="inline-flex gap-1 rounded-xl border border-slate-200 bg-white p-1">
                    {[['calendar', 'Calendar', LayoutGrid], ['table', 'Table', Table2]].map(([k, l, Icon]) => (
                        <button key={k} type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${view === k ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:text-slate-900'}`}><Icon size={15} />{l}</button>
                    ))}
                </div>
            </div>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : !rows.length && view === 'table' ? (
                <Card className="p-6"><EmptyState icon={CalendarRange} title="No papers scheduled" color="emerald">Choose Create Timetable to give each subject of an examination its date, time, room and invigilator (who supervises the paper; marks are entered by the subject’s teachers).</EmptyState></Card>
            ) : view === 'calendar' ? <Month rows={rows} exams={exams} onPick={(x) => x.writable && setEditor(x.examId)} />
                    : (
                        // One card per examination's timetable (2026-12-23, the user): never mixed in one table.
                        <div className="space-y-5">
                            {[...new Set(rows.map((x) => x.examId))].map((id) => {
                                const list = rows.filter((x) => x.examId === id).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
                                const e = exams.find((y) => y._id === id) || {};
                                const x0 = list[0];
                                const published = list.every((x) => x.published);
                                return (
                                    <section key={id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                                        <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-slate-100 bg-gradient-to-r from-emerald-50/70 to-white px-5 py-4">
                                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><CalendarRange size={18} /></span>
                                            <div className="min-w-0 flex-1">
                                                <h3 className="truncate text-base font-semibold text-slate-900">{x0.exam}</h3>
                                                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500">
                                                    {e.type && <span>{e.type}</span>}
                                                    <span>Sem {x0.semester}{x0.section ? ` ${x0.section}` : ''}</span>
                                                    <span>{fmtDate(list[0].date)}{list.length > 1 ? ` – ${fmtDate(list[list.length - 1].date)}` : ''}</span>
                                                    <span>{list.length} paper{list.length === 1 ? '' : 's'}</span>
                                                </p>
                                            </div>
                                            <Status value={published ? 'published' : 'draft'} />
                                            <div className="flex gap-1.5">
                                                <button type="button" className={btn.secondary} onClick={() => pdf(list, x0.exam).catch(() => setNote({ ok: '', error: 'The PDF could not be made.' }))}><Download size={14} /> PDF</button>
                                                <button type="button" className={btn.secondary} onClick={() => print(list, x0.exam)}><Printer size={14} /> Print</button>
                                                {x0.writable && <button type="button" className={btn.secondary} onClick={() => setEditor(id)}><Pencil size={14} /> Edit</button>}
                                            </div>
                                        </header>
                                        <Table columns={columns.filter((c) => c.key !== 'status')} rows={list} rowKey={(x) => `${x.examId}:${x.subjectId}`} pageSize={50} minWidth="56rem" />
                                    </section>
                                );
                            })}
                        </div>
                    )}
            {view !== 'table' && rows.length > 0 && (
                <p className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-emerald-100" /> Published</span>
                    <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-slate-200" /> Draft</span>
                    <span className="flex items-center gap-1.5"><Clock size={12} /> Tap a paper to edit its examination’s timetable</span>
                    <span className="hidden items-center gap-1.5 sm:flex"><MapPin size={12} /> Room · <UserRound size={12} /> Invigilator in the table view</span>
                </p>
            )}
            {editor !== null && <Editor dept={dept} examId={editor} exams={exams} teachers={teachers} onClose={() => setEditor(null)} onSaved={() => { setEditor(null); setNote({ ok: '', error: '' }); q.reload(); list.reload(); }} />}
        </Shell>
    );
};

export default function Timetable() {
    const deptState = useDepartment();
    return <DeptGate dept={deptState}>{(dept) => <Page key={dept._id} dept={dept} deptState={deptState} />}</DeptGate>;
}
