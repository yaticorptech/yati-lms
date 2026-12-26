/**
 * Academic management → Subjects (HOD, 2026-12-23): the department's subjects (Organization.campus.subjects),
 * each with its type, faculty by section, and syllabus (SubjectPlan: units, topics, references, documents).
 * Tabs: Subjects, Allocation (who takes what, unassigned first), Syllabus tracking.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, BookOpen, Download, ExternalLink } from 'lucide-react';
import { Shell, DeptGate, SearchBox, Filter, Toolbar, RowActions, IconBtn, Tabs, Drawer, F, Status, Confirm } from '../exams/shared';
import { useDepartment, exportPdf, fmtDate, todayIST } from '../exams/examKit';
import { useGet, send, CATEGORIES, categoryLabel, ROLES, yearOf } from './kit';
import { Section, FilePick, Err, Muted, Table } from './ui';
import { Card, EmptyState, Loading, ErrorNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';

export default function Subjects({ view = 'subjects' }) {
    const dept = useDepartment();
    const [tab, setTab] = useState(view);
    return (
        <DeptGate dept={dept}>{(d) => (
            <Shell dept={dept}>
                <Tabs label="Subjects" value={tab} onChange={setTab} tabs={[['subjects', 'Subjects'], ['syllabus', 'Syllabus tracking']]} />
                {tab === 'subjects' && <List key={d._id} dept={d} />}
                {tab === 'syllabus' && <Tracking key={d._id} dept={d} />}
            </Shell>
        )}</DeptGate>
    );
}

const facultyText = (s) => s.allocations.map((a) => `${a.name}${a.sections.length ? ` (${a.sections.join(', ')})` : ''}`).join(', ');
/** The subject as the server takes it, with other `allocations`. */
const bodyOf = (s, allocations = s.allocations) => ({
    name: s.name, code: s.code, semester: s.semester, category: s.category, credits: s.credits ?? '', hours: s.hours ?? '', academicYear: s.academicYear, description: s.description, active: s.active,
    allocations: allocations.map((a) => ({ teacherId: a.teacherId, sections: a.sections, role: a.role }))
});

