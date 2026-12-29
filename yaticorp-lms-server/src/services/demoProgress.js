/**
 * @description The demo (presentation) cards open half done (the owner, 2026-12-21: "whichever card is
 * added as demo, for all those cards make progress 50%"). A presentation then shows a course, a skill
 * and a roadmap part-way through, not a row of empty bars.
 *
 * For every demo card (services/fullAccess.js: the ten built in and any added on Admin → Demo cards):
 *
 *   - each course it has (enrolled, opened, or open to it through a bundle) has the first half of its
 *     lessons marked done — real completed lessons, so the percentage, the player and the lists agree;
 *   - each Career Path skill still at Beginner reads at least 50%;
 *   - a Career Path roadmap with nothing ticked has the first half of its phases ticked.
 *
 * The language course's half is in linguistic/service.js (presetDemo), beside its other demo rules.
 *
 * It only ever raises: progress the card earns above half is kept, and nothing is paid for the
 * lessons marked here (no XP, no streak, no certificate). An odd count rounds up (3 of 5 lessons).
 * A reset (services/demoCards.js) empties the account, and the next request brings it back to half.
 *
 * Run from the student sign-in guard (middleware/authMiddleware.js) so a course enrolled in or a
 * roadmap built during a presentation is half done on the very next page, whichever page that is.
 */
const { hasFullAccess } = require('./fullAccess');
const { progressFigures } = require('./courseCompletion');
const { CONTENT_ORDER, canAccessCourse } = require('./courseAccess');

/** Half of `total`, rounded up for an odd count — and never all of it: a course of one lesson is left not started. */
const halfOf = (total) => Math.min(Math.round(total / 2), Math.max(0, total - 1));

/** Every published course the card has: enrolled (alone or in a bundle), already opened, or open through a published bundle. */
const coursesOf = async (user) => {
    const Enrollment = require('../models/Enrollment');
    const Bundle = require('../models/Bundle');
    const Course = require('../models/Course');
    const Progress = require('../models/Progress');
    const [enrollments, rows, bundles] = await Promise.all([
        Enrollment.find({ userId: user._id }).select('type courseId bundleId').lean(),
        Progress.find({ userId: user._id }).select('courseId').lean(),
        Bundle.find({ isPublished: true }).select('courses').lean()
    ]);
    const ids = new Set(rows.map((r) => String(r.courseId)));
    const enrolledBundles = new Set();
    for (const e of enrollments) {
        if (e.type === 'Course' && e.courseId) ids.add(String(e.courseId));
        else if (e.type === 'Bundle' && e.bundleId) enrolledBundles.add(String(e.bundleId));
    }
    if (enrolledBundles.size) {
        const own = await Bundle.find({ _id: { $in: [...enrolledBundles] } }).select('courses').lean();
        own.forEach((b) => (b.courses || []).forEach((c) => ids.add(String(c))));
    }
    bundles.forEach((b) => (b.courses || []).forEach((c) => ids.add(String(c))));
    if (!ids.size) return [];
    const courses = await Course.find({ _id: { $in: [...ids] }, isPublished: true });
    return courses.filter((c) => canAccessCourse(user, c));
};

/** A course's published lessons in the order the player shows them. */
const lessonsInOrder = async (courseId) => {
    const Module = require('../models/Module');
    const Lesson = require('../models/Lesson');
    const modules = await Module.find({ courseId }).sort(CONTENT_ORDER).select('_id').lean();
    if (!modules.length) return [];
    const lessons = await Lesson.find({ moduleId: { $in: modules.map((m) => m._id) }, isPublished: true }).sort(CONTENT_ORDER).select('_id moduleId').lean();
    const place = new Map(modules.map((m, i) => [String(m._id), i]));
    // Stable: lessons stay in their own order inside each module.
    return lessons.sort((a, b) => place.get(String(a.moduleId)) - place.get(String(b.moduleId)));
};

const halfCourses = async (user) => {
    const Progress = require('../models/Progress');
    for (const course of await coursesOf(user)) {
        const lessons = await lessonsInOrder(course._id);
        if (!lessons.length) continue;
        const ids = lessons.map((l) => String(l._id));
        const progress = await Progress.findOrCreate(user._id, String(course._id));
        if (!progress) continue;
        const done = new Set((progress.completedLessons || []).map(String).filter((id) => ids.includes(id)));
        const target = halfOf(ids.length);
        if (done.size >= target) continue;
        const add = [];
        for (const l of lessons) {
            if (done.size + add.length >= target) break;
            if (!done.has(String(l._id))) add.push(l._id);
        }
        const completed = [...(progress.completedLessons || []), ...add];
        await Progress.updateOne({ _id: progress._id }, {
            $addToSet: { completedLessons: { $each: add } },
            $set: {
                percentage: progressFigures(completed, ids).percentage,
                // The player resumes where the half ends, unless the card was already somewhere.
                ...(progress.lastAccessedLesson ? {} : { lastAccessedLesson: add[add.length - 1] })
            }
        });
    }
};

const halfCareer = async (user) => {
    const SkillProgress = require('../career/models/SkillProgress');
    const Roadmap = require('../career/models/Roadmap');
    // Beginner only: a skill that has moved up a level starts that level again from its own 0%.
    await SkillProgress.updateMany({ userId: user._id, level: 'Beginner', progress: { $lt: 50 } }, { $set: { progress: 50, lastUpdated: new Date() } });
    const roadmap = await Roadmap.findOne({ userId: user._id }).select('completedPhases roadmapData.educationRoadmap').lean();
    const phases = roadmap?.roadmapData?.educationRoadmap?.length || 0;
    if (roadmap && phases > 1 && !(roadmap.completedPhases || []).length) {
        await Roadmap.updateOne({ _id: roadmap._id, completedPhases: { $size: 0 } }, { $set: { completedPhases: Array.from({ length: halfOf(phases) }, (_, i) => i) } });
    }
};

/** Bring a demo card's account up to half. Safe to call again and again; never throws. */
const raise = async (user) => {
    if (!user?._id || !hasFullAccess(user)) return;
    for (const step of [halfCourses, halfCareer]) {
        try { await step(user); } catch (e) { console.error('[demo-progress]', e.message); }
    }
};

// Asked on every signed-in request, so held to once every few seconds for a card — and at once
// after anything that changes the account (an enrolment, a roadmap built), so its page is right.
const GAP_MS = 5000;
const lastRun = new Map();
const keepHalf = async (req, res) => {
    const user = req.user;
    if (!user?._id || !hasFullAccess(user)) return;
    const key = String(user._id);
    if (req.method !== 'GET') res.once('finish', () => lastRun.delete(key));
    if (Date.now() - (lastRun.get(key) || 0) < GAP_MS) return;
    lastRun.set(key, Date.now());
    await raise(user);
};

module.exports = { raise, keepHalf, halfOf };
