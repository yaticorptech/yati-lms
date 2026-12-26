/**
 * Results & Grade Management (HOD → Exam management): an examination's results from its approved marks —
 * students with total, percentage, GPA, grade, result and rank; subject-wise figures; the grade distribution;
 * toppers; backlogs; the approval workflow (processing → pending review → under review → approved → published,
 * or reopened for correction); each student's printable marksheet; and the department's grading rules.
 */
import { useMemo, useState } from 'react';
import { Users, CheckCircle2, XCircle, Percent, AlertTriangle, Trophy, Download, Printer, FileSpreadsheet, Plus, Trash2, Save, Send, RotateCcw, Eye, ShieldCheck, Award, Scale } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, EmptyState, Loading, ErrorNote, OkNote } from '../ui';
import { btn, inputClass } from '../kit';
import { printDocs, esc } from '../../campus/print';
import { Shell, DeptGate, Stat, Toolbar, Filter, Table, Status, Drawer, Tabs, SearchBox, Confirm, History, HBars } from './shared';
import { useDepartment, useHod, hodSend, statusLabel, subLabel, useExamList, exportXlsx, exportPdf, n2, semLabel, markCell } from './examKit';

const ACTIONS = {
    review: { label: 'Start review', icon: Eye, says: 'Take these results up for review?' },
    approve: { label: 'Approve results', icon: CheckCircle2, says: 'Approve these results? They are fixed from the approved marks. Students do not see them until you publish.', comment: 'optional' },
    return: { label: 'Return for correction', icon: RotateCcw, says: 'Send these results back for correction? Reopen the affected subjects’ marks in Marks Entry & Verification.', comment: 'required', danger: true },
    publish: { label: 'Publish to students', icon: Send, says: 'Publish these results? Each student sees their own marks and result.' },
    reopen: { label: 'Reopen for correction', icon: RotateCcw, says: 'Reopen these results? Published results are withdrawn from students until published again.', comment: 'required', danger: true }
};
const NEXT = { processing: [], pending_review: ['review', 'approve'], under_review: ['approve', 'return'], reopened: ['review', 'approve'], approved: ['publish', 'reopen'], published: ['reopen'] };
const STEPS = ['processing', 'pending_review', 'under_review', 'approved', 'published'];

// ── Marksheet ───────────────────────────────────────────────────────────────
const marksheetHtml = (d, s) => `
<div class="doc"><div class="head">${d.institution.logo ? `<img src="${esc(d.institution.logo)}" alt="">` : ''}<div><h1>${esc(d.institution.name)}</h1><p>${esc(d.institution.address || d.department.name)}</p></div></div>
  <p class="title">Statement of marks · ${esc(d.exam.name)}</p>
  <div class="grid">
    <div><b>Name</b> ${esc(s.name)}</div><div><b>Roll no.</b> ${esc(s.rollNo || '—')}</div>
    <div><b>Department</b> ${esc(d.department.name)}</div><div><b>Admission no.</b> ${esc(s.admissionNo || '—')}</div>
    <div><b>Semester</b> ${esc(d.exam.semester)}${s.section ? ` · Section ${esc(s.section)}` : ''}</div><div><b>Academic year</b> ${esc(d.exam.academicYear || '—')}</div>
  </div>
  <table><thead><tr><th>Code</th><th>Subject</th><th class="c">Credits</th><th class="c">Internal</th><th class="c">Exam</th><th class="c">Total</th><th class="c">Grade</th><th class="c">Points</th><th class="c">Result</th></tr></thead><tbody>
  ${s.subjects.map((p) => `<tr><td>${esc(p.code)}</td><td>${esc(p.name)}</td><td class="c">${esc(p.credits || '—')}</td><td class="c">${p.internalMax ? `${esc(p.internal)}/${esc(p.internalMax)}` : '—'}</td>
    <td class="c">${esc(markCell(p.external))}/${esc(p.externalMax)}</td><td class="c">${p.has ? `${esc(p.total)}/${esc(p.max)}` : '—'}</td><td class="c">${esc(p.grade || '—')}</td><td class="c">${esc(p.points)}</td>
    <td class="c ${p.passed ? 'pass' : p.passed === false ? 'fail' : ''}">${p.passed === null ? '—' : p.passed ? 'P' : 'F'}</td></tr>`).join('')}
  </tbody></table>
  <div class="sum">
    <div><small>Total</small><strong>${esc(s.total)} / ${esc(s.max)}</strong></div>
    <div><small>Percentage</small><strong>${esc(s.percent)}%</strong></div>
    <div><small>GPA</small><strong>${s.gpa === null ? '—' : esc(s.gpa.toFixed(2))}</strong></div>
    <div><small>Result</small><strong class="${s.result === 'Pass' ? 'pass' : 'fail'}">${esc(s.result)}${s.grade ? ` · ${esc(s.grade)}` : ''}</strong></div>
  </div>
  <p class="note">${esc(s.classification || '')}${s.rank ? ` · Rank ${esc(s.rank)}` : ''}${s.backlogs ? ` · Backlogs: ${esc(s.failed.join(', '))}` : ''}
Grades: ${d.scale.bands.map((b) => `${esc(b.grade)} ${esc(b.min)}–${esc(b.max)}%`).join(' · ')} · AB = absent</p>
  <div class="sign"><span>Prepared by</span><span>Head of department</span></div>
</div>`;

