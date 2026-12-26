/**
 * Examination Setup (HOD → Exam management): the department's examinations — the list with filters, a
 * four-step creation (basics, configuration, subjects, review) that also edits, and each examination's
 * page with its subjects, timetable, question papers, marks and results.
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    Plus, CalendarRange, Pencil, Copy, Archive, Ban, RotateCcw, Trash2, Eye, Check,
    FileText, ClipboardList, BarChart3, BookOpen, ArrowRight, ArrowLeft, Save, Lock, Users
} from 'lucide-react';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';
import {
    Shell, DeptGate, Toolbar, SearchBox, Filter, Table, RowActions, IconBtn, Status, Tabs, F, Bar
} from './shared';
import { useDepartment, useHod, hodSend, fmtDate, fmtTime, subLabel, statusLabel, todayIST } from './examKit';

const STATUSES = ['draft', 'scheduled', 'ongoing', 'completed', 'cancelled', 'archived'];

// ── The list ────────────────────────────────────────────────────────────────
const List = ({ dept, deptState }) => {
    const navigate = useNavigate();
    const q = useHod(dept, '/exams');
    const [f, setF] = useState({ q: '', year: '', semester: '', type: '', status: '' });
    const [note, setNote] = useState(() => ({ ok: window.history.state?.usr?.message || '', error: '' }));
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    const exams = q.data?.exams || [];
    const years = [...new Set(exams.map((e) => e.academicYear).filter(Boolean))].sort().reverse();
    const types = [...new Set(exams.map((e) => e.type))];
    const rows = exams.filter((e) => (!f.q || `${e.name} ${e.type}`.toLowerCase().includes(f.q.toLowerCase())) && (!f.year || e.academicYear === f.year)
        && (!f.semester || e.semester === Number(f.semester)) && (!f.type || e.type === f.type) && (!f.status || e.status === f.status));
    const act = async (fn) => { setNote({ ok: '', error: '' }); try { setNote({ ok: (await fn()).message, error: '' }); q.reload(); } catch (err) { setNote({ ok: '', error: err.message }); } };
    const columns = [
        { key: 'name', label: 'Exam name', render: (e) => <span className="block min-w-[10rem]"><span className="block font-semibold text-slate-900">{e.name}</span>{!e.writable && <span className="text-[11px] text-slate-400">Examination board</span>}</span> },
        { key: 'type', label: 'Exam type', render: (e) => <span className="whitespace-nowrap">{e.type}</span> },
        { key: 'year', label: 'Academic year', render: (e) => e.academicYear || '—' },
        { key: 'course', label: 'Course', render: (e) => <span className="whitespace-nowrap">{e.course.code || e.course.name}</span> },
        { key: 'sem', label: 'Semester', align: 'center', render: (e) => `${e.semester}${e.section ? ` · ${e.section}` : ''}` },
        { key: 'start', label: 'Start date', render: (e) => <span className="whitespace-nowrap">{fmtDate(e.startDate)}</span> },
        { key: 'end', label: 'End date', render: (e) => <span className="whitespace-nowrap">{fmtDate(e.endDate)}</span> },
        { key: 'subjects', label: 'Subjects', align: 'center', render: (e) => e.totalSubjects },
        { key: 'status', label: 'Status', render: (e) => <Status value={e.status} /> },
        {
            key: 'act', label: <span className="sr-only">Actions</span>, align: 'right', render: (e) => (
                <RowActions>
                    <IconBtn label="Open" onClick={() => navigate(`/teacher/exams/setup/${e._id}`)}><Eye size={15} /></IconBtn>
                    {e.writable && !['cancelled', 'archived'].includes(e.status) && <IconBtn label="Edit" onClick={() => navigate(`/teacher/exams/setup/${e._id}/edit`)}><Pencil size={15} /></IconBtn>}
                    {e.writable && <IconBtn label="Delete" onClick={() => window.confirm(`Delete ${e.name} completely? Its timetable, question papers, marks and results are deleted too. This cannot be undone.`) && act(() => hodSend(dept, 'delete', `/exams/${e._id}`))}><Trash2 size={15} className="text-rose-600" /></IconBtn>}
                </RowActions>
            )
        }
    ];
    return (
        <Shell dept={deptState} crumbs={[]}>
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF({ q: '', year: '', semester: '', type: '', status: '' })}>
                <SearchBox value={f.q} onChange={set('q')} placeholder="Search examinations" />
                <Filter label="Academic year" value={f.year} onChange={set('year')} className="sm:w-36"><option value="">All years</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Filter>
                <Filter label="Semester" value={f.semester} onChange={set('semester')} className="sm:w-36"><option value="">All semesters</option>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Filter>
                <Filter label="Exam type" value={f.type} onChange={set('type')} className="sm:w-52"><option value="">All types</option>{types.map((t) => <option key={t} value={t}>{t}</option>)}</Filter>
                <Filter label="Status" value={f.status} onChange={set('status')} className="sm:w-36"><option value="">All statuses</option>{STATUSES.map((t) => <option key={t} value={t}>{statusLabel(t)}</option>)}</Filter>
                <Link to="/teacher/exams/setup/new" className={`${btn.primary} sm:ml-auto`}><Plus size={16} /> Create Examination</Link>
            </Toolbar>
            <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : (
                <Table columns={columns} rows={rows} onRow={(e) => navigate(`/teacher/exams/setup/${e._id}`)} minWidth="62rem"
                    empty={<Card className="p-6"><EmptyState icon={ClipboardList} title={exams.length ? 'No examination matches' : 'No examinations yet'} color="emerald">{exams.length ? 'Change or clear the filters.' : 'Create the department’s first examination: its subjects, dates and marks. Its timetable, question papers and marks follow from it.'}</EmptyState></Card>} />
            )}
        </Shell>
    );
};

// ── Create / edit ───────────────────────────────────────────────────────────
const STEPS = ['Basic information', 'Configuration', 'Subjects', 'Review'];
const fromExam = (e) => ({
    name: e.name, type: e.type, academicYear: e.academicYear, semester: String(e.semester), section: e.section || '', description: e.description || '',
    startDate: e.startDate || '', endDate: e.endDate || '', maxMarks: String(e.maxMarks), passMarks: String(e.passMarks), duration: String(e.duration || 180),
    venue: e.venue || '', status: e.storedStatus,
    subjects: Object.fromEntries((e.subjects || []).map((s) => [s._id, { on: true, maxMarks: String(s.maxMarks), passMarks: String(s.passMarks), duration: String(s.duration), mode: s.mode }]))
});
const Wizard = ({ dept, deptState, exam }) => {
    const navigate = useNavigate();
    const meta = useHod(dept, '/meta');
    const [step, setStep] = useState(0);
    const [f, setF] = useState(() => (exam ? fromExam(exam) : { name: '', type: 'Internal Assessment 1', academicYear: '', semester: '1', section: '', description: '', startDate: '', endDate: '', maxMarks: '50', passMarks: '20', duration: '90', venue: '', subjects: {} }));
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const m = meta.data;
    const year = f.academicYear || m?.currentYear || '';
    const [own, setOwnType] = useState(false);
    const set = (k) => (e) => { const v = e?.target ? e.target.value : e; setF((x) => ({ ...x, [k]: v })); setErrors((x) => ({ ...x, [k]: '' })); };
    const inSem = (m?.subjects || []).filter((s) => s.semester === Number(f.semester));
    const conf = (s) => ({ on: !exam, maxMarks: f.maxMarks, passMarks: f.passMarks, duration: f.duration, mode: s.kind === 'practical' ? 'practical' : 'theory', ...(f.subjects[s._id] || {}) });
    const setSub = (id, k, v) => setF((x) => ({ ...x, subjects: { ...x.subjects, [id]: { ...conf(inSem.find((s) => s._id === id)), [k]: v } } }));
    const chosen = inSem.filter((s) => conf(s).on);
    const check = (n, draft) => {
        const e = {};
        if (n === 0) {
            if (!f.name.trim()) e.name = 'Enter the examination’s name.';
            if (!f.type.trim()) e.type = 'Choose or type the examination type.';
            if (!year) e.academicYear = 'Choose the academic year.';
        }
        if (n === 1 && !draft) {
            if (!f.startDate) e.startDate = 'Set the start date.';
            else if (f.startDate < todayIST() && f.startDate !== (exam?.startDate || '')) e.startDate = 'The start date cannot be in the past.';
            if (!f.endDate) e.endDate = 'Set the end date.';
            if (f.startDate && f.endDate && f.endDate < f.startDate) e.endDate = 'The end date is before the start date.';
            if (!(Number(f.maxMarks) >= 1 && Number(f.maxMarks) <= 1000)) e.maxMarks = 'Between 1 and 1000.';
            if (!(Number(f.passMarks) >= 0 && Number(f.passMarks) <= Number(f.maxMarks))) e.passMarks = 'Between 0 and the total marks.';
            if (!(Number(f.duration) >= 10 && Number(f.duration) <= 600)) e.duration = 'Between 10 and 600 minutes.';
        }
        if (n === 2 && !draft) {
            if (!chosen.length) e.subjects = 'Select at least one subject.';
            for (const s of chosen) { const c = conf(s); if (!(Number(c.maxMarks) >= 1) || !(Number(c.passMarks) >= 0 && Number(c.passMarks) <= Number(c.maxMarks)) || !(Number(c.duration) >= 10 && Number(c.duration) <= 600)) e.subjects = `${s.name}: check its marks and duration.`; }
        }
        setErrors(e);
        return !Object.keys(e).length;
    };
    const next = () => { if (check(step)) setStep((x) => x + 1); };
    const save = async (status) => {
        const draft = status === 'draft';
        for (let n = 0; n < 3; n += 1) if (!check(n, draft)) { setStep(n); return; }
        setBusy(true); setError('');
        const body = {
            ...f, academicYear: year, status, semester: Number(f.semester),
            subjects: chosen.map((s) => { const c = conf(s); return { subjectId: s._id, maxMarks: Number(c.maxMarks), passMarks: Number(c.passMarks), duration: Number(c.duration), mode: c.mode }; })
        };
        try {
            const r = exam ? await hodSend(dept, 'put', `/exams/${exam._id}`, body) : await hodSend(dept, 'post', '/exams', body);
            // Back to the list of examinations (2026-12-23, the user), with the confirmation above it.
            navigate('/teacher/exams/setup', { state: { message: r.message } });
        } catch (err) {
            setError(err.message);
            if (err.field) { setErrors({ [err.field]: err.message }); setStep(['name', 'type', 'academicYear', 'semester', 'section'].includes(err.field) ? 0 : err.field === 'subjects' ? 2 : 1); }
        } finally { setBusy(false); }
    };
    if (meta.loading && !m) return <Loading />;
    if (meta.error) return <ErrorNote onRetry={meta.reload}>{meta.error}</ErrorNote>;
    // The list without "Other": that is the head's own type, typed in.
    const listTypes = (m?.types || []).filter((t) => t !== 'Other');
    const ownType = own || Boolean(f.type && m && !listTypes.includes(f.type));
    const typed = (k, props = {}) => <input className={inputClass} value={f[k]} onChange={set(k)} {...props} />;

    return (
        <Shell dept={exam ? null : deptState} crumbs={[]}>
            <ol className="grid grid-cols-4 gap-2" aria-label="Steps">
                {STEPS.map((l, i) => (
                    <li key={l}>
                        <button type="button" onClick={() => (i < step || check(step)) && setStep(i)} aria-current={i === step ? 'step' : undefined}
                            className={`flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left transition ${i === step ? 'border-emerald-600 bg-emerald-50' : i < step ? 'border-emerald-200 bg-white' : 'border-slate-200 bg-white'}`}>
                            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i < step ? 'bg-emerald-600 text-white' : i === step ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-500'}`}>{i < step ? <Check size={13} /> : i + 1}</span>
                            <span className={`hidden truncate text-sm font-semibold sm:block ${i === step ? 'text-emerald-900' : 'text-slate-600'}`}>{l}</span>
                        </button>
                    </li>
                ))}
            </ol>
            <ErrorNote>{error}</ErrorNote>
            <Card>
                {step === 0 && (
                    <div className="grid gap-4 sm:grid-cols-2">
                        <F label="Examination name" error={errors.name}>{typed('name', { placeholder: 'e.g. First Internal Assessment — Sem 3' })}</F>
                        <F label="Examination type" error={errors.type} hint={ownType ? 'Type the examination’s type, e.g. Internal Assessment 5 or Unit Test.' : undefined}>
                            <Select tone="emerald" value={ownType ? '__own' : f.type} onChange={(e) => { const v = e.target.value; setOwnType(v === '__own'); set('type')(v === '__own' ? '' : v); }} className={`${selectClass} w-full`}>
                                {listTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                                <option value="__own">Other — type your own</option>
                            </Select>
                            {ownType && <input className={`${inputClass} mt-2`} value={f.type} onChange={set('type')} maxLength={60} placeholder="Examination type" aria-label="Examination type" autoFocus />}
                        </F>
                        <F label="Academic year" error={errors.academicYear}><Select tone="emerald" value={year} onChange={set('academicYear')} className={`${selectClass} w-full`}>{(m?.academicYears || []).map((y) => <option key={y} value={y}>{y}</option>)}</Select></F>
                        <F label="Course"><div className={`${inputClass} bg-slate-50 text-slate-600`}>{m?.department?.name}{m?.department?.code ? ` (${m.department.code})` : ''}</div></F>
                        <F label="Semester" error={errors.semester}><Select tone="emerald" value={f.semester} onChange={set('semester')} className={`${selectClass} w-full`} disabled={Boolean(exam?.subjects?.some((s) => s.slot))}>{Array.from({ length: m?.department?.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Select></F>
                    </div>
                )}
                {step === 1 && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <F label="Start date" error={errors.startDate}>{typed('startDate', { type: 'date', min: exam?.startDate && exam.startDate < todayIST() ? exam.startDate : todayIST() })}</F>
                        <F label="End date" error={errors.endDate}>{typed('endDate', { type: 'date', min: f.startDate || undefined })}</F>
                        <F label="Examination duration (minutes)" error={errors.duration}>{typed('duration', { type: 'number', min: 10, max: 600 })}</F>
                        <F label="Total marks" error={errors.maxMarks} hint="The default for every subject.">{typed('maxMarks', { type: 'number', min: 1, max: 1000 })}</F>
                        <F label="Passing marks" error={errors.passMarks}>{typed('passMarks', { type: 'number', min: 0 })}</F>
                    </div>
                )}
                {step === 2 && (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm text-slate-600">Subjects of <b>Semester {f.semester}</b>. Select those in this examination and adjust their marks and duration.</p>
                            {inSem.length > 0 && <button type="button" className={btn.ghost} onClick={() => setF((x) => ({ ...x, subjects: Object.fromEntries(inSem.map((s) => [s._id, { ...conf(s), on: chosen.length !== inSem.length }])) }))}>{chosen.length === inSem.length ? 'Clear all' : 'Select all'}</button>}
                        </div>
                        {errors.subjects && <p className="text-xs font-semibold text-rose-600">{errors.subjects}</p>}
                        {!inSem.length ? <EmptyState icon={BookOpen} title="No subjects in this semester" color="emerald">Add the semester’s subjects in My department → Subjects first.</EmptyState> : (
                            <div className="overflow-x-auto rounded-lg border border-slate-200">
                                <table className="w-full min-w-[52rem] text-sm">
                                    <thead className="bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500"><tr><th className="w-10 px-3 py-2.5" /><th className="px-3 py-2.5">Subject</th><th className="px-3 py-2.5">Code</th><th className="px-3 py-2.5">Assigned faculty</th><th className="px-3 py-2.5">Exam type</th><th className="px-3 py-2.5">Max marks</th><th className="px-3 py-2.5">Passing</th><th className="px-3 py-2.5">Duration (min)</th></tr></thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {inSem.map((s) => {
                                            const c = conf(s);
                                            const cell = (k, w = 'w-20') => <input type="number" disabled={!c.on} value={c[k]} onChange={(e) => setSub(s._id, k, e.target.value)} className={`${inputClass} ${w} py-1.5`} aria-label={`${s.name} ${k}`} />;
                                            return (
                                                <tr key={s._id} className={c.on ? 'bg-emerald-50/30' : ''}>
                                                    <td className="px-3 py-2"><input type="checkbox" checked={c.on} onChange={(e) => setSub(s._id, 'on', e.target.checked)} aria-label={`Include ${s.name}`} className="h-4 w-4 accent-emerald-600" /></td>
                                                    <td className="px-3 py-2 font-medium text-slate-800">{s.name}</td>
                                                    <td className="px-3 py-2 text-slate-500">{s.code || '—'}</td>
                                                    <td className="px-3 py-2 text-slate-600">{s.faculty.map((t) => t.name).join(', ') || <span className="text-amber-600">Not assigned</span>}</td>
                                                    <td className="px-3 py-2"><Select tone="emerald" value={c.mode} disabled={!c.on} onChange={(e) => setSub(s._id, 'mode', e.target.value)} className={`${selectClass} w-28 py-1.5`} aria-label={`${s.name} exam type`}><option value="theory">Theory</option><option value="practical">Practical</option></Select></td>
                                                    <td className="px-3 py-2">{cell('maxMarks')}</td><td className="px-3 py-2">{cell('passMarks')}</td><td className="px-3 py-2">{cell('duration', 'w-24')}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
                {step === 3 && (
                    <div className="space-y-6">
                        <section>
                            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Examination details</h3>
                            <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200 sm:grid-cols-4">
                                {[
                                    ['Examination name', f.name], ['Type', f.type], ['Academic year', year], ['Course', m?.department?.name],
                                    ['Semester', `Semester ${f.semester}`], ['Sections', f.section ? `Section ${f.section}` : 'All sections'],
                                    ['Start date', f.startDate ? fmtDate(f.startDate) : ''], ['End date', f.endDate ? fmtDate(f.endDate) : ''],
                                    ['Total marks', f.maxMarks], ['Passing marks', f.passMarks], ['Duration', f.duration ? `${f.duration} minutes` : ''], ['Subjects', String(chosen.length)]
                                ].map(([l, v]) => (
                                    <div key={l} className="-mb-px -mr-px border-b border-r border-slate-200 px-4 py-3">
                                        <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{l}</dt>
                                        <dd className="mt-1 truncate text-sm font-semibold text-slate-900" title={v || ''}>{v || '—'}</dd>
                                    </div>
                                ))}
                            </dl>
                        </section>
                        <section>
                            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Subjects ({chosen.length})</h3>
                            {!chosen.length ? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">No subject selected. You can save a draft, but not create the examination.</p> : (
                                <div className="overflow-x-auto rounded-lg border border-slate-200">
                                    <table className="w-full min-w-[36rem] text-sm">
                                        <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                            <tr><th className="px-4 py-2.5">#</th><th className="px-4 py-2.5">Code</th><th className="px-4 py-2.5">Subject</th><th className="px-4 py-2.5">Mode</th><th className="px-4 py-2.5 text-right">Max marks</th><th className="px-4 py-2.5 text-right">Pass marks</th><th className="px-4 py-2.5 text-right">Duration</th></tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {chosen.map((s, i) => {
                                                const c = conf(s);
                                                return (
                                                    <tr key={s._id}>
                                                        <td className="px-4 py-2.5 tabular-nums text-slate-400">{i + 1}</td>
                                                        <td className="px-4 py-2.5 font-medium text-slate-700">{s.code || '—'}</td>
                                                        <td className="px-4 py-2.5 font-semibold text-slate-900">{s.name}</td>
                                                        <td className="px-4 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.mode === 'practical' ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'}`}>{c.mode === 'practical' ? 'Practical' : 'Theory'}</span></td>
                                                        <td className="px-4 py-2.5 text-right tabular-nums">{c.maxMarks}</td>
                                                        <td className="px-4 py-2.5 text-right tabular-nums">{c.passMarks}</td>
                                                        <td className="px-4 py-2.5 text-right tabular-nums">{c.duration} min</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </div>
                )}
            </Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                    <button type="button" className={btn.secondary} onClick={() => navigate(exam ? `/teacher/exams/setup/${exam._id}` : '/teacher/exams/setup')}>Cancel</button>
                    {step > 0 && <button type="button" className={btn.secondary} onClick={() => setStep(step - 1)}><ArrowLeft size={16} /> Back</button>}
                </div>
                <div className="flex gap-2">
                    {(!exam || exam.storedStatus === 'draft') && <button type="button" className={btn.secondary} disabled={busy} onClick={() => save('draft')}><Save size={16} /> Save as Draft</button>}
                    {step < 3 ? <button type="button" className={btn.primary} onClick={next}>Next <ArrowRight size={16} /></button>
                        : <button type="button" className={btn.primary} disabled={busy} onClick={() => save('scheduled')}>{busy ? 'Saving…' : exam && exam.storedStatus !== 'draft' ? <><Save size={16} /> Save changes</> : <><Check size={16} /> Create Examination</>}</button>}
                </div>
            </div>
        </Shell>
    );
};

// ── One examination ─────────────────────────────────────────────────────────
const Detail = ({ dept, deptState, id, edit }) => {
    const navigate = useNavigate();
    const q = useHod(dept, `/exams/${id}`);
    const [tab, setTab] = useState('subjects');
    const [note, setNote] = useState(() => ({ ok: window.history.state?.usr?.message || '', error: '' }));
    const e = q.data?.exam;
    if (q.loading && !e) return <Loading />;
    if (q.error) return <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote>;
    if (!e) return null;
    if (edit) return e.writable ? <Wizard dept={dept} deptState={deptState} exam={e} /> : <ErrorNote>Semester exams are run by the examination board.</ErrorNote>;
    const act = async (fn, after) => { setNote({ ok: '', error: '' }); try { const r = await fn(); setNote({ ok: r.message, error: '' }); if (after) after(r); else q.reload(); } catch (err) { setNote({ ok: '', error: err.message }); } };
    const move = (status) => act(() => hodSend(dept, 'post', `/exams/${e._id}/status`, { status }));
    const p = e.progress;
    const subjects = e.subjects;
    return (
        <Shell crumbs={[]}
            actions={e.writable && (
                <>
                    {e.storedStatus === 'draft' && <button type="button" className={btn.primary} onClick={() => move('scheduled')}><Check size={16} /> Create Examination</button>}
                    {!['cancelled', 'archived'].includes(e.status) && <Link to={`/teacher/exams/setup/${e._id}/edit`} className={btn.secondary}><Pencil size={15} /> Edit</Link>}
                    {['draft', 'scheduled', 'ongoing'].includes(e.status) && <button type="button" className={btn.danger} onClick={() => window.confirm(`Cancel ${e.name}? Its timetable is unpublished.`) && move('cancelled')}><Ban size={15} /> Cancel exam</button>}
                    {['completed', 'cancelled'].includes(e.status) && <button type="button" className={btn.secondary} onClick={() => move('archived')}><Archive size={15} /> Archive</button>}
                    {['cancelled', 'archived'].includes(e.status) && <button type="button" className={btn.secondary} onClick={() => move('restore')}><RotateCcw size={15} /> Restore</button>}
                    {e.writable && <button type="button" className={btn.danger} onClick={() => window.confirm(`Delete ${e.name} completely? Its timetable, question papers, marks and results are deleted too. This cannot be undone.`) && act(() => hodSend(dept, 'delete', `/exams/${e._id}`), () => navigate('/teacher/exams/setup'))}><Trash2 size={15} /> Delete</button>}
                </>
            )}>
            <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
            {!e.writable && <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock size={13} /> Run by the examination board; read-only here.</p>}
            <Card className="p-0 sm:p-0">
                <div className="border-b border-slate-200 px-5 py-3"><h3 className="text-sm font-semibold text-slate-900">Progress</h3></div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[40rem] text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <tr><th className="px-5 py-2.5">Stage</th><th className="px-5 py-2.5">Progress</th><th className="px-5 py-2.5">Details</th><th className="px-5 py-2.5">Status</th><th className="px-5 py-2.5" /></tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {[
                                { icon: CalendarRange, stage: 'Timetable', done: p.timetable.done, total: p.timetable.total, detail: `${p.timetable.done} of ${p.timetable.total} subjects scheduled`, status: p.timetable.published ? 'published' : 'unpublished', to: `/teacher/exams/timetable?examId=${e._id}` },
                                { icon: FileText, stage: 'Question papers', done: p.papers.approved, total: p.papers.total, detail: `${p.papers.submitted} submitted · ${p.papers.approved} approved`, status: p.papers.total && p.papers.approved >= p.papers.total ? 'approved' : p.papers.submitted ? 'submitted' : 'pending', to: `/teacher/exams/papers?examId=${e._id}` },
                                { icon: ClipboardList, stage: 'Marks', done: p.marks.entered, total: p.marks.total, detail: 'Entered and submitted by subject teachers', status: p.marks.total && p.marks.entered >= p.marks.total ? 'completed' : p.marks.entered ? 'in_progress' : 'not_started', to: '/teacher/exams/marks' },
                                { icon: BarChart3, stage: 'Results', done: p.results.published ? 1 : 0, total: null, detail: p.results.published ? 'Published to students' : 'Worked out from approved marks', status: p.results.published ? 'published' : 'unpublished', to: '/teacher/exams/results' }
                            ].map((r) => (
                                <tr key={r.stage}>
                                    <td className="px-5 py-3"><span className="flex items-center gap-2.5 font-semibold text-slate-800"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><r.icon size={15} aria-hidden="true" /></span>{r.stage}</span></td>
                                    <td className="w-56 px-5 py-3">{r.total === null ? <span className="text-slate-400">—</span> : <Bar value={r.done} total={r.total} />}</td>
                                    <td className="px-5 py-3 text-slate-600">{r.detail}</td>
                                    <td className="px-5 py-3"><Status value={r.status} /></td>
                                    <td className="px-5 py-3 text-right">{e.writable && <Link to={r.to} className="text-xs font-semibold text-emerald-700 hover:underline">Open</Link>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>
            <Tabs label="Examination" value={tab} onChange={setTab} tabs={[['subjects', 'Subjects', subjects.length], ['timetable', 'Timetable'], ['papers', 'Question Papers'], ['marks', 'Marks'], ['results', 'Results']]} />
            {tab === 'subjects' && (
                <Table rows={subjects} pageSize={20} minWidth="44rem" columns={[
                    { key: 'n', label: 'Subject', render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
                    { key: 'c', label: 'Code', render: (s) => s.code || '—' },
                    { key: 'f', label: 'Assigned faculty', render: (s) => s.faculty.map((t) => t.name).join(', ') || <span className="text-amber-600">Not assigned</span> },
                    { key: 't', label: 'Exam type', render: (s) => (s.mode === 'practical' ? 'Practical' : 'Theory') },
                    { key: 'm', label: 'Max / pass', align: 'center', render: (s) => `${s.maxMarks} / ${s.passMarks}` },
                    { key: 'd', label: 'Duration', align: 'center', render: (s) => `${s.duration} min` }
                ]} empty={<Card className="p-6"><EmptyState icon={BookOpen} title="No subjects selected" color="emerald">Edit the examination to choose its subjects.</EmptyState></Card>} />
            )}
            {tab === 'timetable' && (
                <Table rows={subjects} pageSize={20} minWidth="44rem" columns={[
                    { key: 'n', label: 'Subject', render: (s) => <span className="font-medium text-slate-900">{subLabel(s)}</span> },
                    { key: 'd', label: 'Date', render: (s) => (s.slot?.date ? fmtDate(s.slot.date, { weekday: 'short', day: 'numeric', month: 'short' }) : <span className="text-amber-600">Not scheduled</span>) },
                    { key: 't', label: 'Time', render: (s) => (s.slot?.start ? `${fmtTime(s.slot.start)} – ${fmtTime(s.slot.end)}` : '—') },
                    { key: 'r', label: 'Room', render: (s) => s.slot?.room || '—' },
                    { key: 'i', label: 'Invigilator', render: (s) => s.slot?.invigilator || '—' }
                ]} />
            )}
            {tab === 'papers' && (
                <Table rows={subjects} pageSize={20} minWidth="36rem" columns={[
                    { key: 'n', label: 'Subject', render: (s) => <span className="font-medium text-slate-900">{subLabel(s)}</span> },
                    { key: 'f', label: 'Faculty', render: (s) => s.faculty.map((t) => t.name).join(', ') || '—' },
                    { key: 'p', label: 'Paper', render: (s) => s.paper?.title || '—' },
                    { key: 's', label: 'Status', render: (s) => <Status value={s.paper?.status || 'not_submitted'} /> }
                ]} />
            )}
            {tab === 'marks' && (
                <Table rows={subjects} pageSize={20} minWidth="36rem" columns={[
                    { key: 'n', label: 'Subject', render: (s) => <span className="font-medium text-slate-900">{subLabel(s)}</span> },
                    { key: 'f', label: 'Faculty', render: (s) => s.faculty.map((t) => t.name).join(', ') || '—' },
                    { key: 'a', label: 'Appeared', align: 'center', render: (s) => s.marks.appeared },
                    { key: 'm', label: 'Marks entered', render: (s) => <Bar value={Math.min(s.marks.entered, s.marks.students)} total={s.marks.students} /> }
                ]} />
            )}
            {tab === 'results' && (
                <Card className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${e.published ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}><Users size={18} /></span>
                        <div><p className="text-sm font-semibold text-slate-900">{e.published ? 'Results published' : 'Results not published'}</p><p className="text-xs text-slate-500">{p.marks.entered} of {p.marks.total} marks entered. Result processing and grades come in Results &amp; Grade Management.</p></div>
                    </div>
                    <Status value={e.published ? 'published' : 'unpublished'} />
                </Card>
            )}
        </Shell>
    );
};

export default function Setup({ id, mode }) {
    const deptState = useDepartment();
    return (
        <DeptGate dept={deptState}>
            {(dept) => (id === 'new' ? <Wizard key={dept._id} dept={dept} deptState={deptState} />
                : id ? <Detail key={`${dept._id}:${id}`} dept={dept} deptState={deptState} id={id} edit={mode === 'edit'} />
                    : <List key={dept._id} dept={dept} deptState={deptState} />)}
        </DeptGate>
    );
}

