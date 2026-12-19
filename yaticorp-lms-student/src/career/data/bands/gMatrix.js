/**
 * Word Relation Matrix (Master Minds, Classes 11–12) — pure, seeded grids.
 *
 * A theme is a table: every column is a category (Maker | Tool | Product) and every row one instance of the
 * relation that links them (potter : wheel : vase). A grid deals some rows and blanks some cells; the pool holds
 * exactly the missing words, plus (at higher difficulty) decoys taken from rows of the same theme that are not on
 * the grid. Unique by construction: every word appears once in its theme, every row keeps at least one given cell
 * (themes whose first column is the key, like Word | Synonym | Antonym, always keep that one), so each blank has
 * exactly one word in the pool that fits both its row and its column.
 */
import { intBetween, sample, shuffle } from '../seeded.js';

export const THEMES = [
  // Tier 0 (2026-12-18, the user: "in starting levels give easy relation"): everyday relations, for the first levels.
  {
    id: 'homes', title: 'Animal · Home · Sound', cols: ['Animal', 'Home', 'Sound'], tier: 0,
    rows: [
      ['dog', 'kennel', 'bark'], ['bird', 'nest', 'chirp'], ['horse', 'stable', 'neigh'], ['lion', 'den', 'roar'],
      ['bee', 'hive', 'buzz'], ['cow', 'shed', 'moo'], ['pig', 'sty', 'grunt'], ['hen', 'coop', 'cluck']
    ]
  },
  {
    id: 'workplaces', title: 'Person · Workplace · Works with', cols: ['Person', 'Workplace', 'Works with'], tier: 0,
    rows: [
      ['doctor', 'hospital', 'patients'], ['teacher', 'school', 'students'], ['chef', 'kitchen', 'food'], ['farmer', 'farm', 'crops'],
      ['pilot', 'cockpit', 'aircraft'], ['librarian', 'library', 'books'], ['judge', 'court', 'cases'], ['mechanic', 'garage', 'engines']
    ]
  },
  {
    id: 'verbs', title: 'Verb · Past · Past participle', cols: ['Verb', 'Past', 'Past participle'], tier: 0,
    rows: [
      ['go', 'went', 'gone'], ['eat', 'ate', 'eaten'], ['see', 'saw', 'seen'], ['write', 'wrote', 'written'],
      ['take', 'took', 'taken'], ['speak', 'spoke', 'spoken'], ['give', 'gave', 'given'], ['break', 'broke', 'broken']
    ]
  },
  {
    id: 'sports', title: 'Sport · Played at · Played with', cols: ['Sport', 'Played at', 'Played with'], tier: 0,
    rows: [
      ['cricket', 'pitch', 'bat'], ['tennis', 'court', 'racket'], ['golf', 'course', 'club'], ['boxing', 'ring', 'gloves'],
      ['swimming', 'pool', 'goggles'], ['archery', 'range', 'bow'], ['ice hockey', 'rink', 'puck'], ['chess', 'board', 'pieces']
    ]
  },
  // India (2026-12-18, the user: "ask India related also"): states from the first levels, monuments and festivals after.
  {
    id: 'indiaStates', title: 'Indian state · Capital · Language', cols: ['State', 'Capital', 'Language'], tier: 0,
    rows: [
      ['Karnataka', 'Bengaluru', 'Kannada'], ['Tamil Nadu', 'Chennai', 'Tamil'], ['Kerala', 'Thiruvananthapuram', 'Malayalam'],
      ['Maharashtra', 'Mumbai', 'Marathi'], ['West Bengal', 'Kolkata', 'Bengali'], ['Gujarat', 'Gandhinagar', 'Gujarati'],
      ['Punjab', 'Chandigarh', 'Punjabi'], ['Odisha', 'Bhubaneswar', 'Odia'], ['Andhra Pradesh', 'Amaravati', 'Telugu'],
      ['Assam', 'Dispur', 'Assamese']
    ]
  },
  {
    id: 'indiaMonuments', title: 'Monument · City · State', cols: ['Monument', 'City', 'State'], tier: 1,
    rows: [
      ['Taj Mahal', 'Agra', 'Uttar Pradesh'], ['Charminar', 'Hyderabad', 'Telangana'], ['Hawa Mahal', 'Jaipur', 'Rajasthan'],
      ['Golden Temple', 'Amritsar', 'Punjab'], ['Gateway of India', 'Mumbai', 'Maharashtra'], ['Victoria Memorial', 'Kolkata', 'West Bengal'],
      ['Mysore Palace', 'Mysuru', 'Karnataka'], ['Sun Temple', 'Konark', 'Odisha'], ['Meenakshi Temple', 'Madurai', 'Tamil Nadu']
    ]
  },
  {
    id: 'indiaFestivals', title: 'Festival · State · Known for', cols: ['Festival', 'State', 'Known for'], tier: 1,
    rows: [
      ['Onam', 'Kerala', 'boat races'], ['Pongal', 'Tamil Nadu', 'sweet rice'], ['Durga Puja', 'West Bengal', 'pandals'],
      ['Bihu', 'Assam', 'Bihu dance'], ['Baisakhi', 'Punjab', 'bhangra'], ['Navratri', 'Gujarat', 'garba'],
      ['Ganesh Chaturthi', 'Maharashtra', 'modak'], ['Pushkar Fair', 'Rajasthan', 'camels']
    ]
  },
  {
    id: 'craft', title: 'Maker · Tool · Work', cols: ['Maker', 'Tool', 'Work'], tier: 1,
    rows: [
      ['potter', 'wheel', 'vase'], ['blacksmith', 'anvil', 'horseshoe'], ['tailor', 'needle', 'suit'], ['baker', 'oven', 'bread'],
      ['sculptor', 'chisel', 'statue'], ['weaver', 'loom', 'tapestry'], ['photographer', 'camera', 'photograph'], ['painter', 'brush', 'mural']
    ]
  },
  {
    id: 'nations', title: 'Country · Capital · Currency', cols: ['Country', 'Capital', 'Currency'], tier: 1,
    rows: [
      ['Japan', 'Tokyo', 'yen'], ['India', 'New Delhi', 'rupee'], ['Russia', 'Moscow', 'rouble'], ['China', 'Beijing', 'yuan'],
      ['Thailand', 'Bangkok', 'baht'], ['United States', 'Washington, D.C.', 'dollar'], ['France', 'Paris', 'euro'], ['Bangladesh', 'Dhaka', 'taka'],
      ['United Kingdom', 'London', 'pound']
    ]
  },
  {
    id: 'animals', title: 'Animal · Young · Group', cols: ['Animal', 'Young', 'Group'], tier: 1,
    rows: [
      ['lion', 'cub', 'pride'], ['goose', 'gosling', 'gaggle'], ['sheep', 'lamb', 'flock'], ['kangaroo', 'joey', 'troop'],
      ['fish', 'fry', 'school'], ['wolf', 'pup', 'pack'], ['horse', 'foal', 'herd'], ['bee', 'larva', 'swarm']
    ]
  },
  {
    id: 'degrees', title: 'Positive · Comparative · Superlative', cols: ['Positive', 'Comparative', 'Superlative'], tier: 1,
    rows: [['good', 'better', 'best'], ['bad', 'worse', 'worst'], ['little', 'less', 'least'], ['many', 'more', 'most'], ['far', 'farther', 'farthest'], ['late', 'later', 'latest']]
  },
  {
    id: 'fields', title: 'Field · Studies · Expert', cols: ['Field', 'Studies', 'Expert'], tier: 2,
    rows: [
      ['ornithology', 'birds', 'ornithologist'], ['entomology', 'insects', 'entomologist'], ['seismology', 'earthquakes', 'seismologist'],
      ['botany', 'plants', 'botanist'], ['cardiology', 'the heart', 'cardiologist'], ['etymology', 'word origins', 'etymologist'],
      ['astronomy', 'stars and planets', 'astronomer'], ['geology', 'rocks', 'geologist'], ['meteorology', 'weather', 'meteorologist'],
      ['numismatics', 'coins', 'numismatist']
    ]
  },
  {
    id: 'instruments', title: 'Instrument · Measures · SI unit', cols: ['Instrument', 'Measures', 'Unit'], tier: 2,
    rows: [
      ['thermometer', 'temperature', 'kelvin'], ['barometer', 'air pressure', 'pascal'], ['odometer', 'distance travelled', 'metre'],
      ['ammeter', 'electric current', 'ampere'], ['voltmeter', 'voltage', 'volt'], ['balance', 'mass', 'kilogram'],
      ['stopwatch', 'time', 'second'], ['light meter', 'illuminance', 'lux']
    ]
  },
  {
    id: 'families', title: 'Noun · Verb · Adjective', cols: ['Noun', 'Verb', 'Adjective'], tier: 3,
    rows: [
      ['decision', 'decide', 'decisive'], ['analysis', 'analyse', 'analytical'], ['emphasis', 'emphasise', 'emphatic'],
      ['persuasion', 'persuade', 'persuasive'], ['clarity', 'clarify', 'clear'], ['strength', 'strengthen', 'strong'],
      ['destruction', 'destroy', 'destructive'], ['simplicity', 'simplify', 'simple'], ['prediction', 'predict', 'predictable'],
      ['competition', 'compete', 'competitive']
    ]
  },
  {
    id: 'meanings', title: 'Word · Synonym · Antonym', cols: ['Word', 'Synonym', 'Antonym'], tier: 3, anchor: 0,
    rows: [
      ['abundant', 'plentiful', 'scarce'], ['candid', 'frank', 'evasive'], ['diligent', 'industrious', 'lazy'],
      ['transient', 'fleeting', 'permanent'], ['benevolent', 'charitable', 'malevolent'], ['frugal', 'thrifty', 'extravagant'],
      ['timid', 'shy', 'bold'], ['ancient', 'archaic', 'modern'], ['humble', 'modest', 'arrogant'], ['brief', 'concise', 'lengthy']
    ]
  }
];

