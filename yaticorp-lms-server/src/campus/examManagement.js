/**
 * Exam management for the head of a department (HOD dashboard → Exam management, 2026-12-23). Mounted on the
 * HOD router (orgAdmin.js `hod`) at /api/teacher/campus/hod/exam-mgmt, so req.campusDept is the department the
 * head works in (?departmentId= picks one of theirs) and req.campusRole is 'department'.
 *
 *   GET    /meta                              the department, its subjects and teachers, exam types
 *   GET    /exams  · POST /exams              examinations (setup)
 *   GET|PUT|DELETE /exams/:id                 one examination; edit; delete a draft
 *   POST   /exams/:id/duplicate · /exams/:id/status { status }
 *   GET    /timetable?examId=                 every scheduled paper, with conflicts and unscheduled subjects
 *   PUT    /exams/:id/timetable               { entries, publish } — refused while anything conflicts
 *   GET    /timetable/export?examId=          the timetable as an Excel file
 *   *      /papers[/:id[/file|/review]]       question papers: upload, review, approve
 *   *      /assessments[/:id[/entries]]       tests, assignments, seminars, projects, practicals
 *   GET    /exam-tests/:examId/:subjectId     an internal test's marks, as teachers entered them
 *   GET|PUT /schemes · DELETE /schemes/:id    the internal assessment's components and weightage
 *
 * Examinations live on Organization.campus.exams, where marks, admit cards and results already read them. The
 * department runs its own examinations (kind 'internal'); the examination board's semester exams show read-only.
 */
const express = require('express');
const User = require('../models/User');
const C = require('./core');
const { ExamPaper, ExamPaperFile, Assessment, AssessmentScheme } = require('./examModels');
const X = require('./examCommon');

const { TYPES, startOf, endOf, statusOf, writable, live } = X;

const { str, int, num, same, ObjectId } = C;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const YEAR = /^\d{4}-\d{2}(\d{2})?$/;
const KINDS = ['test', 'class', 'assignment', 'seminar', 'project', 'practical'];

