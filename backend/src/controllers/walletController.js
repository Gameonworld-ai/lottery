const walletService = require('../services/walletService');

async function getBalance(req, res) {
  const userUuid = req.query.uuid || req.query.userUuid;
  if (!userUuid) {
    return res.status(400).json({ status: false, message: 'uuid is required' });
  }
  try {
    const result = await walletService.getBalance(userUuid);
    res.json({
      status: true,
      payload: { uuid: userUuid, balance: result.balance, mock: result.mock },
    });
  } catch (err) {
    res.status(502).json({ status: false, message: err.message });
  }
}

module.exports = { getBalance };
