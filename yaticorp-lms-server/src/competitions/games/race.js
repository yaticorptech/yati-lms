/**
 * The solo games played by hand, as Group Brain races (added 2026-10-29): Lights Out, Code Breaker, Typing
 * Sprint, Speed Sort, Number Bonds, Math Sprint and Memory Match. Each runs on stageCore, as the adventures
 * do: everyone gets the same puzzles, plays them at their own pace against one clock, and sees how far the
 * others are (never their answers). A puzzle solved is 100 points, a wrong try −20 (Code Breaker: fewer
 * guesses, more points); finishing them all before the time is up adds 2 points a second left. Places by
 * points, then who finished first.
 *
 * Every move names the puzzle it is for (`stage`), so a double tap or a stale screen cannot count twice.
 */
const { TYPE_3, TYPE_4, TYPE_5, TYPE_SENTENCE, TYPE_TWO } = require('./typingLadder');
const { GameError } = require('./contract');
const { makeStageEngine } = require('./stageCore');
const { zoneOf } = require('./zones');

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];
const shuffle = (list, rng) => { const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const D = { easy: 1, medium: 2, hard: 3 };

/** The shared parts: points, progress, the clock. */
const race = (def) => makeStageEngine({
    id: def.id, label: def.label, emoji: def.emoji, summary: def.summary, firstFinishWins: Boolean(def.firstFinishWins),
    // A room's age zone (./zones.js, 2026-11-13), when it has one, goes to the game's maker and may set its clock.
    setup: (o, rng) => {
        const zone = zoneOf(o);
        return { seconds: def.zoneSeconds?.[zone] || def.seconds[o.difficulty] || def.seconds.medium, stages: def.make(rng, D[o.difficulty] || 2, zone), kind: def.id };
    },
    start: (shared) => ({ stage: 0, ...(def.begin ? def.begin(shared.stages[0]) : {}) }),
    actions: {
        // A clock on each puzzle (def.stageMs, Math Sprint 2026-11-17: 10 s): when it runs out, the screen asks
        // for the next one — no points, no penalty. A little slack for the network.
        ...(def.stageMs ? {
            skip: (s, seat, action, ctx) => {
                const p = s.progress[seat];
                if (ctx.now - (p.stageAt ?? s.phaseStartedAt) < def.stageMs - 1500) throw new GameError('There is still time on this one.');
                p.stage += 1; p.stageAt = ctx.now; p.skipped = (p.skipped || 0) + 1;
                if (p.stage >= s.shared.stages.length) p.done = true;
                else if (def.begin) Object.assign(p, def.begin(s.shared.stages[p.stage]));
            }
        } : {}),
        [def.action]: (s, seat, action, ctx) => {
            const p = s.progress[seat];
            const st = s.shared.stages[p.stage];
            const r = def.play(st, p, action, ctx);          // { solved } | { wrong } | {} (a step, nothing scored)
            if (r.solved) {
                p.points = (p.points || 0) + (r.points ?? 100);
                p.solved = (p.solved || 0) + 1;
                p.stage += 1; p.stageAt = ctx.now;
                if (p.stage >= s.shared.stages.length) p.done = true;
                else if (def.begin) Object.assign(p, def.begin(s.shared.stages[p.stage]));
                s.message = `${s.seats[seat].name} solved one.`;
            } else if (r.wrong) {
                p.mistakes += 1;
                p.wrong = (p.wrong || 0) + 1;
                p.points = (p.points || 0) - (r.penalty ?? 20);
            }
        }
    },
    publicOf: (s, you, over) => {
        const p = you != null ? s.progress[you] : null;
        const st = p && !over && p.stage < s.shared.stages.length ? s.shared.stages[p.stage] : null;
        return {
            kind: def.id, total: s.shared.stages.length,
            me: p && { stage: p.stage, mistakes: p.mistakes, done: p.done, doneMs: p.doneMs, ...(def.mine ? def.mine(p) : {}) },
            current: st && { index: p.stage, ...(def.stageMs ? { stageMs: def.stageMs, stageEndsAt: (p.stageAt ?? s.phaseStartedAt) + def.stageMs } : {}), ...def.show(st, p) },
            review: over && def.review ? s.shared.stages.map(def.review) : null
        };
    },
    progressOf: (p, s) => ({ at: p.stage, of: s.shared.stages.length }),
    score: (s, i) => {
        const p = s.progress[i];
        if (def.score) return def.score(s, p);
        // Points earned move by move; a test player's steps (services/testBots.js) move the stage and the
        // mistakes without points, so those count at the usual 100 and −20.
        const steps = p.stage - (p.solved || 0) - (p.skipped || 0);
        const slips = p.mistakes - (p.wrong || 0);
        const base = (p.points || 0) + steps * 100 - slips * 20;
        const bonus = p.done ? 2 * Math.max(0, Math.round((s.runMs - (p.doneMs ?? s.runMs)) / 1000)) : 0;
        return Math.max(0, base) + bonus;
    }
});

/* ── Lights Out ─────────────────────────────────────────────────────── */
const flip = (board, n, at) => {
    const b = [...board]; const r = Math.floor(at / n); const c = at % n;
    for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const rr = r + dr; const cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) b[rr * n + cc] = b[rr * n + cc] ? 0 : 1;
    }
    return b;
};
const lightsout = race({
    id: 'lightsout', label: 'Lights Out', emoji: '💡', summary: 'Turn every light off — a tap flips its neighbours too. Same boards for everyone.',
    seconds: { easy: 180, medium: 240, hard: 300 }, action: 'tap',
    // Lit by tapping a solved board at random, so every board can be solved.
    make: (rng, d) => Array.from({ length: 4 }, (_, k) => {
        const n = d === 1 ? 3 : d === 2 ? 4 : 5;
        let b = Array(n * n).fill(0);
        for (let t = 0; t < 3 + k + d * 2; t += 1) b = flip(b, n, int(rng, 0, n * n - 1));
        if (!b.some(Boolean)) b = flip(b, n, int(rng, 0, n * n - 1));
        return { n, board: b };
    }),
    begin: (st) => ({ board: [...st.board], taps: 0 }),
    play: (st, p, a) => {
        const at = Number(a.cell);
        if (!Number.isInteger(at) || at < 0 || at >= st.n * st.n) throw new GameError('Tap a light on the board.');
        p.board = flip(p.board, st.n, at); p.taps += 1;
        return p.board.some(Boolean) ? {} : { solved: true };
    },
    show: (st, p) => ({ n: st.n, board: p.board, taps: p.taps })
});

