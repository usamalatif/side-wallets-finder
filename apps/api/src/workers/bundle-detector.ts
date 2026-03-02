import { Worker, Job } from 'bullmq';
import { env } from '../config/env.js';
import { detectBundle } from '../services/detection/bundle.js';
import { logger } from '../lib/logger.js';

export function createBundleDetectorWorker() {
  const worker = new Worker(
    'bundle-detection',
    async (job: Job) => {
      const { tokenMint, block, walletAddress } = job.data;

      logger.debug(
        { tokenMint, block, walletAddress },
        'Processing bundle detection'
      );

      await detectBundle(tokenMint, BigInt(block), walletAddress);
    },
    {
      connection: { url: env.REDIS_URL },
      concurrency: 3,
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ err, jobId: job?.id }, 'Bundle detector job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Bundle detector worker error');
  });

  return worker;
}
