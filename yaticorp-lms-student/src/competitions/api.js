/** Games & Competitions — the calls, on YATICORPX3's axios client. */
import client from '../utils/api';
import { SOLO_ROOMS } from '../career/components/games/soloRooms.js';
import { cardArt } from '../career/components/games/gameArt';

const unwrap = (err) => {
    const body = err.response?.data;
    const e = new Error(body?.message || body?.error || (!err.response ? 'You appear to be offline.' : "That didn't work. Please try again."));
    e.status = err.response?.status;
    // A Group Brain room I am already in, when that is why it was refused.
    if (body?.roomId) e.roomId = body.roomId;
    throw e;
};
const get = (p, config) => client.get(`/competitions${p}`, config).then((r) => r.data).catch(unwrap);
const post = (p, b) => client.post(`/competitions${p}`, b).then((r) => r.data).catch(unwrap);
const put = (p, b) => client.put(`/competitions${p}`, b).then((r) => r.data).catch(unwrap);
const del = (p) => client.delete(`/competitions${p}`).then((r) => r.data).catch(unwrap);

export const competitionsApi = {
    games: () => get('/games'),
    list: () => get('/'),
    detail: (id) => get(`/${id}`),
    me: () => get('/me'),
    // The results pop-ups I have been shown already, kept on my account (2026-10-31).
    celebrated: () => get('/celebrated').then((d) => d.ids || []),
    markCelebrated: (ids) => post('/celebrated', { ids }),
    // `game`: one game's rankings (2026-11-04).
    leaderboard: (game) => get('/leaderboard', game ? { params: { game } } : undefined),
    history: () => get('/history'),
    certificate: (id) => client.get(`/competitions/${id}/certificate`, { responseType: 'blob' }).then((r) => r.data).catch(unwrap),
    // Every competition certificate I have earned, for My Profile's frame.
    myCertificates: () => get('/certificates').then((d) => d.certificates || []),
    // Takes one out of My Profile's frame; downloading it again puts it back.
    hideCertificate: (id) => client.delete(`/competitions/certificates/${id}`).then((r) => r.data).catch(unwrap),

    /* A quiz or a hackathon (asked 2026-10-23). */
    /** Sign up on my own (a competition students enter themselves), or withdraw. */
    signUp: (id) => post(`/${id}/signup`),
    withdraw: (id) => del(`/${id}/signup`),
    quiz: (id) => get(`/${id}/quiz`),
    startQuiz: (id) => post(`/${id}/quiz/start`),
    /** Answers as they are picked ({ questionId: choice }); `submit` hands the quiz in. */
    saveQuiz: (id, answers, submit = false) => put(`/${id}/quiz`, { answers, submit }),
    project: (id) => get(`/${id}/project`),
    saveProject: (id, body) => put(`/${id}/project`, body),

    /** A player's 6-character match code → their match's game, to open. */
    joinMatch: (code) => post('/matches/join', { code }),
    // The entry fee, online through Razorpay (once my team is approved): the order, then its check.
    pay: (id) => post(`/${id}/pay`),
    payVerify: (id, body) => post(`/${id}/pay/verify`, body),
    play: (gameId, since) => get(`/play/${gameId}`, since != null ? { params: { since } } : undefined),
    join: (gameId, code) => post(`/play/${gameId}/join`, { code }),
    // What has opened for me and waits for my code (the start pop-up).
    alerts: () => get('/alerts').then((d) => d.alerts || []),
    act: (gameId, action) => post(`/play/${gameId}/action`, { action })
};

/**
 * Group Brain rooms (asked 2026-10-27): make a room for a game and share its
 * code; others join with it; each says Ready; the maker starts. The game is
 * then played on the same page as a match (competitionsApi.play / act).
 */