/* ── Code Breaker ───────────────────────────────────────────────────── */
const PEGS = ['red', 'blue', 'green', 'yellow', 'purple', 'orange'];
const feedback = (secret, guess) => {
    let exact = 0; const s = []; const g = [];
    secret.forEach((x, i) => { if (guess[i] === x) exact += 1; else { s.push(x); g.push(guess[i]); } });
    let near = 0;
    for (const x of g) { const k = s.indexOf(x); if (k >= 0) { near += 1; s.splice(k, 1); } }
    return { exact, near };
};
const codebreaker = race({
    id: 'codebreaker', label: 'Code Breaker', emoji: '🔐', summary: 'Crack the same colour codes from the clues — fewer guesses, more points.',
    seconds: { easy: 240, medium: 300, hard: 360 }, action: 'guess',
    // By zone (./zones.js): Rising Brains the standard five colours and ten guesses; Master Minds all six colours,
    // four codes and eight guesses each. (`tries` is new: a code without it has ten.)
    zoneSeconds: { master: 420 },
    make: (rng, d, zone) => {
        const colours = zone === 'master' ? 6 : zone === 'smart' ? 5 : zone === 'young' ? 4 : 3 + d;
        const codes = zone === 'master' ? 4 : 3;
        return Array.from({ length: codes }, () => ({ colours, ...(zone === 'master' ? { tries: 8 } : {}), secret: Array.from({ length: 4 }, () => pickOne(rng, PEGS.slice(0, colours))) }));
    },
    begin: () => ({ guesses: [] }),
    play: (st, p, a) => {
        const tries = st.tries || 10;
        const code = Array.isArray(a.code) ? a.code.map(String) : [];
        if (code.length !== 4 || code.some((c) => !PEGS.slice(0, st.colours).includes(c))) throw new GameError('Pick four colours.');
        if (p.guesses.length >= tries) throw new GameError('No guesses left for this code.');
        const f = feedback(st.secret, code);
        p.guesses.push({ code, ...f });
        if (f.exact === 4) return { solved: true, points: 60 + 10 * Math.max(0, tries - p.guesses.length) };
        if (p.guesses.length >= tries) { p.guesses = []; return { solved: true, points: 0 }; }
        return { wrong: true, penalty: 0 };
    },
    show: (st, p) => ({ colours: PEGS.slice(0, st.colours), guesses: p.guesses, left: (st.tries || 10) - p.guesses.length }),
    review: (st) => ({ title: 'Code', solution: st.secret.join(' · ') })
});

