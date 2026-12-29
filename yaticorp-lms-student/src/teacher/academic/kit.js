/**
 * Academic management (HOD dashboard, 2026-12-23) — requests and labels its pages share. Server:
 * /api/teacher/campus/hod/academic (campus/academic.js) and, for a teacher's own, /api/teacher/campus/academic
 * (campus/academicTeacher.js). The page pieces (Shell, Table, Drawer…) are Exam management's (../exams/shared).
 */
import { useEffect, useState } from 'react';
import teacherApi, { messageOf } from '../teacherSession';

export const HOD = '/campus/hod/academic';
export const MINE = '/campus/academic';

/** GET a path: { data, error, loading, reload }. With `dept`, under the HOD's base for that department. */
export const useGet = (dept, path, params = {}) => {
    const [state, setState] = useState({ data: null, error: '', loading: Boolean(path) });
    const [tick, setTick] = useState(0);
    const url = dept === null ? `${MINE}${path}` : `${HOD}${path}`;
    const key = path && dept !== undefined ? `${dept?._id || ''}${url}?${JSON.stringify(params)}` : '';
    useEffect(() => {
        if (!key) { setState({ data: null, error: '', loading: false }); return undefined; }
        let live = true;
        setState((s) => ({ ...s, loading: true, error: '' }));
        teacherApi.get(url, { params: { ...params, ...(dept ? { departmentId: dept._id } : {}) } })
            .then((r) => { if (live) setState({ data: r.data, error: '', loading: false }); })
            .catch((err) => { if (live) setState({ data: null, error: messageOf(err, 'Could not load this.'), loading: false }); });
        return () => { live = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, tick]);
    return { ...state, reload: () => setTick((t) => t + 1) };
};

/** A write; resolves to the server's answer, throws { message, field, conflicts }. `dept` null: the teacher's own. */
export const send = async (dept, method, path, body, config = {}) => {
    try {
        const r = await teacherApi.request({ method, url: `${dept ? HOD : MINE}${path}`, data: body, params: dept ? { departmentId: dept._id } : {}, ...config });
        return r.data;
    } catch (err) {
        const e = new Error(messageOf(err, 'That did not work. Try again.'));
        e.field = err.response?.data?.field;
        e.conflicts = err.response?.data?.conflicts || [];
        e.status = err.response?.status;
        throw e;
    }
};

/** Upload a photo (`kind` 'photo') or a document to the CDN: { url, name, size }. */
export const upload = async (dept, file, kind = 'document') => {
    const fd = new FormData();
    fd.append('file', file);
    return send(dept, 'post', `/upload?kind=${kind}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
};

export const CATEGORIES = [['theory', 'Theory'], ['practical', 'Practical'], ['elective', 'Elective'], ['lab', 'Laboratory'], ['project', 'Project'], ['other', 'Other']];
export const categoryLabel = (c) => CATEGORIES.find((x) => x[0] === c)?.[1] || c;
export const DESIGNATIONS = ['Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer', 'Senior Lecturer', 'Guest Faculty', 'Lab Instructor', 'HOD'];
export const EMPLOYMENT = ['Permanent', 'Contract', 'Visiting', 'Guest', 'Part-time', 'Probation'];
export const LEAVE_KINDS = [['casual', 'Casual'], ['sick', 'Sick'], ['earned', 'Earned'], ['duty', 'On duty'], ['other', 'Other']];
export const ACH_KINDS = [['certificate', 'Certificate'], ['competition', 'Competition'], ['award', 'Award'], ['extracurricular', 'Extracurricular'], ['academic', 'Academic']];
export const ROLES = ['Primary', 'Co-teacher', 'Lab', 'Elective'];
export const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "2026-27" for the academic year a date falls in (June starts it). */
export const yearOf = (d) => { const x = d ? new Date(d) : null; if (!x || Number.isNaN(x.getTime())) return ''; const y = x.getMonth() >= 5 ? x.getFullYear() : x.getFullYear() - 1; return `${y}-${String((y + 1) % 100).padStart(2, '0')}`; };
export const cls = (sem, sec) => `Sem ${sem}${sec ? ` ${sec}` : ''}`;
export const byText = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'en', { numeric: true });
/** Sort rows by a key (click a header twice to reverse). */
export const sortRows = (rows, [key, dir], get = (r, k) => r[k]) => (key ? [...rows].sort((a, b) => {
    const x = get(a, key); const y = get(b, key);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : byText(x, y);
    return dir === 'desc' ? -c : c;
}) : rows);
