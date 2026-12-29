/**
 * Marks Entry & Verification (HOD → Exam management): every subject's marks, section by section, from not
 * started to locked; the subject's sheet with the assessment's components, its problems (missing, invalid,
 * absent, unusual), the student's own marks, its history, and the head's verification — approve, return with
 * comments (the teacher is emailed), lock, reopen — and exports.
 */
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ClipboardCheck, CheckCircle2, AlertTriangle, Download, Printer, FileSpreadsheet, Lock, RotateCcw, History as HistoryIcon, Users, Clock3, Eye, BookOpen, Hourglass, ShieldCheck, Trophy } from 'lucide-react';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, selectClass } from '../kit';
import Select from '../../components/Select';
import { printDocs, esc } from '../../campus/print';
import { Shell, DeptGate, Toolbar, Filter, Table, Status, Tabs, SearchBox, Confirm, History, IconBtn, Drawer } from './shared';
import { useDepartment, useHod, hodSend, statusLabel, fmtDate, subLabel, useExamList, exportXlsx, exportPdf } from './examKit';

const STATUSES = ['not_started', 'in_progress', 'submitted', 'under_verification', 'correction', 'approved', 'locked'];
const ACTIONS = {
    verify: { label: 'Start verification', icon: ClipboardCheck, says: 'Take these marks up for verification? The teacher cannot change them meanwhile.' },
    approve: { label: 'Approve marks', icon: CheckCircle2, says: 'Approve these marks? They are recorded as approved and count towards results. Every student must have a mark or be marked absent.', comment: 'optional' },
    return: { label: 'Return for correction', icon: RotateCcw, says: 'Return these marks to the teacher? They are emailed your comments and can edit and resubmit.', comment: 'required', danger: true },
    lock: { label: 'Lock', icon: Lock, says: 'Lock the approved marks? Only reopening them allows a correction.' },
    reopen: { label: 'Reopen for correction', icon: RotateCcw, says: 'Reopen the approved marks? The approved values stay on record and every change is recorded against them. The teacher is emailed.', comment: 'required', danger: true }
};
const NEXT = { submitted: ['verify', 'approve', 'return'], under_verification: ['approve', 'return'], approved: ['lock', 'reopen'], locked: ['reopen'] };

// Redesigned 2026-12-26 (the user): only the subject, its code and semester on top, then filters, then one
// boxed register of every student's internal marks — Section A in full, then Section B — with the columns
// Reg no, Name, Semester, Section, Assignment, Seminar, Practical, Internal, Total.
const SHEET_COLS = [['assignment', 'Assignment', ['assignment']], ['seminar', 'Seminar', ['seminar']], ['practical', 'Practical', ['practical']], ['internal', 'Internal', ['test', 'class']], ['project', 'Project', ['project']]];
const sumOf = (o, ks) => { const v = ks.map((k) => o[k]).filter((x) => x != null); return v.length ? v.reduce((t, x) => t + x, 0) : null; };
const maxOf = (o, ks) => ks.reduce((t, k) => t + (o[k] || 0), 0);

