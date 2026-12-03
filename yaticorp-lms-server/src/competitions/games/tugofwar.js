/**
 * Tug of War (2026-12-01, the user's design), a Group Brain game for Rising Brains · Math. Two teams, up to ten a side,
 * pull one rope with sums. Every sum goes to both teams at the same moment; the first right answer from anyone pulls
 * the rope a step towards that player's team, and the next sum comes. Ten sums, twelve seconds each (2026-12-01, the
 * user: "keep 10 questions and 12 seconds to answer"; it was five, with 25 seconds): the team that pulls more of them
 * wins, and the game stops as soon as the other team can no longer catch up (the flag is over the line). Level after
 * ten (a sum nobody solved in time): sudden-death sums, the next pull wins; still level after three of those, a draw.
 *
 * Teams (2026-12-01, the user's brief): each player picks Red or Blue in the lobby (the room keeps the choice in
 * options.teams, by user id; a team holds half the room). Anyone with no choice is dealt to the smaller team. A team
 * may carry its own name (options.teamNames). Rooms made before this deal by seat: 1st, 3rd… Red, 2nd, 4th… Blue.
 * A wrong answer locks that player out for a moment (no guessing through the numbers). A sum nobody solves in time
 * moves nothing. A team whose players have all left loses.
 *
 * Follows ./contract.js. The room service gives every seat a side of its own, so the outcome lists the winning team's
 * sides together in first place and the losing team's in second (`teams: true` tells the services that a shared first
 * place here is a team's win, not a draw: services/gameService.js oneEach, groupbrain/results.js).
 */
const { GameError, clone } = require('./contract');
const { LEVELS } = require('./quizCore');
const { zoneOf } = require('./zones');

const READY_MS = 4000;
const REVEAL_MS = 2600;
const LOCK_MS = 2000;
const SUMS = 10;
const SUDDEN = 3;
const TEAMS = [{ name: 'Team Red', color: '#ef4444' }, { name: 'Team Blue', color: '#3b82f6' }];
const ANSWER_MS = { easy: 12000, medium: 12000, hard: 12000 };

const int = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

/** One sum, by difficulty: { text, answer } — whole numbers, never negative. */
const makeSum = (rng, level) => {
    const kind = int(rng, 0, level === 'easy' ? 1 : 3);
    if (level === 'easy') {
        if (kind === 0) { const a = int(rng, 4, 20); const b = int(rng, 3, 15); return { text: `${a} + ${b}`, answer: a + b }; }
        const b = int(rng, 2, 12); const a = b + int(rng, 1, 15); return { text: `${a} − ${b}`, answer: a - b };
    }
    if (level === 'hard') {
        if (kind === 0) { const a = int(rng, 12, 25); const b = int(rng, 6, 15); const c = int(rng, 20, 90); return { text: `${a} × ${b} + ${c}`, answer: a * b + c }; }
        if (kind === 1) { const b = int(rng, 6, 15); const q = int(rng, 12, 40); const c = int(rng, 10, 60); return { text: `${b * q} ÷ ${b} − ${Math.min(c, q)}`, answer: q - Math.min(c, q) }; }
        if (kind === 2) { const a = int(rng, 11, 25); return { text: `${a}² − ${a}`, answer: a * a - a }; }
        const p = [10, 20, 25, 40, 50, 75][int(rng, 0, 5)]; const n = int(rng, 4, 30) * 20; return { text: `${p}% of ${n}`, answer: (p * n) / 100 };
    }
    // Rising Brains (Classes 6–10): sums to do in the head in a few seconds.
    if (kind === 0) { const a = int(rng, 25, 99); const b = int(rng, 18, 89); return { text: `${a} + ${b}`, answer: a + b }; }
    if (kind === 1) { const b = int(rng, 14, 60); const a = b + int(rng, 9, 70); return { text: `${a} − ${b}`, answer: a - b }; }
    if (kind === 2) { const a = int(rng, 6, 15); const b = int(rng, 4, 12); return { text: `${a} × ${b}`, answer: a * b }; }
    const b = int(rng, 3, 12); const q = int(rng, 6, 20); return { text: `${b * q} ÷ ${b}`, answer: q };
};