export const roomsApi = {
    games: () => get('/rooms/games').then((d) => d.games || []),
    mine: () => get('/rooms/mine').then((d) => d.room || null),
    // Which group games, at which sizes, my solo levels have unlocked (2026-10-31).
    unlocks: () => get('/rooms/unlocks'),
    // `zone` (young | smart | master) is the room's age zone; left out, the server picks the host's own (2026-11-13).
    create: (game, options, zone) => post('/rooms', { game, options: { ...(options || {}), ...(zone ? { zone } : {}) } }),
    // `team` (0 Red, 1 Blue): Tug of War only — the side to sit on, while it has room.
    // `game`: the code was typed on that game's own Join, so a room of another game is refused (2026-12-03).
    join: (code, team, game) => post('/rooms/join', { code, ...(team === 0 || team === 1 ? { team } : {}), ...(game ? { game } : {}) }),
    // Tug of War (2026-12-01): a quick match (an online table that fills by itself), and changing team in the lobby.
    quick: (game, zone, perTeam) => post('/rooms/quick', { game, ...(zone ? { zone } : {}), ...(perTeam ? { perTeam } : {}) }),
    team: (gameId, team) => post(`/play/${gameId}/team`, { team }),
    // Play online (like online Ludo): the fees on offer, and a seat at a table (the fee is XP).
    onlineInfo: () => get('/rooms/online'),
    // A seat online is only matched with players of the same zone (default: my own).
    online: (game, players, fee, zone) => post('/rooms/online', { game, players, fee, ...(zone ? { zone } : {}) }),
    ready: (gameId, ready) => post(`/play/${gameId}/ready`, { ready }),
    start: (gameId) => post(`/play/${gameId}/start`),
    leave: (gameId) => post(`/play/${gameId}/leave`),
    remove: (gameId, seat) => post(`/play/${gameId}/remove`, { seat }),
    history: () => get('/rooms/history').then((d) => d.games || []),
    // type: points | chess | xp; period: all | week; game: one game, or all.
    leaderboard: ({ type = 'points', period = 'all', game } = {}) => get('/rooms/leaderboard', { params: { type, period, ...(game ? { game } : {}) } }),
    // My dashboard: totals, games, Brain Performance Score, chess rating, XP, achievements, certificates.
    profile: () => get('/rooms/profile'),
    certificate: (certId) => client.get(`/competitions/rooms/certificates/${certId}`, { responseType: 'blob' }).then((r) => r.data).catch(unwrap),
    // Anyone may check a certificate's ID (no sign-in needed).
    verify: (certId) => get(`/group-brain/verify/${encodeURIComponent(certId)}`),
    // A Certificate Builder certificate (YC-XXXX-XXXX, 2026-10-31).
    verifyIssued: (certId) => get(`/certificates/verify/${encodeURIComponent(certId)}`)
};
export const SKILL_LABELS = { memory: 'Memory', reasoning: 'Reasoning', spatial: 'Spatial', strategy: 'Strategy' };

/**
 * The ten Group Brain games, as the Games page shows them. `table` is which
 * board plays it: the quiz board (games/QuizTable.jsx) for the question
 * games, a board of its own for the rest. `players` is how many a room
 * holds; `tone` the card's colours.
 */
