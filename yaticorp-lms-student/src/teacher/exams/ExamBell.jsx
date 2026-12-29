/**
 * Exam notifications on every teacher's dashboard (2026-12-23, the user: invigilators and subject teachers get
 * their duties in the dashboard, not only by email): a bell with the unread count; opening it lists them —
 * invigilation duties and subjects' exam dates from a published timetable, marks returned or reopened — and
 * marks them read. Server: /api/teacher/campus/exam-duties/notices (campus/examDuties.js).
 */
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, ShieldCheck, CalendarClock, RotateCcw, Repeat2, CalendarOff, ListTodo } from 'lucide-react';
import teacherApi from '../teacherSession';
import { Modal } from '../ui';
import { btn } from '../kit';

const ICON = { invigilation: [ShieldCheck, 'bg-violet-50 text-violet-700'], subject: [CalendarClock, 'bg-emerald-50 text-emerald-700'], marks: [RotateCcw, 'bg-orange-50 text-orange-700'], substitution: [Repeat2, 'bg-amber-50 text-amber-700'], leave: [CalendarOff, 'bg-sky-50 text-sky-700'], syllabus: [ListTodo, 'bg-teal-50 text-teal-700'] };

export default function ExamBell({ variant = 'row' }) {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    const [data, setData] = useState({ unread: 0, notices: [] });
    const [open, setOpen] = useState(false);
    // Asked again on each page change, so a newly published timetable shows without reloading the app.
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus/exam-duties/notices').then((r) => { if (live) setData(r.data); }).catch(() => {});
        return () => { live = false; };
    }, [pathname]);
    const show = () => {
        setOpen(true);
        if (data.unread) teacherApi.post('/campus/exam-duties/notices/read', {}).then(() => setData((d) => ({ ...d, unread: 0 }))).catch(() => {});
    };
    const badge = data.unread > 0 && <span className="absolute -right-0.5 -top-0.5 min-w-[1.1rem] rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">{data.unread > 9 ? '9+' : data.unread}</span>;
    return (
        <>
            {variant === 'hero' ? (
                <button type="button" onClick={show} aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} className="relative flex h-10 w-10 items-center justify-center rounded-full text-emerald-950 transition hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"><Bell size={22} strokeWidth={2.1} />{badge}</button>
            ) : variant === 'icon' ? (
                <button type="button" onClick={show} aria-label={`Notifications${data.unread ? `, ${data.unread} unread` : ''}`} className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"><Bell size={20} />{badge}</button>
            ) : (
                <button type="button" onClick={show} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
                    <span className="relative"><Bell size={18} className="text-slate-400" aria-hidden="true" />{badge}</span>
                    Notifications{data.unread > 0 && <span className="ml-auto rounded-full bg-rose-50 px-1.5 text-[11px] font-semibold text-rose-700">{data.unread} new</span>}
                </button>
            )}
            {open && (
                <Modal title="Notifications" onClose={() => setOpen(false)} labelId="exam-bell-title"
                    footer={<>
                        <button type="button" className={btn.secondary} onClick={() => { setOpen(false); navigate('/teacher/academic/my-substitutions'); }}>Open My Substitutions</button>
                        <button type="button" className={btn.primary} onClick={() => { setOpen(false); navigate('/teacher/exams/duties'); }}>Open My Exam Duties</button>
                    </>}>
                    {!data.notices.length ? <p className="text-sm text-slate-500">No notifications yet. Your exam duties, your subjects’ exam dates, substitutions you are given and replies to your leave appear here.</p> : (
                        <ul className="space-y-3">
                            {data.notices.map((n) => {
                                const [Icon, tone] = ICON[n.kind] || ICON.subject;
                                return (
                                    <li key={n._id} className={`rounded-lg border p-3 ${n.read ? 'border-slate-200' : 'border-emerald-300 bg-emerald-50/40'}`}>
                                        <div className="flex items-start gap-3">
                                            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={16} aria-hidden="true" /></span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-semibold text-slate-900">{n.title}{!n.read && <span className="ml-1.5 rounded bg-emerald-600 px-1 py-0.5 text-[10px] font-bold text-white">NEW</span>}</p>
                                                <ul className="mt-1 space-y-0.5 text-sm text-slate-700">{n.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                                                <p className="mt-1 text-[11px] text-slate-500">{n.by ? `${n.by} · ` : ''}{new Date(n.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p>
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </Modal>
            )}
        </>
    );
}
