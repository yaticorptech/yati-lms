/**
 * Academic management → Students (HOD, 2026-12-23). The department's students — the same records the office
 * admits (User.campus) — with add, edit, activate / deactivate, and each student's academic record: attendance
 * by subject, examinations, mentor and meetings, achievements. Active is "studying", inactive "left".
 */
import { useMemo, useState } from 'react';
import { Plus, Eye, Pencil, Power, FileText, Download, Trash2, GraduationCap } from 'lucide-react';
import { Shell, DeptGate, SearchBox, Filter, Toolbar, RowActions, IconBtn, Tabs, Drawer, F, Status, Confirm } from '../exams/shared';
import { useDepartment, exportPdf, fmtDate, todayIST } from '../exams/examKit';
import { StudentDetails } from '../pages/Department';
import { useGet, send, yearOf, sortRows, ACH_KINDS } from './kit';
import { SortHead, Avatar, FilePick, Err, Muted, Table } from './ui';
import { useLocation, useNavigate } from 'react-router-dom';

// The student's page keeps the department's details look (pages/Department.jsx DetailBlock): a card headed by a
// bold title over a rule, and its details two a row — the label in green on the left, the value bold on the right.
const Section = ({ title, action, children }) => (
    <Card className="!p-0">
        {(title || action) && <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3"><h3 className="text-sm font-bold text-slate-900">{title}</h3>{action}</div>}
        <div className="px-5 py-2">{children}</div>
    </Card>
);
const Facts = ({ rows }) => (
    <dl className="grid gap-x-10 text-sm sm:grid-cols-2">
        {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-6 border-b border-slate-100 py-3">
                <dt className="shrink-0 font-medium text-emerald-700">{k}</dt>
                <dd className={`min-w-0 break-words text-right font-semibold ${v || v === 0 ? 'text-slate-900' : 'text-slate-300'}`}>{v || v === 0 ? v : '—'}</dd>
            </div>
        ))}
    </dl>
);
import { Card, EmptyState, Loading, ErrorNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';

const yearLabel = (sem) => { const y = Math.ceil(sem / 2); return `${y}${['', 'st', 'nd', 'rd'][y] || 'th'} year`; };

export default function Students() {
    const dept = useDepartment();
    return <DeptGate dept={dept}>{(d) => <List key={d._id} dept={d} hook={dept} />}</DeptGate>;
}

function List({ dept, hook }) {
    const q = useGet(dept, '/students');
    const [f, setF] = useState({ q: '', year: '', sem: '', sec: '', status: '', admit: '', ay: '' });
    const [sort, setSort] = useState(['rollNo', 'asc']);
    const [open, setOpen] = useState(null);        // { mode: 'edit', id } — admissions are the institution's
    // A student's page is a step in the browser's history, as on the department's page: every Back returns here.
    const navigate = useNavigate();
    const location = useLocation();
    const viewing = location.state?.student || null;
    const view = (id, tab) => navigate(`${location.pathname}${location.search}`, { state: { student: { id, tab } } });
    const [ask, setAsk] = useState(null);
    const rows = useMemo(() => (q.data?.students || []).map((s) => ({ ...s, admitYear: s.admittedAt ? String(new Date(s.admittedAt).getFullYear()) : '', year: Math.ceil(s.semester / 2) })), [q.data]);
    const shown = useMemo(() => {
        const t = f.q.trim().toLowerCase();
        return sortRows(rows.filter((s) => (!t || s.name.toLowerCase().includes(t) || s.rollNo.toLowerCase().includes(t) || s.admissionNo.toLowerCase().includes(t))
            && (!f.year || String(s.year) === f.year) && (!f.sem || String(s.semester) === f.sem) && (!f.sec || s.section === f.sec)
            && (!f.status || (f.status === 'active') === s.active) && (!f.admit || s.admitYear === f.admit) && (!f.ay || s.academicYear === f.ay)), sort);
    }, [rows, f, sort]);
    const d = q.data?.department || dept;
    const sems = Array.from({ length: d.semesters || 0 }, (_, i) => i + 1);
    const admitYears = [...new Set(rows.map((s) => s.admitYear).filter(Boolean))].sort().reverse();
    const ays = [...new Set(rows.map((s) => s.academicYear).filter(Boolean))].sort().reverse();
    const head = (label, k) => <SortHead label={label} k={k} sort={sort} onSort={setSort} />;
    const sheet = () => [['Register No', 'Name', 'Admission No', 'Course', 'Year', 'Semester', 'Section', 'Email', 'Phone', 'Academic year', 'Status'],
        ...shown.map((s) => [s.rollNo, s.name, s.admissionNo, dept.name, yearLabel(s.semester), s.semester, s.section, s.email, s.phone, s.academicYear, s.active ? 'Active' : 'Inactive'])];
    const [exporting, setExporting] = useState('');
    const doExport = async (kind) => {
        setExporting(kind);
        try {
            const [h, ...body] = sheet();
            await exportPdf({ title: `${dept.name} — Students`, lines: [`${shown.length} students · ${fmtDate(todayIST())}`], blocks: [{ head: h, body }], filename: `${dept.code || 'Department'} students`, landscape: true });
        } catch { /* the save dialog was closed */ }
        setExporting('');
    };
    const columns = [
        { key: 'p', label: 'Profile', render: (s) => <Avatar src={s.picture} name={s.name} /> },
        { key: 'name', label: head('Name', 'name'), render: (s) => <span className="font-semibold text-slate-900">{s.name}</span> },
        { key: 'rollNo', label: head('Register No', 'rollNo'), render: (s) => <span className="tabular-nums">{s.rollNo || '—'}</span> },
        { key: 'course', label: 'Course', render: () => dept.code || dept.name },
        { key: 'year', label: head('Year', 'year'), render: (s) => yearLabel(s.semester) },
        { key: 'semester', label: head('Semester', 'semester'), align: 'center' },
        { key: 'section', label: head('Section', 'section'), align: 'center', render: (s) => s.section || '—' },
        { key: 'email', label: 'Email', render: (s) => <span className="text-slate-600">{s.email}</span> },
        { key: 'phone', label: 'Phone', render: (s) => <span className="tabular-nums text-slate-600">{s.phone || '—'}</span> },
        { key: 'status', label: 'Status', render: (s) => <Status value={s.active ? 'active' : 'inactive'} /> },
        {
            key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (s) => (
                <RowActions>
                    <IconBtn label="View" onClick={() => view(s._id)}><Eye size={15} /></IconBtn>
                    <IconBtn label="Edit" onClick={() => setOpen({ mode: 'edit', id: s._id })}><Pencil size={15} /></IconBtn>
                    <IconBtn label="Academic records" onClick={() => view(s._id, 'exams')}><FileText size={15} /></IconBtn>
                    <IconBtn label={s.active ? 'Deactivate' : 'Activate'} danger={s.active} onClick={() => setAsk(s)}><Power size={15} /></IconBtn>
                </RowActions>
            )
        }
    ];
    const active = Object.values(f).some(Boolean);
    if (viewing) return <Profile key={viewing.id} dept={dept} id={viewing.id} tab={viewing.tab} detailFields={q.data?.detailFields} onSaved={q.reload} />;
    return (
        <Shell dept={hook}
            actions={<>
                <button type="button" className={btn.secondary} disabled={!shown.length || exporting} onClick={() => doExport('pdf')}><Download size={15} /> PDF</button>
            </>}>
            <Toolbar active={active} onClear={() => setF({ q: '', year: '', sem: '', sec: '', status: '', admit: '', ay: '' })}>
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Name or register no" />
                <Filter label="Year" value={f.year} onChange={(v) => setF({ ...f, year: v })} className="sm:w-32"><option value="">All years</option>{[...new Set(sems.map((s) => Math.ceil(s / 2)))].map((y) => <option key={y} value={y}>{yearLabel(y * 2)}</option>)}</Filter>
                <Filter label="Semester" value={f.sem} onChange={(v) => setF({ ...f, sem: v })} className="sm:w-36"><option value="">All semesters</option>{sems.map((s) => <option key={s} value={s}>Semester {s}</option>)}</Filter>
                {(d.sections || []).length > 0 && <Filter label="Section" value={f.sec} onChange={(v) => setF({ ...f, sec: v })} className="sm:w-32"><option value="">All sections</option>{d.sections.map((s) => <option key={s} value={s}>Section {s}</option>)}</Filter>}
                <Filter label="Academic year" value={f.ay} onChange={(v) => setF({ ...f, ay: v })} className="sm:w-36"><option value="">Academic year</option>{ays.map((y) => <option key={y}>{y}</option>)}</Filter>
                <Filter label="Admission year" value={f.admit} onChange={(v) => setF({ ...f, admit: v })} className="sm:w-36"><option value="">Admitted in</option>{admitYears.map((y) => <option key={y}>{y}</option>)}</Filter>
                <Filter label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} className="sm:w-32"><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></Filter>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <Table columns={columns} rows={shown} pageSize={15} minWidth="72rem" onRow={(s) => view(s._id)}
                    empty={<Card className="p-6"><EmptyState icon={GraduationCap} title={rows.length ? 'No student matches' : 'No students yet'} color="emerald">{rows.length ? 'Change the filters.' : 'Students admitted by the institution appear here.'}</EmptyState></Card>} />
            )}
            {open?.mode === 'edit' && <StudentForm dept={dept} detail={q.data} student={rows.find((s) => s._id === open.id)} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {ask && (
                <Confirm title={ask.active ? `Deactivate ${ask.name}?` : `Activate ${ask.name}?`} danger={ask.active} confirmLabel={ask.active ? 'Deactivate' : 'Activate'} comment={ask.active ? 'optional' : undefined}
                    onConfirm={(reason) => send(dept, 'put', `/students/${ask._id}/status`, { active: !ask.active, reason }).then(q.reload)} onClose={() => setAsk(null)}>
                    {ask.active ? 'They leave the class lists, attendance and marks entry. Their records are kept, and they can be activated again.' : 'They return to their class lists.'}
                </Confirm>
            )}
        </Shell>
    );
}