/* ── Typing Sprint ──────────────────────────────────────────────────── */
// The ladder (2026-12-04, the user): three 3-letter words, three of 4, three of 5, two sentences, then two sentences at
// once — 12 in all, none twice, and none of the ones the last rooms were given while there are fresh ones (./typingLadder.js).
const LADDER = [[TYPE_3, 3], [TYPE_4, 3], [TYPE_5, 3], [TYPE_SENTENCE, 2], [TYPE_TWO, 1]];
const recentTyping = new Set();
const pickFresh = (list, n, rng) => {
    const fresh = shuffle(list.filter((x) => !recentTyping.has(x)), rng);
    const out = [...fresh, ...shuffle(list.filter((x) => recentTyping.has(x)), rng)].slice(0, n);
    for (const x of out) { recentTyping.add(x); }
    if (recentTyping.size > 220) for (const x of [...recentTyping].slice(0, recentTyping.size - 220)) recentTyping.delete(x);
    return out;
};
const sameText = (a, b) => String(a || '').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ').toLowerCase() === String(b).toLowerCase();
const typingsprint = race({
    id: 'typingsprint', label: 'Typing Sprint', emoji: '⌨️', summary: 'Type the same words, then sentences, exactly and fast. The quickest clean typist wins.',
    seconds: { easy: 150, medium: 150, hard: 150 }, action: 'type',
    make: (rng) => LADDER.flatMap(([list, n]) => pickFresh(list, n, rng)).map((word) => ({ word })),
    play: (st, p, a) => (sameText(a.value, st.word) ? { solved: true } : { wrong: true }),
    show: (st) => ({ word: st.word })
});

/* ── Speed Sort ─────────────────────────────────────────────────────── */
const speedsort = race({
    id: 'speedsort', label: 'Speed Sort', emoji: '🔢', summary: 'Tap the numbers from smallest to largest — the same sets for everyone.',
    seconds: { easy: 90, medium: 100, hard: 120 }, action: 'sort',
    make: (rng, d) => Array.from({ length: 8 }, () => {
        const n = 3 + d; const max = d === 1 ? 20 : d === 2 ? 99 : 999;
        const set = new Set(); while (set.size < n) set.add(int(rng, 1, max));
        return { numbers: [...set] };
    }),
    play: (st, p, a) => {
        const order = Array.isArray(a.order) ? a.order.map(Number) : [];
        if (order.length !== st.numbers.length || [...order].sort((x, y) => x - y).join() !== [...st.numbers].sort((x, y) => x - y).join()) throw new GameError('Tap every number once.');
        return order.every((x, i) => i === 0 || order[i - 1] < x) ? { solved: true } : { wrong: true };
    },
    show: (st) => ({ numbers: st.numbers })
});

