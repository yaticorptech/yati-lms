/**
 * Linguistic Ability — the records it keeps.
 *
 *   LinguisticLesson      one lesson of a module at a level, with what to learn,
 *                         the practice, the quiz and their answers. Seeded from
 *                         content/ (seed.js) and edited by administrators.
 *   LinguisticProgress    one per student: placement result, each lesson's
 *                         status and best score, mistakes to revise, levels
 *                         completed and certificates.
 *   LinguisticAttempt     every quiz, check, challenge and test a student takes:
 *                         the history behind scores, streaks and reports.
 *   LinguisticSubmission  an open-ended answer (a paragraph, an email, a letter,
 *                         a paragraph translation) waiting for, or given, a
 *                         teacher's review.
 *
 * Content and answers live only on the server: the student routes send a
 * lesson without its answers and grade what comes back (check.js).
 */
const mongoose = require('mongoose');
const { Schema } = mongoose;

const MODULES = ['vocabulary', 'grammar', 'reading', 'speaking', 'translation'];
// Two sections added (2026-11-14, the user: "add more sections, six units in each … don't repeat"): Daily life
// ('elementary') after Beginner and Work and the world ('professional') after Advanced — levels.js.
// And five more after it (2026-11-17, the user: "add more sections — in the end they should be able to speak the language";
// chose five, real-life speaking): Everyday talk, Getting things done, Talking at work, Sharing your views, The world around us.
const LEVELS = ['beginner', 'elementary', 'intermediate', 'advanced', 'professional', 'everyday', 'services', 'workplace', 'opinions', 'society'];
const DIRECTIONS = ['kn-en', 'en-kn'];