const SheetPage = ({ dept, row, onChanged }) => {
    const q = useHod(dept, `/marks/${row.examId}/${row.subjectId}`, { section: row.section });
    const im = useHod(dept, `/assessment-marks/${row.subjectId}`);
    const [search, setSearch] = useState('');
    // Opened from a section's row: only that section's students (2026-12-26, the user).
    const section = row.section || '';
    const [sort, setSort] = useState('roll');
    const [ask, setAsk] = useState(null);
    const [ok, setOk] = useState('');
    const d = im.data;
    const sub = q.data?.submission;
    const all = useMemo(() => d?.sections || [], [d]);
    // Project shows only when the subject has project marks; the other four always show.
    const cols = SHEET_COLS.filter(([k, , ks]) => k !== 'project' || all.some((x) => maxOf(x.max, ks)));
    const maxFor = (ks) => Math.max(0, ...all.map((x) => maxOf(x.max, ks)));
    const groups = useMemo(() => {
        const by = { roll: (a, b) => String(a.rollNo).localeCompare(String(b.rollNo), 'en', { numeric: true }), name: (a, b) => a.name.localeCompare(b.name), high: (a, b) => b.total - a.total, low: (a, b) => a.total - b.total };
        const t = search.toLowerCase();
        return all.filter((x) => !section || x.section === section)
            .map((x) => ({ ...x, students: x.students.filter((s) => !t || `${s.name} ${s.rollNo}`.toLowerCase().includes(t)).sort(by[sort]) }))
            .sort((a, b) => String(a.section).localeCompare(String(b.section)));
    }, [all, search, section, sort]);
    const count = groups.reduce((t, x) => t + x.students.length, 0);
    const name = d?.subject.name || row.subject;
    const code = d?.subject.code || row.code;
    const sem = d?.subject.semester || row.semester;
    const title = `${name}${code ? ` (${code})` : ''}${section ? ` — Section ${section}` : ''} — Internal marks`;
    const act = async (action, comment) => {
        const r = await hodSend(dept, 'post', `/marks/${row.examId}/${row.subjectId}/action`, { section: row.section, action, comment });
        setOk(r.message); q.reload(); onChanged();
    };
    const head = ['Reg no', 'Name', 'Semester', 'Section', ...cols.map(([, l, ks]) => `${l} (/${maxFor(ks)})`), 'Total'];
    const body = () => groups.flatMap((x) => x.students.map((s) => [s.rollNo || '—', s.name, sem, x.section || '—', ...cols.map(([, , ks]) => sumOf(s.marks, ks) ?? '—'), `${s.total} / ${x.total}`]));
    const file = `internal-marks-${code || name}${section ? `-${section}` : ''}`.replace(/\s+/g, '_');
    const pdf = () => exportPdf({ title, lines: [`Semester ${sem}`], blocks: [{ head, body: body() }], filename: file, landscape: true });
    const xlsx = () => exportXlsx(dept, file, [{ name: code || 'Marks', rows: [[title], [`Semester ${sem}`], [], head, ...body()] }]);
    const print = () => printDocs(title, [`<div class="doc"><div class="title">${esc(title)}</div><p>Semester ${esc(sem)}</p><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body().map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table><p style="margin-top:24px">Faculty signature: ____________________ &nbsp;&nbsp; Head of department: ____________________</p></div>`]);
    const actions = NEXT[sub?.status] || [];
    if (im.loading && !d) return <Loading />;
    if (im.error) return <ErrorNote onRetry={im.reload}>{im.error}</ErrorNote>;
    if (!d) return null;
    const cell = 'border border-slate-200 px-3 py-2.5';
    return (
        <div className="space-y-4">
            <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-900">{name}</h2>
                    {code && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{code}</span>}
                    <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Semester {sem}{section ? ` · Section ${section}` : ''}</span>
                </div>
                {actions.length > 0 && <div className="flex flex-wrap gap-2">
                    {actions.map((a) => { const A = ACTIONS[a]; return <button key={a} type="button" className={A.danger ? btn.danger : a === 'approve' ? btn.primary : btn.secondary} onClick={() => setAsk(a)}><A.icon size={15} /> {A.label}</button>; })}
                </div>}
            </Card>
            <OkNote>{ok}</OkNote>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <SearchBox value={search} onChange={setSearch} placeholder="Search name or register no" />
                <Select tone="emerald" value={sort} onChange={(e) => setSort(e.target.value)} className={`${selectClass} sm:w-48`} aria-label="Sort">
                    <option value="roll">Register number</option><option value="name">Name</option><option value="high">Total: high to low</option><option value="low">Total: low to high</option>
                </Select>
                <span className="flex gap-2 sm:ml-auto">
                    <button type="button" className={btn.secondary} disabled={!count} onClick={() => pdf().catch(() => {})}><Download size={14} /> PDF</button>
                    <button type="button" className={btn.secondary} disabled={!count} onClick={() => xlsx().catch(() => {})}><FileSpreadsheet size={14} /> Excel</button>
                    <button type="button" className={btn.secondary} disabled={!count} onClick={print}><Printer size={14} /> Print</button>
                </span>
            </div>
            {!count ? <Card className="p-6"><EmptyState icon={Users} title="No students">No student matches.</EmptyState></Card> : (
                <Card className="overflow-x-auto">
                    <table className="w-full border-collapse text-sm" style={{ minWidth: `${40 + cols.length * 7}rem` }}>
                        <thead className="bg-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                            <tr>
                                <th scope="col" className={`${cell} text-left`}>Reg no</th>
                                <th scope="col" className={`${cell} text-left`}>Name</th>
                                <th scope="col" className={`${cell} text-center`}>Semester</th>
                                <th scope="col" className={`${cell} text-center`}>Section</th>
                                {cols.map(([k, l, ks]) => <th key={k} scope="col" className={`${cell} text-center`}>{l}<span className="block font-normal normal-case tracking-normal text-slate-400">out of {maxFor(ks)}</span></th>)}
                                <th scope="col" className={`${cell} text-center`}>Total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {groups.filter((x) => x.students.length).map((x) => [
                                <tr key={`h-${x.section}`} className="bg-emerald-50/70">
                                    <th scope="colgroup" colSpan={5 + cols.length} className={`${cell} text-left text-xs font-semibold text-emerald-800`}>{x.section ? `Section ${x.section}` : 'All students'}<span className="ml-2 font-normal text-emerald-700/80">{x.students.length} students</span></th>
                                </tr>,
                                ...x.students.map((s) => (
                                    <tr key={s._id} className="text-slate-700 hover:bg-slate-50">
                                        <td className={`${cell} font-semibold tabular-nums text-emerald-700`}>{s.rollNo || '—'}</td>
                                        <td className={`${cell} font-medium text-slate-900`}>{s.name}</td>
                                        <td className={`${cell} text-center tabular-nums`}>{sem}</td>
                                        <td className={`${cell} text-center`}>{x.section || '—'}</td>
                                        {cols.map(([k, , ks]) => { const v = sumOf(s.marks, ks); return <td key={k} className={`${cell} text-center tabular-nums`}>{v == null ? <span className="text-slate-400">—</span> : v}</td>; })}
                                        <td className={`${cell} text-center font-semibold tabular-nums text-slate-900`}>{s.total}<span className="font-normal text-slate-400"> / {x.total}</span></td>
                                    </tr>
                                ))
                            ])}
                        </tbody>
                    </table>
                </Card>
            )}
            {ask && <Confirm title={ACTIONS[ask].label} confirmLabel={ACTIONS[ask].label} danger={ACTIONS[ask].danger} comment={ACTIONS[ask].comment} onConfirm={(c) => act(ask, c)} onClose={() => setAsk(null)}>{ACTIONS[ask].says}</Confirm>}
        </div>
    );
};

