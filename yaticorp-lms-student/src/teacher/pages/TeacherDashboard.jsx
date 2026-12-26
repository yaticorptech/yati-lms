/**
 * The teacher's home (redesigned 2026-12-26, the user: "professional, clean, premium" — the whole of a
 * teacher's work, not only research, and only two things about research): a hero with the greeting, four
 * teaching figures, today's classes beside the latest announcements, and a small research card.
 * Campus parts show only while the organization has campus on for this teacher.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Route, BookMarked, ArrowRight, ArrowUpRight, Building2, Plus, CalendarDays, BookOpen, GraduationCap, CalendarClock, Megaphone, Clock, Pin } from 'lucide-react';
import teacherApi, { messageOf } from '../teacherSession';
import { useTeacher } from '../useTeacher';
import { Loading, ErrorNote } from '../ui';
import { colorOf, fmtAgoShort } from '../kit';
import OrganizationDialog from '../OrganizationDialog';
import UserMenu from '../UserMenu';
import TeacherSupport from '../TeacherSupport';

const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const panel = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';

const TONE = {
    emerald: { card: 'from-emerald-50 to-white', icon: 'from-emerald-500 to-teal-600 shadow-emerald-500/30', pill: 'bg-emerald-100/70 text-emerald-800', mark: 'text-emerald-600', bar: 'from-emerald-500 to-teal-400' },
    sky: { card: 'from-sky-50 to-white', icon: 'from-sky-500 to-blue-600 shadow-sky-500/30', pill: 'bg-sky-100/70 text-sky-800', mark: 'text-sky-600', bar: 'from-sky-500 to-blue-400' },
    indigo: { card: 'from-indigo-50 to-white', icon: 'from-indigo-500 to-violet-600 shadow-indigo-500/30', pill: 'bg-indigo-100/70 text-indigo-800', mark: 'text-indigo-600', bar: 'from-indigo-500 to-violet-400' },
    amber: { card: 'from-amber-50 to-white', icon: 'from-amber-400 to-orange-500 shadow-amber-500/30', pill: 'bg-amber-100/70 text-amber-800', mark: 'text-amber-600', bar: 'from-amber-400 to-orange-400' }
};
// Small cards (2026-12-26, the user): icon, figure and label on one row, the detail line under the label.
const Metric = ({ to, icon: Icon, color, label, value, sub }) => {
    const t = TONE[color] || TONE.emerald;
    return (
        <Link to={to} title={sub} className={`group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/70 bg-gradient-to-br ${t.card} px-3.5 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(15,23,42,0.3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}>
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-md ${t.icon}`}><Icon size={18} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-500">{label}</p>
                <p className="truncate text-[11px] text-slate-400">{sub}</p>
            </div>
            <p className="shrink-0 text-2xl font-bold tabular-nums text-slate-900">{value}</p>
        </Link>
    );
};

const Head = ({ id, title, to, link }) => (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
        <h2 id={id} className="text-base font-semibold text-slate-900">{title}</h2>
        {to && <Link to={to} className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800">{link} <ArrowRight size={13} aria-hidden="true" /></Link>}
    </div>
);

/** The banner's desk: two closed books and a pen cup, in the dashboard's emerald. */
const DeskArt = () => (
    <svg aria-hidden="true" viewBox="0 0 220 130" className="h-28 w-auto shrink-0">
        <ellipse cx="110" cy="124" rx="108" ry="6" fill="#064e3b" opacity="0.12" />
        <rect x="8" y="92" width="120" height="28" rx="4" fill="#064e3b" />
        <rect x="100" y="96" width="26" height="20" rx="2" fill="#f5f1e8" />
        <rect x="8" y="92" width="120" height="4" rx="2" fill="#047857" />
        <rect x="22" y="104" width="40" height="2" rx="1" fill="#6ee7b7" opacity="0.6" />
        <rect x="24" y="66" width="104" height="26" rx="4" fill="#065f46" />
        <rect x="102" y="70" width="24" height="18" rx="2" fill="#f5f1e8" />
        <rect x="24" y="66" width="104" height="4" rx="2" fill="#10b981" opacity="0.7" />
        <rect x="38" y="77" width="34" height="2" rx="1" fill="#a7f3d0" opacity="0.6" />
        <path d="M152 30 l4 -24 l3 24 z" fill="#022c22" /><rect x="152" y="30" width="7" height="12" fill="#022c22" />
        <path d="M166 26 l4 -22 l3 22 z" fill="#064e3b" /><rect x="166" y="26" width="7" height="16" fill="#064e3b" />
        <path d="M180 32 l3 -20 l3 20 z" fill="#022c22" /><rect x="180" y="32" width="6" height="10" fill="#022c22" />
        <rect x="144" y="40" width="52" height="80" rx="6" fill="#022c22" />
        <rect x="144" y="40" width="52" height="6" rx="3" fill="#34d399" />
        <rect x="144" y="112" width="52" height="6" rx="3" fill="#34d399" opacity="0.8" />
        <rect x="150" y="50" width="6" height="56" rx="3" fill="#ffffff" opacity="0.08" />
    </svg>
);