const Marksheet = ({ d, s, onClose }) => (
    <Drawer wide title={`${s.name} — ${d.exam.name}`} subtitle={`Roll ${s.rollNo || '—'} · ${semLabel(d.exam.semester, s.section)}`} onClose={onClose}
        footer={<button type="button" className={btn.primary} onClick={() => printDocs(`Marksheet — ${s.name}`, [marksheetHtml(d, s)])}><Printer size={15} /> Print marksheet</button>}>
        <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Total" value={`${s.total}/${s.max}`} />
                <Stat label="Percentage" value={`${s.percent}%`} />
                <Stat label="GPA" value={s.gpa ?? '—'} />
                <Stat label="Result" value={s.result} hint={s.rank ? `Rank ${s.rank}` : s.classification} tone={s.result === 'Pass' ? undefined : 'text-rose-600 bg-rose-50'} />
            </div>
            <Table rowKey={(p) => p.subjectId} rows={s.subjects} pageSize={50} minWidth="40rem" columns={[
                { key: 'sub', label: 'Subject', render: (p) => subLabel(p) },
                { key: 'int', label: 'Internal', align: 'right', render: (p) => (p.internalMax ? `${p.internal}/${p.internalMax}` : '—') },
                { key: 'ext', label: 'Exam', align: 'right', render: (p) => `${markCell(p.external)}/${p.externalMax}` },
                { key: 'tot', label: 'Total', align: 'right', render: (p) => (p.has ? `${p.total}/${p.max}` : '—') },
                { key: 'g', label: 'Grade', align: 'center', render: (p) => p.grade || '—' },
                { key: 'r', label: 'Result', render: (p) => (p.passed === null ? '—' : p.passed ? <span className="text-emerald-700">Pass</span> : <span className="font-semibold text-rose-600">Fail</span>) }
            ]} />
        </div>
    </Drawer>
);

