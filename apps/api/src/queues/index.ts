import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

const connection = { url: env.REDIS_URL };

export const transactionQueue = new Queue('transaction-processing', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

export const bundleDetectionQueue = new Queue('bundle-detection', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

export const alertQueue = new Queue('alert-dispatch', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 5000 },
  },
});

export async function enqueueTransaction(
  tx: HeliusEnhancedTransaction
): Promise<void> {
  await transactionQueue.add('process-tx', tx, {
    jobId: tx.signature, // deduplication key
  });
  logger.debug({ signature: tx.signature }, 'Enqueued transaction');
}

export async function enqueueBundleCheck(data: {
  tokenMint: string;
  block: number;
  walletAddress: string;
  signature: string;
}): Promise<void> {
  await bundleDetectionQueue.add('check-bundle', data, {
    jobId: `bundle-${data.tokenMint}-${data.block}`,
  });
  logger.debug({ tokenMint: data.tokenMint, block: data.block }, 'Enqueued bundle check');
}
