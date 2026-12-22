/** Dates as a parent reads them (2026-11-19). */
/** "today", "yesterday", "3 days ago", or the date. */
export const ago = (when) => {
    if (!when) return '';
    const d = new Date(when);
    const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    if (days <= 0) return 'today';
    if (days === 1) return 'yesterday';
    if (days < 7) return `${days} days ago`;
    return `on ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })}`;
};
export const dateOf = (when) => (when ? new Date(when).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Minutes as "4h 12m", "45m" or "0m" — for screen-time (Digital Wellbeing). */
export const dur = (min) => {
    const m = Math.max(0, Math.round(Number(min) || 0));
    const h = Math.floor(m / 60);
    return h ? `${h}h ${m % 60}m` : `${m}m`;
};

/** "20 min ago", "2 hours ago", "today" — a shorter, live-ish gap for last-active/last-sync. */
export const since = (when) => {
    if (!when) return '';
    const s = Math.floor((Date.now() - new Date(when).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) { const h = Math.floor(s / 3600); return `${h} hour${h === 1 ? '' : 's'} ago`; }
    return ago(when);
};