// ── Add / edit ────────────────────────────────────────────────────────────────
function StudentForm({ dept, student, onClose, onSaved }) {
    const d = dept;
    const det = student.details || {};
    const [v, setV] = useState(() => ({
        name: student.name || '', email: student.email || '', phone: student.phone || '', picture: student.picture ? { url: student.picture, name: 'Photo' } : null,
        dob: det.dob || '', gender: det.gender || '', address: det.address || '',
        rollNo: student.rollNo || '', admissionNo: student.admissionNo || '', admittedAt: student.admittedAt ? String(student.admittedAt).slice(0, 10) : todayIST(),
        academicYear: student.academicYear || yearOf(new Date()), semester: String(student.semester || 1), section: student.section || (d.sections || [])[0] || '',
        active: student.active, guardianName: det.guardianName || '', guardianPhone: det.guardianPhone || '', emergencyContact: det.emergencyContact || ''
    }));
    const [err, setErr] = useState({});
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setV({ ...v, [k]: e?.target ? e.target.value : e });
    const top = d.semesters;
    const save = async () => {
        const e = {};
        if (v.name.trim().length < 2) e.name = 'Enter the full name.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'Enter a valid email.';
        if (v.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter a 10-digit phone number.';
        if (!v.rollNo.trim()) e.rollNo = 'Enter the register number.';
        if (v.dob && v.dob > todayIST()) e.dob = 'The date of birth cannot be in the future.';
        setErr(e);
        if (Object.keys(e).length) return;
        setBusy(true);
        const details = { ...det, dob: v.dob, gender: v.gender, address: v.address, guardianName: v.guardianName, guardianPhone: v.guardianPhone, emergencyContact: v.emergencyContact };
        const body = {
            student: { name: v.name, email: v.email, phone: v.phone, picture: v.picture?.url || '' },
            rollNo: v.rollNo, semester: Number(v.semester), section: v.section, academicYear: v.academicYear, admittedAt: v.admittedAt, details,
            admissionNo: v.admissionNo
        };
        try {
            await send(dept, 'put', `/students/${student._id}`, body);
            if (v.active !== student.active) await send(dept, 'put', `/students/${student._id}/status`, { active: v.active });
            onSaved();
        } catch (x) { setErr({ [x.field || 'form']: x.message, form: x.message }); setBusy(false); }
    };
    return (
        <Drawer title={`Edit ${student.name}`} onClose={onClose} wide
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button></>}>
            <div className="space-y-5">
                <Err>{err.form}</Err>
                <Group title="Personal information">
                    <F label="Full name" error={err.name}><input className={inputClass} value={v.name} onChange={set('name')} maxLength={80} /></F>
                    <F label="Profile photo" optional><FilePick dept={dept} kind="photo" accept="image/png,image/jpeg,image/webp" value={v.picture} onChange={set('picture')} label="Upload photo" /></F>
                    <F label="Date of birth" optional error={err.dob}><input type="date" className={inputClass} value={v.dob} max={todayIST()} onChange={set('dob')} /></F>
                    <F label="Gender" optional><Select tone="emerald" className={`${selectClass} w-full`} value={v.gender} onChange={set('gender')}><option value="">Choose</option><option>Male</option><option>Female</option><option>Other</option></Select></F>
                    <F label="Email" error={err.email}><input type="email" className={inputClass} value={v.email} onChange={set('email')} /></F>
                    <F label="Phone" error={err.phone}><input type="tel" className={inputClass} value={v.phone} onChange={set('phone')} /></F>
                    <F label="Address" optional className="sm:col-span-2"><textarea rows={2} className={inputClass} value={v.address} onChange={set('address')} maxLength={300} /></F>
                </Group>
                <Group title="Academic information">
                    <F label="Register number" error={err.rollNo}><input className={inputClass} value={v.rollNo} onChange={set('rollNo')} maxLength={40} /></F>
                    <F label="Admission number" optional error={err.admissionNo}><input className={inputClass} value={v.admissionNo} onChange={set('admissionNo')} maxLength={40} /></F>
                    <F label="Course"><input className={`${inputClass} bg-slate-50`} value={dept.name} readOnly /></F>
                    <F label="Admission date" error={err.admittedAt}><input type="date" className={inputClass} value={v.admittedAt} max={todayIST()} onChange={set('admittedAt')} /></F>
                    <F label="Academic year" error={err.academicYear}><input className={inputClass} value={v.academicYear} onChange={set('academicYear')} placeholder="2026-27" maxLength={20} /></F>
                    <F label="Semester" error={err.semester}><Select tone="emerald" className={`${selectClass} w-full`} value={v.semester} onChange={set('semester')}>{Array.from({ length: top }, (_, i) => <option key={i + 1} value={i + 1}>Semester {i + 1}</option>)}</Select></F>
                    {(d.sections || []).length > 0 && <F label="Section" error={err.section}><Select tone="emerald" className={`${selectClass} w-full`} value={v.section} onChange={set('section')}>{d.sections.map((s) => <option key={s}>{s}</option>)}</Select></F>}
                    <F label="Status"><Select tone="emerald" className={`${selectClass} w-full`} value={v.active ? 'active' : 'inactive'} onChange={(e) => setV({ ...v, active: e.target.value === 'active' })}><option value="active">Active</option><option value="inactive">Inactive</option></Select></F>
                </Group>
                <Group title="Additional information">
                    <F label="Guardian name" optional><input className={inputClass} value={v.guardianName} onChange={set('guardianName')} maxLength={100} /></F>
                    <F label="Guardian contact" optional><input type="tel" className={inputClass} value={v.guardianPhone} onChange={set('guardianPhone')} maxLength={20} /></F>
                    <F label="Emergency contact" optional><input className={inputClass} value={v.emergencyContact} onChange={set('emergencyContact')} maxLength={100} placeholder="Name and phone" /></F>
                </Group>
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

// ── Profile: the department's student-details page as it was (pages/Department.jsx StudentDetails, 2026-12-22),
// a page in place of the list, with this module's Academic, Exams & Results, Mentor and Achievements tabs after
// its own in the same look.
function Profile({ dept, id, tab: first, detailFields, onSaved }) {
    const q = useGet(dept, `/students/${id}`);
    const [editing, setEditing] = useState(false);
    const p = q.data;
    const s = p?.student;
    const exportRecord = async () => {
        const blocks = [{ heading: 'Attendance', head: ['Subject', 'Held', 'Present', '%'], body: (p.attendance.subjects || []).map((a) => [`${a.code} ${a.name}`, a.held, a.present, a.percent ?? '—']) }];
        for (const e of p.exams) blocks.push({ heading: `${e.name}${e.sgpa ? ` — SGPA ${e.sgpa}` : ''}`, head: ['Subject', 'Marks', 'Max', 'Grade'], body: e.subjects.map((x) => [`${x.code} ${x.name}`, x.marks ?? 'AB', x.max ?? '', x.grade]) });
        try { await exportPdf({ title: `${s.name} — Academic record`, lines: [`${dept.name} · Register no ${s.rollNo || '—'} · Semester ${s.semester}${s.section ? ` ${s.section}` : ''}`, `Attendance ${p.attendance.percent ?? '—'}%`], blocks, filename: `${s.rollNo || s.name} record` }); } catch { /* closed */ }
    };
    if (q.loading && !p) return <Loading />;
    if (q.error) return <ErrorNote>{q.error}</ErrorNote>;
    const student = { ...s, mentor: p.mentors[0]?.name || '', mentorPhone: p.mentors[0]?.phone || '', attendance: p.attendance.percent };
    return (
        <div className="space-y-4">
            <StudentDetails key={first || 'o'} student={student} fields={p.detailFields || detailFields || []} dept={dept} first={first === 'exams' ? 'exams' : 'overview'} oneTab
                actions={<span className="flex shrink-0 flex-wrap items-center gap-2"><Status value={s.active ? 'active' : 'inactive'} /><button type="button" className={btn.secondary} onClick={exportRecord}><Download size={15} /> Export</button><button type="button" className={btn.primary} onClick={() => setEditing(true)}><Pencil size={15} /> Edit</button></span>}
                extra={[
                    ['academic', 'Academic', <Academic p={p} dept={dept} reload={q.reload} />],
                    ['exams', 'Exams & Results', <Exams exams={p.exams} />],
                    ['mentor', 'Mentor', <Mentor dept={dept} p={p} reload={q.reload} />],
                ]} />
            {editing && <StudentForm dept={dept} student={s} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); q.reload(); onSaved(); }} />}
        </div>
    );
}

