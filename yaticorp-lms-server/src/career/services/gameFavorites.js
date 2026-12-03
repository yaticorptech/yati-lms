/**
 * Favourite players in Games (2026-11-21). See models/GameFavorite.js.
 *
 *   peerQuery(user)           who counts as a peer: the same organisation, else the same institution, else nobody
 *   list(user)                { notify, favorites: [{ id, name, profilePicture }] }
 *   setFavorite(user, id, on) adds or removes one peer (404 when the id is not an active peer)
 *   setNotify(user, on)
 *   notifyFavoriters(userId, gameId, level)
 *                             after a level is cleared: one bell notification to each student who has this player as a
 *                             favourite and notify on — at most one per (student, player, game, day).
 */
const User = require('../models/User');
const GameFavorite = require('../models/GameFavorite');
const Notification = require('../models/Notification');

const MAX_FAVORITES = 50;

const peerQuery = (u) => (u?.organizationId ? { organizationId: u.organizationId } : u?.institution ? { institution: u.institution } : null);

const fail = (status, message) => Object.assign(new Error(message), { status });

async function list(user) {
  const { publicName } = require('../controllers/gameController');
  const doc = await GameFavorite.findOne({ userId: user._id }).lean();
  const ids = doc?.favorites || [];
  const users = ids.length ? await User.find({ _id: { $in: ids }, status: 'active' }).select('name profilePicture').lean() : [];
  const by = new Map(users.map((u) => [String(u._id), u]));
  const favorites = ids.map(String).filter((id) => by.has(id)).map((id) => ({ id, name: publicName(by.get(id).name), profilePicture: by.get(id).profilePicture || '' }));
  return { notify: doc ? doc.notify !== false : true, favorites };
}

async function setFavorite(user, otherId, on) {
  const q = peerQuery(user);
  if (!q) throw fail(400, 'Favourites need an organisation or institution on your account.');
  if (String(otherId) === String(user._id)) throw fail(400, 'You cannot add yourself.');
  const peer = await User.findOne({ ...q, _id: otherId, status: 'active' }).select('_id').lean().catch(() => null);
  if (!peer) throw fail(404, 'That player is not in your organisation.');
  if (on) {
    const doc = await GameFavorite.findOne({ userId: user._id }).select('favorites').lean();
    if ((doc?.favorites?.length || 0) >= MAX_FAVORITES && !doc.favorites.some((f) => String(f) === String(peer._id))) {
      throw fail(400, `You can have up to ${MAX_FAVORITES} favourites.`);
    }
    await GameFavorite.updateOne({ userId: user._id }, { $addToSet: { favorites: peer._id } }, { upsert: true });
  } else {
    await GameFavorite.updateOne({ userId: user._id }, { $pull: { favorites: peer._id } });
  }
  return list(user);
}

async function setNotify(user, on) {
  await GameFavorite.updateOne({ userId: user._id }, { $set: { notify: Boolean(on) } }, { upsert: true });
  return list(user);
}

/** Never throws: a failed notification must not fail the player's save. */
async function notifyFavoriters(userId, gameId, level) {
  try {
    const fans = await GameFavorite.find({ favorites: userId, notify: { $ne: false } }).select('userId').lean();
    if (!fans.length) return 0;
    const { publicName } = require('../controllers/gameController');
    const { catalogGame } = require('../data/gameCatalog');
    const player = await User.findById(userId).select('name').lean();
    const title = catalogGame(gameId)?.title || gameId.replace(/-/g, ' ');
    const name = publicName(player?.name);
    const day = new Date().toISOString().slice(0, 10);
    let sent = 0;
    for (const f of fans) {
      const featureKey = `game-fav:${userId}:${gameId}:${day}`;
      const r = await Notification.updateOne(
        { userId: f.userId, featureKey },
        { $setOnInsert: { userId: f.userId, featureKey, type: 'game', link: '/games', title: `${name} is playing ${title}`, message: `${name} just cleared level ${level} of ${title}. Can you beat it?` } },
        { upsert: true }
      );
      if (r.upsertedCount) sent += 1;
    }
    return sent;
  } catch (err) {
    console.error('[games] favourite notification failed:', err.message);
    return 0;
  }
}

module.exports = { peerQuery, list, setFavorite, setNotify, notifyFavoriters, MAX_FAVORITES };