export const GROUP_GAMES = {
    chess: { label: 'Chess', emoji: '♟️', blurb: 'Full chess rules — castling, promotion, checkmate — with a clock each and the move list.', players: '2 players', tone: 'from-slate-700 to-slate-900', table: 'chess' },
    memorymatrix: { label: 'Grid Recall', emoji: '🟦', blurb: 'Cells light up, then go dark: pick the same ones.', players: '2 to 20 players', tone: 'from-sky-500 to-indigo-600', table: 'memorymatrix' },
    patternmaster: { label: 'Pattern Master', emoji: '🔷', blurb: 'Find the missing shape, arrow or number in each sequence.', players: '2 to 20 players', tone: 'from-fuchsia-500 to-violet-600', table: 'quiz' },
    numberlogic: { label: 'Number Logic', emoji: '🔣', blurb: 'Number series, missing numbers and signs, and number puzzles.', players: '2 to 20 players', tone: 'from-blue-500 to-cyan-600', table: 'quiz' },
    wordlogic: { label: 'Word Logic', emoji: '📚', blurb: 'Anagrams, analogies, odd one out, opposites and spelling.', players: '2 to 20 players', tone: 'from-emerald-500 to-teal-600', table: 'quiz' },
    sudoku: { label: 'Sudoku Challenge', emoji: '🔢', blurb: 'Race to solve the same 9×9 Sudoku. Hints, mistakes and the clock all count.', players: '2 to 20 players', tone: 'from-indigo-500 to-blue-700', table: 'sudoku' },
    deduction: { label: 'Deduction Detective', emoji: '🕵️', blurb: 'Read the clues, rule things out, name the answer: logic grids and more.', players: '2 to 20 players', tone: 'from-slate-700 to-indigo-700', table: 'quiz' },
    spatialiq: { label: 'Spatial IQ', emoji: '🧊', blurb: 'Rotations, mirror images, paper folding and cube nets.', players: '2 to 20 players', tone: 'from-amber-500 to-orange-600', table: 'quiz' },
    sequence: { label: 'Sequence & Reaction', emoji: '🎯', blurb: 'Watch a sequence and tap it back, longer each round — and reaction rounds.', players: '2 to 20 players', tone: 'from-pink-500 to-rose-600', table: 'sequence' },
    // Two teams and one rope (2026-12-01, the user's design): Rising Brains · Math.
    tugofwar: { label: 'Tug of War', emoji: '🪢', blurb: 'Two teams, one rope: solve the sum first to pull it your way.', players: '2 to 20 players · 2 teams', tone: 'from-red-500 to-blue-600', table: 'tugofwar' },
    finalvault: { label: 'The Final Vault', emoji: '🏛️', blurb: 'Five temple chambers, the same puzzles for everyone — open the treasure vault first.', players: '2 to 20 players', tone: 'from-amber-600 to-yellow-800', table: 'vault' },
    // The solo games that are questions and answers, as group games (2026-10-29): played like Word Logic.
    synonymmatch: { label: 'Synonyms & Antonyms', emoji: '🔤', blurb: 'Same meaning, then the opposite — in turn.', players: '2 to 20 players', tone: 'from-fuchsia-500 to-purple-700', table: 'quiz' },
    antonymmatch: { label: 'Antonym Match', emoji: '↔️', blurb: 'Pick the word that means the opposite.', players: '2 to 20 players', tone: 'from-rose-500 to-pink-600', table: 'quiz' },
    idiomsense: { label: 'Idiom Sense', emoji: '💬', blurb: 'What does the phrase really mean?', players: '2 to 20 players', tone: 'from-amber-500 to-orange-600', table: 'quiz' },
    sentencegap: { label: 'Sentence Gap', emoji: '✏️', blurb: 'Choose the word that fits the sentence.', players: '2 to 20 players', tone: 'from-sky-500 to-blue-600', table: 'quiz' },
    soundalike: { label: 'Sound Alike', emoji: '👂', blurb: 'Their, there or they’re? Only one fits.', players: '2 to 20 players', tone: 'from-teal-500 to-cyan-600', table: 'quiz' },
    wordroots: { label: 'Word Roots', emoji: '🌱', blurb: 'What does this prefix or root mean?', players: '2 to 20 players', tone: 'from-lime-500 to-green-600', table: 'quiz' },
    spellingfix: { label: 'Spelling Fix', emoji: '🔍', blurb: 'One of these four is spelled correctly.', players: '2 to 20 players', tone: 'from-indigo-500 to-violet-600', table: 'quiz' },
    tensepick: { label: 'Tense Pick', emoji: '⏪', blurb: 'Go, went, gone — pick the right past tense.', players: '2 to 20 players', tone: 'from-orange-500 to-red-500', table: 'quiz' },
    oddoneout: { label: 'Odd One Out', emoji: '🧩', blurb: 'Three belong together. One does not.', players: '2 to 20 players', tone: 'from-emerald-500 to-teal-600', table: 'quiz' },
    percentsnap: { label: 'Percent Snap', emoji: '📊', blurb: 'Percentages, in your head, against the clock.', players: '2 to 20 players', tone: 'from-blue-500 to-indigo-600', table: 'quiz' },
    binaryblitz: { label: 'Binary Blitz', emoji: '💻', blurb: 'Read binary as fast as you read decimal.', players: '2 to 20 players', tone: 'from-slate-700 to-emerald-700', table: 'quiz' },
    roundingrush: { label: 'Rounding Rush', emoji: '🎯', blurb: 'Round it to the nearest ten, hundred or thousand.', players: '2 to 20 players', tone: 'from-pink-500 to-rose-600', table: 'quiz' },
    fractionmatch: { label: 'Fraction Match', emoji: '🍕', blurb: 'Which fraction is worth the same amount?', players: '2 to 20 players', tone: 'from-yellow-500 to-amber-600', table: 'quiz' },
    quickcompare: { label: 'Quick Compare', emoji: '⚡', blurb: 'Pick the side with the larger value.', players: '2 to 20 players', tone: 'from-cyan-500 to-sky-600', table: 'quiz' },
    scalebalance: { label: 'Scale Balance', emoji: '⚖️', blurb: 'Read the scales and find the heaviest — or the lightest.', players: '2 to 20 players', tone: 'from-violet-500 to-purple-700', table: 'quiz' },
    colourmatch: { label: 'Colour Match', emoji: '🎨', blurb: 'Name the ink colour, not the word.', players: '2 to 20 players', tone: 'from-rose-500 to-amber-500', table: 'quiz' },
    dotcount: { label: 'Dot Count', emoji: '🔵', blurb: 'How many dots of one colour? Count fast.', players: '2 to 20 players', tone: 'from-sky-500 to-indigo-600', table: 'quiz' },
    clockread: { label: 'Clock Read', emoji: '🕰️', blurb: 'Read the hands and pick the time.', players: '2 to 20 players', tone: 'from-slate-600 to-indigo-700', table: 'quiz' },
    shapematrix: { label: 'Shape Matrix', emoji: '🧮', blurb: 'Spot the rule and finish the grid.', players: '2 to 20 players', tone: 'from-violet-500 to-fuchsia-600', table: 'quiz' },
    numberrecall: { label: 'Number Recall', emoji: '🔢', blurb: 'Memorise a number, then pick it out.', players: '2 to 20 players', tone: 'from-blue-500 to-cyan-600', table: 'quiz' },
    reverserecall: { label: 'Reverse Recall', emoji: '🔁', blurb: 'Memorise a number, then find it backwards.', players: '2 to 20 players', tone: 'from-indigo-500 to-blue-700', table: 'quiz' },
    seenbefore: { label: 'Seen Before', emoji: '👀', blurb: 'A set flashes up. Which one did you see?', players: '2 to 20 players', tone: 'from-emerald-500 to-lime-600', table: 'quiz' },
    spotthechange: { label: 'Spot the Change', emoji: '👁️', blurb: 'One tile changes. Which one was it?', players: '2 to 20 players', tone: 'from-orange-500 to-rose-500', table: 'quiz' },
    matchback: { label: 'Match Back', emoji: '🔂', blurb: 'Letters flash by: was the last the same as the one before?', players: '2 to 20 players', tone: 'from-teal-500 to-emerald-600', table: 'quiz' },
    runningtotal: { label: 'Running Total', emoji: '➕', blurb: 'Numbers arrive one at a time. Keep the total.', players: '2 to 20 players', tone: 'from-amber-500 to-orange-600', table: 'quiz' },
    memorymatch: { label: 'Memory Match', emoji: '🃏', blurb: 'The same deck for everyone: turn two cards at a time and pair them all.', players: '2 to 20 players', tone: 'from-pink-500 to-fuchsia-600', table: 'race' },
    lightsout: { label: 'Lights Out', emoji: '💡', blurb: 'Turn every light off — a tap flips its neighbours too.', players: '2 to 20 players', tone: 'from-amber-400 to-yellow-600', table: 'race' },
    typingsprint: { label: 'Typing Sprint', emoji: '⌨️', blurb: 'Short words, longer words, then sentences — type them exactly and fast.', players: '2 to 20 players', tone: 'from-sky-500 to-blue-700', table: 'race' },
    speedsort: { label: 'Speed Sort', emoji: '🔢', blurb: 'Tap the numbers from smallest to largest.', players: '2 to 20 players', tone: 'from-emerald-500 to-teal-600', table: 'race' },
    numberbonds: { label: 'Number Bonds', emoji: '🧷', blurb: 'Tap the two tiles that make the target.', players: '2 to 20 players', tone: 'from-orange-500 to-amber-600', table: 'race' },
    mathsprint: { label: 'Math Sprint', emoji: '🧮', blurb: 'The same sums for everyone, typed against the clock.', players: '2 to 20 players', tone: 'from-indigo-500 to-blue-600', table: 'race' },
    tictactoe: { label: 'Tic-Tac-Toe', emoji: '❌', blurb: 'Three in a row, one against one — best of five rounds.', players: '2 players', tone: 'from-rose-500 to-indigo-600', table: 'turns' },
    laststone: { label: 'Last Stone', emoji: '🪨', blurb: 'Take one, two or three. Take the last and win — best of five.', players: '2 players', tone: 'from-stone-500 to-slate-700', table: 'turns' },
    // The 84-game catalogue's games with no room game before (2026-11-14, server games/catalogquiz.js): played like Word Logic.
    animalpairs: { label: 'Animal Pair Safari', emoji: '🦁', blurb: 'Which sound, home or baby goes with this animal?', players: '2 to 20 players', tone: 'from-amber-500 to-orange-600', table: 'quiz' },
    rhymes: { label: 'Rhyme Detective', emoji: '🎩', blurb: 'Find the word that rhymes — or the one that does not.', players: '2 to 20 players', tone: 'from-pink-500 to-rose-600', table: 'quiz' },
    numberhop: { label: 'Number Hop', emoji: '🐸', blurb: 'Where does the frog land? Hop, add and count on.', players: '2 to 20 players', tone: 'from-lime-500 to-emerald-600', table: 'quiz' },
    missingnumber: { label: 'Missing Number Race', emoji: '🚂', blurb: 'Find the missing car of the number train.', players: '2 to 20 players', tone: 'from-sky-500 to-indigo-600', table: 'quiz' },
    analogies: { label: 'Analogy Master', emoji: '🔗', blurb: 'A is to B as C is to …? Spot the link.', players: '2 to 20 players', tone: 'from-violet-500 to-fuchsia-600', table: 'quiz' },
    equationrush: { label: 'Equation Rush', emoji: '🟰', blurb: 'Solve for x before the others do.', players: '2 to 20 players', tone: 'from-blue-500 to-indigo-700', table: 'quiz' },
    ratiorelay: { label: 'Ratio Relay', emoji: '⚖️', blurb: 'Mixes, shares, maps and rates — scale the ratio.', players: '2 to 20 players', tone: 'from-teal-500 to-cyan-600', table: 'quiz' },
    cipherlab: { label: 'Cipher Lab', emoji: '🔏', blurb: 'Caesar, Atbash and substitution: decode the word with the key.', players: '2 to 20 players', tone: 'from-slate-700 to-emerald-700', table: 'quiz' },
    probability: { label: 'Probability Lab', emoji: '🎲', blurb: 'Dice, coins, bags and teams: find the exact chance.', players: '2 to 20 players', tone: 'from-indigo-500 to-violet-700', table: 'quiz' },
    quantarena: { label: 'Quantitative Arena', emoji: '📐', blurb: 'Quantity A or B — or equal, or cannot tell?', players: '2 to 20 players', tone: 'from-cyan-600 to-blue-700', table: 'quiz' },
    decisions: { label: 'Decision Theory Arena', emoji: '📈', blurb: 'Weigh the odds: pick the plan with the best expected return.', players: '2 to 20 players', tone: 'from-emerald-600 to-slate-800', table: 'quiz' }
};
/** The group games for two only (one against one): Chess, and the turn games. */
// Every other individual game of the catalogue, played in a room on its own screen (2026-11-26, the user;
// career/components/games/soloRooms.js): one group game each, in its own section.
const SOLO_TONES = { memory: 'from-violet-500 to-indigo-600', logic: 'from-sky-500 to-blue-700', vocab: 'from-fuchsia-500 to-pink-600', math: 'from-amber-500 to-orange-600' };
for (const r of SOLO_ROOMS) GROUP_GAMES[r.id] = { label: r.label, emoji: r.emoji, blurb: r.blurb, players: '2 to 20 players', tone: SOLO_TONES[r.category] || 'from-indigo-500 to-violet-600', table: 'solo', solo: r.solo, section: r.section };
/** A group game's picture: its own (public/games/group), or its individual game's card picture; null: none (its emoji or thumb is drawn). */
export const groupArt = (id) => (id === 'tugofwar' ? '/games/group/tugofwar.svg' : GROUP_GAMES[id]?.solo ? cardArt(GROUP_GAMES[id].solo, GROUP_GAMES[id].section) : `/games/group/${id}.jpg`);
export const isTwo = (id) => id === 'chess' || GROUP_GAMES[id]?.table === 'turns';
export const DIFFICULTIES = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
// How many players a room is for (Chess: always 2).
export const ROOM_SIZES = [2, 4, 6, 8, 10, 12, 16, 20];

