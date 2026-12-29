/**
 * How each X3 Store app is drawn: its icon and its colour. Shared by the store
 * screen (X3StoreDemo) and the row of installed apps on Home (HomeApps).
 */
import { Gamepad2, Globe, GraduationCap, Lightbulb, Mic, Trophy } from 'lucide-react';

export const ICON = { games: Gamepad2, multilingo: Globe, ielts: GraduationCap, jobprep: Mic, competitions: Trophy, tips: Lightbulb };

/** Written out in full: Tailwind only keeps class names it can read in the source. */
export const ACCENT = {
    violet: { grad: 'bg-gradient-to-br from-violet-400 to-violet-600 text-white shadow-violet-500/30', tile: 'bg-violet-500 text-white', bar: 'bg-violet-500', seg: 'bg-violet-400', label: 'text-violet-600', ring: '#a78bfa' },
    sky: { grad: 'bg-gradient-to-br from-sky-400 to-sky-600 text-white shadow-sky-500/30', tile: 'bg-sky-500 text-white', bar: 'bg-sky-500', seg: 'bg-sky-400', label: 'text-sky-600', ring: '#38bdf8' },
    rose: { grad: 'bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-rose-500/30', tile: 'bg-rose-500 text-white', bar: 'bg-rose-500', seg: 'bg-rose-400', label: 'text-rose-600', ring: '#fb7185' },
    emerald: { grad: 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-emerald-500/30', tile: 'bg-emerald-500 text-white', bar: 'bg-emerald-500', seg: 'bg-emerald-400', label: 'text-emerald-600', ring: '#34d399' },
    amber: { grad: 'bg-gradient-to-br from-amber-400 to-amber-600 text-white shadow-amber-500/30', tile: 'bg-amber-500 text-white', bar: 'bg-amber-500', seg: 'bg-amber-400', label: 'text-amber-600', ring: '#fbbf24' },
    indigo: { grad: 'bg-gradient-to-br from-indigo-400 to-indigo-600 text-white shadow-indigo-500/30', tile: 'bg-indigo-500 text-white', bar: 'bg-indigo-500', seg: 'bg-indigo-400', label: 'text-indigo-600', ring: '#818cf8' }
};
