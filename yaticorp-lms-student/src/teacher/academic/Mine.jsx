/**
 * A teacher's own academic pages (2026-12-23): the syllabus of the subjects they teach (tick topics off — the
 * head sees it in Syllabus tracking), their leave requests, and the classes they are asked to substitute.
 * Server: /api/teacher/campus/academic (campus/academicTeacher.js).
 */
import { useState } from 'react';
import { Plus, Check, BookOpen, CalendarOff, Repeat2, Ban } from 'lucide-react';
import { Shell, RowActions, IconBtn, Drawer, F, Status, Confirm, Bar } from '../exams/shared';
import { fmtDate, fmtTime, todayIST } from '../exams/examKit';
import { useGet, send, LEAVE_KINDS, cls } from './kit';
import { Section, Err, Muted, Table } from './ui';
import { Card, EmptyState, Loading, ErrorNote } from '../ui';
import { btn, inputClass, selectClass } from '../kit';
import Select from '../../components/Select';

export function MySyllabus() {
    const q = useGet(null, '/syllabus');
    const [open, setOpen] = useState(null);
    const subjects = q.data?.subjects || [];
    const s = subjects.find((x) => x._id === open);
    return (
        <Shell root="Teaching" crumbs={[['My Syllabus']]}>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : !subjects.length ? (
                <Card className="p-6"><EmptyState icon={BookOpen} title="No subjects yet" color="emerald">Subjects the head of department allocates to you appear here.</EmptyState></Card>
            ) : (
                <Table rows={subjects} pageSize={20} minWidth="46rem" onRow={(x) => setOpen(x._id)} columns={[
                    { key: 'code', label: 'Subject', render: (x) => <span><b className="font-semibold text-slate-900">{x.code}</b> {x.name}</span> },
                    { key: 'c', label: 'Class', render: (x) => `${x.department} Sem ${x.semester}` },
                    { key: 'u', label: 'Units', align: 'center', render: (x) => x.units.length },
                    { key: 'p', label: 'Topics covered', render: (x) => { const t = x.units.flatMap((u) => (u.topics.length ? u.topics : [u])); return t.length ? <Bar value={t.filter((y) => y.done).length} total={t.length} /> : <span className="text-xs text-slate-400">Syllabus not set</span>; } },
                    { key: 'e', label: 'Expected by', render: (x) => (x.expectedCompletion ? fmtDate(x.expectedCompletion) : '—') },
                    { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (x) => <RowActions><button type="button" className={btn.ghost} disabled={!x.units.length} onClick={() => setOpen(x._id)}>Update</button></RowActions> }
                ]} />
            )}
            {s && <UpdateSyllabus s={s} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); q.reload(); }} />}
        </Shell>
    );
}
function UpdateSyllabus({ s, onClose, onSaved }) {
    const [done, setDone] = useState(() => new Set(s.units.flatMap((u) => (u.topics.length ? u.topics.filter((t) => t.done).map((t) => t._id) : u.done ? [u._id] : []))));
    const [note, setNote] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const flip = (id) => setDone((d) => { const n = new Set(d); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const save = async () => {
        setBusy(true); setError('');
        try { await send(null, 'put', `/syllabus/${s._id}`, { done: [...done], note }); onSaved(); } catch (e) { setError(e.message); setBusy(false); }
    };
    const tick = (id, label) => (
        <label key={id} className="flex cursor-pointer items-center gap-2.5 py-1 text-sm">
            <input type="checkbox" checked={done.has(id)} onChange={() => flip(id)} className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500" />
            <span className={done.has(id) ? 'text-slate-500 line-through' : 'text-slate-800'}>{label}</span>
        </label>
    );
    return (
        <Drawer title={`${s.code} · ${s.name}`} subtitle="Tick what you have taught." onClose={onClose} wide
            footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save progress'}</button></>}>
            <div className="space-y-3">
                <Err>{error}</Err>
                {s.units.map((u, i) => (
                    <Section key={u._id} title={`Unit ${i + 1}: ${u.title}`} action={u.plannedDate && <span className="text-xs text-slate-500">by {fmtDate(u.plannedDate)}</span>}>
                        {u.topics.length ? u.topics.map((t) => tick(t._id, t.name)) : tick(u._id, 'Unit completed')}
                    </Section>
                ))}
                <F label="Note for the head of department" optional><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></F>
                {s.log.length > 0 && <Section title="Recent updates"><ul className="space-y-1 text-xs text-slate-600">{s.log.map((l, i) => <li key={i}>{fmtDate(l.at)} — {l.text} <span className="text-slate-400">· {l.by}</span></li>)}</ul></Section>}
            </div>
        </Drawer>
    );
}

export function MyLeave() {
    const q = useGet(null, '/leaves');
    const [adding, setAdding] = useState(false);
    const [withdraw, setWithdraw] = useState(null);
    const rows = q.data?.leaves || [];
    return (
        <Shell root="Teaching" crumbs={[['My Leave']]} actions={<button type="button" className={btn.primary} onClick={() => setAdding(true)}><Plus size={15} /> Apply for Leave</button>}>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <Table rows={rows} pageSize={15} minWidth="44rem" empty={<Card className="p-6"><EmptyState icon={CalendarOff} title="No leave requests" color="emerald">Requests go to your head of department.</EmptyState></Card>} columns={[
                    { key: 'from', label: 'From', render: (l) => fmtDate(l.from) }, { key: 'to', label: 'To', render: (l) => fmtDate(l.to) },
                    { key: 'days', label: 'Days', align: 'center' }, { key: 'kind', label: 'Kind', render: (l) => LEAVE_KINDS.find((k) => k[0] === l.kind)?.[1] },
                    { key: 'reason', label: 'Reason', render: (l) => <span className="text-slate-600">{l.reason}</span> },
                    { key: 'status', label: 'Status', render: (l) => <span title={l.note || ''}><Status value={l.status} />{l.note && <span className="mt-0.5 block text-[11px] text-slate-500">{l.note}</span>}</span> },
                    { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (l) => l.status === 'pending' && <RowActions><IconBtn label="Withdraw" danger onClick={() => setWithdraw(l)}><Ban size={15} /></IconBtn></RowActions> }
                ]} />
            )}
            {adding && <ApplyLeave onClose={() => setAdding(false)} onSaved={() => { setAdding(false); q.reload(); }} />}
            {withdraw && <Confirm title="Withdraw this request?" danger confirmLabel="Withdraw" onConfirm={() => send(null, 'put', `/leaves/${withdraw._id}/cancel`).then(q.reload)} onClose={() => setWithdraw(null)}>{fmtDate(withdraw.from)} to {fmtDate(withdraw.to)}.</Confirm>}
        </Shell>
    );
}
function ApplyLeave({ onClose, onSaved }) {
    const [v, setV] = useState({ from: todayIST(), to: todayIST(), kind: 'casual', reason: '' });
    const [error, setError] = useState('');
    const save = async () => {
        setError('');
        if (!v.reason.trim()) { setError('Give the reason.'); return; }
        try { await send(null, 'post', '/leaves', v); onSaved(); } catch (e) { setError(e.message); }
    };
    return (
        <Drawer title="Apply for Leave" onClose={onClose} footer={<><button type="button" className={btn.secondary} onClick={onClose}>Cancel</button><button type="button" className={btn.primary} onClick={save}>Send request</button></>}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2"><Err>{error}</Err></div>
                <F label="From"><input type="date" className={inputClass} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value })} /></F>
                <F label="To"><input type="date" min={v.from} className={inputClass} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></F>
                <F label="Kind"><Select tone="emerald" className={`${selectClass} w-full`} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{LEAVE_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></F>
                <F label="Reason" className="sm:col-span-2"><textarea rows={3} className={inputClass} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} maxLength={500} /></F>
            </div>
        </Drawer>
    );
}

