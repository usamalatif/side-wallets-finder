import { Worker, Job } from 'bullmq';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { sendTelegramAlert } from '../services/telegram.js';
import {
  emitNewSideWallet,
  emitBundleDetected,
  emitTrade,
} from '../services/socketEmitter.js';
import { TIER_LIMITS } from '@shadowtrack/shared';
import { alertQueue } from '../queues/index.js';
import { logger } from '../lib/logger.js';
import type { SubscriptionTier } from '@shadowtrack/shared';

export function createAlertDispatcherWorker() {
  const worker = new Worker(
    'alert-dispatch',
    async (job: Job) => {
      const alertType =
        job.name === 'new-side-wallet'
          ? 'new_side_wallet'
          : job.name === 'bundle-detected'
            ? 'bundle'
            : 'trade';

      logger.debug({ alertType, jobId: job.id }, 'Dispatching alert');

      // 1. Find all matching alert configs
      const orConditions: Array<Record<string, unknown>> = [
        { kolId: null, walletAddress: null }, // "watch all" configs
      ];

      if (job.data.kolId) {
        orConditions.push({ kolId: job.data.kolId });
      }
      if (job.data.walletAddress) {
        orConditions.push({ walletAddress: job.data.walletAddress });
      }

      const configs = await prisma.alertConfig.findMany({
        where: {
          active: true,
          alertTypes: { has: alertType },
          OR: orConditions,
        },
        include: { user: true },
      });

      // 2. Send alerts to each matching user
      for (const config of configs) {
        const tier = config.user.tier as SubscriptionTier;
        const tierLimit = TIER_LIMITS[tier];

        // Check minimum SOL threshold
        if (
          job.data.amountSol &&
          job.data.amountSol < config.minSolThreshold
        ) {
          continue;
        }

        // Apply alert delay for free users
        if (tierLimit.alertDelay > 0 && !job.name.startsWith('delayed-')) {
          await alertQueue.add(
            `delayed-${job.name}`,
            {
              ...job.data,
              userId: config.user.id,
              chatId: config.user.telegramChatId,
            },
            {
              delay: tierLimit.alertDelay * 1000,
              jobId: `delayed-${job.id}-${config.user.id}`,
            }
          );
          continue;
        }

        // Send Telegram notification if linked
        if (config.user.telegramChatId) {
          try {
            await sendTelegramAlert(
              config.user.telegramChatId,
              alertType,
              job.data
            );
          } catch (err) {
            logger.error(
              { err, chatId: config.user.telegramChatId },
              'Failed to send Telegram alert'
            );
          }
        }
      }

      // 3. Always emit Socket.io event (real-time for dashboard)
      if (alertType === 'new_side_wallet') {
        emitNewSideWallet(job.data);
      } else if (alertType === 'bundle') {
        emitBundleDetected({
          ...job.data,
          tokenSymbol: job.data.tokenSymbol || '',
          knownKolsInvolved: job.data.knownKols?.map(
            (k: { name: string }) => k.name
          ) || [],
        });
      } else if (alertType === 'trade') {
        emitTrade(job.data);
      }
    },
    {
      connection: { url: env.REDIS_URL },
      concurrency: 10,
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ err, jobId: job?.id }, 'Alert dispatcher job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Alert dispatcher worker error');
  });

  return worker;
}
