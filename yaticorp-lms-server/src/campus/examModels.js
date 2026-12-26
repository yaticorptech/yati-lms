/**
 * Exam management (HOD dashboard, 2026-12-23): what does not fit on the organization's campus record —
 * question papers (with their files, kept private), internal assessments and
 * assignments with each student's entry, and each department's assessment scheme (components and weightage).
 * Examinations and their timetables stay on Organization.campus.exams, where marks and results already read them.
 */
const mongoose = require('mongoose');

const { ObjectId } = mongoose.Schema.Types;

// A question paper for one subject of one examination. The file sits in ExamPaperFile, served only to the
// department's head through an authenticated route (never a public link): papers are confidential.
const reviewSchema = new mongoose.Schema({
    status: { type: String, enum: ['submitted', 'under_review', 'approved', 'revision', 'rejected'], required: true },
    comment: { type: String, trim: true, maxlength: 2000, default: '' },
    by: { type: String, default: '' },
    byId: { type: ObjectId, default: null },
    at: { type: Date, default: Date.now }
}, { _id: false });
const ExamPaper = mongoose.models.ExamPaper || mongoose.model('ExamPaper', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true, index: true },
    departmentId: { type: ObjectId, required: true, index: true },
    examId: { type: ObjectId, required: true, index: true },
    subjectId: { type: ObjectId, required: true },
    semester: { type: Number, min: 1, max: 12, required: true },
    facultyId: { type: ObjectId, default: null },
    faculty: { type: String, trim: true, maxlength: 100, default: '' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    totalMarks: { type: Number, min: 1, max: 1000, required: true },
    duration: { type: Number, min: 10, max: 600, default: 180 },   // minutes
    instructions: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: ['draft', 'submitted', 'under_review', 'approved', 'revision', 'rejected'], default: 'submitted' },
    submittedAt: { type: Date, default: null },
    file: { name: { type: String, default: '' }, type: { type: String, default: '' }, size: { type: Number, default: 0 } },
    history: { type: [reviewSchema], default: [] },
    by: { type: String, default: '' }
}, { timestamps: true }));
const ExamPaperFile = mongoose.models.ExamPaperFile || mongoose.model('ExamPaperFile', new mongoose.Schema({
    paperId: { type: ObjectId, required: true, unique: true },
    organizationId: { type: ObjectId, required: true },
    data: { type: Buffer, required: true }
}));


// An internal test, assignment, seminar, project or practical assessment of one subject, with every
// student's entry: submitted or not, the marks once evaluated.
const entrySchema = new mongoose.Schema({
    studentId: { type: ObjectId, required: true },
    submitted: { type: Boolean, default: false },
    submittedAt: { type: Date, default: null },
    marks: { type: Number, default: null },   // null: not evaluated
    absent: { type: Boolean, default: false },
    remark: { type: String, trim: true, maxlength: 300, default: '' }
}, { _id: false });
const Assessment = mongoose.models.Assessment || mongoose.model('Assessment', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true, index: true },
    departmentId: { type: ObjectId, required: true, index: true },
    // 'class': a class test (2026-12-24, the user), its own tab beside Internal Tests.
    kind: { type: String, enum: ['test', 'class', 'assignment', 'seminar', 'project', 'practical'], required: true },
    examId: { type: ObjectId, default: null },
    subjectId: { type: ObjectId, required: true },
    semester: { type: Number, min: 1, max: 12, required: true },
    section: { type: String, default: '' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    facultyId: { type: ObjectId, default: null },
    faculty: { type: String, trim: true, maxlength: 100, default: '' },
    lab: { type: String, trim: true, maxlength: 120, default: '' },          // practical: the lab / practical's name
    group: { type: String, trim: true, maxlength: 160, default: '' },        // seminar / project: the student or team
    date: { type: String, default: '' },          // test, seminar, practical: held on; assignment: given on
    deadline: { type: String, default: '' },      // assignment, project
    maxMarks: { type: Number, min: 1, max: 1000, required: true },
    status: { type: String, enum: ['planned', 'ongoing', 'completed'], default: 'planned' },
    entries: { type: [entrySchema], default: [] },
    by: { type: String, default: '' }
}, { timestamps: true }));

// What an internal mark is made of, with each component's weight: one per department and semester,
// optionally per subject (a subject's own scheme replaces the semester's).
const AssessmentScheme = mongoose.models.AssessmentScheme || mongoose.model('AssessmentScheme', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true },
    semester: { type: Number, min: 1, max: 12, required: true },
    subjectId: { type: ObjectId, default: null },
    total: { type: Number, min: 1, max: 1000, required: true },
    components: [{ _id: false, kind: { type: String, enum: ['test', 'assignment', 'seminar', 'project', 'practical', 'attendance', 'other'] }, label: { type: String, trim: true, maxlength: 60 }, weight: { type: Number, min: 0, max: 1000 } }],
    by: { type: String, default: '' }
}, { timestamps: true }).index({ organizationId: 1, departmentId: 1, semester: 1, subjectId: 1 }, { unique: true }));


