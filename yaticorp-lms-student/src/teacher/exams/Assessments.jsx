/**
 * Internal Assessment (HOD → Exam management), rebuilt 2026-12-23 to the user's spec (Section 4).
 * The HOD monitors every internal test, assignment, seminar, project and practical assessment of the department;
 * the subject teachers enter the marks from their own dashboard (My exam duties), so monitoring here is read-only:
 * every student, who submitted and who did not, the marks the teachers entered, how far evaluation has got, each
 * faculty's and each subject's progress. The HOD adds and edits the assessments, and configures the components
 * of the internal marks and their weightage (validated: the components must add up to the total).
 * Server: campus/examManagement.js (/assessments, /exam-tests, /schemes).
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    Plus, ClipboardList, AlertTriangle, Pencil, Trash2, Eye, Save, Scale, Users, X, Lock, Settings2, PenLine
} from 'lucide-react';
import Select from '../../components/Select';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import {
    Shell, DeptGate, Toolbar, Filter, Table, RowActions, IconBtn, Status, Drawer, Tabs, F, Bar, SemCards
} from './shared';
import { Form as AssessmentForm } from './MyAssessments';
import { AssessmentSheet } from './Duties';
import { useDepartment, useHod, hodSend, fmtDate, subLabel, todayIST, useExamList } from './examKit';

const KINDS = {
    test: { one: 'Internal test', many: 'Internal Tests' },
    class: { one: 'Class test', many: 'Class Tests' },
    assignment: { one: 'Assignment', many: 'Assignments' },
    seminar: { one: 'Seminar', many: 'Seminars' },
    project: { one: 'Project', many: 'Projects' },
    practical: { one: 'Practical assessment', many: 'Practical Assessments' }
};
const COMPONENTS = { test: 'Internal test', assignment: 'Assignment', seminar: 'Seminar', project: 'Project', practical: 'Practical', attendance: 'Attendance', other: 'Other' };

/** Where an assessment's evaluation stands: completed, overdue, in progress or not started. */
const evalStatus = (a) => {
    const p = a.progress;
    if (p.students && p.evaluated >= p.students) return 'completed';
    if (a.overdue) return 'overdue';
    return p.evaluated > 0 ? 'in_progress' : 'not_started';
};
/** The progress indicator every row carries: evaluated of students, with the percentage. */
const bySem = (rows) => [...rows.reduce((m, r) => m.set(r.semester || 0, [...(m.get(r.semester || 0) || []), r]), new Map())].sort((a, b) => a[0] - b[0]);

