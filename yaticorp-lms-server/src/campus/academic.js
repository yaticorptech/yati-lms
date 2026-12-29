/**
 * Academic management in the HOD dashboard (2026-12-23): /api/teacher/campus/hod/academic. Students, Teachers /
 * Faculty (with leave), Subjects (with allocation and syllabus tracking) and Substitutions.
 *
 * Nothing is copied: students are the department's User.campus records (admitted as the office admits them, on an
 * AI card), teachers are Teacher accounts (faculty details on Teacher.faculty), subjects and timetables stay in
 * Organization.campus. Attendance, marks, mentors and publications are read from where they already are. New
 * records with no other home — syllabus plans, achievements, mentoring meetings, leave, substitutions — are in
 * ./academicModels.js.
 */
const express = require('express');
const C = require('./core');
const User = require('../models/User');
const { SubjectPlan, StudentAchievement, MentorMeeting, FacultyLeave, Substitution } = require('./academicModels');
const { noticeTo, AssessmentScheme, Assessment } = require('./examModels');

const { same, idOk, str, int, num, ObjectId } = C;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CATEGORIES = ['theory', 'practical', 'elective', 'lab', 'project', 'other'];
const ROLES = ['Primary', 'Co-teacher', 'Lab', 'Elective'];
const LEAVE_KINDS = ['casual', 'sick', 'earned', 'duty', 'other'];
const ACH_KINDS = ['certificate', 'competition', 'award', 'extracurricular', 'academic'];

const minutes = (a, b) => { if (!a || !b) return 0; const [h1, m1] = a.split(':').map(Number); const [h2, m2] = b.split(':').map(Number); return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1)); };
const categoryOf = (s) => s.category || (s.kind === 'practical' ? 'practical' : 'theory');
/** The teachers who take a subject in one section: a teacher with sections allocated takes only those. */
const teachersIn = (s, section) => (s.teacherIds || []).filter((id) => {
    const a = (s.allocations || []).find((x) => same(x.teacherId, id));
    return !a || !a.sections?.length || a.sections.includes(section || '');
});
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();   // 1 Monday … 6 Saturday, 0 Sunday
const initials = (n) => String(n || '').trim();

