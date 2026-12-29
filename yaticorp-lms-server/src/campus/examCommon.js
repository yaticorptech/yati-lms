/**
 * Exam management (HOD dashboard and the teachers' exam duties, 2026-12-23): what its sections share — an
 * examination's subjects with their own marks, its sections, its status from its dates, the department's grading
 * rules, a marks submission's state, and the result calculation every section reads (results, analytics, the
 * marks verification sheet), so a mark counts the same way everywhere.
 */
const User = require('../models/User');
const C = require('./core');
const { MarkSubmission, GradeScale, Assessment } = require('./examModels');

const { same } = C;
// Offered in the list; the head can also type their own (2026-12-23, the user).
const TYPES = ['Internal Assessment 1', 'Internal Assessment 2', 'Internal Assessment 3', 'Internal Assessment 4', 'Model Examination', 'Semester Examination', 'Practical Examination', 'Supplementary Examination', 'Other'];

const scheduleDates = (e) => (e.schedule || []).map((x) => x.date).filter(Boolean).sort();
const startOf = (e) => e.startDate || scheduleDates(e)[0] || '';
const endOf = (e) => e.endDate || scheduleDates(e).slice(-1)[0] || '';
const live = (e) => !['cancelled', 'archived'].includes(e.status || 'scheduled');
const writable = (e) => e.kind !== 'semester';
const typeOf = (e) => e.type || (e.kind === 'semester' ? 'Semester Examination' : 'Internal Assessment 1');
/** Draft, cancelled and archived as set; otherwise from the dates: scheduled (upcoming), ongoing or completed. */
const statusOf = (e) => {
    const s = e.status || 'scheduled';
    if (s !== 'scheduled') return s;
    const t = C.today(); const a = startOf(e); const b = endOf(e);
    if (!a || t < a) return 'scheduled';
    return b && t > b ? 'completed' : 'ongoing';
};
/** The exam's subjects with their own marks and duration (or the exam's, for an exam set up before subject-wise settings). */
const subjectsOf = (campus, e) => {
    if ((e.subjects || []).length) {
        return e.subjects.map((x) => { const s = campus.subjects.find((o) => same(o._id, x.subjectId)); return s ? { ...x, subject: s } : null; }).filter(Boolean);
    }
    return C.examSubjects(campus, e).map((s) => ({ subjectId: s._id, maxMarks: e.maxMarks, passMarks: e.passMarks, duration: e.duration || 180, mode: s.kind === 'practical' ? 'practical' : 'theory', subject: s }));
};
/** The sections an exam's marks are entered and submitted in: its own, each of the department's, or one ('') for all. */
const sectionsOf = (dept, e) => (e.section ? [e.section] : (dept?.sections || []).length > 1 ? dept.sections : ['']);
const sectionKey = (sections, studentSection) => (sections.length === 1 && !sections[0] ? '' : studentSection || '');

