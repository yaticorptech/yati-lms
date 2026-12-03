import { createContext, useContext } from 'react';

/**
 * An individual game being played in a room (2026-11-26; competitions/games/SoloPlayTable.jsx provides it). While
 * it is set, the game plays the room's level instead of the student's own (levels.js useGameProgress), banks
 * nothing in the solo records and reports the level's stars to the room instead (useRecordStars.js), and the frame
 * shows the room's verdict in place of the solo one (GameShell.jsx).
 *
 *   { level, difficulty, levelNo, band, stage, total, attempt,
 *     report(stars),            // the level ended: 0 stars is a failed try
 *     next(), retry(),          // on to the next level; this level again
 *     sync: { status: 'idle' | 'sending' | 'ok' | 'missed' | 'error', error } }
 */
export const GroupPlayContext = createContext(null);
export const useGroupPlay = () => useContext(GroupPlayContext);