// ── Grading rules ───────────────────────────────────────────────────────────
const bandProblems = (bands) => {
    if (!bands.length) return 'Add the grades.';
    const sorted = [...bands].map((b) => ({ ...b, min: Number(b.min), max: Number(b.max) })).sort((a, b) => a.min - b.min);
    const names = new Set();
    for (const b of sorted) {
        if (!String(b.grade).trim()) return 'Name every grade.';
        if (names.has(b.grade.toUpperCase())) return `${b.grade} is listed twice.`;
        names.add(b.grade.toUpperCase());
        if (!(b.max > b.min)) return `${b.grade}: the maximum must be above the minimum.`;
    }
    if (sorted[0].min !== 0) return `The lowest grade must start at 0%, not ${sorted[0].min}%.`;
    for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i].min > sorted[i - 1].max) return `Nothing covers ${sorted[i - 1].max}% to ${sorted[i].min}% (between ${sorted[i - 1].grade} and ${sorted[i].grade}).`;
        if (sorted[i].min < sorted[i - 1].max) return `${sorted[i - 1].grade} and ${sorted[i].grade} overlap (${sorted[i].min}% to ${sorted[i - 1].max}%).`;
    }
    if (sorted[sorted.length - 1].max !== 100) return `The top grade must end at 100%, not ${sorted[sorted.length - 1].max}%.`;
    if (!sorted.some((b) => b.pass)) return 'At least one grade must be a pass.';
    if (!sorted.some((b) => !b.pass)) return 'At least one grade must be a fail.';
    return '';
};
const GradeRules = ({ dept, onSaved }) => {
    const q = useHod(dept, '/grades');
    return q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : <GradeForm key={JSON.stringify(q.data.scale.bands)} dept={dept} data={q.data} onSaved={() => { q.reload(); onSaved(); }} />;
};
const GradeForm = ({ dept, data, onSaved }) => {
    const [bands, setBands] = useState(data.scale.bands.map((b) => ({ ...b })));
    const [rankBy, setRankBy] = useState(data.scale.rankBy);
    const [rankFailed, setRankFailed] = useState(Boolean(data.scale.rankFailed));
    const [th, setTh] = useState({ ...data.scale.thresholds });
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
    const problem = bandProblems(bands);
    const setB = (i, k, v) => setBands((x) => x.map((b, j) => (j === i ? { ...b, [k]: v } : b)));
    const save = async () => {
        if (problem) { setErr(problem); return; }
        setBusy(true); setErr(''); setMsg('');
        try { const r = await hodSend(dept, 'put', '/grades', { bands: bands.map((b) => ({ ...b, min: Number(b.min), max: Number(b.max), points: Number(b.points) })), rankBy, rankFailed, thresholds: th }); setMsg(r.message); onSaved(); } catch (e) { setErr(e.message); }
        setBusy(false);
    };
    return (
        <div className="space-y-4">
            {!data.scale.saved && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">These are the default rules (a 10-point scale, pass at 35%). Save them, or your own, to make them the department’s.</p>}
            <Card className="overflow-x-auto p-0">
                <table className="w-full min-w-[40rem] text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <tr><th className="px-3 py-2.5">Grade</th><th className="px-3 py-2.5">From %</th><th className="px-3 py-2.5">Below %</th><th className="px-3 py-2.5">Grade points</th><th className="px-3 py-2.5">Classification</th><th className="px-3 py-2.5">Pass</th><th /></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {bands.map((b, i) => (
                            <tr key={i}>
                                <td className="px-3 py-1.5"><input aria-label="Grade" className={`${inputClass} w-20`} value={b.grade} maxLength={10} onChange={(e) => setB(i, 'grade', e.target.value)} /></td>
                                <td className="px-3 py-1.5"><input aria-label="From percent" type="number" min={0} max={100} className={`${inputClass} w-24`} value={b.min} onChange={(e) => setB(i, 'min', e.target.value)} /></td>
                                <td className="px-3 py-1.5"><input aria-label="Below percent" type="number" min={0} max={100} className={`${inputClass} w-24`} value={b.max} onChange={(e) => setB(i, 'max', e.target.value)} /></td>
                                <td className="px-3 py-1.5"><input aria-label="Grade points" type="number" min={0} max={100} step="0.5" className={`${inputClass} w-24`} value={b.points} onChange={(e) => setB(i, 'points', e.target.value)} /></td>
                                <td className="px-3 py-1.5"><input aria-label="Classification" className={inputClass} value={b.classification} maxLength={40} onChange={(e) => setB(i, 'classification', e.target.value)} /></td>
                                <td className="px-3 py-1.5"><input aria-label="Pass" type="checkbox" className="h-4 w-4 accent-emerald-700" checked={b.pass} onChange={(e) => setB(i, 'pass', e.target.checked)} /></td>
                                <td className="px-3 py-1.5 text-right"><button type="button" aria-label={`Remove ${b.grade}`} className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => setBands((x) => x.filter((_, j) => j !== i))}><Trash2 size={15} /></button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </Card>
            <div className="flex flex-wrap gap-2">
                <button type="button" className={btn.secondary} onClick={() => setBands((x) => [...x, { grade: '', min: 0, max: 0, points: 0, classification: '', pass: true }])}><Plus size={15} /> Add grade</button>
                <button type="button" className={btn.ghost} onClick={() => setBands(data.defaults.bands.map((b) => ({ ...b })))}>Use the default scale</button>
            </div>
            {problem ? <p className="text-sm font-semibold text-rose-600">{problem}</p> : <p className="text-sm text-emerald-700">The grades cover 0–100% with no gap or overlap. A percentage equal to a grade’s lower bound gets that grade.</p>}
            <Card className="grid gap-4 p-4 sm:grid-cols-2">
                <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Rank students by</span>
                    <select className={inputClass} value={rankBy} onChange={(e) => setRankBy(e.target.value)}><option value="percentage">Percentage</option><option value="total">Total marks</option><option value="gpa">GPA</option></select>
                </label>
                <label className="flex items-center gap-2 self-end text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={rankFailed} onChange={(e) => setRankFailed(e.target.checked)} /> Rank students who failed a subject</label>
                <p className="text-xs text-slate-500 sm:col-span-2">Students with equal scores share a rank. Students with missing marks are not ranked.</p>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 sm:col-span-2">Analytics thresholds (shown with every list that uses them)</p>
                <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Low performance below (%)</span><input type="number" min={0} max={100} className={inputClass} value={th.lowPercent} onChange={(e) => setTh((x) => ({ ...x, lowPercent: e.target.value }))} /></label>
                <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Backlogs to flag (at least)</span><input type="number" min={1} max={20} className={inputClass} value={th.backlogs} onChange={(e) => setTh((x) => ({ ...x, backlogs: e.target.value }))} /></label>
                <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Decline between examinations (percentage points)</span><input type="number" min={1} max={100} className={inputClass} value={th.decline} onChange={(e) => setTh((x) => ({ ...x, decline: e.target.value }))} /></label>
            </Card>
            <OkNote>{msg}</OkNote><ErrorNote>{err}</ErrorNote>
            <button type="button" className={btn.primary} disabled={busy || Boolean(problem)} onClick={save}><Save size={15} /> {busy ? 'Saving…' : 'Save grading rules'}</button>
        </div>
    );
};

