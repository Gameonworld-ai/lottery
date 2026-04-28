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
    name: { type: String, required: true },
    gameStateId: { type: Schema.Types.ObjectId, ref: 'GameState' },
    players: { type: [PlayerSchema], default: [] },
    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: { createdAt: 'createDate', updatedAt: 'updatedAt' } }
);

module.exports = model('GameSession', GameSessionSchema);
