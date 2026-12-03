import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Copy, Share2, ArrowRight, Download, Link2, Star, Play, Check } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { saveBlob } from '../native/saveFile';
import Portal from './Portal';
import { Confetti } from './rewards/RewardCelebration';
import ProfileImage from './ProfileImage';
import { useLoopStage } from './loopVisibility';
import { sayLoop } from './loopGuide';
import useBackClose from '../native/useBackClose';
import api from '../career/services/api';
import GameThumb from '../career/components/games/GameThumb';
import { cardArt } from '../career/components/games/gameArt';
import { CATALOG, CATEGORIES, SECTION_BANDS } from '../career/components/games/catalog';

/**
 * The win screens (2026-11-21, the user: "same as LinkedIn's games"). Three steps, one overlay:
 *
 *   result  — orange page: the time large on top, "<Game> #<level> | Today's avg", one white card
 *             (Level cleared), then Share (black) and Skip.
 *   more    — after Skip: "Solved in m:ss", Copy score / Share via, who in the student's organisation has played
 *             this game, and "Dive into more games" with a Solve button on each.
 *   share   — a clean card to share: our logo, the game, level, time, stars, the organisation players who also
 *             played it, and the link to the games page. Shared as an image where the device allows it.
 *
 * `onClose` (×, "See puzzle", Escape, back) drops back to the result panel; `onNext` plays the next level.
 */

/* The share card (2026-11-30, the user: "make it attractive, use the mascot"): a colourful frame, a night-sky panel
   that holds the result with the mascot cheering on top of it, and the mascot again saying the invite. The same
   look is drawn on the canvas in drawShareImage, so the picture people share matches what they see. */
const SHARE_FRAME = 'linear-gradient(150deg, #38bdf8 0%, #2563eb 34%, #7c3aed 68%, #f59e0b 118%)';
const SHARE_HERO = 'radial-gradient(rgba(255,255,255,0.09) 1.5px, transparent 1.5px) 0 0 / 18px 18px, radial-gradient(90% 70% at 50% 0%, #2563eb 0%, #2563eb00 70%), linear-gradient(160deg, #1e1b6b, #0d0f24)';
const MASCOT_CHEER = '/mascot/stills/star-celebrate.png';
const MASCOT_POINT = '/mascot/stills/wink-point.png';
const SPARKS = [['8%', '18%', 'text-xl', 'text-amber-300'], ['88%', '14%', 'text-2xl', 'text-white/70'], ['14%', '58%', 'text-sm', 'text-white/60'], ['90%', '62%', 'text-lg', 'text-amber-300/80'], ['78%', '88%', 'text-sm', 'text-sky-300']];
// A different background on every level (2026-11-21, the user): level 1 orange, then round the list.
const LEVEL_BG = ['#e9601b', '#7c3aed', '#0f766e', '#2563eb', '#db2777', '#15803d', '#b45309', '#4338ca', '#be123c', '#0369a1'];
const levelBg = (level) => LEVEL_BG[(Math.max(1, Number(level) || 1) - 1) % LEVEL_BG.length];
// The backdrop is a dark "night arcade" scene lit by the level's colour, not one flat colour: a flat-colour win screen
// read as a copy of LinkedIn's games. The level colour stays as the glow and as the accent on the white card.
const levelBackdrop = (level) => {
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
const SOLVE_TONES = ['bg-[#4c1d95]', 'bg-[#eab308]', 'bg-[#ef4444]', 'bg-[#0ea5e9]', 'bg-[#16a34a]', 'bg-[#db2777]'];
const CAT_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.name]));

