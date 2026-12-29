/**
 * Shared by Admin → Influencers → Dashboard, Creators and Activity log (2026-12-16): a creator's picture,
 * their status, "3 days ago", and one line of the activity log.
 */
import React from 'react';
import { Link } from 'react-router-dom';
import { FileSignature, Film, LogIn, MousePointerClick, ScrollText, UserCog } from 'lucide-react';

export const Avatar = ({ src, name = '', size = 'h-10 w-10', round = 'rounded-xl' }) => (
    <span className={`${size} ${round} flex shrink-0 items-center justify-center overflow-hidden bg-slate-100 text-xs font-bold text-slate-500 ring-1 ring-slate-200`}>
        {src ? <img src={src} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?')}
    </span>
);

const STATUS = {
    pending: ['Waiting', 'bg-amber-50 text-amber-700 ring-amber-200'],
    approved: ['Approved', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    rejected: ['Rejected', 'bg-rose-50 text-rose-700 ring-rose-200'],
    incomplete: ['Not sent yet', 'bg-slate-100 text-slate-600 ring-slate-200'],
    suspended: ['Suspended', 'bg-slate-800 text-white ring-slate-800']
};
export const StatusBadge = ({ status, active = true }) => {
    const [label, cls] = STATUS[active === false ? 'suspended' : status] || STATUS.incomplete;
    return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${cls}`}>{label}</span>;
};

const DAY = 864e5;
/** "just now", "12 min", "5 hours", "3 days" — how long since (or until) a moment. */
export const span = (d) => {
    if (!d) return '';
    const ms = Math.abs(Date.now() - new Date(d).getTime());
    if (ms < 60e3) return 'moments';
    if (ms < 3600e3) return `${Math.round(ms / 60e3)} min`;
    if (ms < DAY) { const h = Math.round(ms / 3600e3); return `${h} hour${h > 1 ? 's' : ''}`; }
    const n = Math.round(ms / DAY);
    return `${n} day${n > 1 ? 's' : ''}`;
};
export const ago = (d) => (d ? (Date.now() - new Date(d).getTime() < 60e3 ? 'just now' : `${span(d)} ago`) : 'never');
export const shortDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(new Date(d).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : '—');
export const clock = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

// kind → [icon, the filter's name, colours]
export const KIND = {
    signin: [LogIn, 'Sign-ins', 'bg-indigo-50 text-indigo-600 ring-indigo-100'],
    visit: [MousePointerClick, 'Visits', 'bg-slate-100 text-slate-500 ring-slate-200'],
    profile: [UserCog, 'Profile', 'bg-sky-50 text-sky-600 ring-sky-100'],
    quote: [FileSignature, 'Quotes', 'bg-amber-50 text-amber-600 ring-amber-100'],
    script: [ScrollText, 'Scripts', 'bg-violet-50 text-violet-600 ring-violet-100'],
    video: [Film, 'Videos', 'bg-emerald-50 text-emerald-600 ring-emerald-100']
};
const HOW = { google: 'with Google', google_app: 'with Google, in the app', apple: 'with Apple', password: 'with email and password' };

/** What a row was about, in a few words: the quote, the platform, how they signed in. */
export const detailOf = (r) => {
    const d = r.details || {};
    return [HOW[d.with], d.quote, d.product, d.method, d.platform && `${d.platform[0].toUpperCase()}${d.platform.slice(1)}${d.result ? ` — ${String(d.result).replace('_', ' ')}` : ''}`].filter(Boolean).join(' · ');
};

/** One line of the log. `who` shows the creator (off on a creator's own page). */
export function ActivityLine({ r, who = true, dense = false, date = false }) {
    const [Icon, , tone] = KIND[r.kind] || KIND.visit;
    const more = detailOf(r);
    const again = r.repeats > 0 && new Date(r.lastAt).getTime() - new Date(r.at).getTime() > 60e3;
    return (
        <div className={`flex items-start gap-3 ${dense ? 'py-2.5' : 'px-4 py-3 sm:px-5'}`}>
            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ${tone}`}><Icon size={15} /></span>
            <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-800">
                    {who && (r.creatorId
                        ? <Link to={`/influencers/creators/${r.creatorId}`} className="font-semibold text-slate-900 hover:text-indigo-700 hover:underline">{r.channel || r.name}</Link>
                        : <b className="font-semibold text-slate-900">{r.channel || r.name}</b>)}
                    {who ? ` ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}` : r.label}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                    {more}{more && (r.device || r.ip) ? ' · ' : ''}{r.device}{r.ip ? <span className="font-mono text-slate-400">{r.device ? ' · ' : ''}{r.ip}</span> : null}
                </p>
            </div>
            <p className="shrink-0 text-right text-xs tabular-nums text-slate-500">
                {clock(r.at)}{again && <span className="block text-[11px] text-slate-400">to {clock(r.lastAt)}</span>}
                {date && <span className="block text-[11px] text-slate-400">{shortDate(r.at)}</span>}
            </p>
        </div>
    );
}

/** The admin page — and the tab on it — where a quote at this stage is handled, opened on that quote. */
export const quoteLink = (q) => {
    const stage = q.stage;
    const desk = ['quote_review', 'quote_changes', 'declined'].includes(stage) ? 'quotes' : ['scripting', 'script_review', 'script_changes'].includes(stage) ? 'scripts' : 'videos';
    return `/influencers/${desk}?tab=${stage}&q=${encodeURIComponent(q.number)}&open=${q._id}`;
};
