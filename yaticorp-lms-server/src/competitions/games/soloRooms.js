/**
 * Every individual game of the catalogue as a group game (2026-11-26, the user): the games that had no room game of
 * their own, played in a room on their real screens (./soloplay.js). Room game id → the individual game it is
 * (student app career/components/games/catalog.js), its name and its section — the one section it is played in.
 * The student app builds the same list from its catalogue (career/components/games/soloRooms.js);
 * tests/competitions/multiplayer.test.js checks the two agree.
 */
const SOLO_ROOMS = {
    // Young Thinkers
    'solo-colour-match': { solo: 'colour-match', label: 'Colour Match', section: 'young', category: 'memory' },
    'solo-whats-missing': { solo: 'whats-missing', label: 'What\'s Missing?', section: 'young', category: 'memory' },
    'solo-shadow-detective': { solo: 'shadow-detective', label: 'Shadow Match', section: 'young', category: 'memory' },
    'solo-flash-sequence': { solo: 'flash-sequence', label: 'Flash Sequence', section: 'young', category: 'memory' },
    'solo-picture-logic': { solo: 'picture-logic', label: 'Colouring Book', section: 'young', category: 'logic' },
    'solo-odd-one-out': { solo: 'odd-one-out', label: 'Odd One Out', section: 'young', category: 'logic' },
    'solo-shape-builder': { solo: 'shape-builder', label: 'Shape Builder', section: 'young', category: 'logic' },
    'solo-spelling-fix': { solo: 'spelling-fix', label: 'Spelling Fix', section: 'young', category: 'vocab' },
    'solo-sound-alike': { solo: 'sound-alike', label: 'Sound Alike', section: 'young', category: 'vocab' },
    'solo-picture-word-hunt': { solo: 'picture-word-hunt', label: 'Picture Word Hunt', section: 'young', category: 'vocab' },
    'solo-word-balloon-pop': { solo: 'word-balloon-pop', label: 'Word Balloon Pop', section: 'young', category: 'vocab' },
    'solo-speed-sort': { solo: 'speed-sort', label: 'Speed Sort', section: 'young', category: 'math' },
    'solo-fruit-shop': { solo: 'fruit-shop', label: 'Fruit Shop Challenge', section: 'young', category: 'math' },
    'solo-missing-number-race': { solo: 'missing-number-race', label: 'Missing Number Race', section: 'young', category: 'math' },
    'solo-shape-count-dash': { solo: 'shape-count-dash', label: 'Train Builder', section: 'young', category: 'math' },
    // Rising Brains
    'solo-sequence-vault': { solo: 'sequence-vault', label: 'Sequence Vault', section: 'smart', category: 'memory' },
    'solo-grid-navigator': { solo: 'grid-navigator', label: 'Audio Echo', section: 'smart', category: 'memory' },
    'solo-focus-filter': { solo: 'focus-filter', label: 'Focus Filter', section: 'smart', category: 'memory' },
    'solo-sudoku-challenge': { solo: 'sudoku-challenge', label: 'Sudoku Challenge', section: 'smart', category: 'logic' },
    'solo-constraint-grid': { solo: 'constraint-grid', label: 'Pipe Flow', section: 'smart', category: 'logic' },
    'solo-clue-chain': { solo: 'clue-chain', label: 'Crown Garden', section: 'smart', category: 'logic' },
    'solo-sentence-gap': { solo: 'sentence-gap', label: 'Sentence Gap', section: 'smart', category: 'vocab' },
    'solo-tense-pick': { solo: 'tense-pick', label: 'Tense Pick', section: 'smart', category: 'vocab' },
    'solo-context-detective': { solo: 'context-detective', label: 'Context Detective', section: 'smart', category: 'vocab' },
    'solo-word-association-grid': { solo: 'word-association-grid', label: 'Word Association Grid', section: 'smart', category: 'vocab' },
    'solo-word-ladder': { solo: 'word-ladder', label: 'Word Ladder', section: 'smart', category: 'vocab' },
    'solo-equation-rush': { solo: 'equation-rush', label: 'Equation Rush', section: 'smart', category: 'math' },
    'solo-number-pattern-lab': { solo: 'number-pattern-lab', label: 'Number Maze', section: 'smart', category: 'math' },
    'solo-data-dash': { solo: 'data-dash', label: 'Data Dash', section: 'smart', category: 'math' },
    'solo-mental-math-circuit': { solo: 'mental-math-circuit', label: 'Mental Math Circuit', section: 'smart', category: 'math' },
    // Master Minds
    'solo-departure-board': { solo: 'departure-board', label: 'Departure Board', section: 'master', category: 'memory' },
    'solo-rule-switch': { solo: 'rule-switch', label: 'Rule Switch', section: 'master', category: 'memory' },
    'solo-interference-recall': { solo: 'interference-recall', label: 'Interference Recall', section: 'master', category: 'memory' },
    'solo-jigsaw': { solo: 'jigsaw', label: 'Jigsaw', section: 'master', category: 'logic' },
    'solo-arrow-escape': { solo: 'arrow-escape', label: 'Arrow Escape', section: 'master', category: 'logic' },
    'solo-synonym-match': { solo: 'synonym-match', label: 'Synonyms & Antonyms', section: 'master', category: 'vocab' },
    'solo-idiom-sense': { solo: 'idiom-sense', label: 'Idiom Sense', section: 'master', category: 'vocab' },
    'solo-word-search': { solo: 'word-search', label: 'Word Search', section: 'master', category: 'vocab' },
    'solo-word-relation-matrix': { solo: 'word-relation-matrix', label: 'Word Relation Matrix', section: 'master', category: 'vocab' },
    'solo-wordcraft': { solo: 'wordcraft', label: 'WORDCRAFT', section: 'master', category: 'vocab' },
    'solo-percent-snap': { solo: 'percent-snap', label: 'Percent Snap', section: 'master', category: 'math' },
    'solo-running-total-pro': { solo: 'running-total-pro', label: 'Running Total Pro', section: 'master', category: 'math' },
    'solo-data-chart-quiz': { solo: 'data-chart-quiz', label: 'Data Chart Quiz', section: 'master', category: 'math' },
    'solo-speed-distance': { solo: 'speed-distance', label: 'Speed, Time & Distance', section: 'master', category: 'math' }
};

// Removed from group games (2026-12-04, the user): no new rooms, but a room already made still loads and its results read.
const RETIRED_SOLO = {
    'solo-treasure-path': { solo: 'treasure-path', label: 'Treasure Path', section: 'young', category: 'logic' },
    'solo-reverse-recall': { solo: 'reverse-recall', label: 'Reverse Recall', section: 'master', category: 'memory' }
};

module.exports = { SOLO_ROOMS, RETIRED_SOLO, SOLO_PLAY: Object.keys(SOLO_ROOMS) };