const clampN = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const ramp = (from, to, levelNo) => Math.round(from + (to - from) * clampN((levelNo - 1) / 29, 0, 1));

/** difficulty: rows 3 / 4 / 5, more blanks, decoys from difficulty 2; themes from the tiers allowed. */
/**
 * `level`: the game's own level, 1 upward (2026-12-18, the user: the first levels were too difficult — Master Minds
 * begin at difficulty 2). When given, the first ten levels are a gentle start whatever the difficulty: three rows,
 * no decoys, everyday relations (tier 0) for 1–5, tiers 0–1 for 6–10; 11–20 stay off the specialist tiers.
 */
export const matrixConfig = (ageBand, difficulty = 1, levelNo = 1, level = null) => {
  const d = clampN(difficulty || 1, 1, 3);
  const band = ageBand === 'advanced' || !ageBand ? 'advanced' : 'gentle';
  if (level && level <= 5) return { band, difficulty: d, grids: 2, rows: 3, blanks: 3, decoys: 0, tiers: [0] };
  if (level && level <= 10) return { band, difficulty: d, grids: 2, rows: 3, blanks: 4, decoys: 0, tiers: [0, 1] };
  if (level && level <= 20) return { band, difficulty: d, grids: 2, rows: 4, blanks: 5, decoys: d === 1 ? 0 : 1, tiers: [0, 1] };
  const rows = 2 + d;
  const blanks = d === 1 ? ramp(3, 4, levelNo) : d === 2 ? ramp(5, 6, levelNo) : ramp(7, 9, levelNo);
  return {
    band,
    difficulty: d,
    grids: levelNo >= 20 ? 3 : 2,
    rows,
    blanks,
    decoys: d === 1 ? 0 : d === 2 ? ramp(1, 2, levelNo) : ramp(2, 3, levelNo),
    tiers: d === 1 ? [1] : d === 2 ? [1, 2] : [2, 3]
  };
};

