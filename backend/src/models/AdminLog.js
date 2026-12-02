const { Schema, model } = require('mongoose');

// Audit trail of every write made through the admin panel.
const AdminLogSchema = new Schema(
  {
    action: { type: String, required: true, index: true },
    operator: { type: String, default: 'admin' },
    gameSessionUuid: { type: String, default: null, index: true },
    params: { type: Schema.Types.Mixed, default: {} },
    ok: { type: Boolean, default: true },
    message: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = model('AdminLog', AdminLogSchema);
