/**
 * How each X3 Store app is drawn: its icon and its colour. Shared by the store
 * screen (X3StoreDemo) and the row of installed apps on Home (HomeApps).
 */
import { Gamepad2, Globe, GraduationCap, Mic, Trophy } from 'lucide-react';

export const ICON = { games: Gamepad2, multilingo: Globe, ielts: GraduationCap, jobprep: Mic, competitions: Trophy };

/** Written out in full: Tailwind only keeps class names it can read in the source. */
export const ACCENT = {
    violet: { tile: 'bg-violet-500 text-white', bar: 'bg-violet-500', seg: 'bg-violet-400', ring: '#a78bfa' },
    sky: { tile: 'bg-sky-500 text-white', bar: 'bg-sky-500', seg: 'bg-sky-400', ring: '#38bdf8' },
    rose: { tile: 'bg-rose-500 text-white', bar: 'bg-rose-500', seg: 'bg-rose-400', ring: '#fb7185' },
    emerald: { tile: 'bg-emerald-500 text-white', bar: 'bg-emerald-500', seg: 'bg-emerald-400', ring: '#34d399' },
    amber: { tile: 'bg-amber-500 text-white', bar: 'bg-amber-500', seg: 'bg-amber-400', ring: '#fbbf24' }
};