/**
 * The games, as the lobby shows them before the server answers: Chess and the
 * three brain games (Ludo and Carrom were replaced by them on 2026-10-24; UNO
 * was removed on 2026-10-23). Each card's picture and icon (public/games/
 * <id>-card.jpg and <id>-icon.png) are cut from the account owner's design
 * for the Competitions page (2026-10-24); the players badge is part of the
 * picture. `keywords` widen the search. Every card's button is the same
 * purple (GAME_BUTTON). `brain` marks the games played as a quiz
 * (games/QuizTable.jsx); `format` is how a game of it runs.
 * Quiz and Hackathon (asked 2026-10-23) are challenges, not games: no
 * photo, drawn instead (`art`).
 */
export const GAME_BUTTON = 'bg-gradient-to-r from-[#3b31c4] to-[#6d3fe0] hover:from-[#332aa8] hover:to-[#5d33c9] shadow-[#4f3fd8]/30';
export const GAMES = {
    chess: { label: 'Chess', emoji: '♟️', blurb: 'Two players, a clock each. Checkmate wins.', players: '2 players', tone: 'from-slate-700 to-slate-900', keywords: 'board strategy king checkmate' },
    rapidfire: { label: 'Rapid Fire', emoji: '⚡', blurb: 'Quick general-knowledge round: answer every question fast. Answers and scores are shown at the end.', players: '2–4 players', format: '15 questions · 8 s each', brain: true, tone: 'from-orange-500 to-rose-700', keywords: 'quiz speed fast general knowledge gk' },
    codeclash: { label: 'Code Clash', emoji: '💻', blurb: 'Hackathon-style coding round: predict the output, spot the bug, beat the clock.', players: '2–4 players', format: '8 challenges · 45 s each', brain: true, tone: 'from-slate-900 to-emerald-700', keywords: 'coding programming hackathon code javascript python developer' },
    brainsprint: { label: 'Brain Sprint', emoji: '🧩', blurb: 'IQ puzzles made fresh every match: series, logic, numbers. Fastest mind wins.', players: '2–4 players', format: '12 puzzles · 25 s each', brain: true, tone: 'from-cyan-600 to-indigo-600', keywords: 'iq puzzle logic reasoning series numbers brain' },
};
/** The games played as a quiz, by id. */
export const BRAIN_GAMES = Object.keys(GAMES).filter((id) => GAMES[id].brain);
// Each game's picture (2026-11-04): the Competitions page's own (public/competitions/hub/game-art-<id>), everywhere a game shows.
export const gameImage = (id) => `/competitions/hub/game-art-${id}.jpg`;
export const gameIcon = (id) => `/games/${id}-icon.png`;