// Marks of one subject of one examination for one section, as its teacher submits them for verification, and
// the head of department's decision. Approved marks are kept as a snapshot (what results read); a correction
// after approval goes through `correction` again, and each change to an approved mark is in the history.
const changeSchema = new mongoose.Schema({ studentId: ObjectId, name: String, from: { type: Number, default: null }, to: { type: Number, default: null }, fromAbsent: Boolean, toAbsent: Boolean }, { _id: false });
const MarkSubmission = mongoose.models.MarkSubmission || mongoose.model('MarkSubmission', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true, index: true },
    departmentId: { type: ObjectId, required: true, index: true },
    examId: { type: ObjectId, required: true, index: true },
    subjectId: { type: ObjectId, required: true },
    section: { type: String, default: '' },
    status: { type: String, enum: ['submitted', 'under_verification', 'correction', 'approved', 'locked'], required: true },
    submittedAt: { type: Date, default: null },
    submittedBy: { type: String, default: '' },
    submittedById: { type: ObjectId, default: null },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: '' },
    approvedById: { type: ObjectId, default: null },
    comment: { type: String, trim: true, maxlength: 2000, default: '' },   // the latest correction request
    snapshot: { type: [{ _id: false, studentId: ObjectId, m: { type: Number, default: null } }], default: [] },
    history: { type: [new mongoose.Schema({ status: String, by: String, byId: ObjectId, at: { type: Date, default: Date.now }, comment: { type: String, default: '' }, changes: { type: [changeSchema], default: [] } }, { _id: false })], default: [] }
}, { timestamps: true }).index({ examId: 1, subjectId: 1, section: 1 }, { unique: true }));

// A department's grading rules: percentage bands (grade, points, classification, pass or fail), how toppers are
// ranked, and the thresholds analytics uses to flag students (low marks, several backlogs, a decline).
const GradeScale = mongoose.models.GradeScale || mongoose.model('GradeScale', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true },
    bands: [{ _id: false, grade: { type: String, trim: true, maxlength: 10 }, min: Number, max: Number, points: { type: Number, default: 0 }, classification: { type: String, trim: true, maxlength: 40, default: '' }, pass: { type: Boolean, default: true } }],
    rankBy: { type: String, enum: ['percentage', 'total', 'gpa'], default: 'percentage' },
    rankFailed: { type: Boolean, default: false },
    thresholds: { lowPercent: { type: Number, default: 40 }, backlogs: { type: Number, default: 2 }, decline: { type: Number, default: 10 } },
    by: { type: String, default: '' }
}, { timestamps: true }).index({ organizationId: 1, departmentId: 1 }, { unique: true }));

// An examination's results: where they are in review, approval and publication, with the history.
const ExamResult = mongoose.models.ExamResult || mongoose.model('ExamResult', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    departmentId: { type: ObjectId, required: true },
    examId: { type: ObjectId, required: true, unique: true },
    status: { type: String, enum: ['under_review', 'approved', 'published', 'reopened'], required: true },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: '' },
    publishedAt: { type: Date, default: null },
    publishedBy: { type: String, default: '' },
    summary: { type: Object, default: {} },
    history: { type: [new mongoose.Schema({ status: String, by: String, byId: ObjectId, at: { type: Date, default: Date.now }, comment: { type: String, default: '' } }, { _id: false })], default: [] }
}, { timestamps: true }));

// A teacher's exam notification on their dashboard (2026-12-23, the user: invigilators and subject teachers get
// their duties in the dashboard as well as by email): a published timetable's duties, marks returned or reopened.
// `key` keeps one per teacher per duty, so publishing a timetable again replaces it (unread again).
const ExamNotice = mongoose.models.ExamNotice || mongoose.model('ExamNotice', new mongoose.Schema({
    organizationId: { type: ObjectId, required: true },
    teacherId: { type: ObjectId, required: true },
    key: { type: String, required: true },
    kind: { type: String, enum: ['invigilation', 'subject', 'marks', 'substitution', 'leave', 'syllabus'], required: true },
    title: { type: String, required: true, maxlength: 200 },
    lines: { type: [String], default: [] },
    by: { type: String, default: '' },
    readAt: { type: Date, default: null }
}, { timestamps: true }).index({ teacherId: 1, key: 1 }, { unique: true }).index({ teacherId: 1, updatedAt: -1 }));

/** Put a notice on a teacher's dashboard (replacing their earlier one with the same key, as unread). */
const noticeTo = (organizationId, teacherId, key, value) => ExamNotice.updateOne({ teacherId, key }, { $set: { organizationId, ...value, readAt: null } }, { upsert: true })
    .catch((e) => console.error('[exam] notice', e.message));

module.exports = { ExamPaper, ExamPaperFile, Assessment, AssessmentScheme, MarkSubmission, GradeScale, ExamResult, ExamNotice, noticeTo };
