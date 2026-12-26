/**
 * Exam management (HOD dashboard) — hooks, requests and formatters shared by its pages (no components here, so
 * React's fast refresh keeps working on the component files; those are in ./shared.jsx).
 */
import { useEffect, useMemo, useState } from 'react';
import teacherApi, { messageOf } from '../teacherSession';

export const BASE = '/campus/hod/exam-mgmt';
const DEPT_KEY = 'hod-exam-dept';

/** The departments this teacher heads, and the one chosen (remembered for the session). */
export const useDepartment = () => {
    const [state, setState] = useState({ depts: [], loading: true, error: '' });
    const [id, setId] = useState(() => { try { return sessionStorage.getItem(DEPT_KEY) || ''; } catch { return ''; } });
    useEffect(() => {
        let live = true;
        teacherApi.get('/campus').then((r) => { if (live) setState({ depts: r.data?.hodOf || [], loading: false, error: '' }); })
            .catch((err) => { if (live) setState({ depts: [], loading: false, error: messageOf(err, 'Could not load your department.') }); });
        return () => { live = false; };
    }, []);
    const dept = state.depts.find((d) => d._id === id) || state.depts[0] || null;
    const choose = (v) => { setId(v); try { sessionStorage.setItem(DEPT_KEY, v); } catch { /* storage unavailable */ } };
    return { ...state, dept, choose };
};

