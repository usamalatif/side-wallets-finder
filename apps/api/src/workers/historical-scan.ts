import { Worker, Job } from 'bullmq';
import { env } from '../config/env.js';
import { runHistoricalScan } from '../services/detection/historical-scan.js';
import { emitScanComplete } from '../services/socketEmitter.js';
import { logger } from '../lib/logger.js';

export function createHistoricalScanWorker() {
  const worker = new Worker(
    'historical-scan',
    async (job: Job) => {
      const { kolId } = job.data as { kolId: string };

      logger.info({ kolId, jobId: job.id }, 'Historical scan worker: starting');

      const result = await runHistoricalScan(kolId);

      emitScanComplete(kolId, result);

      logger.info({ kolId, ...result }, 'Historical scan worker: done');
    },
    {
      connection: { url: env.REDIS_URL },
      concurrency: 1, // one scan at a time globally to avoid Helius hammering
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ err, jobId: job?.id, kolId: job?.data?.kolId }, 'Historical scan job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Historical scan worker error');
  });

  return worker;
}
