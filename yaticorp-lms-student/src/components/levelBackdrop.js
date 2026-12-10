// A different background on every level (2026-11-21, the user): level 1 orange, then round the list.
export const LEVEL_BG = ['#e9601b', '#7c3aed', '#0f766e', '#2563eb', '#db2777', '#15803d', '#b45309', '#4338ca', '#be123c', '#0369a1'];
export const levelBg = (level) => LEVEL_BG[(Math.max(1, Number(level) || 1) - 1) % LEVEL_BG.length];
// The backdrop is a dark "night arcade" scene lit by the level's colour, not one flat colour: a flat-colour win screen
// read as a copy of LinkedIn's games. The level colour stays as the glow and as the accent on the white card.
export const levelBackdrop = (level) => {
  const i = (Math.max(1, Number(level) || 1) - 1) % LEVEL_BG.length;
  const a = LEVEL_BG[i];
  const b = LEVEL_BG[(i + 3) % LEVEL_BG.length];
  return [
    'radial-gradient(rgba(255,255,255,0.10) 1.5px, transparent 1.5px) 0 0 / 22px 22px',
    `radial-gradient(120% 65% at 50% -8%, ${a} 0%, ${a}00 62%)`,
    `radial-gradient(85% 55% at 105% 102%, ${b}d9 0%, ${b}00 65%)`,
    `radial-gradient(75% 50% at -8% 88%, ${a}a6 0%, ${a}00 62%)`,
    '#0d0f24',
  ].join(', ');
};

