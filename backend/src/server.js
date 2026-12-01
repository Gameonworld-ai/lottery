const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const config = require('./config');
const { connectDB } = require('./config/db');
const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');
const { attachSocket } = require('./sockets');
const gameService = require('./services/gameService');
const settingsService = require('./services/settingsService');

async function bootstrap() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.socketCorsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '256kb' }));
  app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));

  app.use('/api', routes);
  app.get('/', (req, res) =>
    res.json({ status: true, message: 'Lottery Game API', uptime: process.uptime() })
  );

  app.use(errorHandler);

  const httpServer = http.createServer(app);
  const io = attachSocket(httpServer);
  app.set('io', io);

  try {
    await connectDB();
  } catch (err) {
    console.error('[boot] MongoDB connection failed:', err.message);
    console.error('[boot] Set MONGODB_URI in .env to a running MongoDB instance');
    process.exit(1);
  }

  await settingsService.load();
  await gameService.rehydrateTimers(io);

  httpServer.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port}`);
    console.log(`[server] env: ${config.env}`);
    console.log(
      `[server] game interval: ${config.game.intervalHours}h ${config.game.intervalMinutes}m`
    );
    console.log(
      `[server] wallet API: ${
        config.wallet.baseUrl ? config.wallet.baseUrl : 'mock (no external API configured)'
      }`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[boot] fatal error', err);
  process.exit(1);
});
