/**
 * An inter-college competition, created and run by the platform admin.
 *
 * Its life, in `status`:
 *   draft        — being written; nobody else sees it
 *   registration — open: college admins register a team and pick players
 *   closed       — registration over; the admin approves teams and draws round 1
 *   live         — rounds being played
 *   completed    — the final is decided; winners, certificates and rewards issued
 *   cancelled    — called off; kept, never deleted once anyone has registered
 *
 * A team is one college's entry (models/Team.js). A match puts two or more
 * teams' players at one online game (models/Match.js); its winner goes on to
 * the next round until one team is left.
 *
 * A quiz or a hackathon (asked 2026-10-23) has no matches: between startsAt
 * and endsAt its players take the quiz once each, or their team hands in one
 * project, and the standings decide the places (services/challengeService.js).
 * It is entered by college teams, as a game is, or by students on their own
 * (`entry: 'individual'`: each one a team of one, made when they sign up).
 */
const mongoose = require('mongoose');

// Every game a competition may hold: UNO, Ludo and Carrom for those made before
// they were removed (2026-10-23, 2026-10-24). New ones are checked against the
// games offered (games/index.js IDS) and the challenges (quiz, hackathon:
// services/challengeService.js).
const GAMES = ['chess', 'rapidfire', 'codeclash', 'brainsprint', 'ludo', 'carrom', 'uno', 'quiz', 'hackathon'];
const CHALLENGES = ['quiz', 'hackathon'];
const STATUSES = ['draft', 'registration', 'closed', 'live', 'completed', 'cancelled'];

const prizeSchema = new mongoose.Schema({
    place: { type: Number, enum: [1, 2, 3], required: true },
    title: { type: String, default: '', trim: true, maxlength: 120 },
    xp: { type: Number, default: 0, min: 0, max: 100000 },
    rewardPoints: { type: Number, default: 0, min: 0, max: 100000 },
    description: { type: String, default: '', trim: true, maxlength: 300 }
}, { _id: false });

/** One quiz question: two to six choices, `answer` the right one's place. Never sent to a student before the quiz is over. */
const questionSchema = new mongoose.Schema({
    prompt: { type: String, required: true, trim: true, maxlength: 1000 },
    options: { type: [{ type: String, trim: true, maxlength: 300 }], default: [] },
    answer: { type: Number, required: true, min: 0, max: 5 },
    points: { type: Number, default: 1, min: 1, max: 10 }
});

const competitionSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 140 },
    organizedBy: { type: String, default: 'YATICORPX3', trim: true, maxlength: 140 },
    // The organization hosting it, when one does (an organization admin
    // created it from their panel). Null: the platform runs it. The platform
    // admin can manage every competition either way.
    hostOrganizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', default: null, index: true },
    // A hosting college's competition opened to other colleges (2026-12-23): only when the platform
    // admin has let it (Organization.canHostInterCollege). Other colleges then see it and register
    // teams for the host to approve, as for the platform's own; the host still makes its own teams.
    interCollege: { type: Boolean, default: false },
    bannerUrl: { type: String, default: '', trim: true, maxlength: 600 },
    description: { type: String, default: '', trim: true, maxlength: 2000 },
    game: { type: String, enum: GAMES, required: true },
    // Who enters: college teams (their coordinator registers them), or — a quiz
    // or a hackathon only — students on their own, each signing up themselves.
    entry: { type: String, enum: ['team', 'individual'], default: 'team' },
    // A quiz or a hackathon: when it closes (the last moment to answer, or to hand in the project).
    endsAt: { type: Date, default: null },
    quiz: {
        questions: { type: [questionSchema], default: [] },
        // How long each player has, from pressing Start (never past endsAt).
        minutes: { type: Number, default: 15, min: 1, max: 180 }
    },
    hackathon: {
        problem: { type: String, default: '', trim: true, maxlength: 8000 },
        criteria: { type: String, default: '', trim: true, maxlength: 2000 }
    },

    startsAt: { type: Date, required: true },
    // Registration runs from registrationOpensAt (or from publishing, when
    // unset) to registrationDeadline.
    registrationOpensAt: { type: Date, default: null },
    registrationDeadline: { type: Date, required: true },

    // Who may enter and how a match is made up.
    // Teams; or, entered by students on their own, the most students who may sign up.
    maxTeams: { type: Number, default: 16, min: 2, max: 5000 },
    playersPerTeam: { type: Number, default: 1, min: 1, max: 10 },
    // How many players one team puts at the board in a match: 1, or 2 for
    // carrom doubles. The rest of the team are substitutes.
    playersPerSide: { type: Number, default: 1, min: 1, max: 2 },
    // How many teams share one match: 2 for chess (and carrom); 2–4 for the brain games (and ludo and UNO, before they were removed).
    teamsPerMatch: { type: Number, default: 2, min: 2, max: 4 },
    gameOptions: { type: mongoose.Schema.Types.Mixed, default: {} },

    rules: { type: String, default: '', trim: true, maxlength: 5000 },
    prizes: { type: [prizeSchema], default: [] },
    // The prize in words, shown on the card and the page ("Trophy and ₹5,000").
    prizeDetails: { type: String, default: '', trim: true, maxlength: 600 },
    participationXp: { type: Number, default: 0, min: 0, max: 10000 },
    // An entry fee, set by the organizer: each approved player pays it from
    // their wallet before they can join (no code, no seat, until paid).
    entryFee: {
        enabled: { type: Boolean, default: false },
        amount: { type: Number, default: 0, min: 0, max: 100000 }
    },
    // Certificates for 1st, 2nd and 3rd, and separately for everyone else.
    certificates: { type: Boolean, default: true },
    participationCertificates: { type: Boolean, default: true },
    // The saved certificate (Certificate 1, 2, …) its winners and participants get (2026-11-03); null: the standard one.
    certificateDesignId: { type: mongoose.Schema.Types.ObjectId, default: null },

    status: { type: String, enum: STATUSES, default: 'draft', index: true },
    // Once completed: the teams in 1st, 2nd and 3rd place.
    winners: {
        type: [{ place: Number, teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'CompetitionTeam' }, _id: false }],
        default: []
    },
    completedAt: { type: Date, default: null },
    // Brain Sprint: students see scores and places only once the organizer publishes them.
    resultsPublishedAt: { type: Date, default: null },
    awardedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
}, { timestamps: true });

competitionSchema.statics.GAMES = GAMES;
competitionSchema.statics.CHALLENGES = CHALLENGES;
competitionSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('Competition', competitionSchema, 'competitions');
