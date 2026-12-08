const { Schema, model } = require('mongoose');

const GameHistorySchema = new Schema(
  {
    gameSessionUuid: { type: String, required: true, index: true },
    roundId: { type: String, required: true },
    winnerUuid: { type: String, default: null },
    winnerName: { type: String, default: '' },
    winningNumber: { type: Number, default: null },
    poolAmount: { type: Number, default: 0 },
    prizeLkr: { type: Number, default: 0 },
    totalPurchases: { type: Number, default: 0 },
    purchases: {
      type: [
        {
          number: Number,
          betUuid: String,
          userUuid: String,
          userName: String,
          purchasedAt: Date,
          adminGranted: Boolean,
        },
      ],
      default: [],
    },
    // How the round ended: 'timer' | 'admin' | 'admin_forced' | 'void'.
    endedBy: { type: String, default: 'timer' },
    prizeMode: { type: String, default: 'fixed' },
    ticketRevenue: { type: Number, default: 0 },
    voided: { type: Boolean, default: false },
    // The prize was the Weekly gold pawn coin, not a chip/LKR amount.
    goldCoin: { type: Boolean, default: false },
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = model('GameHistory', GameHistorySchema);