const lessonSchema = new Schema({
    module: { type: String, enum: MODULES, required: true, index: true },
    level: { type: String, enum: LEVELS, required: true, index: true },
    order: { type: Number, default: 1 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    summary: { type: String, default: '', trim: true, maxlength: 300 },
    status: { type: String, enum: ['draft', 'published'], default: 'draft', index: true },
    // Translation lessons go one way.
    direction: { type: String, enum: [...DIRECTIONS, null], default: null },
    // What to learn first: intro, points, examples, a passage or a dialogue.
    learn: { type: Schema.Types.Mixed, default: {} },
    // Module-specific practice and test material (validate.js checks the shapes).
    words: { type: Schema.Types.Mixed, default: undefined },      // vocabulary
    practice: { type: Schema.Types.Mixed, default: undefined },   // grammar
    quiz: { type: Schema.Types.Mixed, default: undefined },       // grammar, reading, speaking, translation
    writing: { type: Schema.Types.Mixed, default: undefined },    // reading
    speaking: { type: Schema.Types.Mixed, default: undefined },   // speaking
    items: { type: Schema.Types.Mixed, default: undefined },      // translation
    // A seeded lesson's key: the seed adds a lesson once and never again, so an
    // administrator's edits (or deletion) stand.
    seedKey: { type: String, default: null },
    // A lesson of another language's course (courses.js): the language taught, and the
    // English course lesson its words and sentences come from. null = the English course.
    course: { type: String, default: null, index: true },
    base: { type: String, default: null },
    // A review lesson made from its level's lessons (reviews.js): 'words', 'listen', 'sentences' or 'checkpoint';
    // a unit's 'unit' review and 'hear' listening; or 'talk', speaking on a topic (talks.js).
    review: { type: String, default: null },
    // The unit of its topic a lesson is in when it is not the first (parts.js): 2 for a second unit's stub.
    part: { type: Number, default: null },
    // Deleted lessons are kept, hidden, so students' history still points somewhere.
    deletedAt: { type: Date, default: null },
    updatedBy: { type: String, default: '' }
}, { timestamps: true, minimize: false });
lessonSchema.index({ seedKey: 1 }, { unique: true, partialFilterExpression: { seedKey: { $type: 'string' } } });
lessonSchema.index({ module: 1, level: 1, order: 1 });

const lessonProgressSchema = new Schema({
    lessonId: { type: Schema.Types.ObjectId, ref: 'LinguisticLesson', required: true },
    module: String,
    level: String,
    status: { type: String, enum: ['started', 'completed'], default: 'started' },
    // Where the student stopped, so the lesson opens there again.
    step: { type: String, enum: ['learn', 'practice', 'quiz', 'done'], default: 'learn' },
    bestScore: { type: Number, default: null },    // percent
    lastScore: { type: Number, default: null },
    attempts: { type: Number, default: 0 },
    completedAt: { type: Date, default: null },
    // Added behind the student (service.js `carryAdded`): counted as done, with no score of its own.
    carried: { type: Boolean, default: undefined },
    updatedAt: { type: Date, default: Date.now }
}, { _id: false });

// 'blanks' (2026-11-06), 'hear' (tap what you hear) and 'chat' (complete the conversation): questions asked again too — kept, not dropped.
const MISTAKE_SECTIONS = ['practice', 'quiz', 'items', 'vocab', 'spell', 'daily', 'blanks', 'hear', 'chat', 'picture', 'letters', 'see'];
const MISTAKE_KINDS = ['question', 'word', 'translation'];
const mistakeSchema = new Schema({
    // What to ask again: the lesson and the question in it (or a daily word).
    lessonId: { type: Schema.Types.ObjectId, ref: 'LinguisticLesson' },
    // Which part of the lesson: 'practice', 'quiz', 'items', 'vocab', 'spell', 'daily' here; other builds sharing the
    // database also write 'hear' and 'blanks'. No fixed list since 2026-11-07: one unknown name in a student's old
    // mistakes made every save of their progress fail, and with it every lesson they opened.
    section: { type: String, required: true },
    qid: { type: String, required: true },
    module: String,
    level: String,
    kind: { type: String, enum: MISTAKE_KINDS, default: 'question' },
    prompt: { type: String, default: '' },          // shown in the list
    given: { type: String, default: '' },
    count: { type: Number, default: 1 },
    lastAt: { type: Date, default: Date.now },
    resolvedAt: { type: Date, default: null }
});

const progressSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    placement: {
        // `chosen`: the student picked their level themselves instead of taking the test (asked 2026-10-23).
        // `found`: the level the test showed (2026-10-28: it no longer moves the student; `level` is where they are).
        type: new Schema({ level: { type: String, enum: LEVELS }, found: { type: String, enum: LEVELS }, score: Number, total: Number, bands: Schema.Types.Mixed, takenAt: Date, chosen: { type: Boolean, default: false } }, { _id: false }),
        default: null
    },
    lessons: { type: [lessonProgressSchema], default: [] },
    mistakes: { type: [mistakeSchema], default: [] },
    // `course`: the language course (missing = English, from before there were others).
    levelsCompleted: { type: [{ level: String, completedAt: Date, average: Number, course: String, _id: false }], default: [] },
    // The treasure chests opened on the path (2026-10-24): "<course>:<unit id>", e.g. "en:beginner-1".
    chests: { type: [String], default: [] },
    // The student's learning plan in each course (2026-10-24, service.js): the days they gave themselves, from when,
    // and whether the roadmap has every lesson ('full') or the main ones ('main'); `auto`: its days set by itself (2026-11-04).
    // `sized` (2026-12-24): its days were worked out from the course's own lessons (service.js sizedDays).
    plans: { type: [{ course: String, days: Number, tier: String, startedAt: Date, auto: Boolean, sized: Boolean, pace: Number, span: Number, _id: false }], default: [] },
    certificates: { type: [{ level: String, number: String, issuedAt: Date, average: Number, course: String, hiddenAt: { type: Date, default: null }, _id: false }], default: [] },
    lastLessonId: { type: Schema.Types.ObjectId, ref: 'LinguisticLesson', default: null },
    lastActiveAt: { type: Date, default: null },
    // The student's own language, for meanings and translation (languages.js); null = not chosen (Kannada).
    language: { type: String, enum: [...require('./languages').CODES, null], default: null },
    // XP a day the student means to earn here (10, 20, 30 or 50); null = not set (30 is shown).
    dailyGoal: { type: Number, default: null },
    // From the start screens: why they are learning, and how much they said they know (0 new … 4 fluent).
    reason: { type: String, default: '' },
    // The course being learnt (null = English), and where each other course was started.
    course: { type: String, default: null },
    courseStart: { type: Schema.Types.Mixed, default: {} },
    // A try at going straight to a section not open yet (2026-10-31), by course: { level, status: open | passed | failed, percent }.
    jumps: { type: Schema.Types.Mixed, default: {} },
    selfRating: { type: Number, default: null, min: 0, max: 4 },
    // From the start screens too (2026-10-26, as other learning apps ask): the skills they most want to improve,
    // the topics they like, and when in the day they like to learn.
    focus: { type: [String], default: [] },
    topics: { type: [String], default: [] },
    studyTime: { type: String, default: null },
    // And (2026-10-26, the questions as Talkpal asks them): what they want to achieve, how they like to learn,
    // their age band, and the minutes a day they mean to practise (0: their own way).
    aim: { type: String, default: null },
    style: { type: String, default: null },
    ageBand: { type: String, default: null },
    practiceMinutes: { type: Number, default: null },
    // The languages the student already speaks, writes and reads (asked last on the start screens, 2026-10-28),
    // by language code; shown on the section's dashboard. Null until they have said.
    knows: { type: new Schema({ speak: [String], write: [String], read: [String] }, { _id: false }), default: null }
}, { timestamps: true });

const attemptSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: 'LinguisticLesson', default: null },
    module: { type: String, default: '' },
    level: { type: String, default: '' },
    kind: { type: String, enum: ['quiz', 'check', 'placement', 'daily', 'review', 'writing', 'speaking'], required: true },
    score: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    percent: { type: Number, default: 0 },
    passed: { type: Boolean, default: false },
    // The answers and what they were judged, for the history and reports.
    detail: { type: Schema.Types.Mixed, default: undefined },
    // The student's day (Asia/Kolkata, like the rest of the platform), for streaks.
    day: { type: String, required: true }
}, { timestamps: true });
attemptSchema.index({ userId: 1, createdAt: -1 });
attemptSchema.index({ userId: 1, day: 1 });
attemptSchema.index({ lessonId: 1, kind: 1 });

const submissionSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Copied from the student, so a college coordinator sees their own students' work.
    organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
    lessonId: { type: Schema.Types.ObjectId, ref: 'LinguisticLesson', required: true },
    module: String,
    level: String,
    taskId: { type: String, required: true },
    kind: { type: String, enum: ['writing', 'translation'], required: true },
    taskType: { type: String, default: '' },        // paragraph, email, letter, or a paragraph translation
    prompt: { type: String, default: '' },
    answer: { type: String, required: true, maxlength: 6000 },
    model: { type: String, default: '' },
    autoFeedback: { type: [{ kind: String, text: String, _id: false }], default: [] },
    // 'checked' (2026-10-26): corrected in the lesson by the grammar rules, kept for the student's Writing tab, never sent to a teacher.
    status: { type: String, enum: ['pending', 'reviewed', 'checked'], default: 'pending', index: true },
    sentences: { type: [Schema.Types.Mixed], default: undefined },   // checked: each sentence, corrected (talkCheck.js)
    score: { type: Number, default: null },          // 0–100, from the teacher
    comment: { type: String, default: '', maxlength: 2000 },
    reviewedBy: { type: new Schema({ id: String, name: String, role: String }, { _id: false }), default: null },
    reviewedAt: { type: Date, default: null }
}, { timestamps: true });

// The student's own notes (2026-10-29): the notepad on the Writing tab, formatted text kept as cleaned HTML.
const noteSchema = new Schema({
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, default: '', maxlength: 120 },
    html: { type: String, default: '', maxlength: 100000 }
}, { timestamps: true });

// A mistake saved by an older version (e.g. section 'blanks') failed validation
// and made every save of that student's progress a 500. Such entries are dropped.
progressSchema.pre('validate', function () {
    if (!Array.isArray(this.mistakes) || !this.mistakes.length) return;
    const bad = this.mistakes.filter((m) => !MISTAKE_SECTIONS.includes(m.section) || !m.qid || (m.kind && !MISTAKE_KINDS.includes(m.kind)));
    bad.forEach((m) => this.mistakes.pull(m));
});

module.exports = {
    LinguisticNote: mongoose.model('LinguisticNote', noteSchema, 'linguistic_notes'),
    LinguisticLesson: mongoose.model('LinguisticLesson', lessonSchema, 'linguistic_lessons'),
    LinguisticProgress: mongoose.model('LinguisticProgress', progressSchema, 'linguistic_progress'),
    LinguisticAttempt: mongoose.model('LinguisticAttempt', attemptSchema, 'linguistic_attempts'),
    LinguisticSubmission: mongoose.model('LinguisticSubmission', submissionSchema, 'linguistic_submissions'),
    MODULES, LEVELS, DIRECTIONS
};
