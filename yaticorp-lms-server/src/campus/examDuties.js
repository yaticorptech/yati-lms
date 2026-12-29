/**
 * A teacher's exam duties (2026-12-23), the faculty side of Exam management: only the subjects the department
 * gave this teacher (Subject.teacherIds). Marks are entered and submitted by the subject's teachers; the invigilator
 * chosen in a published timetable only supervises that paper (2026-12-23, the user). Mounted on the teacher router at /api/teacher/campus/exam-duties.
 *
 *   GET  /                       papers I invigilate, my subjects' exam dates, marks to enter and
 *                                submit, question papers, assessments
 *   POST /marks/submit           { examId, subjectId, section } → submitted for the head's verification
 *   POST /papers                 upload a question paper for one of my subjects (multipart: file + fields)
 *   PUT  /papers/:id             replace its file or details and resubmit (not while approved or in review)
 *   GET  /papers/:id/file        my own paper's file
 *   GET  /notices · POST /notices/read   my exam notifications (dashboard bell), and marking them read
 *   POST /assessments            add a test, assignment, seminar, project or practical I conducted for my subject
 *   PUT  /assessments/:id        edit it · DELETE /assessments/:id  remove it (2026-12-23, the user: teachers add
 *                                what they conducted; the head's Internal Assessment page shows it)
 *   GET  /assessments/:id        an assessment of my subject, with its students
 *   PUT  /assessments/:id/entries  { entries } its marks
 * Marks themselves are entered on the existing sheet (GET|PUT /campus/marks/sheet), which refuses changes while
 * a submission is with the head or approved.
 */
const express = require('express');
const User = require('../models/User');
const C = require('./core');
const X = require('./examCommon');
const { ExamPaper, ExamPaperFile, Assessment, MarkSubmission, ExamNotice } = require('./examModels');

const { str, int, num, same, ObjectId } = C;

