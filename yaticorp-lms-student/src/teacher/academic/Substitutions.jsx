/**
 * Academic management → Substitutions (HOD, 2026-12-23). Cover for an absent teacher, kept apart from the class
 * timetable (which never changes): pick the date and the teacher, see their classes that day, choose who is free
 * — the timetable, other substitutions and approved leave are checked — and the teachers are notified.
 */
import { useMemo, useState } from 'react';
import { Plus, Pencil, Ban, Repeat2, AlertTriangle } from 'lucide-react';
import { Shell, DeptGate, SearchBox, Filter, Toolbar, RowActions, IconBtn, Drawer, F, Status, Confirm } from '../exams/shared';
import { useDepartment, fmtDate, fmtTime, todayIST } from '../exams/examKit';
import { useGet, send, sortRows, cls } from './kit';
import { SortHead, Err, Muted, Table } from './ui';
import { Card, EmptyState, Loading, ErrorNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';

export default function Substitutions() {
    const dept = useDepartment();
    return <DeptGate dept={dept}>{(d) => <List key={d._id} dept={d} hook={dept} />}</DeptGate>;
}

function List({ dept, hook }) {
    const [day, setDay] = useState('');
    const q = useGet(dept, '/substitutions', day ? { from: day, to: day } : {});
    const meta = useGet(dept, '/meta');
    const [f, setF] = useState({ q: '', status: '' });
    const [sort, setSort] = useState(['date', 'desc']);
    const [adding, setAdding] = useState(false);
    const [edit, setEdit] = useState(null);
    const [cancel, setCancel] = useState(null);
    const rows = useMemo(() => q.data?.rows || [], [q.data]);
    const shown = useMemo(() => {
        const t = f.q.trim().toLowerCase();
        return sortRows(rows.filter((x) => (!t || x.absent.toLowerCase().includes(t) || x.replacement.toLowerCase().includes(t) || `${x.code} ${x.subject}`.toLowerCase().includes(t)) && (!f.status || x.status === f.status)), sort);
    }, [rows, f, sort]);
    const head = (label, k) => <SortHead label={label} k={k} sort={sort} onSort={setSort} />;
    // One card per semester; within it by date, then period.
    const bySem = [...new Set(shown.map((x) => x.semester))].sort((a, b) => a - b)
        .map((sem) => [sem, shown.filter((x) => x.semester === sem).sort((a, b) => a.date.localeCompare(b.date) || a.period - b.period || String(a.section).localeCompare(String(b.section)))]);
    const today = todayIST();
    return (
        <Shell dept={hook}>
            <Toolbar active={Boolean(f.q || f.status || day)} onClear={() => { setF({ q: '', status: '' }); setDay(''); }}>
                <SearchBox value={f.q} onChange={(v) => setF({ ...f, q: v })} placeholder="Faculty or subject" />
                <input type="date" aria-label="Date" className={`${inputClass} sm:w-44`} value={day} onChange={(e) => setDay(e.target.value)} />
                <Filter label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} className="sm:w-36"><option value="">All status</option><option value="pending">Pending</option><option value="assigned">Assigned</option><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled</option></Filter>
                <div className="flex gap-2 sm:ml-auto">
                    <button type="button" className={btn.primary} onClick={() => setAdding(true)}><Plus size={15} /> Add Substitution</button>
                </div>
            </Toolbar>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                !bySem.length ? <Card className="p-6"><EmptyState icon={Repeat2} title={rows.length ? 'No substitution matches' : 'No substitutions yet'} color="emerald">{rows.length ? 'Change the filters.' : 'When a teacher is absent, cover their classes here.'}</EmptyState></Card> : bySem.map(([sem, list]) => (
                    <section key={sem} className="space-y-2">
                        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-800">Semester {sem}<span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">{list.length} class{list.length === 1 ? '' : 'es'}</span></h3>
                <Table rows={list} pageSize={50} minWidth="70rem" columns={[
                    { key: 'date', label: head('Date', 'date'), render: (x) => <span className="whitespace-nowrap font-medium text-slate-800">{fmtDate(x.date)}</span> },
                    { key: 'absent', label: head('Absent faculty', 'absent'), render: (x) => <span className="font-semibold text-slate-900">{x.absent}</span> },
                    { key: 'subject', label: 'Subject', render: (x) => <span><b className="font-semibold">{x.code}</b> {x.subject}</span> },
                    { key: 'course', label: 'Course', render: () => dept.code || dept.name },
                    { key: 'section', label: 'Sec', align: 'center', render: (x) => x.section || '—' },
                    { key: 'period', label: head('Period', 'period'), align: 'center' },
                    { key: 'time', label: 'Time', render: (x) => <span className="whitespace-nowrap">{x.start ? `${fmtTime(x.start)}–${fmtTime(x.end)}` : '—'}</span> },
                    { key: 'room', label: 'Room', render: (x) => x.room || '—' },
                    { key: 'replacement', label: head('Replacement', 'replacement'), render: (x) => x.replacement || <span className="text-xs font-semibold text-amber-700">Not assigned</span> },
                    { key: 'status', label: 'Status', render: (x) => <Status value={x.status} /> },
                    { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (x) => x.status !== 'cancelled' && x.date >= today && (
                        <RowActions>
                            <IconBtn label="Change replacement" onClick={() => setEdit(x)}><Pencil size={15} /></IconBtn>
                            <IconBtn label="Cancel" danger onClick={() => setCancel(x)}><Ban size={15} /></IconBtn>
                        </RowActions>
                    ) }
                ]} />
                    </section>
                ))
            )}
            {adding && <NewSub dept={dept} teachers={meta.data?.teachers || []} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); q.reload(); }} />}
            {edit && <ChangeSub dept={dept} x={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); q.reload(); }} />}
            {cancel && (
                <Confirm title="Cancel this substitution?" danger confirmLabel="Cancel substitution" onConfirm={() => send(dept, 'put', `/substitutions/${cancel._id}`, { status: 'cancelled' }).then(q.reload)} onClose={() => setCancel(null)}>
                    {cancel.code} for {cls(cancel.semester, cancel.section)}, period {cancel.period} on {fmtDate(cancel.date)}. Both teachers are notified.
                </Confirm>
            )}
        </Shell>
    );
}

