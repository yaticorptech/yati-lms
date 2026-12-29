/**
 * My internal assessments (every teacher, 2026-12-23, the user: "teachers should enter from their end what
 * internal test they gave, assignment, seminar conducted — everything they conducted they add, then it shows on
 * the head's Internal Assessment page"). A teacher adds the tests, assignments, seminars, projects and practical
 * assessments of their own subjects, edits or removes them, and enters each student's submission and marks.
 * The head of department sees all of them, read-only, in Exam management → Internal Assessment.
 * Server: campus/examDuties.js (GET / for the list, POST|PUT|DELETE /assessments, /assessments/:id/entries).
 */
import { useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Save, ClipboardList, PenLine } from 'lucide-react';
import Select from '../../components/Select';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import teacherApi, { messageOf } from '../teacherSession';
import { Table, Status, Drawer, Tabs, SearchBox, F, RowActions, IconBtn, Confirm, SemCards } from './shared';
import { fmtDate, subLabel, semLabel, todayIST } from './examKit';
import { AssessmentSheet } from './Duties';

const BASE = '/campus/exam-duties';
const KINDS = {
    test: { one: 'Internal test', many: 'Internal Tests', title: 'Test name' },
    class: { one: 'Class test', many: 'Class Tests', title: 'Test name' },
    assignment: { one: 'Assignment', many: 'Assignments', title: 'Assignment title' },
    seminar: { one: 'Seminar', many: 'Seminars', title: 'Seminar topic' },
    project: { one: 'Project', many: 'Projects', title: 'Project title' },
    practical: { one: 'Practical assessment', many: 'Practical Assessments', title: 'Practical title' }
};
const send = async (method, url, data) => {
    try { return (await teacherApi.request({ method, url, data })).data; } catch (err) { const e = new Error(messageOf(err, 'That did not work. Try again.')); e.field = err?.response?.data?.field; throw e; }
};
const evalStatus = (a) => (a.progress.students && a.progress.evaluated >= a.progress.students ? 'completed' : a.progress.evaluated > 0 ? 'in_progress' : 'not_started');

// The tabs shown (2026-12-24, the user): no practical assessments.
const TABS = Object.entries(KINDS).filter(([k]) => k !== 'practical').map(([k, v]) => [k, v.many]);