// ── Backlogs and toppers across examinations ────────────────────────────────
const Backlogs = ({ dept, meta }) => {
    const [f, setF] = useState({ year: '', semester: '', subjectId: '', all: '' });
    const [search, setSearch] = useState('');
    const q = useHod(dept, '/backlogs', Object.fromEntries(Object.entries(f).filter(([, v]) => v)));
    const rows = (q.data?.rows || []).filter((r) => !search || `${r.name} ${r.rollNo}`.toLowerCase().includes(search.toLowerCase()));
    const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
    const head = ['Roll no', 'Student', 'Section', 'Semester', 'Examination', 'Code', 'Subject', 'Marks', 'Pass mark', 'Backlogs'];
    const body = () => rows.map((r) => [r.rollNo, r.name, r.section, r.semester, r.exam, r.code, r.subject, r.absent ? 'AB' : r.marks, r.passMarks, r.backlogs]);
    return (
        <div className="space-y-3">
            <Toolbar active={Object.values(f).some(Boolean) || search} onClear={() => { setF({ year: '', semester: '', subjectId: '', all: '' }); setSearch(''); }}>
                <SearchBox value={search} onChange={setSearch} placeholder="Search student" />
                <Filter label="Academic year" value={f.year} onChange={set('year')} className="sm:w-36"><option value="">All years</option>{(meta?.academicYears || []).map((y) => <option key={y} value={y}>{y}</option>)}</Filter>
                <Filter label="Semester" value={f.semester} onChange={set('semester')} className="sm:w-32"><option value="">All semesters</option>{[...new Set((meta?.subjects || []).map((x) => x.semester))].map((n) => <option key={n} value={n}>Semester {n}</option>)}</Filter>
                <Filter label="Subject" value={f.subjectId} onChange={set('subjectId')}><option value="">All subjects</option>{(meta?.subjects || []).filter((x) => !f.semester || x.semester === Number(f.semester)).map((x) => <option key={x._id} value={x._id}>{subLabel(x)}</option>)}</Filter>
                <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={f.all === '1'} onChange={(e) => set('all')(e.target.checked ? '1' : '')} /> Include results not yet approved</label>
                <span className="flex gap-1 sm:ml-auto">
                    <button type="button" className={btn.ghost} disabled={!rows.length} onClick={() => exportPdf({ title: 'Backlogs', lines: [`${q.data?.students || 0} students`], blocks: [{ head, body: body() }], filename: 'backlogs', landscape: true }).catch(() => {})}><Download size={14} /> PDF</button>
                    <button type="button" className={btn.ghost} disabled={!rows.length} onClick={() => exportXlsx(dept, 'backlogs', [{ name: 'Backlogs', rows: [head, ...body()] }]).catch(() => {})}><FileSpreadsheet size={14} /> Excel</button>
                </span>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : (
                <>
                    <p className="text-sm text-slate-600"><b>{q.data.students}</b> student{q.data.students === 1 ? '' : 's'} with <b>{q.data.rows.length}</b> backlog{q.data.rows.length === 1 ? '' : 's'}{f.all ? ' (including results not yet approved)' : ' in approved and published results'}.</p>
                    <Table rowKey={(r) => r.key} rows={rows} minWidth="56rem" empty={<Card className="p-6"><EmptyState icon={CheckCircle2} title="No backlogs" color="emerald">No student has failed a subject in these results.</EmptyState></Card>}
                        columns={[
                            { key: 'n', label: 'Student', render: (r) => <div><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">Roll {r.rollNo || '—'}{r.section ? ` · ${r.section}` : ''}</p></div> },
                            { key: 'e', label: 'Examination', render: (r) => <div><p>{r.exam}</p><p className="text-xs text-slate-500">Semester {r.semester}{r.academicYear ? ` · ${r.academicYear}` : ''}</p></div> },
                            { key: 's', label: 'Subject', render: (r) => subLabel(r) },
                            { key: 'm', label: 'Marks', align: 'right', render: (r) => (r.absent ? 'Absent' : `${r.marks} (pass ${r.passMarks})`) },
                            { key: 'b', label: 'Backlogs', align: 'right', render: (r) => <b className={r.backlogs > 1 ? 'text-rose-600' : ''}>{r.backlogs}</b> },
                            { key: 'f', label: '', render: (r) => (r.finalized ? '' : <span className="text-[11px] text-amber-700">Not approved</span>) }
                        ]} />
                </>
            )}
        </div>
    );
};