export const ORDINAL = { 1: '1st', 2: '2nd', 3: '3rd' };

export const STATUS = {
    registration: { label: 'Registration open', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    closed: { label: 'Registration closed', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
    live: { label: 'Live', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
    completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
    draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
    cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200' }
};

/**
 * The one status a card shows, from the server's `phase`: what a person
 * needs to know at a glance — can colleges still register, is it on now.
 */
export const PHASE = {
    'registration-open': { dot: '🟢', label: 'Registration Open', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    'closing-soon': { dot: '🟡', label: 'Registration Closing Soon', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
    'registration-soon': { dot: '🔵', label: 'Registration Opens Soon', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
    upcoming: { dot: '🔵', label: 'Upcoming', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
    live: { dot: '🔴', label: 'Live', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
    completed: { dot: '⚫', label: 'Completed', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
    cancelled: { dot: '⚫', label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200' },
    // Its start date passed and it never began: closed.
    expired: { dot: '⚫', label: 'Closed', cls: 'bg-slate-100 text-slate-600 ring-slate-200' }
};

/** The prize in a few words: the organizer's own line, or 1st place's reward. */
export const prizeLine = (c) => {
    if (c.prizeDetails) return c.prizeDetails;
    const first = c.prizes?.find((p) => p.place === 1);
    if (!first) return '';
    return first.title || [first.xp && `${first.xp} XP`, first.rewardPoints && `${first.rewardPoints} reward points`].filter(Boolean).join(' + ');
};

export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Time to be announced');
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