function List({ dept }) {
    const q = useGet(dept, '/subjects');
    const [f, setF] = useState({ q: '', sem: '', cat: '', teacher: '' });
    const [open, setOpen] = useState(null);
    const [ask, setAsk] = useState(null);
    const rows = useMemo(() => q.data?.subjects || [], [q.data]);
    const d = q.data?.department || dept;
    const teachers = q.data?.teachers || [];
    const shown = useMemo(() => {
        const t = f.q.trim().toLowerCase();
        return rows.filter((s) => (!t || s.name.toLowerCase().includes(t) || s.code.toLowerCase().includes(t))
            && (!f.sem || String(s.semester) === f.sem) && (!f.cat || s.category === f.cat)
            && (!f.teacher || s.allocations.some((a) => a.teacherId === f.teacher)))
            .sort((a, b) => a.semester - b.semester || String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
    }, [rows, f]);
    // One card per semester.
    const bySem = useMemo(() => [...new Set(shown.map((s) => s.semester))].map((sem) => [sem, shown.filter((s) => s.semester === sem)]), [shown]);
    const doExport = async (kind) => {
        const h = ['Code', 'Name', 'Course', 'Semester', 'Type', 'Faculty', 'Credits', 'Teaching hours', 'Syllabus', 'Status'];
        const body = shown.map((s) => [s.code, s.name, dept.name, s.semester, categoryLabel(s.category), facultyText(s), s.credits ?? '', s.hours ?? '', s.syllabusFile ? 'Uploaded' : 'Not yet', s.active ? 'Active' : 'Inactive']);
        try {
            if (kind === 'pdf') await exportPdf({ title: `${dept.name} — Subjects`, lines: [`${shown.length} subjects · ${fmtDate(todayIST())}`], blocks: [{ head: h, body }], filename: `${dept.code || 'Department'} subjects`, landscape: true });
        } catch { /* closed */ }
    };
    const columns = [
        { key: 'code', label: 'Code', render: (s) => <b className="font-semibold text-slate-900">{s.code || '—'}</b> },
        { key: 'name', label: 'Name', render: (s) => <span className="font-medium text-slate-800">{s.name}</span> },
        { key: 'course', label: 'Course', render: () => dept.code || dept.name },
        { key: 'category', label: 'Type', render: (s) => categoryLabel(s.category) },
        { key: 'f', label: 'Faculty', render: (s) => (s.allocations.length ? <span className="line-clamp-2 max-w-[13rem] text-slate-600" title={facultyText(s)}>{facultyText(s)}</span> : <span className="text-xs font-semibold text-amber-700">Unassigned</span>) },
        { key: 'credits', label: 'Credits', align: 'center', render: (s) => s.credits ?? '—' },
        { key: 'hours', label: 'Hours', align: 'center', render: (s) => s.hours ?? '—' },
        { key: 'progress', label: 'Syllabus', render: (s) => (s.syllabusFile ? <a href={s.syllabusFile.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex max-w-[12rem] items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline" title={s.syllabusFile.name}><span className="truncate">{s.syllabusFile.name}</span><ExternalLink size={12} className="shrink-0" aria-hidden="true" /></a> : <span className="text-xs font-semibold text-amber-700">Not yet</span>) },
        { key: 'st', label: 'Status', render: (s) => <Status value={s.active ? 'active' : 'inactive'} /> },
        {
            key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (s) => (
                <RowActions>
                    <IconBtn label="Edit" onClick={() => setOpen({ mode: 'edit', id: s._id })}><Pencil size={15} /></IconBtn>
                    <IconBtn label="Delete" danger onClick={() => setAsk({ s, kind: 'delete' })}><Trash2 size={15} /></IconBtn>
                </RowActions>
            )
        }
    ];
    return (
        <div className="space-y-4">
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF({ q: '', sem: '', cat: '', teacher: '' })}>
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Code or name" />
                <Filter label="Semester" value={f.sem} onChange={(v) => setF({ ...f, sem: v })} className="sm:w-36"><option value="">All semesters</option>{Array.from({ length: d.semesters || 0 }, (_, i) => <option key={i + 1} value={i + 1}>Semester {i + 1}</option>)}</Filter>
                <Filter label="Type" value={f.cat} onChange={(v) => setF({ ...f, cat: v })} className="sm:w-36"><option value="">All types</option>{CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Filter>
                <Filter label="Faculty" value={f.teacher} onChange={(v) => setF({ ...f, teacher: v })}><option value="">All faculty</option>{teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</Filter>
                <div className="flex gap-2 sm:ml-auto">
                    <button type="button" className={btn.secondary} disabled={!shown.length} onClick={() => doExport('pdf')}><Download size={15} /> PDF</button>
                    <button type="button" className={btn.primary} onClick={() => setOpen({ mode: 'add' })}><Plus size={15} /> Add Subject</button>
                </div>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                bySem.length ? bySem.map(([sem, list]) => (
                    <section key={sem} className="space-y-2">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">Semester {sem}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">{list.length} subject{list.length === 1 ? '' : 's'}</span></h3>
                        <Table columns={columns} rows={list} pageSize={50} minWidth="70rem" onRow={(s) => s.syllabusFile && window.open(s.syllabusFile.url, '_blank', 'noopener')} />
                    </section>
                )) : <Card className="p-6"><EmptyState icon={BookOpen} title={rows.length ? 'No subject matches' : 'No subjects yet'} color="emerald">{rows.length ? 'Change the filters.' : 'Add the department’s first subject.'}</EmptyState></Card>
            )}
            {open?.mode === 'add' && <SubjectForm dept={dept} d={d} teachers={teachers} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {open?.mode === 'edit' && <SubjectForm dept={dept} d={d} teachers={teachers} id={open.id} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {ask?.kind === 'status' && (
                <Confirm title={`${ask.s.active ? 'Deactivate' : 'Activate'} ${ask.s.name}?`} confirmLabel={ask.s.active ? 'Deactivate' : 'Activate'}
                    onConfirm={() => send(dept, 'put', `/subjects/${ask.s._id}/status`, { active: !ask.s.active }).then(q.reload)} onClose={() => setAsk(null)}>
                    {ask.s.active ? 'It is kept with its marks and timetable, and left out of allocation and syllabus tracking.' : 'It is in use again.'}
                </Confirm>
            )}
            {ask?.kind === 'delete' && (
                <Confirm title={`Delete ${ask.s.name}?`} danger confirmLabel="Delete" onConfirm={() => send(dept, 'delete', `/subjects/${ask.s._id}`).then(q.reload)} onClose={() => setAsk(null)}>
                    The subject and its syllabus are deleted. A subject in a timetable, with marks, or in an examination cannot be deleted — make it inactive instead.
                </Confirm>
            )}
        </div>
    );
}

// ── Add / edit ────────────────────────────────────────────────────────────────
function SubjectForm({ dept, d, teachers, id, onClose, onSaved }) {
    const q = useGet(dept, id ? `/subjects/${id}` : null);
    if (id && !q.data) return <Drawer title="Edit subject" onClose={onClose}>{q.error ? <ErrorNote>{q.error}</ErrorNote> : <Loading />}</Drawer>;
    return <SubjectFormBody dept={dept} d={d} teachers={teachers} s={q.data?.subject} plan={q.data?.plan} onClose={onClose} onSaved={onSaved} />;
}
function SubjectFormBody({ dept, d, teachers, s, plan, onClose, onSaved }) {
    const [v, setV] = useState(() => ({
        name: s?.name || '', code: s?.code || '', description: s?.description || '', semester: String(s?.semester || 1), academicYear: s?.academicYear || yearOf(new Date()),
        credits: s?.credits ?? '', hours: s?.hours ?? '', category: s?.category || 'theory', active: s ? s.active : true,
        allocations: (s?.allocations || []).map((a) => ({ ...a })),
        syllabusFile: plan?.syllabusFile || null
    }));
    const [err, setErr] = useState({});
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setV({ ...v, [k]: e?.target ? e.target.value : e });
    const sections = d.sections || [];
    const save = async () => {
        const e = {};
        if (!v.name.trim()) e.name = 'Enter the subject name.';
        if (!v.code.trim()) e.code = 'Enter the subject code.';
        if (v.credits === '' || Number(v.credits) < 0) e.credits = 'Enter the credits.';
        if (v.allocations.some((a) => !a.teacherId)) e.allocations = 'Choose the teacher on every faculty row.';
        setErr(e);
        if (Object.keys(e).length) return;
        setBusy(true);
        const body = { ...bodyOf({ ...v, semester: Number(v.semester) }, v.allocations), plan: { syllabusFile: v.syllabusFile } };
        try { await send(dept, s ? 'put' : 'post', s ? `/subjects/${s._id}` : '/subjects', body); onSaved(); } catch (x) { setErr({ [x.field || 'form']: x.message }); setBusy(false); }
    };
    return (
        <Drawer title={s ? `Edit ${s.name}` : 'Add Subject'} onClose={onClose} wide
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : s ? 'Save changes' : 'Add subject'}</button></>}>
            <div className="space-y-5">
                <Err>{err.form}</Err>
                <Group title="Subject information">
                    <F label="Subject name" error={err.name}><input className={inputClass} value={v.name} onChange={set('name')} maxLength={120} /></F>
                    <F label="Subject code" error={err.code}><input className={`${inputClass} uppercase`} value={v.code} onChange={set('code')} maxLength={20} /></F>
                    <F label="Course"><input className={`${inputClass} bg-slate-50`} value={dept.name} readOnly /></F>
                    <F label="Academic year" error={err.academicYear}><input className={inputClass} value={v.academicYear} onChange={set('academicYear')} placeholder="2026-27" /></F>
                    <F label="Semester" error={err.semester}><Select tone="emerald" className={`${selectClass} w-full`} value={v.semester} onChange={set('semester')}>{Array.from({ length: d.semesters || 1 }, (_, i) => <option key={i + 1} value={i + 1}>Semester {i + 1}</option>)}</Select></F>
                    <F label="Subject type" error={err.category}><Select tone="emerald" className={`${selectClass} w-full`} value={v.category} onChange={set('category')}>{CATEGORIES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></F>
                    <F label="Credits" error={err.credits}><input type="number" min={0} max={20} step="0.5" className={inputClass} value={v.credits} onChange={set('credits')} /></F>
                    <F label="Teaching hours" optional error={err.hours}><input type="number" min={0} max={1000} className={inputClass} value={v.hours} onChange={set('hours')} /></F>
                    <F label="Status"><Select tone="emerald" className={`${selectClass} w-full`} value={v.active ? 'active' : 'inactive'} onChange={(e) => setV({ ...v, active: e.target.value === 'active' })}><option value="active">Active</option><option value="inactive">Inactive</option></Select></F>
                </Group>
                <fieldset className="rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">Faculty assignment</legend>
                    <AllocRows rows={v.allocations} teachers={teachers} sections={sections} onChange={(allocations) => setV({ ...v, allocations })} />
                    {err.allocations && <p className="mt-2 text-xs font-semibold text-rose-600">{err.allocations}</p>}
                </fieldset>
                <fieldset className="rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">Syllabus</legend>
                    <FilePick dept={dept} value={v.syllabusFile} onChange={set('syllabusFile')} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,image/*" label="Upload syllabus" />
                </fieldset>
            </div>
        </Drawer>
    );
}
const Group = ({ title, children }) => (
    <fieldset className="rounded-xl border border-slate-200 p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">{title}</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{children}</div>
    </fieldset>
);

/** Faculty rows: teacher, sections (none = all), role. */
function AllocRows({ rows, teachers, sections, onChange }) {
    const setRow = (i, k, x) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: x } : r)));
    return (
        <div className="space-y-2">
            {rows.map((a, i) => (
                <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2.5">
                    <F label="Faculty" className="min-w-[12rem] flex-1"><Select tone="emerald" className={`${selectClass} w-full`} value={a.teacherId || ''} onChange={(e) => setRow(i, 'teacherId', e.target.value)}><option value="">Choose</option>{teachers.map((t) => <option key={t._id} value={t._id} disabled={rows.some((r, j) => j !== i && r.teacherId === t._id)}>{t.name}</option>)}</Select></F>
                    <F label="Role" className="w-36"><Select tone="emerald" className={`${selectClass} w-full`} value={a.role || 'Primary'} onChange={(e) => setRow(i, 'role', e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</Select></F>
                    {sections.length > 0 && (
                        <div><span className="mb-1 block text-xs font-semibold text-slate-600">Sections</span>
                            <span className="flex gap-1">{sections.map((sec) => {
                                const on = (a.sections || []).includes(sec);
                                return <button key={sec} type="button" onClick={() => setRow(i, 'sections', on ? a.sections.filter((x) => x !== sec) : [...(a.sections || []), sec])} className={`rounded-md px-2.5 py-2 text-xs font-semibold ring-1 ${on ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-600 ring-slate-300'}`}>{sec}</button>;
                            })}</span>
                        </div>
                    )}
                    <IconBtn label="Remove" danger onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 size={15} /></IconBtn>
                </div>
            ))}
            {sections.length > 0 && rows.length > 0 && <p className="text-xs text-slate-400">No section picked means every section.</p>}
            <button type="button" className={btn.ghost} onClick={() => onChange([...rows, { teacherId: '', sections: [], role: rows.length ? 'Co-teacher' : 'Primary' }])}><Plus size={13} /> Add faculty</button>
        </div>
    );
}

// ── Syllabus tracking ─────────────────────────────────────────────────────────
function Tracking({ dept }) {
    const q = useGet(dept, '/syllabus');
    const [f, setF] = useState({ q: '', sem: '' });
    const [open, setOpen] = useState(null);
    const rows = useMemo(() => q.data?.rows || [], [q.data]);
    const shown = useMemo(() => rows.filter((s) => (!f.q || `${s.code} ${s.name}`.toLowerCase().includes(f.q.toLowerCase())) && (!f.sem || String(s.semester) === f.sem))
        .sort((a, b) => a.semester - b.semester || String(a.code).localeCompare(String(b.code), 'en', { numeric: true })), [rows, f]);
    const sems = [...new Set(rows.map((s) => s.semester))].sort((a, b) => a - b);
    const bySem = [...new Set(shown.map((s) => s.semester))].map((sem) => [sem, shown.filter((s) => s.semester === sem)]);
    const doExport = async (kind) => {
        const h = ['Code', 'Subject', 'Sem', 'Faculty', 'Units', 'Completed', 'Pending', '%', 'Expected', 'Completed on', 'Status'];
        const body = shown.map((s) => [s.code, s.name, s.semester, facultyText(s), s.progress.units, s.progress.unitsDone, s.progress.units - s.progress.unitsDone, s.progress.percent, s.expectedCompletion, s.progress.completedOn, s.status.replace('_', ' ')]);
        try {
            if (kind === 'pdf') await exportPdf({ title: `${dept.name} — Syllabus progress`, lines: [fmtDate(todayIST())], blocks: [{ head: h, body }], filename: `${dept.code || 'Department'} syllabus`, landscape: true });
        } catch { /* closed */ }
    };
    const s = rows.find((x) => x._id === open);
    return (
        <div className="space-y-4">
            <Toolbar active={Boolean(f.q || f.sem)} onClear={() => setF({ q: '', sem: '' })}>
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Subject" />
                <Filter label="Semester" value={f.sem} onChange={(v) => setF({ ...f, sem: v })} className="sm:w-36"><option value="">All semesters</option>{sems.map((x) => <option key={x} value={x}>Semester {x}</option>)}</Filter>
                <div className="flex gap-2 sm:ml-auto">
                    <button type="button" className={btn.secondary} disabled={!shown.length} onClick={() => doExport('pdf')}><Download size={15} /> PDF</button>
                </div>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                bySem.length ? bySem.map(([sem, list]) => (
                    <section key={sem} className="space-y-2">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">Semester {sem}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">{list.length} subject{list.length === 1 ? '' : 's'}</span></h3>
                <Table rows={list} pageSize={50} minWidth="62rem" onRow={(x) => setOpen(x._id)} columns={[
                    { key: 'code', label: 'Subject', render: (x) => <span><b className="font-semibold text-slate-900">{x.code}</b> {x.name}</span> },
                    { key: 'f', label: 'Faculty', render: (x) => <span className="line-clamp-1 max-w-[11rem] text-slate-600">{x.allocations.map((a) => a.name).join(', ') || '—'}</span> },
                    { key: 'u', label: 'Units', align: 'center', render: (x) => x.progress.units },
                    { key: 'd', label: 'Done', align: 'center', render: (x) => x.progress.unitsDone },
                    { key: 'p', label: 'Pending', align: 'center', render: (x) => x.progress.units - x.progress.unitsDone },
                    { key: 'pct', label: 'Progress', render: (x) => <span className="flex min-w-[9rem] items-center gap-2"><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${x.status === 'delayed' ? 'bg-rose-500' : 'bg-emerald-500'}`} style={{ width: `${x.progress.percent}%` }} /></span><span className="w-9 text-right text-xs font-semibold tabular-nums text-slate-600">{x.progress.percent}%</span></span> },
                    { key: 'expectedCompletion', label: 'Expected', render: (x) => (x.expectedCompletion ? fmtDate(x.expectedCompletion) : '—') },
                    { key: 'done', label: 'Completed', render: (x) => (x.progress.completedOn ? fmtDate(x.progress.completedOn) : '—') },
                    { key: 'status', label: 'Status', render: (x) => <Status value={x.status} /> }
                ]} />
                    </section>
                )) : <Muted>No active subjects.</Muted>
            )}
            {s && (
                <Drawer title={`${s.code} · ${s.name}`} subtitle={`${s.progress.topicsDone} of ${s.progress.topics} topics · ${s.progress.percent}%`} onClose={() => setOpen(null)} wide>
                    <div className="space-y-4">
                        {s.units.length ? <Table rows={s.units} pageSize={30} minWidth="40rem" columns={[
                            { key: 'title', label: 'Unit', render: (u) => <span className="font-medium text-slate-800">{u.title}</span> },
                            { key: 'total', label: 'Topics', align: 'center' }, { key: 'done', label: 'Done', align: 'center' }, { key: 'pending', label: 'Pending', align: 'center' },
                            { key: 'plannedDate', label: 'Planned', render: (u) => (u.plannedDate ? fmtDate(u.plannedDate) : '—') }, { key: 'doneAt', label: 'Completed', render: (u) => (u.doneAt ? fmtDate(u.doneAt) : '—') },
                            { key: 'status', label: 'Status', render: (u) => <Status value={u.status} /> }
                        ]} /> : <Muted>No syllabus set for this subject.</Muted>}
                        <Section title="Updates from faculty">{s.log.length ? <ul className="space-y-2 text-sm">{s.log.map((l, i) => <li key={i} className="flex gap-3"><span className="w-28 shrink-0 text-xs text-slate-400">{fmtDate(l.at)}</span><span className="text-slate-700">{l.text} <span className="text-slate-400">· {l.by}</span></span></li>)}</ul> : <Muted>No updates yet.</Muted>}</Section>
                    </div>
                </Drawer>
            )}
        </div>
    );
}
