/*
 * Each game's card picture, as the games hub shows it (moved out of pages/dashboard/Games.jsx 2026-11-21 so the
 * win screen's "Dive into more games" uses the same original card art). null: the game draws its GameThumb.
 */
// The three games added 2026-11-12 have drawn (SVG) pictures; the rest are photographs.
const SOLO_SVG = new Set(['picture-logic', 'number-forge', 'logic-detective', 'algorithm-builder', 'probability-lab', 'treasure-path', 'shadow-detective']);
// Games with a picture in public/games/solo; the rest (the 84 games' new ones, 2026-11-14) draw their GameThumb.
const SOLO_PICTURE = new Set(['antonym-match', 'binary-blitz', 'clock-read', 'code-breaker', 'colour-match', 'deduction', 'dot-count', 'fraction-match', 'grid-recall', 'idiom-sense', 'last-stone', 'lights-out', 'match-back', 'math-sprint', 'memory-match', 'mini-sudoku', 'missing-operator', 'next-in-sequence', 'number-bonds', 'number-recall', 'odd-one-out', 'percent-snap', 'quick-compare', 'reverse-recall', 'rounding-rush', 'running-total', 'scale-balance', 'seen-before', 'sentence-gap', 'sequence-recall', 'shape-matrix', 'sound-alike', 'speed-sort', 'spelling-fix', 'spin-match', 'spot-the-change', 'synonym-match', 'tense-pick', 'tic-tac-toe', 'typing-sprint', 'word-roots', 'word-scramble', ...SOLO_SVG]);
// The Young Thinkers pictures cut from the section's design (public/games/young).
const YOUNG_PICTURE = new Set(['memory-match', 'colour-match', 'animal-pair-safari', 'whats-missing', 'light-up-garden', 'shadow-detective', 'flash-sequence',
  // Logic & Deduction (2026-12-18, the user's design): cut from it, 800 × 500.
  'tic-tac-toe', 'picture-logic', 'treasure-path', 'odd-one-out', 'shape-builder',
  // Vocabulary, likewise.
  'picture-word-hunt', 'word-balloon-pop',
  'fruit-shop', 'missing-number-race']);
// Rising Brains (2026-11-16, the user's design): the Memory & Focus pictures cut from it (public/games/smart).
const SMART_PICTURE = new Set(['sequence-recall', 'number-recall', 'focus-filter', 'dual-image-recall',
  // 2026-12-18 (the user's design): cut from it, 800 × 500; Focus Filter's picture replaced by the design's too.
  'grid-navigator', 'constraint-grid', 'clue-chain', 'word-association-grid', 'word-ladder',
  'running-total', 'equation-rush', 'mental-math-circuit', 'math-runner']);
const SMART_SVG = new Set(['math-runner']); // Math Runner 3D's drawn poster (2026-12-18)
// Master Minds (2026-11-16): its Memory & Focus pictures (public/games/master); otherwise styled exactly as Rising Brains.
const MASTER_PICTURE = new Set(['grid-recall', 'reverse-recall', 'departure-board', 'rule-switch', 'interference-recall',
  // Logic & Deduction (2026-12-17, the user's design): cut from it, 800 × 500.
  'chess-master', 'final-vault', 'jigsaw', 'arrow-escape',
  // Vocabulary (2026-12-17, the user's design), likewise.
  'word-search', 'word-relation-matrix', 'word-wheel-trek']);
const MASTER_SVG = new Set([]); // Departure Board was an SVG poster (2026-11-16); a picture cut from the user's design since 2026-12-18
// Sudoku Challenge wears Mini Sudoku's picture (2026-11-16, the user: Mini Sudoku removed from Rising Brains).
const ART_ALIAS = { 'sudoku-challenge': 'mini-sudoku' };
export const soloArt = (game) => {
  const id = ART_ALIAS[game] || game;
  return SOLO_PICTURE.has(id) ? `/games/solo/${id}.${SOLO_SVG.has(id) ? 'svg' : 'jpg'}` : null;
};

/** The picture on a game's card in a section (young / smart / master), falling back to its solo picture. */
export const cardArt = (id, section) =>
  section === 'young' && YOUNG_PICTURE.has(id) ? `/games/young/${id}.jpg`
    // Rising Brains' Chess wears Chess Master's picture from Master Minds (2026-12-18, the user).
    : section === 'smart' && id === 'chess-challenge' ? '/games/master/chess-master.jpg'
    : section === 'smart' && SMART_PICTURE.has(id) ? `/games/smart/${id}.${SMART_SVG.has(id) ? 'svg' : 'jpg'}`
      : section === 'master' && MASTER_PICTURE.has(id) ? `/games/master/${id}.${MASTER_SVG.has(id) ? 'svg' : 'jpg'}`
        : soloArt(id);
