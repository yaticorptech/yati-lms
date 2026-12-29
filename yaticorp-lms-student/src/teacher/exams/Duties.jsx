/**
 * My exam duties (every teacher, 2026-12-23): the faculty side of Exam management, for the subjects the
 * department gave this teacher only — enter and submit marks for verification (and correct them when the head
 * returns them), submit question papers, and evaluate their assessments. The department-wide pages stay with
 * the head of department.
 */
import { useEffect, useState } from 'react';
import { PenLine, Send, FileText, Upload, Eye, ListChecks, Lock, AlertTriangle, Save, ClipboardList, ShieldCheck, CalendarClock, Bell } from 'lucide-react';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass } from '../kit';
import teacherApi, { messageOf } from '../teacherSession';
import { Table, Status, Drawer, Tabs, SearchBox, Bar, Confirm, History, F, Stat } from './shared';
import { fmtDate, fmtDay, fmtTime, fmtSize, subLabel, semLabel } from './examKit';

const BASE = '/campus/exam-duties';
// When the teacher last opened this page: duties published since are marked new (and shown in a notice).
const SEEN_KEY = 'teacher-exam-duties-seen';
const readSeen = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch { return 0; } };
const ACCEPT = '.pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const KINDS = { test: 'Internal test', class: 'Class test', assignment: 'Assignment', seminar: 'Seminar', project: 'Project', practical: 'Practical' };
const send = async (method, url, data, config) => {
    try { return (await teacherApi.request({ method, url, data, ...config })).data; } catch (err) { throw new Error(messageOf(err, 'That did not work. Try again.')); }
};