// ── Add / edit ──────────────────────────────────────────────────────────────
// `submit` (2026-12-24): the head's page saves through its own routes; `subtitle` says whose page sees it.
export const Form = ({ kind, start, subjects, exams, onClose, onSaved, submit, subtitle }) => {
    const [f, setF] = useState({
        title: start?.title || '', subjectId: start?.subjectId ? String(start.subjectId) : (subjects.length === 1 ? String(subjects[0]._id) : ''), section: start?.section || '',
        examId: start?.examId ? String(start.examId) : '', date: start?.date || (kind === 'project' ? '' : todayIST()), deadline: start?.deadline || '',
        maxMarks: String(start?.maxMarks || 10), lab: start?.lab || '', group: start?.group || '', description: start?.description || '', status: start?.status || 'ongoing'
    });
    const [errors, setErrors] = useState({});
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const sub = subjects.find((s) => String(s._id) === f.subjectId);
    const set = (k) => (e) => { const v = e.target.value; setF((x) => ({ ...x, [k]: v, ...(k === 'subjectId' ? { section: '', examId: '' } : {}) })); setErrors((x) => ({ ...x, [k]: '' })); };
    const save = async () => {
        setBusy(true); setError('');
        try {
            const r = submit ? await submit({ ...f, kind }) : start?._id ? await send('put', `${BASE}/assessments/${start._id}`, { ...f, kind }) : await send('post', `${BASE}/assessments`, { ...f, kind });
            onSaved(r.message);
        } catch (err) { setError(err.message); if (err.field) setErrors({ [err.field]: err.message }); setBusy(false); }
    };
    return (
        <Drawer title={`${start?._id ? 'Edit' : 'Add'} ${KINDS[kind].one.toLowerCase()}`} subtitle={subtitle || 'What you conducted for your subject. Your head of department sees it under Internal Assessment.'} onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}><Save size={15} /> {busy ? 'Saving…' : 'Save'}</button></>}>
            <div className="space-y-4">
                <ErrorNote>{error}</ErrorNote>
                <div className="grid gap-4 sm:grid-cols-2">
                    <F label={KINDS[kind].title} error={errors.title} className="sm:col-span-2"><input className={inputClass} value={f.title} onChange={set('title')} maxLength={160} /></F>
                    <F label="Subject" error={errors.subjectId}><Select tone="emerald" value={f.subjectId} onChange={set('subjectId')} disabled={Boolean(start?._id)} className={`${selectClass} w-full`}><option value="">Choose</option>{subjects.map((s) => <option key={s._id} value={String(s._id)}>Sem {s.semester} · {subLabel(s)}</option>)}</Select></F>
                    <F label="Section" error={errors.section}><Select tone="emerald" value={f.section} onChange={set('section')} className={`${selectClass} w-full`}><option value="">All sections</option>{(sub?.sections || []).map((x) => <option key={x} value={x}>Section {x}</option>)}</Select></F>
                    {kind !== 'project' && <F label={kind === 'assignment' ? 'Assigned date' : 'Date conducted'} error={errors.date}><input type="date" className={inputClass} value={f.date} onChange={set('date')} /></F>}
                    {['assignment', 'project'].includes(kind) && <F label="Submission deadline" error={errors.deadline}><input type="date" className={inputClass} value={f.deadline} min={f.date || undefined} onChange={set('deadline')} /></F>}
                    <F label={kind === 'assignment' ? 'Total marks' : 'Maximum marks'} error={errors.maxMarks}><input type="number" min="1" className={inputClass} value={f.maxMarks} onChange={set('maxMarks')} /></F>
                    {/* No Examination field (2026-12-24, the user): removed for every kind. */}
                    {kind === 'practical' && <F label="Lab / practical name" error={errors.lab} className="sm:col-span-2"><input className={inputClass} value={f.lab} onChange={set('lab')} maxLength={120} placeholder="e.g. Data Structures Lab — Experiment 4" /></F>}
                    {['seminar', 'project'].includes(kind) && <F label={kind === 'project' ? 'Student / team' : 'Student / group'} optional hint="Leave empty when every student of the class takes part." className="sm:col-span-2"><input className={inputClass} value={f.group} onChange={set('group')} maxLength={160} placeholder="e.g. Team 3 — Asha, Ravi, Meena" /></F>}
                    {kind === 'project' && <F label="Project status"><Select tone="emerald" value={f.status} onChange={set('status')} className={`${selectClass} w-full`}><option value="planned">Not started</option><option value="ongoing">In progress</option><option value="completed">Completed</option></Select></F>}
                    <F label="Description" optional className="sm:col-span-2"><textarea rows={3} className={inputClass} value={f.description} onChange={set('description')} maxLength={2000} /></F>
                </div>
            </div>
        </Drawer>
    );
};