// ── Full view: one subject's internal marks, section by section (2026-12-24, the user) ─────────────────
const KIND_COLS = [['test', 'Internal test'], ['class', 'Class test'], ['assignment', 'Assignment'], ['seminar', 'Seminar'], ['project', 'Project'], ['practical', 'Practical']];
const FullView = ({ dept, card, onClose }) => {
    const q = useHod(dept, `/assessment-marks/${card.subjectId}`);
    const d = q.data;
    return (
        <Drawer wide title={`${card.subject}${card.code ? ` (${card.code})` : ''}`} subtitle={`Semester ${card.semester} · ${card.faculty || 'Faculty not assigned'}`} onClose={onClose}
            footer={<button type="button" className={btn.secondary} onClick={onClose}>Close</button>}>
            {q.loading && !d ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : !d?.sections.length ? <EmptyState icon={Users} title="No students">No student or marks in this subject yet.</EmptyState> : (
                <div className="space-y-6">
                    {d.sections.map((x) => (
                        <section key={x.section || 'all'}>
                            <h3 className="mb-2 text-sm font-semibold text-slate-800">Semester {d.subject.semester}{x.section ? ` · Section ${x.section}` : ''}<span className="ml-2 font-normal text-slate-500">{x.students.length} students</span></h3>
                            <Table ruled headClass="bg-slate-100 text-slate-600" rowKey={(s) => s._id} rows={x.students} pageSize={200} minWidth="46rem"
                                empty={<p className="rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-500">No students in this section.</p>}
                                columns={[
                                    { key: 'roll', label: 'Reg no', render: (s) => <span className="tabular-nums">{s.rollNo || '—'}</span> },
                                    { key: 'name', label: 'Name', render: (s) => <span className="font-medium text-slate-900">{s.name}</span> },
                                    ...KIND_COLS.map(([k, l]) => ({ key: k, align: 'center', label: <span>{l}{x.max[k] ? <span className="font-normal normal-case text-slate-400"> /{x.max[k]}</span> : null}</span>, render: (s) => (s.marks[k] == null ? <span className="text-slate-400">—</span> : <span className="tabular-nums">{s.marks[k]}</span>) })),
                                    { key: 'tot', align: 'center', label: 'Final total', render: (s) => <b className="tabular-nums">{s.total}<span className="font-normal text-slate-400"> /{x.total}</span></b> }
                                ]} />
                        </section>
                    ))}
                </div>
            )}
        </Drawer>
    );
};

