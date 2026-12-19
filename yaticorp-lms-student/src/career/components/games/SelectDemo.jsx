import { useEffect, useState } from 'react';

/**
 * A tiny hand that shows how to pick a word in a letter grid (2026-12-19, the user: on a phone, at level 1, show one
 * word being selected "like a demo with small tiny hands"). It presses the word's first letter, drags to its last,
 * lifts, and repeats until the player touches the grid.
 *
 *   <div ref={box} className="relative"> …the grid… <SelectDemo boxRef={box} from='[data-cell="0,0"]' to='[data-cell="0,2"]' active={!touched} /></div>
 *
 * `from` and `to` are selectors of the two cells inside the box. Drawn over the grid, it takes no taps.
 */
const CSS = `
@keyframes sd-hand { 0% { opacity: 0; transform: translate(var(--x0), var(--y0)) scale(1.25); } 12% { opacity: 1; transform: translate(var(--x0), var(--y0)) scale(1.25); } 22% { opacity: 1; transform: translate(var(--x0), var(--y0)) scale(1); } 68% { opacity: 1; transform: translate(var(--x1), var(--y1)) scale(1); } 82% { opacity: 1; transform: translate(var(--x1), var(--y1)) scale(1.25); } 100% { opacity: 0; transform: translate(var(--x1), var(--y1)) scale(1.25); } }
@keyframes sd-trail { 0%, 22% { opacity: 0; clip-path: inset(0 100% 0 0 round 999px); } 24% { opacity: 1; clip-path: inset(0 100% 0 0 round 999px); } 68%, 86% { opacity: 1; clip-path: inset(0 0 0 0 round 999px); } 100% { opacity: 0; clip-path: inset(0 0 0 0 round 999px); } }
@media (prefers-reduced-motion: reduce) { .sd-hand, .sd-trail { animation-duration: 6s !important; } }`;

export default function SelectDemo({ boxRef, from, to, active = true, label = 'Drag across the word' }) {
  const [g, setG] = useState(null);

  useEffect(() => {
    if (!active) return undefined;
    const measure = () => {
      const box = boxRef.current;
      const a = box?.querySelector(from);
      const b = box?.querySelector(to);
      if (!box || !a || !b) { setG(null); return; }
      const o = box.getBoundingClientRect();
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      // getBoundingClientRect is in zoomed pixels; offsetWidth is not — their ratio undoes any CSS zoom on the board.
      const z = box.offsetWidth ? o.width / box.offsetWidth : 1;
      const p = (r) => ({ x: (r.left + r.width / 2 - o.left) / z, y: (r.top + r.height / 2 - o.top) / z });
      setG({ a: p(ra), b: p(rb), cell: Math.min(ra.width, ra.height) / z, h: o.height / z });
    };
    measure();
    const t = setTimeout(measure, 350); // once the board has settled
    window.addEventListener('resize', measure);
    return () => { clearTimeout(t); window.removeEventListener('resize', measure); };
  }, [boxRef, from, to, active]);

  if (!active || !g) return null;
  const dx = g.b.x - g.a.x;
  const dy = g.b.y - g.a.y;
  const len = Math.hypot(dx, dy);
  const thick = g.cell * 0.82;
  // The caption goes under the word, or above it when the word sits low in the grid (it would fall off the board).
  const low = Math.max(g.a.y, g.b.y) > g.h * 0.6;
  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden data-select-demo>
      <style>{CSS}</style>
      <span className="sd-trail absolute rounded-full bg-indigo-500/35 ring-2 ring-indigo-500"
        style={{ left: g.a.x - thick / 2, top: g.a.y - thick / 2, width: len + thick, height: thick, transformOrigin: `${thick / 2}px ${thick / 2}px`, transform: `rotate(${Math.atan2(dy, dx)}rad)`, animation: 'sd-trail 2.6s ease-in-out infinite' }} />
      <span className="sd-hand absolute top-0 left-0 text-3xl leading-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]"
        style={{ '--x0': `${g.a.x - 12}px`, '--y0': `${g.a.y - 2}px`, '--x1': `${g.b.x - 12}px`, '--y1': `${g.b.y - 2}px`, animation: 'sd-hand 2.6s ease-in-out infinite' }}>👆</span>
      <span className="absolute left-1/2 -translate-x-1/2 rounded-full bg-indigo-600 px-3 py-1 text-[0.7rem] font-black whitespace-nowrap text-white shadow-lg"
        style={{ top: low ? Math.min(g.a.y, g.b.y) - g.cell * 0.75 - 26 : Math.max(g.a.y, g.b.y) + g.cell * 0.75 }}>{label}</span>
    </div>
  );
}
