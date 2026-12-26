/**
 * Brain-games reporting for the super admin (2026-12-22, "add a Games section in the sidebar after Jobs").
 * GET /api/career/admin/games-insights (routes/adminRoutes.js, super admin only). Read-only.
 *
 * Players and stars come from career_game_progress (one row per student per game), activity from the star
 * events (one per level result) and minutes from the daily play time the page reports.
 */
const GameProgress = require('../models/GameProgress');
const GameStarEvent = require('../models/GameStarEvent');
const GamePlayTime = require('../models/GamePlayTime');
const GameProfile = require('../models/GameProfile');
const User = require('../../models/User');
const { dayKey, addDays } = require('../../rewards/config/constants');

const DAY = 864e5;
const TOP = 10;

// 'memory-match' → 'Memory Match' (the titles live in the student app's catalog).
const titleOf = (id) => String(id || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

const gameInsights = async () => {
    const now = Date.now();
    const d7 = new Date(now - 7 * DAY);
    const d30 = new Date(now - 30 * DAY);
    const today = dayKey();
    const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));

    const [totals, games, active7, active30, levels30, byDayEvents, minutes, zones, topRows] = await Promise.all([
        GameProgress.aggregate([{ $group: { _id: null, players: { $addToSet: '$userId' }, stars: { $sum: '$starTotal' }, cleared: { $sum: '$cleared' } } }]),
        GameProgress.aggregate([
            { $group: { _id: '$gameId', players: { $sum: 1 }, stars: { $sum: '$starTotal' }, cleared: { $sum: '$cleared' } } },
            { $sort: { players: -1, stars: -1 } }
        ]),
        GameStarEvent.distinct('userId', { createdAt: { $gte: d7 } }),
        GameStarEvent.distinct('userId', { createdAt: { $gte: d30 } }),
        GameStarEvent.countDocuments({ createdAt: { $gte: d30 } }),
        GameStarEvent.aggregate([
            { $match: { createdAt: { $gte: new Date(now - 15 * DAY) } } },
            { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, count: { $sum: 1 } } }
        ]),
        GamePlayTime.aggregate([
            { $match: { day: { $gte: days[0] } } },
            { $group: { _id: '$day', seconds: { $sum: '$seconds' }, players: { $sum: 1 } } }
        ]),
        GameProfile.aggregate([{ $group: { _id: '$level', count: { $sum: 1 } } }]),
        GameProgress.aggregate([
            { $group: { _id: '$userId', stars: { $sum: '$starTotal' }, cleared: { $sum: '$cleared' }, games: { $sum: 1 }, lastAt: { $max: '$updatedAt' } } },
            { $sort: { stars: -1, cleared: -1 } },
            { $limit: TOP }
        ])
    ]);

    const t = totals[0] || { players: [], stars: 0, cleared: 0 };
    const levelsByDay = new Map(byDayEvents.map((d) => [d._id, d.count]));
    const timeByDay = new Map(minutes.map((m) => [m._id, m]));
    const fortnightSeconds = minutes.reduce((n, m) => n + m.seconds, 0);
    const playerDays = minutes.reduce((n, m) => n + m.players, 0);

    const users = await User.find({ _id: { $in: topRows.map((r) => r._id) } }, { name: 1, cardNumber: 1 }).lean();
    const who = new Map(users.map((u) => [String(u._id), u]));

    return {
        totals: {
            players: t.players.length,
            active7: active7.length,
            active30: active30.length,
            stars: t.stars,
            levelsCleared: t.cleared,
            levels30,
            minutes14: Math.round(fortnightSeconds / 60),
            avgMinutes: playerDays ? Math.round(fortnightSeconds / 60 / playerDays) : 0,
            gamesPlayed: games.length
        },
        zones: { school: zones.find((z) => z._id === 'school')?.count || 0, college: zones.find((z) => z._id === 'college')?.count || 0 },
        byDay: days.map((day) => ({ day, levels: levelsByDay.get(day) || 0, minutes: Math.round((timeByDay.get(day)?.seconds || 0) / 60), players: timeByDay.get(day)?.players || 0 })),
        games: games.map((g) => ({ id: g._id, name: titleOf(g._id), players: g.players, stars: g.stars, cleared: g.cleared })),
        top: topRows.map((r) => {
            const u = who.get(String(r._id));
            return { id: String(r._id), name: u?.name || 'Deleted student', card: u?.cardNumber || '', stars: r.stars, cleared: r.cleared, games: r.games, lastAt: r.lastAt };
        })
    };
};

module.exports = { gameInsights };
