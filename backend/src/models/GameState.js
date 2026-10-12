const { Schema, model } = require('mongoose');

const PurchaseSchema = new Schema(
  {
    number: { type: Number, required: true },
    betUuid: { type: String },
    userUuid: { type: String, required: true },
    userName: { type: String, default: '' },
    purchasedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const GameStateSchema = new Schema(
  {
    gameSessionUuid: { type: String, required: true, index: true },
    roundId: { type: String, required: true },
    purchasedNumbers: { type: [PurchaseSchema], default: [] },
    deadline: { type: Date, default: null },
    sessionStartTime: { type: Date, default: Date.now },
    poolAmount: { type: Number, default: 0 },
    timerStarted: { type: Boolean, default: false },
    completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

GameStateSchema.index({ gameSessionUuid: 1, completed: 1 });

module.exports = model('GameState', GameStateSchema);