module.exports = ({ safe, bad, nope, gone, teachersOf, deptView }) => {
    const r = express.Router();
    const withFile = X.paperUpload(bad);
    const fileOk = X.paperFileOk;

    // ── Shared ──────────────────────────────────────────────────────────────
    const dept = (req) => req.campusDept;
    const org = (req) => req.organization._id;
    const who = (req) => req.admin?.name || 'Head of department';
    /** A name shown as "Akanksha (HOD)" when it is the department's head (2026-12-24, the user): easier to tell apart. */
    const hodTag = (req, id, name) => (name && id && same(dept(req).headId, id) ? `${name} (HOD)` : name);
    const deptExams = (req) => req.campus.exams.filter((e) => same(e.departmentId, dept(req)._id));
    const ownExam = (req, id) => deptExams(req).find((e) => same(e._id, id));
    const deptSubjects = (req, semester) => req.campus.subjects.filter((s) => same(s.departmentId, dept(req)._id) && (!semester || s.semester === semester));
    const findSubject = (req, id) => deptSubjects(req).find((s) => same(s._id, id));
    const teacherMap = async (req) => new Map((await teachersOf(org(req))).map((t) => [String(t._id), t]));
    const facultyOf = (s, teachers) => (s?.teacherIds || []).map((id) => teachers.get(String(id))).filter(Boolean).map((t) => ({ _id: t._id, name: t.name }));
    const subjectsOf = (req, e) => X.subjectsOf(req.campus, e);
    const classCount = (req, semester, section) => User.countDocuments(C.classFilter(org(req), dept(req)._id, semester, section));
    /** Marks entered per subject for an exam: { subjectId: { entered, appeared } } (appeared: not absent). */
    const marksEntered = async (req, e) => {
        const rows = await User.aggregate([
            { $match: { ...C.classFilter(org(req), e.departmentId, e.semester, e.section || ''), 'campus.marks.e': e._id } },
            { $unwind: '$campus.marks' }, { $match: { 'campus.marks.e': e._id } },
            { $group: { _id: '$campus.marks.s', entered: { $sum: 1 }, appeared: { $sum: { $cond: [{ $eq: ['$campus.marks.m', null] }, 0, 1] } } } }
        ]);
        return Object.fromEntries(rows.map((x) => [String(x._id), { entered: x.entered, appeared: x.appeared }]));
    };
    const examRow = (req, e) => ({
        _id: e._id, name: e.name, type: e.type || (e.kind === 'semester' ? 'Semester Examination' : 'Internal Assessment 1'), kind: e.kind,
        academicYear: e.academicYear || '', semester: e.semester, section: e.section || '', description: e.description || '',
        startDate: startOf(e), endDate: endOf(e), maxMarks: e.maxMarks, passMarks: e.passMarks, duration: e.duration || 180,
        venue: e.venue || '', status: statusOf(e), storedStatus: e.status || 'scheduled',
        published: Boolean(e.published), timetablePublished: Boolean(e.timetablePublished), writable: writable(e),
        totalSubjects: subjectsOf(req, e).length, scheduled: (e.schedule || []).filter((x) => x.date && x.start && x.end).length,
        course: { _id: dept(req)._id, name: dept(req).name, code: dept(req).code }, createdAt: e.createdAt, updatedAt: e.updatedAt
    });

    // ── Meta ────────────────────────────────────────────────────────────────
    r.get('/meta', safe(async (req, res) => {
        const teachers = await teachersOf(org(req));
        const tm = new Map(teachers.map((t) => [String(t._id), t]));
        const y = Number(C.today().slice(0, 4)); const m = Number(C.today().slice(5, 7));
        const cur = m >= 6 ? y : y - 1;
        res.json({
            department: deptView(dept(req)),
            subjects: deptSubjects(req).sort((a, b) => a.semester - b.semester || String(a.code).localeCompare(String(b.code)))
                .map((s) => ({ _id: s._id, name: s.name, code: s.code, semester: s.semester, kind: s.kind, credits: s.credits, faculty: facultyOf(s, tm) })),
            teachers: teachers.map((t) => ({ _id: t._id, name: t.name, department: t.department || '', designation: t.designation || '' })),
            types: TYPES,
            academicYears: [cur - 1, cur, cur + 1].map((a) => `${a}-${String(a + 1).slice(2)}`),
            currentYear: `${cur}-${String(cur + 1).slice(2)}`
        });
    }));

    // ── Examination setup ───────────────────────────────────────────────────
    r.get('/exams', safe(async (req, res) => {
        const rows = deptExams(req).map((e) => examRow(req, e)).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '') || new Date(b.createdAt) - new Date(a.createdAt));
        const count = (s) => rows.filter((x) => x.status === s).length;
        res.json({ exams: rows, summary: { total: rows.length, upcoming: count('scheduled'), ongoing: count('ongoing'), completed: count('completed'), draft: count('draft') } });
    }));

    const examBody = (req, b, e = null) => {
        const d = dept(req);
        const draft = (b.status ?? e?.status) === 'draft';
        const name = str(b.name, 120);
        if (!name) return { error: ['Enter the examination’s name.', 'name'] };
        // One of the list, or the head's own (typed), up to 60 characters.
        const type = TYPES.find((t) => t.toLowerCase() === str(b.type, 60).toLowerCase()) || str(b.type, 60) || null;
        if (!type) return { error: ['Choose or type the examination type.', 'type'] };
        const academicYear = str(b.academicYear, 9);
        if (!YEAR.test(academicYear)) return { error: ['Choose the academic year (e.g. 2026-27).', 'academicYear'] };
        const semester = int(b.semester, 1, d.semesters);
        if (!semester) return { error: [`Choose a semester from 1 to ${d.semesters}.`, 'semester'] };
        if (e && semester !== e.semester && (e.schedule || []).length) return { error: ['The semester cannot change once papers are timetabled.', 'semester'] };
        const section = str(b.section, 10).toUpperCase();
        if (section && !(d.sections || []).includes(section)) return { error: ['Choose one of the department’s sections.', 'section'] };
        const startDate = C.DATE.test(String(b.startDate)) ? b.startDate : '';
        const endDate = C.DATE.test(String(b.endDate)) ? b.endDate : '';
        if (!draft && (!startDate || !endDate)) return { error: ['Set the examination’s start and end dates.', startDate ? 'endDate' : 'startDate'] };
        // No start date in the past (2026-12-23, the user); an examination keeps the start it already has.
        if (startDate && startDate < C.today() && startDate !== (e ? startOf(e) : '')) return { error: ['The start date cannot be in the past.', 'startDate'] };
        if (startDate && endDate && endDate < startDate) return { error: ['The end date is before the start date.', 'endDate'] };
        const maxMarks = num(b.maxMarks, 1, 1000);
        if (!maxMarks) return { error: ['Total marks must be between 1 and 1000.', 'maxMarks'] };
        const passMarks = num(b.passMarks, 0, maxMarks);
        if (passMarks === null) return { error: ['Passing marks must be between 0 and the total marks.', 'passMarks'] };
        const duration = int(b.duration, 10, 600);
        if (!duration) return { error: ['Duration must be between 10 and 600 minutes.', 'duration'] };
        const ok = deptSubjects(req, semester);
        const subjects = [];
        for (const x of Array.isArray(b.subjects) ? b.subjects : []) {
            const s = ok.find((o) => same(o._id, x?.subjectId));
            if (!s || subjects.some((y) => same(y.subjectId, s._id))) continue;
            const sMax = num(x.maxMarks, 1, 1000);
            if (!sMax) return { error: [`${s.name}: maximum marks must be between 1 and 1000.`, 'subjects'] };
            const sPass = num(x.passMarks, 0, sMax);
            if (sPass === null) return { error: [`${s.name}: passing marks must be between 0 and ${sMax}.`, 'subjects'] };
            const sDur = int(x.duration, 10, 600);
            if (!sDur) return { error: [`${s.name}: duration must be between 10 and 600 minutes.`, 'subjects'] };
            subjects.push({ subjectId: s._id, maxMarks: sMax, passMarks: sPass, duration: sDur, mode: x.mode === 'practical' ? 'practical' : 'theory' });
        }
        if (!draft && !subjects.length) return { error: ['Select at least one subject.', 'subjects'] };
        return {
            value: {
                name, type, academicYear, semester, section, description: str(b.description, 2000), startDate, endDate, maxMarks, passMarks, duration,
                venue: str(b.venue, 200), subjects, status: draft ? 'draft' : 'scheduled'
            }
        };
    };

    r.post('/exams', safe(async (req, res) => {
        const { value, error } = examBody(req, req.body || {});
        if (error) return bad(res, ...error);
        const doc = await C.pushItem(org(req), 'exams', {
            departmentId: dept(req)._id, kind: 'internal', fee: 0, applyUntil: '', applicationsOpen: false, hallTickets: false, published: false,
            timetablePublished: false, schedule: [], ...value
        });
        res.status(201).json({ message: value.status === 'draft' ? `${value.name} saved as a draft.` : `${value.name} created.`, id: doc._id });
    }));

    r.get('/exams/:id', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        const [teachers, entered, students, papers] = await Promise.all([teacherMap(req), marksEntered(req, e), classCount(req, e.semester, e.section || ''), ExamPaper.find({ organizationId: org(req), examId: e._id }).select('subjectId status title').lean()]);
        const subs = subjectsOf(req, e).map((x) => {
            const slot = (e.schedule || []).find((y) => same(y.subjectId, x.subjectId));
            const paper = papers.find((p) => same(p.subjectId, x.subjectId));
            return {
                _id: x.subjectId, name: x.subject.name, code: x.subject.code, credits: x.subject.credits, maxMarks: x.maxMarks, passMarks: x.passMarks, duration: x.duration, mode: x.mode,
                faculty: facultyOf(x.subject, teachers),
                slot: slot ? { date: slot.date, start: slot.start, end: slot.end, room: slot.room || '', invigilatorId: slot.invigilatorId || null, invigilator: slot.invigilatorId ? teachers.get(String(slot.invigilatorId))?.name || '' : '', instructions: slot.instructions || '' } : null,
                paper: paper ? { _id: paper._id, status: paper.status, title: paper.title } : null,
                marks: { entered: entered[String(x.subjectId)]?.entered || 0, appeared: entered[String(x.subjectId)]?.appeared || 0, students }
            };
        });
        const totalMarks = subs.length * students;
        const progress = {
            timetable: { done: subs.filter((s) => s.slot?.date && s.slot?.start).length, total: subs.length, published: Boolean(e.timetablePublished) },
            papers: { approved: subs.filter((s) => s.paper?.status === 'approved').length, submitted: subs.filter((s) => s.paper && s.paper.status !== 'draft').length, total: subs.length },
            marks: { entered: subs.reduce((t, s) => t + Math.min(s.marks.entered, students), 0), total: totalMarks },
            results: { published: Boolean(e.published) }
        };
        res.json({ exam: { ...examRow(req, e), subjects: subs, students, progress } });
    }));

    r.put('/exams/:id', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        if (!writable(e)) return nope(res, 'Semester exams are run by the examination board.');
        if (['cancelled', 'archived'].includes(e.status)) return bad(res, 'Restore the examination before editing it.');
        const { value, error } = examBody(req, { ...req.body, status: req.body?.status || e.status || 'scheduled' }, e);
        if (error) return bad(res, ...error);
        // Papers of subjects taken out of the exam leave its timetable.
        value.schedule = (e.schedule || []).filter((x) => value.subjects.some((s) => same(s.subjectId, x.subjectId)));
        await C.setItem(org(req), 'exams', e._id, value);
        res.json({ message: `${value.name} saved.` });
    }));

    r.post('/exams/:id/duplicate', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        const { _id, createdAt, updatedAt, publishedAt, timetablePublishedAt, ...rest } = e;
        const doc = await C.pushItem(org(req), 'exams', {
            ...rest, kind: 'internal', name: str(`${e.name} (copy)`, 120), status: 'draft', published: false, timetablePublished: false, applicationsOpen: false, hallTickets: false,
            schedule: [], startDate: '', endDate: '', subjects: subjectsOf(req, e).map(({ subject, ...x }) => x)
        });
        res.status(201).json({ message: `A draft copy of ${e.name} was made.`, id: doc._id });
    }));

    const MOVES = {
        scheduled: ['draft'],                                 // create (publish) a draft
        draft: ['scheduled'],                                 // back to draft, before anything is timetabled
        cancelled: ['draft', 'scheduled'],
        archived: ['completed', 'cancelled'],
        restore: ['cancelled', 'archived']
    };
    r.post('/exams/:id/status', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        if (!writable(e)) return nope(res, 'Semester exams are run by the examination board.');
        const to = String(req.body?.status || '');
        const now = statusOf(e);
        const from = now === 'ongoing' ? 'scheduled' : now;
        if (!MOVES[to]) return bad(res, 'Choose what to do with the examination.');
        if (to === 'cancelled' && !['draft', 'scheduled', 'ongoing'].includes(now)) return bad(res, 'Only an examination still to finish can be cancelled.');
        if (to !== 'cancelled' && !MOVES[to].includes(from)) return bad(res, `A ${now} examination cannot be moved to ${to}.`);
        if (to === 'draft' && (e.schedule || []).length && e.timetablePublished) return bad(res, 'Its timetable is published. Unpublish the timetable first.');
        if (to === 'scheduled') {
            const { error } = examBody(req, { ...e, status: 'scheduled' }, e);
            if (error) return bad(res, `Complete the examination first: ${error[0]}`, error[1]);
        }
        const status = to === 'restore' ? 'scheduled' : to;
        await C.setItem(org(req), 'exams', e._id, { status, ...(to === 'cancelled' ? { timetablePublished: false } : {}) });
        const says = { scheduled: `${e.name} created.`, draft: `${e.name} moved back to draft.`, cancelled: `${e.name} cancelled.`, archived: `${e.name} archived.`, restore: `${e.name} restored.` };
        res.json({ message: says[to] });
    }));

    // Deleting an examination removes it completely (2026-12-23, the user): its timetable, question papers and
    // their files, marks sheets and their submissions, results, the students' marks for it and the duty
    // notices. Assessments that pointed at it stay, no longer linked. Not an examination board's (read-only).
    r.delete('/exams/:id', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        if (!writable(e)) return bad(res, 'An examination board\'s examination cannot be deleted here.');
        const { MarkSubmission, ExamResult, ExamNotice } = require('./examModels');
        const papers = await ExamPaper.find({ organizationId: org(req), examId: e._id }).select('_id').lean();
        await Promise.all([
            C.pullItem(org(req), 'exams', e._id),
            ExamPaper.deleteMany({ examId: e._id, organizationId: org(req) }),
            ExamPaperFile.deleteMany({ paperId: { $in: papers.map((p) => p._id) } }),
            MarkSubmission.deleteMany({ examId: e._id }),
            ExamResult.deleteMany({ examId: e._id }),
            ExamNotice.deleteMany({ organizationId: org(req), key: { $regex: `^exam:${e._id}:` } }),
            Assessment.updateMany({ organizationId: org(req), examId: e._id }, { $set: { examId: null } }),
            User.updateMany({ organizationId: org(req), 'campus.marks.e': e._id }, { $pull: { 'campus.marks': { e: e._id } } })
        ]);
        res.json({ message: `${e.name} deleted.` });
    }));

    // ── Timetable ───────────────────────────────────────────────────────────
    const overlap = (a, b) => a.date && a.date === b.date && a.start && b.start && a.start < b.end && b.start < a.end;
    const label = (req, x) => { const s = C.find(req.campus, 'subjects', x.subjectId); return s ? `${s.code ? `${s.code} ` : ''}${s.name}` : 'a subject'; };
    const examName = (req, e) => `${e.name}${same(e.departmentId, dept(req)._id) ? '' : ` (${C.find(req.campus, 'departments', e.departmentId)?.name || 'another department'})`}`;
    /**
     * Everything wrong with `entries` as exam `e`'s timetable: the same students sitting two papers at once,
     * one room or one invigilator in two places at once (against every other examination of the organization
     * too), a paper outside the examination's dates, and — `unscheduled` — subjects with no date or time yet.
     */
    const conflictsOf = (req, e, entries, teachers) => {
        const out = [];
        const sameStudents = (o) => same(o.departmentId, e.departmentId) && o.semester === e.semester && (!o.section || !e.section || o.section === e.section);
        const room = (x) => String(x.room || '').trim().toLowerCase();
        const person = (x) => teachers.get(String(x.invigilatorId))?.name || 'The invigilator';
        const at = (x) => `${x.date} ${x.start}–${x.end}`;
        entries.forEach((a, i) => {
            if (!a.date || !a.start || !a.end) return;
            if (a.end <= a.start) out.push({ type: 'time', subjectId: a.subjectId, message: `${label(req, a)} ends before it starts. Correct its times.` });
            const s = startOf(e); const t = e.endDate || '';
            if ((e.startDate && a.date < e.startDate) || (t && a.date > t)) out.push({ type: 'range', subjectId: a.subjectId, message: `${label(req, a)} is on ${a.date}, outside the examination period (${s} to ${t}). Move it inside, or change the examination’s dates.` });
            const against = [
                ...entries.slice(i + 1).map((b) => [b, e]),
                ...req.campus.exams.filter((o) => !same(o._id, e._id) && live(o)).flatMap((o) => (o.schedule || []).map((b) => [b, o]))
            ];
            for (const [b, o] of against) {
                if (!overlap(a, b)) continue;
                const where = same(o._id, e._id) ? 'in this examination' : `in ${examName(req, o)}`;
                if (sameStudents(o)) out.push({ type: 'students', subjectId: a.subjectId, message: `${label(req, a)} and ${label(req, b)} (${where}) are both at ${at(a)} for the same students. Move one of them.` });
                if (room(a) && room(a) === room(b)) out.push({ type: 'room', subjectId: a.subjectId, message: `Room ${a.room} is already taken at ${at(a)} by ${label(req, b)} ${where}. Choose another room or time.` });
                if (a.invigilatorId && same(a.invigilatorId, b.invigilatorId)) out.push({ type: 'invigilator', subjectId: a.subjectId, message: `${person(a)} is already invigilating ${label(req, b)} ${where} at ${at(a)}. Assign someone else.` });
            }
        });
        const unscheduled = subjectsOf(req, e).filter((x) => !entries.some((y) => same(y.subjectId, x.subjectId) && y.date && y.start && y.end))
            .map((x) => ({ type: 'unscheduled', subjectId: x.subjectId, message: `${x.subject.code ? `${x.subject.code} ` : ''}${x.subject.name} has no date and time yet.` }));
        return { conflicts: out, unscheduled };
    };

    r.get('/timetable', safe(async (req, res) => {
        const teachers = await teacherMap(req);
        const exams = deptExams(req).filter((e) => (!req.query.examId || same(e._id, req.query.examId)) && live(e));
        const rows = []; const issues = [];
        for (const e of exams) {
            const subs = subjectsOf(req, e);
            for (const x of e.schedule || []) {
                const s = C.find(req.campus, 'subjects', x.subjectId);
                const conf = subs.find((y) => same(y.subjectId, x.subjectId));
                rows.push({
                    examId: e._id, exam: e.name, examStatus: statusOf(e), published: Boolean(e.timetablePublished), semester: e.semester, section: e.section || '', writable: writable(e),
                    subjectId: x.subjectId, subject: s?.name || '', code: s?.code || '', date: x.date || '', start: x.start || '', end: x.end || '', duration: conf?.duration || e.duration || 0,
                    room: x.room || '', invigilatorId: x.invigilatorId || null, invigilator: x.invigilatorId ? teachers.get(String(x.invigilatorId))?.name || '' : '', instructions: x.instructions || ''
                });
            }
            const { conflicts, unscheduled } = conflictsOf(req, e, e.schedule || [], teachers);
            issues.push(...conflicts.map((c) => ({ ...c, examId: e._id, exam: e.name })), ...unscheduled.map((c) => ({ ...c, examId: e._id, exam: e.name })));
        }
        rows.sort((a, b) => `${a.date || '9999'} ${a.start}`.localeCompare(`${b.date || '9999'} ${b.start}`));
        const t = C.today();
        const week = new Date(`${t}T00:00:00Z`); week.setUTCDate(week.getUTCDate() + 7);
        const weekEnd = week.toISOString().slice(0, 10);
        res.json({
            entries: rows, issues,
            summary: {
                scheduled: rows.filter((x) => x.date).length, upcoming: rows.filter((x) => x.date >= t).length,
                thisWeek: rows.filter((x) => x.date >= t && x.date < weekEnd).length, pending: issues.filter((x) => x.type === 'unscheduled').length
            }
        });
    }));

    /**
     * Tell the teachers their exam duties when a timetable is published (the teacher dashboard has no notification
     * bell; email, as elsewhere): the invigilator of each paper, and each subject's teachers — who enter
     * and submit its marks afterwards. Both see the same in My exam duties.
     */
    const notifyDuties = async (req, e, entries, teachers) => {
        try {
            const { sendEmail } = require('../utils/emailService');
            const { escapeHtml: h } = require('../utils/escapeHtml');
            const DAY = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
            const duty = new Map();
            const add = (id, kind, line) => { const t = teachers.get(String(id)); if (!t?.email) return; const v = duty.get(String(id)) || { t, incharge: [], subjects: [] }; v[kind].push(line); duty.set(String(id), v); };
            for (const x of [...entries].sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`))) {
                const s = C.find(req.campus, 'subjects', x.subjectId);
                const line = `${DAY(x.date)}, ${x.start}–${x.end}: ${s?.code ? `${s.code} ` : ''}${s?.name || ''}${x.room ? `, room ${x.room}` : ''}`;
                if (x.invigilatorId) add(x.invigilatorId, 'incharge', `${line}${x.instructions ? ` (${x.instructions})` : ''}`);
                for (const id of s?.teacherIds || []) add(id, 'subjects', line);
            }
            // On each teacher's dashboard (every teacher, with or without an email address).
            const { noticeTo } = require('./examModels');
            const all = new Map();
            for (const x of entries) {
                const s = C.find(req.campus, 'subjects', x.subjectId);
                const line = `${DAY(x.date)}, ${x.start}–${x.end}: ${s?.code ? `${s.code} ` : ''}${s?.name || ''}${x.room ? `, room ${x.room}` : ''}`;
                const put = (id, kind, l) => { const k = `${id}:${kind}`; const v = all.get(k) || { id, kind, lines: [] }; v.lines.push(l); all.set(k, v); };
                if (x.invigilatorId && teachers.has(String(x.invigilatorId))) put(String(x.invigilatorId), 'invigilation', `${line}${x.instructions ? ` (${x.instructions})` : ''}`);
                for (const id of s?.teacherIds || []) if (teachers.has(String(id))) put(String(id), 'subject', line);
            }
            await Promise.all([...all.values()].map((v) => noticeTo(org(req), v.id, `exam:${e._id}:${v.kind}`, {
                kind: v.kind, by: who(req), lines: v.lines.sort(),
                title: v.kind === 'invigilation' ? `Invigilation duty: ${e.name}` : `Your subjects' exams: ${e.name} — enter and submit marks after each paper`
            })));
            const list = (l) => `<ul>${l.map((x) => `<li>${h(x)}</li>`).join('')}</ul>`;
            await Promise.all([...duty.values()].map(({ t, incharge, subjects }) => sendEmail({
                to: t.email, toName: t.name, subject: `Exam duties: ${e.name}`,
                htmlContent: `<p>Dear ${h(t.name)},</p><p>The timetable of <b>${h(e.name)}</b> (${h(dept(req).name)}, semester ${h(e.semester)}) is published.</p>`
                    + (incharge.length ? `<p><b>You are the invigilator</b> for these papers:</p>${list(incharge)}` : '')
                    + (subjects.length ? `<p><b>Your subjects</b> are examined on these dates. After each paper, enter and submit its marks for verification:</p>${list(subjects)}` : '')
                    + `<p>They are also on your teacher dashboard (the bell, and <b>My exam duties</b>).</p><p>— ${h(who(req))}</p>`
            }).catch((err) => console.error('[exam] duty email', err.message))));
        } catch (err) { console.error('[exam] duty email', err.message); }
    };
    r.put('/exams/:id/timetable', safe(async (req, res) => {
        const e = ownExam(req, req.params.id);
        if (!e) return gone(res, 'The examination');
        if (!writable(e)) return nope(res, 'Semester exams are timetabled by the examination board.');
        if (!live(e)) return bad(res, 'This examination is cancelled or archived.');
        const teachers = await teacherMap(req);
        const subs = subjectsOf(req, e);
        const entries = [];
        for (const x of Array.isArray(req.body?.entries) ? req.body.entries : []) {
            const conf = subs.find((y) => same(y.subjectId, x?.subjectId));
            if (!conf) return bad(res, 'One of the papers is not a subject of this examination.');
            if (entries.some((y) => same(y.subjectId, conf.subjectId))) return bad(res, `${conf.subject.name} is in the timetable twice.`);
            const date = C.DATE.test(String(x.date)) ? x.date : '';
            const start = TIME.test(String(x.start)) ? x.start : '';
            const end = TIME.test(String(x.end)) ? x.end : '';
            if (!date || !start || !end) return bad(res, `${conf.subject.name}: set its date, start and end time.`);
            // Every field (2026-12-23, the user): the paper's length, its room and its invigilator.
            const [h1, m1] = start.split(':').map(Number); const [h2, m2] = end.split(':').map(Number);
            const mins = h2 * 60 + m2 - (h1 * 60 + m1);
            if (mins <= 0) return bad(res, `${conf.subject.name}: the end time must be after the start.`);
            if (mins < 10 || mins > 600) return bad(res, `${conf.subject.name}: a paper lasts 10 minutes to 10 hours.`);
            const old = (e.schedule || []).find((y) => same(y.subjectId, conf.subjectId));
            if (date < C.today() && date !== old?.date) return bad(res, `${conf.subject.name}: that date has passed.`);
            const room = str(x.room, 60);
            if (!room) return bad(res, `${conf.subject.name}: enter the hall or room.`);
            if (!/^[\p{L}\p{N}][\p{L}\p{N}\s\-/.,#()&]*$/u.test(room)) return bad(res, `${conf.subject.name}: the room may have letters, numbers, spaces and - / . , # ( ) & only.`);
            if (!x.invigilatorId) return bad(res, `${conf.subject.name}: choose the invigilator.`);
            if (x.invigilatorId && !teachers.has(String(x.invigilatorId))) return bad(res, `${conf.subject.name}: choose an invigilator from your teachers.`);
            entries.push({ subjectId: conf.subjectId, date, start, end, room, invigilatorId: x.invigilatorId ? new ObjectId(String(x.invigilatorId)) : null, instructions: str(x.instructions, 500) });
        }
        const publish = req.body?.publish === true;
        const { conflicts, unscheduled } = conflictsOf(req, e, entries, teachers);
        if (conflicts.length) return res.status(409).json({ message: `The timetable has ${conflicts.length} conflict${conflicts.length === 1 ? '' : 's'}. Correct ${conflicts.length === 1 ? 'it' : 'them'} before saving.`, conflicts });
        if (publish && (e.status || 'scheduled') === 'draft') return bad(res, 'Create the examination (it is still a draft) before publishing its timetable.');
        if (publish && unscheduled.length) return res.status(409).json({ message: 'Every subject needs a date and time before the timetable is published.', conflicts: unscheduled });
        await C.setItem(org(req), 'exams', e._id, { schedule: entries, timetablePublished: publish, ...(publish ? { timetablePublishedAt: new Date() } : {}) });
        if (publish) notifyDuties(req, e, entries, teachers);
        res.json({ message: publish ? `${e.name} timetable published. Teachers and students see it on their dashboards.` : `${e.name} timetable saved as a draft.` });
    }));

    r.get('/timetable/export', safe(async (req, res) => {
        const XLSX = require('xlsx');
        const teachers = await teacherMap(req);
        const exams = deptExams(req).filter((e) => (!req.query.examId || same(e._id, req.query.examId)) && live(e));
        const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const rows = exams.flatMap((e) => (e.schedule || []).map((x) => {
            const s = C.find(req.campus, 'subjects', x.subjectId);
            return { Examination: e.name, Date: x.date, Day: x.date ? DAY[new Date(`${x.date}T00:00:00Z`).getUTCDay()] : '', Start: x.start, End: x.end, Subject: s?.name || '', Code: s?.code || '', Course: dept(req).name, Semester: e.semester, Section: e.section || 'All', Room: x.room || '', Invigilator: x.invigilatorId ? teachers.get(String(x.invigilatorId))?.name || '' : '', Instructions: x.instructions || '' };
        })).sort((a, b) => `${a.Date} ${a.Start}`.localeCompare(`${b.Date} ${b.Start}`));
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Examination: 'No papers scheduled' }]), 'Timetable');
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="exam-timetable.xlsx"');
        res.send(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
    }));

    // ── Question papers ─────────────────────────────────────────────────────
    const paperView = (req, p, teachers) => {
        const e = ownExam(req, p.examId); const s = C.find(req.campus, 'subjects', p.subjectId);
        return {
            _id: p._id, examId: p.examId, exam: e?.name || '(examination removed)', subjectId: p.subjectId, subject: s?.name || '', code: s?.code || '', semester: p.semester,
            facultyId: p.facultyId, faculty: p.facultyId ? teachers.get(String(p.facultyId))?.name || p.faculty : p.faculty, title: p.title, totalMarks: p.totalMarks, duration: p.duration,
            instructions: p.instructions, status: p.status, submittedAt: p.submittedAt, file: p.file?.name ? p.file : null, history: p.history || [], updatedAt: p.updatedAt
        };
    };
    r.get('/papers', safe(async (req, res) => {
        const teachers = await teacherMap(req);
        const exams = deptExams(req).filter((e) => live(e) && (e.status || 'scheduled') !== 'draft');
        const papers = await ExamPaper.find({ organizationId: org(req), departmentId: dept(req)._id }).sort({ updatedAt: -1 }).lean();
        const rows = papers.map((p) => paperView(req, p, teachers));
        // Each subject of an examination with no paper yet: Not submitted.
        for (const e of exams) {
            for (const x of subjectsOf(req, e)) {
                if (papers.some((p) => same(p.examId, e._id) && same(p.subjectId, x.subjectId))) continue;
                const f = facultyOf(x.subject, teachers)[0];
                rows.push({ _id: `none:${e._id}:${x.subjectId}`, examId: e._id, exam: e.name, subjectId: x.subjectId, subject: x.subject.name, code: x.subject.code, semester: e.semester, facultyId: f?._id || null, faculty: f?.name || '', title: '', totalMarks: x.maxMarks, duration: x.duration, status: 'not_submitted', submittedAt: null, file: null, history: [] });
            }
        }
        const q = req.query;
        const shown = rows.filter((p) => (!q.examId || same(p.examId, q.examId)) && (!q.semester || p.semester === Number(q.semester)) && (!q.subjectId || same(p.subjectId, q.subjectId))
            && (!q.facultyId || same(p.facultyId, q.facultyId)) && (!q.status || p.status === q.status));
        const n = (s) => rows.filter((p) => p.status === s).length;
        res.json({ papers: shown, summary: { total: rows.length, submitted: n('submitted'), review: n('under_review'), approved: n('approved'), revision: n('revision'), notSubmitted: n('not_submitted') } });
    }));
    const paperBody = (req, b, p = null) => {
        const e = ownExam(req, b.examId ?? p?.examId);
        if (!e || !live(e)) return { error: ['Choose an examination.', 'examId'] };
        const conf = subjectsOf(req, e).find((x) => same(x.subjectId, b.subjectId ?? p?.subjectId));
        if (!conf) return { error: ['Choose one of the examination’s subjects.', 'subjectId'] };
        const title = str(b.title, 160);
        if (!title) return { error: ['Enter the question paper’s title.', 'title'] };
        const totalMarks = num(b.totalMarks, 1, 1000);
        if (!totalMarks) return { error: ['Total marks must be between 1 and 1000.', 'totalMarks'] };
        const duration = int(b.duration, 10, 600);
        if (!duration) return { error: ['Duration must be between 10 and 600 minutes.', 'duration'] };
        return { e, conf, value: { examId: e._id, subjectId: conf.subjectId, semester: e.semester, title, totalMarks, duration, instructions: str(b.instructions, 2000), facultyId: b.facultyId && C.idOk(b.facultyId) ? new ObjectId(String(b.facultyId)) : null, faculty: str(b.faculty, 100) } };
    };
    r.post('/papers', withFile, safe(async (req, res) => {
        const { value, error } = paperBody(req, req.body || {});
        if (error) return bad(res, ...error);
        if (await ExamPaper.exists({ organizationId: org(req), examId: value.examId, subjectId: value.subjectId })) return bad(res, 'This subject already has a question paper for this examination. Open it to replace its file.', 'subjectId');
        const draft = req.body.status === 'draft';
        if (!draft && !req.file) return bad(res, 'Upload the question paper (PDF or Word).', 'file');
        if (req.file && !fileOk(req.file)) return bad(res, 'That file is not a real PDF or Word document.', 'file');
        if (value.facultyId) value.faculty = (await teacherMap(req)).get(String(value.facultyId))?.name || value.faculty;
        const p = await ExamPaper.create({
            ...value, organizationId: org(req), departmentId: dept(req)._id, status: draft ? 'draft' : 'submitted', submittedAt: draft ? null : new Date(), by: who(req),
            file: req.file ? { name: str(req.file.originalname, 160), type: req.file.mimetype, size: req.file.size } : undefined,
            history: draft ? [] : [{ status: 'submitted', by: who(req), byId: req.admin._id, comment: 'Uploaded' }]
        });
        if (req.file) await ExamPaperFile.create({ paperId: p._id, organizationId: org(req), data: req.file.buffer });
        res.status(201).json({ message: draft ? 'Question paper saved as a draft.' : 'Question paper submitted for review.', id: p._id });
    }));
    const ownPaper = (req) => (C.idOk(req.params.id) ? ExamPaper.findOne({ _id: req.params.id, organizationId: org(req), departmentId: dept(req)._id }) : null);
    r.get('/papers/:id', safe(async (req, res) => {
        const p = await ownPaper(req)?.lean();
        if (!p) return gone(res, 'The question paper');
        const e = ownExam(req, p.examId);
        res.json({ paper: { ...paperView(req, p, await teacherMap(req)), examType: e?.type || '', academicYear: e?.academicYear || '', examDates: e ? [startOf(e), endOf(e)] : [] } });
    }));
    r.get('/papers/:id/file', safe(async (req, res) => {
        const p = await ownPaper(req)?.lean();
        if (!p?.file?.name) return gone(res, 'The file');
        const f = await ExamPaperFile.findOne({ paperId: p._id, organizationId: org(req) }).lean();
        if (!f) return gone(res, 'The file');
        res.setHeader('Content-Type', p.file.type);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(p.file.name)}"`);
        res.send(Buffer.from(f.data.buffer || f.data));
    }));
    r.put('/papers/:id', withFile, safe(async (req, res) => {
        const p = await ownPaper(req);
        if (!p) return gone(res, 'The question paper');
        if (p.status === 'approved' && !req.file) return bad(res, 'An approved paper is locked. Request a revision to change it.');
        const { value, error } = paperBody(req, { ...req.body, examId: p.examId, subjectId: p.subjectId }, p);
        if (error) return bad(res, ...error);
        if (req.file && !fileOk(req.file)) return bad(res, 'That file is not a real PDF or Word document.', 'file');
        const submit = req.body.status === 'submitted' || (req.file && p.status !== 'draft');
        if (submit && !req.file && !p.file?.name) return bad(res, 'Upload the question paper (PDF or Word).', 'file');
        Object.assign(p, value);
        if (req.file) {
            p.file = { name: str(req.file.originalname, 160), type: req.file.mimetype, size: req.file.size };
            await ExamPaperFile.updateOne({ paperId: p._id }, { $set: { data: req.file.buffer, organizationId: org(req) } }, { upsert: true });
        }
        if (submit) { p.status = 'submitted'; p.submittedAt = new Date(); p.history.push({ status: 'submitted', by: who(req), byId: req.admin._id, comment: req.file ? 'New file uploaded' : 'Resubmitted' }); }
        await p.save();
        res.json({ message: submit ? 'Question paper submitted for review.' : 'Question paper saved.' });
    }));
    r.post('/papers/:id/review', safe(async (req, res) => {
        const p = await ownPaper(req);
        if (!p) return gone(res, 'The question paper');
        const action = String(req.body?.action || '');
        const comment = str(req.body?.comment, 2000);
        if (!['under_review', 'approved', 'revision', 'rejected'].includes(action)) return bad(res, 'Choose a review action.');
        if (!['submitted', 'under_review'].includes(p.status) && !(action === 'revision' && p.status === 'approved')) return bad(res, `A ${p.status.replace('_', ' ')} paper cannot be reviewed now.`);
        if (['revision', 'rejected'].includes(action) && !comment) return bad(res, 'Explain what needs to change.', 'comment');
        p.status = action;
        p.history.push({ status: action, comment, by: who(req), byId: req.admin._id });
        await p.save();
        const says = { under_review: 'Marked as under review.', approved: 'Question paper approved — ready for the examination.', revision: 'Revision requested. The faculty sees your comments.', rejected: 'Question paper rejected.' };
        res.json({ message: says[action] });
    }));
    r.delete('/papers/:id', safe(async (req, res) => {
        const p = await ownPaper(req);
        if (!p) return gone(res, 'The question paper');
        await Promise.all([ExamPaper.deleteOne({ _id: p._id }), ExamPaperFile.deleteOne({ paperId: p._id })]);
        res.json({ message: 'Question paper removed.' });
    }));

    // ── Internal assessment & assignments ───────────────────────────────────
    const { progressOf } = X;
    r.get('/assessments', safe(async (req, res) => {
        const q = req.query;
        const teachers = await teacherMap(req);
        const filter = { organizationId: org(req), departmentId: dept(req)._id };
        if (KINDS.includes(q.kind)) filter.kind = q.kind;
        if (int(q.semester, 1, 12)) filter.semester = int(q.semester, 1, 12);
        if (C.idOk(q.subjectId)) filter.subjectId = new ObjectId(String(q.subjectId));
        if (C.idOk(q.examId)) filter.examId = new ObjectId(String(q.examId));
        const rows = await Assessment.find(filter).sort({ date: -1, createdAt: -1 }).lean();
        const counts = await User.aggregate([
            { $match: { organizationId: org(req), 'campus.departmentId': dept(req)._id, 'campus.status': 'studying' } },
            { $group: { _id: { s: '$campus.semester', x: '$campus.section' }, n: { $sum: 1 } } }
        ]);
        const classSize = (sem, sec) => counts.filter((c) => c._id.s === sem && (!sec || c._id.x === sec)).reduce((t, c) => t + c.n, 0);
        const t = C.today();
        const list = rows.map((a) => {
            const s = C.find(req.campus, 'subjects', a.subjectId);
            const p = progressOf(a, classSize(a.semester, a.section));
            const due = a.deadline || a.date;
            return {
                _id: a._id, kind: a.kind, title: a.title, description: a.description, examId: a.examId, exam: a.examId ? ownExam(req, a.examId)?.name || '' : '', subjectId: a.subjectId, subject: s?.name || '', code: s?.code || '',
                semester: a.semester, section: a.section, facultyId: a.facultyId, faculty: hodTag(req, a.facultyId, a.facultyId ? teachers.get(String(a.facultyId))?.name || a.faculty : a.faculty), lab: a.lab, group: a.group,
                date: a.date, deadline: a.deadline, maxMarks: a.maxMarks, status: p.students && p.evaluated >= p.students ? 'completed' : a.status, progress: p, overdue: Boolean(due && due < t && p.evaluated < p.students)
            };
        });
        // Internal tests of the department's examinations: the marks teachers enter per subject (Campus marks).
        let tests = [];
        if (!q.kind || q.kind === 'test') {
            const exams = deptExams(req).filter((e) => writable(e) && live(e) && (e.status || 'scheduled') !== 'draft' && (!filter.semester || e.semester === filter.semester) && (!filter.examId || same(e._id, filter.examId)));
            for (const e of exams) {
                const entered = await marksEntered(req, e);
                const students = classSize(e.semester, e.section || '');
                for (const x of subjectsOf(req, e)) {
                    if (filter.subjectId && !same(x.subjectId, filter.subjectId)) continue;
                    const m = entered[String(x.subjectId)] || { entered: 0, appeared: 0 };
                    const slot = (e.schedule || []).find((y) => same(y.subjectId, x.subjectId));
                    tests.push({
                        _id: `${e._id}:${x.subjectId}`, examId: e._id, exam: e.name, subjectId: x.subjectId, subject: x.subject.name, code: x.subject.code, semester: e.semester, section: e.section || '',
                        faculty: facultyOf(x.subject, teachers).map((f) => f.name).join(', '), date: slot?.date || '', maxMarks: x.maxMarks, appeared: m.appeared,
                        progress: { students, evaluated: Math.min(m.entered, students), percent: students ? Math.round((Math.min(m.entered, students) / students) * 100) : 0 },
                        status: students && m.entered >= students ? 'completed' : m.entered ? 'ongoing' : 'pending'
                    });
                }
            }
        }
        const pendingFaculty = list.filter((a) => a.progress.evaluated < a.progress.students && (a.overdue || a.status !== 'planned')).length + tests.filter((x) => x.status !== 'completed' && x.date && x.date <= t).length;
        res.json({
            assessments: list, tests,
            summary: { total: list.length + tests.length, ongoing: list.filter((a) => a.status === 'ongoing').length + tests.filter((x) => x.status === 'ongoing').length, completed: list.filter((a) => a.status === 'completed').length + tests.filter((x) => x.status === 'completed').length, pendingFaculty }
        });
    }));
    const assessmentBody = async (req, b) => {
        if (!KINDS.includes(b.kind)) return { error: ['Choose what kind of assessment this is.', 'kind'] };
        const s = findSubject(req, b.subjectId);
        if (!s) return { error: ['Choose the subject.', 'subjectId'] };
        const title = str(b.title, 160);
        if (!title) return { error: ['Enter the title.', 'title'] };
        const section = str(b.section, 10).toUpperCase();
        if (section && !(dept(req).sections || []).includes(section)) return { error: ['Choose one of the sections.', 'section'] };
        const maxMarks = num(b.maxMarks, 1, 1000);
        if (!maxMarks) return { error: ['Maximum marks must be between 1 and 1000.', 'maxMarks'] };
        const date = C.DATE.test(String(b.date)) ? b.date : '';
        const deadline = C.DATE.test(String(b.deadline)) ? b.deadline : '';
        if (['assignment', 'project'].includes(b.kind) && !deadline) return { error: ['Set the submission deadline.', 'deadline'] };
        if (b.kind !== 'project' && !date) return { error: [b.kind === 'assignment' ? 'Set the date it was given.' : 'Set the date.', 'date'] };
        if (date && deadline && deadline < date) return { error: ['The deadline is before the date it was given.', 'deadline'] };
        if (b.kind === 'practical' && !str(b.lab, 120)) return { error: ['Name the lab or practical.', 'lab'] };
        let facultyId = null; let faculty = '';
        if (b.facultyId) {
            const t = (await teacherMap(req)).get(String(b.facultyId));
            if (!t) return { error: ['Choose the faculty from your teachers.', 'facultyId'] };
            facultyId = t._id; faculty = t.name;
        }
        const exam = b.examId ? ownExam(req, b.examId) : null;
        if (b.examId && (!exam || exam.semester !== s.semester)) return { error: ['That examination is not of this subject’s semester.', 'examId'] };
        return { value: { kind: b.kind, subjectId: s._id, semester: s.semester, section, title, description: str(b.description, 2000), maxMarks, date, deadline, lab: str(b.lab, 120), group: str(b.group, 160), facultyId, faculty, examId: exam?._id || null, status: ['planned', 'ongoing', 'completed'].includes(b.status) ? b.status : 'planned' } };
    };
    r.post('/assessments', safe(async (req, res) => {
        const { value, error } = await assessmentBody(req, req.body || {});
        if (error) return bad(res, ...error);
        // Added by the head themselves (2026-12-24, the user): recorded as theirs unless they name another teacher.
        if (!value.facultyId && req.admin?._id) { value.facultyId = req.admin._id; value.faculty = req.admin.name || ''; }
        await Assessment.create({ ...value, organizationId: org(req), departmentId: dept(req)._id, by: who(req) });
        res.status(201).json({ message: `${value.title} added.` });
    }));
    const ownAssessment = (req) => (C.idOk(req.params.id) ? Assessment.findOne({ _id: req.params.id, organizationId: org(req), departmentId: dept(req)._id }) : null);
    r.put('/assessments/:id', safe(async (req, res) => {
        const a = await ownAssessment(req);
        if (!a) return gone(res, 'The assessment');
        const { value, error } = await assessmentBody(req, { ...req.body, kind: a.kind });
        if (error) return bad(res, ...error);
        if (value.maxMarks < Math.max(0, ...a.entries.map((x) => x.marks || 0))) return bad(res, 'Some students already have more marks than that.', 'maxMarks');
        Object.assign(a, value);
        await a.save();
        res.json({ message: `${value.title} saved.` });
    }));
    r.delete('/assessments/:id', safe(async (req, res) => {
        const a = await ownAssessment(req);
        if (!a) return gone(res, 'The assessment');
        await a.deleteOne();
        res.json({ message: `${a.title} removed, with its marks.` });
    }));
    r.get('/assessments/:id', safe(async (req, res) => {
        const a = await ownAssessment(req)?.lean();
        if (!a) return gone(res, 'The assessment');
        const rows = await C.classList(org(req), dept(req)._id, a.semester, a.section);
        const s = C.find(req.campus, 'subjects', a.subjectId);
        res.json({
            assessment: { ...a, faculty: hodTag(req, a.facultyId, a.faculty), subject: s?.name || '', code: s?.code || '' },
            students: rows.map((u) => { const x = a.entries.find((y) => same(y.studentId, u._id)) || {}; return { ...C.studentRow(u), submitted: Boolean(x.submitted), submittedAt: x.submittedAt || null, marks: x.marks ?? null, absent: Boolean(x.absent), remark: x.remark || '' }; }),
            progress: progressOf(a, rows.length)
        });
    }));
    r.put('/assessments/:id/entries', safe(async (req, res) => {
        const a = await ownAssessment(req);
        if (!a) return gone(res, 'The assessment');
        const ids = new Set((await User.find(C.classFilter(org(req), dept(req)._id, a.semester, a.section)).select('_id').lean()).map((u) => String(u._id)));
        const next = new Map(a.entries.map((x) => [String(x.studentId), x]));
        for (const x of Array.isArray(req.body?.entries) ? req.body.entries : []) {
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
        const p = progressOf(a, ids.size);
        a.status = ids.size && p.evaluated >= ids.size ? 'completed' : a.entries.length ? 'ongoing' : a.status;
        await a.save();
        res.json({ message: `Saved. ${p.evaluated} of ${ids.size} evaluated.` });
    }));
    /**
     * One subject's internal marks, section by section (Marks Verification → Full view, 2026-12-24, the user):
     * each student's marks per kind (internal test, class test, assignment, seminar, project, practical), summed
     * over that kind's records for the subject, and the final total. An assessment without a section counts for
     * every section.
     */
    r.get('/assessment-marks/:subjectId', safe(async (req, res) => {
        const s = findSubject(req, req.params.subjectId);
        if (!s) return gone(res, 'The subject');
        const list = await Assessment.find({ organizationId: org(req), departmentId: dept(req)._id, subjectId: s._id, semester: s.semester }).lean();
        const secs = (dept(req).sections || []).length ? dept(req).sections : [''];
        const sections = await Promise.all(secs.map(async (sec) => {
            const mine = list.filter((a) => !a.section || !sec || a.section === sec);
            const max = Object.fromEntries(KINDS.map((k) => [k, mine.filter((a) => a.kind === k).reduce((t, a) => t + a.maxMarks, 0)]));
            const rows = await C.classList(org(req), dept(req)._id, s.semester, sec);
            const students = rows.map((u) => {
                const marks = {}; let total = 0;
                for (const k of KINDS) {
                    const got = mine.filter((a) => a.kind === k).map((a) => a.entries.find((x) => same(x.studentId, u._id))).filter((x) => x && !x.absent && x.marks != null);
                    marks[k] = got.length ? got.reduce((t, x) => t + x.marks, 0) : null;
                    total += marks[k] || 0;
                }
                return { ...C.studentRow(u), marks, total };
            });
            return { section: sec, max, total: Object.values(max).reduce((t, n) => t + n, 0), students };
        }));
        res.json({ subject: { _id: s._id, name: s.name, code: s.code || '', semester: s.semester }, kinds: KINDS, sections: sections.filter((x) => x.students.length || x.total) });
    }));
    r.get('/exam-tests/:examId/:subjectId', safe(async (req, res) => {
        const e = ownExam(req, req.params.examId);
        if (!e) return gone(res, 'The examination');
        const conf = subjectsOf(req, e).find((x) => same(x.subjectId, req.params.subjectId));
        if (!conf) return gone(res, 'The subject');
        const rows = await C.classList(org(req), dept(req)._id, e.semester, e.section || '', { 'campus.marks': 1 });
        res.json({
            exam: { _id: e._id, name: e.name, maxMarks: conf.maxMarks, passMarks: conf.passMarks }, subject: { _id: conf.subjectId, name: conf.subject.name, code: conf.subject.code },
            students: rows.map((u) => { const m = (u.campus.marks || []).find((x) => same(x.e, e._id) && same(x.s, conf.subjectId)); return { ...C.studentRow(u), entered: Boolean(m), marks: m ? m.m ?? null : null }; })
        });
    }));

    // ── Assessment scheme (components and weightage) ────────────────────────
    r.get('/schemes', safe(async (req, res) => {
        const semester = int(req.query.semester, 1, 12);
        const filter = { organizationId: org(req), departmentId: dept(req)._id, ...(semester ? { semester } : {}) };
        const rows = await AssessmentScheme.find(filter).sort({ semester: 1 }).lean();
        res.json({ schemes: rows.map((x) => { const s = x.subjectId ? C.find(req.campus, 'subjects', x.subjectId) : null; return { ...x, subject: s ? `${s.code ? `${s.code} · ` : ''}${s.name}` : '' }; }) });
    }));
    r.put('/schemes', safe(async (req, res) => {
        const b = req.body || {};
        const semester = int(b.semester, 1, dept(req).semesters);
        if (!semester) return bad(res, 'Choose the semester.', 'semester');
        const s = b.subjectId ? findSubject(req, b.subjectId) : null;
        if (b.subjectId && (!s || s.semester !== semester)) return bad(res, 'Choose a subject of that semester, or leave it for every subject.', 'subjectId');
        const total = num(b.total, 1, 1000);
        if (!total) return bad(res, 'Total internal marks must be between 1 and 1000.', 'total');
        const comps = []; const seen = new Set();
        for (const c of Array.isArray(b.components) ? b.components : []) {
            const lbl = str(c?.label, 60); const w = num(c?.weight, 0, 1000);
            if (!lbl) return bad(res, 'Name every component.', 'components');
            if (!w) return bad(res, `${lbl}: give it a weight above 0.`, 'components');
            if (seen.has(lbl.toLowerCase())) return bad(res, `${lbl} is listed twice.`, 'components');
            seen.add(lbl.toLowerCase());
            comps.push({ kind: ['test', 'assignment', 'seminar', 'project', 'practical', 'attendance'].includes(c.kind) ? c.kind : 'other', label: lbl, weight: w });
        }
        if (!comps.length) return bad(res, 'Add at least one component.', 'components');
        const sum = Math.round(comps.reduce((t, c) => t + c.weight, 0) * 100) / 100;
        if (sum !== total) return bad(res, `The components add up to ${sum}, not ${total}. Make them equal.`, 'components');
        await AssessmentScheme.findOneAndUpdate({ organizationId: org(req), departmentId: dept(req)._id, semester, subjectId: s?._id || null }, { $set: { total, components: comps, by: who(req) } }, { upsert: true });
        res.json({ message: `Scheme saved for semester ${semester}${s ? ` · ${s.name}` : ''}.` });
    }));
    r.delete('/schemes/:id', safe(async (req, res) => {
        const x = C.idOk(req.params.id) && await AssessmentScheme.findOneAndDelete({ _id: req.params.id, organizationId: org(req), departmentId: dept(req)._id });
        if (!x) return gone(res, 'The scheme');
        res.json({ message: 'Scheme removed.' });
    }));

    return r;
};
