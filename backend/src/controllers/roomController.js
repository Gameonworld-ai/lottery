const gameService = require('../services/gameService');

async function createRoomV2(req, res) {
  try {
    const result = await gameService.createRoomV2({
      room: req.body?.room,
      players: req.body?.players || [],
      io: req.app.get('io'),
    });
    res.status(200).json({
      status: true,
      message: 'success (room created)',
      payload: {
        
        gameSessionUuid: result.gameSessionUuid,
        gameStateId: result.gameStateId,
        name: result.name,
        createDate: result.createDate,
        links: result.links,
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({
      status: false,
      message: err.message || 'Failed to create room',
    });
  }
}

module.exports = { createRoomV2 };