export default function TeacherDashboard() {
    const { teacher, signOut } = useTeacher();
    const [supportOpen, setSupportOpen] = useState(false);
    const [data, setData] = useState(null);
    const [campus, setCampus] = useState(null);
    const [notices, setNotices] = useState([]);
    const [error, setError] = useState('');
    const [orgOpen, setOrgOpen] = useState(false);

    const load = useCallback(() => {
        teacherApi.get('/overview').then((r) => { setData(r.data); setError(''); }).catch((e) => setError(messageOf(e, 'Your dashboard could not be loaded.')));
        // Campus is optional: locked for the organization, the dashboard simply leaves it out.
        teacherApi.get('/campus').then((r) => setCampus(r.data)).catch(() => setCampus(false));
        teacherApi.get('/campus/announcements').then((r) => setNotices(r.data.announcements || [])).catch(() => setNotices([]));
    }, []);
    useEffect(() => { load(); }, [load]);

    const first = (teacher?.name || '').trim().split(/\s+/)[0];
    const hod = Boolean(campus?.hodOf?.length);
    const subjects = campus?.subjects || [];
    const subjectOf = (id) => subjects.find((s) => String(s._id) === String(id));
    const students = Object.values(Object.fromEntries(subjects.map((s) => [`${s.department?._id}:${s.semester}`, s.students || 0]))).reduce((t, n) => t + n, 0);
    const today = [...(campus?.today || [])].sort((a, b) => String(a.start).localeCompare(String(b.start)) || a.period - b.period);
    // Today's classes in three parts (2026-12-26, the user): in session, upcoming, completed — small cards.
    const hhmm = new Date().toTimeString().slice(0, 5);
    const groups = [
        ['live', 'In session', today.filter((x) => x.now), { dot: 'bg-emerald-500', card: 'border-emerald-200 bg-emerald-50/60', time: 'text-emerald-700' }],
        ['next', 'Upcoming', today.filter((x) => !x.now && !(x.end && x.end <= hhmm)), { dot: 'bg-sky-500', card: 'border-slate-200 bg-white hover:border-slate-300', time: 'text-sky-700' }],
        ['done', 'Completed', today.filter((x) => !x.now && x.end && x.end <= hhmm), { dot: 'bg-slate-300', card: 'border-slate-100 bg-slate-50/70 opacity-75', time: 'text-slate-400' }]
    ];
    // The banner's card: the class on now, else the next one today.
    const spot = today.find((x) => x.now) || today.find((x) => x.start && x.start > new Date().toTimeString().slice(0, 5)) || null;
    const noticesTo = hod ? '/teacher/department/announcements' : '/teacher/notices';
    const metrics = campus ? [
        { to: '/teacher/attendance', icon: CalendarClock, color: 'emerald', label: 'Classes today', value: today.length, sub: today.find((x) => x.now) ? 'One is on now' : today.length ? `First at ${today[0].start || `period ${today[0].period}`}` : 'No classes today' },
        { to: hod ? '/teacher/academic/subjects' : '/teacher/academic/my-syllabus', icon: BookOpen, color: 'sky', label: 'My subjects', value: subjects.length, sub: subjects.length ? subjects.slice(0, 2).map((s) => s.code || s.name).join(' · ') + (subjects.length > 2 ? ' …' : '') : 'None assigned yet' },
        { to: hod ? '/teacher/academic/students' : '/teacher/attendance', icon: GraduationCap, color: 'indigo', label: 'My students', value: students, sub: 'Across the classes you teach' },
        { to: noticesTo, icon: Megaphone, color: 'amber', label: 'Announcements', value: notices.length, sub: notices[0] ? `Latest ${fmtAgoShort(notices[0].at)}` : 'Nothing new' }
    ] : [];
    const research = data ? [
        { to: '/teacher/research-path', icon: Route, color: 'emerald', label: 'Research path', value: data.research ? `${data.research.percent}%` : 'Not started', percent: data.research?.percent ?? 0 },
        { to: '/teacher/publications', icon: BookMarked, color: 'violet', label: 'Publications', value: `${data.publications.published} published`, sub: `${data.publications.inReview} in review` }
    ] : [];

    return (
        <div className="space-y-6">
            <header className="relative z-10 rounded-3xl border border-slate-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.12)] sm:p-4">
                {/* Top row: the date and organization; notifications and profile (desktop). */}
                <div className="flex flex-wrap items-center justify-between gap-3 px-2 pb-3 pt-1 sm:px-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
                        <p className="flex items-center gap-2.5 text-[15px] font-semibold text-emerald-950"><CalendarDays size={22} className="text-emerald-800" aria-hidden="true" />{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
                        {data && (
                            <button type="button" onClick={() => setOrgOpen(true)} aria-haspopup="dialog" className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 ring-1 ring-emerald-100 transition hover:bg-emerald-100">
                                {data.organization ? <><Building2 size={13} className="shrink-0" aria-hidden="true" /><span className="truncate">{data.organization.name}</span></> : <><Plus size={13} aria-hidden="true" /> Add your organization</>}
                            </button>
                        )}
                    </div>
                    <div className="hidden sidebar:block"><UserMenu teacher={teacher} hod={hod} onSupport={() => setSupportOpen(true)} onSignOut={signOut} /></div>
                </div>

                {/* The banner: a dark emerald sweep on the left, the greeting, a desk scene, and the class now or next. */}
                <div className="relative isolate overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-50 via-white to-teal-50/60">
                    <svg aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 h-full w-[46%] min-w-[16rem]" viewBox="0 0 400 200" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="dash-sweep" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#022c22" /><stop offset="1" stopColor="#065f46" /></linearGradient>
                            <linearGradient id="dash-arc" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#34d399" /><stop offset="1" stopColor="#a7f3d0" stopOpacity="0.2" /></linearGradient>
                        </defs>
                        <path d="M0 0 H150 C70 40 55 140 120 200 H0 Z" fill="url(#dash-sweep)" />
                        <path d="M165 0 C80 45 62 140 128 200" fill="none" stroke="url(#dash-arc)" strokeWidth="7" />
                        <path d="M190 0 C105 50 92 140 150 200" fill="none" stroke="#065f46" strokeOpacity="0.08" strokeWidth="26" />
                    </svg>
                    {/* A soft campus behind the desk. */}
                    <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-1/2 md:block">
                        <div className="absolute inset-0 opacity-60 blur-[3px]" style={{ backgroundImage: 'repeating-linear-gradient(90deg, rgba(6,95,70,0.10) 0 26px, transparent 26px 60px)', maskImage: 'linear-gradient(to right, transparent, black 40%)', WebkitMaskImage: 'linear-gradient(to right, transparent, black 40%)' }} />
                        <div className="absolute bottom-10 left-[20%] h-16 w-40 rounded-full bg-emerald-300/30 blur-2xl" />
                        <div className="absolute bottom-8 right-[10%] h-20 w-56 rounded-full bg-teal-300/25 blur-2xl" />
                        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-emerald-900/15 to-transparent" />
                    </div>
                    <div className="flex min-h-[11rem] items-center justify-between gap-6 py-6 pl-[clamp(7rem,22%,15rem)] pr-4 sm:pr-6">
                        <div className="min-w-0">
                            <p className="text-xl font-medium text-emerald-950/90 sm:text-[26px]">{greeting()},</p>
                            <h1 className="truncate text-[30px] font-bold leading-tight tracking-tight text-emerald-950 sm:text-[42px]">{first || 'Teacher'}</h1>
                            <span className="mt-2 block h-1 w-20 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" aria-hidden="true" />
                        </div>
                        <div className="hidden shrink-0 items-end gap-5 md:flex">
                            <DeskArt />
                            {spot && (
                                <Link to="/teacher/attendance" className="group flex w-72 items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-[0_10px_30px_-12px_rgba(6,78,59,0.35)] ring-1 ring-emerald-100 backdrop-blur transition hover:ring-emerald-300">
                                    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${spot.now ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-50 text-amber-600'}`}><CalendarClock size={20} aria-hidden="true" /></span>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{spot.now ? 'In session' : 'Next class'} · {spot.start}{spot.end ? `–${spot.end}` : ''}</p>
                                        <p className="truncate text-sm font-semibold text-emerald-950">{subjectOf(spot.subjectId)?.name || 'Class'}{spot.section ? ` · ${spot.section}` : ''}</p>
                                    </div>
                                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-white transition group-hover:bg-emerald-800"><ArrowRight size={16} aria-hidden="true" /></span>
                                </Link>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <ErrorNote onRetry={load}>{error}</ErrorNote>
            {!data && !error && <Loading label="Loading your dashboard…" />}

            {data && (
                <>
                    {metrics.length > 0 && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map((m) => <Metric key={m.label} {...m} />)}</div>}

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {campus && (
                            <section aria-labelledby="today-title" className={`${panel} lg:col-span-2`}>
                                <Head id="today-title" title="Today's schedule" to="/teacher/attendance" link="Attendance" />
                                {today.length ? (
                                    <div className="space-y-5 px-6 py-5">
                                        {groups.map(([key, label, list, tone]) => list.length > 0 && (
                                            <div key={key}>
                                                <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                    <span className={`h-1.5 w-1.5 rounded-full ${tone.dot} ${key === 'live' ? 'animate-pulse' : ''}`} aria-hidden="true" />{label}<span className="font-normal text-slate-400">{list.length}</span>
                                                </p>
                                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                                    {list.map((x, i) => { const s = subjectOf(x.subjectId); return (
                                                        <Link key={i} to="/teacher/attendance" className={`min-w-0 rounded-xl border px-3 py-2.5 transition hover:shadow-sm ${tone.card}`}>
                                                            <p className={`text-[11px] font-semibold tabular-nums ${tone.time}`}>{x.start ? `${x.start}–${x.end}` : `Period ${x.period}`}</p>
                                                            <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">{s?.name || 'Class'}</p>
                                                            <p className="truncate text-[11px] text-slate-500">{[s ? `Sem ${s.semester}` : '', x.section ? `Sec ${x.section}` : '', s?.code].filter(Boolean).join(' · ')}</p>
                                                        </Link>
                                                    ); })}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : <p className="flex items-center gap-2 px-6 py-8 text-sm text-slate-500"><Clock size={16} className="text-slate-300" aria-hidden="true" /> No classes on your timetable today.</p>}
                            </section>
                        )}

                        <div className={`space-y-4 ${campus ? '' : 'lg:col-span-3'}`}>
                            {campus && (
                                <section aria-labelledby="notice-title" className={panel}>
                                    <Head id="notice-title" title="Announcements" to={noticesTo} link="All" />
                                    {notices.length ? (
                                        <ul className="divide-y divide-slate-100">
                                            {notices.slice(0, 3).map((n) => (
                                                <li key={n._id} className="px-6 py-3">
                                                    <p className="flex items-center gap-1.5 truncate text-sm font-medium text-slate-900">{n.pinned && <Pin size={12} className="shrink-0 text-amber-500" aria-label="Pinned" />}{n.title}</p>
                                                    <p className="mt-0.5 truncate text-xs text-slate-400">{[n.department, fmtAgoShort(n.at)].filter(Boolean).join(' · ')}</p>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : <p className="px-6 py-6 text-sm text-slate-500">No announcements yet.</p>}
                                </section>
                            )}

                            <section aria-labelledby="research-title" className={panel}>
                                <Head id="research-title" title="Research" />
                                <div className="divide-y divide-slate-100">
                                    {research.map((r) => (
                                        <Link key={r.label} to={r.to} className="group flex items-center gap-3 px-6 py-3.5 transition hover:bg-slate-50/70">
                                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${colorOf(r.color).soft}`}><r.icon size={16} aria-hidden="true" /></span>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-[13px] font-medium text-slate-500">{r.label}</p>
                                                <p className="truncate text-sm font-semibold text-slate-900">{r.value}{r.sub && <span className="font-normal text-slate-400"> · {r.sub}</span>}</p>
                                                {r.percent != null && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${r.percent}%` }} /></div>}
                                            </div>
                                            <ArrowRight size={15} className="shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" aria-hidden="true" />
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        </div>
                    </div>
                </>
            )}
            {supportOpen && <TeacherSupport teacher={teacher} onClose={() => setSupportOpen(false)} />}
            {orgOpen && <OrganizationDialog onClose={() => setOrgOpen(false)} onChanged={load} />}
        </div>
    );
}