// ── Marks sheet: enter, save, submit ────────────────────────────────────────
const MarksSheet = ({ row, onClose, onChanged }) => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [vals, setVals] = useState({});
    const [busy, setBusy] = useState(false);
    const [ok, setOk] = useState('');
    const [err, setErr] = useState('');
    const [ask, setAsk] = useState(false);
    const [search, setSearch] = useState('');
    const [tick, setTick] = useState(0);
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus/marks/sheet', { params: { examId: row.examId, subjectId: row.subjectId, section: row.section } })
            .then((r) => { if (!live) return; setData(r.data); setVals(Object.fromEntries(r.data.students.map((s) => [s._id, s.entered ? (s.marks === null ? 'AB' : String(s.marks)) : '']))); })
            .catch((e) => { if (live) setError(messageOf(e, 'Could not load the marks sheet.')); });
        return () => { live = false; };
    }, [row, tick]);
    const max = data?.maxMarks;
    const problem = (v) => (v === '' || v.toUpperCase() === 'AB' ? '' : !/^\d+(\.\d+)?$/.test(v) || Number(v) > max ? `0–${max} or AB` : '');
    const bad = data ? data.students.filter((s) => problem(vals[s._id] || '')).length : 0;
    const empty = data ? data.students.filter((s) => !(vals[s._id] || '').trim()).length : 0;
    const dirty = data ? data.students.some((s) => (vals[s._id] || '') !== (s.entered ? (s.marks === null ? 'AB' : String(s.marks)) : '')) : false;
    const save = async () => {
        if (bad) { setErr(`Fix ${bad} mark${bad === 1 ? '' : 's'}: each is 0 to ${max}, or AB for absent.`); return false; }
        setBusy(true); setErr(''); setOk('');
        try {
            const r = await send('put', '/campus/marks/sheet', { examId: row.examId, subjectId: row.subjectId, section: row.section, marks: data.students.map((s) => { const v = (vals[s._id] || '').trim().toUpperCase(); return { studentId: s._id, marks: v === 'AB' ? null : v === '' ? '' : Number(v) }; }) });
            setOk(r.message); onChanged(); setTick((t) => t + 1); return true;
        } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
    };
    const submit = async (comment) => {
        if (dirty && !(await save())) throw new Error('Save the marks first.');
        const r = await send('post', `${BASE}/marks/submit`, { examId: row.examId, subjectId: row.subjectId, section: row.section, comment });
        setOk(r.message); onChanged(); setTick((t) => t + 1);
    };
    const locked = data?.locked;
    const sub = data?.submission;
    const shown = (data?.students || []).filter((s) => !search || `${s.name} ${s.rollNo}`.toLowerCase().includes(search.toLowerCase()));
    return (
        <Drawer wide title={`${subLabel(row)} — ${row.exam}`} subtitle={`${semLabel(row.semester, row.section)} · out of ${row.maxMarks} · pass ${row.passMarks}`} onClose={onClose}
            footer={data && !locked && (
                <>
                    <span className="mr-auto self-center text-xs text-slate-500">{empty ? `${empty} not entered` : 'Every student has a mark'}{bad ? ` · ${bad} to fix` : ''}</span>
                    <button type="button" className={btn.secondary} disabled={busy || !dirty} onClick={save}><Save size={15} /> {busy ? 'Saving…' : 'Save'}</button>
                    <button type="button" className={btn.primary} disabled={busy || empty > 0 || bad > 0} onClick={() => setAsk(true)}><Send size={15} /> Submit for verification</button>
                </>
            )}>
            {error ? <ErrorNote>{error}</ErrorNote> : !data ? <Loading /> : (
                <div className="space-y-3">
                    {sub && <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600"><Status value={sub.status} />{sub.submittedAt && <span>Submitted {fmtDate(sub.submittedAt)}</span>}{sub.approvedAt && <span>· Approved {fmtDate(sub.approvedAt)}</span>}</div>}
                    {sub?.comment && sub.status === 'correction' && <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800"><b>Head of department:</b> {sub.comment}</p>}
                    {locked && <p className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"><Lock size={15} /> {['approved', 'locked'].includes(sub?.status) ? 'These marks are approved. The head of department can reopen them for a correction.' : 'Submitted for verification. The head of department can return them to you for correction.'}</p>}
                    <OkNote>{ok}</OkNote><ErrorNote>{err}</ErrorNote>
                    <p className="text-xs text-slate-500">Enter marks out of {max}; type AB for a student who was absent. Save as you go; submit once every student has a mark.</p>
                    <SearchBox value={search} onChange={setSearch} placeholder="Search name or roll no" />
                    <Table rowKey={(s) => s._id} rows={shown} pageSize={50} minWidth="28rem" empty={<Card className="p-6"><EmptyState icon={ListChecks} title="No students">There are no students in this class.</EmptyState></Card>}
                        columns={[
                            { key: 'r', label: 'Roll', render: (s) => s.rollNo || '—' },
                            { key: 'n', label: 'Student', render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
                            {
                                key: 'm', label: `Marks /${max}`, align: 'right', render: (s) => {
                                    const v = vals[s._id] || ''; const p = problem(v);
                                    return locked ? <span className="tabular-nums">{s.entered ? (s.marks === null ? 'AB' : s.marks) : '—'}</span> : (
                                        <span className="inline-flex flex-col items-end">
                                            <input aria-label={`Marks for ${s.name}`} value={v} inputMode="decimal" onChange={(e) => setVals((x) => ({ ...x, [s._id]: e.target.value }))} className={`${inputClass} w-24 text-right ${p ? 'border-rose-400' : ''}`} />
                                            {p && <span className="text-[11px] font-semibold text-rose-600">{p}</span>}
                                        </span>
                                    );
                                }
                            }
                        ]} />
                </div>
            )}
            {ask && <Confirm title="Submit marks for verification" confirmLabel="Submit" comment="optional" onConfirm={submit} onClose={() => setAsk(false)}>You cannot change these marks while the head of department verifies them. They can approve them or return them to you for correction.</Confirm>}
        </Drawer>
    );
};

// ── Question paper upload ───────────────────────────────────────────────────
/** Also used by the head on Question Papers for a subject they teach themselves. */
export const PaperForm = ({ row, onClose, onSaved }) => {
    const existing = !String(row._id).startsWith('none:');
    const [f, setF] = useState({ title: row.title || `${row.subject} — ${row.exam}`, totalMarks: String(row.totalMarks || ''), duration: String(row.duration || ''), instructions: row.instructions || '' });
    const [file, setFile] = useState(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const pick = (e) => {
        const x = e.target.files?.[0]; if (!x) return;
        if (!/\.(pdf|docx?)$/i.test(x.name)) { setErr('Choose a PDF or Word document.'); return; }
        if (x.size > 10 * 1024 * 1024) { setErr('That file is over 10 MB.'); return; }
        setErr(''); setFile(x);
    };
    const save = async () => {
        if (!f.title.trim()) { setErr('Enter the title.'); return; }
        if (!(Number(f.totalMarks) >= 1 && Number(f.totalMarks) <= 1000)) { setErr('Total marks must be between 1 and 1000.'); return; }
        if (!(Number(f.duration) >= 10 && Number(f.duration) <= 600)) { setErr('Duration must be between 10 and 600 minutes.'); return; }
        if (!file && !row.file) { setErr('Upload the question paper.'); return; }
        const fd = new FormData();
        Object.entries({ ...f, examId: row.examId, subjectId: row.subjectId }).forEach(([k, v]) => fd.append(k, v));
        if (file) fd.append('file', file);
        setBusy(true); setErr('');
        try { await send(existing ? 'put' : 'post', existing ? `${BASE}/papers/${row._id}` : `${BASE}/papers`, fd); onSaved(); onClose(); } catch (e) { setErr(e.message); setBusy(false); }
    };
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
    return (
        <Drawer title={existing ? 'Replace or resubmit question paper' : 'Submit question paper'} subtitle={`${subLabel(row)} · ${row.exam}`} onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}><Send size={15} /> {busy ? 'Submitting…' : 'Submit for review'}</button></>}>
            <div className="space-y-4">
                {row.status === 'revision' && <p className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">{[...row.history].reverse().find((h) => h.comment && h.status === 'revision')?.comment || 'Revision requested.'}</p>}
                <F label="Title"><input className={inputClass} value={f.title} onChange={set('title')} maxLength={160} /></F>
                <div className="grid grid-cols-2 gap-3">
                    <F label="Total marks"><input type="number" min={1} max={1000} className={inputClass} value={f.totalMarks} onChange={set('totalMarks')} /></F>
                    <F label="Duration (minutes)"><input type="number" min={10} max={600} className={inputClass} value={f.duration} onChange={set('duration')} /></F>
                </div>
                <F label="Instructions" optional><textarea rows={3} className={inputClass} value={f.instructions} onChange={set('instructions')} maxLength={2000} /></F>
                <F label="File (PDF or Word, up to 10 MB)" hint={file ? `${file.name} · ${fmtSize(file.size)}` : row.file ? `Current: ${row.file.name}` : 'Kept private: only you and the head of department can open it.'}>
                    <input type="file" accept={ACCEPT} onChange={pick} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-emerald-800" />
                </F>
                <ErrorNote>{err}</ErrorNote>
            </div>
        </Drawer>
    );
};

// ── Assessment evaluation ───────────────────────────────────────────────────
// `load` / `save` (2026-12-24): the head enters marks on the same sheet through their own routes.
export const AssessmentSheet = ({ id, onClose, onChanged, load = (x) => teacherApi.get(`${BASE}/assessments/${x}`).then((r) => r.data), save: saveTo = (x, body) => send('put', `${BASE}/assessments/${x}/entries`, body) }) => {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [rows, setRows] = useState({});
    const [busy, setBusy] = useState(false);
    const [ok, setOk] = useState(''); const [err, setErr] = useState('');
    useEffect(() => {
        let live = true;
        load(id).then((d) => { if (!live) return; setData(d); setRows(Object.fromEntries(d.students.map((s) => [s._id, { marks: s.absent ? '' : s.marks ?? '', absent: s.absent, submitted: !s.absent && (s.submitted || s.marks != null), remark: s.remark }]))); })
            .catch((e) => { if (live) setError(messageOf(e, 'Could not load the assessment.')); });
        return () => { live = false; };
    }, [id]);
    const a = data?.assessment;
    // Submitted and Absent exclude each other (2026-12-26, the user): marks only for a student who submitted;
    // ticking Absent clears and locks the marks.
    const set = (sid, k, v) => setRows((x) => {
        const r = { ...x[sid], [k]: v };
        if (k === 'absent' && v) { r.submitted = false; r.marks = ''; }
        if (k === 'submitted' && v) r.absent = false;
        if (k === 'submitted' && !v) r.marks = '';
        return { ...x, [sid]: r };
    });
    const save = async () => {
        const wrong = Object.values(rows).filter((r) => r.marks !== '' && !(Number(r.marks) >= 0 && Number(r.marks) <= a.maxMarks)).length;
        if (wrong) { setErr(`Marks must be between 0 and ${a.maxMarks}.`); return; }
        setBusy(true); setErr(''); setOk('');
        try { const r = await saveTo(id, { entries: Object.entries(rows).map(([studentId, r]) => ({ studentId, marks: r.marks === '' ? null : Number(r.marks), absent: r.absent, submitted: r.submitted, remark: r.remark })) }); setOk(r.message); onChanged(); } catch (e) { setErr(e.message); }
        setBusy(false);
    };
    return (
        <Drawer wide title={a ? a.title : 'Assessment'} subtitle={a ? `${KINDS[a.kind]} · ${subLabel(a)} · out of ${a.maxMarks}` : ''} onClose={onClose}
            footer={data && <button type="button" className={btn.primary} disabled={busy} onClick={save}><Save size={15} /> {busy ? 'Saving…' : 'Save marks'}</button>}>
            {error ? <ErrorNote>{error}</ErrorNote> : !data ? <Loading /> : (
                <div className="space-y-3">
                    <Bar value={data.progress.evaluated} total={data.progress.students} />
                    <OkNote>{ok}</OkNote><ErrorNote>{err}</ErrorNote>
                    <Table rowKey={(s) => s._id} rows={data.students} pageSize={50} minWidth="40rem" columns={[
                        { key: 'n', label: 'Student', render: (s) => <span><span className="font-medium text-slate-900">{s.name}</span> <span className="text-xs text-slate-500">· {s.rollNo || '—'}</span></span> },
                        { key: 's', label: 'Submitted', align: 'center', render: (s) => <input type="checkbox" aria-label={`${s.name} submitted`} className="h-4 w-4 accent-emerald-700" checked={Boolean(rows[s._id]?.submitted)} onChange={(e) => set(s._id, 'submitted', e.target.checked)} /> },
                        { key: 'a', label: 'Absent', align: 'center', render: (s) => <input type="checkbox" aria-label={`${s.name} absent`} className="h-4 w-4 accent-emerald-700" checked={Boolean(rows[s._id]?.absent)} onChange={(e) => set(s._id, 'absent', e.target.checked)} /> },
                        { key: 'm', label: `Marks /${a.maxMarks}`, align: 'right', render: (s) => <input aria-label={`Marks for ${s.name}`} type="number" min={0} max={a.maxMarks} disabled={!rows[s._id]?.submitted} placeholder={rows[s._id]?.absent ? 'AB' : '—'} title={rows[s._id]?.submitted ? '' : 'Tick Submitted to enter marks'} className={`${inputClass} w-24 text-right disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`} value={rows[s._id]?.marks ?? ''} onChange={(e) => set(s._id, 'marks', e.target.value)} /> },
                        { key: 'r', label: 'Remark', render: (s) => <input aria-label={`Remark for ${s.name}`} className={inputClass} value={rows[s._id]?.remark || ''} maxLength={300} onChange={(e) => set(s._id, 'remark', e.target.value)} /> }
                    ]} />
                </div>
            )}
        </Drawer>
    );
};

// ── The page ────────────────────────────────────────────────────────────────
export default function Duties({ only = null }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [tick, setTick] = useState(0);
    const [tab, setTab] = useState(only || 'duties');
    const [seen] = useState(readSeen);
    const [search, setSearch] = useState('');
    const [open, setOpen] = useState(null);
    const reload = () => setTick((t) => t + 1);
    useEffect(() => {
        let live = true;
        teacherApi.get(BASE).then((r) => { if (live) { setData(r.data); setError(''); } }).catch((e) => { if (live) setError(messageOf(e, 'Could not load your exam duties.')); });
        return () => { live = false; };
    }, [tick]);
    useEffect(() => { if (data) { try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* storage unavailable */ } } }, [data]);
    const match = (x) => !search || `${x.subject} ${x.code} ${x.exam || ''} ${x.title || ''}`.toLowerCase().includes(search.toLowerCase());
    const marks = (data?.marks || []).filter(match);
    const papers = (data?.papers || []).filter(match);
    const assessments = (data?.assessments || []).filter(match);
    const viewFile = async (p) => {
        const w = window.open('', '_blank');
        try { const r = await teacherApi.get(`${BASE}/papers/${p._id}/file`, { responseType: 'blob' }); const url = URL.createObjectURL(r.data); if (w) w.location.href = url; else window.location.href = url; } catch { w?.close(); }
    };
    if (error) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
    if (!data) return <Loading />;
    const papersTable = (
                <Table rowKey={(r) => r._id} rows={papers} minWidth="52rem"
                    empty={<Card className="p-6"><EmptyState icon={FileText} title="No question papers" color="emerald">Your subjects’ examinations appear here.</EmptyState></Card>}
                    columns={[
                        { key: 's', label: 'Subject', render: (r) => <div><p className="font-medium text-slate-900">{r.subject}</p><p className="text-xs text-slate-500">{r.code}</p></div> },
                        { key: 'e', label: 'Examination', render: (r) => r.exam },
                        { key: 't', label: 'Paper', render: (r) => (r.title ? <div><p>{r.title}</p><p className="text-xs text-slate-500">{r.totalMarks} marks · {r.duration} min</p></div> : '—') },
                        { key: 'st', label: 'Status', render: (r) => <Status value={r.status} /> },
                        {
                            key: 'a', label: '', align: 'right', render: (r) => (
                                <span className="flex justify-end gap-1">
                                    {r.file && <button type="button" className={btn.ghost} onClick={() => viewFile(r)}><Eye size={14} /> View</button>}
                                    {r.history.length > 0 && <button type="button" className={btn.ghost} onClick={() => setOpen({ kind: 'history', row: r })}>History</button>}
                                    {!['approved', 'under_review'].includes(r.status) && <button type="button" className={btn.ghost} onClick={() => setOpen({ kind: 'paper', row: r })}><Upload size={14} /> {r.status === 'not_submitted' ? 'Upload' : 'Replace'}</button>}
                                </span>
                            )
                        }
                    ]} />
    );
    if (only === 'papers') {
        return (
            <div className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <div className="sm:flex-1"><SearchBox value={search} onChange={setSearch} placeholder="Search subject or examination" /></div>
                    <button type="button" className={btn.primary} onClick={() => setOpen({ kind: 'pick' })}><Upload size={15} /> Upload Question Paper</button>
                </div>
                {papersTable}
                {open?.kind === 'pick' && (
                    <Drawer title="Upload question paper" subtitle="Choose the subject and examination." onClose={() => setOpen(null)}>
                        {(() => {
                            const todo = (data.papers || []).filter((p) => !['approved', 'under_review', 'submitted'].includes(p.status));
                            if (!todo.length) return <EmptyState icon={FileText} title="Nothing to upload" color="emerald">{(data.papers || []).length ? 'Every paper of your subjects is already uploaded.' : 'Your subjects are not in an examination yet.'}</EmptyState>;
                            return (
                                <ul className="space-y-2">
                                    {todo.map((p) => (
                                        <li key={p._id}>
                                            <button type="button" onClick={() => setOpen({ kind: 'paper', row: p })} className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:border-emerald-300 hover:bg-emerald-50/40">
                                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Upload size={16} /></span>
                                                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{p.subject}{p.code ? ` (${p.code})` : ''}</span><span className="block truncate text-xs text-slate-500">{p.exam}</span></span>
                                                <Status value={p.status} />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            );
                        })()}
                    </Drawer>
                )}
                {open?.kind === 'paper' && <PaperForm row={open.row} onClose={() => setOpen(null)} onSaved={reload} />}
                {open?.kind === 'history' && <Drawer title="Question paper history" subtitle={`${subLabel(open.row)} · ${open.row.exam}`} onClose={() => setOpen(null)}><History items={open.row.history} /></Drawer>}
            </div>
        );
    }
    if (!data.subjects.length && !data.duties.length) return <Card className="p-6"><EmptyState icon={ClipboardList} title="No exam duties yet" color="emerald">When the head of department publishes an exam timetable, the papers you invigilate and your subjects’ exams appear here.</EmptyState></Card>;
    const isNew = (x) => Boolean(x.publishedAt && new Date(x.publishedAt).getTime() > seen);
    const duties = data.duties.filter(match);
    const upcoming = data.duties.filter((x) => x.role === 'incharge' && x.date >= data.today).length;
    const fresh = data.duties.filter(isNew).length;
    const todo = data.marks.filter((m) => ['not_started', 'in_progress', 'correction'].includes(m.status)).length;
    const corrections = data.marks.filter((m) => m.status === 'correction').length;
    return (
        <div className="space-y-5">
            <p className="text-sm text-slate-600">The papers you invigilate, and the marks and assessments of your subjects{data.subjects.length ? `: ${data.subjects.map((s) => s.code || s.name).join(', ')}` : ''}.</p>
            {fresh > 0 && <p className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><Bell size={15} /> {fresh} new exam dut{fresh === 1 ? 'y' : 'ies'} from a newly published timetable.</p>}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                <Stat label="Invigilation duties (upcoming)" value={upcoming} icon={ShieldCheck} tone="text-violet-600 bg-violet-50" />
                <Stat label="Marks to submit" value={todo} icon={PenLine} tone="text-amber-600 bg-amber-50" />
                <Stat label="Returned for correction" value={corrections} icon={AlertTriangle} tone="text-orange-600 bg-orange-50" />
            </div>
            <Tabs label="Exam duties" value={tab} onChange={setTab} tabs={[['duties', 'Exam schedule & duties', data.duties.length], ['marks', 'Marks entry', data.marks.length], ['assessments', 'Assessments', data.assessments.length]]} />
            <SearchBox value={search} onChange={setSearch} placeholder="Search subject or examination" />
            {tab === 'duties' && (
                <Table rowKey={(r) => r.key} rows={duties} pageSize={15} minWidth="52rem"
                    empty={<Card className="p-6"><EmptyState icon={CalendarClock} title="Nothing scheduled" color="emerald">Published exam timetables with papers you invigilate, or of your subjects, appear here.</EmptyState></Card>}
                    columns={[
                        { key: 'd', label: 'Date & time', render: (r) => <div className={r.date < data.today ? 'text-slate-400' : ''}><p className="font-medium">{fmtDate(r.date)} <span className="text-xs font-normal">{fmtDay(r.date)}</span></p><p className="text-xs">{fmtTime(r.start)} – {fmtTime(r.end)}</p></div> },
                        { key: 'role', label: 'Your duty', render: (r) => (r.role === 'incharge'
                            ? <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">Invigilator</span>
                            : <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">Subject teacher · enter marks</span>) },
                        { key: 's', label: 'Paper', render: (r) => <div><p className="font-medium text-slate-900">{subLabel(r)}{isNew(r) && <span className="ml-1.5 rounded bg-emerald-600 px-1 py-0.5 text-[10px] font-bold text-white">NEW</span>}</p><p className="text-xs text-slate-500">{r.exam} · {semLabel(r.semester, r.section)}{r.department ? ` · ${r.department}` : ''}</p></div> },
                        { key: 'room', label: 'Room', render: (r) => r.room || '—' },
                        { key: 'i', label: 'Instructions', render: (r) => <span className="text-xs text-slate-600">{r.instructions || '—'}</span> }
                    ]} />
            )}
            {tab === 'duties' && <p className="text-xs text-slate-500">The invigilator supervises the paper only. Marks are entered and submitted by the subject’s own teachers in Marks entry — never by the invigilator.</p>}
            {tab === 'marks' && (
                <Table rowKey={(r) => r.key} rows={marks} onRow={(r) => setOpen({ kind: 'marks', row: r })} minWidth="52rem"
                    empty={<Card className="p-6"><EmptyState icon={PenLine} title="No marks to enter" color="emerald">Scheduled internal examinations of your subjects appear here.</EmptyState></Card>}
                    columns={[
                        { key: 's', label: 'Subject', render: (r) => <div><p className="font-medium text-slate-900">{r.subject}</p><p className="text-xs text-slate-500">{r.code}</p></div> },
                        { key: 'e', label: 'Examination', render: (r) => <div><p>{r.exam}</p><p className="text-xs text-slate-500">{r.type}{r.startDate ? ` · ${fmtDate(r.startDate)}` : ''}</p></div> },
                        { key: 'c', label: 'Class', render: (r) => semLabel(r.semester, r.section) },
                        { key: 'p', label: 'Entered', render: (r) => <Bar value={r.entered} total={r.students} /> },
                        { key: 'st', label: 'Status', render: (r) => <div><Status value={r.status} />{r.status === 'correction' && r.comment && <p className="mt-1 max-w-[16rem] truncate text-xs text-orange-700" title={r.comment}>{r.comment}</p>}</div> },
                        { key: 'h', label: '', align: 'right', render: (r) => <span className="text-xs font-semibold text-emerald-700">{['not_started', 'in_progress', 'correction'].includes(r.status) ? 'Enter marks' : 'View'}</span> }
                    ]} />
            )}
            {tab === 'assessments' && (
                <Table rowKey={(r) => r._id} rows={assessments} onRow={(r) => setOpen({ kind: 'assessment', row: r })} minWidth="48rem"
                    empty={<Card className="p-6"><EmptyState icon={ListChecks} title="No assessments" color="emerald">Tests, assignments, seminars, projects and practicals the department sets for your subjects appear here.</EmptyState></Card>}
                    columns={[
                        { key: 't', label: 'Assessment', render: (r) => <div><p className="font-medium text-slate-900">{r.title}</p><p className="text-xs text-slate-500">{KINDS[r.kind]}</p></div> },
                        { key: 's', label: 'Subject', render: (r) => subLabel(r) },
                        { key: 'c', label: 'Class', render: (r) => semLabel(r.semester, r.section) },
                        { key: 'd', label: 'Date', render: (r) => fmtDate(r.deadline || r.date) },
                        { key: 'p', label: 'Evaluated', render: (r) => <Bar value={r.progress.evaluated} total={r.progress.students} /> },
                        { key: 'st', label: 'Status', render: (r) => <Status value={r.status} /> }
                    ]} />
            )}
            {open?.kind === 'marks' && <MarksSheet row={open.row} onClose={() => setOpen(null)} onChanged={reload} />}
            {open?.kind === 'paper' && <PaperForm row={open.row} onClose={() => setOpen(null)} onSaved={reload} />}
            {open?.kind === 'assessment' && <AssessmentSheet id={open.row._id} onClose={() => setOpen(null)} onChanged={reload} />}
            {open?.kind === 'history' && <Drawer title="Question paper history" subtitle={`${subLabel(open.row)} · ${open.row.exam}`} onClose={() => setOpen(null)}><History items={open.row.history} /></Drawer>}
        </div>
    );
}