/** Which team each seat plays for: its player's pick (options.teams[userId]) while that team has room, else the smaller team. */
const teamsFor = (seats, options) => {
    const picks = options?.teams || {};
    const cap = Math.max(1, Math.ceil((Number(options?.players) || seats.length || 2) / 2));
    const count = [0, 0];
    const out = seats.map((x) => { const t = picks[String(x.userId)]; if ((t === 0 || t === 1) && count[t] < cap) { count[t] += 1; return t; } return null; });
    return out.map((t) => { if (t !== null) return t; const k = count[0] <= count[1] ? 0 : 1; count[k] += 1; return k; });
};
const clean = (name, fallback) => (String(name || '').replace(/[^\p{L}\p{N} '&!-]/gu, '').trim().slice(0, 18) || fallback);
const namesFor = (options) => TEAMS.map((t, k) => clean(options?.teamNames?.[k], t.name));

const teamOf = (s, seat) => (s.team ? s.team[seat] : seat % 2);
const nameOf = (s, team) => s.teamNames?.[team] || TEAMS[team].name;
const playing = (s) => s.seats.map((_, i) => i).filter((i) => !s.out.includes(i));
const membersOf = (s, team) => playing(s).filter((i) => teamOf(s, i) === team);
/** Sums a team must pull to be past catching. */
const NEED = Math.floor(SUMS / 2) + 1;

const finish = (s, now, winner, reason) => {
    s.status = 'finished';
    s.phase = 'over';
    s.phaseEndsAt = null;
    s.finishedAt = now;
    s.winner = winner;
    const sidesOf = (team) => s.seats.map((x, i) => [x, i]).filter(([, i]) => teamOf(s, i) === team).map(([x]) => x.side);
    s.result = winner === null
        ? { places: [s.seats.map((x) => x.side)], reason }
        : { places: [sidesOf(winner), sidesOf(1 - winner)].filter((g) => g.length), reason };
    s.message = winner === null ? 'A draw — the rope did not move.' : `${nameOf(s, winner)} wins the tug of war!`;
    return s;
};

const to = (s, phase, now, ms) => { s.phase = phase; s.phaseStartedAt = now; s.phaseEndsAt = now + ms; return s; };

const open = (s, index, now, rng) => {
    s.index = index;
    s.current = makeSum(rng, s.difficulty);
    s.solved = null;
    s.locked = s.seats.map(() => 0);
    s.tried = [0, 0];                       // wrong answers from each team on this sum (only that they tried is shown)
    s.triesAtOpen = [...s.mistakes];        // each player's mistakes as the sum opened (the test players pace themselves by it)
    s.message = index >= SUMS ? 'Sudden death — the next pull wins!' : `Sum ${index + 1} of ${SUMS}.`;
    return to(s, 'answer', now, ANSWER_MS[s.difficulty]);
};

/** After a sum: the winner if it is decided, the next sum if not. */
const next = (s, now, rng) => {
    const [a, b] = s.pulls;
    const asked = s.index + 1;
    if (asked < SUMS) {
        if (a >= NEED || b >= NEED) return finish(s, now, a > b ? 0 : 1, `${nameOf(s, a > b ? 0 : 1)} pulled ${Math.max(a, b)} of the ${SUMS} sums`);
        return open(s, asked, now, rng);
    }
    if (a !== b) return finish(s, now, a > b ? 0 : 1, asked > SUMS ? `${nameOf(s, a > b ? 0 : 1)} won the sudden-death sum` : `${nameOf(s, a > b ? 0 : 1)} pulled ${Math.max(a, b)} of the ${SUMS} sums`);
    if (asked >= SUMS + SUDDEN) return finish(s, now, null, 'Level after sudden death — a draw');
    return open(s, asked, now, rng);
};

const engine = {
    id: 'tugofwar',
    label: 'Tug of War',
    emoji: '🪢',
    summary: 'Two teams, one rope: the first right answer to each sum pulls it your way. Ten sums, 12 seconds each.',
    minSeats: 2,
    maxSeats: 20,
    seatsPerSide: { min: 1, max: 1 },
    teams: true,

    create(seats, options, ctx) {
        if (!Array.isArray(seats) || seats.length < engine.minSeats || seats.length > engine.maxSeats) throw new GameError('Tug of War needs 2 to 20 players.');
        const o = options || {};
        const zone = zoneOf(o);
        const level = zone ? { young: 'easy', smart: 'medium', master: 'hard' }[zone] : LEVELS.includes(o.difficulty) ? o.difficulty : 'medium';
        return {
            game: 'tugofwar',
            difficulty: level,
            status: 'active',
            seats: seats.map((x) => ({ name: x.name || 'Player', side: x.side })),
            team: teamsFor(seats, o),
            teamNames: namesFor(o),
            solvedBy: seats.map(() => 0),       // sums each player solved first
            tried: [0, 0],
            rounds: SUMS,
            index: -1,
            current: null,
            solved: null,                       // { seat, team } | { nobody: true } once the sum is closed
            pulls: [0, 0],
            history: [],                        // the team that pulled each sum, or null
            locked: seats.map(() => 0),
            phase: 'ready',
            phaseStartedAt: ctx.now,
            phaseEndsAt: ctx.now + READY_MS,
            scores: seats.map(() => 0),         // 100 for each sum a player solved first
            correct: seats.map(() => 0),        // the sums the player's team pulled (the record's "right answers")
            mistakes: seats.map(() => 0),
            timeMs: seats.map(() => 0),
            out: [],
            winner: null,
            result: null,
            message: 'Get ready — grab the rope!',
            startedAt: ctx.now,
            finishedAt: null
        };
    },

    view(s, seat, ctx) {
        const you = Number.isInteger(seat) && seat >= 0 && seat < s.seats.length ? seat : null;
        const active = s.status === 'active';
        const shown = s.phase === 'answer' || s.phase === 'reveal';
        return {
            game: s.game,
            status: s.status,
            you,
            turn: null,
            deadline: active ? s.phaseEndsAt : null,
            seats: s.seats.map((x, i) => ({ name: x.name, side: x.side, label: nameOf(s, teamOf(s, i)), color: TEAMS[teamOf(s, i)].color, team: teamOf(s, i) })),
            message: s.message,
            outcome: engine.outcome(s),
            difficulty: s.difficulty,
            phase: s.phase,
            serverNow: ctx?.now ?? null,
            phaseStartedAt: s.phaseStartedAt,
            phaseEndsAt: s.phaseEndsAt,
            number: s.index + 1,
            total: SUMS,
            sudden: s.index >= SUMS,
            need: NEED,
            teams: TEAMS.map((t, k) => ({ ...t, name: nameOf(s, k), pulls: s.pulls[k], members: s.seats.map((_, i) => i).filter((i) => teamOf(s, i) === k) })),
            team: you === null ? null : teamOf(s, you),
            pulls: [...s.pulls],
            history: [...s.history],
            sum: shown && s.current ? s.current.text : null,
            // The answer, and who got it, only once the sum is closed.
            answer: s.phase === 'reveal' && s.current ? s.current.answer : null,
            solved: s.phase === 'reveal' ? s.solved : null,
            // Each team's state on this sum, for the other side to see: nothing of what was typed.
            // (`teamStatus`, never `status`: that name is the match's own — 'active' or 'finished' — and a second one
            // here replaced it, so every screen took a running match for a finished one. 2026-12-01.)
            teamStatus: [0, 1].map((k) => (s.phase === 'reveal' && s.solved?.team === k ? 'solved' : (s.tried?.[k] || 0) > 0 ? 'tried' : 'waiting')),
            tried: s.tried ? [...s.tried] : [0, 0],
            stats: s.seats.map((_, i) => ({ solved: s.solvedBy?.[i] || 0, mistakes: s.mistakes[i] || 0, ms: s.timeMs[i] || 0 })),
            startedAt: s.startedAt,
            finishedAt: s.finishedAt,
            answerMs: ANSWER_MS[s.difficulty],
            lockedUntil: you !== null ? s.locked?.[you] || 0 : 0,
            scores: [...s.scores],
            out: [...s.out],
            winner: s.winner,
            canAnswer: active && s.phase === 'answer' && you !== null && !s.out.includes(you)
        };
    },

    act(input, seat, action, ctx) {
        const s = clone(input);
        if (!Number.isInteger(seat) || seat < 0 || seat >= s.seats.length) throw new GameError('You are not playing in this game.');
        if (s.status !== 'active') throw new GameError('The game is over.');
        if (s.out.includes(seat)) throw new GameError('You have left this game.');
        const type = action && action.type;
        if (type === 'resign') {
            s.out.push(seat);
            s.message = `${s.seats[seat].name} left the rope.`;
            const left = [0, 1].map((t) => membersOf(s, t).length);
            if (!left[0] && !left[1]) return finish(s, ctx.now, null, 'Everyone left');
            if (!left[0] || !left[1]) return finish(s, ctx.now, left[0] ? 0 : 1, `${TEAMS[left[0] ? 1 : 0].name} left the game`);
            return s;
        }
        if (type !== 'answer') throw new GameError('That is not something you can do in Tug of War.');
        if (s.phase !== 'answer') throw new GameError('Wait for the next sum.');
        if (ctx.now >= s.phaseEndsAt) throw new GameError('Time is up for this sum.');
        if ((s.locked[seat] || 0) > ctx.now) throw new GameError('Wait a moment before you try again.');
        const value = Number(String(action.value ?? '').trim());
        if (String(action.value ?? '').trim() === '' || !Number.isFinite(value)) throw new GameError('Type a number.');
        if (value !== s.current.answer) {
            s.mistakes[seat] += 1;
            if (s.tried) s.tried[teamOf(s, seat)] += 1;
            s.locked[seat] = ctx.now + LOCK_MS;
            return s;
        }
        const team = teamOf(s, seat);
        s.pulls[team] += 1;
        s.history.push(team);
        s.scores[seat] += 100;
        if (s.solvedBy) s.solvedBy[seat] += 1;
        s.timeMs[seat] += Math.max(0, ctx.now - s.phaseStartedAt);
        s.seats.forEach((_, i) => { if (teamOf(s, i) === team) s.correct[i] += 1; });
        s.solved = { seat, team, name: s.seats[seat].name };
        s.message = `${s.seats[seat].name} pulls for ${nameOf(s, team)}!`;
        return to(s, 'reveal', ctx.now, REVEAL_MS);
    },

    tick(input, ctx) {
        if (input.status !== 'active' || input.phaseEndsAt > ctx.now) return null;
        const s = clone(input);
        if (s.phase === 'ready') return open(s, 0, ctx.now, ctx.rng);
        if (s.phase === 'answer') {
            s.history.push(null);
            s.solved = { nobody: true };
            s.message = 'Nobody solved it in time — the rope stays.';
            return to(s, 'reveal', ctx.now, REVEAL_MS);
        }
        return next(s, ctx.now, ctx.rng);
    },

    deadline(s) {
        return s.status === 'active' ? s.phaseEndsAt : null;
    },

    outcome(s) {
        if (s.status !== 'finished' || !s.result) return null;
        return { places: s.result.places.map((g) => [...g]), reason: s.result.reason };
    }
};

module.exports = engine;
module.exports.makeSum = makeSum;
module.exports.teamsFor = teamsFor;
module.exports.namesFor = namesFor;