/** Pick each replacement from those listed; a busy teacher shows why. */
const Pick = ({ value, onChange, candidates }) => (
    <Select tone="emerald" className={`${selectClass} w-full`} value={value || ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not yet — keep pending</option>
        {candidates.map((c) => <option key={c._id} value={c._id}>{c.name}{c.conflict ? ` — ${c.conflict}` : ' — free'}</option>)}
    </Select>
);

function NewSub({ dept, teachers, onClose, onSaved }) {
    const [date, setDate] = useState(todayIST());
    const [absentId, setAbsentId] = useState('');
    const plan = useGet(dept, date && absentId ? '/substitutions/plan' : null, { date, teacherId: absentId });
    const [pick, setPick] = useState({});
    const [skip, setSkip] = useState({});
    const [note, setNote] = useState('');
    const [error, setError] = useState('');
    const [conflicts, setConflicts] = useState([]);
    const [busy, setBusy] = useState(false);
    const classes = plan.data?.classes || [];
    const keyOf = (c) => `${c.semester}-${c.section}-${c.period}`;
    const save = async (force = false) => {
        setError(''); setBusy(true);
        const items = classes.filter((c) => !skip[keyOf(c)]).map((c) => ({ semester: c.semester, section: c.section, period: c.period, subjectId: c.subjectId, replacementId: pick[keyOf(c)] || '' }));
        if (!items.length) { setError('Choose at least one class to cover.'); setBusy(false); return; }
        try { await send(dept, 'post', '/substitutions', { date, absentId, items, note, force }); onSaved(); } catch (e) {
            setError(e.message); setConflicts(e.status === 409 ? e.conflicts : []); setBusy(false);
        }
    };
    return (
        <Drawer title="Add Substitution" onClose={onClose} wide
            footer={<>
                <button type="button" className={btn.secondary} onClick={onClose}>Cancel</button>
                {conflicts.length > 0 && <button type="button" className={btn.danger} disabled={busy} onClick={() => save(true)}>Assign anyway</button>}
                <button type="button" className={btn.primary} disabled={busy || !classes.length} onClick={() => save(false)}>{busy ? 'Saving…' : 'Assign & notify'}</button>
            </>}>
            <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <F label="Date"><input type="date" min={todayIST()} className={inputClass} value={date} onChange={(e) => { setDate(e.target.value); setPick({}); setConflicts([]); }} /></F>
                    <F label="Absent faculty"><Select tone="emerald" className={`${selectClass} w-full`} value={absentId} onChange={(e) => { setAbsentId(e.target.value); setPick({}); setSkip({}); setConflicts([]); }}><option value="">Choose</option>{teachers.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</Select></F>
                </div>
                <Err>{error}</Err>
                {conflicts.length > 0 && <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{conflicts.map((c) => <li key={c} className="flex gap-2"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{c}</li>)}</ul>}
                {!absentId ? <Muted>Choose the date and the absent teacher to see their classes.</Muted> : plan.loading ? <Loading /> : plan.error ? <ErrorNote>{plan.error}</ErrorNote> : !plan.data?.day ? <Muted>That day is a Sunday: no classes.</Muted> : !classes.length ? <Muted>No classes of this department in their timetable that day.</Muted> : (
                    <>
                        {plan.data.onLeave && <p className="text-xs font-semibold text-emerald-700">On approved leave that day.</p>}
                        <ul className="space-y-2">
                            {classes.map((c) => {
                                const k = keyOf(c);
                                return (
                                    <li key={k} className={`rounded-xl border p-3 ${skip[k] ? 'border-slate-200 bg-slate-50 opacity-60' : 'border-slate-200 bg-white'}`}>
                                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                            <label className="flex items-center gap-2 text-sm">
                                                <input type="checkbox" checked={!skip[k]} onChange={() => setSkip({ ...skip, [k]: !skip[k] })} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
                                                <b className="font-semibold text-slate-900">Period {c.period}</b>
                                                <span className="text-slate-600">{c.start ? `${fmtTime(c.start)}–${fmtTime(c.end)}` : ''} · {c.code} {c.subject} · {cls(c.semester, c.section)}{c.room ? ` · ${c.room}` : ''}</span>
                                            </label>
                                            {c.existing && <Status value={c.existing.status} />}
                                        </div>
                                        {!skip[k] && <Pick value={pick[k] ?? c.existing?.replacementId ?? ''} onChange={(x) => setPick({ ...pick, [k]: x })} candidates={c.candidates} />}
                                    </li>
                                );
                            })}
                        </ul>
                        <F label="Note to the teachers" optional><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></F>
                    </>
                )}
            </div>
        </Drawer>
    );
}

function ChangeSub({ dept, x, onClose, onSaved }) {
    const plan = useGet(dept, '/substitutions/plan', { date: x.date, teacherId: x.absentId });
    const c = (plan.data?.classes || []).find((y) => y.period === x.period && y.semester === x.semester && y.section === x.section);
    const [rep, setRep] = useState(x.replacementId || '');
    const [error, setError] = useState('');
    const [force, setForce] = useState(false);
    const save = async () => {
        setError('');
        try { await send(dept, 'put', `/substitutions/${x._id}`, { replacementId: rep, force }); onSaved(); } catch (e) { setError(e.message); if (e.status === 409) setForce(true); }
    };
    return (
        <Drawer title="Change replacement" subtitle={`${fmtDate(x.date)} · period ${x.period} · ${x.code} ${cls(x.semester, x.section)}`} onClose={onClose}
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={force ? btn.danger : btn.primary} disabled={!rep} onClick={save}>{force ? 'Assign anyway' : 'Save & notify'}</button></>}>
            <div className="space-y-3">
                <Err>{error}</Err>
                {plan.loading ? <Loading /> : plan.error ? <ErrorNote>{plan.error}</ErrorNote> : !c ? <Muted>This class is no longer in the absent teacher’s timetable.</Muted> : (
                    <F label="Replacement"><Pick value={rep} onChange={(v) => { setRep(v); setForce(false); }} candidates={c.candidates} /></F>
                )}
            </div>
        </Drawer>
    );
}
