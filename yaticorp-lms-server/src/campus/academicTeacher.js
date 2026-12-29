/**
 * A teacher's side of academic management (2026-12-23): /api/teacher/campus/academic. Their leave requests,
 * the syllabus of the subjects they teach (ticking topics off), and the classes they are asked to substitute.
 */
const express = require('express');
const C = require('./core');
const { SubjectPlan, FacultyLeave, Substitution } = require('./academicModels');
const { noticeTo } = require('./examModels');

const { same, idOk, str } = C;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KINDS = ['casual', 'sick', 'earned', 'duty', 'other'];

module.exports = ({ safe, bad, gone }) => {
    const r = express.Router();
    const org = (req) => req.organization._id;
    const me = (req) => req.admin._id;
    const mine = (req) => req.campus.subjects.filter((s) => (s.teacherIds || []).some((t) => same(t, me(req))));
    const dayCount = (l) => Math.round((new Date(`${l.to}T00:00:00Z`) - new Date(`${l.from}T00:00:00Z`)) / 864e5) + 1;
    /** The department a teacher's leave goes to: the one they teach most subjects in. */
    const homeDept = (req) => {
        const n = new Map();
        for (const s of mine(req)) n.set(String(s.departmentId), (n.get(String(s.departmentId)) || 0) + 1);
        const best = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
        const head = req.campus.departments.find((d) => same(d.headId, me(req)));
        return best ? req.campus.departments.find((d) => same(d._id, best[0])) : head || null;
    };

    // ── Leave ─────────────────────────────────────────────────────────────────
    r.get('/leaves', safe(async (req, res) => {
        const rows = await FacultyLeave.find({ organizationId: org(req), teacherId: me(req) }).sort({ from: -1 }).limit(200).lean();
        res.json({ department: homeDept(req)?.name || '', leaves: rows.map((l) => ({ ...l, days: dayCount(l) })) });
    }));
    r.post('/leaves', safe(async (req, res) => {
        const b = req.body || {};
        const d = homeDept(req);
        if (!d) return bad(res, 'You are not teaching in a department yet.');
        if (!DATE.test(String(b.from || '')) || !DATE.test(String(b.to || ''))) return bad(res, 'Enter both dates.', 'from');
        if (b.to < b.from) return bad(res, 'The leave must end on or after its first day.', 'to');
        if (!KINDS.includes(b.kind)) return bad(res, 'Choose the kind of leave.', 'kind');
        const reason = str(b.reason, 500); if (!reason) return bad(res, 'Give the reason.', 'reason');
        const overlap = await FacultyLeave.findOne({ teacherId: me(req), status: { $in: ['pending', 'approved'] }, from: { $lte: b.to }, to: { $gte: b.from } }).lean();
        if (overlap) return bad(res, `You already have leave from ${overlap.from} to ${overlap.to}.`, 'from');
        const l = await FacultyLeave.create({ organizationId: org(req), departmentId: d._id, teacherId: me(req), from: b.from, to: b.to, kind: b.kind, reason });
        if (d.headId && !same(d.headId, me(req))) noticeTo(org(req), d.headId, `leave-ask:${l._id}`, { kind: 'leave', title: `${req.admin.name} asked for leave from ${b.from} to ${b.to}`, lines: [reason, 'Review it in Faculty → Leave.'], by: req.admin.name });
        res.status(201).json({ message: 'Your leave request was sent to the head of department.' });
    }));
    r.put('/leaves/:id/cancel', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The leave');
        const l = await FacultyLeave.findOneAndUpdate({ _id: req.params.id, teacherId: me(req), status: 'pending' }, { $set: { status: 'cancelled' } });
        if (!l) return bad(res, 'Only a request not yet decided can be withdrawn.');
        res.json({ message: 'Leave request withdrawn.' });
    }));

    // ── My syllabus ──────────────────────────────────────────────────────────
    r.get('/syllabus', safe(async (req, res) => {
        const subjects = mine(req).filter((s) => s.active !== false);
        const plans = await SubjectPlan.find({ subjectId: { $in: subjects.map((s) => s._id) } }).lean();
        const planOf = new Map(plans.map((p) => [String(p.subjectId), p]));
        res.json({
            today: C.today(),
            subjects: subjects.map((s) => {
                const p = planOf.get(String(s._id)) || {};
                return { _id: s._id, code: s.code || '', name: s.name, semester: s.semester, department: req.campus.departments.find((d) => same(d._id, s.departmentId))?.code || '', expectedCompletion: p.expectedCompletion || '', units: p.units || [], log: (p.log || []).slice(-15).reverse() };
            }).sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code))
        });
    }));
    /** Tick topics (or a unit without topics) done or not done; a note goes to the log. */
    r.put('/syllabus/:subjectId', safe(async (req, res) => {
        const s = mine(req).find((x) => same(x._id, req.params.subjectId));
        if (!s) return gone(res, 'The subject');
        const p = await SubjectPlan.findOne({ subjectId: s._id });
        if (!p || !p.units.length) return bad(res, 'The head of department has not set this subject’s syllabus yet.');
        const done = new Set((Array.isArray(req.body?.done) ? req.body.done : []).map(String));
        const now = new Date();
        let changed = 0;
        for (const u of p.units) {
            if (u.topics.length) {
                for (const t of u.topics) {
                    const want = done.has(String(t._id));
                    if (want !== Boolean(t.done)) { t.done = want; t.doneAt = want ? now : null; t.doneBy = want ? req.admin.name : ''; changed += 1; }
                }
                u.done = u.topics.every((t) => t.done); u.doneAt = u.done ? (u.doneAt || now) : null;
            } else {
                const want = done.has(String(u._id));
                if (want !== Boolean(u.done)) { u.done = want; u.doneAt = want ? now : null; changed += 1; }
            }
        }
        const note = str(req.body?.note, 500);
        if (changed || note) p.log.push({ at: now, by: req.admin.name, text: note || `${changed} topic${changed === 1 ? '' : 's'} updated` });
        if (p.log.length > 300) p.log = p.log.slice(-300);
        await p.save();
        res.json({ message: changed || note ? 'Syllabus progress saved.' : 'Nothing changed.' });
    }));

    // ── My substitutions ─────────────────────────────────────────────────────
    r.get('/substitutions', safe(async (req, res) => {
        const rows = await Substitution.find({ organizationId: org(req), $or: [{ replacementId: me(req) }, { absentId: me(req) }], status: { $ne: 'cancelled' } }).sort({ date: -1, period: 1 }).limit(300).lean();
        const { Teacher } = require('../teacher/models');
        const names = new Map((await Teacher.find({ _id: { $in: rows.flatMap((x) => [x.absentId, x.replacementId]).filter(Boolean) } }).select('name').lean()).map((t) => [String(t._id), t.name]));
        res.json({
            today: C.today(),
            rows: rows.map((x) => {
                const s = req.campus.subjects.find((y) => same(y._id, x.subjectId));
                return { ...x, mine: same(x.replacementId, me(req)), absent: names.get(String(x.absentId)) || '', replacement: names.get(String(x.replacementId)) || '', code: s?.code || '', subject: s?.name || '', department: req.campus.departments.find((d) => same(d._id, x.departmentId))?.code || '' };
            })
        });
    }));
    r.put('/substitutions/:id/confirm', safe(async (req, res) => {
        if (!idOk(req.params.id)) return gone(res, 'The substitution');
        const x = await Substitution.findOneAndUpdate({ _id: req.params.id, replacementId: me(req), status: 'assigned' }, { $set: { status: 'confirmed' } }).lean();
        if (!x) return bad(res, 'This substitution is no longer waiting for you.');
        const d = req.campus.departments.find((y) => same(y._id, x.departmentId));
        if (d?.headId) noticeTo(org(req), d.headId, `sub-ok:${x._id}`, { kind: 'substitution', title: `${req.admin.name} confirmed the substitution on ${x.date}, period ${x.period}`, lines: [], by: req.admin.name });
        res.json({ message: 'Substitution confirmed.' });
    }));

    return r;
};
