/* eslint-disable react-refresh/only-export-components -- small local helpers; this file exports only DEMOS data */
/**
 * Game-specific demos for group masterC (2026-11-26): the nine Master Minds games that had no demo of their own and
 * all showed the same generic quiz scene — Jigsaw, Arrow Escape, The Final Vault, Word Search, Speak Up,
 * Running Total Pro, Data Chart Quiz and Speed, Time & Distance. Each is a small copy of that game's own screen and a
 * pure function of (frame, example). See GameDemo.jsx for the contract.
 */

// ---- Shared helpers (pure) ----------------------------------------------------------------------------------------
const REST = [92, 92, false];
/** Absolute placement in % of the 4:3 demo box. */
const box = (x, y, w, h) => ({ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%` });
const range = (n) => [...Array(n).keys()];
const eyebrow = 'text-[10px] font-black tracking-[0.14em] uppercase';

// ---- Jigsaw: the picture shows, hides, then each piece is dragged from the tray to its place ---------------------
const JIG_SKY = [['#bae6fd', '#fde047', '#16a34a', '#0ea5e9'], ['#fed7aa', '#f97316', '#7c3aed', '#be185d'], ['#1e1b4b', '#e2e8f0', '#0f766e', '#1d4ed8']];
/** A 90 × 90 picture (flat fills only, so it can be drawn many times): sky, sun, two hills, water. */
const jigScene = (ex) => {
  const [sky, sun, hill, water] = JIG_SKY[ex];
  return (
    <>
      <rect width="90" height="90" fill={sky} />
      <circle cx="66" cy="22" r="11" fill={sun} />
      <path d="M0 62 L24 30 L46 62 Z" fill={hill} />
      <path d="M30 62 L58 38 L90 62 Z" fill={hill} opacity="0.75" />
      <rect y="62" width="90" height="28" fill={water} />
      <path d="M8 74 h18 M40 80 h22 M62 70 h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </>
  );
};
const JIG_ORDER = [[4, 0, 8], [2, 6, 4], [7, 1, 3]]; // the three pieces the hand places
const JIG_TRAY = [[6, 4, 1, 8, 3, 0, 7, 2, 5], [4, 0, 6, 8, 2, 5, 1, 7, 3], [3, 8, 1, 5, 7, 0, 4, 2, 6]];
const JB = { top: 13, size: 58 }; // the board: % of the box height; its width is size × 0.75
const jigSlot = (id) => { const w = JB.size * 0.75; const l = (100 - w) / 2; return [l + ((id % 3) + 0.5) * (w / 3), JB.top + (Math.floor(id / 3) + 0.5) * (JB.size / 3)]; };
const jigTray = (k) => [9.5 + k * 10.1, 88];
function jigsaw(f, ex) {
  const order = JIG_ORDER[ex];
  const done = f >= 8;
  const showing = f === 0 || done;
  const placed = done ? range(9) : order.slice(0, Math.max(0, Math.floor((f - 1) / 2)));
  const held = f >= 2 && f <= 7 && f % 2 === 0 ? order[(f - 2) / 2] : null; // picked up this frame, dropped the next
  const tray = JIG_TRAY[ex].filter((id) => !placed.includes(id));
  const w = JB.size * 0.75;
  const piece = (id) => <svg viewBox={`${(id % 3) * 30} ${Math.floor(id / 3) * 30} 30 30`} className="block h-full w-full" aria-hidden>{jigScene(ex)}</svg>;
  const dropped = f >= 3 && f <= 7 && f % 2 === 1 ? order[(f - 3) / 2] : null;
  return {
    body: (
      <div className="absolute inset-0 bg-gradient-to-b from-violet-100 to-fuchsia-50">
        <span className="absolute top-1.5 right-1.5 rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-black text-white">See picture (2)</span>
        <div className="absolute overflow-hidden rounded-md bg-white ring-2 ring-violet-200" style={box((100 - w) / 2, JB.top, w, JB.size)}>
          {showing ? <svg viewBox="0 0 90 90" className="block h-full w-full" aria-hidden>{jigScene(ex)}</svg> : (
            <div className="grid h-full grid-cols-3 grid-rows-3">
              {range(9).map((id) => (
                <div key={id} className={`border border-violet-100 transition-opacity duration-300 ${dropped === id ? 'ring-2 ring-emerald-400 ring-inset' : ''}`}>{placed.includes(id) ? piece(id) : null}</div>
              ))}
            </div>
          )}
        </div>
        <p className="absolute inset-x-0 text-center text-[11px] font-black text-violet-700" style={{ top: '73%' }}>{showing ? (done ? 'Picture complete!' : 'Remember the picture…') : 'Drag a piece to its place'}</p>
        {!showing && tray.map((id) => {
          const k = JIG_TRAY[ex].indexOf(id);
          return <div key={id} className={`absolute overflow-hidden rounded-sm shadow ${held === id ? 'ring-2 ring-amber-400' : 'ring-1 ring-white'}`} style={box(jigTray(k)[0] - 4.4, 82, 8.8, 11.7)}>{piece(id)}</div>;
        })}
      </div>
    ),
    hand: held !== null ? [...jigTray(JIG_TRAY[ex].indexOf(held)), true] : dropped !== null ? [...jigSlot(dropped), false] : REST,
    step: f < 2 ? 0 : f < 8 ? 1 : 2,
    phase: f === 0 ? 'Remember the picture' : f === 1 ? 'It hides' : f < 8 ? 'Drag each piece home' : 'Picture complete!'
  };
}

// ---- Arrow Escape: tap an arrow with a clear way out; a blocked one turns red and costs a life ------------------
const AE_ARROWS = {
  a: { pts: [[5, 1.6], [5, 3.6]], dir: 'D' },
  d: { pts: [[6.6, 4.9], [6.6, 2]], dir: 'U' },
  b: { pts: [[1, 2.6], [3.6, 2.6]], dir: 'R' },
  c: { pts: [[1, 5], [3, 5], [3, 3.7]], dir: 'U' }
};
const AE_SCRIPT = [['a', 'd', 'b', 'c', null], ['b', 'a', 'd', 'b', 'c'], ['a', 'd', 'b', 'c', null]];
const AE_FREE = { a: [], d: [], b: ['a', 'd'], c: ['b'] }; // what must leave first
const AE_GO = { U: [0, -7], D: [0, 7], L: [-9, 0], R: [9, 0] };
const AE_HEAD = { U: 'M0 -0.42 L0.26 0 L-0.26 0 Z', D: 'M0 0.42 L0.26 0 L-0.26 0 Z', L: 'M-0.42 0 L0 0.26 L0 -0.26 Z', R: 'M0.42 0 L0 0.26 L0 -0.26 Z' };
const AE_FLIP = { L: 'R', R: 'L', U: 'U', D: 'D' };
function arrowEscape(f, ex) {
  const mirror = ex === 2;
  const script = AE_SCRIPT[ex];
  const gone = new Set();
  let lives = 3; let blockedNow = null;
  for (let k = 0; k < Math.min(f, script.length); k += 1) {
    const id = script[k];
    if (!id) continue;
    const ok = AE_FREE[id].every((x) => gone.has(x));
    if (ok) gone.add(id); else { lives -= 1; if (k === f - 1) blockedNow = id; }
  }
  const tapping = f >= 1 && f <= script.length ? script[f - 1] : null;
  const shape = (id) => {
    const a = AE_ARROWS[id];
    const pts = a.pts.map(([x, y]) => [mirror ? 8 - x : x, y]);
    return { pts, dir: mirror ? AE_FLIP[a.dir] : a.dir };
  };
  const mid = (id) => { const { pts } = shape(id); const m = pts[Math.floor((pts.length - 1) / 2)]; const n = pts[Math.floor((pts.length - 1) / 2) + 1]; return [((m[0] + n[0]) / 2 / 8) * 100, ((m[1] + n[1]) / 2 / 6) * 100]; };
  const cleared = gone.size === 4;
  return {
    body: (
      <div className="absolute inset-0 bg-[#fbf6ec]">
        <div className="absolute inset-x-0 top-1.5 flex justify-center gap-1" aria-hidden>
          {range(3).map((i) => (
            <svg key={i} viewBox="0 0 24 22" className={`h-4 w-4 transition duration-300 ${i < lives ? '' : 'opacity-30 grayscale'}`}><path d="M12 21 C5 15.5 1 12 1 7 C1 3.5 3.7 1 7 1 C9.2 1 11 2.2 12 4 C13 2.2 14.8 1 17 1 C20.3 1 23 3.5 23 7 C23 12 19 15.5 12 21 Z" fill="#e11d48" /></svg>
          ))}
        </div>
        <svg viewBox="0 0 8 6" className="absolute inset-0 h-full w-full" aria-hidden>
          {Object.keys(AE_ARROWS).map((id) => {
            const { pts, dir } = shape(id);
            const out = gone.has(id);
            const bad = blockedNow === id;
            const [gx, gy] = AE_GO[dir];
            const head = pts[pts.length - 1];
            const colour = bad ? '#e11d48' : '#1c1917';
            return (
              <g key={id} style={{ transform: out ? `translate(${gx}px, ${gy}px)` : bad ? `translate(${gx * 0.07}px, ${gy * 0.07}px)` : 'none', opacity: out ? 0 : 1, transition: 'transform 0.6s ease-in, opacity 0.6s ease-in' }}>
                <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={colour} strokeWidth="0.14" strokeLinecap="round" strokeLinejoin="round" />
                <path d={AE_HEAD[dir]} transform={`translate(${head[0]} ${head[1]})`} fill={colour} />
              </g>
            );
          })}
        </svg>
        {cleared && <p className="absolute inset-x-0 top-[44%] text-center text-lg font-black text-emerald-600">Board cleared!</p>}
      </div>
    ),
    hand: tapping ? [...mid(tapping), true] : REST,
    step: f < 1 ? 0 : cleared ? 2 : 1,
    phase: f < 1 ? 'Find a clear arrow' : blockedNow ? 'Blocked — a life lost' : cleared ? 'Board cleared!' : 'Tap it to slide out'
  };
}

// ---- The Final Vault: five chambers; the first is the Ancient Lock, a 3-digit code from three clues -------------
const FV = [
  { code: '247', clues: [['295', 'One right, in its place'], ['471', 'Two right, wrong places'], ['836', 'Nothing is right']] },
  { code: '615', clues: [['620', 'One right, in its place'], ['153', 'Two right, wrong places'], ['948', 'Nothing is right']] },
  { code: '380', clues: [['984', 'One right, in its place'], ['037', 'Two right, wrong places'], ['512', 'Nothing is right']] }
];
const FV_DIAL = (i) => [61 + i * 13, 52];
function finalVault(f, ex) {
  const { code, clues } = FV[ex];
  const set = Math.max(0, Math.min(3, f - 1)); // dials turned so far
  const open = f >= 5;
  return {
    body: (
      <div className="absolute inset-0 bg-gradient-to-br from-stone-900 via-[#2a1c0c] to-stone-950 text-amber-100">
        <div className="absolute top-2 right-2 flex gap-1" aria-hidden>{range(5).map((i) => <span key={i} className={`h-2 w-5 rounded-full transition-colors duration-500 ${i < (open ? 1 : 0) ? 'bg-amber-400' : i === (open ? 1 : 0) ? 'bg-amber-200/70' : 'bg-white/15'}`} />)}</div>
        <p className={`absolute left-[4%] ${eyebrow} text-amber-400`} style={{ top: '15%' }}>Chamber {open ? 2 : 1} of 5</p>
        <p className="absolute left-[4%] text-base font-black text-amber-50" style={{ top: '21%' }}>{open ? 'The Hidden Mechanism' : 'The Ancient Lock'}</p>
        {!open && (
          <>
            <div className="absolute flex flex-col justify-between" style={box(4, 36, 46, 52)}>
              {clues.map(([digits, text]) => (
                <div key={digits} className="flex items-center gap-1.5 rounded-lg bg-white/5 px-1.5 py-1 ring-1 ring-amber-500/25">
                  <span className="font-mono text-sm font-black tracking-widest text-amber-200">{digits}</span>
                  <span className="text-[10px] leading-tight font-bold text-amber-100/80">{text}</span>
                </div>
              ))}
            </div>
            {range(3).map((i) => (
              <div key={i} className={`absolute grid place-items-center rounded-xl font-mono text-xl font-black transition-colors duration-300 ${i < set ? 'bg-amber-400 text-stone-900' : 'bg-stone-800 text-amber-200/40 ring-1 ring-amber-500/40'}`} style={box(FV_DIAL(i)[0] - 5.5, 42, 11, 20)}>{i < set ? code[i] : '0'}</div>
            ))}
            <div className={`absolute grid place-items-center rounded-xl text-xs font-black ${f === 4 ? 'bg-amber-300 text-stone-900' : 'bg-amber-500 text-stone-900'}`} style={box(55.5, 70, 37, 14)}>Unlock</div>
          </>
        )}
        {open && (
          <div className="absolute inset-x-[4%] flex flex-col items-center justify-center gap-1 rounded-2xl bg-amber-400/10 ring-1 ring-amber-400/40" style={{ top: '38%', height: '48%' }}>
            <svg viewBox="0 0 24 24" className="h-9 w-9" aria-hidden><path d="M7 10 V7 a5 5 0 0 1 9.6 -2" fill="none" stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round" /><rect x="5" y="10" width="14" height="11" rx="2.5" fill="#fbbf24" /><circle cx="12" cy="15.5" r="1.8" fill="#1c1917" /></svg>
            <p className="text-sm font-black text-amber-200">Lock open — code {code}</p>
            <p className="text-[10px] font-bold text-amber-100/70">Four more chambers to the treasure</p>
          </div>
        )}
      </div>
    ),
    hand: f >= 1 && f <= 3 ? [...FV_DIAL(f - 1), true] : f === 4 ? [74, 77, true] : REST,
    step: f < 1 ? 0 : f < 5 ? 1 : 2,
    phase: f < 1 ? 'Read the clues' : f < 4 ? 'Set the code' : f < 5 ? 'Unlock' : 'Next chamber'
  };
}

// ---- Word Search: drag across a hidden word; it is coloured in and crossed off the list -------------------------
const WS = [
  { theme: 'Space', grid: 'PLANETKORBITMSXTARZWQHYVCOMETJBAMOON', words: [['PLANET', 0, 1], ['ORBIT', 7, 1], ['COMET', 24, 1]] },
  { theme: 'Science', grid: 'ATOMXKQFVRPLBONZAWGRMSYJTCELLHDEUIPN', words: [['ATOM', 0, 1], ['FORCE', 7, 6], ['CELL', 25, 1]] },
  { theme: 'Economy', grid: 'TRADEGQMXVJOKBAZWLRPHYNDESCFIUBUDGET', words: [['TRADE', 0, 1], ['GOLD', 5, 6], ['BUDGET', 30, 1]] }
];
const WS_HUE = [262, 160, 24];
const WS_AT = (i) => [5 + ((i % 6) + 0.5) * 10, 14 + (Math.floor(i / 6) + 0.5) * 13.4];
function wordSearch(f, ex) {
  const p = WS[ex];
  const cellsOf = ([word, start, stride]) => range(word.length).map((k) => start + k * stride);
  const k = Math.min(2, Math.floor((f - 1) / 2)); // the word being found
  const found = f < 1 ? 0 : Math.min(3, Math.floor(f / 2));
  const dragging = f >= 1 && f <= 6 && f % 2 === 1;
  const live = dragging ? cellsOf(p.words[k]) : [];
  const colour = new Map();
  p.words.slice(0, found).forEach((w, n) => cellsOf(w).forEach((c) => colour.set(c, WS_HUE[n])));
  const first = p.words[k] ? cellsOf(p.words[k]) : [0];
  return {
    body: (
      <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-50 to-purple-100">
        <div className="absolute grid grid-cols-6 grid-rows-6 gap-[3px] rounded-xl bg-white/70 p-1 ring-1 ring-violet-200" style={box(5, 14, 60, 80.5)}>
          {p.grid.split('').map((ch, i) => (
            <span key={i} className={`grid place-items-center rounded text-[11px] font-black transition-colors duration-300 ${live.includes(i) ? 'bg-violet-500 text-white' : colour.has(i) ? 'text-white' : 'bg-white text-violet-900'}`} style={!live.includes(i) && colour.has(i) ? { background: `hsl(${colour.get(i)} 75% 58%)` } : undefined}>{ch}</span>
          ))}
        </div>
        <div className="absolute flex flex-col gap-1.5 rounded-xl bg-white p-1.5 ring-2 ring-violet-200" style={box(68, 14, 28, 80.5)}>
          <p className="text-center text-[10px] font-black text-fuchsia-800">{p.theme}</p>
          {p.words.map(([word], n) => (
            <span key={word} className={`rounded-full px-1 py-0.5 text-center text-[10px] font-black tracking-wide ${n < found ? 'text-white line-through' : 'bg-fuchsia-50 text-fuchsia-900'}`} style={n < found ? { background: `hsl(${WS_HUE[n]} 75% 55%)` } : undefined}>{word}</span>
          ))}
          <p className="mt-auto text-center text-[10px] font-black text-violet-600">{found}/3 found</p>
        </div>
      </div>
    ),
    hand: f < 1 || f >= 6 ? REST : dragging ? [...WS_AT(first[first.length - 1]), true] : [...WS_AT((p.words[k + 1] ? cellsOf(p.words[k + 1]) : first)[0]), false],
    step: f < 1 ? 0 : found < 3 ? 1 : 2,
    phase: f < 1 ? 'Read the word list' : found < 3 ? 'Drag across a word' : 'All found!'
  };
}

// ---- Speak Up: read aloud / tongue twister / interview — tap the microphone, speak, see the score ---------------
const SU = [
  { icon: 'Read Aloud', n: 1, text: 'Clear thinking begins with careful listening and honest questions.', miss: 4, bars: [['Accuracy', 88], ['Pace', 92]], score: 90 },
  { icon: 'Tongue Twister', n: 2, text: 'Six slick swans swam swiftly south.', big: true, miss: 3, bars: [['Accuracy', 83], ['Speed', 76]], score: 80 },
  { icon: 'Interview', n: 3, ask: 'Why should we choose you?', points: ['Your strengths', 'An example', 'What you will add'], hit: [true, true, false], score: 74 }
];
function Mic({ live }) {
  return (
    <span className={`grid h-full w-full place-items-center rounded-full text-white shadow-lg ${live ? 'bg-rose-500' : 'bg-gradient-to-br from-violet-600 to-fuchsia-600'}`}>
      {live ? <span className="h-[30%] w-[30%] rounded-sm bg-white" /> : (
        <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" fill="#fff" /><path d="M6 11 a6 6 0 0 0 12 0 M12 17 v4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>
      )}
    </span>
  );
}
function speakUp(f, ex) {
  const r = SU[ex];
  const live = f >= 2 && f <= 3;
  const scored = f >= 4;
  const words = r.text ? r.text.split(' ') : [];
  return {
    body: (
      <div className="absolute inset-0 bg-gradient-to-b from-violet-50 to-white">
        <span className={`absolute top-2 right-2 ${eyebrow} rounded-full bg-violet-100 px-2 py-0.5 text-violet-700`}>{r.n} of 4 · {r.icon}</span>
        <div className="absolute flex flex-col justify-center rounded-2xl bg-white px-2.5 text-center ring-2 ring-violet-200" style={box(4, 15, 92, 34)}>
          {r.ask ? (
            <><p className={`${eyebrow} text-violet-500`}>The interviewer asks</p><p className="mt-0.5 text-sm font-black text-slate-900">“{r.ask}”</p></>
          ) : (
            <p className={`leading-snug text-slate-900 ${r.big ? 'text-base font-black' : 'text-xs font-semibold'}`}>
              {words.map((w, i) => <span key={i} className={scored && i === r.miss ? 'rounded bg-rose-100 px-0.5 font-black text-rose-700 underline decoration-wavy' : ''}>{w}{' '}</span>)}
            </p>
          )}
        </div>
        {!scored ? (
          <>
            <div className="absolute" style={box(42.5, 55, 15, 20)}><Mic live={live} /></div>
            <p className="absolute inset-x-0 text-center text-[11px] font-black text-slate-600" style={{ top: '80%' }}>{live ? (r.ask ? 'Speaking… 30s' : 'Listening… tap to finish') : 'Tap the microphone and start speaking'}</p>
            {live && <div className="absolute flex items-end justify-center gap-[3px]" style={box(62, 58, 22, 14)} aria-hidden>{[5, 9, 4, 10, 6, 8, 3].map((h, i) => <span key={i} className="w-1 rounded-full bg-rose-400" style={{ height: `${(f === 2 ? h : 13 - h) * 9}%` }} />)}</div>}
          </>
        ) : (
          <div className="absolute flex flex-col justify-center gap-1 rounded-2xl bg-emerald-50 px-2.5 ring-1 ring-emerald-200" style={box(4, 53, 92, 42)}>
            <p className="text-xs font-black text-emerald-700">Score {r.score} / 100</p>
            {r.bars ? r.bars.map(([label, v]) => (
              <div key={label} className="flex items-center gap-1.5 text-[10px] font-black text-slate-600"><span className="w-12">{label}</span><span className="h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-100"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${v}%` }} /></span><span className="w-6 text-right tabular-nums">{v}</span></div>
            )) : r.points.map((pnt, i) => <p key={pnt} className={`text-[10px] font-black ${r.hit[i] ? 'text-emerald-700' : 'text-slate-400'}`}>{r.hit[i] ? '✓' : '○'} {pnt}</p>)}
          </div>
        )}
      </div>
    ),
    hand: f === 1 ? [50, 65, false] : f === 2 ? [50, 65, true] : f === 3 ? [50, 65, true] : REST,
    step: f < 1 ? 0 : f < 4 ? 1 : 2,
    phase: f < 1 ? (r.ask ? 'Read the question' : 'Read the text') : f < 2 ? 'Tap the microphone' : f < 4 ? 'Speak clearly' : 'Your score'
  };
}