// The semester and its subjects — the present one first, any earlier one from the box — then achievements.
function Academic({ p, dept, reload }) {
    const s = p.student;
    const [sem, setSem] = useState(s.semester || 1);
    const subjects = p.enrolment.filter((x) => x.semester === sem);
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600';
    return (
        <div className="space-y-4">
            <Section title={<span className="flex items-center gap-2 whitespace-nowrap">Semester {sem}{sem === s.semester && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">Current</span>}</span>}
                action={(
                    <label className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500">Semester</span>
                        <span className="w-44"><Select tone="emerald" value={sem} onChange={(e) => setSem(Number(e.target.value))} className={`${selectClass} w-full py-1.5`} aria-label="Semester">
                            {Array.from({ length: s.semester || 1 }, (_, i) => s.semester - i).map((n) => <option key={n} value={n}>Semester {n}{n === s.semester ? ' (current)' : ''}</option>)}
                        </Select></span>
                    </label>
                )}>
                {subjects.length ? (
                    <div className="-mx-5 -my-2 overflow-x-auto">
                        <table className="w-full min-w-[32rem] text-sm">
                            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className={`${th} w-14`}>Sl no</th><th className={th}>Code</th><th className={th}>Subject</th><th className={th}>Type</th><th className={`${th} text-right`}>Credits</th></tr></thead>
                            <tbody className="divide-y divide-slate-100">
                                {subjects.map((x, i) => (
                                    <tr key={x._id}>
                                        <td className="px-4 py-3 tabular-nums text-slate-500">{i + 1}</td>
                                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">{x.code || '—'}</td>
                                        <td className="px-4 py-3 font-semibold text-slate-900">{x.name}</td>
                                        <td className="px-4 py-3 capitalize text-slate-600">{x.category === 'lab' ? 'Laboratory' : x.category}</td>
                                        <td className="px-4 py-3 text-right tabular-nums text-slate-700">{x.credits ?? '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className="py-2 text-sm text-slate-500">No subjects in semester {sem}{dept.code ? ` of ${dept.code}` : ''}.</p>}
            </Section>
            <Achievements dept={dept} p={p} reload={reload} />
        </div>
    );
}

function Attendance({ a }) {
    return (
        <div className="space-y-4">
            <Section><Facts rows={[['Overall attendance', a.percent === null ? '—' : `${a.percent}%`], ['Classes held', a.held], ['Present', a.present], ['Absent', a.absent]]} /></Section>
            <Table rowKey={(r) => r._id} pageSize={20} minWidth="36rem" rows={a.subjects} empty={<Muted>No attendance marked yet.</Muted>} columns={[
                { key: 's', label: 'Subject', render: (r) => <span><b className="font-semibold">{r.code}</b> {r.name}</span> },
                { key: 'semester', label: 'Sem', align: 'center' },
                { key: 'held', label: 'Held', align: 'right' }, { key: 'present', label: 'Present', align: 'right' }, { key: 'absent', label: 'Absent', align: 'right' },
                { key: 'percent', label: '%', align: 'right', render: (r) => <span className={`font-semibold tabular-nums ${r.percent !== null && r.percent < 75 ? 'text-rose-600' : 'text-emerald-700'}`}>{r.percent ?? '—'}</span> }
            ]} />
        </div>
    );
}

function Exams({ exams }) {
    if (!exams.length) return <Section><p className="py-2 text-sm text-slate-500">No marks recorded yet.</p></Section>;
    return (
        <div className="space-y-4">
            {exams.map((e) => (
                <Section key={e._id} title={`${e.name} · Sem ${e.semester}`} action={<span className="flex items-center gap-2 text-xs text-slate-500">{e.sgpa ? <b className="text-slate-800">SGPA {e.sgpa}</b> : null}{e.result && <span className={`rounded-full px-2 py-0.5 font-semibold ${e.result === 'Pass' ? 'bg-emerald-50 text-emerald-700' : e.result === 'Pending' ? 'bg-slate-100 text-slate-600' : 'bg-rose-50 text-rose-700'}`}>{e.result}</span>}</span>}>
                    <table className="w-full text-sm"><tbody className="divide-y divide-slate-100">
                        {e.subjects.map((x) => <tr key={x.code + x.name}><td className="py-1.5">{x.code} {x.name}</td><td className="py-1.5 text-right tabular-nums">{x.marks === null ? 'AB' : x.marks}{x.max ? ` / ${x.max}` : ''}</td><td className="w-14 py-1.5 text-right font-semibold">{x.grade || ''}</td></tr>)}
                    </tbody></table>
                </Section>
            ))}
        </div>
    );
}

function Mentor({ dept, p, reload }) {
    const [v, setV] = useState({ date: todayIST(), mentorId: p.mentors[0]?._id || '', notes: '', followUp: '' });
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState('');
    const [del, setDel] = useState(null);
    const save = async () => {
        setError('');
        try { await send(dept, 'post', `/students/${p.student._id}/meetings`, v); setAdding(false); setV({ ...v, notes: '', followUp: '' }); reload(); } catch (e) { setError(e.message); }
    };
    return (
        <div className="space-y-4">
            <Section title="Mentor">
                {p.mentors.length ? p.mentors.map((m) => <Facts key={m._id} rows={[['Mentor', m.name], ['Designation', m.designation], ['Phone', m.phone], ['Email', m.email]]} />) : <Muted>No mentor allocated. Mentors are allocated in Department coordination → Mentors.</Muted>}
            </Section>
            <Section title="Meetings and follow-ups" action={!adding && <button type="button" className={btn.ghost} onClick={() => setAdding(true)}><Plus size={13} /> Record meeting</button>}>
                {adding && (
                    <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                        <F label="Date"><input type="date" max={todayIST()} className={inputClass} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></F>
                        {p.mentors.length > 0 && <F label="Mentor"><Select tone="emerald" className={`${selectClass} w-full`} value={v.mentorId} onChange={(e) => setV({ ...v, mentorId: e.target.value })}>{p.mentors.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</Select></F>}
                        <F label="Discussed" className="sm:col-span-2"><textarea rows={2} className={inputClass} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></F>
                        <F label="Follow-up" optional className="sm:col-span-2"><input className={inputClass} value={v.followUp} onChange={(e) => setV({ ...v, followUp: e.target.value })} /></F>
                        <div className="flex gap-2 sm:col-span-2"><button type="button" className={btn.primary} onClick={save}>Save</button><button type="button" className={btn.secondary} onClick={() => setAdding(false)}>Cancel</button></div>
                        <div className="sm:col-span-2"><Err>{error}</Err></div>
                    </div>
                )}
                {p.meetings.length ? (
                    <ul className="divide-y divide-slate-100">{p.meetings.map((m) => (
                        <li key={m._id} className="flex gap-3 py-2.5 text-sm">
                            <span className="w-24 shrink-0 text-xs font-semibold text-slate-500">{fmtDate(m.date)}</span>
                            <div className="min-w-0 flex-1"><p className="text-slate-800">{m.notes}</p>{m.followUp && <p className="mt-0.5 text-xs text-amber-700">Follow-up: {m.followUp}</p>}<p className="mt-0.5 text-[11px] text-slate-400">{m.mentor || m.by}</p></div>
                            <IconBtn label="Remove" danger onClick={() => setDel(m)}><Trash2 size={14} /></IconBtn>
                        </li>
                    ))}</ul>
                ) : !adding && <Muted>No meetings recorded.</Muted>}
            </Section>
            {del && <Confirm title="Remove this meeting?" danger confirmLabel="Remove" onConfirm={() => send(dept, 'delete', `/students/${p.student._id}/meetings/${del._id}`).then(reload)} onClose={() => setDel(null)}>The meeting of {fmtDate(del.date)} is removed from the record.</Confirm>}
        </div>
    );
}

function Achievements({ dept, p, reload }) {
    const blank = { kind: 'certificate', title: '', date: '', description: '', file: null };
    const [v, setV] = useState(blank);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState('');
    const [del, setDel] = useState(null);
    const save = async () => {
        setError('');
        try { await send(dept, 'post', `/students/${p.student._id}/achievements`, { ...v, fileUrl: v.file?.url || '', fileName: v.file?.name || '' }); setAdding(false); setV(blank); reload(); } catch (e) { setError(e.message); }
    };
    return (
        <Section title="Achievements" action={!adding && <button type="button" className={btn.ghost} onClick={() => setAdding(true)}><Plus size={13} /> Add achievement</button>}>
            {adding && (
                <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                    <F label="Kind"><Select tone="emerald" className={`${selectClass} w-full`} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{ACH_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></F>
                    <F label="Date" optional><input type="date" className={inputClass} value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></F>
                    <F label="Title" className="sm:col-span-2"><input className={inputClass} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} /></F>
                    <F label="Description" optional className="sm:col-span-2"><textarea rows={2} className={inputClass} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></F>
                    <F label="Certificate or document" optional className="sm:col-span-2"><FilePick dept={dept} value={v.file} onChange={(file) => setV({ ...v, file })} /></F>
                    <div className="flex gap-2 sm:col-span-2"><button type="button" className={btn.primary} onClick={save}>Save</button><button type="button" className={btn.secondary} onClick={() => setAdding(false)}>Cancel</button></div>
                    <div className="sm:col-span-2"><Err>{error}</Err></div>
                </div>
            )}
            {p.achievements.length ? (
                <ul className="divide-y divide-slate-100">{p.achievements.map((a) => (
                    <li key={a._id} className="flex items-start gap-3 py-2.5 text-sm">
                        <div className="min-w-0 flex-1">
                            <p className="font-semibold text-slate-800">{a.title} <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">{ACH_KINDS.find((k) => k[0] === a.kind)?.[1]}</span></p>
                            {a.description && <p className="mt-0.5 text-slate-600">{a.description}</p>}
                            <p className="mt-0.5 text-xs text-slate-400">{a.date ? fmtDate(a.date) : ''}{a.fileUrl && <> · <a href={a.fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">{a.fileName || 'Document'}</a></>}</p>
                        </div>
                        <IconBtn label="Remove" danger onClick={() => setDel(a)}><Trash2 size={14} /></IconBtn>
                    </li>
                ))}</ul>
            ) : !adding && <Muted>No achievements recorded.</Muted>}
            {del && <Confirm title={`Remove “${del.title}”?`} danger confirmLabel="Remove" onConfirm={() => send(dept, 'delete', `/students/${p.student._id}/achievements/${del._id}`).then(reload)} onClose={() => setDel(null)}>The achievement is removed from the student’s record.</Confirm>}
        </Section>
    );
}
