const { Schema, model } = require('mongoose');

const PurchaseSchema = new Schema(
  {
    number: { type: Number, required: true },
    betUuid: { type: String },
    userUuid: { type: String, required: true },
    userName: { type: String, default: '' },
    purchasedAt: { type: Date, default: Date.now },
    // Number handed out from the admin panel (no GameOn bet behind it).
    adminGranted: { type: Boolean, default: false },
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
    // Prize for this round in LKR (snapshot, so a settings change only hits
    // the next round unless the admin applies it to the current one).
    prizeLkr: { type: Number, default: null },
    // 'fixed' = poolAmount is a set prize; 'pool' = poolAmount is
    // poolSeed + ticketRevenue * poolPercent / 100 and grows with every sale.
    prizeMode: { type: String, enum: ['fixed', 'pool'], default: 'fixed' },
    poolPercent: { type: Number, default: 100 },
    poolSeed: { type: Number, default: 0 },
    ticketRevenue: { type: Number, default: 0 },
    lkrPerChip: { type: Number, default: null },
    // Admin pause: timer frozen with this much time left.
    paused: { type: Boolean, default: false },
    pausedRemainingMs: { type: Number, default: null },
    // Admin "rigged" result used when this round is drawn (timer or manual).
    forcedWinningNumber: { type: Number, default: null },
    // Admin per-round purchase lock (on top of the global switch).
    purchasesLocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

GameStateSchema.index({ gameSessionUuid: 1, completed: 1 });

module.exports = model('GameState', GameStateSchema);