// ---- Running Total Pro: + × − ÷ arrive one at a time; then pick the total ---------------------------------------
const RTP = [
  { steps: ['6', '× 3', '− 4', '÷ 2'], opts: [9, 7, 14, 5], right: 1, work: '6 × 3 = 18, − 4 = 14, ÷ 2 = 7' },
  { steps: ['20', '÷ 4', '+ 7', '× 2'], opts: [24, 54, 19, 17], right: 0, work: '20 ÷ 4 = 5, + 7 = 12, × 2 = 24' },
  { steps: ['9', '+ 6', '÷ 3', '× 4'], opts: [15, 44, 20, 60], right: 2, work: '9 + 6 = 15, ÷ 3 = 5, × 4 = 20' }
];
const RTP_AT = [[27, 62], [73, 62], [27, 83], [73, 83]];
function runningTotalPro(f, ex) {
  const r = RTP[ex];
  const asking = f >= 4;
  const picked = f >= 6;
  return {
    body: !asking ? (
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-50 to-white">
        <div className="absolute flex flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 text-white shadow-lg" style={box(14, 16, 72, 58)}>
          <p className={`${eyebrow} text-white/80`}>Step {f + 1} of 4</p>
          <p className="text-5xl font-black tabular-nums drop-shadow">{r.steps[f]}</p>
        </div>
        <div className="absolute flex justify-center gap-1.5" style={box(30, 80, 40, 5)}>{range(4).map((i) => <span key={i} className={`h-2.5 w-2.5 rounded-full ${i <= f ? 'bg-emerald-500' : 'bg-slate-200'}`} />)}</div>
        <p className="absolute inset-x-0 text-center text-[11px] font-bold text-slate-500" style={{ top: '88%' }}>Keep the total in your head</p>
      </div>
    ) : (
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-50 to-white">
        <div className="absolute flex flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600 text-white" style={box(4, 14, 92, 34)}>
          <p className={`${eyebrow} text-white/80`}>Round 1 of 5</p>
          <p className="text-lg font-black">What is the total?</p>
          {picked && <p className="text-[10px] font-bold text-white/90">{r.work}</p>}
        </div>
        {r.opts.map((o, i) => (
          <div key={o} className={`absolute flex items-center justify-center gap-1.5 rounded-xl text-lg font-black tabular-nums ring-1 ring-inset transition-colors duration-300 ${picked && i === r.right ? 'bg-emerald-500 text-white ring-emerald-500' : picked ? 'bg-white text-slate-300 ring-slate-200' : 'bg-white text-slate-900 ring-slate-200'}`} style={box(RTP_AT[i][0] - 22, RTP_AT[i][1] - 9, 44, 18)}>
            <span className="rounded bg-slate-100 px-1 text-[10px] text-slate-500">{'ABCD'[i]}</span>{o}
          </div>
        ))}
      </div>
    ),
    hand: f === 4 ? [...RTP_AT[r.right], false] : f === 5 ? [...RTP_AT[r.right], true] : REST,
    step: f < 1 ? 0 : f < 4 ? 1 : 2,
    phase: f < 1 ? 'A number arrives' : f < 4 ? 'Apply each step' : f < 6 ? 'Pick the total' : 'Correct!'
  };
}

