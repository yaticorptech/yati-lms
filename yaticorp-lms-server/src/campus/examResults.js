/**
 * Exam management, part 2 (HOD dashboard, 2026-12-23): marks verification, grading rules, results and their
 * approval and publication, backlogs, toppers and analytics. Mounted beside campus/examManagement.js on the HOD
 * router at /api/teacher/campus/hod/exam-mgmt; req.campusDept is the department.
 *
 *   GET  /marks                                each subject's marks submission, section by section
 *   GET  /marks/:examId/:subjectId?section=    the marks sheet to verify: components, totals, problems
 *   POST /marks/:examId/:subjectId/action      { section, action: verify|approve|return|lock|reopen, comment }
 *   GET|PUT /grades                            the department's grading rules
 *   GET  /results?examId=&section=             an examination's results from approved marks
 *   POST /results/:examId/action               { action: review|approve|return|publish|reopen, comment }
 *   GET  /backlogs · /toppers · /students/:id/results
 *   POST /export/xlsx                          { filename, sheets: [{ name, rows }] } → an Excel workbook
 */
const express = require('express');
const User = require('../models/User');
const C = require('./core');
const X = require('./examCommon');
const { MarkSubmission, GradeScale, ExamResult } = require('./examModels');

const { str, num, int, same } = C;