const Toppers = ({ dept, meta, d }) => {
    const [scope, setScope] = useState('exam');
    const [sem, setSem] = useState(String(d?.exam.semester || ''));
    // This examination: its own ranks (from approved marks); a semester or overall: approved results only.
    const q = useHod(dept, scope === 'exam' ? null : '/toppers', scope === 'semester' ? { semester: sem } : {});
    // Subject-wise: the top three of each subject in this examination.
    const bySubject = useMemo(() => (d?.subjects || []).map((sj) => ({
        ...sj,
        top: d.students.map((s) => ({ s, p: s.subjects.find((p) => p.subjectId === sj.subjectId) })).filter((x) => x.p?.has && !x.p.absent).sort((a, b) => b.p.total - a.p.total).slice(0, 3)
    })), [d]);
    const rows = scope === 'exam'
        ? (d?.students || []).filter((s) => s.rank).sort((a, b) => a.rank - b.rank).slice(0, 50).map((s) => ({ ...s, semester: d.exam.semester, exams: 1 }))
        : q.data?.toppers || [];
    return (
        <div className="space-y-4">
            <Toolbar>
                <Filter label="Toppers of" value={scope} onChange={setScope} className="sm:w-56"><option value="exam">This examination</option><option value="semester">A semester (approved results)</option><option value="overall">Overall (approved results)</option></Filter>
                {scope === 'semester' && <Filter label="Semester" value={sem} onChange={setSem} className="sm:w-36">{[...new Set((meta?.subjects || []).map((x) => x.semester))].map((n) => <option key={n} value={n}>Semester {n}</option>)}</Filter>}
                <span className="text-xs text-slate-500">Ranked by {d?.scale.rankBy || q.data?.rankBy || 'percentage'}; equal scores share a rank.</span>
            </Toolbar>
            {scope !== 'exam' && q.loading && !q.data ? <Loading /> : scope !== 'exam' && q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : (
                <Table rowKey={(r) => r._id} rows={rows} pageSize={10} minWidth="40rem" empty={<Card className="p-6"><EmptyState icon={Trophy} title="No toppers yet" color="emerald">Toppers appear once results have every mark{scope === 'exam' ? '' : ' and are approved'}.</EmptyState></Card>}
                    columns={[
                        { key: 'r', label: 'Rank', render: (r) => <span className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${r.rank <= 3 ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{r.rank}</span> },
                        { key: 'n', label: 'Student', render: (r) => <div><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">Roll {r.rollNo || '—'} · {semLabel(r.semester, r.section)}</p></div> },
                        { key: 'p', label: 'Percentage', align: 'right', render: (r) => `${r.percent}%` },
                        { key: 't', label: 'Total', align: 'right', render: (r) => `${r.total}/${r.max}` },
                        { key: 'g', label: 'GPA', align: 'right', render: (r) => n2(r.gpa) },
                        { key: 'gr', label: 'Grade', align: 'center', render: (r) => r.grade },
                        { key: 'x', label: 'Examinations', align: 'right', render: (r) => r.exams }
                    ]} />
            )}
            {d && bySubject.length > 0 && (
                <Card className="p-4">
                    <p className="mb-3 text-sm font-semibold text-slate-800">Subject toppers — {d.exam.name}</p>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {bySubject.map((sj) => (
                            <div key={sj.subjectId} className="rounded-lg border border-slate-200 p-3">
                                <p className="truncate text-sm font-medium text-slate-900">{subLabel(sj)}</p>
                                {sj.top.length ? <ol className="mt-2 space-y-1 text-sm">{sj.top.map((x, i) => <li key={x.s._id} className="flex justify-between gap-2"><span className="truncate">{i + 1}. {x.s.name}</span><span className="tabular-nums text-slate-600">{x.p.total}/{x.p.max}</span></li>)}</ol> : <p className="mt-2 text-xs text-slate-400">No approved marks yet.</p>}
                            </div>
                        ))}
                    </div>
                </Card>
            )}
        </div>
    );
};

// ── Approval ────────────────────────────────────────────────────────────────
const Approval = ({ dept, d, onChanged }) => {
    const [ask, setAsk] = useState(null);
    const [ok, setOk] = useState('');
    const act = async (a, comment) => { const r = await hodSend(dept, 'post', `/results/${d.exam._id}/action`, { action: a, comment }); setOk(r.message); onChanged(); };
    const pending = d.readiness.filter((x) => !x.approved);
    const at = STEPS.indexOf(d.status === 'reopened' ? 'under_review' : d.status);
    if (!d.exam.writable) return <Card className="p-5 text-sm text-slate-600">Semester examination results are approved and published by the examination board. {d.exam.published ? 'They are published.' : 'They are not published yet.'}</Card>;
    return (
        <div className="space-y-4">
            <OkNote>{ok}</OkNote>
            <Card className="p-4">
                <ol className="flex flex-wrap items-center gap-2 text-xs">
                    {STEPS.map((s, i) => <li key={s} className={`flex items-center gap-2 rounded-full px-3 py-1 font-semibold ${i < at ? 'bg-emerald-50 text-emerald-700' : i === at ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-500'}`}>{i + 1}. {statusLabel(s)}</li>)}
                </ol>
                {d.status === 'reopened' && <p className="mt-3 text-sm text-orange-700">Reopened for correction. Correct and re-approve the marks, then review and approve the results again.</p>}
                <div className="mt-4 flex flex-wrap gap-2">
                    {(NEXT[d.status] || []).map((a) => { const A = ACTIONS[a]; return <button key={a} type="button" className={A.danger ? btn.danger : a === 'publish' || a === 'approve' ? btn.primary : btn.secondary} onClick={() => setAsk(a)}><A.icon size={15} /> {A.label}</button>; })}
                    {d.status === 'processing' && <p className="text-sm text-slate-600">Results stay in processing until every subject’s marks are approved — publishing is not possible while marks are missing.</p>}
                </div>
            </Card>
            <Card className="p-4">
                <p className="mb-2 text-sm font-semibold text-slate-800">Marks approval by subject {pending.length ? <span className="text-amber-700">· {pending.length} not approved</span> : <span className="text-emerald-700">· all approved</span>}</p>
                <ul className="divide-y divide-slate-100 text-sm">
                    {d.readiness.map((x) => <li key={`${x.subjectId}:${x.section}`} className="flex items-center justify-between gap-2 py-2"><span>{subLabel(x)}{x.section ? ` · Section ${x.section}` : ''}</span><Status value={x.status} /></li>)}
                </ul>
                {pending.length > 0 && <Link to="/teacher/exams/marks" className="mt-2 inline-block text-sm font-semibold text-emerald-700 hover:underline">Open Marks Entry & Verification →</Link>}
            </Card>
            <Card className="p-4"><p className="mb-3 text-sm font-semibold text-slate-800">History</p><History items={d.history} /></Card>
            {ask && <Confirm title={ACTIONS[ask].label} confirmLabel={ACTIONS[ask].label} danger={ACTIONS[ask].danger} comment={ACTIONS[ask].comment} onConfirm={(c) => act(ask, c)} onClose={() => setAsk(null)}>{ACTIONS[ask].says}</Confirm>}
        </div>
    );
};

// ── The page ────────────────────────────────────────────────────────────────
const Page = ({ dept, deptState }) => {
    const { exams, loading: examsLoading } = useExamList(dept);
    const meta = useHod(dept, '/meta');
    const [examId, setExamId] = useState('');
    const [section, setSection] = useState('');
    const [tab, setTab] = useState('students');
    const [search, setSearch] = useState('');
    const [result, setResult] = useState('');
    const [open, setOpen] = useState(null);
    const usable = exams.filter((e) => e.status !== 'draft');
    const chosen = examId || usable[0]?._id || '';
    const q = useHod(dept, chosen && !['grades', 'backlogs'].includes(tab) ? '/results' : null, { examId: chosen, section });
    const d = q.data;
    const students = useMemo(() => (d?.students || []).filter((s) => (!search || `${s.name} ${s.rollNo}`.toLowerCase().includes(search.toLowerCase())) && (!result || s.result === result))
        .sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9) || String(a.rollNo).localeCompare(String(b.rollNo), 'en', { numeric: true })), [d, search, result]);
    const grades = useMemo(() => (d ? d.scale.bands.map((b) => ({ key: b.grade, label: `${b.grade} (${b.min}–${b.max}%)`, value: d.students.filter((s) => s.complete && s.grade === b.grade).length })) : []), [d]);
    const sum = d?.summary;
    const passPct = sum?.processed ? Math.round((sum.passed / sum.processed) * 1000) / 10 : null;
    const fname = d ? `results-${d.exam.name}`.replace(/\s+/g, '_') : 'results';
    const studentHead = () => ['Rank', 'Roll no', 'Student', 'Section', ...d.subjects.map((s) => s.code || s.name), 'Total', 'Max', '%', 'GPA', 'Grade', 'Result', 'Backlogs'];
    const studentBody = () => students.map((s) => [s.rank || '', s.rollNo, s.name, s.section, ...s.subjects.map((p) => (p.has ? (p.absent ? 'AB' : p.total) : '—')), s.total, s.max, s.percent, s.gpa ?? '', s.grade, s.result, s.backlogs]);
    const subjectHead = ['Code', 'Subject', 'Students', 'Appeared', 'Absent', 'Passed', 'Failed', 'Pass %', 'Average', 'Highest', 'Lowest'];
    const subjectBody = () => d.subjects.map((s) => [s.code, s.name, s.students, s.appeared, s.absent, s.passed, s.failed, s.passPercent ?? '', s.average ?? '', s.highest ?? '', s.lowest ?? '']);
    const lines = () => [`${d.department.name} · ${d.exam.type} · ${semLabel(d.exam.semester, section)}${d.exam.academicYear ? ` · ${d.exam.academicYear}` : ''}`, `Status: ${statusLabel(d.status)} · ${sum.passed} passed, ${sum.failed} failed, ${sum.incomplete} incomplete of ${sum.students}`];
    const pdf = () => exportPdf({ title: `Results — ${d.exam.name}`, lines: lines(), blocks: [{ heading: 'Students', head: studentHead(), body: studentBody() }, { heading: 'Subjects', head: subjectHead, body: subjectBody() }], filename: fname, landscape: true });
    const xlsx = () => exportXlsx(dept, fname, [{ name: 'Students', rows: [studentHead(), ...studentBody()] }, { name: 'Subjects', rows: [subjectHead, ...subjectBody()] }, { name: 'Grades', rows: [['Grade', 'Students'], ...grades.map((g) => [g.key, g.value])] }]);
    const exam = usable.find((e) => e._id === chosen);
    return (
        <Shell dept={deptState}
            actions={d && !['grades', 'backlogs'].includes(tab) && (
                <>
                    <button type="button" className={btn.secondary} onClick={() => pdf().catch(() => {})}><Download size={15} /> PDF</button>
                    <button type="button" className={btn.secondary} onClick={() => xlsx().catch(() => {})}><FileSpreadsheet size={15} /> Excel</button>
                    <button type="button" className={btn.secondary} disabled={!students.length} onClick={() => printDocs(`Marksheets — ${d.exam.name}`, students.filter((s) => s.complete).map((s) => marksheetHtml(d, s)))}><Printer size={15} /> Print marksheets</button>
                </>
            )}>
            <Tabs label="Results" value={tab} onChange={setTab} tabs={[['students', 'Student results'], ['subjects', 'Subject-wise'], ['grades-dist', 'Grade distribution'], ['toppers', 'Toppers'], ['backlogs', 'Backlogs'], ['approval', 'Result approval'], ['grades', 'Grading rules']]} />
            {tab === 'grades' ? <GradeRules dept={dept} onSaved={q.reload} /> : tab === 'backlogs' ? <Backlogs dept={dept} meta={meta.data} /> : (
                <>
                    <Toolbar>
                        <Filter label="Examination" value={chosen} onChange={(v) => { setExamId(v); setSection(''); }} className="sm:w-64">
                            {examsLoading && <option value="">Loading…</option>}
                            {usable.map((e) => <option key={e._id} value={e._id}>{e.name} · Sem {e.semester}{e.academicYear ? ` · ${e.academicYear}` : ''}</option>)}
                        </Filter>
                        {(meta.data?.department?.sections || []).length > 1 && !exam?.section && (
                            <Filter label="Section" value={section} onChange={setSection} className="sm:w-36"><option value="">All sections</option>{meta.data.department.sections.map((s) => <option key={s} value={s}>Section {s}</option>)}</Filter>
                        )}
                        {d && <span className="flex items-center gap-2 text-xs text-slate-600 sm:ml-auto">Results: <Status value={d.status} /></span>}
                    </Toolbar>
                    {!usable.length && !examsLoading ? <Card className="p-6"><EmptyState icon={Award} title="No examinations" color="emerald">Create an examination in Examination setup first.</EmptyState></Card>
                        : q.loading && !d ? <Loading /> : q.error ? <ErrorNote onRetry={q.reload}>{q.error}</ErrorNote> : d && (
                            <>
                                <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                                    <Stat label="Students" value={sum.students} icon={Users} />
                                    <Stat label="Passed" value={sum.passed} icon={CheckCircle2} />
                                    <Stat label="Failed" value={sum.failed} icon={XCircle} tone="text-rose-600 bg-rose-50" />
                                    <Stat label="Pass percentage" value={passPct === null ? '—' : `${passPct}%`} icon={Percent} tone="text-sky-600 bg-sky-50" />
                                    <Stat label="Average" value={sum.average === null ? '—' : `${sum.average}%`} icon={Scale} tone="text-violet-600 bg-violet-50" />
                                    <Stat label="Incomplete" value={sum.incomplete} hint={`${sum.backlogs} backlogs`} icon={AlertTriangle} tone="text-amber-600 bg-amber-50" />
                                </div>
                                {d.exam.writable && d.readiness.some((x) => !x.approved) && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">Some subjects’ marks are not approved yet, so those students are shown as incomplete. <button type="button" className="font-semibold underline" onClick={() => setTab('approval')}>See which</button></p>}
                                {!d.scale.saved && <p className="text-xs text-slate-500">Using the default grading rules. <button type="button" className="font-semibold text-emerald-700 hover:underline" onClick={() => setTab('grades')}>Set the department’s</button></p>}
                                {tab === 'students' && (
                                    <>
                                        <div className="flex flex-col gap-2 sm:flex-row">
                                            <SearchBox value={search} onChange={setSearch} placeholder="Search name or roll no" />
                                            <Filter label="Result" value={result} onChange={setResult} className="sm:w-40"><option value="">All results</option><option value="Pass">Pass</option><option value="Fail">Fail</option><option value="Incomplete">Incomplete</option></Filter>
                                        </div>
                                        <Table rowKey={(s) => s._id} rows={students} pageSize={20} onRow={setOpen} minWidth="56rem" empty={<Card className="p-6"><EmptyState icon={Users} title="No students">No student matches.</EmptyState></Card>}
                                            columns={[
                                                { key: 'r', label: 'Rank', render: (s) => s.rank || '—' },
                                                { key: 'n', label: 'Student', render: (s) => <div><p className="font-medium text-slate-900">{s.name}</p><p className="text-xs text-slate-500">Roll {s.rollNo || '—'}{s.section ? ` · ${s.section}` : ''}</p></div> },
                                                { key: 't', label: 'Total', align: 'right', render: (s) => `${s.total}/${s.max}` },
                                                { key: 'p', label: '%', align: 'right', render: (s) => s.percent },
                                                { key: 'g', label: 'GPA', align: 'right', render: (s) => n2(s.gpa) },
                                                { key: 'gr', label: 'Grade', align: 'center', render: (s) => s.grade || '—' },
                                                { key: 'b', label: 'Backlogs', align: 'right', render: (s) => (s.backlogs ? <span className="font-semibold text-rose-600">{s.backlogs}</span> : 0) },
                                                { key: 'res', label: 'Result', render: (s) => <span className={s.result === 'Pass' ? 'font-semibold text-emerald-700' : s.result === 'Fail' ? 'font-semibold text-rose-600' : 'text-amber-700'}>{s.result}</span> },
                                                { key: 'm', label: '', align: 'right', render: () => <span className="text-xs font-semibold text-emerald-700">Marksheet</span> }
                                            ]} />
                                    </>
                                )}
                                {tab === 'subjects' && (
                                    <Table rowKey={(s) => s.subjectId} rows={d.subjects} pageSize={30} minWidth="56rem" columns={[
                                        { key: 's', label: 'Subject', render: (s) => subLabel(s) },
                                        { key: 'a', label: 'Appeared', align: 'right', render: (s) => `${s.appeared}/${s.students}` },
                                        { key: 'ab', label: 'Absent', align: 'right', render: (s) => s.absent },
                                        { key: 'p', label: 'Passed', align: 'right', render: (s) => s.passed },
                                        { key: 'f', label: 'Failed', align: 'right', render: (s) => (s.failed ? <span className="font-semibold text-rose-600">{s.failed}</span> : 0) },
                                        { key: 'pp', label: 'Pass %', align: 'right', render: (s) => n2(s.passPercent, '%') },
                                        { key: 'av', label: 'Average', align: 'right', render: (s) => (s.average === null ? '—' : `${s.average}/${s.max}`) },
                                        { key: 'hl', label: 'Highest · lowest', align: 'right', render: (s) => (s.highest === null ? '—' : `${s.highest} · ${s.lowest}`) }
                                    ]} />
                                )}
                                {tab === 'grades-dist' && (
                                    <Card className="p-4">
                                        <p className="mb-3 text-sm font-semibold text-slate-800">Students by overall grade <span className="font-normal text-slate-500">({sum.processed} with every mark)</span></p>
                                        {sum.processed ? <HBars rows={grades} max={Math.max(1, ...grades.map((g) => g.value))} unit="" /> : <p className="text-sm text-slate-500">No student has every mark approved yet.</p>}
                                        <p className="mt-3 text-xs text-slate-500">A student who fails any subject gets the fail grade overall.</p>
                                    </Card>
                                )}
                                {tab === 'toppers' && <Toppers dept={dept} meta={meta.data} d={d} />}
                                {tab === 'approval' && <Approval dept={dept} d={d} onChanged={q.reload} />}
                            </>
                        )}
                </>
            )}
            {open && d && <Marksheet d={d} s={open} onClose={() => setOpen(null)} />}
            {tab === 'approval' && <p className="flex items-center gap-1 text-xs text-slate-400"><ShieldCheck size={13} /> Every action is recorded with your name and the time.</p>}
        </Shell>
    );
};

export default function Results() {
    const dept = useDepartment();
    return <DeptGate dept={dept}>{(d) => <Page key={d._id} dept={d} deptState={dept} />}</DeptGate>;
}
