/**
 * Academic management (HOD dashboard, 2026-12-23) — the records that have no home elsewhere: a subject's syllabus
 * plan and its progress, students' achievements, mentoring meetings, faculty leave and substitutions. Students,
 * teachers, subjects and timetables themselves stay where they were (User.campus, Teacher, Organization.campus).
 */
const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A subject's syllabus (one per subject): units with topics, each topic ticked off by the subject's teachers from
// their dashboard; the head sees the progress. Also its objectives, reference books and uploaded documents.
const topicSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 200 },
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null },
    doneBy: { type: String, default: '' }
});
const unitSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    hours: { type: Number, min: 0, max: 500, default: null },
    plannedDate: { type: String, default: '' },     // YYYY-MM-DD
    topics: { type: [topicSchema], default: [] },
    // A unit without topics is marked done as a whole.
    done: { type: Boolean, default: false },
    doneAt: { type: Date, default: null }
});
const SubjectPlan = mongoose.models.SubjectPlan || mongoose.model('SubjectPlan', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true },
    subjectId: { type: ObjectId, required: true, unique: true },
    objectives: { type: String, trim: true, maxlength: 3000, default: '' },
    expectedCompletion: { type: String, default: '' },   // YYYY-MM-DD
    units: { type: [unitSchema], default: [] },
    references: { type: [{ _id: false, title: String, author: String, publisher: String, link: String }], default: [] },
    documents: { type: [{ name: String, url: String, size: Number, at: Date, by: String }], default: [] },
    // The syllabus document the head uploads from the subject form.
    syllabusFile: { type: { _id: false, name: String, url: String, size: Number }, default: null },
    // The teachers' updates, newest last, for the head to review.
    log: { type: [{ _id: false, at: Date, by: String, text: String }], default: [] }
}, { timestamps: true }).index({ organizationId: 1, departmentId: 1 }));

// A student's achievement: a certificate, a competition, an award, an activity or an academic distinction.
const StudentAchievement = mongoose.models.StudentAchievement || mongoose.model('StudentAchievement', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    studentId: { type: ObjectId, required: true, index: true },
    kind: { type: String, enum: ['certificate', 'competition', 'award', 'extracurricular', 'academic'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    date: { type: String, default: '' },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    fileUrl: { type: String, default: '' },
    fileName: { type: String, default: '' },
    by: { type: String, default: '' }
}, { timestamps: true }));

// A mentoring meeting with a student, and its follow-up.
const MentorMeeting = mongoose.models.MentorMeeting || mongoose.model('MentorMeeting', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    studentId: { type: ObjectId, required: true, index: true },
    mentorId: { type: ObjectId, default: null },
    date: { type: String, required: true },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    followUp: { type: String, trim: true, maxlength: 1000, default: '' },
    by: { type: String, default: '' }
}, { timestamps: true }));

// A teacher's leave: asked for from their dashboard (pending) and decided by the head, or recorded by the head.
const FacultyLeave = mongoose.models.FacultyLeave || mongoose.model('FacultyLeave', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true, index: true },
    teacherId: { type: ObjectId, required: true, index: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    kind: { type: String, enum: ['casual', 'sick', 'earned', 'duty', 'other'], default: 'casual' },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'cancelled'], default: 'pending' },
    decidedBy: { type: String, default: '' },
    decidedAt: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: true }));

// One class period taken by another teacher on one day. The class timetable is never changed: this sits beside it.
const Substitution = mongoose.models.Substitution || mongoose.model('Substitution', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true, index: true },
    date: { type: String, required: true },
    semester: { type: Number, required: true },
    section: { type: String, default: '' },
    period: { type: Number, required: true },
    start: { type: String, default: '' },
    end: { type: String, default: '' },
    room: { type: String, default: '' },
    subjectId: { type: ObjectId, required: true },
    absentId: { type: ObjectId, required: true },
    replacementId: { type: ObjectId, default: null },
    status: { type: String, enum: ['pending', 'assigned', 'confirmed', 'cancelled'], default: 'pending' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    by: { type: String, default: '' }
}, { timestamps: true }).index({ departmentId: 1, date: 1 }).index({ replacementId: 1, date: 1 }));

module.exports = { SubjectPlan, StudentAchievement, MentorMeeting, FacultyLeave, Substitution };