/* ── Number Bonds ───────────────────────────────────────────────────── */
const numberbonds = race({
    id: 'numberbonds', label: 'Number Bonds', emoji: '🧷', summary: 'Tap the two tiles that make the target — the same targets for everyone.',
    seconds: { easy: 90, medium: 100, hard: 120 }, action: 'pair',
    make: (rng, d) => Array.from({ length: 10 }, () => {
        // From 11 up there are always six tiles with only the one pair; `a` under half, so the pair is two tiles.
        const target = d === 1 ? int(rng, 11, 20) : d === 2 ? int(rng, 20, 60) : int(rng, 50, 150);
        const a = int(rng, 1, Math.ceil(target / 2) - 1);
        const tiles = new Set([a, target - a]);
        while (tiles.size < 6) { const x = int(rng, 1, target - 1); if (!tiles.has(target - x)) tiles.add(x); }
        return { target, tiles: shuffle([...tiles], rng) };
    }),
    play: (st, p, a) => {
        const i = Number(a.a); const j = Number(a.b);
        if (![i, j].every((k) => Number.isInteger(k) && k >= 0 && k < st.tiles.length) || i === j) throw new GameError('Tap two different tiles.');
        return st.tiles[i] + st.tiles[j] === st.target ? { solved: true } : { wrong: true };
    },
    show: (st) => ({ target: st.target, tiles: st.tiles })
});

/* ── Math Sprint ────────────────────────────────────────────────────── */
const mathsprint = race({
    id: 'mathsprint', label: 'Math Sprint', emoji: '🧮', summary: 'The same sums for everyone, typed against the clock.',
    // 10 s a sum (2026-11-17), so the whole clock is the sums × 10 and a little over.
    seconds: { easy: 155, medium: 155, hard: 155 }, action: 'answer', stageMs: 10000,
    zoneSeconds: { young: 125 },
    make: (rng, d, zone) => Array.from({ length: zone === 'young' ? 12 : 15 }, () => {
        // Young Thinkers (./zones.js, 2026-11-13): adding and taking away within 20 — no answer, and no number, past 20.
        if (zone === 'young') {
            if (rng() < 0.5) { const a = int(rng, 1, 19); const b = int(rng, 1, 20 - a); return { text: `${a} + ${b}`, answer: a + b }; }
            const a = int(rng, 2, 20); const b = int(rng, 1, a); return { text: `${a} − ${b}`, answer: a - b };
        }
        // Master Minds: one in three is two steps, multiplying first.
        if (zone === 'master' && rng() < 1 / 3) {
            const a = int(rng, 3, 12); const b = int(rng, 3, 12); const c = int(rng, 2, 30);
            return rng() < 0.5 ? { text: `${a} × ${b} + ${c}`, answer: a * b + c } : { text: `${a} × ${b} − ${Math.min(c, a * b)}`, answer: a * b - Math.min(c, a * b) };
        }
        const op = pickOne(rng, d === 1 ? ['+', '−'] : d === 2 ? ['+', '−', '×'] : ['+', '−', '×', '÷']);
        let a = int(rng, 2, d === 1 ? 20 : d === 2 ? 50 : 99); let b = int(rng, 2, d === 1 ? 20 : 12);
        if (op === '−' && b > a) [a, b] = [b, a];
        if (op === '÷') { a = b * int(rng, 2, 12); }
        const answer = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b;
        return { text: `${a} ${op} ${b}`, answer };
    }),
    play: (st, p, a) => {
        // An empty answer is not 0 (Number('') is): it would solve every sum whose answer is 0.
        const raw = String(a.value ?? '').trim();
        const v = Number(raw);
        if (!raw || !Number.isFinite(v)) throw new GameError('Type a number.');
        return v === st.answer ? { solved: true } : { wrong: true };
    },
    show: (st) => ({ text: st.text })
});

