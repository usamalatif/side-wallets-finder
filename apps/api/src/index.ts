import { env } from './config/env.js';
import { createApp } from './app.js';
import { prisma } from './lib/prisma.js';
import { loadGraphFromDB } from './lib/graph.js';
import { heliusService } from './services/helius.js';
import { startWorkers } from './workers/index.js';
import { startTelegramBot } from './services/telegram.js';
import { logger } from './lib/logger.js';

async function bootstrap() {
  logger.info({ env: env.NODE_ENV }, 'Starting ShadowTrack API');

  // 1. Connect to database
  await prisma.$connect();
  logger.info('Database connected');

  // 2. Load wallet graph from DB into memory
  await loadGraphFromDB(prisma);

  // 3. Register Helius webhooks for all tracked wallets
  const trackedWallets = await prisma.wallet.findMany({
    where: { type: { in: ['MAIN', 'SIDE', 'FRESH'] } },
    select: { address: true },
  });

  if (trackedWallets.length > 0) {
    try {
      const addresses = trackedWallets.map((w) => w.address);
      await heliusService.createOrUpdateWebhook(addresses);
      logger.info(
        { count: addresses.length },
        'Helius webhook registered for tracked wallets'
      );
    } catch (err) {
      logger.error({ err }, 'Failed to register Helius webhook (continuing anyway)');
    }
  }

  // 4. Create Express app and start server
  const { httpServer } = createApp();

  httpServer.listen(env.PORT, () => {
    logger.info({ port: env.PORT, url: env.APP_URL }, 'API server running');
  });

  // 5. Start BullMQ workers
  startWorkers();

  // 6. Start Telegram bot
  startTelegramBot();

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Shutting down...');
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start ShadowTrack');
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  logger.error({ err }, 'Unhandled promise rejection (process kept alive)');
});
