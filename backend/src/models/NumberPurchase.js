const { Schema, model } = require('mongoose');

const NumberPurchaseSchema = new Schema(
  {
    gameSessionUuid: { type: String, required: true, index: true },
    roundId: { type: String, required: true, index: true },
    number: { type: Number, required: true },
    betUuid: { type: String, index: true },
    userUuid: { type: String, required: true, index: true },
    userName: { type: String, default: '' },
    amount: { type: Number, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

NumberPurchaseSchema.index(
  { gameSessionUuid: 1, roundId: 1, number: 1 },
  { unique: true }
);

module.exports = model('NumberPurchase', NumberPurchaseSchema);