module.exports = ({ safe, bad, nope, gone, teachersOf }) => {
    const r = express.Router();
    const dept = (req) => req.campusDept;
    const org = (req) => req.organization._id;
    const who = (req) => req.admin?.name || 'Head of department';
    const deptExams = (req) => req.campus.exams.filter((e) => same(e.departmentId, dept(req)._id));
    const ownExam = (req, id) => deptExams(req).find((e) => same(e._id, id));
    /** Examinations whose marks are worked on: the department's own, created (not drafts), not cancelled or archived. */
    const working = (req) => deptExams(req).filter((e) => X.writable(e) && X.live(e) && (e.status || 'scheduled') !== 'draft');
    const teacherMap = async (req) => new Map((await teachersOf(org(req))).map((t) => [String(t._id), t]));
    const facultyOf = (s, teachers) => (s?.teacherIds || []).map((id) => teachers.get(String(id))).filter(Boolean);

    /** Tell the subject's teachers: a notice on their dashboard, and an email. */
    const tellTeachers = async (req, subject, title, lines) => {
        try {
            const { sendEmail } = require('../utils/emailService');
            const esc = require('../utils/escapeHtml');
            const escape = typeof esc === 'function' ? esc : esc.escapeHtml || ((v) => String(v));
            const all = facultyOf(subject, await teacherMap(req));
            // On their dashboard too (the bell and My exam duties), not only by email.
            const { noticeTo } = require('./examModels');
            await Promise.all(all.map((t) => noticeTo(org(req), t._id, `marks:${title}`, { kind: 'marks', title, lines, by: who(req) })));
            const teachers = all.filter((t) => t.email);
            await Promise.all(teachers.map((t) => sendEmail({
                to: t.email, toName: t.name, subject: title,
                htmlContent: `<p>Dear ${escape(t.name)},</p>${lines.map((l) => `<p>${escape(l)}</p>`).join('')}<p>Open <b>My exam duties</b> in your teacher dashboard to act on it.</p><p>— ${escape(who(req))}, ${escape(dept(req).name)}</p>`
            }).catch((e) => console.error('[exam] email', e.message))));
        } catch (e) { console.error('[exam] email', e.message); }
    };

    // ── Marks entry & verification ──────────────────────────────────────────
    r.get('/marks', safe(async (req, res) => {
        const q = req.query;
        const exams = working(req).filter((e) => (!q.examId || same(e._id, q.examId)) && (!q.semester || e.semester === Number(q.semester)) && (!q.year || e.academicYear === q.year));
        const teachers = await teacherMap(req);
        const ids = exams.map((e) => e._id);
        const [subs, entered, counts] = await Promise.all([
            MarkSubmission.find({ organizationId: org(req), examId: { $in: ids } }).lean(),
            ids.length ? User.aggregate([
                { $match: { organizationId: org(req), 'campus.departmentId': dept(req)._id, 'campus.status': 'studying', 'campus.marks.e': { $in: ids } } },
                { $unwind: '$campus.marks' }, { $match: { 'campus.marks.e': { $in: ids } } },
                { $group: { _id: { e: '$campus.marks.e', s: '$campus.marks.s', x: '$campus.section' }, n: { $sum: 1 } } }
            ]) : [],
            User.aggregate([
                { $match: { organizationId: org(req), 'campus.departmentId': dept(req)._id, 'campus.status': 'studying' } },
                { $group: { _id: { s: '$campus.semester', x: '$campus.section' }, n: { $sum: 1 } } }
            ])
        ]);
        const rows = [];
        for (const e of exams) {
            const sections = X.sectionsOf(dept(req), e);
            for (const c of X.subjectsOf(req.campus, e)) {
                if (q.subjectId && !same(c.subjectId, q.subjectId)) continue;
                const fac = facultyOf(c.subject, teachers);
                if (q.facultyId && !fac.some((t) => same(t._id, q.facultyId))) continue;
                for (const sec of sections) {
                    const students = counts.filter((x) => x._id.s === e.semester && (sec ? x._id.x === sec : !e.section || x._id.x === e.section)).reduce((t, x) => t + x.n, 0);
                    const n = Math.min(students, entered.filter((x) => same(x._id.e, e._id) && same(x._id.s, c.subjectId) && (!sec || x._id.x === sec) && (!e.section || x._id.x === e.section)).reduce((t, x) => t + x.n, 0));
                    const sub = subs.find((x) => same(x.examId, e._id) && same(x.subjectId, c.subjectId) && x.section === sec);
                    const status = X.markStatus(sub, n, students);
                    rows.push({
                        key: `${e._id}:${c.subjectId}:${sec}`, examId: e._id, exam: e.name, type: X.typeOf(e), academicYear: e.academicYear || '', semester: e.semester, section: sec,
                        subjectId: c.subjectId, subject: c.subject.name, code: c.subject.code || '', faculty: fac.map((t) => t.name).join(', '), facultyIds: fac.map((t) => t._id),
                        students, entered: n, pending: Math.max(0, students - n), maxMarks: c.maxMarks, submittedAt: sub?.submittedAt || null, approvedAt: sub?.approvedAt || null, status, comment: sub?.comment || ''
                    });
                }
            }
        }
        const shown = q.status ? rows.filter((x) => x.status === q.status) : rows;
        const n = (...s) => rows.filter((x) => s.includes(x.status)).length;
        res.json({
            rows: shown,
            summary: { total: rows.length, submitted: n('submitted', 'under_verification', 'approved', 'locked'), pending: n('not_started', 'in_progress', 'correction'), awaiting: n('submitted', 'under_verification'), approved: n('approved', 'locked') }
        });
    }));

    const markArgs = (req, res, src) => {
        const e = ownExam(req, req.params.examId);
        if (!e || !X.writable(e)) { gone(res, 'The examination'); return null; }
        const c = X.subjectsOf(req.campus, e).find((x) => same(x.subjectId, req.params.subjectId));
        if (!c) { gone(res, 'The subject'); return null; }
        const sections = X.sectionsOf(dept(req), e);
        const section = str(src.section, 10).toUpperCase();
        if (!sections.includes(section)) { bad(res, 'Choose one of the sections.', 'section'); return null; }
        return { e, c, section, sections };
    };
    /** Outliers by the interquartile rule: below Q1 − 1.5·IQR or above Q3 + 1.5·IQR (needs 5 marks or more). */
    const outliers = (values) => {
        if (values.length < 5) return { low: -Infinity, high: Infinity };
        const v = [...values].sort((a, b) => a - b);
        const q = (p) => { const i = (v.length - 1) * p; const lo = Math.floor(i); return v[lo] + (v[Math.ceil(i)] - v[lo]) * (i - lo); };
        const iqr = q(0.75) - q(0.25);
        return { low: q(0.25) - 1.5 * iqr, high: q(0.75) + 1.5 * iqr };
    };
    r.get('/marks/:examId/:subjectId', safe(async (req, res) => {
        const a = markArgs(req, res, req.query); if (!a) return;
        const scale = await X.scaleOf(org(req), dept(req)._id);
        const out = await X.computeResults({ organizationId: org(req), campus: req.campus, exam: a.e, dept: dept(req), scale, source: 'live', section: a.section });
        const sub = out.submissions.find((x) => same(x.subjectId, a.c.subjectId) && x.section === a.section) || null;
        const rows = out.students.filter((s) => !a.section || s.section === a.section).map((s) => {
            const p = s.subjects.find((y) => same(y.subjectId, a.c.subjectId));
            const approved = sub?.snapshot?.find((y) => same(y.studentId, s._id));
            return { ...p, _id: s._id, name: s.name, rollNo: s.rollNo, admissionNo: s.admissionNo, section: s.section, picture: s.picture, email: s.email, phone: s.phone, approved: approved ? { m: approved.m } : null, changed: Boolean(approved && p.has && (approved.m ?? null) !== (p.external ?? null)) };
        });
        const values = rows.filter((x) => x.has && !x.absent).map((x) => x.external);
        const fence = outliers(values);
        rows.forEach((x) => { x.flag = !x.has ? 'missing' : x.absent ? 'absent' : x.external > a.c.maxMarks || x.external < 0 ? 'invalid' : x.external < fence.low ? 'low' : x.external > fence.high ? 'high' : ''; });
        const components = rows[0]?.components.map((c) => ({ key: c.key, label: c.label, kind: c.kind, max: c.max })) || [];
        res.json({
            exam: { _id: a.e._id, name: a.e.name, type: X.typeOf(a.e), academicYear: a.e.academicYear || '', semester: a.e.semester, resultStatus: (await ExamResult.findOne({ examId: a.e._id }).select('status').lean())?.status || '' },
            subject: { _id: a.c.subjectId, name: a.c.subject.name, code: a.c.subject.code || '', maxMarks: a.c.maxMarks, passMarks: a.c.passMarks, faculty: facultyOf(a.c.subject, await teacherMap(req)).map((t) => t.name).join(', ') },
            section: a.section, components, students: rows,
            checks: { missing: rows.filter((x) => x.flag === 'missing').length, invalid: rows.filter((x) => x.flag === 'invalid').length, absent: rows.filter((x) => x.flag === 'absent').length, unusual: rows.filter((x) => ['low', 'high'].includes(x.flag)).length, internalMissing: rows.filter((x) => x.internalMissing).length },
            submission: sub ? { status: sub.status, comment: sub.comment, submittedAt: sub.submittedAt, submittedBy: sub.submittedBy, approvedAt: sub.approvedAt, approvedBy: sub.approvedBy, history: sub.history } : { status: X.markStatus(null, values.length + rows.filter((x) => x.absent).length, rows.length), history: [] }
        });
    }));
    r.post('/marks/:examId/:subjectId/action', safe(async (req, res) => {
        const a = markArgs(req, res, req.body || {}); if (!a) return;
        const action = String(req.body?.action || '');
        const comment = str(req.body?.comment, 2000);
        const key = { organizationId: org(req), examId: a.e._id, subjectId: a.c.subjectId, section: a.section };
        const sub = await MarkSubmission.findOne(key);
        const log = (status, extra = {}) => sub.history.push({ status, by: who(req), byId: req.admin._id, comment, ...extra });
        const label = `${a.c.subject.name}${a.section ? ` (section ${a.section})` : ''} — ${a.e.name}`;
        if (!sub) return bad(res, 'These marks have not been submitted by the teacher yet.');
        if (action === 'verify') {
            if (sub.status !== 'submitted') return bad(res, 'Only submitted marks can be taken up for verification.');
            sub.status = 'under_verification'; log('under_verification');
        } else if (action === 'approve') {
            if (!['submitted', 'under_verification'].includes(sub.status)) return bad(res, 'Only submitted marks can be approved.');
            const rows = await C.classList(org(req), dept(req)._id, a.e.semester, a.section || a.e.section || '', { 'campus.marks': 1 });
            const snap = [];
            for (const u of rows) {
                const m = (u.campus.marks || []).find((y) => same(y.e, a.e._id) && same(y.s, a.c.subjectId));
                if (!m) return bad(res, `${u.name} has no mark. Return the marks for correction, or the teacher enters it first.`);
                if (m.m !== null && (m.m < 0 || m.m > a.c.maxMarks)) return bad(res, `${u.name}'s mark (${m.m}) is outside 0–${a.c.maxMarks}.`);
                snap.push({ studentId: u._id, m: m.m ?? null });
            }
            const changes = sub.snapshot.length ? snap.filter((x) => { const o = sub.snapshot.find((y) => same(y.studentId, x.studentId)); return !o || (o.m ?? null) !== (x.m ?? null); })
                .map((x) => { const o = sub.snapshot.find((y) => same(y.studentId, x.studentId)); return { studentId: x.studentId, name: rows.find((u) => same(u._id, x.studentId))?.name || '', from: o?.m ?? null, to: x.m, fromAbsent: o ? o.m === null : false, toAbsent: x.m === null }; }) : [];
            sub.snapshot = snap; sub.status = 'approved'; sub.approvedAt = new Date(); sub.approvedBy = who(req); sub.approvedById = req.admin._id; sub.comment = '';
            log('approved', { changes });
        } else if (action === 'return') {
            if (!['submitted', 'under_verification'].includes(sub.status)) return bad(res, 'Only submitted marks can be returned.');
            if (!comment) return bad(res, 'Explain what the teacher should correct.', 'comment');
            sub.status = 'correction'; sub.comment = comment; log('correction');
            tellTeachers(req, a.c.subject, `Marks returned for correction: ${label}`, [`The head of department returned the marks of ${label} for correction.`, `Comments: ${comment}`]);
        } else if (action === 'lock') {
            if (sub.status !== 'approved') return bad(res, 'Only approved marks can be locked.');
            sub.status = 'locked'; log('locked');
        } else if (action === 'reopen') {
            if (!['approved', 'locked'].includes(sub.status)) return bad(res, 'Only approved marks are reopened; these can be returned instead.');
            if (!comment) return bad(res, 'Give the reason for the correction; it is kept in the audit trail.', 'comment');
            const result = await ExamResult.findOne({ examId: a.e._id }).lean();
            if (result && ['approved', 'published'].includes(result.status)) return bad(res, 'This examination’s results are approved. Reopen the results (Results & Grade Management) before correcting its marks.');
            sub.status = 'correction'; sub.comment = comment; log('reopened', {});
            tellTeachers(req, a.c.subject, `Approved marks reopened for correction: ${label}`, [`The head of department reopened the approved marks of ${label} for a correction.`, `Reason: ${comment}`, 'The approved marks stay on record; every change you make is recorded against them.']);
        } else return bad(res, 'Choose what to do with these marks.');
        await sub.save();
        const says = { verify: 'Taken up for verification.', approve: 'Marks approved. They now count towards results.', return: 'Returned to the teacher for correction; they have been emailed.', lock: 'Marks locked.', reopen: 'Reopened for correction. The teacher has been emailed; the approved marks stay on record.' };
        res.json({ message: says[action] });
    }));

    // ── Grading rules ───────────────────────────────────────────────────────
    r.get('/grades', safe(async (req, res) => res.json({ scale: await X.scaleOf(org(req), dept(req)._id), defaults: X.DEFAULT_SCALE })));
    r.put('/grades', safe(async (req, res) => {
        const b = req.body || {};
        const bands = (Array.isArray(b.bands) ? b.bands : []).map((x) => ({ grade: str(x?.grade, 10), min: num(x?.min, 0, 100), max: num(x?.max, 0, 100), points: num(x?.points, 0, 100, 0) ?? 0, classification: str(x?.classification, 40), pass: x?.pass !== false }));
        if (bands.some((x) => x.min === null || x.max === null)) return bad(res, 'Every grade needs its minimum and maximum percentage (0 to 100).', 'bands');
        const problem = X.bandProblems(bands);
        if (problem) return bad(res, problem, 'bands');
        const t = b.thresholds || {};
        const thresholds = { lowPercent: num(t.lowPercent, 0, 100), backlogs: int(t.backlogs, 1, 20), decline: num(t.decline, 1, 100) };
        if (Object.values(thresholds).some((v) => v === null)) return bad(res, 'Check the thresholds: low marks 0–100%, backlogs 1–20, decline 1–100 points.', 'thresholds');
        await GradeScale.findOneAndUpdate({ organizationId: org(req), departmentId: dept(req)._id }, { $set: { bands: bands.sort((x, y) => y.min - x.min), rankBy: ['total', 'gpa'].includes(b.rankBy) ? b.rankBy : 'percentage', rankFailed: b.rankFailed === true, thresholds, by: who(req) } }, { upsert: true });
        res.json({ message: 'Grading rules saved. Results and analytics now use them.' });
    }));

    // ── Results ─────────────────────────────────────────────────────────────
    /** Where an exam's results stand: the saved status, else processing (marks still to approve) or pending review. */
    const resultState = (doc, out) => {
        const ready = out.summary.students > 0 && out.summary.incomplete === 0;
        return { status: doc?.status || (ready ? 'pending_review' : 'processing'), ready };
    };
    const readiness = (req, e, out) => {
        const sections = X.sectionsOf(dept(req), e);
        return X.subjectsOf(req.campus, e).flatMap((c) => sections.map((sec) => {
            const sub = out.submissions.find((x) => same(x.subjectId, c.subjectId) && x.section === sec);
            return { subjectId: c.subjectId, subject: c.subject.name, code: c.subject.code || '', section: sec, status: sub?.status || 'not_submitted', approved: Boolean(sub && ['approved', 'locked'].includes(sub.status)) };
        }));
    };
    r.get('/results', safe(async (req, res) => {
        const e = ownExam(req, req.query.examId);
        if (!e) return gone(res, 'The examination');
        const scale = await X.scaleOf(org(req), dept(req)._id);
        const section = str(req.query.section, 10).toUpperCase();
        const out = await X.computeResults({ organizationId: org(req), campus: req.campus, exam: e, dept: dept(req), scale, source: 'approved', section });
        const doc = await ExamResult.findOne({ organizationId: org(req), examId: e._id }).lean();
        const ready = readiness(req, e, out);
        const state = resultState(doc, { ...out, summary: { ...out.summary, incomplete: ready.some((x) => !x.approved) ? 1 : out.summary.incomplete } });
        res.json({
            exam: { _id: e._id, name: e.name, type: X.typeOf(e), kind: e.kind, academicYear: e.academicYear || '', semester: e.semester, section: e.section || '', startDate: X.startOf(e), endDate: X.endOf(e), published: Boolean(e.published), writable: X.writable(e) },
            department: { name: dept(req).name, code: dept(req).code },
            institution: { name: req.campusOrg?.name || '', logo: req.campusOrg?.logo || '', address: req.campusOrg?.address || '' },
            status: state.status, history: doc?.history || [], approvedAt: doc?.approvedAt || null, approvedBy: doc?.approvedBy || '', publishedAt: doc?.publishedAt || null,
            readiness: ready, scale: { bands: scale.bands, rankBy: scale.rankBy, saved: scale.saved }, ...out, submissions: undefined
        });
    }));
    r.post('/results/:examId/action', safe(async (req, res) => {
        const e = ownExam(req, req.params.examId);
        if (!e) return gone(res, 'The examination');
        if (!X.writable(e)) return nope(res, 'Semester exam results are published by the examination board.');
        const action = String(req.body?.action || '');
        const comment = str(req.body?.comment, 2000);
        const scale = await X.scaleOf(org(req), dept(req)._id);
        const out = await X.computeResults({ organizationId: org(req), campus: req.campus, exam: e, dept: dept(req), scale, source: 'approved' });
        const ready = readiness(req, e, out);
        const unapproved = ready.filter((x) => !x.approved);
        let doc = await ExamResult.findOne({ organizationId: org(req), examId: e._id });
        const cur = doc?.status || (unapproved.length || out.summary.incomplete ? 'processing' : 'pending_review');
        const blockers = () => (unapproved.length ? `${unapproved.length} subject marks sheet${unapproved.length === 1 ? ' is' : 's are'} not approved (${unapproved.slice(0, 3).map((x) => `${x.code || x.subject}${x.section ? ` ${x.section}` : ''}`).join(', ')}${unapproved.length > 3 ? '…' : ''}).`
            : out.summary.incomplete ? `${out.summary.incomplete} student${out.summary.incomplete === 1 ? ' has' : 's have'} missing marks.` : out.summary.students ? '' : 'There are no students in this class.');
        if (!doc) doc = new ExamResult({ organizationId: org(req), departmentId: dept(req)._id, examId: e._id, status: 'under_review' });
        const log = (status) => doc.history.push({ status, by: who(req), byId: req.admin._id, comment });
        let says;
        if (action === 'review') {
            if (!['pending_review', 'reopened'].includes(cur)) return bad(res, cur === 'processing' ? `Results are still processing: ${blockers()}` : 'These results are already past review.');
            if (blockers()) return bad(res, blockers());
            doc.status = 'under_review'; log('under_review'); says = 'Results are under review.';
        } else if (action === 'approve') {
            if (!['pending_review', 'under_review', 'reopened'].includes(cur)) return bad(res, cur === 'processing' ? `Results cannot be approved yet: ${blockers()}` : 'These results are already approved.');
            if (blockers()) return bad(res, `Results cannot be approved: ${blockers()}`);
            doc.status = 'approved'; doc.approvedAt = new Date(); doc.approvedBy = who(req); doc.summary = out.summary; log('approved'); says = 'Results approved. Publish them when students should see them.';
        } else if (action === 'return') {
            if (!['pending_review', 'under_review'].includes(cur)) return bad(res, 'Only results in review are returned for correction.');
            if (!comment) return bad(res, 'Explain what needs correcting.', 'comment');
            doc.status = 'reopened'; log('reopened'); says = 'Results returned for correction. Reopen the affected marks in Marks Entry & Verification.';
        } else if (action === 'publish') {
            if (cur !== 'approved') return bad(res, 'Approve the results before publishing them.');
            if (blockers()) return bad(res, `Results cannot be published: ${blockers()}`);
            doc.status = 'published'; doc.publishedAt = new Date(); doc.publishedBy = who(req); log('published');
            await C.setItem(org(req), 'exams', e._id, { published: true, publishedAt: new Date() });
            says = 'Results published. Each student now sees their own marks.';
        } else if (action === 'reopen') {
            if (!['approved', 'published'].includes(cur)) return bad(res, 'Only approved or published results are reopened.');
            if (!comment) return bad(res, 'Give the reason for reopening; it is kept in the history.', 'comment');
            doc.status = 'reopened'; log('reopened');
            if (e.published) await C.setItem(org(req), 'exams', e._id, { published: false, publishedAt: null });
            says = e.published ? 'Results reopened and withdrawn from students until they are published again.' : 'Results reopened for correction.';
        } else return bad(res, 'Choose what to do with the results.');
        await doc.save();
        res.json({ message: says });
    }));

    // ── Across examinations: backlogs, toppers, a student's results, analytics ──
    /** Results of every examination in scope. Finalized: the department's approved or published results, and
     * the board's published semester exams. `all`: also those not finalized yet, from the marks as entered. */
    const scopeResults = async (req, { year, semester, examId, all, final }) => {
        const scale = await X.scaleOf(org(req), dept(req)._id);
        const docs = await ExamResult.find({ organizationId: org(req), departmentId: dept(req)._id }).lean();
        const exams = deptExams(req).filter((e) => X.live(e) && (e.status || 'scheduled') !== 'draft' && (!year || e.academicYear === year) && (!semester || e.semester === Number(semester)) && (!examId || same(e._id, examId)));
        const list = [];
        for (const e of exams) {
            const doc = docs.find((d) => same(d.examId, e._id));
            const finalized = X.writable(e) ? Boolean(doc && ['approved', 'published'].includes(doc.status)) : Boolean(e.published);
            if (!finalized && !all) continue;
            if (final && (X.writable(e) || !finalized)) continue; // final results only: published semester exams, never internal assessments
            const out = await X.computeResults({ organizationId: org(req), campus: req.campus, exam: e, dept: dept(req), scale, source: finalized && X.writable(e) ? 'approved' : 'live' });
            list.push({ exam: e, finalized, out, date: X.startOf(e) || String(e.createdAt || '').slice(0, 10) });
        }
        list.sort((a, b) => a.date.localeCompare(b.date));
        return { scale, list, skipped: exams.length - list.length };
    };
    const examInfo = (x) => ({ _id: x.exam._id, name: x.exam.name, type: X.typeOf(x.exam), academicYear: x.exam.academicYear || '', semester: x.exam.semester, finalized: x.finalized, date: x.date });

    r.get('/backlogs', safe(async (req, res) => {
        const q = req.query;
        const { list } = await scopeResults(req, { year: q.year, semester: q.semester, examId: q.examId, final: true });
        const rows = []; const count = new Map();
        for (const x of list) {
            for (const s of x.out.students) {
                for (const p of s.subjects) {
                    if (p.passed !== false || (q.subjectId && !same(p.subjectId, q.subjectId))) continue;
                    rows.push({ key: `${x.exam._id}:${s._id}:${p.subjectId}`, studentId: s._id, name: s.name, rollNo: s.rollNo, section: s.section, subjectId: p.subjectId, subject: p.name, code: p.code, semester: x.exam.semester, examId: x.exam._id, exam: x.exam.name, academicYear: x.exam.academicYear || '', marks: p.absent ? null : p.external, total: p.total, max: p.max, passMarks: p.passMarks, absent: p.absent, finalized: x.finalized });
                    count.set(String(s._id), (count.get(String(s._id)) || 0) + 1);
                }
            }
        }
        rows.forEach((x) => { x.backlogs = count.get(String(x.studentId)); });
        res.json({ rows: rows.sort((a, b) => b.backlogs - a.backlogs || String(a.rollNo).localeCompare(String(b.rollNo), 'en', { numeric: true })), students: count.size });
    }));

    r.get('/toppers', safe(async (req, res) => {
        const q = req.query;
        const { list, scale } = await scopeResults(req, { year: q.year, semester: q.semester, examId: q.examId, final: true });
        const by = new Map();
        for (const x of list) for (const s of x.out.students.filter((y) => y.complete)) {
            const v = by.get(String(s._id)) || { _id: s._id, name: s.name, rollNo: s.rollNo, section: s.section, semester: x.exam.semester, total: 0, max: 0, exams: 0, backlogs: 0, gpa: [] };
            v.total += s.total; v.max += s.max; v.exams += 1; v.backlogs += s.backlogs; if (s.gpa !== null) v.gpa.push(s.gpa);
            by.set(String(s._id), v);
        }
        const key = scale.rankBy === 'total' ? (s) => s.total : scale.rankBy === 'gpa' ? (s) => s.gpa : (s) => s.percent;
        const rows = [...by.values()].map((v) => ({ ...v, percent: v.max ? X.r2((v.total / v.max) * 100) : 0, gpa: v.gpa.length ? X.r2(v.gpa.reduce((t, n) => t + n, 0) / v.gpa.length) : null }))
            .map((v) => ({ ...v, grade: X.bandFor(scale, v.percent).grade }))
            .filter((v) => scale.rankFailed || !v.backlogs).sort((a, b) => key(b) - key(a));
        rows.forEach((s, i) => { s.rank = i && key(s) === key(rows[i - 1]) ? rows[i - 1].rank : i + 1; });
        res.json({ toppers: rows.slice(0, 50), exams: list.map(examInfo), rankBy: scale.rankBy });
    }));

    r.get('/students/:id/results', safe(async (req, res) => {
        if (!C.idOk(req.params.id)) return gone(res, 'The student');
        const u = await User.findOne({ _id: req.params.id, organizationId: org(req), 'campus.departmentId': dept(req)._id }, C.STUDENT_FIELDS).lean();
        if (!u) return gone(res, 'The student');
        const { list } = await scopeResults(req, { all: true });
        res.json({
            student: C.studentRow(u),
            results: list.map((x) => ({ exam: examInfo(x), result: x.out.students.find((s) => same(s._id, u._id)) || null })).filter((x) => x.result)
        });
    }));


    // ── Excel ───────────────────────────────────────────────────────────────
    r.post('/export/xlsx', safe(async (req, res) => {
        const XLSX = require('xlsx');
        const sheets = Array.isArray(req.body?.sheets) ? req.body.sheets.slice(0, 10) : [];
        if (!sheets.length) return bad(res, 'Nothing to export.');
        const wb = XLSX.utils.book_new();
        sheets.forEach((s, i) => {
            const rows = (Array.isArray(s.rows) ? s.rows : []).slice(0, 20000).map((row) => (Array.isArray(row) ? row.slice(0, 100).map((c) => (typeof c === 'number' ? c : str(c, 500))) : []));
            XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows.length ? rows : [['No data']]), (str(s.name, 31) || `Sheet ${i + 1}`).replace(/[\\/?*[\]:]/g, ' '));
        });
        const name = (str(req.body?.filename, 80) || 'export').replace(/[^\w.-]+/g, '_');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsx"`);
        res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    }));

    return r;
};
