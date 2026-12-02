const { Schema, model } = require('mongoose');

// Single document (key: 'global') holding admin-panel overrides of the game
// config. Anything left unset falls back to the env-based defaults.
const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    game: { type: Schema.Types.Mixed, default: {} },
    announcement: {
      message: { type: String, default: '' },
      type: { type: String, enum: ['info', 'success', 'warning', 'error'], default: 'info' },
      active: { type: Boolean, default: false },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true, minimize: false }
);

module.exports = model('Settings', SettingsSchema);