// ── Grading rules ───────────────────────────────────────────────────────────
// Offered until the department saves its own (Results → Grade management); the 10-point scale the campus
// marks cards have used, with a pass mark of 35%.
const DEFAULT_BANDS = [
    { grade: 'O', min: 90, max: 100, points: 10, classification: 'Distinction', pass: true },
    { grade: 'A+', min: 80, max: 90, points: 9, classification: 'Distinction', pass: true },
    { grade: 'A', min: 70, max: 80, points: 8, classification: 'Distinction', pass: true },
    { grade: 'B+', min: 60, max: 70, points: 7, classification: 'First class', pass: true },
    { grade: 'B', min: 55, max: 60, points: 6, classification: 'Second class', pass: true },
    { grade: 'C', min: 50, max: 55, points: 5, classification: 'Second class', pass: true },
    { grade: 'P', min: 35, max: 50, points: 4, classification: 'Pass', pass: true },
    { grade: 'F', min: 0, max: 35, points: 0, classification: 'Fail', pass: false }
];
const DEFAULT_SCALE = { bands: DEFAULT_BANDS, rankBy: 'percentage', rankFailed: false, thresholds: { lowPercent: 40, backlogs: 2, decline: 10 }, saved: false };
const scaleOf = async (organizationId, departmentId) => {
    const s = await GradeScale.findOne({ organizationId, departmentId }).lean();
    return s ? { ...DEFAULT_SCALE, ...s, thresholds: { ...DEFAULT_SCALE.thresholds, ...(s.thresholds || {}) }, saved: true } : DEFAULT_SCALE;
};
/** The band a percentage falls in: min inclusive, max exclusive, except the top band, which holds 100. */
const bandFor = (scale, percent) => {
    const bands = [...scale.bands].sort((a, b) => b.min - a.min);
    return bands.find((b) => percent >= b.min && (percent < b.max || (b.max >= 100 && percent <= 100))) || bands[bands.length - 1];
};
/** Problems with a set of bands: they must cover 0–100 with no gap or overlap, each grade once, one pass and one fail. */
const bandProblems = (bands) => {
    if (!bands.length) return 'Add the grades.';
    const sorted = [...bands].sort((a, b) => a.min - b.min);
    const names = new Set();
    for (const b of sorted) {
        if (!b.grade) return 'Name every grade.';
        if (names.has(b.grade.toUpperCase())) return `${b.grade} is listed twice.`;
        names.add(b.grade.toUpperCase());
        if (!(b.max > b.min)) return `${b.grade}: the maximum must be above the minimum.`;
    }
    if (sorted[0].min !== 0) return `The lowest grade must start at 0%, not ${sorted[0].min}%.`;
    for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i].min > sorted[i - 1].max) return `Nothing covers ${sorted[i - 1].max}% to ${sorted[i].min}% (between ${sorted[i - 1].grade} and ${sorted[i].grade}).`;
        if (sorted[i].min < sorted[i - 1].max) return `${sorted[i - 1].grade} and ${sorted[i].grade} overlap (${sorted[i].min}% to ${sorted[i - 1].max}%).`;
    }
    if (sorted[sorted.length - 1].max !== 100) return `The top grade must end at 100%, not ${sorted[sorted.length - 1].max}%.`;
    if (!sorted.some((b) => b.pass)) return 'At least one grade must be a pass.';
    if (!sorted.some((b) => !b.pass)) return 'At least one grade must be a fail.';
    return '';
};

// ── Marks submissions ───────────────────────────────────────────────────────
const LOCKED = ['submitted', 'under_verification', 'approved', 'locked'];
/** A subject's marks state for a section: the submission's, or from how many marks are in. */
const markStatus = (sub, entered, students) => (sub ? sub.status : entered ? 'in_progress' : 'not_started');

// ── Results ─────────────────────────────────────────────────────────────────
const r2 = (n) => Math.round(n * 100) / 100;
/**
 * The results of an examination. `source`: 'approved' reads each subject's approved marks (the snapshot taken
 * when the head approved them) — what results and analytics use; 'live' reads the marks as entered now (the
 * verification sheet; the examination board's semester exams, which have no department approval).
 * Each subject: its exam marks ("external"), plus the internal components linked to this examination
 * (Internal Assessment & Assignments, by examination), each out of its own maximum.
 */