// ---- Data Chart Quiz: a real-world chart (two series, a trend line, a pie), a question, the answer ---------------
const DCQ = [
  { title: 'Exports and imports (₹ crore)', kind: 'bars', labels: ['2021', '2022', '2023'], series: [['Exports', [40, 55, 70]], ['Imports', [50, 45, 60]]], q: 'In which year did exports first exceed imports?', opts: ['2021', '2022', '2023'], right: 1, mark: 1 },
  { title: 'Monthly users (thousand)', kind: 'line', labels: ['Jan', 'Feb', 'Mar', 'Apr'], series: [['Users', [20, 35, 30, 60]]], q: 'Between which months was the rise largest?', opts: ['Jan–Feb', 'Feb–Mar', 'Mar–Apr'], right: 2, mark: 3 },
  { title: 'Household budget', kind: 'pie', labels: ['Rent', 'Food', 'Savings'], series: [['Share', [50, 30, 20]]], q: 'On a ₹60,000 income, how much is saved?', opts: ['₹12,000', '₹18,000', '₹20,000'], right: 0, mark: 2 }
];
const DCQ_COL = ['#6366f1', '#f59e0b', '#10b981'];
const DCQ_OPT = (i) => [19.5 + i * 30.5, 85];
function DcqChart({ set, marked }) {
  const X = (i, n) => 24 + (i + 0.5) * (170 / n);
  if (set.kind === 'pie') {
    const vals = set.series[0][1];
    const starts = vals.map((_, i) => vals.slice(0, i).reduce((a, v) => a + v, 0));
    return (
      <svg viewBox="0 0 200 84" className="h-full w-full" aria-hidden>
        {vals.map((p, i) => {
          const a0 = (starts[i] / 100) * Math.PI * 2 - Math.PI / 2; const a1 = ((starts[i] + p) / 100) * Math.PI * 2 - Math.PI / 2;
          return <path key={i} d={`M62,42 L${62 + 38 * Math.cos(a0)},${42 + 38 * Math.sin(a0)} A38,38 0 ${p > 50 ? 1 : 0} 1 ${62 + 38 * Math.cos(a1)},${42 + 38 * Math.sin(a1)} Z`} fill={DCQ_COL[i]} stroke={marked && i === set.mark ? '#0f172a' : '#fff'} strokeWidth="2" />;
        })}
        {set.labels.map((l, i) => <g key={l}><rect x="114" y={17 + i * 20} width="9" height="9" rx="2" fill={DCQ_COL[i]} /><text x="128" y={26 + i * 20} fontSize="11" fontWeight="800" fill="#1e293b">{l} {vals[i]}%</text></g>)}
      </svg>
    );
  }
  const n = set.labels.length;
  const top = Math.max(...set.series.flatMap(([, v]) => v));
  const y = (v) => 66 - (v / top) * 52;
  return (
    <svg viewBox="0 0 200 84" className="h-full w-full" aria-hidden>
      {[0, 0.5, 1].map((t) => <line key={t} x1="22" x2="196" y1={y(top * t)} y2={y(top * t)} stroke="#e2e8f0" />)}
      {set.labels.map((l, i) => <text key={l} x={X(i, n)} y="79" textAnchor="middle" fontSize="10" fontWeight="700" fill="#334155">{l}</text>)}
      {marked && <rect x={X(set.mark, n) - 170 / n / 2 + 2} y="8" width={170 / n - 4} height="62" rx="4" fill="#fde68a" opacity="0.45" />}
      {set.kind === 'line' ? set.series.map(([name, vals], k) => (
        <g key={name}>
          <polyline fill="none" stroke={DCQ_COL[k]} strokeWidth="2.5" points={vals.map((v, i) => `${X(i, n)},${y(v)}`).join(' ')} />
          {vals.map((v, i) => <g key={i}><circle cx={X(i, n)} cy={y(v)} r="3.2" fill={DCQ_COL[k]} /><text x={X(i, n)} y={y(v) - 6} textAnchor="middle" fontSize="10" fontWeight="800" fill={DCQ_COL[k]}>{v}</text></g>)}
        </g>
      )) : set.series.map(([name, vals], k) => vals.map((v, i) => (
        <g key={`${name}${i}`}>
          <rect x={X(i, n) - 17 + k * 18} y={y(v)} width="16" height={66 - y(v)} rx="2.5" fill={DCQ_COL[k]} />
          <text x={X(i, n) - 9 + k * 18} y={y(v) - 2.5} textAnchor="middle" fontSize="9" fontWeight="800" fill="#1e293b">{v}</text>
        </g>
      )))}
    </svg>
  );
}
function dataChartQuiz(f, ex) {
  const set = DCQ[ex];
  const done = f >= 4;
  return {
    body: (
      <div className="absolute inset-0 bg-gradient-to-b from-emerald-50 to-white">
        <div className="absolute rounded-2xl bg-white ring-1 ring-emerald-100" style={box(3, 12, 94, 50)}>
          <p className="pt-1 text-center text-[11px] font-black text-slate-800">{set.title}{set.series.length > 1 && <span className="ml-2 font-bold">{set.series.map(([name], k) => <span key={name} className="ml-1.5" style={{ color: DCQ_COL[k] }}>■ {name}</span>)}</span>}</p>
          <div className="absolute inset-x-1 top-[16%] bottom-0"><DcqChart set={set} marked={f >= 1} /></div>
        </div>
        <p className="absolute inset-x-2 text-center text-[11px] leading-tight font-black text-slate-900" style={{ top: '64.5%' }}>{set.q}</p>
        {set.opts.map((o, i) => (
          <div key={o} className={`absolute grid place-items-center rounded-xl text-xs font-black ring-2 ring-inset transition-colors duration-300 ${done && i === set.right ? 'bg-emerald-100 text-emerald-800 ring-emerald-500' : 'bg-white text-slate-900 ring-emerald-200'}`} style={box(DCQ_OPT(i)[0] - 14, 78, 28, 15)}>{o}</div>
        ))}
      </div>
    ),
    hand: f === 1 ? [50, 40, false] : f === 2 ? [...DCQ_OPT(set.right), false] : f === 3 ? [...DCQ_OPT(set.right), true] : REST,
    step: f < 2 ? 0 : f < 4 ? 1 : 2,
    phase: f < 1 ? 'Read the chart' : f < 2 ? 'Find the values' : f < 4 ? 'Answer' : 'Right!'
  };
}