/**
 * A grid: { theme, rows: [[word…]], blanks: [[r, c]…], pool: [words, shuffled], decoys: [words] }.
 * Each row keeps ≥ 1 given cell (the anchor column when the theme has one).
 */
export const makeMatrixGrid = (rng, config, theme) => {
  const rows = sample(rng, theme.rows, config.rows);
  const cols = theme.cols.length;
  const open = [];
  rows.forEach((_, r) => {
    for (let c = 0; c < cols; c++) if (c !== theme.anchor) open.push([r, c]);
  });
  const perRow = rows.map(() => 0);
  const maxPerRow = cols - 1;
  const blanks = [];
  // Every row first gets one blank (so all rows matter), then the rest at random.
  for (const [r, c] of shuffle(rng, open)) {
    if (blanks.length >= config.blanks) break;
    if (perRow[r] === 0) { blanks.push([r, c]); perRow[r] += 1; }
  }
  for (const [r, c] of shuffle(rng, open)) {
    if (blanks.length >= config.blanks) break;
    if (blanks.some(([br, bc]) => br === r && bc === c) || perRow[r] >= maxPerRow) continue;
    blanks.push([r, c]);
    perRow[r] += 1;
  }
  blanks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const blankCols = [...new Set(blanks.map(([, c]) => c))];
  const spare = theme.rows.filter((row) => !rows.includes(row));
  const decoys = [];
  for (const row of shuffle(rng, spare)) {
    if (decoys.length >= config.decoys) break;
    decoys.push(row[blankCols[intBetween(rng, 0, blankCols.length - 1)]]);
  }
  const pool = shuffle(rng, [...blanks.map(([r, c]) => rows[r][c]), ...decoys]);
  return { theme, rows, blanks, pool, decoys };
};

export const makeMatrixLevel = (rng, config) => {
  const themes = sample(rng, THEMES.filter((t) => config.tiers.includes(t.tier) && t.rows.length >= config.rows + config.decoys), config.grids);
  return themes.map((theme) => makeMatrixGrid(rng, config, theme));
};

/** Does `word` belong in blank [r, c]? */
export const fitsCell = (grid, r, c, word) => grid.rows[r][c] === word;

/** Every assignment of pool words to blanks that satisfies all rows and columns (for tests: must be exactly one). */
export const countSolutions = (grid) => {
  let n = 0;
  const used = new Array(grid.pool.length).fill(false);
  const go = (i) => {
    if (i === grid.blanks.length) { n += 1; return; }
    const [r, c] = grid.blanks[i];
    for (let k = 0; k < grid.pool.length; k++) {
      if (used[k] || !fitsCell(grid, r, c, grid.pool[k])) continue;
      used[k] = true;
      go(i + 1);
      used[k] = false;
    }
  };
  go(0);
  return n;
};
