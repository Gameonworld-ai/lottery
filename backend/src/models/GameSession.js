const { Schema, model } = require('mongoose');

const PlayerSchema = new Schema(
  {
    name: { type: String, required: true },
    uuid: { type: String, required: true },
    profileImage: { type: String, default: '' },
    ready: { type: Boolean, default: false },
  },
  { _id: false }
);

const GameSessionSchema = new Schema(
  {
    gameSessionUuid: { type: String, required: true, unique: true, index: true },
    name: { type: String },
    gameStateId: { type: Schema.Types.ObjectId, ref: 'GameState' },
    players: { type: [PlayerSchema], default: [] },
    // Admin per-session overrides of the global game settings (round length,
    // price, prize, grid ...). Keys left out inherit the global value.
    settings: { type: Schema.Types.Mixed, default: {} },
    // Shown in the game's session switcher: any registered player can join
    // and bet in a listed session. Platform rooms (createRoomV2) stay unlisted.
    listed: { type: Boolean, default: false, index: true },
    // GameOn gameSessionUuid this game reports to. Lets several games (each
    // with its own rounds / timer / settings) run under ONE platform session:
    // bets are validated and settled against this id. Null = own id.
    platformSessionUuid: { type: String, default: null, index: true },
    // Set on the main (GameOn) session: which of its games a player opening
    // ?gameSessionUuid=<this id> lands on. Null = this session itself.
    defaultGameUuid: { type: String, default: null },
    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: { createdAt: 'createDate', updatedAt: 'updatedAt' }, minimize: false }
);

module.exports = model('GameSession', GameSessionSchema);