/* ── Memory Match ───────────────────────────────────────────────────── */
const FACES_ALL = ['🍎', '🚀', '🎸', '🐼', '⚽', '🌈', '🍕', '🦋', '🎲', '🌵', '🐙', '🍩'];
// Young Thinkers' picture cards: animals they can name.
const ANIMALS = ['🐶', '🐱', '🐼', '🦁', '🐸', '🐵', '🐰', '🐘'];
const memorymatch = race({
    id: 'memorymatch', label: 'Memory Match', emoji: '🃏', summary: 'The same deck for everyone: turn two cards at a time — pair them all, fastest wins.',
    // A race against the clock (2026-11-07): whoever pairs every card first wins, the next to finish is second, and so
    // on — a wrong pair costs only the time it took. Finishers: 1000 + 10 a second left (ties: who finished first, to
    // the millisecond); the rest: 100 a pair found.
    // 2026-12-04 (the user): no longer over the moment someone pairs them all — the match runs until everyone has
    // finished or the clock runs out, then the results show. The fastest finisher still comes first.
    score: (s, p) => (p.done ? 1000 + 10 * Math.max(0, Math.floor((s.runMs - (p.doneMs ?? s.runMs)) / 1000)) : 100 * (p.stage || 0)),
    seconds: { easy: 120, medium: 150, hard: 180 }, action: 'flip',
    zoneSeconds: { young: 90 },
    // One stage per pair, on one deck: the stage counts the pairs found. Young Thinkers (./zones.js): four pairs of
    // animal pictures; Rising Brains eight; Master Minds ten.
    make: (rng, d, zone) => {
        const pairs = zone === 'young' ? 4 : zone === 'smart' ? 8 : zone === 'master' ? 10 : d === 1 ? 6 : d === 2 ? 8 : 10;
        const FACES = zone === 'young' ? shuffle(ANIMALS, rng) : FACES_ALL;
        // Pairs kept apart (2026-11-07: "only one pair near by, not more"): shuffled again until at most one pair
        // touches — side by side, one above the other, or corner to corner — on the board as drawn (4 across; 5 above
        // 16 cards). The best of the tries is kept.
        const cols = pairs * 2 > 16 ? 5 : 4;
        const near = (a, b) => Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) <= 1 && Math.abs((a % cols) - (b % cols)) <= 1;
        const touching = (dk) => FACES.slice(0, pairs).filter((f) => { const [a, b] = dk.flatMap((g, i) => (g === f ? [i] : [])); return near(a, b); }).length;
        let deck = shuffle([...FACES.slice(0, pairs), ...FACES.slice(0, pairs)], rng);
        for (let tries = 0; tries < 3000 && touching(deck) > 1; tries += 1) { const next = shuffle(deck, rng); if (touching(next) < touching(deck)) deck = next; }
        return Array.from({ length: pairs }, () => ({ deck }));
    },
    begin: () => ({}),
    play: (st, p, a) => {
        const at = Number(a.card);
        p.matched = p.matched || []; p.open = p.open || [];
        if (!Number.isInteger(at) || at < 0 || at >= st.deck.length || p.matched.includes(at)) throw new GameError('Turn a card that is face down.');
        if (p.open.length === 2) p.open = [];                     // the last two, turned back
        if (p.open.includes(at)) throw new GameError('That card is already turned.');
        p.open.push(at);
        if (p.open.length < 2) return {};
        const [x, y] = p.open;
        if (st.deck[x] === st.deck[y]) { p.matched.push(x, y); p.open = []; return { solved: true }; }
        return { wrong: true, penalty: 5 };
    },
    mine: (p) => ({ matched: p.matched || [] }),
    show: (st, p) => ({ deck: st.deck.map((f, i) => ((p.matched || []).includes(i) || (p.open || []).includes(i) ? f : null)), open: p.open || [] })
});

const ENGINES = { lightsout, codebreaker, typingsprint, speedsort, numberbonds, mathsprint, memorymatch };
module.exports = { RACE: Object.keys(ENGINES), raceEngine: (id) => ENGINES[id] || null, feedback, flip };
