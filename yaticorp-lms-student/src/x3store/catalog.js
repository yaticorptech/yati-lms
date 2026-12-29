/**
 * What the X3 Store offers, and how big each part is.
 *
 * Sizes are megabytes, measured on 2026-12-21 from the asset folders named
 * beside each part (public/…) or, for parts that are mostly code, from their
 * built chunks (dist/assets), rounded up to 0.1. CORE_MB is the built app
 * (dist, 105 MB) without everything listed here.
 *
 * A `required` part always comes with the app and cannot be unticked; every
 * other part is ticked to begin with too (2026-12-22, the user: no part should
 * need ticking), and the student may untick it to keep the download small.
 * `update` is the next version the demo can publish; `shots` are the
 * pictures on the app's own page, all artwork the app already has.
 */
export const CORE_MB = 34;

export const APPS = [
    {
        id: 'games',
        category: 'Brain training',
        about: 'Quick brain games that train memory, logic, words and numbers. Play alone at your own level, or join your class for a group round.',
        // Phone screenshots of the Games pages (2026-12-22): solo games, more solo games, group games.
        shots: ['/x3store/games-solo.jpg', '/x3store/games-math.jpg', '/x3store/games-group.jpg'],
        phoneShots: true,
        name: 'Games',
        tagline: 'Brain games to play alone or against your class.',
        route: '/games',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 1.2, notes: 'Two new solo games and quicker loading in the lobby.' },
        accent: 'violet',
        cover: '/games/banner/solo-phone-art.jpg',
        coverAt: '50% 45%',
        packs: [
            { id: 'lobby', name: 'Lobby and menus', mb: 2.6, required: true },          // banner, lobby, choose, cards
            { id: 'solo', name: 'Solo games', mb: 2.4, recommended: true },              // solo
            { id: 'group', name: 'Group games and chess', mb: 3.7, recommended: true },  // group, chess
            { id: 'young', name: 'Young Thinkers', mb: 1.8, recommended: true },         // young
            { id: 'levels', name: 'Smart and Master levels', mb: 1.8, recommended: true }, // smart, master
            { id: 'jigsaw', name: 'Jigsaw pictures', mb: 2.9 },                          // jigsaw
            { id: 'runner', name: '3D runner', mb: 2.1 },                                // runner
            { id: 'vault', name: 'Final Vault', mb: 9.0, note: 'The largest game' }      // finalvault
        ]
    },
    {
        id: 'multilingo',
        category: 'Languages',
        about: 'Language learning in short daily lessons: words and sentences, letter practice, stories to listen to and film scenes to learn from.',
        shots: ['/x3store/multilingo-home.jpg', '/x3store/multilingo-path.jpg', '/x3store/multilingo-roadmap.jpg', '/x3store/multilingo-letters.jpg'],
        phoneShots: true,
        name: 'Multilingo',
        tagline: 'Learn a language with lessons, letters, stories and films.',
        route: '/linguistic/dashboard',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 0.8, notes: 'New letter practice sheets and fixes to lesson audio.' },
        accent: 'sky',
        cover: '/linguistic/dashboard/hero-art.png',
        coverAt: '22% 50%',
        packs: [
            { id: 'lessons', name: 'Lessons and dashboard', mb: 1.6, required: true },   // linguistic/dashboard
            { id: 'letters', name: 'Letter practice', mb: 4.7, recommended: true, note: 'Gujarati, Malayalam, Punjabi, Tamil' }, // linguistic/letters
            { id: 'stories', name: 'Hindi story audio', mb: 6.1 },                       // linguistic/story-hi
            { id: 'film', name: 'Film lessons', mb: 3.7 }                                // linguistic/film
        ]
    },
    {
        id: 'ielts',
        category: 'Exam practice',
        about: 'Timed IELTS-style practice tests in the real exam format, with a band score for each of the four sections. Made by Yaticorp; not affiliated with or endorsed by IELTS, the British Council, IDP or Cambridge.',
        // Phone screenshots of the IELTS pages (2026-12-22): home, the test's four sections, Reading, Writing.
        shots: ['/x3store/ielts-home.jpg', '/x3store/ielts-sections.jpg', '/x3store/ielts-reading.jpg', '/x3store/ielts-writing.jpg'],
        phoneShots: true, // tall phone screens, shown upright
        name: 'IELTS Practice',
        tagline: 'Full practice tests for Listening, Reading, Writing and Speaking.',
        route: '/linguistic/ielts',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 0.3, notes: 'A new practice test and clearer band scores.' },
        accent: 'rose',
        cover: null, // no IELTS artwork in the app yet: the row draws its own panel
        packs: [
            { id: 'tests', name: 'Test screens', mb: 0.1, required: true },              // IeltsHome, IeltsTest chunks
            { id: 'voice', name: 'Natural English voice', mb: 25, recommended: true, note: 'Reads the Listening tests aloud' } // kokoro + its wasm
        ]
    },
    {
        id: 'jobprep',
        category: 'Career',
        about: 'Practise interviews out loud with a report at the end, take aptitude tests, and search for jobs that match your skills.',
        shots: ['/x3store/jobprep-home.jpg', '/x3store/jobprep-interview.jpg', '/x3store/jobprep-iq.jpg', '/x3store/jobprep-jobs.jpg'],
        phoneShots: true,
        name: 'Job Preparation',
        tagline: 'Mock interviews, aptitude tests and job search.',
        route: '/interview',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 0.2, notes: 'New aptitude question sets.' },
        accent: 'emerald',
        cover: '/illustrations/interview-room.jpg',
        coverAt: '50% 50%',
        packs: [
            { id: 'mock', name: 'Mock Interview', mb: 0.4, required: true },             // interview chunks, interview-room.jpg
            { id: 'aptitude', name: 'Aptitude Test', mb: 0.1, recommended: true },       // AptitudePage chunk
            { id: 'search', name: 'Job Search', mb: 0.2, recommended: true }             // Jobs chunk
        ]
    },
    {
        id: 'competitions',
        category: 'Contests',
        about: 'Register for matches, play live against other students, and follow teams, results and the leaderboard.',
        shots: ['/x3store/competitions-home.jpg', '/x3store/competitions-completed.jpg', '/x3store/competitions-games.jpg', '/x3store/competitions-rules.jpg'],
        phoneShots: true,
        name: 'Competitions',
        tagline: 'Chess, Rapid Fire, Code Clash, Brain Sprint and Quiz Arena.',
        route: '/competitions',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 0.6, notes: 'A new leaderboard view and match reminders.' },
        accent: 'amber',
        cover: '/competitions/violet-hero-art.png',
        coverAt: '50% 50%',
        packs: [
            { id: 'cards', name: 'Lobby and game cards', mb: 0.9, required: true },      // competitions/*.png, *.jpg
            { id: 'hub', name: 'Hub artwork', mb: 5.4, recommended: true }               // competitions/hub
        ]
    },
    // Tips & Tricks (2026-12-22, the user: "make tips & tricks also an x3 app").
    {
        id: 'tips',
        category: 'Productivity',
        about: 'Keyboard shortcuts for Windows and Mac, everyday hacks for study, money and health, handy AI tools with a link to each, and quick tips for studying, careers and staying safe online.',
        shots: ['/x3store/tips-home.jpg', '/x3store/tips-ai-tools.jpg', '/x3store/tips-prompts.jpg'],
        phoneShots: true,
        name: 'Tips & Tricks',
        tagline: 'Shortcuts, everyday hacks and the best free AI tools.',
        route: '/tips',
        version: '1.0',
        released: 'Dec 2026', // shown as "Updated Dec 2026" instead of a version number (2026-12-22, the user)
        update: { version: '1.1', date: 'Jan 2027', mb: 0.1, notes: 'More AI tools and new Excel shortcuts.' },
        accent: 'indigo',
        cover: null, // no artwork in the app yet: the store draws its own picture
        packs: [
            { id: 'tips', name: 'Tips, shortcuts and AI tools', mb: 0.2, required: true } // TipsTricks chunk (144 KB)
        ]
    }
];

export const sizeOf = (app, ids) => app.packs.reduce((total, p) => (ids.includes(p.id) ? total + p.mb : total), 0);
export const fullSize = (app) => app.packs.reduce((total, p) => total + p.mb, 0);
export const defaultPick = (app) => app.packs.map((p) => p.id);
