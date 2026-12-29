import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, LogOut, MessageCircleQuestion, UserRound } from 'lucide-react';
import ProfileImage from '../components/ProfileImage';
import ExamBell from './exams/ExamBell';
import { initialsOf } from './kit';

/**
 * Notifications and the teacher's name with a menu, on the dashboard's top card (2026-12-26, the user).
 */
export default function UserMenu ({ teacher, hod, onSupport, onSignOut }) {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', close); document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);
    const role = hod ? 'Head of Department' : (teacher?.designation === 'HOD' ? '' : teacher?.designation) || 'Teacher';
    const item = 'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-900';
    return (
        <div className="flex shrink-0 items-center gap-3">
            {teacher?.organizationId && <ExamBell variant="hero" />}
            <span className="h-7 w-px bg-slate-200" aria-hidden="true" />
            <div ref={box} className="relative">
                <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}
                    className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 transition hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                    <ProfileImage src={teacher?.profilePicture} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-emerald-100"
                        fallback={<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-900 to-teal-700 text-sm font-semibold text-white ring-2 ring-emerald-100">{initialsOf(teacher?.name)}</span>} />
                    <span className="max-w-[12rem] truncate text-[15px] font-semibold text-emerald-950">{(teacher?.name || 'Teacher').trim().split(/\s+/)[0]}</span>
                    <ChevronDown size={17} strokeWidth={2.4} className={`text-emerald-950 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                    <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_-12px_rgba(15,23,42,0.25)]">
                        <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-800 px-4 py-3 text-white">
                            <p className="truncate text-sm font-semibold">{teacher?.name || 'Teacher'}</p>
                            <p className="truncate text-xs text-emerald-100/80">{role}</p>
                        </div>
                        <div className="p-1.5" onClick={() => setOpen(false)}>
                            <Link role="menuitem" to="/teacher/profile" className={item}><UserRound size={16} className="text-emerald-700" aria-hidden="true" /> My profile</Link>
                            <button role="menuitem" type="button" onClick={onSupport} className={item}><MessageCircleQuestion size={16} className="text-emerald-700" aria-hidden="true" /> Contact support</button>
                            <div className="my-1 border-t border-slate-100" />
                            <button role="menuitem" type="button" onClick={onSignOut} className={`${item} hover:!bg-rose-50 hover:!text-rose-700`}><LogOut size={16} className="text-slate-400" aria-hidden="true" /> Sign out</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