// ── One assessment's full view ─────────────────────────────────────────────
// Redesigned 2026-12-24 (the user): plain columns, no attended / not-attended tiles. An absent student is
// neither attended nor evaluated — only a student with marks counts as evaluated.
const Monitor = ({ dept, id, onClose, onEnter }) => {
    const q = useHod(dept, `/assessments/${id}`);
    const a = q.data?.assessment;
    const students = q.data?.students || [];
    const handsIn = a && ['assignment', 'project'].includes(a.kind);
    const hasMarks = (s) => !s.absent && s.marks !== null && s.marks !== undefined;
    const evaluated = students.filter(hasMarks).length;
    const absent = students.filter((s) => s.absent).length;
    // The filters back in place of the progress bar (2026-12-24, the user). Absent counts as not attended and not evaluated.
    const attended = (s) => !s.absent && (s.submitted || hasMarks(s));
    const [show, setShow] = useState('all');
    const FILTERS = [['all', 'All', () => true], ['attended', handsIn ? 'Submitted' : 'Attended', attended], ['not', handsIn ? 'Not submitted' : 'Not attended', (s) => !attended(s)], ['evaluated', 'Evaluated', hasMarks], ['unevaluated', 'Not evaluated', (s) => !hasMarks(s)]];
    const shown = students.filter((FILTERS.find((f) => f[0] === show) || FILTERS[0])[2]);
    const pill = (tone, text) => <span className={`text-sm font-semibold ${tone}`}>{text}</span>;
    const GREEN = 'text-emerald-700'; const RED = 'text-rose-600'; const GREY = 'text-slate-500'; const AMBER = 'text-amber-700';
    return (
        <Drawer wide title={a ? a.title : 'Assessment'} subtitle={a ? `${KINDS[a.kind].one} · ${subLabel(a)} · Semester ${a.semester}${a.section ? ` ${a.section}` : ''}` : ''} onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Close</button>{a && <button type="button" className={btn.primary} onClick={() => onEnter(id)}><PenLine size={15} /> Enter marks</button>}</>}>
            {q.loading && !a ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : a && (
                <div className="space-y-5">
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-slate-200 px-4 py-3 text-sm sm:grid-cols-4">
                        <div><dt className="text-xs text-slate-500">Added by</dt><dd className="font-medium text-slate-900">{a.faculty || '—'}</dd></div>
                        <div><dt className="text-xs text-slate-500">{a.deadline ? 'Deadline' : 'Date'}</dt><dd className="font-medium text-slate-900">{a.deadline ? fmtDate(a.deadline) : a.date ? fmtDate(a.date) : '—'}</dd></div>
                        <div><dt className="text-xs text-slate-500">Maximum marks</dt><dd className="font-medium tabular-nums text-slate-900">{a.maxMarks}</dd></div>
                        <div><dt className="text-xs text-slate-500">Evaluated</dt><dd className="font-medium tabular-nums text-slate-900">{evaluated} of {students.length}{absent ? <span className="font-normal text-slate-500"> · {absent} absent</span> : null}</dd></div>
                    </dl>
                    <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 p-0.5 text-xs">
                        {FILTERS.map(([k, l, fn]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`rounded-md px-2.5 py-1 font-semibold ${show === k ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{l} <span className="opacity-70">{students.filter(fn).length}</span></button>)}
                    </div>
                    {!students.length ? <EmptyState icon={Users} title="No students in this class" color="emerald">Students admitted to the class show here.</EmptyState> : (
                        <Table ruled headClass="bg-slate-100 text-slate-600" rows={shown} empty={<p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-500">No student in this list.</p>} rowKey={(s) => s._id} pageSize={50} minWidth="40rem" columns={[
                            { key: 'r', label: 'Roll no', render: (s) => <span className="tabular-nums text-slate-600">{s.rollNo || '—'}</span> },
                            { key: 'n', label: 'Student', render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
                            { key: 'at', label: handsIn ? 'Submission' : 'Attendance', render: (s) => (s.absent ? pill(RED, 'Absent')
                                : (s.submitted || hasMarks(s)) ? pill(GREEN, handsIn ? 'Submitted' : 'Present')
                                : pill(GREY, handsIn ? 'Not submitted' : 'Not marked')) },
                            { key: 'm', label: 'Marks', align: 'center', render: (s) => (hasMarks(s) ? <span className="tabular-nums"><b className="text-slate-900">{s.marks}</b><span className="text-slate-400"> / {a.maxMarks}</span></span> : <span className="text-slate-400">—</span>) },
                            { key: 'e', label: 'Evaluation', render: (s) => (s.absent ? pill(RED, 'Not evaluated') : hasMarks(s) ? pill(GREEN, 'Evaluated') : pill(AMBER, 'Pending')) },
                            { key: 'rm', label: 'Remark', render: (s) => <span className="text-slate-600">{s.remark || '—'}</span> }
                        ]} />
                    )}
                </div>
            )}
        </Drawer>
    );
};

/** An examination's internal test of one subject: the marks its teachers entered (read-only here). */
const ExamTest = ({ dept, test, onClose }) => {
    const q = useHod(dept, `/exam-tests/${test.examId}/${test.subjectId}`);
    const rows = q.data?.students || [];
    const entered = rows.filter((s) => s.entered).length;
    return (
        <Drawer title={`${test.exam} · ${test.subject}`} subtitle={`Marks entered by ${test.faculty || 'the subject teacher'} · out of ${test.maxMarks}`} onClose={onClose}>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <div className="space-y-3">
                    <Bar value={entered} total={rows.length} />
                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock size={12} /> Subject teachers enter these marks from their dashboard; you see them as they come in.</p>
                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                        {rows.map((s) => (
                            <li key={s._id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                                <span className="min-w-0 truncate"><span className="mr-2 font-semibold tabular-nums text-emerald-700">{s.rollNo || '—'}</span>{s.name}</span>
                                <span className={`shrink-0 text-sm font-semibold tabular-nums ${!s.entered ? 'text-slate-400' : s.marks === null ? 'text-slate-500' : s.marks < q.data.exam.passMarks ? 'text-rose-600' : 'text-slate-800'}`}>{!s.entered ? 'Pending' : s.marks === null ? 'Absent' : s.marks}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </Drawer>
    );
};

// ── Scheme & weightage ──────────────────────────────────────────────────────
const SchemeForm = ({ dept, subjects, start, onClose, onSaved }) => {
    const [f, setF] = useState({ semester: String(start?.semester || 1), subjectId: start?.subjectId || '', total: String(start?.total || 50), components: start?.components?.length ? start.components.map((c) => ({ ...c, weight: String(c.weight) })) : [{ kind: 'test', label: 'Internal test', weight: '' }] });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const sum = f.components.reduce((t, c) => t + (Number(c.weight) || 0), 0);
    const ok = Math.round(sum * 100) / 100 === Number(f.total);
    const setC = (i, k, v) => setF((x) => ({ ...x, components: x.components.map((c, j) => (j === i ? { ...c, [k]: v, ...(k === 'kind' && (!c.label || Object.values(COMPONENTS).includes(c.label)) ? { label: COMPONENTS[v] } : {}) } : c)) }));
    const save = async () => {
        setBusy(true); setError('');
        try { onSaved((await hodSend(dept, 'put', '/schemes', { ...f, components: f.components.map((c) => ({ ...c, weight: Number(c.weight) })) })).message); }
        catch (err) { setError(err.message); } finally { setBusy(false); }
    };
    return (
        <Drawer title={start ? 'Edit assessment scheme' : 'New assessment scheme'} subtitle="The components of the internal marks, and how much each counts." onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy || !ok} onClick={save}><Save size={15} /> Save scheme</button></>}>
            <div className="space-y-4">
                <ErrorNote>{error}</ErrorNote>
                <div className="grid gap-4 sm:grid-cols-3">
                    <F label="Semester"><Select tone="emerald" value={f.semester} disabled={Boolean(start)} onChange={(e) => setF((x) => ({ ...x, semester: e.target.value, subjectId: '' }))} className={`${selectClass} w-full`}>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Select></F>
                    <F label="Applies to"><Select tone="emerald" value={f.subjectId} disabled={Boolean(start)} onChange={(e) => setF((x) => ({ ...x, subjectId: e.target.value }))} className={`${selectClass} w-full`}><option value="">Every subject</option>{subjects.filter((s) => s.semester === Number(f.semester)).map((s) => <option key={s._id} value={s._id}>{subLabel(s)}</option>)}</Select></F>
                    <F label="Total internal marks"><input type="number" min="1" className={inputClass} value={f.total} onChange={(e) => setF((x) => ({ ...x, total: e.target.value }))} /></F>
                </div>
                <div className="space-y-2">
                    {f.components.map((c, i) => (
                        <div key={i} className="grid grid-cols-[9rem_1fr_6rem_auto] items-center gap-2">
                            <Select tone="emerald" value={c.kind} onChange={(e) => setC(i, 'kind', e.target.value)} className={`${selectClass} w-full`} aria-label="Component kind">{Object.entries(COMPONENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
                            <input className={inputClass} value={c.label} onChange={(e) => setC(i, 'label', e.target.value)} maxLength={60} aria-label="Component name" />
                            <input type="number" min="0" step="0.5" className={inputClass} value={c.weight} onChange={(e) => setC(i, 'weight', e.target.value)} placeholder="Marks" aria-label="Weight" />
                            <IconBtn label="Remove" danger disabled={f.components.length < 2} onClick={() => setF((x) => ({ ...x, components: x.components.filter((_, j) => j !== i) }))}><X size={15} /></IconBtn>
                        </div>
                    ))}
                    <button type="button" className={btn.ghost} onClick={() => setF((x) => ({ ...x, components: [...x.components, { kind: 'other', label: '', weight: '' }] }))}><Plus size={14} /> Add component</button>
                </div>
                <div className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                    <span>Components add up to {Math.round(sum * 100) / 100}</span><span>{ok ? 'Matches the total' : `Must equal ${f.total || 0}`}</span>
                </div>
                {sum > 0 && <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-100">{f.components.map((c, i) => <span key={i} className={['bg-emerald-500', 'bg-sky-500', 'bg-violet-500', 'bg-amber-500', 'bg-rose-500', 'bg-teal-500', 'bg-slate-500'][i % 7]} style={{ width: `${((Number(c.weight) || 0) / Math.max(sum, Number(f.total) || 1)) * 100}%` }} title={`${c.label}: ${c.weight}`} />)}</div>}
            </div>
        </Drawer>
    );
};
const Schemes = ({ dept, subjects, openNew = false }) => {
    const q = useHod(dept, '/schemes');
    const [form, setForm] = useState(openNew ? 'new' : null);
    const [note, setNote] = useState({ ok: '', error: '' });
    const rows = q.data?.schemes || [];
    const remove = async (x) => { if (!window.confirm('Remove this scheme?')) return; try { setNote({ ok: (await hodSend(dept, 'delete', `/schemes/${x._id}`)).message, error: '' }); q.reload(); } catch (err) { setNote({ ok: '', error: err.message }); } };
    return (
        <div className="space-y-4">
            <p className="text-sm text-slate-600">The components of the internal marks and their weightage, per semester — a subject’s own scheme replaces its semester’s. The components must add up to the total.</p>
            <ErrorNote>{note.error}</ErrorNote><OkNote>{note.ok}</OkNote>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : !rows.length ? (
                <Card className="p-6"><EmptyState icon={Scale} title="No assessment scheme yet" color="emerald">Use Configure scheme to set what the internal marks are made of — tests, assignments, seminars, practicals — and the marks each carries.</EmptyState></Card>
            ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {rows.map((x) => (
                        <Card key={x._id}>
                            <div className="mb-3 flex items-start justify-between gap-2">
                                <div><p className="text-sm font-semibold text-slate-900">Semester {x.semester}</p><p className="text-xs text-slate-500">{x.subject || 'Every subject'} · {x.total} marks</p></div>
                                <RowActions><IconBtn label="Edit" onClick={() => setForm(x)}><Pencil size={15} /></IconBtn><IconBtn label="Delete" danger onClick={() => remove(x)}><Trash2 size={15} /></IconBtn></RowActions>
                            </div>
                            <ul className="space-y-1.5">
                                {x.components.map((c) => (
                                    <li key={c.label} className="text-sm">
                                        <div className="flex justify-between"><span className="text-slate-700">{c.label}</span><span className="font-semibold tabular-nums text-slate-900">{c.weight}</span></div>
                                        <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(c.weight / x.total) * 100}%` }} /></div>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    ))}
                </div>
            )}
            {form && <SchemeForm dept={dept} subjects={subjects} start={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(m) => { setForm(null); setNote({ ok: m, error: '' }); q.reload(); }} />}
        </div>
    );
};

