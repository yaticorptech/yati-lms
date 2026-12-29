/**
 * Academic management → Teachers / Faculty (HOD, 2026-12-23): the department's teachers (Teacher accounts, with
 * Teacher.faculty for the employment record), their subjects and classes, and leave. Tabs: Faculty, Leave.
 */
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { DetailBlock } from '../pages/Department';
import { Plus, Eye, Pencil, Power, BookOpen, Download, Trash2, Users, Check, X } from 'lucide-react';
import { Shell, DeptGate, SearchBox, Filter, Toolbar, RowActions, IconBtn, Tabs, Drawer, F, Status, Confirm } from '../exams/shared';
import { useDepartment, exportPdf, fmtDate, todayIST, fmtTime } from '../exams/examKit';
import { useGet, send, sortRows, DESIGNATIONS, EMPLOYMENT, LEAVE_KINDS, DAYS, cls, categoryLabel } from './kit';
import { SortHead, Avatar, Facts, Section, FilePick, Err, Muted, Table } from './ui';
import { Card, EmptyState, Loading, ErrorNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';

export default function Faculty({ view = 'faculty' }) {
    const dept = useDepartment();
    const [tab, setTab] = useState(view);
    // A teacher's page is a step in the browser's history, as a student's is: every Back returns to the list.
    const navigate = useNavigate();
    const location = useLocation();
    const viewing = location.state?.faculty || null;
    const open = (id) => navigate(`${location.pathname}${location.search}`, { state: { faculty: { id } } });
    return (
        <DeptGate dept={dept}>{(d) => (viewing ? <FacultyPage key={viewing.id} dept={d} id={viewing.id} /> : (
            <Shell dept={dept}>
                <Tabs label="Faculty" value={tab} onChange={setTab} tabs={[['faculty', 'Faculty'], ['leave', 'Leave']]} />
                {tab === 'faculty' && <List key={d._id} dept={d} onView={open} />}
                {tab === 'leave' && <Leave key={d._id} dept={d} />}
            </Shell>
        ))}</DeptGate>
    );
}

const subjectsText = (t) => t.subjects.map((s) => s.code || s.name).join(', ');
const classesText = (t) => t.classes.map((c) => cls(c.semester, c.section)).join(', ');

function List({ dept, onView }) {
    const q = useGet(dept, '/faculty');
    const [f, setF] = useState({ q: '', designation: '', subject: '', status: '' });
    const [sort, setSort] = useState(['name', 'asc']);
    const [open, setOpen] = useState(null);
    const [ask, setAsk] = useState(null);
    const rows = useMemo(() => q.data?.faculty || [], [q.data]);
    const designations = [...new Set(rows.map((t) => t.designation).filter(Boolean))].sort();
    const subjects = [...new Map(rows.flatMap((t) => t.subjects).map((s) => [s._id, s])).values()].sort((a, b) => String(a.code).localeCompare(String(b.code)));
    const shown = useMemo(() => {
        const t = f.q.trim().toLowerCase();
        return sortRows(rows.filter((x) => (!t || x.name.toLowerCase().includes(t) || x.employeeId.toLowerCase().includes(t))
            && (!f.designation || x.designation === f.designation) && (!f.subject || x.subjects.some((s) => s._id === f.subject))
            && (!f.status || (f.status === 'active') === x.active)), sort);
    }, [rows, f, sort]);
    const head = (label, k) => <SortHead label={label} k={k} sort={sort} onSort={setSort} />;
    const doExport = async (kind) => {
        const h = ['Employee ID', 'Name', 'Designation', 'Department', 'Subjects', 'Classes', 'Email', 'Phone', 'Status'];
        const body = shown.map((t) => [t.employeeId, t.name, t.designation, dept.name, subjectsText(t), classesText(t), t.email, t.phone, t.active ? 'Active' : 'Inactive']);
        try {
            if (kind === 'pdf') await exportPdf({ title: `${dept.name} — Faculty`, lines: [`${shown.length} teachers · ${fmtDate(todayIST())}`], blocks: [{ head: h, body }], filename: `${dept.code || 'Department'} faculty`, landscape: true });
        } catch { /* closed */ }
    };
    const columns = [
        { key: 'p', label: 'Profile', render: (t) => <Avatar src={t.picture} name={t.name} /> },
        { key: 'name', label: head('Name', 'name'), render: (t) => <span className="font-semibold text-slate-900">{t.name}{t.hod && <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">HOD</span>}</span> },
        { key: 'employeeId', label: head('Employee ID', 'employeeId'), render: (t) => t.employeeId || '—' },
        { key: 'designation', label: head('Designation', 'designation'), render: (t) => t.designation || '—' },
        { key: 'd', label: 'Department', render: () => dept.code || dept.name },
        { key: 'email', label: 'Email', render: (t) => <span className="text-slate-600">{t.email}</span> },
        { key: 'phone', label: 'Phone', render: (t) => <span className="tabular-nums text-slate-600">{t.phone || '—'}</span> },
        { key: 'st', label: 'Status', render: (t) => <Status value={t.active ? 'active' : 'inactive'} /> },
        {
            key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (t) => (
                <RowActions>
                    <IconBtn label="View" onClick={() => onView(t._id)}><Eye size={15} /></IconBtn>
                    <IconBtn label="Edit" onClick={() => setOpen({ mode: 'edit', id: t._id })}><Pencil size={15} /></IconBtn>
                    <IconBtn label="Assign subjects & classes" onClick={() => setOpen({ mode: 'assign', id: t._id })}><BookOpen size={15} /></IconBtn>
                    <IconBtn label={t.active ? 'Deactivate' : 'Activate'} danger={t.active} onClick={() => setAsk(t)}><Power size={15} /></IconBtn>
                </RowActions>
            )
        }
    ];
    const teacher = rows.find((t) => t._id === open?.id);
    return (
        <div className="space-y-4">
            <Toolbar active={Object.values(f).some(Boolean)} onClear={() => setF({ q: '', designation: '', subject: '', status: '' })}>
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Name or employee ID" />
                <Filter label="Designation" value={f.designation} onChange={(v) => setF({ ...f, designation: v })}><option value="">All designations</option>{designations.map((x) => <option key={x}>{x}</option>)}</Filter>
                <Filter label="Subject" value={f.subject} onChange={(v) => setF({ ...f, subject: v })}><option value="">All subjects</option>{subjects.map((s) => <option key={s._id} value={s._id}>{s.code} {s.name}</option>)}</Filter>
                <Filter label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} className="sm:w-32"><option value="">All status</option><option value="active">Active</option><option value="inactive">Inactive</option></Filter>
                <div className="flex gap-2 sm:ml-auto">
                    
                    <button type="button" className={btn.secondary} disabled={!shown.length} onClick={() => doExport('pdf')}><Download size={15} /> PDF</button>
                    <button type="button" className={btn.primary} onClick={() => setOpen({ mode: 'add' })}><Plus size={15} /> Add Faculty</button>
                </div>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <Table columns={columns} rows={shown} pageSize={15} minWidth="64rem" onRow={(t) => onView(t._id)}
                    empty={<Card className="p-6"><EmptyState icon={Users} title={rows.length ? 'No teacher matches' : 'No teachers yet'} color="emerald">{rows.length ? 'Change the filters.' : 'Add the department’s first teacher.'}</EmptyState></Card>} />
            )}
            {open?.mode === 'add' && <FacultyForm dept={dept} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {open?.mode === 'edit' && <FacultyForm dept={dept} id={open.id} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {open?.mode === 'assign' && teacher && <Assign dept={dept} teacher={teacher} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {ask && (
                <Confirm title={ask.active ? `Deactivate ${ask.name}?` : `Activate ${ask.name}?`} danger={ask.active} confirmLabel={ask.active ? 'Deactivate' : 'Activate'}
                    onConfirm={() => send(dept, 'put', `/faculty/${ask._id}/status`, { active: !ask.active }).then(q.reload)} onClose={() => setAsk(null)}>
                    {ask.active ? 'They are marked inactive in the department and left out of substitutions. Their account, subjects and records stay.' : 'They are active in the department again.'}
                </Confirm>
            )}
        </div>
    );
}

// ── Add / edit ────────────────────────────────────────────────────────────────
function FacultyForm({ dept, id, onClose, onSaved }) {
    const q = useGet(dept, id ? `/faculty/${id}` : null);
    if (id && !q.data) return <Drawer title="Edit faculty" onClose={onClose}>{q.error ? <ErrorNote>{q.error}</ErrorNote> : <Loading />}</Drawer>;
    return <FacultyFormBody dept={dept} t={q.data?.faculty} onClose={onClose} onSaved={onSaved} />;
}
function FacultyFormBody({ dept, t, onClose, onSaved }) {
    const f = t?.faculty || {};
    const [v, setV] = useState(() => ({
        name: t?.name || '', email: t?.email || '', phone: t?.phone || '', picture: t?.picture ? { url: t.picture, name: 'Photo' } : null,
        dob: f.dob || '', address: f.address || '', employeeId: f.employeeId || '', designation: t?.designation || '', joinedOn: f.joinedOn || '',
        employmentType: f.employmentType || '', active: t ? t.active : true,
        qualifications: f.qualifications?.length ? f.qualifications.map((x) => ({ ...x, year: x.year || '' })) : [{ qualification: '', specialization: '', institution: '', year: '' }],
        experienceYears: f.experienceYears ?? '', previousInstitution: f.previousInstitution || '', specializations: f.specializations || '', certifications: (f.certifications || []).join(', ')
    }));
    const [err, setErr] = useState({});
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setV({ ...v, [k]: e?.target ? e.target.value : e });
    const setQ = (i, k, x) => setV({ ...v, qualifications: v.qualifications.map((q, j) => (j === i ? { ...q, [k]: x } : q)) });
    const save = async () => {
        const e = {};
        if (v.name.trim().length < 2) e.name = 'Enter the full name.';
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'Enter a valid email.';
        if (v.phone.replace(/\D/g, '').length < 10) e.phone = 'Enter a 10-digit phone number.';
        if (!v.employeeId.trim()) e.employeeId = 'Enter the employee ID.';
        if (!v.designation.trim()) e.designation = 'Choose the designation.';
        setErr(e);
        if (Object.keys(e).length) return;
        setBusy(true);
        try {
            await send(dept, t ? 'put' : 'post', t ? `/faculty/${t._id}` : '/faculty', { ...v, picture: v.picture?.url || '', qualifications: v.qualifications.filter((q) => q.qualification.trim()) });
            if (t && v.active !== t.active) await send(dept, 'put', `/faculty/${t._id}/status`, { active: v.active });
            onSaved();
        } catch (x) { setErr({ [x.field || 'form']: x.message, form: x.message }); setBusy(false); }
    };
    return (
        <Drawer title={t ? `Edit ${t.name}` : 'Add Faculty'} onClose={onClose} wide
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : t ? 'Save changes' : 'Add faculty'}</button></>}>
            <div className="space-y-5">
                <Err>{err.form}</Err>
                <Group title="Personal information">
                    <F label="Full name" error={err.name}><input className={inputClass} value={v.name} onChange={set('name')} maxLength={80} /></F>
                    <F label="Profile photo" optional><FilePick dept={dept} kind="photo" accept="image/png,image/jpeg,image/webp" value={v.picture} onChange={set('picture')} label="Upload photo" /></F>
                    <F label="Date of birth" optional error={err.dob}><input type="date" max={todayIST()} className={inputClass} value={v.dob} onChange={set('dob')} /></F>
                    <F label="Email" error={err.email}><input type="email" className={inputClass} value={v.email} onChange={set('email')} /></F>
                    <F label="Phone" error={err.phone}><input type="tel" className={inputClass} value={v.phone} onChange={set('phone')} /></F>
                    <F label="Address" optional className="sm:col-span-2"><textarea rows={2} className={inputClass} value={v.address} onChange={set('address')} maxLength={400} /></F>
                </Group>
                <Group title="Employment information">
                    <F label="Employee ID" error={err.employeeId}><input className={inputClass} value={v.employeeId} onChange={set('employeeId')} maxLength={40} /></F>
                    <F label="Designation" error={err.designation}><input list="acad-designations" className={inputClass} value={v.designation} onChange={set('designation')} maxLength={100} /><datalist id="acad-designations">{DESIGNATIONS.map((x) => <option key={x} value={x} />)}</datalist></F>
                    <F label="Department"><input className={`${inputClass} bg-slate-50`} value={dept.name} readOnly /></F>
                    <F label="Joining date" optional error={err.joinedOn}><input type="date" className={inputClass} value={v.joinedOn} onChange={set('joinedOn')} /></F>
                    <F label="Employment type" optional><Select tone="emerald" className={`${selectClass} w-full`} value={v.employmentType} onChange={set('employmentType')}><option value="">Choose</option>{EMPLOYMENT.map((x) => <option key={x}>{x}</option>)}</Select></F>
                    <F label="Status"><Select tone="emerald" className={`${selectClass} w-full`} value={v.active ? 'active' : 'inactive'} onChange={(e) => setV({ ...v, active: e.target.value === 'active' })}><option value="active">Active</option><option value="inactive">Inactive</option></Select></F>
                </Group>
                <fieldset className="rounded-xl border border-slate-200 p-4">
                    <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-emerald-700">Qualifications</legend>
                    <div className="space-y-3">
                        {v.qualifications.map((q, i) => (
                            <div key={i} className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_1fr_6rem_auto] sm:items-end">
                                <F label="Qualification"><input className={inputClass} value={q.qualification} onChange={(e) => setQ(i, 'qualification', e.target.value)} placeholder="M.Sc., Ph.D." /></F>
                                <F label="Specialization"><input className={inputClass} value={q.specialization} onChange={(e) => setQ(i, 'specialization', e.target.value)} /></F>
                                <F label="Institution"><input className={inputClass} value={q.institution} onChange={(e) => setQ(i, 'institution', e.target.value)} /></F>
                                <F label="Year"><input type="number" className={inputClass} value={q.year} onChange={(e) => setQ(i, 'year', e.target.value)} min={1950} max={2100} /></F>
                                <IconBtn label="Remove" danger disabled={v.qualifications.length === 1} onClick={() => setV({ ...v, qualifications: v.qualifications.filter((_, j) => j !== i) })}><Trash2 size={15} /></IconBtn>
                            </div>
                        ))}
                        <button type="button" className={btn.ghost} onClick={() => setV({ ...v, qualifications: [...v.qualifications, { qualification: '', specialization: '', institution: '', year: '' }] })}><Plus size={13} /> Add qualification</button>
                    </div>
                </fieldset>
                <Group title="Professional information">
                    <F label="Teaching experience (years)" optional error={err.experienceYears}><input type="number" min={0} max={60} className={inputClass} value={v.experienceYears} onChange={set('experienceYears')} /></F>
                    <F label="Previous institution" optional><input className={inputClass} value={v.previousInstitution} onChange={set('previousInstitution')} /></F>
                    <F label="Area of specialization" optional className="sm:col-span-2"><input className={inputClass} value={v.specializations} onChange={set('specializations')} /></F>
                    <F label="Certifications" optional hint="Separate with commas." className="sm:col-span-2"><input className={inputClass} value={v.certifications} onChange={set('certifications')} /></F>
                </Group>
                {!t && <p className="text-xs text-slate-500">The teacher signs up as Teacher with this mobile number and sets their password.</p>}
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

// ── Assign subjects and classes ─────────────────────────────────────────────────
export function Assign({ dept, teacher, onClose, onSaved }) {
    const q = useGet(dept, '/subjects');
    const subjects = (q.data?.subjects || []).filter((s) => s.active);
    const sections = q.data?.department?.sections || dept.sections || [];
    const [pick, setPick] = useState(() => Object.fromEntries(teacher.subjects.map((s) => [s._id, s.sections || []])));
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const toggle = (id) => setPick((p) => { const n = { ...p }; if (n[id]) delete n[id]; else n[id] = []; return n; });
    const toggleSec = (id, sec) => setPick((p) => ({ ...p, [id]: p[id].includes(sec) ? p[id].filter((x) => x !== sec) : [...p[id], sec] }));
    const save = async () => {
        setBusy(true); setError('');
        try { await send(dept, 'put', `/faculty/${teacher._id}/subjects`, { subjectIds: Object.keys(pick), sections: pick }); onSaved(); } catch (e) { setError(e.message); setBusy(false); }
    };
    const bySem = [...new Set(subjects.map((s) => s.semester))].sort((a, b) => a - b);
    return (
        <Drawer title={`Subjects & classes — ${teacher.name}`} onClose={onClose} wide
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy || !q.data} onClick={save}>{busy ? 'Saving…' : 'Save allocation'}</button></>}>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <div className="space-y-4">
                    <Err>{error}</Err>
                    {sections.length > 0 && <p className="text-xs text-slate-500">Pick the sections the teacher takes; none picked means every section.</p>}
                    {bySem.map((sem) => (
                        <Section key={sem} title={`Semester ${sem}`}>
                            <ul className="divide-y divide-slate-100">
                                {subjects.filter((s) => s.semester === sem).map((s) => {
                                    const on = Boolean(pick[s._id]);
                                    const others = s.allocations.filter((a) => a.teacherId !== teacher._id);
                                    return (
                                        <li key={s._id} className="flex flex-wrap items-center gap-3 py-2">
                                            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm">
                                                <input type="checkbox" checked={on} onChange={() => toggle(s._id)} className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
                                                <span className="min-w-0"><b className="font-semibold text-slate-800">{s.code}</b> {s.name} <span className="text-xs text-slate-400">· {categoryLabel(s.category)}</span>
                                                    {others.length > 0 && <span className="block text-xs text-slate-400">Also: {others.map((a) => `${a.name}${a.sections.length ? ` (${a.sections.join(', ')})` : ''}`).join(', ')}</span>}</span>
                                            </label>
                                            {on && sections.length > 0 && (
                                                <span className="flex gap-1">{sections.map((sec) => (
                                                    <button key={sec} type="button" onClick={() => toggleSec(s._id, sec)} className={`rounded-md px-2 py-1 text-xs font-semibold ring-1 ${pick[s._id].includes(sec) ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50'}`}>{sec}</button>
                                                ))}</span>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </Section>
                    ))}
                    {!subjects.length && <Muted>The department has no active subjects yet.</Muted>}
                </div>
            )}
        </Drawer>
    );
}

// ── The class timetables a teacher teaches in, as the department's Timetable draws them (2026-12-23): a card a
// semester — days down the side with a row a section, periods across with their times, breaks as a tall strip —
// read-only, every period of the class shown and the teacher's own filled in green.
const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday']];
const BREAK_NAME = { lunch: 'Lunch break', interval: 'Short break' };
// Each subject in its own dark ink, as on the department's Timetable (pages/Department.jsx TINTS).
const INKS = ['text-[#d9a400]', 'text-[#ff0000]', 'text-purple-900', 'text-[#0ea5e9]', 'text-[#000080]', 'text-green-900', 'text-orange-900', 'text-teal-800', 'text-pink-900', 'text-indigo-900'];
function TeacherGrids({ grids, dept }) {
    if (!grids.length) return <Card><p className="py-2 text-center text-sm text-slate-500">No periods in the class timetables.</p></Card>;
    const sems = [...new Set(grids.map((g) => g.semester))].sort((a, b) => a - b);
    const side = 'border-r border-slate-800 px-3 py-2 text-left text-xs font-extrabold uppercase tracking-wider text-slate-900';
    return sems.map((sem) => {
        const classes = grids.filter((g) => g.semester === sem);
        const periods = classes[0].periods;
        const at = (g, d, p) => g.slots.find((x) => x.day === d && x.p === p);
        // A break column: a break in that period on every day of every section.
        const strip = periods.map((x) => {
            const b = at(classes[0], 1, x.n)?.brk;
            return b && classes.every((g) => WEEK.every(([d]) => at(g, d, x.n)?.brk === b)) ? (BREAK_NAME[b] || 'Break') : '';
        });
        let k = 0;
        const num = strip.map((v) => (v ? 0 : ++k));
        const mine = classes.reduce((n, g) => n + g.slots.filter((x) => x.mine).length, 0);
        const codes = [...new Set(classes.flatMap((g) => g.slots.filter((x) => x.code).map((x) => x.code)))].sort();
        const inkOf = (code) => INKS[Math.max(0, codes.indexOf(code)) % INKS.length];
        return (
            <Card key={sem} className="overflow-hidden !p-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
                    <span className="text-slate-600"><b className="text-slate-900">Semester {sem}</b>{classes.some((g) => g.section) ? ` · Section ${classes.map((g) => g.section).join(', ')}` : ''} · {mine} of their period{mine === 1 ? '' : 's'} a week</span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"><span className="h-3 w-5 rounded-sm bg-yellow-200 ring-1 ring-yellow-400" aria-hidden="true" /> Their subjects</span>
                </div>
                <div className="relative overflow-x-auto overscroll-x-contain">
                    <table className="w-full border-collapse border-t border-slate-800 text-sm" style={{ minWidth: `${250 + strip.reduce((t, v) => t + (v ? 40 : 130), 0)}px` }}>
                        <thead>
                            <tr className="bg-slate-50">
                                <th scope="row" colSpan={2} className={`${side} border-b`}>Period</th>
                                {periods.map((x, i) => <th key={x.n} scope="col" className={`border-b border-l border-slate-800 text-center ${strip[i] ? 'w-10 bg-white' : 'px-2 py-2 text-lg font-black text-black'}`}>{strip[i] ? '' : num[i]}</th>)}
                            </tr>
                            <tr>
                                <th scope="col" className={`${side} w-32 border-b-2 bg-white align-bottom`}><span className="block">Time</span><span className="mt-2 block border-t border-slate-800 pt-2">Day</span></th>
                                <th scope="col" className={`${side} w-24 border-b-2 bg-white align-bottom`}>Class</th>
                                {periods.map((x, i) => <th key={x.n} className={`border-b-2 border-l border-slate-800 bg-white px-2 py-2 text-center text-xs font-bold text-slate-900 ${strip[i] ? 'w-10' : ''}`}>{strip[i] ? '' : x.start ? `${fmtTime(x.start)} – ${fmtTime(x.end)}` : '—'}</th>)}
                            </tr>
                        </thead>
                        <tbody>{WEEK.map(([d, long]) => classes.map((g, ci) => {
                            const last = ci === classes.length - 1;
                            return (
                                <tr key={`${d}-${g.section}`}>
                                    {ci === 0 && <th scope="rowgroup" rowSpan={classes.length} className="border-b-2 border-r border-slate-800 bg-white px-3 py-2 text-left font-extrabold uppercase text-slate-900">{long}</th>}
                                    <th scope="row" className={`whitespace-nowrap border-r border-slate-800 bg-white px-3 py-2 text-left text-xs font-extrabold text-slate-900 ${last ? 'border-b-2' : 'border-b'}`}>{dept.code || dept.name} {cls(sem, g.section).replace('Sem ', 'SEM ')}</th>
                                    {periods.map((x, i) => {
                                        if (strip[i]) return d !== 1 || ci ? null : (
                                            <td key={x.n} rowSpan={WEEK.length * classes.length} className="w-10 border-b-2 border-l border-r border-slate-800 bg-white p-0 text-center align-middle">
                                                <span className="inline-flex flex-col items-center py-2 text-sm font-extrabold leading-tight text-[#ff0000]" title={`${strip[i]}: ${fmtTime(x.start)} – ${fmtTime(x.end)}`}>{strip[i].toUpperCase().split('').map((ch, j) => <span key={j} aria-hidden="true">{ch === ' ' ? '\u00a0' : ch}</span>)}</span>
                                            </td>
                                        );
                                        const v = at(g, d, x.n);
                                        const filled = v && !v.brk && v.code;
                                        return (
                                            <td key={x.n} className={`border-l border-slate-800 p-2 text-center align-middle ${last ? 'border-b-2' : 'border-b'} ${v?.mine ? 'bg-yellow-100' : 'bg-white'}`}
                                                title={filled ? `${v.code} ${v.name}${v.room ? ` · ${v.room}` : ''}${v.mine ? ' · their subject' : ''}` : undefined}>
                                                {v?.brk ? <span className="text-xs font-bold text-[#ff0000]">{BREAK_NAME[v.brk] || 'Break'}</span>
                                                    : filled ? <><span className={`block text-[13px] tracking-wide ${inkOf(v.code)} ${v.mine ? 'font-black' : 'font-bold'}`}>{v.name}</span><span className="block text-[10px] font-semibold text-slate-500">{v.code}{v.room ? ` · ${v.room}` : ''}</span></>
                                                        : <span className="text-slate-300">—</span>}
                                            </td>
                                        );
                                    })}
                                </tr>
                            );
                        }))}</tbody>
                    </table>
                </div>
            </Card>
        );
    });
}

// ── A teacher's page: the department's details look (pages/Department.jsx) — photo and name over a row of figures,
// green pill tabs, then headed cards with their details two a row.
function FacultyPage({ dept, id }) {
    const q = useGet(dept, `/faculty/${id}`);
    const [tab, setTab] = useState('overview');
    const [open, setOpen] = useState(null);   // 'edit' | 'assign'
    const p = q.data;
    if (q.loading && !p) return <Loading />;
    if (q.error) return <ErrorNote>{q.error}</ErrorNote>;
    const t = p.faculty;
    const f = t.faculty || {};
    const stat = 'rounded-xl border border-slate-200 px-4 py-2.5';
    const statLabel = 'block text-[11px] font-semibold uppercase tracking-wider text-emerald-700';
    const value = 'mt-1 block truncate text-sm font-bold text-slate-900';
    const th = 'whitespace-nowrap px-4 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-slate-600';
    const td = 'whitespace-nowrap px-4 py-3 text-slate-700';
    const TABS = [['overview', 'Overview'], ['subjects', 'Subjects'], ['timetable', 'Timetable'], ['leave', 'Attendance & leave'], ['research', 'Research'], ['achievements', 'Achievements']];
    const table = (head, rows, empty) => (rows.length ? (
        <Card className="overflow-hidden !p-0"><div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse text-sm">
            <thead className="border-b border-slate-200 bg-slate-50"><tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{rows}</tbody>
        </table></div></Card>
    ) : <Card><p className="py-2 text-center text-sm text-slate-500">{empty}</p></Card>);
    return (
        <div className="space-y-4">
            <Card className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                    <Avatar src={t.picture} name={t.name} size="h-16 w-16 text-xl" />
                    <h2 className="flex min-w-0 flex-1 items-center gap-2 text-xl font-bold text-slate-900"><span className="truncate">{t.name}</span>{t.hod && <span className="shrink-0 rounded-md bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">HOD</span>}</h2>
                    <span className="flex shrink-0 flex-wrap items-center gap-2">
                        <Status value={t.active ? 'active' : 'inactive'} />
                        <button type="button" className={btn.secondary} onClick={() => setOpen('assign')}><BookOpen size={15} /> Assign subjects</button>
                        <button type="button" className={btn.primary} onClick={() => setOpen('edit')}><Pencil size={15} /> Edit</button>
                    </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    <div className={stat}><span className={statLabel}>Employee ID</span><span className={`${value} font-mono`}>{f.employeeId || '—'}</span></div>
                    <div className={stat}><span className={statLabel}>Designation</span><span className={value}>{t.designation || '—'}</span></div>
                    <div className={stat}><span className={statLabel}>Department</span><span className={value}>{dept.code || dept.name}</span></div>
                    <div className={stat}><span className={statLabel}>Subjects</span><span className={value}>{t.subjects.length}</span></div>
                    <div className={`${stat} col-span-2 sm:col-span-1`}><span className={statLabel}>Classes</span><span className={value}>{t.classes.length}</span></div>
                </div>
            </Card>
            <div role="tablist" aria-label="Teacher details" className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
                {TABS.map(([k, name]) => (
                    <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                        className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === k ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{name}</button>
                ))}
            </div>
            {tab === 'overview' && (
                <>
                    <DetailBlock three title="Contact" rows={[['Phone number', t.phone], ['Email', t.email], ['Date of birth', f.dob ? fmtDate(f.dob) : ''], ['Address', f.address]]} />
                    <DetailBlock three title="Employment" rows={[['Employee ID', f.employeeId], ['Designation', t.designation], ['Department', dept.name], ['Joined on', f.joinedOn ? fmtDate(f.joinedOn) : ''], ['Employment type', f.employmentType], ['Account', t.accountPending ? 'Not signed up yet' : 'Active'], ['Mentees', String(t.mentees ?? 0)]]} />
                    <DetailBlock three title="Experience" rows={[['Teaching experience', f.experienceYears !== null && f.experienceYears !== undefined ? `${f.experienceYears} years` : ''], ['Previous institution', f.previousInstitution], ['Specialization', f.specializations], ['Certifications', (f.certifications || []).join(', ')]]} />
                    {table(['Sl no', 'Qualification', 'Specialization', 'Institution', 'Year'], (f.qualifications || []).map((x, i) => (
                        <tr key={i}><td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td><td className={`${td} font-semibold text-slate-900`}>{x.qualification}</td><td className={td}>{x.specialization || '—'}</td><td className={td}>{x.institution || '—'}</td><td className={td}>{x.year || '—'}</td></tr>
                    )), 'No qualifications recorded.')}
                </>
            )}
            {tab === 'subjects' && (
                <>
                    {/* Semester by semester (2026-12-23): a card each, in order. */}
                    {t.subjects.length ? [...new Set(t.subjects.map((x) => x.semester))].sort((a, b) => a - b).map((sem) => {
                        const list = t.subjects.filter((x) => x.semester === sem).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
                        return (
                            <Card key={sem} className="overflow-hidden !p-0">
                                <p className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5 text-sm"><b className="text-slate-900">Semester {sem}</b><span className="text-slate-500">{list.length} subject{list.length === 1 ? '' : 's'}</span></p>
                                <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse text-sm">
                                    <thead className="border-b border-slate-200 bg-slate-50"><tr>{['Sl no', 'Code', 'Subject', 'Type', 'Sections', 'Role'].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
                                    <tbody className="divide-y divide-slate-100">{list.map((x, i) => (
                                        <tr key={x._id}><td className={`${td} w-16 tabular-nums text-slate-500`}>{i + 1}</td><td className={`${td} font-mono text-xs`}>{x.code || ''}</td><td className={`${td} font-semibold text-slate-900`}>{x.name}</td><td className={td}>{categoryLabel(x.category)}</td><td className={td}>{x.sections.length ? x.sections.join(', ') : 'All'}</td><td className={td}>{x.role}</td></tr>
                                    ))}</tbody>
                                </table></div>
                            </Card>
                        );
                    }) : <Card><p className="py-2 text-center text-sm text-slate-500">No subjects allocated yet. Use Assign subjects.</p></Card>}
                </>
            )}
            {tab === 'timetable' && <TeacherGrids grids={p.grids || []} dept={dept} />}
            {tab === 'leave' && (
                <>
                    <DetailBlock title="Leave" rows={[['Approved leave days', String(p.leave.approvedDays)], ['Pending requests', String(p.leave.pending)]]} />
                    {table(['From', 'To', 'Kind', 'Reason', 'Status'], p.leave.rows.map((l) => (
                        <tr key={l._id}><td className={td}>{fmtDate(l.from)}</td><td className={td}>{fmtDate(l.to)}</td><td className={td}>{LEAVE_KINDS.find((k) => k[0] === l.kind)?.[1]}</td><td className="px-4 py-3 text-slate-600">{l.reason || '—'}</td><td className={td}><Status value={l.status} /></td></tr>
                    )), 'No leave recorded.')}
                </>
            )}
            {tab === 'research' && (
                <>
                    {table(['Sl no', 'Publication', 'Type', 'Venue', 'Year', 'Status'], p.publications.map((x, i) => (
                        <tr key={x._id}><td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td><td className="px-4 py-3 font-semibold text-slate-900">{x.title}</td><td className={td}>{x.type || '—'}</td><td className={td}>{x.venue || '—'}</td><td className={td}>{x.year || '—'}</td><td className={td}>{x.status || '—'}</td></tr>
                    )), 'No publications on the teacher’s research profile.')}
                    {table(['Sl no', 'Research project', 'Field'], p.projects.map((x, i) => (
                        <tr key={x._id}><td className={`${td} tabular-nums text-slate-500`}>{i + 1}</td><td className="px-4 py-3 font-semibold text-slate-900">{x.title}</td><td className={td}>{x.field || '—'}</td></tr>
                    )), 'No research projects.')}
                </>
            )}
            {tab === 'achievements' && <Card><FacultyAchievements dept={dept} t={t} reload={q.reload} /></Card>}
            {open === 'edit' && <FacultyForm dept={dept} id={t._id} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
            {open === 'assign' && <Assign dept={dept} teacher={t} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
        </div>
    );
}

function FacultyAchievements({ dept, t, reload }) {
    const blank = { title: '', kind: 'Award', year: '', note: '', file: null };
    const [v, setV] = useState(blank);
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState('');
    const [del, setDel] = useState(null);
    const list = t.faculty?.achievements || [];
    const save = async () => {
        setError('');
        try { await send(dept, 'post', `/faculty/${t._id}/achievements`, { ...v, fileUrl: v.file?.url || '' }); setAdding(false); setV(blank); reload(); } catch (e) { setError(e.message); }
    };
    return (
        <Section title="Achievements" action={!adding && <button type="button" className={btn.ghost} onClick={() => setAdding(true)}><Plus size={13} /> Add achievement</button>}>
            {adding && (
                <div className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
                    <F label="Title" className="sm:col-span-2"><input className={inputClass} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></F>
                    <F label="Kind"><Select tone="emerald" className={`${selectClass} w-full`} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{['Award', 'Certification', 'Recognition', 'Patent', 'Grant', 'Other'].map((x) => <option key={x}>{x}</option>)}</Select></F>
                    <F label="Year" optional><input type="number" min={1950} max={2100} className={inputClass} value={v.year} onChange={(e) => setV({ ...v, year: e.target.value })} /></F>
                    <F label="Note" optional className="sm:col-span-2"><input className={inputClass} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></F>
                    <F label="Document" optional className="sm:col-span-2"><FilePick dept={dept} value={v.file} onChange={(file) => setV({ ...v, file })} /></F>
                    <div className="flex gap-2 sm:col-span-2"><button type="button" className={btn.primary} onClick={save}>Save</button><button type="button" className={btn.secondary} onClick={() => setAdding(false)}>Cancel</button></div>
                    <div className="sm:col-span-2"><Err>{error}</Err></div>
                </div>
            )}
            {list.length ? <ul className="divide-y divide-slate-100">{list.map((a) => (
                <li key={a._id} className="flex items-start gap-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1"><p className="font-semibold text-slate-800">{a.title}</p><p className="text-xs text-slate-500">{[a.kind, a.year, a.note].filter(Boolean).join(' · ')}{a.fileUrl && <> · <a href={a.fileUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">Document</a></>}</p></div>
                    <IconBtn label="Remove" danger onClick={() => setDel(a)}><Trash2 size={14} /></IconBtn>
                </li>
            ))}</ul> : !adding && <Muted>No achievements recorded.</Muted>}
            {del && <Confirm title={`Remove “${del.title}”?`} danger confirmLabel="Remove" onConfirm={() => send(dept, 'delete', `/faculty/${t._id}/achievements/${del._id}`).then(reload)} onClose={() => setDel(null)}>It is removed from the teacher’s record.</Confirm>}
        </Section>
    );
}

// ── Leave ─────────────────────────────────────────────────────────────────────
function Leave({ dept }) {
    const q = useGet(dept, '/leaves');
    const people = useGet(dept, '/meta');
    const [status, setStatus] = useState('pending');
    const [act, setAct] = useState(null);
    const [adding, setAdding] = useState(false);
    const rows = (q.data?.leaves || []).filter((l) => !status || l.status === status);
    return (
        <div className="space-y-4">
            <Toolbar>
                <Filter label="Status" value={status} onChange={setStatus}><option value="">All requests</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Withdrawn</option></Filter>
                <button type="button" className={`${btn.primary} sm:ml-auto`} onClick={() => setAdding(true)}><Plus size={15} /> Record leave</button>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <Table rows={rows} pageSize={15} minWidth="56rem" empty={<Muted>No leave requests{status ? ` ${status === 'cancelled' ? 'withdrawn' : status}` : ''}.</Muted>} columns={[
                    { key: 'teacher', label: 'Faculty', render: (l) => <span className="font-semibold text-slate-900">{l.teacher}</span> },
                    { key: 'from', label: 'From', render: (l) => fmtDate(l.from) }, { key: 'to', label: 'To', render: (l) => fmtDate(l.to) },
                    { key: 'days', label: 'Days', align: 'center' },
                    { key: 'kind', label: 'Kind', render: (l) => LEAVE_KINDS.find((k) => k[0] === l.kind)?.[1] },
                    { key: 'reason', label: 'Reason', render: (l) => <span className="line-clamp-2 max-w-[16rem] text-slate-600">{l.reason || '—'}</span> },
                    { key: 'status', label: 'Status', render: (l) => <span title={l.note || ''}><Status value={l.status} /></span> },
                    { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (l) => l.status === 'pending' && <RowActions><IconBtn label="Approve" onClick={() => setAct({ l, status: 'approved' })}><Check size={15} /></IconBtn><IconBtn label="Reject" danger onClick={() => setAct({ l, status: 'rejected' })}><X size={15} /></IconBtn></RowActions> }
                ]} />
            )}
            {act && (
                <Confirm title={`${act.status === 'approved' ? 'Approve' : 'Reject'} ${act.l.teacher}’s leave?`} danger={act.status === 'rejected'} confirmLabel={act.status === 'approved' ? 'Approve' : 'Reject'} comment={act.status === 'rejected' ? 'required' : 'optional'}
                    onConfirm={(note) => send(dept, 'put', `/leaves/${act.l._id}`, { status: act.status, note }).then(q.reload)} onClose={() => setAct(null)}>
                    {fmtDate(act.l.from)} to {fmtDate(act.l.to)} ({act.l.days} day{act.l.days === 1 ? '' : 's'}). The teacher is notified.
                </Confirm>
            )}
            {adding && <RecordLeave dept={dept} teachers={people.data?.teachers || []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); q.reload(); }} />}
        </div>
    );
}
function RecordLeave({ dept, teachers, onClose, onSaved }) {
    const [v, setV] = useState({ teacherId: teachers[0]?._id || '', from: todayIST(), to: todayIST(), kind: 'casual', reason: '' });
    const [error, setError] = useState('');
    const save = async () => {
        setError('');
        if (!v.teacherId) { setError('Choose the teacher.'); return; }
        try { await send(dept, 'post', `/faculty/${v.teacherId}/leaves`, v); onSaved(); } catch (e) { setError(e.message); }
    };
    return (
        <Drawer title="Record leave" onClose={onClose} footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} onClick={save}>Save</button></>}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Err>{error}</Err>
                <F label="Faculty" className="sm:col-span-2"><Select tone="emerald" className={`${selectClass} w-full`} value={v.teacherId} onChange={(e) => setV({ ...v, teacherId: e.target.value })}>{teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</Select></F>
                <F label="From"><input type="date" className={inputClass} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></F>
                <F label="To"><input type="date" min={v.from} className={inputClass} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></F>
                <F label="Kind"><Select tone="emerald" className={`${selectClass} w-full`} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{LEAVE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></F>
                <F label="Reason" optional className="sm:col-span-2"><textarea rows={2} className={inputClass} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></F>
            </div>
        </Drawer>
    );
}