const clockText = (secs) => {
  const s = Math.max(0, Math.round(Number(secs) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

const sectionOfBand = (band) => Object.keys(SECTION_BANDS).find((k) => SECTION_BANDS[k].includes(band)) || null;

function Avatar({ p, size = 'h-12 w-12', ring = 'ring-2 ring-white', text = 'text-sm' }) {
  return (
    <span className={`relative inline-flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-400 to-violet-600 font-black text-white ${ring} ${text}`} title={p.name}>
      <ProfileImage src={p.profilePicture} alt={p.name} className="h-full w-full object-cover" fallback={<span>{initials(p.name)}</span>} />
    </span>
  );
}

/* Today's title on the win card (2026-11-21, the user: "crown or fire symbols ... words like quick learner, master
   mind ... every day it must be changing"). One title per calendar day, the same for every student that day; it
   changes at local midnight and cycles through the list. */
const DAILY_TITLES = [
  { word: 'Mastermind', icon: '👑', ring: 'from-amber-300 to-yellow-500', text: 'from-amber-500 to-orange-600' },
  { word: 'On Fire', icon: '🔥', ring: 'from-orange-400 to-red-500', text: 'from-orange-500 to-red-600' },
  { word: 'Quick Learner', icon: '⚡', ring: 'from-yellow-300 to-amber-500', text: 'from-amber-500 to-yellow-600' },
  { word: 'Brain Champ', icon: '🧠', ring: 'from-pink-300 to-fuchsia-500', text: 'from-fuchsia-500 to-pink-600' },
  { word: 'Puzzle King', icon: '👑', ring: 'from-yellow-300 to-orange-500', text: 'from-orange-500 to-amber-600' },
  { word: 'Rocket Mind', icon: '🚀', ring: 'from-sky-300 to-indigo-500', text: 'from-indigo-500 to-sky-600' },
  { word: 'Sharp Shooter', icon: '🎯', ring: 'from-rose-300 to-red-500', text: 'from-red-500 to-rose-600' },
  { word: 'Hot Streak', icon: '🔥', ring: 'from-amber-400 to-red-500', text: 'from-red-500 to-orange-600' },
  { word: 'Genius Move', icon: '💡', ring: 'from-yellow-200 to-amber-400', text: 'from-amber-500 to-orange-500' },
  { word: 'Champion', icon: '🏆', ring: 'from-yellow-300 to-amber-500', text: 'from-amber-500 to-yellow-700' },
  { word: 'Wise Owl', icon: '🦉', ring: 'from-emerald-300 to-teal-500', text: 'from-teal-500 to-emerald-600' },
  { word: 'Diamond Mind', icon: '💎', ring: 'from-cyan-300 to-blue-500', text: 'from-blue-500 to-cyan-600' },
  { word: 'Superstar', icon: '🌟', ring: 'from-yellow-300 to-orange-400', text: 'from-orange-500 to-amber-600' },
  { word: 'Unstoppable', icon: '💪', ring: 'from-violet-300 to-purple-500', text: 'from-purple-500 to-violet-600' },
];

const todaysTitle = (d = new Date()) => {
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return DAILY_TITLES[day % DAILY_TITLES.length];
};

function TitleBadge({ t }) {
  return (
    <span className="relative flex h-28 w-28 items-center justify-center" aria-hidden>
      <span className={`gc-halo absolute inset-0 rounded-full bg-gradient-to-br ${t.ring} blur-md`} />
      <span className={`gc-medal relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br ${t.ring} shadow-lg ring-4 ring-white`}>
        <span className="text-6xl leading-none drop-shadow">{t.icon}</span>
      </span>
    </span>
  );
}

/* The cards are always white (as on LinkedIn's games screens), so the logo is always the one with DARK letters.
   Note the file names are the wrong way round: YATICORP-dark.png has dark letters, YATICORP.png has white ones. */
const LOGO_ON_WHITE = '/assets/YATICORP-dark.png';

/** "YATICORP X3  Games" on one line, like "LinkedIn Games". */
const GamesMark = ({ className = 'h-5', text = 'text-lg' }) => (
  <span className="inline-flex items-center gap-2">
    <img src={LOGO_ON_WHITE} alt="YatiCorp X3" className={`${className} w-auto`} />
    <span className={`${text} font-medium text-slate-900`}>Games</span>
  </span>
);

/* Copy that works everywhere: the Clipboard API where allowed, else the old textarea trick (http pages, some web
   views). Returns whether it copied. */
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall back */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

/** "Copied" for two seconds after a copy, "Couldn't copy" if the device refused. */
function useCopied() {
  const [state, setState] = useState(null);
  useEffect(() => { if (!state) return undefined; const t = setTimeout(() => setState(null), 2000); return () => clearTimeout(t); }, [state]);
  return [state, async (text) => setState((await copyText(text)) ? 'copied' : 'failed')];
}

const GAMES_COUNT = `${Math.floor(CATALOG.length / 10) * 10}+`;
/* The invite on the share card (2026-11-21, the user: "about YATICORPX3, not directly — indirectly calling people to
   come and play"). It talks about the games, not the platform. */
const INVITE_LINES = [
  'Think you can beat my time?',
  `${GAMES_COUNT} quick brain games for logic, words, memory and maths. One minute a day keeps the mind sharp.`,
  'Play free, earn stars and climb the leaderboard.',
];

/** Breaks `text` into lines that fit `max` pixels at the current canvas font. */
const wrap = (g, text, max) => text.split(' ').reduce((lines, w) => {
  const last = lines[lines.length - 1];
  if (last && g.measureText(`${last} ${w}`).width <= max) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w);
  return lines;
}, []);

/** The share image: drawn on a canvas so it can be sent as a picture. Photos are left out (they may be on another
 *  host and would taint the canvas); the players are drawn as initials, the way the card shows a missing picture. */
async function drawShareImage({ title, level, secs, stars, players, total, link, badge }) {
  const W = 1080;
  const c = document.createElement('canvas');
  c.width = W;
  let g = c.getContext('2d');
  const font = (px, w = 800) => `${w} ${px}px Inter, system-ui, sans-serif`;
  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  const [logo, cheer, point] = await Promise.all([load(LOGO_ON_WHITE), load(MASCOT_CHEER), load(MASCOT_POINT)]);

  // Work the heights out first: the invite's length decides how tall the picture is.
  const BX = 330, BW = 640, PAD = 36;
  g.font = font(32, 500);
  const body = wrap(g, `${INVITE_LINES[1]} ${INVITE_LINES[2]}`, BW - PAD * 2);
  const heroTop = 330, heroH = 700;
  const afterPeople = heroTop + heroH + (players.length ? 205 : 40);
  const bubbleTop = afterPeople + 20, bubbleH = 104 + body.length * 44 + 30;
  const pillTop = bubbleTop + bubbleH + 46;
  const H = pillTop + 84 + 120;
  c.height = H;
  g = c.getContext('2d');
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  const spark = (x, y, r, color) => {
    g.fillStyle = color; g.beginPath();
    for (let k = 0; k < 8; k += 1) { const a = (Math.PI / 4) * k, d = k % 2 ? r * 0.32 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    g.closePath(); g.fill();
  };

  // The frame.
  const frame = g.createLinearGradient(0, 0, W, H);
  frame.addColorStop(0, '#38bdf8'); frame.addColorStop(0.34, '#2563eb'); frame.addColorStop(0.7, '#7c3aed'); frame.addColorStop(1, '#f59e0b');
  g.fillStyle = frame; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff'; rr(60, 60, W - 120, H - 120, 64);

  // Logo.
  g.textAlign = 'center';
  if (logo) {
    const lw = 460, lh = (logo.height / logo.width) * lw, gap = 22;
    g.font = font(58, 500);
    const tw = g.measureText('Games').width, x = (W - (lw + gap + tw)) / 2;
    g.drawImage(logo, x, 125, lw, lh);
    g.textAlign = 'left'; g.fillStyle = '#0f172a'; g.fillText('Games', x + lw + gap, 125 + lh * 0.82);
    g.textAlign = 'center';
  } else { g.fillStyle = '#0f172a'; g.font = font(60, 900); g.fillText('YATICORP X3 Games', W / 2, 185); }

  // The night-sky panel with the result.
  const hx = 110, hw = W - 220;
  const sky = g.createLinearGradient(hx, heroTop, hx + hw, heroTop + heroH);
  sky.addColorStop(0, '#1e1b6b'); sky.addColorStop(1, '#0d0f24');
  g.fillStyle = sky; rr(hx, heroTop, hw, heroH, 56);
  g.save();
  g.beginPath(); g.roundRect(hx, heroTop, hw, heroH, 56); g.clip();
  const glow = g.createRadialGradient(W / 2, heroTop, 0, W / 2, heroTop, 520);
  glow.addColorStop(0, 'rgba(37,99,235,0.95)'); glow.addColorStop(1, 'rgba(37,99,235,0)');
  g.fillStyle = glow; g.fillRect(hx, heroTop, hw, heroH);
  g.fillStyle = 'rgba(255,255,255,0.09)';
  for (let yy = heroTop + 20; yy < heroTop + heroH; yy += 40) for (let xx = hx + 20; xx < hx + hw; xx += 40) { g.beginPath(); g.arc(xx, yy, 3, 0, Math.PI * 2); g.fill(); }
  g.restore();
  spark(hx + 90, heroTop + 130, 26, '#fcd34d'); spark(hx + hw - 100, heroTop + 110, 34, 'rgba(255,255,255,0.75)');
  spark(hx + 110, heroTop + 420, 16, 'rgba(255,255,255,0.6)'); spark(hx + hw - 90, heroTop + 450, 24, '#fcd34d'); spark(hx + hw - 170, heroTop + 630, 16, '#7dd3fc');
  if (cheer) { const mw = 270, mh = (cheer.height / cheer.width) * mw; g.drawImage(cheer, (W - mw) / 2, heroTop - 95, mw, mh); }
  let y = heroTop + 255;
  g.font = font(34, 900);
  const label = `${badge.icon}  ${badge.word.toUpperCase()}`, lwid = g.measureText(label).width + 70;
  g.fillStyle = 'rgba(255,255,255,0.12)'; rr((W - lwid) / 2, y - 44, lwid, 64, 32);
  g.fillStyle = '#fcd34d'; g.fillText(label, W / 2, y);
  g.fillStyle = '#ffffff'; g.font = font(60, 900); g.fillText(`${title} #${level}`, W / 2, (y += 95), hw - 80);
  g.font = font(200, 900);
  const gold = g.createLinearGradient(0, y + 40, 0, y + 200);
  gold.addColorStop(0, '#fde68a'); gold.addColorStop(1, '#f97316');
  g.fillStyle = gold; g.fillText(clockText(secs), W / 2, (y += 195));
  g.fillStyle = '#cbd5e1'; g.font = font(40, 700); g.fillText('Solved in', W / 2, (y += 62));
  if (typeof stars === 'number') {
    y += 62;
    [0, 1, 2].forEach((n) => {
      const sx = W / 2 + (n - 1) * 92;
      g.fillStyle = n < stars ? '#fbbf24' : 'rgba(255,255,255,0.18)'; g.beginPath();
      for (let k = 0; k < 10; k += 1) { const a = -Math.PI / 2 + (Math.PI / 5) * k, d = k % 2 ? 17 : 40; g.lineTo(sx + Math.cos(a) * d, y + Math.sin(a) * d); }
      g.closePath(); g.fill();
    });
  }

  // Who else played. Initials only: photos may sit on another host and would taint the canvas.
  if (players.length) {
    const shown = players.slice(0, 3).map((p) => initials(p.name));
    if (total > 3) shown.push(`+${total - 3}`);
    const R = 44, step = 72, x0 = W / 2 - ((shown.length - 1) * step) / 2;
    y = heroTop + heroH + 80;
    shown.forEach((t, n) => {
      const more = t.startsWith('+');
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x0 + n * step, y, R + 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = more ? '#e2e8f0' : ['#6366f1', '#8b5cf6', '#0ea5e9'][n % 3]; g.beginPath(); g.arc(x0 + n * step, y, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = more ? '#334155' : '#fff'; g.font = font(32, 900); g.fillText(t, x0 + n * step, y + 12);
    });
    g.fillStyle = '#475569'; g.font = font(34, 600); g.fillText(`${total} from my organisation played this`, W / 2, y + 95);
  }

  // The mascot says the invite.
  g.fillStyle = '#eff6ff'; rr(BX, bubbleTop, BW, bubbleH, 44);
  g.beginPath(); g.moveTo(BX + 4, bubbleTop + bubbleH - 110); g.lineTo(BX - 34, bubbleTop + bubbleH - 78); g.lineTo(BX + 4, bubbleTop + bubbleH - 56); g.closePath(); g.fill();
  if (point) { const mw = 215, mh = (point.height / point.width) * mw; g.drawImage(point, 92, bubbleTop + bubbleH - mh + 14, mw, mh); }
  g.textAlign = 'left';
  g.fillStyle = '#0f172a'; g.font = font(44, 900); g.fillText(INVITE_LINES[0], BX + PAD, bubbleTop + 76, BW - PAD * 2);
  g.fillStyle = '#475569'; g.font = font(32, 500);
  body.forEach((line, n) => g.fillText(line, BX + PAD, bubbleTop + 132 + n * 44));

  // The link, last.
  g.textAlign = 'center';
  const url = link.replace(/^https?:\/\//, '');
  g.font = font(38, 800);
  const pw = Math.min(860, g.measureText(url).width + 110);
  g.fillStyle = '#0d0f24'; rr((W - pw) / 2, pillTop, pw, 84, 42);
  g.fillStyle = '#fcd34d'; g.fillText(url, W / 2, pillTop + 56, pw - 60);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

function CopyLabel({ state, idle }) {
  if (state === 'copied') return <><Check className="h-4 w-4" /> Copied!</>;
  if (state === 'failed') return <>Couldn&apos;t copy</>;
  return idle;
}

/** The big share card (2026-11-21): our full logo, today's title, the result, who else played, an invite to play,
 *  and the link last. Share sends it as a picture where the device allows; Copy link copies the link. */
function ShareCard({ title, level, secs, stars, people, link, badge, onClose }) {
  const [copied, copy] = useCopied();
  const [busy, setBusy] = useState(false);
  const { players, total } = people;
  const text = `I solved ${title} #${level} in ${clockText(secs)}${typeof stars === 'number' ? ` ${'⭐'.repeat(stars)}` : ''}. ${INVITE_LINES[0]} ${INVITE_LINES[1]}`;
  const image = () => drawShareImage({ title, level, secs, stars, players, total, link, badge });
  const share = async () => {
    setBusy(true);
    try {
      const blob = await image();
      if (Capacitor.isNativePlatform()) {
        const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
        const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
        const { uri } = await Filesystem.writeFile({ path: 'yaticorp-games.png', data, directory: Directory.Cache });
        await Share.share({ title: 'YATICORP X3 Games', text: `${text}\n${link}`, files: [uri], dialogTitle: 'Share your result' });
        return;
      }
      const file = blob && new File([blob], 'yaticorp-games.png', { type: 'image/png' });
      if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n${link}` }); return; }
      if (navigator.share) { await navigator.share({ title: 'YATICORP X3 Games', text, url: link }); return; }
      await copy(`${text}\n${link}`);
    } catch { /* the share sheet was closed */ } finally { setBusy(false); }
  };
  const save = async () => { const blob = await image(); if (blob) await saveBlob(blob, `${title.replace(/\W+/g, '-')}-level-${level}.png`, { title: 'Your result' }); };

  return (
    <div className="gc-in fixed inset-0 z-[200] overflow-y-auto bg-black/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Share your result" onClick={onClose}>
      <div className="mx-auto flex min-h-full w-full max-w-sm items-center px-3 py-[max(0.5rem,env(safe-area-inset-top))] sm:max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="w-full">
          {/* Kept short (2026-11-30, the user): the card and its buttons fit one phone screen without scrolling. */}
          <div className="rounded-[1.75rem] p-2 shadow-2xl sm:p-3" style={{ background: SHARE_FRAME }}>
            {/* Always white, also in dark mode, so the logo shows in its real colours. */}
            <div className="rounded-[1.4rem] bg-white px-3 pt-4 pb-3 text-center text-slate-900 sm:px-5 sm:pt-5 sm:pb-4">
              <div className="flex justify-center"><GamesMark className="h-5 sm:h-6" text="text-lg sm:text-xl" /></div>

              {/* The result on a night-sky panel, the mascot cheering on top of it. */}
              <div className="relative mt-9 rounded-[1.25rem] px-3 pt-11 pb-3.5 text-white shadow-lg sm:mt-10 sm:pt-12 sm:pb-4" style={{ background: SHARE_HERO }}>
                {SPARKS.map(([left, top, size, tone], i) => <span key={i} aria-hidden className={`gw-spark pointer-events-none absolute ${size} ${tone}`} style={{ left, top, animationDelay: `${i * 0.35}s` }}>✦</span>)}
                <img src={MASCOT_CHEER} alt="" className="gw-bob pointer-events-none absolute -top-9 left-1/2 -ml-10 h-20 w-20 object-contain drop-shadow-xl" />
                <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[0.65rem] font-black tracking-[0.15em] text-amber-300 uppercase ring-1 ring-white/20"><span aria-hidden>{badge.icon}</span>{badge.word}</span>
                <p className="relative mt-1.5 text-lg leading-tight font-black sm:text-xl">{title} #{level}</p>
                <p className="relative mt-0.5 bg-gradient-to-b from-amber-200 to-orange-500 bg-clip-text text-6xl leading-none font-black tracking-tight text-transparent tabular-nums">{clockText(secs)}</p>
                <div className="relative mt-1.5 flex items-center justify-center gap-2">
                  <p className="text-sm font-bold text-slate-300">Solved in</p>
                  {typeof stars === 'number' && (
                    <span className="flex gap-0.5" aria-label={`${stars} of 3 stars`}>
                      {[1, 2, 3].map((n) => <Star key={n} className={`h-5 w-5 ${n <= stars ? 'fill-amber-400 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.6)]' : 'fill-white/15 text-white/15'}`} />)}
                    </span>
                  )}
                </div>
              </div>

              {players.length > 0 && (
                <div className="mt-2.5 flex items-center justify-center gap-2 text-left">
                  <div className="flex shrink-0 -space-x-2.5">
                    {players.slice(0, 3).map((p, i) => <Avatar key={i} p={p} size="h-8 w-8" text="text-[0.6rem]" />)}
                    {total > 3 && <span className="relative inline-flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[0.6rem] font-black text-slate-700 ring-2 ring-white">+{total - 3}</span>}
                  </div>
                  <p className="min-w-0 text-xs leading-snug font-semibold text-slate-500">
                    {players.slice(0, 2).map((p) => p.name).join(', ')}{total > 2 ? ` and ${total - 2} more` : ''} from my organisation played this
                  </p>
                </div>
              )}

              {/* The mascot says the invite. */}
              <div className="mt-2.5 flex items-end gap-2">
                <img src={MASCOT_POINT} alt="" className="pointer-events-none h-16 w-auto shrink-0 sm:h-20" />
                <div className="relative min-w-0 flex-1 rounded-2xl bg-blue-50 px-3 py-2 text-left ring-1 ring-blue-100">
                  <span aria-hidden className="absolute bottom-4 -left-1.5 h-3 w-3 rotate-45 bg-blue-50 ring-1 ring-blue-100 [clip-path:polygon(0_0,0_100%,100%_100%)]" />
                  <p className="text-sm leading-snug font-black sm:text-base">{INVITE_LINES[0]}</p>
                  <p className="mt-0.5 text-[0.7rem] leading-snug text-slate-600 sm:text-xs">{INVITE_LINES[1]} {INVITE_LINES[2]}</p>
                </div>
              </div>

              {/* The link, last. Tapping it copies it too. */}
              <button type="button" onClick={() => copy(link)} className="mt-2.5 flex w-full items-center gap-2 rounded-full bg-[#0d0f24] py-1 pr-1 pl-3 text-left text-xs font-bold text-amber-300 sm:text-sm">
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{link.replace(/^https?:\/\//, '')}</span>
                <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-black ${copied === 'copied' ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-900'}`}>
                  <CopyLabel state={copied} idle={<><Copy className="h-3 w-3" /> Copy</>} />
                </span>
              </button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <button type="button" onClick={share} disabled={busy} autoFocus className="col-span-3 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-black py-2.5 text-base font-black text-white disabled:opacity-70"><Share2 className="h-5 w-5" /> {busy ? 'Opening…' : 'Share'}</button>
            <button type="button" onClick={() => copy(link)} className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full text-sm font-bold ${copied === 'copied' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-800'}`}>
              <CopyLabel state={copied} idle={<><Copy className="h-4 w-4" /> Copy link</>} />
            </button>
            <button type="button" onClick={save} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-white text-sm font-bold text-slate-800"><Download className="h-4 w-4" /> Save</button>
            <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white ring-1 ring-white/40">Close</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// Where shared links point. In the app the page's own address is the app's (https://localhost), so a public address
// can be set with VITE_PUBLIC_URL; on the web the site's own address is used.
const SITE = (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/$/, '');

export default function GameWinScreens({ gameId, title, level, secs, stars = null, xp: _xp = null, rival = null, ageBand = null, atEnd = false, onNext = null, onClose, onExit = null }) {
  const [step, setStep] = useState('result');
  const [sharing, setSharing] = useState(false);
    const [people, setPeople] = useState({ players: [], total: 0, todayAvgSecs: null });
  const [copied, copy] = useCopied();
  const link = `${SITE}/games`;
  const title_ = useMemo(() => todaysTitle(), []);
  const host = link.replace(/^https?:\/\/(www\.)?/, '').replace(/\/games$/, '');

  const loadPlayed = () => api.get(`/games/played/${encodeURIComponent(gameId)}`)
    .then(({ data }) => setPeople({ players: data.players || [], total: data.total || 0, todayAvgSecs: data.todayAvgSecs ?? null })).catch(() => {});
  useEffect(() => {
    if (!gameId) return;
    loadPlayed();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId]);

  const anyOverlay = sharing;
  const closeTop = () => (sharing ? setSharing(false) : onClose());
  const bg = levelBg(level);
  // The other player's level now: a few levels past this one, fixed for their name so it never jumps.
  const rivalLevel = rival ? level + 1 + ([...rival.name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 4) : null;
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') closeTop(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useBackClose(closeTop);

  const more = useMemo(() => {
    const section = sectionOfBand(ageBand) || CATALOG.find((g) => g.id === gameId)?.section;
    return CATALOG.filter((g) => g.id !== gameId && (!section || g.section === section)).slice(0, 6);
  }, [ageBand, gameId]);

  // What the walking mascot says on the "more games" step: a new line every few seconds.
  // What the mascot says on the "more games" step, each with its own feeling and move (2026-12-01, the user: "make
  // it active and interactive — shy, funny, smiling"): proud, shy, laughing, adoring, cheering, thinking, in turn.
  const tips = useMemo(() => [
    ['Great job! Ready for one more?', 'joy', 'wave'],
    ['Oh… you are looking at me? I get shy!', 'shy', 'shy'],
    ...(more[0] ? [[`Psst… try ${more[0].title} next!`, 'excited', 'point']] : []),
    ['Hehe! That was so fast I nearly fell over!', 'laughing', 'laugh'],
    ['You make me so proud!', 'proud', 'proud'],
    ...(more[1] ? [[`Hmm… have you played ${more[1].title} yet?`, 'curious', 'think']] : []),
    ['I like playing with you!', 'love', 'heart'],
    ['One more game? Pleeease!', 'amused', 'cheer'],
  ], [more]);
  // The dashboard's own mascot (Yati, the 3D walker) comes onto the "more games" step, walks along the bottom of the
  // screen and says these in turn (2026-12-01, the user). It replaces the drawn mascot that paced in the corner.
  const onStage = step === 'more' && more.length > 0 && !sharing;
  // It never walks on the game cards (2026-12-01, the user): it walks from left to right and back along the bottom
  // of the screen, on a strip of floor the cards scroll under. On a phone or tablet it does not walk: it stands on
  // that floor, in the bottom-left corner. It stands there for a moment first either way, so its walk starts from the left.
  const [walk, setWalk] = useState(null);
  useEffect(() => {
    if (!onStage) return undefined;
    const measure = () => setWalk(window.innerWidth >= 1024 && !window.matchMedia('(pointer: coarse)').matches ? [0, 1] : null);
    const t = setTimeout(measure, 500);
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); setWalk(null); };
  }, [onStage]);
  useLoopStage(onStage, walk);
  // It runs through them by itself, and answers what the student does: pointing at a game, at Next level, at Share.
  // After an answer of its own it waits a little before going on with the list.
  const quietUntil = useRef(0);
  const lastReact = useRef('');
  const react = (key, text, emo, gesture) => {
    if (!onStage || lastReact.current === key) return;
    lastReact.current = key;
    quietUntil.current = Date.now() + 5000;
    sayLoop('Yati', text, { emo, gesture, hold: 2.2 });
  };
  useEffect(() => {
    if (!onStage) return undefined;
    let n = 0;
    const speak = () => {
      if (Date.now() < quietUntil.current) return;
      const [text, emo, gesture] = tips[n % tips.length];
      sayLoop('Yati', text, { emo, gesture, hold: 2.4 });
      lastReact.current = '';
      n += 1;
    };
    const first = setTimeout(speak, 1400);
    const t = setInterval(speak, 5200);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [onStage, tips]);

  const scoreText = `${title} #${level} | ${clockText(secs)}${typeof stars === 'number' ? ` ${'⭐'.repeat(stars)}` : ''}\n${link}`;
  const openGame = (id) => { onClose(); window.dispatchEvent(new CustomEvent('yati:game-open', { detail: { gameId: id } })); };
  const seeLeaderboard = () => {
    onClose();
    onExit?.();
    setTimeout(() => document.querySelector('[data-mascot-target="game-leaderboard"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
  };

  return (
    <Portal>
      <div role="dialog" aria-modal="true" aria-label={`${title} level ${level} solved`} data-game-celebration data-loop-stage={onStage ? '' : undefined} aria-hidden={anyOverlay || undefined} className={`gc-in fixed inset-0 z-[190] overflow-y-auto text-white transition-colors`} style={{ background: levelBackdrop(level) }}>
        {step === 'result' && (
          <>
            <Confetti count={120} />
            <span aria-hidden className="gw-popper pointer-events-none fixed bottom-[18%] left-2 z-[205] text-5xl sm:left-[calc(50%-15rem)] sm:text-6xl">🎉</span>
            <span aria-hidden className="gw-popper gw-popper-r pointer-events-none fixed bottom-[18%] right-2 z-[205] text-5xl sm:right-[calc(50%-15rem)] sm:text-6xl">🎉</span>
          </>
        )}
        <div className={`mx-auto flex min-h-full w-full flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 ${step === 'result' ? 'max-w-md sm:max-w-lg' : 'max-w-md sm:max-w-lg lg:max-w-4xl'}`}>
          {step === 'result' ? (
            <>
              <div className="flex items-center justify-between gap-2 py-2">
                <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10"><X className="h-7 w-7" /></button>
                <span className="min-w-0 truncate rounded-full bg-white/30 px-4 py-1.5 text-sm font-semibold text-white/95">{host}/games</span>
                <button type="button" onClick={onClose} className="shrink-0 rounded-full px-2 py-1 text-base font-bold hover:bg-white/10">See puzzle</button>
              </div>

              <div className="mt-2 text-center sm:mt-4">
                <span className="inline-block rounded-md bg-white/15 px-3 py-1 text-base font-medium">
                  {typeof stars === 'number' ? `${'★'.repeat(stars)}${'☆'.repeat(Math.max(0, 3 - stars))}` : 'Level complete'}
                </span>
                <p className="gc-rise mt-3 text-7xl leading-none font-black tracking-tight tabular-nums sm:text-8xl">{clockText(secs)}</p>
                <p className="mt-3 text-base font-bold sm:mt-4 sm:text-lg">
                  {title} #{level}{people.todayAvgSecs ? <> | Today&apos;s avg: {clockText(people.todayAvgSecs)}</> : null}
                </p>
              </div>

              {/* One white card (2026-11-21, the user): the level completed, the time, and another player's time on this
                  level with the level they are on now. */}
              <div className="gc-rise mx-auto mt-6 flex w-full max-w-sm flex-col items-center rounded-[2.2rem] bg-white px-6 py-7 text-center text-slate-900 shadow-xl sm:mt-8 sm:py-9" style={{ animationDelay: '0.1s' }}>
                <span className="text-5xl" aria-hidden>🏆</span>
                <p className="mt-2 text-3xl leading-tight font-black sm:text-4xl">{atEnd ? 'All levels completed' : `Level ${level} completed`}</p>
                <p className="mt-3 text-sm font-bold tracking-[0.15em] text-slate-500 uppercase">Your time</p>
                <p className="text-5xl leading-none font-black tabular-nums" style={{ color: bg }}>{clockText(secs)}</p>
                {rival && (
                  /* Navy blue on every level (2026-12-01, the user). */
                  <div className="mt-5 w-full rounded-2xl px-4 py-3.5 shadow-lg" style={{ background: 'linear-gradient(135deg, #0b1f4d, #1e3a8a)', boxShadow: '0 10px 22px -12px #0b1f4d' }}>
                    <p className="text-base font-semibold text-white/90">
                      🏅 <span className="font-black text-white">{rival.name}</span> completed this level in <span className="font-black text-white tabular-nums">{clockText(rival.secs)}</span>
                    </p>
                    <p className="mt-1 text-sm font-bold text-white/80">Now on Level {rivalLevel}</p>
                  </div>
                )}
                <div className="mt-5"><GamesMark className="h-5 sm:h-6" text="text-lg sm:text-xl" /></div>
              </div>

              {/* Share and Skip just below the card (2026-11-21, the user). */}
              <div className="mx-auto mt-5 flex w-full max-w-sm flex-col items-center gap-2">
                <button type="button" onClick={() => setSharing(true)} autoFocus className="min-h-14 w-full rounded-full bg-black text-lg font-bold text-white shadow-lg transition-transform active:scale-[0.98]">Share</button>
                <button type="button" onClick={() => setStep('more')} className="px-6 py-2 text-lg font-bold text-white/95 hover:text-white">Skip</button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 py-2">
                <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10"><X className="h-7 w-7" /></button>
              </div>

              <div className="mt-2 text-center sm:mt-4">
                <span className="gc-medal inline-block text-6xl sm:text-7xl" aria-hidden>🏁</span>
                <p className="mt-3 text-lg font-bold">{title} #{level}</p>
                <p className="mt-1 text-4xl font-black tracking-tight sm:text-5xl">Solved in {clockText(secs)}</p>
                <div className="mt-6 flex justify-center gap-10">
                  <button type="button" onClick={() => copy(scoreText)} onPointerEnter={() => react('copy', 'Ooh, save that score — it is a good one!', 'amused', 'point')} className="flex flex-col items-center gap-2 text-base font-medium">
                    <span className={`flex h-14 w-14 items-center justify-center rounded-full ${copied === 'copied' ? 'bg-emerald-500 text-white' : 'bg-white text-[#4338ca]'}`}>{copied === 'copied' ? <Check className="h-6 w-6" /> : <Copy className="h-6 w-6" />}</span>
                    {copied === 'copied' ? 'Copied!' : copied === 'failed' ? "Couldn't copy" : 'Copy score'}
                  </button>
                  <button type="button" onClick={() => setSharing(true)} onPointerEnter={() => react('share', 'Aww… you want to show me off? I am blushing!', 'shy', 'shy')} className="flex flex-col items-center gap-2 text-base font-medium">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#4338ca]"><Share2 className="h-6 w-6" /></span>
                    Share via
                  </button>
                </div>
                {!atEnd && onNext && (
                  <button type="button" onClick={onNext} onPointerEnter={() => react('next', 'Yes! Next level — you have got this!', 'proud', 'cheer')} autoFocus className="mx-auto mt-6 inline-flex min-h-12 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-black text-base font-bold text-white">
                    <Play className="h-4 w-4 fill-current" /> Next level <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>

              {more.length > 0 && (
                <div className="mx-auto mt-8 w-full max-w-lg pb-36 sm:pb-44 lg:max-w-3xl">
                  {/* Each game is its own card on the backdrop (2026-11-30, the user): no box around them all. */}
                  <section>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-xl font-black sm:text-2xl">Dive into more games</h3>
                      <span className="shrink-0 text-xs font-bold text-white/70">Swipe →</span>
                    </div>
                    <ul className="-mx-4 mt-3 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pt-1 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6">
                      {more.map((g, i) => (
                        <li key={g.id} onPointerEnter={() => react(`game-${g.id}`, `Ooh, ${g.title}! Good pick!`, 'excited', 'cheer')} className="flex w-44 shrink-0 snap-start flex-col overflow-hidden rounded-3xl bg-white text-slate-900 shadow-xl ring-1 ring-white/20 transition-transform hover:-translate-y-1 sm:w-48">
                          {/* The game's own card picture, as on the games page. */}
                          <span className="flex h-28 w-full items-center justify-center overflow-hidden bg-slate-100">
                            {cardArt(g.id, g.section) ? <img src={cardArt(g.id, g.section)} alt="" loading="lazy" className="h-full w-full object-cover" /> : <GameThumb id={g.id} className="h-full w-full" />}
                          </span>
                          <span className="flex flex-1 flex-col p-3">
                            <span className="block truncate text-base font-bold">{g.title}</span>
                            <span className="block truncate text-xs text-slate-500">{CAT_NAME[g.category]}</span>
                            <button type="button" onClick={() => openGame(g.id)} className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full py-2 text-sm font-bold text-white ${SOLVE_TONES[i % SOLVE_TONES.length]}`}><Play className="h-3.5 w-3.5 fill-current" /> Solve</button>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <button type="button" onClick={seeLeaderboard} className="mx-auto mt-1 flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-white ring-1 ring-white/40 hover:bg-white/10">
                      See full leaderboard <ArrowRight className="h-4 w-4" />
                    </button>
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {/* The mascot's floor: the page's own dark colour over the bottom of the screen, so the cards pass under it. */}
      {onStage && <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-[191] h-32 bg-gradient-to-b from-transparent via-[#0d0f24] via-25% to-[#0d0f24] sm:h-40" />}
      {sharing && <ShareCard title={title} level={level} secs={secs} stars={stars} people={people} link={link} badge={title_} onClose={() => setSharing(false)} />}
    </Portal>
  );
}
