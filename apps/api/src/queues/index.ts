import { Queue } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

export const historicalScanQueue = new Queue('historical-scan', {
  connection: { url: env.REDIS_URL },
  defaultJobOptions: {
    attempts: 2,
    backoff: { type: 'exponential', delay: 2000 },
    removeOnComplete: true,   // remove immediately so the same KOL can be re-scanned
    removeOnFail: { count: 50 },
  },
});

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

export async function enqueueHistoricalScan(kolId: string): Promise<string> {
  const job = await historicalScanQueue.add(
    'scan',
    { kolId },
    { jobId: `hist-scan-${kolId}` } // one scan at a time per KOL
  );
  logger.debug({ kolId, jobId: job.id }, 'Enqueued historical scan');
  return job.id!;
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
