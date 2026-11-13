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
        },
      ],
      default: [],
    },
    completedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = model('GameHistory', GameHistorySchema);
