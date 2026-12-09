const mongoose = require('mongoose');

/**
 * A student's favourite players in Games (2026-11-21, the user: the win screen's "Add favorites — never miss when your
 * favorites play"). Favourites are people from the student's own organisation (or institution). When a favourite
 * clears a level, the student gets a bell notification (services/gameFavorites.js), unless `notify` is off.
 */
const gameFavoriteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  favorites: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
  notify: { type: Boolean, default: true }
}, { timestamps: true });

gameFavoriteSchema.index({ favorites: 1 });

module.exports = mongoose.models.GameFavorite || mongoose.model('GameFavorite', gameFavoriteSchema, 'career_game_favorites');