module.exports = ({ safe, bad, nope, gone, canTeach }) => {
    const r = express.Router();
    const org = (req) => req.organization._id;
    const me = (req) => req.admin._id;
    const mySubjects = (req) => req.campus.subjects.filter((s) => (s.teacherIds || []).length && canTeach(req, s));
    const isMine = (req, id) => mySubjects(req).some((s) => same(s._id, id));
    const deptOf = (req, id) => C.find(req.campus, 'departments', id);
    /** The examinations a teacher works on: department ones (internal), created, not cancelled or archived. */
    const workExams = (req) => req.campus.exams.filter((e) => X.writable(e) && X.live(e) && (e.status || 'scheduled') !== 'draft');
    const examOf = (req, id) => workExams(req).find((e) => same(e._id, id));
    const myConf = (req, e, subjectId) => X.subjectsOf(req.campus, e).find((x) => same(x.subjectId, subjectId) && isMine(req, x.subjectId));

    r.get('/', safe(async (req, res) => {
        const subjects = mySubjects(req);
        const exams = workExams(req);
        const ids = exams.map((e) => e._id);
        const subIds = subjects.map((s) => s._id);
        const [subs, papers, assessments, entered, counts] = await Promise.all([
            MarkSubmission.find({ organizationId: org(req), examId: { $in: ids }, subjectId: { $in: subIds } }).lean(),
            ExamPaper.find({ organizationId: org(req), subjectId: { $in: subIds } }).sort({ updatedAt: -1 }).lean(),
            Assessment.find({ organizationId: org(req), subjectId: { $in: subIds } }).sort({ date: -1, createdAt: -1 }).lean(),
            ids.length && subIds.length ? User.aggregate([
                { $match: { organizationId: org(req), 'campus.status': 'studying', 'campus.marks.e': { $in: ids } } },
                { $unwind: '$campus.marks' }, { $match: { 'campus.marks.e': { $in: ids }, 'campus.marks.s': { $in: subIds } } },
                { $group: { _id: { e: '$campus.marks.e', s: '$campus.marks.s', x: '$campus.section' }, n: { $sum: 1 } } }
            ]) : [],
            User.aggregate([
                { $match: { organizationId: org(req), 'campus.departmentId': { $ne: null }, 'campus.status': 'studying' } },
                { $group: { _id: { d: '$campus.departmentId', s: '$campus.semester', x: '$campus.section' }, n: { $sum: 1 } } }
            ])
        ]);
        const marks = []; const paperRows = [];
        for (const e of exams) {
            const dept = deptOf(req, e.departmentId);
            const sections = X.sectionsOf(dept, e);
            for (const c of X.subjectsOf(req.campus, e)) {
                if (!subjects.some((s) => same(s._id, c.subjectId))) continue;
                for (const sec of sections) {
                    const inSec = (x) => (sec ? x === sec : !e.section || x === e.section);
                    const students = counts.filter((x) => same(x._id.d, e.departmentId) && x._id.s === e.semester && inSec(x._id.x)).reduce((t, x) => t + x.n, 0);
                    const n = Math.min(students, entered.filter((x) => same(x._id.e, e._id) && same(x._id.s, c.subjectId) && inSec(x._id.x)).reduce((t, x) => t + x.n, 0));
                    const sub = subs.find((x) => same(x.examId, e._id) && same(x.subjectId, c.subjectId) && x.section === sec);
                    marks.push({
                        key: `${e._id}:${c.subjectId}:${sec}`, examId: e._id, exam: e.name, type: X.typeOf(e), semester: e.semester, section: sec, department: dept?.name || '',
                        subjectId: c.subjectId, subject: c.subject.name, code: c.subject.code || '', maxMarks: c.maxMarks, passMarks: c.passMarks, startDate: X.startOf(e), endDate: X.endOf(e),
                        students, entered: n, status: X.markStatus(sub, n, students), comment: sub?.comment || '', submittedAt: sub?.submittedAt || null, approvedAt: sub?.approvedAt || null,
                        history: (sub?.history || []).map((h) => ({ status: h.status, by: h.by, at: h.at, comment: h.comment, changes: (h.changes || []).length }))
                    });
                }
                const p = papers.find((x) => same(x.examId, e._id) && same(x.subjectId, c.subjectId));
                paperRows.push(p ? null : { _id: `none:${e._id}:${c.subjectId}`, examId: e._id, exam: e.name, subjectId: c.subjectId, subject: c.subject.name, code: c.subject.code || '', semester: e.semester, totalMarks: c.maxMarks, duration: c.duration, status: 'not_submitted', history: [], file: null, title: '' });
            }
        }
        for (const p of papers) {
            const e = req.campus.exams.find((x) => same(x._id, p.examId));
            const s = C.find(req.campus, 'subjects', p.subjectId);
            paperRows.push({ _id: p._id, examId: p.examId, exam: e?.name || '(examination removed)', subjectId: p.subjectId, subject: s?.name || '', code: s?.code || '', semester: p.semester, title: p.title, totalMarks: p.totalMarks, duration: p.duration, instructions: p.instructions, status: p.status, submittedAt: p.submittedAt, file: p.file?.name ? p.file : null, history: p.history || [], mine: same(p.facultyId, me(req)) });
        }
        // Published timetables: the papers I invigilate, and my subjects' papers (any department).
        const published = req.campus.exams.filter((e) => X.live(e) && (e.status || 'scheduled') !== 'draft' && e.timetablePublished);
        const slot = (e, x, role) => {
            const s = C.find(req.campus, 'subjects', x.subjectId);
            return { key: `${role}:${e._id}:${x.subjectId}`, role, examId: e._id, exam: e.name, type: X.typeOf(e), semester: e.semester, section: e.section || '', department: deptOf(req, e.departmentId)?.name || '',
                subjectId: x.subjectId, subject: s?.name || '', code: s?.code || '', date: x.date, start: x.start, end: x.end, room: x.room || '', instructions: x.instructions || '', publishedAt: e.timetablePublishedAt || null };
        };
        const duties = [
            ...published.flatMap((e) => (e.schedule || []).filter((x) => same(x.invigilatorId, me(req))).map((x) => slot(e, x, 'incharge'))),
            ...published.flatMap((e) => (e.schedule || []).filter((x) => subjects.some((s) => same(s._id, x.subjectId))).map((x) => slot(e, x, 'subject')))
        ].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
        const classSize = (a) => counts.filter((x) => same(x._id.d, a.departmentId) && x._id.s === a.semester && (!a.section || x._id.x === a.section)).reduce((t, x) => t + x.n, 0);
        res.json({
            today: C.today(), duties,
            subjects: subjects.map((s) => ({ _id: s._id, name: s.name, code: s.code || '', semester: s.semester, departmentId: s.departmentId, department: deptOf(req, s.departmentId)?.name || '', sections: deptOf(req, s.departmentId)?.sections || [] })),
            // Examinations an assessment can count towards: those of my subjects' departments and semesters.
            exams: exams.filter((e) => subjects.some((s) => same(s.departmentId, e.departmentId) && s.semester === e.semester)).map((e) => ({ _id: e._id, name: e.name, semester: e.semester, departmentId: e.departmentId })),
            marks: marks.sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)) || a.subject.localeCompare(b.subject)),
            papers: paperRows.filter(Boolean),
            assessments: assessments.map((a) => {
                const s = C.find(req.campus, 'subjects', a.subjectId);
                const e = a.examId ? req.campus.exams.find((x) => same(x._id, a.examId)) : null;
                return { _id: a._id, kind: a.kind, title: a.title, subjectId: a.subjectId, subject: s?.name || '', code: s?.code || '', semester: a.semester, section: a.section || '', date: a.date || '', deadline: a.deadline || '', maxMarks: a.maxMarks, status: a.status, lab: a.lab || '', group: a.group || '', description: a.description || '', examId: a.examId || '', exam: e?.name || '', faculty: a.faculty || '', mine: !a.facultyId || same(a.facultyId, me(req)), progress: X.progressOf(a, classSize(a)) };
            })
        });
    }));

    r.post('/marks/submit', safe(async (req, res) => {
        const b = req.body || {};
        const e = examOf(req, b.examId);
        if (!e) return gone(res, 'The examination');
        const c = myConf(req, e, b.subjectId);
        if (!c) return gone(res, 'The subject');
        const dept = deptOf(req, e.departmentId);
        const sections = X.sectionsOf(dept, e);
        const section = str(b.section, 10).toUpperCase();
        if (!sections.includes(section)) return bad(res, 'Choose one of the sections.', 'section');
        const rows = await C.classList(org(req), e.departmentId, e.semester, section || e.section || '', { 'campus.marks': 1 });
        if (!rows.length) return bad(res, 'There are no students in this class.');
        const missing = []; const now = [];
        for (const u of rows) {
            const m = (u.campus.marks || []).find((y) => same(y.e, e._id) && same(y.s, c.subjectId));
            if (!m) { missing.push(u.name); continue; }
            if (m.m !== null && (m.m < 0 || m.m > c.maxMarks)) return bad(res, `${u.name}'s mark (${m.m}) is outside 0–${c.maxMarks}.`);
            now.push({ studentId: u._id, name: u.name, m: m.m ?? null });
        }
        if (missing.length) return bad(res, `Enter every student's marks (or mark them absent) first: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}.`);
        const key = { organizationId: org(req), examId: e._id, subjectId: c.subjectId, section };
        let sub = await MarkSubmission.findOne(key);
        if (sub && X.LOCKED.includes(sub.status)) return nope(res, sub.status === 'approved' || sub.status === 'locked' ? 'These marks are already approved.' : 'These marks are already submitted.');
        // A resubmission after a correction records what changed against the approved (or earlier) marks.
        const changes = sub?.snapshot?.length ? now.filter((x) => { const o = sub.snapshot.find((y) => same(y.studentId, x.studentId)); return !o || (o.m ?? null) !== x.m; })
            .map((x) => { const o = sub.snapshot.find((y) => same(y.studentId, x.studentId)); return { studentId: x.studentId, name: x.name, from: o?.m ?? null, to: x.m, fromAbsent: o ? o.m === null : false, toAbsent: x.m === null }; }) : [];
        if (!sub) sub = new MarkSubmission({ ...key, departmentId: e.departmentId });
        sub.status = 'submitted'; sub.submittedAt = new Date(); sub.submittedBy = req.admin.name; sub.submittedById = me(req);
        sub.history.push({ status: 'submitted', by: req.admin.name, byId: me(req), comment: str(b.comment, 1000), changes });
        await sub.save();
        res.json({ message: `Marks submitted to the head of department for verification${changes.length ? ` (${changes.length} change${changes.length === 1 ? '' : 's'} recorded)` : ''}.` });
    }));

    // ── Question papers for my subjects ─────────────────────────────────────
    const withFile = X.paperUpload(bad);
    const paperBody = (req, b) => {
        const e = examOf(req, b.examId);
        if (!e) return { error: ['Choose an examination.', 'examId'] };
        const conf = myConf(req, e, b.subjectId);
        if (!conf) return { error: ['Choose one of your subjects in this examination.', 'subjectId'] };
        const title = str(b.title, 160);
        if (!title) return { error: ['Enter the question paper’s title.', 'title'] };
        const totalMarks = num(b.totalMarks, 1, 1000);
        if (!totalMarks) return { error: ['Total marks must be between 1 and 1000.', 'totalMarks'] };
        const duration = int(b.duration, 10, 600);
        if (!duration) return { error: ['Duration must be between 10 and 600 minutes.', 'duration'] };
        return { e, value: { examId: e._id, subjectId: conf.subjectId, semester: e.semester, title, totalMarks, duration, instructions: str(b.instructions, 2000), facultyId: me(req), faculty: req.admin.name } };
    };
    const fileMeta = (f) => ({ name: str(f.originalname, 160), type: f.mimetype, size: f.size });
    r.post('/papers', withFile, safe(async (req, res) => {
        const { e, value, error } = paperBody(req, req.body || {});
        if (error) return bad(res, ...error);
        if (!req.file) return bad(res, 'Upload the question paper (PDF or Word).', 'file');
        if (!X.paperFileOk(req.file)) return bad(res, 'That file is not a real PDF or Word document.', 'file');
        if (await ExamPaper.exists({ organizationId: org(req), examId: value.examId, subjectId: value.subjectId })) return bad(res, 'This subject already has a question paper for this examination.', 'subjectId');
        const p = await ExamPaper.create({ ...value, organizationId: org(req), departmentId: e.departmentId, status: 'submitted', submittedAt: new Date(), by: req.admin.name, file: fileMeta(req.file), history: [{ status: 'submitted', by: req.admin.name, byId: me(req), comment: 'Uploaded' }] });
        await ExamPaperFile.create({ paperId: p._id, organizationId: org(req), data: req.file.buffer });
        res.status(201).json({ message: 'Question paper submitted to the head of department for review.' });
    }));
    const myPaper = async (req) => {
        if (!C.idOk(req.params.id)) return null;
        const p = await ExamPaper.findOne({ _id: req.params.id, organizationId: org(req) });
        return p && isMine(req, p.subjectId) ? p : null;
    };
    r.put('/papers/:id', withFile, safe(async (req, res) => {
        const p = await myPaper(req);
        if (!p) return gone(res, 'The question paper');
        if (['approved', 'under_review'].includes(p.status)) return nope(res, p.status === 'approved' ? 'This paper is approved and locked. The head of department can ask for a revision.' : 'This paper is being reviewed by the head of department.');
        const { value, error } = paperBody(req, { ...req.body, examId: p.examId, subjectId: p.subjectId });
        if (error) return bad(res, ...error);
        if (req.file && !X.paperFileOk(req.file)) return bad(res, 'That file is not a real PDF or Word document.', 'file');
        if (!req.file && !p.file?.name) return bad(res, 'Upload the question paper (PDF or Word).', 'file');
        Object.assign(p, value);
        if (req.file) {
            p.file = fileMeta(req.file);
            await ExamPaperFile.updateOne({ paperId: p._id }, { $set: { data: req.file.buffer, organizationId: org(req) } }, { upsert: true });
        }
        p.status = 'submitted'; p.submittedAt = new Date();
        p.history.push({ status: 'submitted', by: req.admin.name, byId: me(req), comment: req.file ? 'New file uploaded' : 'Resubmitted' });
        await p.save();
        res.json({ message: 'Question paper resubmitted for review.' });
    }));
    r.get('/papers/:id/file', safe(async (req, res) => {
        const p = await myPaper(req);
        if (!p?.file?.name) return gone(res, 'The file');
        const f = await ExamPaperFile.findOne({ paperId: p._id, organizationId: org(req) }).lean();
        if (!f) return gone(res, 'The file');
        res.setHeader('Content-Type', p.file.type);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(p.file.name)}"`);
        res.send(Buffer.from(f.data.buffer || f.data));
    }));

    // ── Assessments of my subjects (added and evaluated by the subject teacher) ───────
    const KINDS = ['test', 'class', 'assignment', 'seminar', 'project', 'practical'];
    const assessmentBody = (req, b) => {
        if (!KINDS.includes(b.kind)) return { error: ['Choose what kind of assessment this is.', 'kind'] };
        const s = mySubjects(req).find((x) => same(x._id, b.subjectId));
        if (!s) return { error: ['Choose one of your subjects.', 'subjectId'] };
        const title = str(b.title, 160);
        if (!title) return { error: ['Enter the title.', 'title'] };
        const d = deptOf(req, s.departmentId);
        const section = str(b.section, 10).toUpperCase();
        if (section && !(d?.sections || []).includes(section)) return { error: ['Choose one of the sections.', 'section'] };
        const maxMarks = num(b.maxMarks, 1, 1000);
        if (!maxMarks) return { error: ['Maximum marks must be between 1 and 1000.', 'maxMarks'] };
        const date = C.DATE.test(String(b.date)) ? b.date : '';
        const deadline = C.DATE.test(String(b.deadline)) ? b.deadline : '';
        if (['assignment', 'project'].includes(b.kind) && !deadline) return { error: ['Set the submission deadline.', 'deadline'] };
        if (b.kind !== 'project' && !date) return { error: [b.kind === 'assignment' ? 'Set the date it was given.' : 'Set the date it was held.', 'date'] };
        if (date && deadline && deadline < date) return { error: ['The deadline is before the date it was given.', 'deadline'] };
        if (b.kind === 'practical' && !str(b.lab, 120)) return { error: ['Name the lab or practical.', 'lab'] };
        const exam = b.examId ? workExams(req).find((e) => same(e._id, b.examId) && same(e.departmentId, s.departmentId) && e.semester === s.semester) : null;
        if (b.examId && !exam) return { error: ['That examination is not of this subject’s semester.', 'examId'] };
        return { value: { kind: b.kind, departmentId: s.departmentId, subjectId: s._id, semester: s.semester, section, title, description: str(b.description, 2000), maxMarks, date, deadline, lab: str(b.lab, 120), group: str(b.group, 160), examId: exam?._id || null, status: ['planned', 'ongoing', 'completed'].includes(b.status) ? b.status : 'ongoing' } };
    };
    r.post('/assessments', safe(async (req, res) => {
        const { value, error } = assessmentBody(req, req.body || {});
        if (error) return bad(res, ...error);
        await Assessment.create({ ...value, organizationId: org(req), facultyId: me(req), faculty: req.admin.name || '', by: req.admin.name || '' });
        res.status(201).json({ message: `${value.title} added. Your head of department sees it under Internal Assessment.` });
    }));
    r.put('/assessments/:id', safe(async (req, res) => {
        const a = await myAssessment(req);
        if (!a) return gone(res, 'The assessment');
        const { value, error } = assessmentBody(req, { ...req.body, kind: a.kind, subjectId: a.subjectId });
        if (error) return bad(res, ...error);
        if (value.maxMarks < Math.max(0, ...a.entries.map((x) => x.marks || 0))) return bad(res, 'Some students already have more marks than that.', 'maxMarks');
        Object.assign(a, value);
        await a.save();
        res.json({ message: `${value.title} saved.` });
    }));
    r.delete('/assessments/:id', safe(async (req, res) => {
        const a = await myAssessment(req);
        if (!a) return gone(res, 'The assessment');
        if (a.facultyId && !same(a.facultyId, me(req))) return nope(res, 'Only the teacher who added it can remove it.');
        await a.deleteOne();
        res.json({ message: `${a.title} removed, with its marks.` });
    }));
    const myAssessment = async (req) => {
        if (!C.idOk(req.params.id)) return null;
        const a = await Assessment.findOne({ _id: req.params.id, organizationId: org(req) });
        return a && isMine(req, a.subjectId) ? a : null;
    };
    r.get('/assessments/:id', safe(async (req, res) => {
        const a = await myAssessment(req);
        if (!a) return gone(res, 'The assessment');
        const rows = await C.classList(org(req), a.departmentId, a.semester, a.section);
        const s = C.find(req.campus, 'subjects', a.subjectId);
        res.json({
            assessment: { ...a.toObject(), subject: s?.name || '', code: s?.code || '' },
            students: rows.map((u) => { const x = a.entries.find((y) => same(y.studentId, u._id)) || {}; return { ...C.studentRow(u), submitted: Boolean(x.submitted), marks: x.marks ?? null, absent: Boolean(x.absent), remark: x.remark || '' }; }),
            progress: X.progressOf(a, rows.length)
        });
    }));
    r.put('/assessments/:id/entries', safe(async (req, res) => {
        const a = await myAssessment(req);
        if (!a) return gone(res, 'The assessment');
        const ids = new Set((await User.find(C.classFilter(org(req), a.departmentId, a.semester, a.section)).select('_id').lean()).map((u) => String(u._id)));
        const list = Array.isArray(req.body?.entries) ? req.body.entries : [];
        if (new Set(list.map((x) => String(x?.studentId))).size !== list.length) return bad(res, 'A student is listed twice.');
        const next = new Map(a.entries.map((x) => [String(x.studentId), x]));
        for (const x of list) {
            if (!ids.has(String(x.studentId))) continue;
            let marks = null;
            if (x.marks !== null && x.marks !== '' && x.marks !== undefined) {
                marks = num(x.marks, 0, a.maxMarks);
                if (marks === null) return bad(res, `Marks must be between 0 and ${a.maxMarks}.`);
            }
            const old = next.get(String(x.studentId));
            const submitted = !x.absent && (Boolean(x.submitted) || marks !== null);
            next.set(String(x.studentId), { studentId: new ObjectId(String(x.studentId)), submitted, submittedAt: submitted ? old?.submittedAt || new Date() : null, marks: x.absent ? null : marks, absent: Boolean(x.absent), remark: str(x.remark, 300) });
        }
        a.entries = [...next.values()];
        const p = X.progressOf(a, ids.size);
        a.status = ids.size && p.evaluated >= ids.size ? 'completed' : a.entries.length ? 'ongoing' : a.status;
        await a.save();
        res.json({ message: `Saved. ${p.evaluated} of ${ids.size} evaluated.` });
    }));

    // ── My exam notifications ───────────────────────────────────────────────
    r.get('/notices', safe(async (req, res) => {
        const rows = await ExamNotice.find({ organizationId: org(req), teacherId: me(req) }).sort({ updatedAt: -1 }).limit(30).lean();
        res.json({ unread: rows.filter((x) => !x.readAt).length, notices: rows.map((x) => ({ _id: x._id, kind: x.kind, title: x.title, lines: x.lines, by: x.by, at: x.updatedAt, read: Boolean(x.readAt) })) });
    }));
    r.post('/notices/read', safe(async (req, res) => {
        const id = req.body?.id;
        await ExamNotice.updateMany({ organizationId: org(req), teacherId: me(req), readAt: null, ...(id && C.idOk(id) ? { _id: id } : {}) }, { $set: { readAt: new Date() } });
        res.json({ ok: true });
    }));

    return r;
};
