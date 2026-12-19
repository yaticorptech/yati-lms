/**
 * The one place XP is written. Career Path's addXP funnels through here too,
 * so every XP source lands in the ledger the leaderboard is summed from and
 * every level is computed from the same admin thresholds.
 */
const mongoose = require('mongoose');
const User = require('../../models/User');
const { XpTransaction } = require('../models');
const { getConfig, levelFor } = require('./configService');
const { isDuplicate } = require('./tx');
const { notify, celebrate, linkFor } = require('./notify');

/**
 * @param {object} p
 * @param {string|ObjectId} p.userId
 * @param {number} p.amount           positive XP to add
 * @param {string} p.source           activity type or 'career' / 'streak' / 'admin'
 * @param {string} [p.refId]          natural key for idempotency (lesson id, quiz id…)
 * @param {string} [p.courseId]       for course-specific leaderboards
 * @param {string} [p.description]
 * @param {boolean} [p.silent]        skip the "XP earned" notification (callers that batch)
 * @returns {{ duplicate: boolean, xp?: number, level?: number, leveledUp?: boolean, oldLevel?: number }}
 */
const addXp = async ({ userId, amount, source, refId = null, courseId = null, description = '', silent = false }) => {
  amount = Math.round(Number(amount) || 0);
  if (amount <= 0) return { duplicate: false, skipped: true };

  const key = refId ? `${source}:${refId}` : `${source}:${new mongoose.Types.ObjectId().toString()}`;
  let txn;
  try {
    txn = await XpTransaction.create({ userId, amount, source, refId: refId ? String(refId) : null, key, courseId: courseId ? String(courseId) : null, description });
  } catch (err) {
    if (isDuplicate(err)) return { duplicate: true };
    throw err;
  }

  const user = await User.findByIdAndUpdate(userId, { $inc: { xp: amount } }, { returnDocument: 'after', select: 'xp level' });
  if (!user) return { duplicate: false, missingUser: true };

  // Both levels come from XP, not from the stored level: the $inc is atomic,
  // so `user.xp - amount` is exactly what this award started from, and only
  // the award that actually crosses a threshold reports the level-up — two
  // awards landing together used to both read the old stored level and both
  // celebrate the same level.
  const config = await getConfig();
  const level = levelFor(user.xp, config.levelThresholds);
  const oldLevel = levelFor(user.xp - amount, config.levelThresholds);
  // Written only while the XP is still the total this award produced. When a
  // second award lands in between, it holds the later total and writes the
  // level for that; this one stepping aside means the stored level always
  // follows the final XP, never whichever write happened to finish last.
  if (level !== user.level) await User.updateOne({ _id: userId, xp: user.xp }, { $set: { level } });
  await XpTransaction.updateOne({ _id: txn._id }, { $set: { balanceAfter: user.xp } });

  // XP is not turned into wallet money (removed 2026-10-26): it counts for
  // levels, the leaderboard and badges only.

  const leveledUp = level > oldLevel;
  if (!silent) await notify(userId, 'XP earned', `+${amount} XP ${description || `for ${source.replace(/_/g, ' ')}`}.`, await linkFor('progress'));
  if (leveledUp) {
    await notify(userId, 'Level up!', `You reached Level ${level}. Keep going!`, await linkFor('badges'));
    await celebrate(userId, 'level_up', `Level ${level} reached!`, 'Your learning just moved you up a level.', { level, xp: user.xp });
  }
  return { duplicate: false, xp: user.xp, level, oldLevel, leveledUp, amount };
};

/**
 * Spend XP (2026-10-31: Group games' online tables charge their entry fee in XP). Taken only if the student has that
 * much — otherwise INSUFFICIENT_XP — and once per refId. Their level follows the new total.
 */
const spendXp = async ({ userId, amount, source, refId, description = '' }) => {
  amount = Math.round(Number(amount) || 0);
  if (amount <= 0) return { skipped: true };
  const key = `${source}:${refId}`;
  let txn;
  try {
    txn = await XpTransaction.create({ userId, amount: -amount, source, refId: String(refId), key, description });
  } catch (err) {
    if (isDuplicate(err)) return { duplicate: true };
    throw err;
  }
  const user = await User.findOneAndUpdate({ _id: userId, xp: { $gte: amount } }, { $inc: { xp: -amount } }, { returnDocument: 'after', select: 'xp level' });
  if (!user) {
    await XpTransaction.deleteOne({ _id: txn._id });
    throw Object.assign(new Error('Not enough XP.'), { code: 'INSUFFICIENT_XP' });
  }
  const level = levelFor(user.xp, (await getConfig()).levelThresholds);
  if (level !== user.level) await User.updateOne({ _id: userId, xp: user.xp }, { $set: { level } });
  await XpTransaction.updateOne({ _id: txn._id }, { $set: { balanceAfter: user.xp } });
  return { xp: user.xp, level };
};

/*
 * Career Path's own XP (2026-12-18, the user: on Career Path "only Career Path's XP should show, not from other
 * features"). The student's total (user.xp) gathers every section — Multilingo, games, courses; Career Path's pages
 * show only what was earned in Career Path, by these XP sources, and its level by the same thresholds.
 */
const CAREER_XP_SOURCES = ['career', 'career_task', 'career_task_quiz', 'skill_quiz', 'daily_activity', 'scholarship_search',
  'roadmap_milestone', 'task_video_watched', 'career_onboarding', 'day_plan_complete', 'skill_level_up'];
const careerXpOf = async (userId) => {
  const [row] = await XpTransaction.aggregate([
    { $match: { userId: new (require('mongoose').Types.ObjectId)(String(userId)), source: { $in: CAREER_XP_SOURCES } } },
    { $group: { _id: null, xp: { $sum: '$amount' } } }
  ]);
  const xp = Math.max(0, row?.xp || 0);
  return { xp, level: levelFor(xp, (await getConfig()).levelThresholds) };
};

module.exports = { addXp, spendXp, careerXpOf, CAREER_XP_SOURCES };