// ── The page ────────────────────────────────────────────────────────────────
// Rebuilt 2026-12-23 to the user's spec (Section 5) and mockup: filters, five summary cards, three tabs (all
// subjects, those waiting for verification, those already verified or returned) and the submission table.
// The tabs are gone (2026-12-24, the user): the summary cards filter the list instead.
const has = (...s) => (r) => s.includes(r.status);
const TABS = [
    ['all', 'Total subjects', 'total', BookOpen, 'bg-emerald-50 text-emerald-700', () => true],
    ['submitted', 'Marks submitted', 'submitted', CheckCircle2, 'bg-emerald-50 text-emerald-600', has('submitted', 'under_verification', 'approved', 'locked')],
    ['pending', 'Pending submissions', 'pending', Hourglass, 'bg-amber-50 text-amber-600', has('not_started', 'in_progress', 'correction')],
    ['awaiting', 'Awaiting verification', 'awaiting', ShieldCheck, 'bg-sky-50 text-sky-600', has('submitted', 'under_verification')],
    ['approved', 'Approved marks', 'approved', Trophy, 'bg-violet-50 text-violet-600', has('approved', 'locked')]
];
const IN_TAB = Object.fromEntries(TABS.map((x) => [x[0], x[5]]));
const EMPTY = { all: 'No marks to show', submitted: 'No marks submitted yet', pending: 'Nothing pending', awaiting: 'Nothing waiting for verification', approved: 'No approved marks yet' };
const BLANK = { year: '', course: '', semester: '', examId: '', subjectId: '', facultyId: '', status: '' };
const Card5 = ({ label, value, icon: Icon, tone, active, onClick }) => (
    <button type="button" onClick={onClick} aria-pressed={active}
        className={`flex min-w-0 items-center gap-3 rounded-xl border bg-white px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:border-emerald-300 ${active ? 'border-emerald-600 ring-2 ring-emerald-600/20' : 'border-slate-200'}`}>
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${tone}`}><Icon size={20} aria-hidden="true" /></span>
        <div className="min-w-0"><p className="truncate text-xs font-medium text-slate-500">{label}</p><p className="text-2xl font-semibold tabular-nums leading-tight text-slate-900">{value}</p></div>
    </button>
);
const Page = ({ dept, deptState }) => {
    const [f, setF] = useState(BLANK);
    const [tab, setTab] = useState('all');
    // The subject's marks open as their own page, a step in the browser's history (Back returns to this list).
    const location = useLocation();
    const navigate = useNavigate();
    const viewing = location.state?.marks || null;
    const setOpen = (r) => navigate(`${location.pathname}${location.search}`, { state: { marks: { examId: r.examId, subjectId: r.subjectId, section: r.section, exam: r.exam, subject: r.subject, code: r.code, semester: r.semester } } });
    const { exams } = useExamList(dept);
    const meta = useHod(dept, '/meta');
    const q = useHod(dept, '/marks', Object.fromEntries(Object.entries({ year: f.year, semester: f.semester, examId: f.examId, subjectId: f.subjectId, facultyId: f.facultyId, status: f.status }).filter(([, v]) => v)));
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    const years = [...new Set(exams.map((e) => e.academicYear).filter(Boolean))].sort().reverse();
    const s = q.data?.summary;
    const all = q.data?.rows || [];
    const rows = all.filter(IN_TAB[tab]);
    const course = dept.code || dept.name;
    const sem = (r) => `${r.semester}${r.section ? ` · ${r.section}` : ''}`;
    const exportPdfList = () => exportPdf({
        title: `${dept.name} — Marks entry & verification`, lines: [TABS.find((t) => t[0] === tab)[1]],
        blocks: [{ head: ['Subject', 'Code', 'Faculty', 'Course', 'Semester', 'Examination', 'Students', 'Entered', 'Pending', 'Submitted', 'Status'], body: rows.map((r) => [r.subject, r.code, r.faculty, course, sem(r), r.exam, r.students, r.entered, r.pending, r.submittedAt ? fmtDate(r.submittedAt) : '', statusLabel(r.status)]) }],
        filename: `${dept.code || 'department'}-marks`, landscape: true
    }).catch(() => {});
    // One card per subject (2026-12-24, the user): its sections are rows inside the card, not separate entries.
    const cards = Object.values(rows.reduce((m, r) => { const k = `${r.examId}:${r.subjectId}`; (m[k] ||= { key: k, ...r, sections: [] }).sections.push(r); return m; }, {}));
    const [full, setFull] = useState(null);
    const columns = [
        { key: 'sec', label: 'Section', render: (r) => <span className="font-semibold text-slate-900">{r.section ? `Section ${r.section}` : 'All'}</span> },
        { key: 'n', label: 'Total students', align: 'center', render: (r) => r.students },
        { key: 'e', label: 'Marks entered', align: 'center', render: (r) => <span className="font-semibold text-emerald-700">{r.entered}</span> },
        { key: 'p', label: 'Pending entries', align: 'center', render: (r) => <span className={r.pending ? 'font-semibold text-amber-600' : 'text-slate-400'}>{r.pending}</span> },
        { key: 'when', label: 'Submission date', render: (r) => <span className="whitespace-nowrap">{r.submittedAt ? fmtDate(r.submittedAt) : '—'}</span> },
        ...(tab === 'approved' ? [{ key: 'ap', label: 'Verified on', render: (r) => <span className="whitespace-nowrap">{r.approvedAt ? fmtDate(r.approvedAt) : r.status === 'correction' ? 'Returned' : '—'}</span> }] : []),
        { key: 'status', label: 'Verification status', render: (r) => <div><Status value={r.status} />{r.status === 'correction' && r.comment && <p className="mt-1 max-w-[14rem] truncate text-[11px] text-orange-700" title={r.comment}>{r.comment}</p>}</div> },
        { key: 'a', label: 'Actions', align: 'right', render: (r) => <IconBtn label="Open marks" onClick={() => setOpen(r)}><Eye size={16} /></IconBtn> }
    ];
    if (viewing) return <Shell dept={deptState}><SheetPage key={`${viewing.examId}:${viewing.subjectId}:${viewing.section}`} dept={dept} row={viewing} onChanged={q.reload} /></Shell>;
    // No breadcrumb, help text or Examination filter here (2026-12-24, the user).
    return (
        <Shell dept={deptState}>
            {/* Summary cards first, then the filters (2026-12-24, the user). */}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {TABS.map(([k, l, key, Icon, tone]) => <Card5 key={k} label={l} value={s?.[key] ?? '—'} icon={Icon} tone={tone} active={tab === k} onClick={() => setTab(tab === k && k !== 'all' ? 'all' : k)} />)}
            </div>
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF(BLANK)}>
                <Filter label="Academic year" value={f.year} onChange={set('year')} className="sm:w-36"><option value="">Academic year</option>{years.map((y) => <option key={y} value={y}>{y}</option>)}</Filter>
                <Filter label="Course" value={f.course} onChange={set('course')} className="sm:w-32"><option value="">Course</option><option value={dept._id}>{course}</option></Filter>
                <Filter label="Semester" value={f.semester} onChange={(v) => setF((x) => ({ ...x, semester: v, subjectId: '' }))} className="sm:w-36"><option value="">Semester</option>{Array.from({ length: dept.semesters || 8 }, (_, i) => <option key={i} value={String(i + 1)}>Semester {i + 1}</option>)}</Filter>
                <Filter label="Subject" value={f.subjectId} onChange={set('subjectId')} className="sm:w-44"><option value="">Subject</option>{(meta.data?.subjects || []).filter((x) => !f.semester || x.semester === Number(f.semester)).map((x) => <option key={x._id} value={x._id}>{subLabel(x)}</option>)}</Filter>
                <Filter label="Faculty" value={f.facultyId} onChange={set('facultyId')} className="sm:w-40"><option value="">Faculty</option>{(meta.data?.teachers || []).map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</Filter>
                <Filter label="Marks status" value={f.status} onChange={set('status')} className="sm:w-44"><option value="">Marks status</option>{STATUSES.map((x) => <option key={x} value={x}>{statusLabel(x)}</option>)}</Filter>
            </Toolbar>
            <div className="flex justify-end"><button type="button" className={btn.secondary} disabled={!rows.length} onClick={exportPdfList}><Download size={15} /> Export</button></div>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : !cards.length ? (
                <Card className="p-6"><EmptyState icon={AlertTriangle} title={EMPTY[tab]} color="emerald">{tab === 'all' ? 'Subjects of the department’s internal examinations show here as their teachers enter marks.' : 'Nothing matches this card right now.'}</EmptyState></Card>
            ) : (
                <div className="space-y-4">
                    {cards.map((c) => (
                        <Card key={c.key} className="overflow-hidden">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{c.subject}</h3>{c.code && <span className="rounded-md bg-white px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">{c.code}</span>}</div>
                                    <p className="mt-0.5 text-xs text-slate-500">{c.faculty || 'Faculty not assigned'} · {course} · Semester {c.semester} · {c.exam}</p>
                                </div>
                                <button type="button" className={btn.secondary} onClick={() => setFull(c)}><Eye size={15} /> Full view</button>
                            </div>
                            <Table ruled rowKey={(r) => r.key} rows={c.sections} onRow={setOpen} pageSize={50} minWidth="52rem" columns={columns} />
                        </Card>
                    ))}
                </div>
            )}
            {full && <FullView dept={dept} card={full} onClose={() => setFull(null)} />}
        </Shell>
    );
};

export default function Marks() {
    const dept = useDepartment();
    return <DeptGate dept={dept}>{(d) => <Page key={d._id} dept={d} deptState={dept} />}</DeptGate>;
}