module.exports = ({ safe, bad, nope, gone, teachersOf, deptView, admissionBody }) => {
    const r = express.Router();
    const org = (req) => req.organization._id;
    const dept = (req) => req.campusDept;
    const by = (req) => req.admin?.name || 'Head of department';
    const subjectsOf = (req) => req.campus.subjects.filter((s) => same(s.departmentId, dept(req)._id));
    const subjectOf = (req, id) => subjectsOf(req).find((s) => same(s._id, id));
    const { Teacher, Publication, ResearchProject } = require('../teacher/models');

    /** Every class period in the organization's timetables: { departmentId, semester, section, day, p, start, end, room, subject, teacherIds }. */
    const allSlots = (req, onlyDept = false) => {
        const out = [];
        for (const t of req.campus.timetables) {
            if (onlyDept && !same(t.departmentId, dept(req)._id)) continue;
            const times = new Map((t.periods || []).map((x) => [x.n, x]));
            for (const x of t.slots || []) {
                if (!x.subjectId) continue;
                const s = req.campus.subjects.find((y) => same(y._id, x.subjectId));
                if (!s) continue;
                const pt = times.get(x.p) || {};
                out.push({ departmentId: t.departmentId, semester: t.semester, section: t.section || '', day: x.day, p: x.p, start: pt.start || '', end: pt.end || '', room: x.room || '', subject: s, teacherIds: teachersIn(s, t.section || '') });
            }
        }
        return out;
    };

    /** The department's teachers: those teaching its subjects, its head, those whose profile names it. */
    const memberIds = async (req) => {
        const d = dept(req);
        const ids = new Set(subjectsOf(req).flatMap((x) => (x.teacherIds || []).map(String)));
        if (d.headId) ids.add(String(d.headId));
        const names = [d.name, d.code].filter(Boolean).map((x) => x.trim().toLowerCase());
        const all = await Teacher.find({ organizationId: org(req), status: { $ne: 'inactive' } }).select('department').lean();
        for (const t of all) if (String(t.department || '').split(',').some((x) => names.includes(x.trim().toLowerCase()))) ids.add(String(t._id));
        return [...ids];
    };
    const memberOf = async (req, id) => idOk(id) && (await memberIds(req)).includes(String(id));

    // ── Uploads: a photo or a document, to the CDN ─────────────────────────────
    const multer = require('multer');
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } }).single('file');
    r.post('/upload', (req, res, next) => upload(req, res, (err) => (err ? bad(res, err.code === 'LIMIT_FILE_SIZE' ? 'That file is over 10 MB.' : 'The file could not be read.') : next())), safe(async (req, res) => {
        const f = req.file;
        if (!f) return bad(res, 'Choose a file.');
        const photo = req.query.kind === 'photo';
        if (photo && !/^image\/(png|jpe?g|webp)$/.test(f.mimetype)) return bad(res, 'Choose a PNG, JPG or WebP picture.');
        if (!photo && !/\.(pdf|docx?|pptx?|xlsx?|png|jpe?g|txt)$/i.test(f.originalname)) return bad(res, 'Choose a PDF, Word, PowerPoint, Excel, picture or text file.');
        if (photo && f.size > 3 * 1024 * 1024) return bad(res, 'A photo can be up to 3 MB.');
        const { uploadToBunny } = require('../utils/bunnyStorage');
        const url = await uploadToBunny(f.buffer, f.originalname, photo ? 'campus-photos' : 'campus-documents');
        res.json({ url, name: f.originalname, size: f.size });
    }));

    // ════════════════════════════════════════════════════════════════════════
    // STUDENTS
    // ════════════════════════════════════════════════════════════════════════
    const studentQuery = (req, id) => User.findOne({ _id: id, organizationId: org(req), 'campus.departmentId': dept(req)._id });
    const studentView = (u) => ({
        ...C.studentRow(u), academicYear: u.campus?.academicYear || '', admittedAt: u.campus?.admittedAt || null,
        details: u.campus?.details || {}, active: u.campus?.status === 'studying'
    });

    r.get('/students', safe(async (req, res) => {
        const rows = await User.find({ organizationId: org(req), 'campus.departmentId': dept(req)._id, 'campus.status': { $in: ['studying', 'left'] } },
            { ...C.STUDENT_FIELDS, 'campus.academicYear': 1, 'campus.admittedAt': 1, 'campus.details': 1 }).limit(5000).lean();
        res.json({ department: deptView(dept(req)), detailFields: C.detailFieldsOf(req.campus), students: rows.sort(C.byRoll).map(studentView) });
    }));

    /** Register numbers are unique across the organization, not only the department. */
    const rollTaken = async (req, rollNo, exceptId) => rollNo && User.findOne({ organizationId: org(req), 'campus.rollNo': rollNo, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select('name').lean();
    const personal = (b) => {
        const s = b.student || {};
        const name = str(s.name, 80);
        if (name.length < 2) return { error: ['Enter the student’s full name.', 'name'] };
        const email = str(s.email, 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: ['Enter a valid email address.', 'email'] };
        const phone = str(s.phone, 20);
        const digits = phone.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) return { error: ['Enter a phone number of 10–15 digits.', 'phone'] };
        const picture = str(s.picture, 600);
        if (picture && !/^https:\/\//.test(picture)) return { error: ['Upload the photo again.', 'picture'] };
        return { value: { name, email, phone, picture } };
    };

    // No admissions here (2026-12-23, the owner): the institution admits students; the head edits their record.

    r.put('/students/:id', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The student');
        const u = await studentQuery(req, req.params.id).select('name email campus').lean();
        if (!u) return gone(res, 'The student');
        const b = req.body || {};
        const p = personal(b); if (p.error) return bad(res, ...p.error);
        if (b.rollNo !== undefined) {
            if (!str(b.rollNo, 40)) return bad(res, 'Enter the register number.', 'rollNo');
            const clash = await rollTaken(req, str(b.rollNo, 40), u._id);
            if (clash) return bad(res, `Register number ${str(b.rollNo, 40)} is already ${clash.name}’s.`, 'rollNo');
        }
        if (p.value.email !== String(u.email || '').toLowerCase() && await User.exists({ email: p.value.email, _id: { $ne: u._id } })) return bad(res, 'Another account already uses this email address.', 'email');
        const { value, error } = await admissionBody(req, dept(req), u.campus);
        if (error) return bad(res, ...error);
        const $set = { name: p.value.name, email: p.value.email, phone: p.value.phone, ...(p.value.picture ? { profilePicture: p.value.picture } : {}) };
        for (const [k, v] of Object.entries(value)) $set[`campus.${k}`] = v;
        if (b.admissionNo !== undefined) $set['campus.admissionNo'] = str(b.admissionNo, 40);
        await User.updateOne({ _id: u._id }, { $set });
        res.json({ message: `${p.value.name}’s record was saved.` });
    }));

    r.put('/students/:id/status', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The student');
        const u = await studentQuery(req, req.params.id).select('name campus.status').lean();
        if (!u || !['studying', 'left'].includes(u.campus?.status)) return gone(res, 'The student');
        const active = Boolean(req.body?.active);
        await User.updateOne({ _id: u._id }, { $set: active ? { 'campus.status': 'studying', 'campus.endedAt': null, 'campus.endReason': '' } : { 'campus.status': 'left', 'campus.endedAt': new Date(), 'campus.endReason': str(req.body?.reason, 300) || 'Deactivated by the head of department' } });
        res.json({ message: `${u.name} is now ${active ? 'active' : 'inactive'}.` });
    }));

    r.get('/students/:id', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The student');
        const u = await studentQuery(req, req.params.id).select({ ...C.STUDENT_FIELDS, 'campus.academicYear': 1, 'campus.admittedAt': 1, 'campus.details': 1, 'campus.attendance': 1, 'campus.marks': 1, 'campus.journey': 1, 'campus.endedAt': 1, 'campus.endReason': 1 }).lean();
        if (!u) return gone(res, 'The student');
        const subjects = subjectsOf(req);
        const att = C.attendanceSummary(u.campus.attendance || []);
        const bySubject = subjects.filter((s) => att.bySubject[String(s._id)]).map((s) => {
            const a = att.bySubject[String(s._id)];
            return { _id: s._id, code: s.code, name: s.name, semester: s.semester, held: a.held, present: a.present, absent: Math.max(0, a.held - a.present), percent: a.percent };
        }).sort((x, y) => x.semester - y.semester || String(x.code).localeCompare(String(y.code)));
        const exams = req.campus.exams.filter((e) => same(e.departmentId, dept(req)._id)).map((e) => ({ e, res: C.resultOf(req.campus, e, u.campus.marks || []) }))
            .filter(({ res: x }) => x.subjects.some((s) => s.marks !== undefined))
            .map(({ e, res: x }) => ({ _id: e._id, name: e.name, type: e.type || '', semester: e.semester, kind: e.kind, result: x.result, sgpa: x.sgpa, subjects: x.subjects.filter((s) => s.marks !== undefined).map((s) => ({ code: s.code, name: s.name, marks: s.marks, max: s.max, grade: s.grade || '', passed: s.passed })) }));
        const mentors = await Teacher.find({ organizationId: org(req), students360: u._id }).select('name phone email profilePicture designation').lean();
        const [meetings, achievements] = await Promise.all([
            MentorMeeting.find({ organizationId: org(req), studentId: u._id }).sort({ date: -1 }).lean(),
            StudentAchievement.find({ organizationId: org(req), studentId: u._id }).sort({ date: -1, createdAt: -1 }).lean()
        ]);
        res.json({
            student: { ...studentView(u), endedAt: u.campus.endedAt || null, endReason: u.campus.endReason || '', journey: u.campus.journey || [] },
            detailFields: C.detailFieldsOf(req.campus),
            // Their subjects semester by semester: the present one and every one before it.
            enrolment: subjects.filter((s) => s.semester <= u.campus.semester && s.active !== false).map((s) => ({ _id: s._id, code: s.code, name: s.name, semester: s.semester, credits: s.credits, category: categoryOf(s) })),
            attendance: { held: att.held, present: att.present, absent: Math.max(0, att.held - att.present), percent: att.percent, subjects: bySubject },
            exams,
            mentors: mentors.map((t) => ({ _id: t._id, name: t.name, phone: t.phone || '', email: t.email || '', designation: t.designation || '' })),
            meetings: meetings.map((m) => ({ ...m, mentor: mentors.find((t) => same(t._id, m.mentorId))?.name || '' })),
            achievements
        });
    }));

    r.post('/students/:id/achievements', safe(async (req, res) => {
        if (!idOk(req.params.id) || !await studentQuery(req, req.params.id).select('_id').lean()) return gone(res, 'The student');
        const b = req.body || {};
        if (!ACH_KINDS.includes(b.kind)) return bad(res, 'Choose the kind of achievement.', 'kind');
        const title = str(b.title, 200); if (!title) return bad(res, 'Enter the title.', 'title');
        if (b.date && !DATE.test(b.date)) return bad(res, 'Enter a valid date.', 'date');
        const fileUrl = str(b.fileUrl, 600); if (fileUrl && !/^https:\/\//.test(fileUrl)) return bad(res, 'Upload the document again.', 'file');
        await StudentAchievement.create({ organizationId: org(req), studentId: req.params.id, kind: b.kind, title, date: b.date || '', description: str(b.description, 1000), fileUrl, fileName: str(b.fileName, 200), by: by(req) });
        res.status(201).json({ message: 'Achievement added.' });
    }));
    r.delete('/students/:id/achievements/:aid', safe(async (req, res) => {
        if (!idOk(req.params.aid)) return gone(res, 'The achievement');
        const x = await StudentAchievement.findOneAndDelete({ _id: req.params.aid, organizationId: org(req), studentId: req.params.id });
        if (!x) return gone(res, 'The achievement');
        res.json({ message: 'Achievement removed.' });
    }));
    r.post('/students/:id/meetings', safe(async (req, res) => {
        if (!idOk(req.params.id) || !await studentQuery(req, req.params.id).select('_id').lean()) return gone(res, 'The student');
        const b = req.body || {};
        if (!DATE.test(String(b.date || ''))) return bad(res, 'Enter the meeting date.', 'date');
        if (b.date > C.today()) return bad(res, 'A meeting cannot be in the future.', 'date');
        const notes = str(b.notes, 2000); if (!notes) return bad(res, 'Write what was discussed.', 'notes');
        await MentorMeeting.create({ organizationId: org(req), studentId: req.params.id, mentorId: idOk(b.mentorId) ? b.mentorId : null, date: b.date, notes, followUp: str(b.followUp, 1000), by: by(req) });
        res.status(201).json({ message: 'Meeting recorded.' });
    }));
    r.delete('/students/:id/meetings/:mid', safe(async (req, res) => {
        if (!idOk(req.params.mid)) return gone(res, 'The meeting');
        const x = await MentorMeeting.findOneAndDelete({ _id: req.params.mid, organizationId: org(req), studentId: req.params.id });
        if (!x) return gone(res, 'The meeting');
        res.json({ message: 'Meeting removed.' });
    }));

    // ════════════════════════════════════════════════════════════════════════
    // FACULTY
    // ════════════════════════════════════════════════════════════════════════
    const facultyRow = (req, t, slots) => {
        const mine = subjectsOf(req).filter((s) => (s.teacherIds || []).some((id) => same(id, t._id)));
        const classes = [...new Set(slots.filter((x) => x.teacherIds.some((id) => same(id, t._id)) && same(x.departmentId, dept(req)._id)).map((x) => `${x.semester}|${x.section}`))]
            .map((k) => { const [sem, sec] = k.split('|'); return { semester: Number(sem), section: sec }; }).sort((a, b) => a.semester - b.semester || a.section.localeCompare(b.section));
        const f = t.faculty || {};
        return {
            _id: t._id, name: t.name, email: t.email || '', phone: t.phone || '', picture: t.profilePicture || '', designation: t.designation || '',
            department: t.department || '', hod: same(dept(req).headId, t._id), employeeId: f.employeeId || '', active: f.active !== false,
            accountPending: Boolean(t.passwordPending), joinedOn: f.joinedOn || '', employmentType: f.employmentType || '',
            subjects: mine.map((s) => ({ _id: s._id, code: s.code, name: s.name, semester: s.semester, category: categoryOf(s), sections: (s.allocations || []).find((a) => same(a.teacherId, t._id))?.sections || [], role: (s.allocations || []).find((a) => same(a.teacherId, t._id))?.role || 'Primary' })),
            classes
        };
    };
    const FACULTY_FIELDS = 'name email phone profilePicture designation department faculty passwordPending status';

    r.get('/faculty', safe(async (req, res) => {
        const ids = await memberIds(req);
        const rows = await Teacher.find({ _id: { $in: ids }, organizationId: org(req) }).select(FACULTY_FIELDS).sort({ name: 1 }).lean();
        const slots = allSlots(req, true);
        res.json({ department: deptView(dept(req)), faculty: rows.map((t) => facultyRow(req, t, slots)).sort((a, b) => (b.hod - a.hod) || a.name.localeCompare(b.name)) });
    }));

    /** The faculty record from a form. */
    const facultyBody = async (req, exceptId) => {
        const b = req.body || {};
        const name = str(b.name, 80); if (name.length < 2) return { error: ['Enter the full name.', 'name'] };
        const email = str(b.email, 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: ['Enter a valid email address.', 'email'] };
        const phone = str(b.phone, 20); const digits = phone.replace(/\D/g, '');
        if (digits.length < 10 || digits.length > 15) return { error: ['Enter a phone number of 10–15 digits.', 'phone'] };
        const employeeId = str(b.employeeId, 40);
        if (!employeeId) return { error: ['Enter the employee ID.', 'employeeId'] };
        const clash = await Teacher.findOne({ organizationId: org(req), 'faculty.employeeId': new RegExp(`^${employeeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'), ...(exceptId ? { _id: { $ne: exceptId } } : {}) }).select('name').lean();
        if (clash) return { error: [`Employee ID ${employeeId} is already ${clash.name}’s.`, 'employeeId'] };
        const designation = str(b.designation, 100); if (!designation) return { error: ['Choose the designation.', 'designation'] };
        for (const k of ['dob', 'joinedOn']) if (b[k] && !DATE.test(b[k])) return { error: ['Enter a valid date.', k] };
        if (b.dob && b.dob > C.today()) return { error: ['The date of birth cannot be in the future.', 'dob'] };
        const picture = str(b.picture, 600); if (picture && !/^https:\/\//.test(picture)) return { error: ['Upload the photo again.', 'picture'] };
        const quals = (Array.isArray(b.qualifications) ? b.qualifications : []).slice(0, 12).map((q) => ({ qualification: str(q?.qualification, 80), specialization: str(q?.specialization, 120), institution: str(q?.institution, 160), year: int(q?.year, 1950, 2100) })).filter((q) => q.qualification);
        const experienceYears = b.experienceYears === '' || b.experienceYears === undefined || b.experienceYears === null ? null : num(b.experienceYears, 0, 60, null);
        return {
            value: {
                name, email, phone, designation, picture,
                faculty: {
                    employeeId, dob: b.dob || '', address: str(b.address, 400), joinedOn: b.joinedOn || '', employmentType: str(b.employmentType, 40),
                    active: b.active !== false, qualifications: quals, experienceYears, previousInstitution: str(b.previousInstitution, 200),
                    specializations: str(b.specializations, 400), certifications: (Array.isArray(b.certifications) ? b.certifications : String(b.certifications || '').split(',')).map((x) => str(x, 120)).filter(Boolean).slice(0, 30)
                }
            }
        };
    };

    r.post('/faculty', safe(async (req, res) => {
        const { value, error } = await facultyBody(req);
        if (error) return bad(res, ...error);
        const twice = await require('../utils/signInLookup').teacherWithPhone(value.phone, { organizationId: org(req) });
        if (twice) return bad(res, `This mobile number is already ${twice}’s. Each teacher needs their own number.`, 'phone');
        const { createActivityTeacher, AccountError } = require('../teacher/accounts');
        let t;
        try {
            t = await createActivityTeacher({ name: value.name, email: value.email, phone: value.phone, designation: value.designation, department: dept(req).name, institution: req.organization.name }, { organizationId: org(req) });
        } catch (e) {
            if (e instanceof AccountError) return bad(res, e.message, e.field);
            throw e;
        }
        await Teacher.updateOne({ _id: t._id }, { $set: { faculty: value.faculty, ...(value.picture ? { profilePicture: value.picture } : {}) } });
        res.status(201).json({ message: `${t.name} was added. On the Sign Up page they choose Teacher, verify with ${t.phone} and set their password.`, facultyId: t._id });
    }));

    r.put('/faculty/:id', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const t = await Teacher.findOne({ _id: req.params.id, organizationId: org(req) }).select('email faculty').lean();
        if (!t) return gone(res, 'The teacher');
        const { value, error } = await facultyBody(req, t._id);
        if (error) return bad(res, ...error);
        if (value.email !== String(t.email || '').toLowerCase() && await Teacher.exists({ email: value.email, _id: { $ne: t._id } })) return bad(res, 'A teacher account already uses this email address.', 'email');
        const twice = await require('../utils/signInLookup').teacherWithPhone(value.phone, { organizationId: org(req), exceptId: t._id }).catch(() => null);
        if (twice && twice !== value.name) return bad(res, `This mobile number is already ${twice}’s.`, 'phone');
        const keepAch = t.faculty?.achievements || [];
        await Teacher.updateOne({ _id: t._id }, { $set: { name: value.name, email: value.email, phone: value.phone, designation: value.designation, faculty: { ...value.faculty, achievements: keepAch }, ...(value.picture ? { profilePicture: value.picture } : {}) } });
        res.json({ message: `${value.name}’s record was saved.` });
    }));

    r.put('/faculty/:id/status', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const active = Boolean(req.body?.active);
        const t = await Teacher.findOneAndUpdate({ _id: req.params.id, organizationId: org(req) }, { $set: { 'faculty.active': active } }, { returnDocument: 'after' }).select('name').lean();
        if (!t) return gone(res, 'The teacher');
        res.json({ message: `${t.name} is now ${active ? 'active' : 'inactive'} in the department.` });
    }));

    /** Teach exactly these subjects of the department (others' allocations untouched). */
    r.put('/faculty/:id/subjects', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const tid = new ObjectId(String(req.params.id));
        const want = new Set((Array.isArray(req.body?.subjectIds) ? req.body.subjectIds : []).map(String));
        const sections = req.body?.sections && typeof req.body.sections === 'object' ? req.body.sections : {};
        const valid = new Set(dept(req).sections || []);
        let changed = 0;
        for (const s of subjectsOf(req)) {
            const has = (s.teacherIds || []).some((id) => same(id, tid));
            const secs = (Array.isArray(sections[String(s._id)]) ? sections[String(s._id)] : []).map((x) => str(x, 10).toUpperCase()).filter((x) => valid.has(x));
            if (want.has(String(s._id))) {
                const allocations = [...(s.allocations || []).filter((a) => !same(a.teacherId, tid)), { teacherId: tid, sections: secs, role: (s.allocations || []).find((a) => same(a.teacherId, tid))?.role || 'Primary' }];
                const clash = timetableClash(req, { ...s, teacherIds: has ? s.teacherIds : [...(s.teacherIds || []), tid], allocations }, tid);
                if (clash) return bad(res, clash);
                await C.setItem(org(req), 'subjects', s._id, { teacherIds: has ? s.teacherIds : [...(s.teacherIds || []), tid], allocations });
                changed += 1;
            } else if (has) {
                await C.setItem(org(req), 'subjects', s._id, { teacherIds: s.teacherIds.filter((id) => !same(id, tid)), allocations: (s.allocations || []).filter((a) => !same(a.teacherId, tid)) });
                changed += 1;
            }
        }
        res.json({ message: changed ? 'Subject allocation saved.' : 'Nothing changed.' });
    }));

    /** A teacher put on a subject must not then have two classes in the same period. Only clashes that involve this
     *  subject and that the change would create are reported; a clash already in the timetable between other
     *  subjects (or one this subject already had) does not block saving it. */
    function timetableClash(req, subject, teacherId) {
        const days = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const clashes = (subj) => {
            const slots = allSlots(req).map((x) => (same(x.subject._id, subject._id) ? { ...x, subject: subj, teacherIds: teachersIn(subj, x.section) } : x))
                .filter((x) => x.teacherIds.some((id) => same(id, teacherId)));
            const byKey = new Map();
            for (const x of slots) { const k = `${x.day}-${x.start || x.p}`; byKey.set(k, [...(byKey.get(k) || []), x]); }
            const out = new Map();
            for (const list of byKey.values()) {
                const mine = list.filter((x) => same(x.subject._id, subject._id));
                for (const m of mine) for (const o of list) {
                    if (same(o.subject._id, m.subject._id) && o.semester === m.semester && o.section === m.section) continue;
                    out.set(`${m.day}-${m.p}-${m.semester}-${m.section}-${o.subject._id}-${o.semester}-${o.section}`,
                        `That gives the teacher two classes at once: ${m.subject.code || m.subject.name} (Sem ${m.semester}${m.section ? ` ${m.section}` : ''}) and ${o.subject.code || o.subject.name} (Sem ${o.semester}${o.section ? ` ${o.section}` : ''}) on ${days[m.day]}, period ${m.p}.`);
                }
            }
            return out;
        };
        const before = clashes(subjectOf(req, subject._id) || subject);
        for (const [k, msg] of clashes(subject)) if (!before.has(k)) return msg;
        return '';
    }

    r.get('/faculty/:id', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const t = await Teacher.findOne({ _id: req.params.id, organizationId: org(req) }).select(`${FACULTY_FIELDS} researchArea organizationJoinedAt students360`).lean();
        if (!t) return gone(res, 'The teacher');
        const slots = allSlots(req);
        const mineSlots = slots.filter((x) => x.teacherIds.some((id) => same(id, t._id)));
        const [leaves, pubs, projects] = await Promise.all([
            FacultyLeave.find({ organizationId: org(req), teacherId: t._id }).sort({ from: -1 }).limit(200).lean(),
            Publication.find({ teacherId: t._id }).select('title type status venue year doi url citations').sort({ year: -1 }).limit(200).lean(),
            ResearchProject.find({ teacherId: t._id }).select('title field goal createdAt').sort({ createdAt: -1 }).limit(100).lean()
        ]);
        const leaveDays = (l) => Math.round((new Date(`${l.to}T00:00:00Z`) - new Date(`${l.from}T00:00:00Z`)) / 864e5) + 1;
        const row = facultyRow(req, t, slots);
        // The department's class timetables the teacher has a period in, whole (2026-12-23): every period of the
        // class, the teacher's own marked, as the department's Timetable shows them.
        const subjectOfId = new Map(req.campus.subjects.map((x) => [String(x._id), x]));
        const grids = req.campus.timetables.filter((tt) => same(tt.departmentId, dept(req)._id) && (tt.slots || []).some((x) => {
            const sub = x.subjectId && subjectOfId.get(String(x.subjectId));
            return sub && teachersIn(sub, tt.section || '').some((id) => same(id, t._id));
        })).map((tt) => ({
            semester: tt.semester, section: tt.section || '',
            periods: (tt.periods || []).map((x) => ({ n: x.n, start: x.start || '', end: x.end || '' })).sort((a, b) => a.n - b.n),
            slots: (tt.slots || []).map((x) => {
                const sub = x.subjectId && subjectOfId.get(String(x.subjectId));
                return { day: x.day, p: x.p, brk: x.brk || '', room: x.room || '', code: sub?.code || '', name: sub?.name || '', mine: Boolean(sub && teachersIn(sub, tt.section || '').some((id) => same(id, t._id))) };
            })
        })).sort((a, b) => a.semester - b.semester || a.section.localeCompare(b.section));
        res.json({
            grids,
            faculty: { ...row, faculty: t.faculty || {}, researchArea: t.researchArea || '', joinedPlatform: t.organizationJoinedAt || null, mentees: (t.students360 || []).length },
            timetable: mineSlots.map((x) => ({ day: x.day, p: x.p, start: x.start, end: x.end, room: x.room, semester: x.semester, section: x.section, code: x.subject.code, subject: x.subject.name, department: req.campus.departments.find((d) => same(d._id, x.departmentId))?.code || '' }))
                .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start) || a.p - b.p),
            leave: {
                rows: leaves,
                approvedDays: leaves.filter((l) => l.status === 'approved').reduce((n, l) => n + leaveDays(l), 0),
                pending: leaves.filter((l) => l.status === 'pending').length
            },
            publications: pubs,
            projects
        });
    }));

    r.post('/faculty/:id/achievements', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const b = req.body || {};
        const title = str(b.title, 200); if (!title) return bad(res, 'Enter the title.', 'title');
        const fileUrl = str(b.fileUrl, 600); if (fileUrl && !/^https:\/\//.test(fileUrl)) return bad(res, 'Upload the document again.', 'file');
        await Teacher.updateOne({ _id: req.params.id, organizationId: org(req) }, { $push: { 'faculty.achievements': { _id: new ObjectId(), title, kind: str(b.kind, 40) || 'Award', year: int(b.year, 1950, 2100), note: str(b.note, 500), fileUrl } } });
        res.status(201).json({ message: 'Achievement added.' });
    }));
    r.delete('/faculty/:id/achievements/:aid', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id) || !idOk(req.params.aid)) return gone(res, 'The achievement');
        await Teacher.updateOne({ _id: req.params.id, organizationId: org(req) }, { $pull: { 'faculty.achievements': { _id: new ObjectId(req.params.aid) } } });
        res.json({ message: 'Achievement removed.' });
    }));

    // ── Leave ─────────────────────────────────────────────────────────────────
    const leaveView = (l, names) => ({ ...l, teacher: names.get(String(l.teacherId)) || '', days: Math.round((new Date(`${l.to}T00:00:00Z`) - new Date(`${l.from}T00:00:00Z`)) / 864e5) + 1 });
    r.get('/leaves', safe(async (req, res) => {
        const rows = await FacultyLeave.find({ organizationId: org(req), departmentId: dept(req)._id }).sort({ createdAt: -1 }).limit(500).lean();
        const names = new Map((await Teacher.find({ _id: { $in: rows.map((x) => x.teacherId) } }).select('name').lean()).map((t) => [String(t._id), t.name]));
        res.json({ leaves: rows.map((l) => leaveView(l, names)) });
    }));
    r.post('/faculty/:id/leaves', safe(async (req, res) => {
        if (!await memberOf(req, req.params.id)) return gone(res, 'The teacher');
        const b = req.body || {};
        if (!DATE.test(String(b.from || '')) || !DATE.test(String(b.to || ''))) return bad(res, 'Enter both dates.', 'from');
        if (b.to < b.from) return bad(res, 'The leave must end on or after its first day.', 'to');
        if (!LEAVE_KINDS.includes(b.kind)) return bad(res, 'Choose the kind of leave.', 'kind');
        const overlap = await FacultyLeave.findOne({ teacherId: req.params.id, status: { $in: ['pending', 'approved'] }, from: { $lte: b.to }, to: { $gte: b.from } }).lean();
        if (overlap) return bad(res, `There is already leave from ${overlap.from} to ${overlap.to}.`, 'from');
        await FacultyLeave.create({ organizationId: org(req), departmentId: dept(req)._id, teacherId: req.params.id, from: b.from, to: b.to, kind: b.kind, reason: str(b.reason, 500), status: 'approved', decidedBy: by(req), decidedAt: new Date() });
        res.status(201).json({ message: 'Leave recorded.' });
    }));
    r.put('/leaves/:id', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The leave');
        const status = req.body?.status;
        if (!['approved', 'rejected'].includes(status)) return bad(res, 'Approve or reject the leave.');
        const note = str(req.body?.note, 500);
        if (status === 'rejected' && !note) return bad(res, 'Give the reason for rejecting it.', 'note');
        const l = await FacultyLeave.findOneAndUpdate({ _id: req.params.id, organizationId: org(req), departmentId: dept(req)._id, status: 'pending' }, { $set: { status, note, decidedBy: by(req), decidedAt: new Date() } }, { returnDocument: 'after' }).lean();
        if (!l) return bad(res, 'This leave request was already decided or withdrawn.');
        noticeTo(org(req), l.teacherId, `leave:${l._id}`, { kind: 'leave', title: `Your leave from ${l.from} to ${l.to} was ${status}`, lines: note ? [note] : [], by: by(req) });
        res.json({ message: `Leave ${status}.` });
    }));

    // ════════════════════════════════════════════════════════════════════════
    // SUBJECTS
    // ════════════════════════════════════════════════════════════════════════
    const planSummary = (p) => {
        const units = p?.units || [];
        const doneUnit = (u) => (u.topics?.length ? u.topics.every((t) => t.done) : u.done);
        const done = units.filter(doneUnit).length;
        const topics = units.reduce((n, u) => n + (u.topics?.length || 0), 0);
        const topicsDone = units.reduce((n, u) => n + (u.topics || []).filter((t) => t.done).length, 0);
        // Progress by topics where there are topics; a unit without topics counts as one.
        const parts = units.reduce((n, u) => n + (u.topics?.length || 1), 0);
        const partsDone = units.reduce((n, u) => n + (u.topics?.length ? u.topics.filter((t) => t.done).length : u.done ? 1 : 0), 0);
        const lastDone = units.length && done === units.length ? units.map((u) => (u.topics?.length ? Math.max(...u.topics.map((t) => new Date(t.doneAt || 0).getTime())) : new Date(u.doneAt || 0).getTime())).reduce((a, b) => Math.max(a, b), 0) : 0;
        return { units: units.length, unitsDone: done, topics, topicsDone, percent: parts ? Math.round((partsDone / parts) * 100) : 0, completedOn: lastDone ? new Date(lastDone).toISOString().slice(0, 10) : '' };
    };
    const subjectRow = (s, teachers, plan) => ({
        _id: s._id, code: s.code || '', name: s.name, semester: s.semester, credits: s.credits ?? null, hours: s.hours ?? null, category: categoryOf(s), kind: s.kind,
        description: s.description || '', academicYear: s.academicYear || '', active: s.active !== false,
        allocations: (s.teacherIds || []).map((id) => { const a = (s.allocations || []).find((x) => same(x.teacherId, id)); const t = teachers.find((x) => same(x._id, id)); return t ? { teacherId: id, name: t.name, sections: a?.sections || [], role: a?.role || 'Primary' } : null; }).filter(Boolean),
        progress: planSummary(plan), expectedCompletion: plan?.expectedCompletion || '', syllabusFile: plan?.syllabusFile?.url ? { name: plan.syllabusFile.name || 'Syllabus', url: plan.syllabusFile.url } : null
    });

    r.get('/subjects', safe(async (req, res) => {
        const subjects = subjectsOf(req);
        const [teachers, plans] = await Promise.all([teachersOf(org(req)), SubjectPlan.find({ subjectId: { $in: subjects.map((s) => s._id) } }).lean()]);
        const planOf = new Map(plans.map((p) => [String(p.subjectId), p]));
        res.json({
            department: deptView(dept(req)), teachers: teachers.map((t) => ({ _id: t._id, name: t.name, designation: t.designation || '' })),
            subjects: subjects.map((s) => subjectRow(s, teachers, planOf.get(String(s._id)))).sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code, 'en', { numeric: true }))
        });
    }));

    const subjectBody = async (req, current = null) => {
        const b = req.body || {};
        const d = dept(req);
        const name = str(b.name, 120); if (!name) return { error: ['Enter the subject name.', 'name'] };
        const code = str(b.code, 20).toUpperCase(); if (!code) return { error: ['Enter the subject code.', 'code'] };
        if (!/^[A-Z0-9][A-Z0-9 \-/.]*$/.test(code)) return { error: ['A subject code uses letters, numbers, spaces, - / and . only.', 'code'] };
        const clash = subjectsOf(req).find((s) => String(s.code || '').toUpperCase() === code && (!current || !same(s._id, current._id)));
        if (clash) return { error: [`Subject code ${code} is already ${clash.name}’s (semester ${clash.semester}).`, 'code'] };
        const semester = int(b.semester, 1, d.semesters); if (!semester) return { error: [`Choose a semester from 1 to ${d.semesters}.`, 'semester'] };
        const category = CATEGORIES.includes(b.category) ? b.category : null; if (!category) return { error: ['Choose the subject type.', 'category'] };
        const credits = b.credits === '' || b.credits === undefined || b.credits === null ? null : num(b.credits, 0, 20, -1);
        if (credits === -1) return { error: ['Credits are a number from 0 to 20.', 'credits'] };
        const hours = b.hours === '' || b.hours === undefined || b.hours === null ? null : num(b.hours, 0, 1000, -1);
        if (hours === -1) return { error: ['Teaching hours are a number from 0 to 1000.', 'hours'] };
        const academicYear = str(b.academicYear, 20);
        if (academicYear && !/^\d{4}-\d{2}$/.test(academicYear)) return { error: ['Write the academic year as 2026-27.', 'academicYear'] };
        // Faculty: [{ teacherId, sections, role }]; one Primary teacher per section.
        const ok = new Map((await teachersOf(org(req))).map((t) => [String(t._id), t]));
        const valid = new Set(d.sections || []);
        const allocations = [];
        for (const a of Array.isArray(b.allocations) ? b.allocations : []) {
            if (!ok.has(String(a?.teacherId))) return { error: ['Choose the faculty from the list.', 'allocations'] };
            if (allocations.some((x) => same(x.teacherId, a.teacherId))) return { error: [`${ok.get(String(a.teacherId)).name} is listed twice.`, 'allocations'] };
            const sections = (Array.isArray(a.sections) ? a.sections : []).map((x) => str(x, 10).toUpperCase());
            if (sections.some((x) => !valid.has(x))) return { error: ['Choose sections of the department.', 'allocations'] };
            allocations.push({ teacherId: new ObjectId(String(a.teacherId)), sections, role: ROLES.includes(a.role) ? a.role : 'Primary' });
        }
        const sectionsAll = (d.sections || []).length ? d.sections : [''];
        for (const sec of sectionsAll) {
            const primaries = allocations.filter((a) => a.role === 'Primary' && (!a.sections.length || a.sections.includes(sec)));
            if (primaries.length > 1) return { error: [`${primaries.map((a) => ok.get(String(a.teacherId)).name).join(' and ')} are both the primary teacher${sec ? ` of section ${sec}` : ''}. Make one a co-teacher.`, 'allocations'] };
        }
        const kind = ['practical', 'lab'].includes(category) ? 'practical' : current?.kind === 'both' && category === 'theory' ? 'both' : 'theory';
        return {
            value: {
                departmentId: d._id, name, code, semester, category, kind, credits, hours, academicYear, description: str(b.description, 2000),
                active: b.active !== false, teacherIds: allocations.map((a) => a.teacherId), allocations
            }
        };
    };
    /** The syllabus from a form, keeping topics already ticked off (by their id). */
    const planBody = (b, current) => {
        const p = b.plan || {};
        const oldUnits = new Map((current?.units || []).map((u) => [String(u._id), u]));
        const units = [];
        for (const [i, u] of (Array.isArray(p.units) ? p.units : []).slice(0, 30).entries()) {
            const title = str(u?.title, 160); if (!title) return { error: [`Give unit ${i + 1} a title.`, 'units'] };
            if (u.plannedDate && !DATE.test(u.plannedDate)) return { error: [`Unit ${i + 1}: enter a valid planned date.`, 'units'] };
            const old = idOk(u._id) ? oldUnits.get(String(u._id)) : null;
            const oldTopics = new Map((old?.topics || []).map((t) => [String(t._id), t]));
            const topics = (Array.isArray(u.topics) ? u.topics : []).slice(0, 60).map((t) => ({ name: str(typeof t === 'string' ? t : t?.name, 200), id: typeof t === 'object' ? t?._id : null })).filter((t) => t.name)
                .map((t) => { const o = idOk(t.id) ? oldTopics.get(String(t.id)) : null; return o ? { _id: o._id, name: t.name, done: o.done, doneAt: o.doneAt, doneBy: o.doneBy } : { name: t.name }; });
            units.push({ ...(old ? { _id: old._id, done: old.done, doneAt: old.doneAt } : {}), title, description: str(u.description, 1000), hours: u.hours === '' || u.hours === undefined || u.hours === null ? null : num(u.hours, 0, 500, null), plannedDate: u.plannedDate || '', topics });
        }
        if (p.expectedCompletion && !DATE.test(p.expectedCompletion)) return { error: ['Enter a valid expected completion date.', 'expectedCompletion'] };
        // Only the parts the form sent are set, so a form that sends just the syllabus file keeps the rest.
        const value = {};
        if ('objectives' in p) value.objectives = str(p.objectives, 3000);
        if ('expectedCompletion' in p) value.expectedCompletion = p.expectedCompletion || '';
        if ('units' in p) value.units = units;
        if ('references' in p) value.references = (Array.isArray(p.references) ? p.references : []).slice(0, 40).map((x) => ({ title: str(x?.title, 200), author: str(x?.author, 160), publisher: str(x?.publisher, 160), link: /^https?:\/\//.test(String(x?.link || '')) ? str(x.link, 600) : '' })).filter((x) => x.title);
        if ('syllabusFile' in p) value.syllabusFile = p.syllabusFile && /^https?:\/\//.test(String(p.syllabusFile.url || '')) ? { name: str(p.syllabusFile.name, 200) || 'Syllabus', url: str(p.syllabusFile.url, 600), size: num(p.syllabusFile.size, 0, 1e9, 0) } : null;
        return { value };
    };

    r.post('/subjects', safe(async (req, res) => {
        const { value, error } = await subjectBody(req); if (error) return bad(res, ...error);
        const plan = planBody(req.body || {}, null); if (plan.error) return bad(res, ...plan.error);
        if (req.campus.subjects.length >= 3000) return bad(res, 'Your organization has reached the limit of subjects.');
        const id = new ObjectId();
        await C.pushItem(org(req), 'subjects', { _id: id, ...value });
        await SubjectPlan.create({ organizationId: org(req), departmentId: dept(req)._id, subjectId: id, ...plan.value });
        res.status(201).json({ message: `${value.name} was added to semester ${value.semester}.`, subjectId: id });
    }));
    r.put('/subjects/:id', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s) return gone(res, 'The subject');
        const { value, error } = await subjectBody(req, s); if (error) return bad(res, ...error);
        for (const a of value.allocations) {
            const clash = timetableClash(req, { ...s, ...value }, a.teacherId);
            if (clash) return bad(res, clash, 'allocations');
        }
        let plan = null;
        if (req.body?.plan) {
            const current = await SubjectPlan.findOne({ subjectId: s._id }).lean();
            plan = planBody(req.body, current); if (plan.error) return bad(res, ...plan.error);
        }
        await C.setItem(org(req), 'subjects', s._id, value);
        if (plan) await SubjectPlan.updateOne({ subjectId: s._id }, { $set: { organizationId: org(req), departmentId: dept(req)._id, ...plan.value } }, { upsert: true });
        res.json({ message: `${value.name} saved.` });
    }));
    r.put('/subjects/:id/status', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s) return gone(res, 'The subject');
        const active = Boolean(req.body?.active);
        await C.setItem(org(req), 'subjects', s._id, { active });
        res.json({ message: `${s.name} is now ${active ? 'active' : 'inactive'}.` });
    }));
    r.delete('/subjects/:id', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s) return gone(res, 'The subject');
        if (req.campus.timetables.some((t) => (t.slots || []).some((x) => same(x.subjectId, s._id)))) return bad(res, `${s.name} is in a class timetable. Take it out of the timetable first, or make the subject inactive.`);
        if (await User.exists({ organizationId: org(req), 'campus.marks.s': s._id })) return bad(res, `${s.name} has marks entered. Make it inactive instead.`);
        if (req.campus.exams.some((e) => (e.subjects || []).some((x) => same(x.subjectId, s._id)) && (e.schedule || []).some((x) => same(x.subjectId, s._id)))) return bad(res, `${s.name} is scheduled in an examination. Make it inactive instead.`);
        await C.pullItem(org(req), 'subjects', s._id);
        await SubjectPlan.deleteOne({ subjectId: s._id });
        res.json({ message: `${s.name} was deleted.` });
    }));

    r.get('/subjects/:id', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s) return gone(res, 'The subject');
        const teachers = await teachersOf(org(req));
        const [plan, people, students, schemes, assessments] = await Promise.all([
            SubjectPlan.findOne({ subjectId: s._id }).lean(),
            Teacher.find({ _id: { $in: s.teacherIds || [] } }).select('name designation faculty').lean(),
            User.find({ organizationId: org(req), 'campus.departmentId': dept(req)._id, 'campus.semester': s.semester, 'campus.status': { $in: ['studying', 'left'] } }, C.STUDENT_FIELDS).lean(),
            AssessmentScheme.find({ organizationId: org(req), departmentId: dept(req)._id, semester: s.semester, subjectId: { $in: [s._id, null] } }).lean(),
            Assessment.find({ organizationId: org(req), departmentId: dept(req)._id, subjectId: s._id }).select('kind title maxMarks date status section').lean().catch(() => [])
        ]);
        const scheme = schemes.find((x) => same(x.subjectId, s._id)) || schemes.find((x) => !x.subjectId) || null;
        const slots = allSlots(req, true).filter((x) => same(x.subject._id, s._id));
        const exams = req.campus.exams.filter((e) => same(e.departmentId, dept(req)._id) && (e.subjects || []).some((x) => same(x.subjectId, s._id)) && !['cancelled', 'archived'].includes(e.status))
            .map((e) => { const x = e.subjects.find((y) => same(y.subjectId, s._id)); return { _id: e._id, name: e.name, type: e.type || '', maxMarks: x.maxMarks ?? e.maxMarks, passMarks: x.passMarks ?? e.passMarks, mode: x.mode || 'theory' }; });
        const row = subjectRow(s, teachers, plan);
        res.json({
            subject: row,
            plan: plan || { objectives: '', expectedCompletion: '', units: [], references: [], documents: [], log: [], syllabusFile: null },
            faculty: row.allocations.map((a) => {
                const t = people.find((x) => same(x._id, a.teacherId)) || {};
                const classes = [...new Set(slots.filter((x) => x.teacherIds.some((id) => same(id, a.teacherId))).map((x) => `Sem ${x.semester}${x.section ? ` ${x.section}` : ''}`))];
                return { ...a, employeeId: t.faculty?.employeeId || '', designation: t.designation || '', classes };
            }),
            students: students.sort(C.byRoll).map((u) => ({ ...C.studentRow(u), enrolled: u.campus?.status === 'studying' })),
            assessment: {
                scheme: scheme ? { total: scheme.total, components: scheme.components, own: same(scheme.subjectId, s._id) } : null,
                assessments, exams
            },
            department: deptView(dept(req))
        });
    }));
    r.post('/subjects/:id/documents', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s) return gone(res, 'The subject');
        const url = str(req.body?.url, 600); if (!/^https:\/\//.test(url)) return bad(res, 'Upload the document first.');
        await SubjectPlan.updateOne({ subjectId: s._id }, { $setOnInsert: { organizationId: org(req), departmentId: dept(req)._id }, $push: { documents: { _id: new ObjectId(), name: str(req.body?.name, 200) || 'Document', url, size: num(req.body?.size, 0, 1e9, 0), at: new Date(), by: by(req) } } }, { upsert: true });
        res.status(201).json({ message: 'Document added.' });
    }));
    r.delete('/subjects/:id/documents/:docId', safe(async (req, res) => {
        const s = subjectOf(req, req.params.id); if (!s || !idOk(req.params.docId)) return gone(res, 'The document');
        await SubjectPlan.updateOne({ subjectId: s._id }, { $pull: { documents: { _id: new ObjectId(req.params.docId) } } });
        res.json({ message: 'Document removed.' });
    }));

    // ── Syllabus tracking ────────────────────────────────────────────────────
    r.get('/syllabus', safe(async (req, res) => {
        const subjects = subjectsOf(req).filter((s) => s.active !== false);
        const [teachers, plans] = await Promise.all([teachersOf(org(req)), SubjectPlan.find({ subjectId: { $in: subjects.map((s) => s._id) } }).lean()]);
        const planOf = new Map(plans.map((p) => [String(p.subjectId), p]));
        const today = C.today();
        res.json({
            today,
            rows: subjects.map((s) => {
                const p = planOf.get(String(s._id));
                const row = subjectRow(s, teachers, p);
                const g = row.progress;
                const status = !g.units ? 'no_syllabus' : g.unitsDone === g.units ? 'completed' : p?.expectedCompletion && p.expectedCompletion < today ? 'delayed' : g.percent ? 'in_progress' : 'not_started';
                return {
                    ...row, status, lastUpdate: p?.log?.length ? p.log[p.log.length - 1] : null,
                    units: (p?.units || []).map((u) => {
                        const total = u.topics?.length || 0; const done = (u.topics || []).filter((t) => t.done).length;
                        const finished = total ? done === total : u.done;
                        const doneAt = finished ? (total ? new Date(Math.max(...u.topics.map((t) => new Date(t.doneAt || 0).getTime()))) : u.doneAt) : null;
                        return { _id: u._id, title: u.title, total, done, pending: total - done, plannedDate: u.plannedDate || '', doneAt: doneAt ? new Date(doneAt).toISOString().slice(0, 10) : '', status: finished ? 'completed' : u.plannedDate && u.plannedDate < today ? 'delayed' : done ? 'in_progress' : 'not_started' };
                    }),
                    log: (p?.log || []).slice(-20).reverse()
                };
            }).sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code, 'en', { numeric: true }))
        });
    }));

    // ════════════════════════════════════════════════════════════════════════
    // SUBSTITUTIONS — beside the class timetable, never in it
    // ════════════════════════════════════════════════════════════════════════
    const busyOn = async (req, date) => {
        const day = weekdayOf(date);
        const slots = allSlots(req).filter((x) => x.day === day);
        const [subs, leaves] = await Promise.all([
            Substitution.find({ organizationId: org(req), date, status: { $ne: 'cancelled' } }).lean(),
            FacultyLeave.find({ organizationId: org(req), status: 'approved', from: { $lte: date }, to: { $gte: date } }).select('teacherId').lean()
        ]);
        return { day, slots, subs, onLeave: new Set(leaves.map((l) => String(l.teacherId))) };
    };
    /** Why `teacherId` cannot take a class at `start`–`end` (period p) on that day, or ''. */
    const conflictFor = (busy, teacherId, x, exceptSubId = null) => {
        if (busy.onLeave.has(String(teacherId))) return 'On approved leave that day';
        const overlaps = (y) => (x.start && y.start ? y.start < x.end && x.start < y.end : y.p === x.p);
        const own = busy.slots.find((y) => overlaps(y) && y.teacherIds.some((id) => same(id, teacherId)) && !busy.subs.some((s) => same(s.absentId, teacherId) && s.period === y.p && s.semester === y.semester && s.section === y.section));
        if (own) return `Has ${own.subject.code || own.subject.name} (Sem ${own.semester}${own.section ? ` ${own.section}` : ''}) then`;
        const sub = busy.subs.find((s) => same(s.replacementId, teacherId) && (!exceptSubId || !same(s._id, exceptSubId)) && (x.start && s.start ? s.start < x.end && x.start < s.end : s.period === x.p));
        if (sub) return 'Already substituting another class then';
        return '';
    };

    r.get('/substitutions', safe(async (req, res) => {
        const q = {};
        if (DATE.test(String(req.query.from || ''))) q.$gte = req.query.from;
        if (DATE.test(String(req.query.to || ''))) q.$lte = req.query.to;
        const rows = await Substitution.find({ organizationId: org(req), departmentId: dept(req)._id, ...(Object.keys(q).length ? { date: q } : {}) }).sort({ date: -1, period: 1 }).limit(1000).lean();
        const names = new Map((await Teacher.find({ _id: { $in: [...rows.map((x) => x.absentId), ...rows.map((x) => x.replacementId).filter(Boolean)] } }).select('name').lean()).map((t) => [String(t._id), t.name]));
        res.json({
            department: deptView(dept(req)),
            rows: rows.map((x) => { const s = req.campus.subjects.find((y) => same(y._id, x.subjectId)); return { ...x, absent: names.get(String(x.absentId)) || '', replacement: x.replacementId ? names.get(String(x.replacementId)) || '' : '', subject: s?.name || '', code: s?.code || '' }; })
        });
    }));

    /** The classes an absent teacher has on a day, and who could take each. */
    r.get('/substitutions/plan', safe(async (req, res) => {
        const date = String(req.query.date || '');
        if (!DATE.test(date)) return bad(res, 'Choose the date.', 'date');
        if (!await memberOf(req, req.query.teacherId)) return bad(res, 'Choose the absent teacher.', 'teacherId');
        const busy = await busyOn(req, date);
        if (!busy.day) return res.json({ day: 0, classes: [], candidates: [] });
        const ids = await memberIds(req);
        const people = await Teacher.find({ _id: { $in: ids }, organizationId: org(req) }).select('name designation faculty').sort({ name: 1 }).lean();
        const classes = busy.slots.filter((x) => same(x.departmentId, dept(req)._id) && x.teacherIds.some((id) => same(id, req.query.teacherId)))
            .sort((a, b) => a.p - b.p).map((x) => {
                const existing = busy.subs.find((s) => same(s.departmentId, dept(req)._id) && s.semester === x.semester && s.section === x.section && s.period === x.p);
                return {
                    semester: x.semester, section: x.section, period: x.p, start: x.start, end: x.end, room: x.room, subjectId: x.subject._id, code: x.subject.code, subject: x.subject.name,
                    existing: existing ? { _id: existing._id, status: existing.status, replacementId: existing.replacementId } : null,
                    candidates: people.filter((t) => !same(t._id, req.query.teacherId) && t.faculty?.active !== false).map((t) => ({ _id: t._id, name: t.name, designation: t.designation || '', conflict: conflictFor(busy, t._id, { start: x.start, end: x.end, p: x.p }, existing?._id) }))
                        .sort((a, b) => Boolean(a.conflict) - Boolean(b.conflict) || a.name.localeCompare(b.name))
                };
            });
        res.json({ day: busy.day, onLeave: busy.onLeave.has(String(req.query.teacherId)), classes });
    }));

    /** Dashboard bell for both teachers, and an email to the replacement — when they are newly given the class
     *  (`prevRep` is who had it before), or when a class they had is cancelled. */
    const notifySub = (req, x, subject, prevRep = null) => {
        const when = `${x.date}, period ${x.period}${x.start ? ` (${x.start}–${x.end})` : ''}`;
        const cls = `${subject?.code || subject?.name || ''} · Sem ${x.semester}${x.section ? ` ${x.section}` : ''}${x.room ? ` · ${x.room}` : ''}`;
        if (x.replacementId && x.status !== 'cancelled') noticeTo(org(req), x.replacementId, `sub:${x._id}`, { kind: 'substitution', title: `Substitution: you take ${cls}`, lines: [when, 'Confirm it from My Substitutions.'], by: by(req) });
        if (x.replacementId && x.status === 'cancelled') noticeTo(org(req), x.replacementId, `sub:${x._id}`, { kind: 'substitution', title: `Substitution cancelled: ${cls}`, lines: [when, 'You no longer take this class.'], by: by(req) });
        noticeTo(org(req), x.absentId, `sub-absent:${x._id}`, { kind: 'substitution', title: x.status === 'cancelled' ? `Substitution cancelled for ${cls}` : `Your class ${cls} is covered`, lines: [when], by: by(req) });
        const cancelled = x.status === 'cancelled';
        if (!x.replacementId || (!cancelled && same(prevRep, x.replacementId))) return;
        (async () => {
            const { sendEmail } = require('../utils/emailService');
            const { escapeHtml: h } = require('../utils/escapeHtml');
            const [t, absent] = await Promise.all([Teacher.findById(x.replacementId).select('name email').lean(), Teacher.findById(x.absentId).select('name').lean()]);
            if (!t?.email) return;
            const day = new Date(`${x.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
            const rows = [['Date', day], ['Period', `${x.period}${x.start ? ` (${x.start}–${x.end})` : ''}`], ['Subject', `${subject?.code ? `${subject.code} ` : ''}${subject?.name || ''}`], ['Class', `${dept(req).name}, semester ${x.semester}${x.section ? `, section ${x.section}` : ''}`], ...(x.room ? [['Room', x.room]] : []), ...(absent ? [['In place of', absent.name]] : [])];
            const table = `<table cellpadding="4">${rows.map(([k, v]) => `<tr><td><b>${h(k)}</b></td><td>${h(v)}</td></tr>`).join('')}</table>`;
            await sendEmail({
                to: t.email, toName: t.name,
                subject: cancelled ? `Substitution cancelled: ${subject?.code || subject?.name || 'class'} on ${day}` : `Substitution: you take ${subject?.code || subject?.name || 'a class'} on ${day}`,
                htmlContent: `<p>Dear ${h(t.name)},</p>`
                    + (cancelled ? '<p>This substitution has been <b>cancelled</b>; you no longer take the class:</p>' : '<p>You have been assigned to take this class:</p>')
                    + table
                    + (cancelled ? '' : '<p>Please confirm it on your teacher dashboard under <b>My Substitutions</b>.</p>')
                    + `<p>— ${h(by(req))}</p>`
            });
        })().catch((err) => console.error('[substitution] email', err.message));
    };

    r.post('/substitutions', safe(async (req, res) => {
        const b = req.body || {};
        const date = String(b.date || '');
        if (!DATE.test(date)) return bad(res, 'Choose the date.', 'date');
        if (date < C.today()) return bad(res, 'Substitutions are for today or a later day.', 'date');
        if (!await memberOf(req, b.absentId)) return bad(res, 'Choose the absent teacher.', 'absentId');
        const items = Array.isArray(b.items) ? b.items : [];
        if (!items.length) return bad(res, 'Choose at least one class to cover.');
        const busy = await busyOn(req, date);
        const ids = new Set(await memberIds(req));
        const conflicts = [];
        const plan = [];
        for (const it of items) {
            const slot = busy.slots.find((x) => same(x.departmentId, dept(req)._id) && x.semester === Number(it.semester) && x.section === String(it.section || '') && x.p === Number(it.period) && same(x.subject._id, it.subjectId) && x.teacherIds.some((id) => same(id, b.absentId)));
            if (!slot) return bad(res, 'One of the classes is not in that teacher’s timetable for the day.');
            const rep = it.replacementId && idOk(it.replacementId) ? String(it.replacementId) : null;
            if (rep && !ids.has(rep)) return bad(res, 'Choose the replacement from the department’s teachers.');
            if (rep && same(rep, b.absentId)) return bad(res, 'The absent teacher cannot cover their own class.');
            const existing = busy.subs.find((s) => same(s.departmentId, dept(req)._id) && s.semester === slot.semester && s.section === slot.section && s.period === slot.p);
            const why = rep ? conflictFor(busy, rep, { start: slot.start, end: slot.end, p: slot.p }, existing?._id) : '';
            if (why) conflicts.push(`Period ${slot.p} (${slot.subject.code || slot.subject.name}): ${why}.`);
            plan.push({ slot, rep, existing });
            // Two classes at once given to the same replacement in this request.
            if (rep) busy.subs.push({ _id: null, replacementId: rep, start: slot.start, end: slot.end, period: slot.p });
        }
        if (conflicts.length && !b.force) return res.status(409).json({ message: 'Some replacements are not free.', conflicts });
        let n = 0;
        for (const { slot, rep, existing } of plan) {
            const fields = { organizationId: org(req), departmentId: dept(req)._id, date, semester: slot.semester, section: slot.section, period: slot.p, start: slot.start, end: slot.end, room: slot.room, subjectId: slot.subject._id, absentId: b.absentId, replacementId: rep, status: rep ? 'assigned' : 'pending', by: by(req), note: str(b.note, 300) };
            const doc = existing ? await Substitution.findByIdAndUpdate(existing._id, { $set: fields }, { returnDocument: 'after' }).lean() : (await Substitution.create(fields)).toObject();
            notifySub(req, doc, slot.subject, existing?.replacementId || null);
            n += 1;
        }
        res.status(201).json({ message: `${n} class${n === 1 ? '' : 'es'} saved${plan.some((x) => x.rep) ? '; the teachers were notified' : ''}.` });
    }));

    r.put('/substitutions/:id', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The substitution');
        const x = await Substitution.findOne({ _id: req.params.id, organizationId: org(req), departmentId: dept(req)._id }).lean();
        if (!x) return gone(res, 'The substitution');
        const b = req.body || {};
        const set = {};
        if (b.status === 'cancelled') set.status = 'cancelled';
        else {
            const rep = idOk(b.replacementId) ? String(b.replacementId) : null;
            if (!rep) return bad(res, 'Choose the replacement teacher.', 'replacementId');
            if (!await memberOf(req, rep) || same(rep, x.absentId)) return bad(res, 'Choose another teacher of the department.', 'replacementId');
            const busy = await busyOn(req, x.date);
            const why = conflictFor(busy, rep, { start: x.start, end: x.end, p: x.period }, x._id);
            if (why && !b.force) return res.status(409).json({ message: why, conflicts: [why] });
            Object.assign(set, { replacementId: rep, status: same(rep, x.replacementId) && x.status === 'confirmed' ? 'confirmed' : 'assigned' });
        }
        const doc = await Substitution.findByIdAndUpdate(x._id, { $set: set }, { returnDocument: 'after' }).lean();
        notifySub(req, doc, req.campus.subjects.find((s) => same(s._id, x.subjectId)), x.status === 'cancelled' ? null : x.replacementId);
        res.json({ message: set.status === 'cancelled' ? 'Substitution cancelled.' : 'Replacement saved and notified.' });
    }));

    // The department's teachers (for pickers), and its sections and semesters.
    r.get('/meta', safe(async (req, res) => {
        const ids = await memberIds(req);
        const rows = await Teacher.find({ _id: { $in: ids }, organizationId: org(req) }).select('name designation faculty').sort({ name: 1 }).lean();
        res.json({ department: deptView(dept(req)), teachers: rows.map((t) => ({ _id: t._id, name: t.name, designation: t.designation || '', employeeId: t.faculty?.employeeId || '', active: t.faculty?.active !== false })) });
    }));

    void nope; void initials;
    return r;
};