export function MySubstitutions() {
    const q = useGet(null, '/substitutions');
    const [ok, setOk] = useState(null);
    const rows = q.data?.rows || [];
    const today = q.data?.today || todayIST();
    return (
        <Shell root="Teaching" crumbs={[['My Substitutions']]}>
            {q.loading && !q.data ? <Loading /> : q.error ? <ErrorNote>{q.error}</ErrorNote> : (
                <Table rows={rows} pageSize={15} minWidth="52rem" empty={<Card className="p-6"><EmptyState icon={Repeat2} title="No substitutions" color="emerald">Classes you are asked to cover appear here.</EmptyState></Card>} columns={[
                    { key: 'date', label: 'Date', render: (x) => <span className="whitespace-nowrap font-medium">{fmtDate(x.date)}</span> },
                    { key: 'k', label: 'For you', render: (x) => (x.mine ? <span className="text-xs font-semibold text-emerald-700">You cover {x.absent}</span> : <span className="text-xs text-slate-500">Your class, covered by {x.replacement || '—'}</span>) },
                    { key: 's', label: 'Subject', render: (x) => <span><b className="font-semibold">{x.code}</b> {x.subject}</span> },
                    { key: 'c', label: 'Class', render: (x) => `${x.department} ${cls(x.semester, x.section)}` },
                    { key: 'p', label: 'Period', render: (x) => <span className="whitespace-nowrap">{x.period}{x.start ? ` · ${fmtTime(x.start)}–${fmtTime(x.end)}` : ''}</span> },
                    { key: 'room', label: 'Room', render: (x) => x.room || '—' },
                    { key: 'status', label: 'Status', render: (x) => <Status value={x.status} /> },
                    { key: 'a', label: <span className="sr-only">Actions</span>, align: 'right', render: (x) => x.mine && x.status === 'assigned' && x.date >= today && <RowActions><button type="button" className={btn.ghost} onClick={() => setOk(x)}><Check size={13} /> Confirm</button></RowActions> }
                ]} />
            )}
            {ok && <Confirm title="Confirm this substitution?" confirmLabel="Confirm" onConfirm={() => send(null, 'put', `/substitutions/${ok._id}/confirm`).then(q.reload)} onClose={() => setOk(null)}>You take {ok.code} for {cls(ok.semester, ok.section)}, period {ok.period} on {fmtDate(ok.date)}.</Confirm>}
        </Shell>
    );
}