// ── The page ────────────────────────────────────────────────────────────────
export default function MyAssessments() {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [tick, setTick] = useState(0);
    const [tab, setTab] = useState('test');
    const [search, setSearch] = useState('');
    const [form, setForm] = useState(null);
    const [sheet, setSheet] = useState(null);
    const [del, setDel] = useState(null);
    const [ok, setOk] = useState('');
    const reload = () => setTick((t) => t + 1);
    useEffect(() => {
        let live = true;
        teacherApi.get(BASE).then((r) => { if (live) { setData(r.data); setError(''); } }).catch((e) => { if (live) setError(messageOf(e, 'Could not load your assessments.')); });
        return () => { live = false; };
    }, [tick]);
    // Only what this teacher added (2026-12-24, the user); the head sees everyone's.
    const all = useMemo(() => (data?.assessments || []).filter((a) => a.mine), [data]);
    const rows = all.filter((a) => a.kind === tab && (!search || `${a.title} ${a.code} ${a.subject}`.toLowerCase().includes(search.toLowerCase())));
    if (error) return <ErrorNote onRetry={reload}>{error}</ErrorNote>;
    if (!data) return <Loading />;
    if (!data.subjects.length) return <Card className="p-6"><EmptyState icon={ClipboardList} title="No subjects yet" color="emerald">When your head of department gives you a subject, you can add the tests, assignments, seminars, projects and practicals you conduct for it here.</EmptyState></Card>;
    const columns = [
        { key: 't', label: KINDS[tab].title, render: (a) => <div className="min-w-[9rem]"><p className="font-medium text-slate-900">{a.title}</p>{a.lab && <p className="text-xs text-slate-500">{a.lab}</p>}{a.group && <p className="text-xs text-slate-500">{a.group}</p>}</div> },
        { key: 's', label: 'Subject', render: (a) => <span className="whitespace-nowrap"><b className="font-semibold">{a.code}</b> {a.subject}</span> },
        { key: 'c', label: 'Class', render: (a) => semLabel(a.semester, a.section) },
        { key: 'e', label: 'Examination', render: (a) => a.exam || <span className="text-slate-400">—</span> },
        ...(tab === 'project' ? [] : [{ key: 'd', label: tab === 'assignment' ? 'Assigned' : 'Date', render: (a) => <span className="whitespace-nowrap">{a.date ? fmtDate(a.date) : '—'}</span> }]),
        ...(['assignment', 'project'].includes(tab) ? [{ key: 'dl', label: 'Deadline', render: (a) => <span className="whitespace-nowrap">{a.deadline ? fmtDate(a.deadline) : '—'}</span> }] : []),
        { key: 'm', label: 'Max marks', align: 'center', render: (a) => a.maxMarks },
        ...(['assignment', 'project'].includes(tab) ? [{ key: 'sub', label: 'Submitted', align: 'center', render: (a) => `${a.progress.submitted}/${a.progress.students}` }] : []),
        { key: 'st', label: 'Status', render: (a) => <Status value={evalStatus(a)} /> },
        // A heading and a worded marks button (2026-12-26, the user: the bare icons were not understandable).
        { key: 'a', label: 'Actions', align: 'right', render: (a) => (
            <RowActions>
                <button type="button" onClick={() => setSheet(a._id)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"><PenLine size={13} aria-hidden="true" /> Enter marks</button>
                {a.mine && <IconBtn label="Edit" onClick={() => setForm({ kind: a.kind, start: a })}><Pencil size={15} /></IconBtn>}
                {a.mine && <IconBtn label="Delete" danger onClick={() => setDel(a)}><Trash2 size={15} /></IconBtn>}
            </RowActions>
        ) }
    ];
    return (
        <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="sm:flex-1"><SearchBox value={search} onChange={setSearch} placeholder="Search title or subject" /></div>
                <button type="button" className={btn.primary} onClick={() => setForm({ kind: tab })}><Plus size={15} /> Add {KINDS[tab].one.toLowerCase()}</button>
            </div>
            <Tabs filled label="Assessments" value={tab} onChange={setTab} tabs={TABS} />
            <OkNote>{ok}</OkNote>
            <SemCards rows={rows} one={KINDS[tab].one} many={KINDS[tab].many}
                empty={<Card className="p-6"><EmptyState icon={ClipboardList} title={`No ${KINDS[tab].many.toLowerCase()} yet`} color="emerald">Add each {KINDS[tab].one.toLowerCase()} you conduct, then enter the students’ marks. Your head of department sees them under Internal Assessment.</EmptyState></Card>}>
                {(list) => <Table rowKey={(a) => a._id} rows={list} onRow={(a) => setSheet(a._id)} pageSize={50} minWidth="56rem" columns={columns} />}
            </SemCards>
            {form && <Form kind={form.kind} start={form.start} subjects={data.subjects} exams={data.exams || []} onClose={() => setForm(null)} onSaved={(m) => { setForm(null); setOk(m); reload(); }} />}
            {sheet && <AssessmentSheet id={sheet} onClose={() => setSheet(null)} onChanged={reload} />}
            {del && <Confirm title={`Delete ${del.title}?`} danger confirmLabel="Delete" onConfirm={() => send('delete', `${BASE}/assessments/${del._id}`).then((r) => { setOk(r.message); reload(); })} onClose={() => setDel(null)}>It is removed with every student’s marks, here and on your head of department’s page.</Confirm>}
        </div>
    );
}