// ---- Word Wheel (2026-12-19, the user: an accurate demo): a small crossword above, the letter wheel below; the
// hand swipes letter to letter, a line follows it, the word shows above the wheel and drops into its squares ----
const WHEELS = [
  { letters: ['C', 'A', 'T'], first: [0, 1, 2], second: [1, 2] },   // CAT across, AT down from the A
  { letters: ['S', 'U', 'N'], first: [0, 1, 2], second: [1, 0] },   // SUN across, US down from the U
  { letters: ['P', 'I', 'N'], first: [0, 1, 2], second: [1, 2] }    // PIN across, IN down from the I
];
const WHEEL_AT = [[50, 60], [64, 84], [36, 84]];   // the three letters round the wheel, in % of the box
const wordWheel = (f, ex) => {
  const { letters, first, second } = WHEELS[ex];
  // 0 look · 1–3 swipe the first word · 4 it fills · 5–6 swipe the second · 7 it fills, solved
  const path = f >= 1 && f <= 3 ? first.slice(0, f) : f >= 5 && f <= 6 ? second.slice(0, f - 4) : [];
  const doneA = f >= 4; const doneB = f >= 7;
  const word = path.map((i) => letters[i]).join('');
  const cell = (ch, on, key, style) => (
    <span key={key} className={`absolute grid place-items-center rounded-md text-sm font-black transition-all duration-300 ${on ? 'bg-emerald-500 text-white' : 'bg-white text-transparent ring-1 ring-indigo-200'}`} style={style}>{ch}</span>
  );
  const sq = 9; const x0 = 50 - sq * 1.5 - 1; const y0 = 12;
  const at = path.length ? WHEEL_AT[path[path.length - 1]] : null;
  return {
    body: (
      <div className="absolute inset-0">
        {first.map((li, k) => cell(letters[li], doneA, `a${k}`, box(x0 + k * (sq + 1), y0, sq, sq * 4 / 3)))}
        {cell(letters[second[1]], doneB, 'b1', box(x0 + (sq + 1), y0 + sq * 4 / 3 + 1.4, sq, sq * 4 / 3))}
        <span className="absolute grid place-items-center text-sm font-black tracking-widest text-indigo-700" style={box(30, 44, 40, 9)}>{word}</span>
        <span className="absolute rounded-full bg-white/90 ring-2 ring-indigo-200" style={box(33, 53.5, 34, 34 * 4 / 3)} />
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {path.length > 1 && <polyline points={path.map((i) => WHEEL_AT[i].join(',')).join(' ')} fill="none" stroke="#6366f1" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
        {letters.map((ch, i) => (
          <span key={i} className={`absolute grid place-items-center rounded-full text-base font-black transition-colors duration-300 ${path.includes(i) ? 'bg-indigo-600 text-white' : 'bg-indigo-100 text-indigo-900'}`}
            style={{ left: `${WHEEL_AT[i][0] - 5.5}%`, top: `${WHEEL_AT[i][1] - 7.3}%`, width: '11%', height: '14.6%' }}>{ch}</span>
        ))}
      </div>
    ),
    hand: at ? [at[0], at[1], true] : REST,
    step: f < 4 ? 0 : f < 7 ? 1 : 2,
    phase: f === 0 ? 'Look at the wheel' : f <= 3 ? 'Swipe across the letters' : f === 4 ? 'Let go — the word fills in' : f <= 6 ? 'Now the next word' : 'Board filled!'
  };
};


export const DEMOS = {
  'word-wheel-trek': { frames: 8, draw: wordWheel },
  jigsaw: { frames: 9, draw: jigsaw },
  'arrow-escape': { frames: 7, draw: arrowEscape },
  'final-vault': { frames: 7, draw: finalVault },
  'word-search': { frames: 8, draw: wordSearch },
  'speak-up': { frames: 6, draw: speakUp },
  'running-total-pro': { frames: 7, draw: runningTotalPro },
  'data-chart-quiz': { frames: 5, draw: dataChartQuiz },
};