/** GET BASE + path for the department: { data, error, loading, reload }. `path` null: nothing asked. */
export const useHod = (dept, path, params = {}) => {
    const [state, setState] = useState({ data: null, error: '', loading: Boolean(path && dept) });
    const [tick, setTick] = useState(0);
    const key = dept && path ? `${dept._id}${path}?${JSON.stringify(params)}` : '';
    useEffect(() => {
        if (!key) { setState({ data: null, error: '', loading: false }); return undefined; }
        let live = true;
        setState((s) => ({ ...s, loading: true, error: '' }));
        teacherApi.get(`${BASE}${path}`, { params: { ...params, departmentId: dept._id } })
            .then((r) => { if (live) setState({ data: r.data, error: '', loading: false }); })
            .catch((err) => { if (live) setState({ data: null, error: messageOf(err, 'Could not load this.'), loading: false }); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, tick]);
    return { ...state, reload: () => setTick((t) => t + 1) };
};

/** A write to BASE + path for the department; resolves to the server's message, throws { message, conflicts, field }. */
export const hodSend = async (dept, method, path, body, config = {}) => {
    try {
        const r = await teacherApi.request({ method, url: `${BASE}${path}`, data: body, params: { departmentId: dept._id }, ...config });
        return r.data;
    } catch (err) {
        const e = new Error(messageOf(err, 'That did not work. Try again.'));
        e.conflicts = err.response?.data?.conflicts || [];
        e.field = err.response?.data?.field;
        throw e;
    }
};

// ── Formatting ──────────────────────────────────────────────────────────────
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const fmtDate = (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', o) : '—');
export const fmtDay = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }) : '');
export const fmtTime = (t) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const minutesBetween = (a, b) => { if (!a || !b) return 0; const [h1, m1] = a.split(':').map(Number); const [h2, m2] = b.split(':').map(Number); return h2 * 60 + m2 - (h1 * 60 + m1); };
export const addMinutes = (t, n) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); const x = Math.min(23 * 60 + 59, h * 60 + m + Number(n || 0)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export const subLabel = (s) => `${s.code ? `${s.code} · ` : ''}${s.name || s.subject || ''}`;
export const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// ── Status names and colours ────────────────────────────────────────────────
export const TONES = {
    draft: ['Draft', 'bg-slate-100 text-slate-600 ring-slate-200'],
    scheduled: ['Scheduled', 'bg-sky-50 text-sky-700 ring-sky-200'],
    ongoing: ['Ongoing', 'bg-amber-50 text-amber-700 ring-amber-200'],
    completed: ['Completed', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    cancelled: ['Cancelled', 'bg-rose-50 text-rose-700 ring-rose-200'],
    archived: ['Archived', 'bg-slate-100 text-slate-500 ring-slate-200'],
    not_submitted: ['Not submitted', 'bg-slate-100 text-slate-500 ring-slate-200'],
    submitted: ['Submitted', 'bg-sky-50 text-sky-700 ring-sky-200'],
    under_review: ['Under review', 'bg-amber-50 text-amber-700 ring-amber-200'],
    approved: ['Approved', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    revision: ['Revision required', 'bg-orange-50 text-orange-700 ring-orange-200'],
    rejected: ['Rejected', 'bg-rose-50 text-rose-700 ring-rose-200'],
    planned: ['Planned', 'bg-slate-100 text-slate-600 ring-slate-200'],
    pending: ['Pending', 'bg-slate-100 text-slate-600 ring-slate-200'],
    published: ['Published', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    unpublished: ['Not published', 'bg-slate-100 text-slate-500 ring-slate-200'],
    not_started: ['Not started', 'bg-slate-100 text-slate-500 ring-slate-200'],
    in_progress: ['In progress', 'bg-amber-50 text-amber-700 ring-amber-200'],
    under_verification: ['Under verification', 'bg-violet-50 text-violet-700 ring-violet-200'],
    correction: ['Correction required', 'bg-orange-50 text-orange-700 ring-orange-200'],
    locked: ['Locked', 'bg-slate-800 text-white ring-slate-800'],
    processing: ['Processing', 'bg-slate-100 text-slate-600 ring-slate-200'],
    pending_review: ['Pending review', 'bg-sky-50 text-sky-700 ring-sky-200'],
    reopened: ['Reopened for correction', 'bg-orange-50 text-orange-700 ring-orange-200'],
    // Academic management (2026-12-23)
    active: ['Active', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    inactive: ['Inactive', 'bg-slate-100 text-slate-500 ring-slate-200'],
    assigned: ['Assigned', 'bg-sky-50 text-sky-700 ring-sky-200'],
    confirmed: ['Confirmed', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    delayed: ['Delayed', 'bg-rose-50 text-rose-700 ring-rose-200'],
    overdue: ['Overdue', 'bg-rose-50 text-rose-700 ring-rose-200'],
    no_syllabus: ['No syllabus', 'bg-slate-100 text-slate-500 ring-slate-200'],
    under: ['Under-allocated', 'bg-amber-50 text-amber-700 ring-amber-200'],
    balanced: ['Balanced', 'bg-emerald-50 text-emerald-700 ring-emerald-200'],
    high: ['High workload', 'bg-rose-50 text-rose-700 ring-rose-200']
};
export const statusLabel = (s) => TONES[s]?.[0] || s;
/** Download a file the server sends (authenticated), under `name`. */
export const download = async (dept, path, name, params = {}) => {
    const r = await teacherApi.get(`${BASE}${path}`, { params: { ...params, departmentId: dept._id }, responseType: 'blob' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(r.data); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

/** The department's examinations still running (not cancelled or archived), for the sections' pickers. */
export const useExamList = (dept) => {
    const q = useHod(dept, '/exams');
    const exams = useMemo(() => (q.data?.exams || []).filter((e) => !['cancelled', 'archived'].includes(e.status)), [q.data]);
    return { ...q, exams };
};

/** An Excel workbook made on the server from `sheets` ([{ name, rows: [[…], …] }]), saved as `filename`.xlsx. */
export const exportXlsx = async (dept, filename, sheets) => {
    const r = await teacherApi.post(`${BASE}/export/xlsx`, { filename, sheets }, { params: { departmentId: dept._id }, responseType: 'blob' });
    const { saveBlob } = await import('../../native/saveFile');
    await saveBlob(r.data, `${filename}.xlsx`, { title: filename });
};
/** A PDF of tables: `blocks` [{ heading, head: [...], body: [[...]] }], under a title and subtitle lines. */
export const exportPdf = async ({ title, lines = [], blocks, filename, landscape }) => {
    const [{ jsPDF }, { default: autoTable }, { saveBlob }] = await Promise.all([import('jspdf'), import('jspdf-autotable'), import('../../native/saveFile')]);
    const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
    doc.setFontSize(14); doc.text(title, 40, 44);
    doc.setFontSize(9); doc.setTextColor(90);
    lines.forEach((l, i) => doc.text(String(l), 40, 62 + i * 13));
    let y = 70 + lines.length * 13;
    for (const b of blocks) {
        if (b.heading) { doc.setFontSize(11); doc.setTextColor(20); doc.text(b.heading, 40, y + 6); y += 14; }
        autoTable(doc, { startY: y, head: [b.head], body: b.body.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c)))), styles: { fontSize: 8, cellPadding: 3 }, headStyles: { fillColor: [4, 120, 87] }, margin: { left: 40, right: 40 } });
        y = doc.lastAutoTable.finalY + 22;
    }
    await saveBlob(doc.output('blob'), `${filename}.pdf`, { title });
};
/** A number for a table: '—' when there is none. */
export const n2 = (v, suffix = '') => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${Math.round(v * 100) / 100}${suffix}`);
export const semLabel = (s, sec) => `Sem ${s}${sec ? ` · ${sec}` : ''}`;
/** Students' mark as a cell: AB for absent, '—' for none yet. */
export const markCell = (x) => (x === undefined ? '—' : x === null ? 'AB' : x);