const computeResults = async ({ organizationId, campus, exam, dept, scale, source = 'approved', section = '' }) => {
    const subjects = subjectsOf(campus, exam);
    const sections = sectionsOf(dept, exam);
    const [students, subs, linked] = await Promise.all([
        C.classList(organizationId, exam.departmentId, exam.semester, section || exam.section || '', { 'campus.marks': 1 }),
        MarkSubmission.find({ organizationId, examId: exam._id }).lean(),
        Assessment.find({ organizationId, examId: exam._id }).lean()
    ]);
    const failGrade = [...scale.bands].filter((b) => !b.pass).sort((a, b) => a.min - b.min)[0]?.grade || 'F';
    const approvedOf = (subjectId, sec) => subs.find((x) => same(x.subjectId, subjectId) && x.section === sec && ['approved', 'locked'].includes(x.status));
    const rows = students.map((u) => {
        const sec = sectionKey(sections, u.campus?.section);
        let total = 0; let max = 0; let credits = 0; let weighted = 0; let complete = true; let backlogs = 0;
        const failed = []; const missing = [];
        const per = subjects.map((x) => {
            let has = false; let m = null;
            if (source === 'approved' && writable(exam)) {
                const sub = approvedOf(x.subjectId, sec);
                const snap = sub?.snapshot.find((y) => same(y.studentId, u._id));
                if (snap) { has = true; m = snap.m; }
            } else {
                const mk = (u.campus?.marks || []).find((y) => same(y.e, exam._id) && same(y.s, x.subjectId));
                if (mk) { has = true; m = mk.m ?? null; }
            }
            const components = linked.filter((a) => same(a.subjectId, x.subjectId) && (!a.section || a.section === u.campus?.section)).map((a) => {
                const en = a.entries.find((y) => same(y.studentId, u._id));
                return { key: String(a._id), label: a.title, kind: a.kind, max: a.maxMarks, marks: en ? (en.absent ? 0 : en.marks) : null, absent: Boolean(en?.absent), missing: !en || (en.marks === null && !en.absent) };
            });
            const internal = r2(components.reduce((t, c) => t + (c.marks || 0), 0));
            const internalMax = components.reduce((t, c) => t + c.max, 0);
            const absent = has && m === null;
            const external = has && !absent ? m : 0;
            const sTotal = r2(external + internal); const sMax = x.maxMarks + internalMax;
            const percent = sMax ? r2((sTotal / sMax) * 100) : 0;
            const band = bandFor(scale, percent);
            const passed = has && !absent && m >= x.passMarks && band.pass;
            if (!has) { complete = false; missing.push(x.subject.code || x.subject.name); }
            if (has && !passed) { backlogs += 1; failed.push(x.subject.code || x.subject.name); }
            total += sTotal; max += sMax;
            if (has) { credits += x.subject.credits || 0; weighted += (x.subject.credits || 0) * (passed ? band.points : 0); }
            return {
                subjectId: x.subjectId, code: x.subject.code || '', name: x.subject.name, credits: x.subject.credits || 0, mode: x.mode,
                external: has ? (absent ? null : m) : undefined, externalMax: x.maxMarks, passMarks: x.passMarks, components, internal, internalMax,
                total: sTotal, max: sMax, percent, grade: has ? (passed || !band.pass ? band.grade : failGrade) : '', points: passed ? band.points : 0,
                passed: has ? passed : null, absent, has, internalMissing: components.some((c) => c.missing)
            };
        });
        const percent = max ? r2((total / max) * 100) : 0;
        const band = bandFor(scale, percent);
        const result = !complete ? 'Incomplete' : backlogs ? 'Fail' : 'Pass';
        return {
            ...C.studentRow(u), subjects: per, total: r2(total), max, percent, gpa: credits ? r2(weighted / credits) : null,
            grade: complete ? (backlogs ? failGrade : band.grade) : '', classification: complete ? (backlogs ? 'Fail' : band.classification) : '',
            backlogs, failed, missing, complete, result, rank: null
        };
    });
    // Ranks: by the configured measure; equal scores share a rank. Failed students are ranked only if configured.
    const key = scale.rankBy === 'total' ? (s) => s.total : scale.rankBy === 'gpa' ? (s) => s.gpa || 0 : (s) => s.percent;
    const ranked = rows.filter((s) => s.complete && (scale.rankFailed || !s.backlogs)).sort((a, b) => key(b) - key(a));
    ranked.forEach((s, i) => { s.rank = i && key(s) === key(ranked[i - 1]) ? ranked[i - 1].rank : i + 1; });
    const done = rows.filter((s) => s.complete);
    const summary = {
        students: rows.length, processed: done.length, passed: done.filter((s) => !s.backlogs).length, failed: done.filter((s) => s.backlogs).length,
        incomplete: rows.length - done.length, average: done.length ? r2(done.reduce((t, s) => t + s.percent, 0) / done.length) : null,
        backlogs: rows.reduce((t, s) => t + s.backlogs, 0)
    };
    const subjectStats = subjects.map((x) => {
        const list = rows.map((s) => s.subjects.find((y) => same(y.subjectId, x.subjectId))).filter((y) => y?.has);
        const sat = list.filter((y) => !y.absent);
        const pct = sat.map((y) => y.percent);
        return {
            subjectId: x.subjectId, code: x.subject.code || '', name: x.subject.name, credits: x.subject.credits || 0, max: x.maxMarks + (list[0]?.internalMax || 0), externalMax: x.maxMarks,
            students: rows.length, entered: list.length, appeared: sat.length, absent: list.length - sat.length,
            passed: list.filter((y) => y.passed).length, failed: list.filter((y) => y.passed === false).length,
            highest: sat.length ? Math.max(...sat.map((y) => y.total)) : null, lowest: sat.length ? Math.min(...sat.map((y) => y.total)) : null,
            average: sat.length ? r2(sat.reduce((t, y) => t + y.total, 0) / sat.length) : null, averagePercent: pct.length ? r2(pct.reduce((t, n) => t + n, 0) / pct.length) : null,
            passPercent: list.length ? r2((list.filter((y) => y.passed).length / list.length) * 100) : null
        };
    });
    return { students: rows, subjects: subjectStats, summary, sections, submissions: subs };
};