// ── The page ────────────────────────────────────────────────────────────────
// Practical Assessments and Assessment Configuration tabs removed (2026-12-24, the user).
const TABS = Object.entries(KINDS).filter(([k]) => k !== 'practical').map(([k, v]) => [k, v.many]);
const Page = ({ dept, deptState }) => {
    const [params] = useSearchParams();
    const [tab, setTab] = useState('test');
    const [f, setF] = useState({ examId: params.get('examId') || '', course: '', semester: '', subjectId: '' });
    const list = useExamList(dept);
    const meta = useHod(dept, '/meta');
    const q = useHod(dept, '/assessments', Object.fromEntries(Object.entries({ examId: f.examId, semester: f.semester, subjectId: f.subjectId }).filter(([, v]) => v)));
    const [monitor, setMonitor] = useState(null);
    const [sheet, setSheet] = useState(null);
    const [adding, setAdding] = useState(null);
    const [seen, setSeen] = useState(0);
    const [okNote, setOkNote] = useState('');
    const [examTest, setExamTest] = useState(null);
    const [scheme, setScheme] = useState(0);
    const subjects = meta.data?.subjects || [];
    const all = useMemo(() => q.data?.assessments || [], [q.data]);
    const tests = useMemo(() => q.data?.tests || [], [q.data]);
    const ofKind = (k) => all.filter((a) => a.kind === k);
    const today = todayIST();
    // Internal tests: the department's examinations' subjects (marks teachers enter) and class tests added here.
    const testRows = useMemo(() => [
        ...tests.map((t) => ({ ...t, fromExam: true, title: t.exam, overdue: Boolean(t.date && t.date < today && t.status !== 'completed') })),
        ...all.filter((a) => a.kind === 'test').map((a) => ({ ...a, appeared: a.progress.submitted }))
    ], [tests, all, today]);

    const actions = (a) => <RowActions><IconBtn label="View" onClick={() => setMonitor(a._id)}><Eye size={15} /></IconBtn><IconBtn label="Enter marks" onClick={() => setSheet(a._id)}><PenLine size={15} /></IconBtn></RowActions>;
    const act = { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: actions };
    const title = (l) => ({ key: 't', label: l, render: (a) => <span className="block min-w-[9rem] font-medium text-slate-900">{a.title}</span> });
    const subj = { key: 's', label: 'Subject', render: (a) => <span className="whitespace-nowrap"><b className="font-semibold">{a.code}</b> {a.subject}</span> };
    const fac = (l = 'Faculty') => ({ key: 'f', label: l, render: (a) => a.faculty || <span className="text-slate-400">Not assigned</span> });
    const date = (l, k = 'date') => ({ key: k, label: l, render: (a) => <span className="whitespace-nowrap">{a[k] ? fmtDate(a[k]) : '—'}</span> });
    const max = (l = 'Maximum marks') => ({ key: 'm', label: l, align: 'center', render: (a) => a.maxMarks });
    const status = (l) => ({ key: 'st', label: l, render: (a) => <Status value={evalStatus(a)} /> });
    const group = (l) => ({ key: 'g', label: l, render: (a) => a.group || <span className="text-slate-500">Whole class</span> });
    const COLS = {
        test: [
            { key: 't', label: 'Test name', render: (t) => <span className="block min-w-[9rem]"><span className="block font-medium text-slate-900">{t.title}</span><span className="text-[11px] text-slate-400">{t.fromExam ? 'Examination' : 'Added by teacher'}</span></span> },
            { key: 'e', label: 'Examination', render: (t) => t.exam || '—' }, subj, fac(), date('Test date'), max(),
            { key: 'ap', label: 'Students appeared', align: 'center', render: (t) => <span className="tabular-nums">{t.appeared}<span className="text-slate-400"> / {t.progress.students}</span></span> },
            status('Submission status'),
            { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (t) => (t.fromExam ? <RowActions><IconBtn label="View marks" onClick={() => setExamTest(t)}><Eye size={15} /></IconBtn></RowActions> : actions(t)) }
        ],
        class: [title('Test name'), subj, fac(), date('Test date'), max(),
            { key: 'ap', label: 'Students evaluated', align: 'center', render: (a) => <span className="tabular-nums">{a.progress.evaluated}<span className="text-slate-400"> / {a.progress.students}</span></span> },
            status('Evaluation status'), act],
        assignment: [title('Assignment title'), subj, fac(), date('Assigned date'), date('Submission deadline', 'deadline'), max('Total marks'),
            { key: 'n', label: 'Total students', align: 'center', render: (a) => a.progress.students },
            { key: 'sub', label: 'Submitted', align: 'center', render: (a) => <span className="font-semibold text-emerald-700">{a.progress.submitted}</span> },
            { key: 'pend', label: 'Pending', align: 'center', render: (a) => <span className={a.progress.pending ? 'font-semibold text-amber-600' : 'text-slate-400'}>{a.progress.pending}</span> },
            status('Evaluation status'), act],
        seminar: [title('Seminar topic'), subj, fac('Assigned faculty'), group('Student / group'), date('Seminar date'), max(), status('Evaluation status'), act],
        project: [title('Project title'), group('Student / team'), fac('Project guide'), subj, date('Submission deadline', 'deadline'),
            { key: 'ps', label: 'Project status', render: (a) => <Status value={{ planned: 'not_started', ongoing: 'in_progress', completed: 'completed' }[a.status] || 'not_started'} /> },
            status('Marks status'), act],
        practical: [{ key: 's', label: 'Practical subject', render: (a) => <span className="whitespace-nowrap"><b className="font-semibold">{a.code}</b> {a.subject}</span> },
            { key: 'l', label: 'Lab / practical name', render: (a) => <span className="block min-w-[9rem] font-medium text-slate-900">{a.lab || a.title}</span> },
            fac(), date('Assessment date'), max(), status('Marks submission status'), act]
    };
    const rows = tab === 'test' ? testRows : ofKind(tab);
    const needsAttention = rows.filter((a) => ['overdue', 'in_progress'].includes(evalStatus(a))).length;
    return (
        <Shell dept={deptState}>
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF({ examId: '', course: '', semester: '', subjectId: '' })}>
                <Filter label="Examination" value={f.examId} onChange={(v) => setF((x) => ({ ...x, examId: v }))} className="sm:w-52"><option value="">All examinations</option>{list.exams.map((e) => <option key={e._id} value={e._id}>{e.name}</option>)}</Filter>
                <Filter label="Course" value={f.course} onChange={(v) => setF((x) => ({ ...x, course: v }))} className="sm:w-40"><option value="">All courses</option><option value={dept._id}>{dept.code || dept.name}</option></Filter>
                <Filter label="Semester" value={f.semester} onChange={(v) => setF((x) => ({ ...x, semester: v, subjectId: '' }))} className="sm:w-36"><option value="">All semesters</option>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Filter>
                <Filter label="Subject" value={f.subjectId} onChange={(v) => setF((x) => ({ ...x, subjectId: v }))} className="sm:w-52"><option value="">All subjects</option>{subjects.filter((x) => !f.semester || x.semester === Number(f.semester)).map((x) => <option key={x._id} value={x._id}>{subLabel(x)}</option>)}</Filter>
                <div className="flex gap-2 sm:ml-auto">
                    {/* The head adds their own too (2026-12-24, the user), on every tab. */}
                    <button type="button" className={btn.primary} onClick={() => setAdding(tab)}><Plus size={15} /> Add {KINDS[tab].one.toLowerCase()}</button>
                </div>
            </Toolbar>
            <Tabs filled label="Assessments" value={tab} onChange={setTab} tabs={TABS} />
            <OkNote>{okNote}</OkNote>
            {tab === 'config' ? <Schemes key={scheme} dept={dept} subjects={subjects} openNew={scheme > 0} /> : q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : (
                <>
                    {needsAttention > 0 && <p className="flex items-center gap-1.5 text-sm font-medium text-amber-700"><AlertTriangle size={15} /> {needsAttention} {needsAttention === 1 ? 'has' : 'have'} evaluation pending.</p>}
                    <SemCards rows={rows} one={KINDS[tab].one} many={KINDS[tab].many}
                        empty={<Card className="p-6"><EmptyState icon={ClipboardList} title={`No ${KINDS[tab].many.toLowerCase()} yet`} color="emerald">{tab === 'test' ? 'Internal tests of the department’s examinations, the class tests teachers add and yours show here, semester by semester.' : `Each ${KINDS[tab].one.toLowerCase()} you or your teachers add shows here in its semester’s card.`}</EmptyState></Card>}>
                        {(list) => <Table columns={COLS[tab]} rows={list} rowKey={(r) => String(r._id)} onRow={(r) => (r.fromExam ? setExamTest(r) : setMonitor(r._id))} pageSize={50} minWidth="64rem" />}
                    </SemCards>
                </>
            )}
            {monitor && <Monitor key={`${monitor}:${seen}`} dept={dept} id={monitor} onClose={() => setMonitor(null)} onEnter={setSheet} />}
            {sheet && <AssessmentSheet id={sheet} onClose={() => { setSheet(null); setSeen((n) => n + 1); }} onChanged={q.reload}
                load={(x) => hodSend(dept, 'get', `/assessments/${x}`)} save={(x, body) => hodSend(dept, 'put', `/assessments/${x}/entries`, body)} />}
            {adding && <AssessmentForm kind={adding} subjects={subjects.map((x) => ({ ...x, departmentId: dept._id, sections: dept.sections || [] }))} exams={list.exams.map((e) => ({ ...e, departmentId: dept._id }))}
                subtitle="Recorded under your name. It shows here in its semester’s card." submit={(body) => hodSend(dept, 'post', '/assessments', body)}
                onClose={() => setAdding(null)} onSaved={(m) => { setAdding(null); setOkNote(m); q.reload(); }} />}
            {examTest && <ExamTest dept={dept} test={examTest} onClose={() => setExamTest(null)} />}
        </Shell>
    );
};

export default function Assessments() {
    const deptState = useDepartment();
    return <DeptGate dept={deptState}>{(dept) => <Page key={dept._id} dept={dept} deptState={deptState} />}</DeptGate>;
}
