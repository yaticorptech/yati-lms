/**
 * The student's age, for the under-18 gate on Digital Wellbeing (2026-12-18). The main account has no date of birth,
 * so we read it where the student already gave it — the date they confirmed when turning sharing on (WellbeingState),
 * then their Games profile, then their Local Jobs profile. Unknown age is returned as null; the caller decides what to
 * do with that (the app only offers the feature to under-18s and sends the date, so unknown is treated as allowed).
 */
const ageFromDob = (dob) => {
    if (!dob) return null;
    const d = new Date(dob);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - d.getFullYear();
    const m = now.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
    return age >= 0 && age < 120 ? age : null;
};

/** The best date of birth we have for a student, or null. `prefer` (from WellbeingState) wins when set. */
const dobOf = async (userId, prefer = null) => {
    if (prefer) return prefer;
    try {
        const GameProfile = require('../career/models/GameProfile');
        const g = await GameProfile.findOne({ userId }).select('dateOfBirth').lean();
        if (g?.dateOfBirth) return g.dateOfBirth;
    } catch { /* model not in use */ }
    try {
        const OpportunityProfile = require('../jobboard/models/OpportunityProfile');
        const o = await OpportunityProfile.findOne({ userId }).select('dateOfBirth').lean();
        if (o?.dateOfBirth) return o.dateOfBirth;
    } catch { /* model not in use */ }
    return null;
};

module.exports = { ageFromDob, dobOf };
