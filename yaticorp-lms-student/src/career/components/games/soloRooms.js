/**
 * Every individual game as a group game (2026-11-26, the user): the catalogue games that had no room game of their
 * own, played in a room on their real screens (competitions/games/SoloPlayTable.jsx; server
 * competitions/games/soloplay.js). One room game per catalogue game — `solo-<its id>` — played in that game's own
 * section. Chess, Chess Master and The Final Vault already are room games (chess, finalvault), and the games in
 * ./multiplayer.js have a room game of their own. Data only (the server's tests read this file): the server keeps
 * the same list (competitions/games/soloRooms.js) and tests/competitions/multiplayer.test.js checks the two agree.
 */
import { CATALOG } from './catalog.js';
import { MULTIPLAYER } from './multiplayer.js';

const OWN_ROOM = ['chess-challenge', 'chess-master', 'final-vault'];
// Not group games at all (2026-12-04, the user): played on their own only.
const NO_ROOM = ['reverse-recall', 'treasure-path'];
const EMOJI = { memory: '🧠', logic: '🧩', vocab: '🔤', math: '🔢' };

/** What each game asks, in a line (its card's words on the Games page). */
const BLURBS = {
    'colour-match': 'Tap the ink colour, not the word.',
    'whats-missing': 'Look, remember, and spot what disappeared.',
    'light-up-garden': 'Light-Up Garden',
    'shadow-detective': 'Whose shadow is it? Spot the shape and tap the match.',
    'flash-sequence': 'Flash Sequence',
    'picture-logic': 'Remember the scene, then colour it in.',
    'treasure-path': 'Plan a path with arrow cards and reach the treasure.',
    'odd-one-out': 'Which one does not belong — and why?',
    'shape-builder': 'Fit shape pieces to fill the silhouette.',
    'pattern-path': 'Pattern Path',
    'mini-maze-mission': 'Steer the bunny through the maze to the carrot.',
    'spelling-fix': 'One of these four is spelled correctly.',
    'sound-alike': 'Their, there or they’re? Only one fits.',
    'picture-word-hunt': 'Picture Word Hunt',
    'rhyme-detective': 'Tap every word that rhymes — or spot the one that does not.',
    'letter-builder': 'Letter Builder',
    'word-balloon-pop': 'Pop the balloon with the right word before it floats away.',
    'speed-sort': 'Tap the numbers from smallest to largest.',
    'number-hop': 'Hop the frog to the right number pad.',
    'fruit-shop': 'Fill the basket, add up the bill and give the change.',
    'count-and-catch': 'Work out the sum, then catch that many in your basket.',
    'missing-number-race': 'Fill the missing numbers in the train to win the race.',
    'shape-count-dash': 'Build trains that add up to the station number!',
    'sequence-vault': 'Remember the door codes — and keep up as the rules change them.',
    'grid-navigator': 'Listening missions: count, catch and remember.',
    'focus-filter': 'Ignore the distractors: middle arrows and hidden targets.',
    'dual-image-recall': 'Two scenes from memory: what changed, and what they shared.',
    'sudoku-challenge': 'Fill the grid so no number repeats in a row, column or box.',
    'tower-strategy': 'Sort the rings: one colour on each peg.',
    'constraint-grid': 'Turn the pipes and water the plant!',
    'clue-chain': 'One crown in every row, column and garden — no touching!',
    'sentence-gap': 'Choose the word that fits the sentence.',
    'tense-pick': 'Go, went, gone — pick the right past tense.',
    'analogy-master': 'Analogy Master',
    'context-detective': 'Context Detective',
    'word-association-grid': 'Word Association Grid',
    'word-ladder': 'Change one letter at a time to reach the goal word!',
    'equation-rush': 'Equation Rush',
    'number-pattern-lab': 'Find the path that keeps the rule!',
    'ratio-relay': 'Ratio problems in a relay — each answer runs the next leg.',
    'data-dash': 'Read charts and tables, then total, compare and average.',
    'mental-math-circuit': 'Switch the circuit so the number arrives on target.',
    'reverse-recall': 'Memorise a number, then type it backwards.',
    'departure-board': 'Memorise the flights — then keep up with the changes.',
    'rule-switch': 'Rule Switch',
    'interference-recall': 'Hold one word list while a look-alike list tries to overwrite it.',
    'network-logic': 'Shortest routes, tours and spanning trees on weighted networks.',
    'jigsaw': 'Remember the picture, then put the pieces back.',
    'arrow-escape': 'Slide the arrows off the board — in the right order.',
    'synonym-match': 'Same meaning, then the opposite — in turn.',
    'idiom-sense': 'What does the phrase really mean?',
    'word-search': 'Find themed words hidden in the letter grid.',
    'word-relation-matrix': 'Complete a grid where every row and column relation holds.',
    'wordcraft': 'Vocabulary & communication: twisters, pitches, stories, captions and more.',
    'percent-snap': 'Percentages, in your head, against the clock.',
    'running-total-pro': 'Keep the running total — with bigger numbers and two totals at once.',
    'data-chart-quiz': 'Read real-world charts — sales, population, money — and answer fast.',
    'speed-distance': 'Drag along the timeline: how far, when, and where they meet.'
};

/** [{ id: 'solo-number-hop', solo: 'number-hop', label, section, category, emoji, blurb }] in the catalogue's order. */
export const SOLO_ROOMS = Object.freeze(CATALOG.filter((g) => !MULTIPLAYER[g.id] && !OWN_ROOM.includes(g.id) && !NO_ROOM.includes(g.id)).map((g) => Object.freeze({
    id: `solo-${g.id}`, solo: g.id, label: g.title, section: g.section, category: g.category, emoji: EMOJI[g.category] || '🎮', blurb: BLURBS[g.id] || ''
})));
const BY_ROOM = Object.fromEntries(SOLO_ROOMS.map((r) => [r.id, r]));
/** The room game's entry (null: not one of these). */
export const soloRoom = (roomGame) => BY_ROOM[roomGame] || null;

/** The age band everyone in a section's room plays at, and the game's difficulty there (levels.js bounded). */
export const ROOM_BAND = { young: 'developing', smart: 'intermediate', master: 'advanced' };
// Each band's own starting difficulty (zones.js BANDS minDifficulty), so a room is as playable as the game is solo.
export const ROOM_DIFFICULTY = { young: 1, smart: 1, master: 2 };