// ── Question paper files and assessment progress (the HOD's pages and the teachers' exam duties) ──
const PAPER_FILE = { 'application/pdf': [0x25, 0x50, 0x44, 0x46], 'application/msword': [0xd0, 0xcf, 0x11, 0xe0], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [0x50, 0x4b, 0x03, 0x04] };
/** Express middleware taking one `file` (PDF or Word, 10 MB at most); `bad` answers a refused file. */
const paperUpload = (bad) => {
    const multer = require('multer');
    const upload = multer({
        storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 },
        fileFilter: (_req, file, cb) => { const ok = Boolean(PAPER_FILE[file.mimetype]); cb(ok ? null : new Error('Upload the question paper as a PDF or a Word document.'), ok); }
    }).single('file');
    return (req, res, next) => upload(req, res, (err) => (err ? bad(res, err.code === 'LIMIT_FILE_SIZE' ? 'That file is over 10 MB.' : err.message, 'file') : next()));
};
/** The file really is what its type says (its first bytes). */
const paperFileOk = (f) => { const sig = PAPER_FILE[f.mimetype]; return Boolean(sig && sig.every((b, i) => f.buffer[i] === b)); };
const progressOf = (a, students) => {
    const evaluated = a.entries.filter((x) => (x.marks !== null && x.marks !== undefined) || x.absent).length;
    const submitted = a.entries.filter((x) => x.submitted).length;
    return { students, submitted, pending: Math.max(0, students - submitted), evaluated, percent: students ? Math.round((Math.min(evaluated, students) / students) * 100) : 0 };
};

/** Each section's students for an exam: { section: count }. */
const classCounts = async (organizationId, exam, dept) => {
    const rows = await User.aggregate([
        { $match: C.classFilter(organizationId, exam.departmentId, exam.semester, exam.section || '') },
        { $group: { _id: '$campus.section', n: { $sum: 1 } } }
    ]);
    const sections = sectionsOf(dept, exam);
    return Object.fromEntries(sections.map((x) => [x, rows.filter((r) => !x || r._id === x).reduce((t, r) => t + r.n, 0)]));
};

module.exports = {
    TYPES, startOf, endOf, live, writable, typeOf, statusOf, subjectsOf, sectionsOf, sectionKey, DEFAULT_BANDS, DEFAULT_SCALE, scaleOf, bandFor, bandProblems,
    LOCKED, markStatus, computeResults, classCounts, r2, paperUpload, paperFileOk, progressOf
};
