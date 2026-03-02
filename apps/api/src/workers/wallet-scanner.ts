import { Worker, Job } from 'bullmq';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { detectSolOut } from '../services/detection/sol-out.js';
import { enqueueBundleCheck } from '../queues/index.js';
import { logger } from '../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

function hasSolTransfer(tx: HeliusEnhancedTransaction): boolean {
  return (
    Array.isArray(tx.nativeTransfers) &&
    tx.nativeTransfers.some((t) => t.amount > 0 && t.fromUserAccount && t.toUserAccount)
  );
}

function isTokenBuy(tx: HeliusEnhancedTransaction): boolean {
  if (tx.type === 'SWAP') return true;
  return (
    Array.isArray(tx.tokenTransfers) &&
    tx.tokenTransfers.some((t) => t.tokenAmount > 0)
  );
}

function classifyTransaction(
  tx: HeliusEnhancedTransaction
): 'swap' | 'transfer' | 'bundle_buy' {
  if (tx.type === 'SWAP') return 'swap';
  if (
    tx.nativeTransfers?.length > 0 &&
    (!tx.tokenTransfers || tx.tokenTransfers.length === 0)
  ) {
    return 'transfer';
  }
  return 'swap';
}

function extractTokenMint(tx: HeliusEnhancedTransaction): string | null {
  if (tx.tokenTransfers?.length > 0) {
    return tx.tokenTransfers[0].mint;
  }
  return null;
}

function extractSolAmount(tx: HeliusEnhancedTransaction): number | null {
  if (tx.nativeTransfers?.length > 0) {
    const total = tx.nativeTransfers.reduce((sum, t) => sum + Math.abs(t.amount), 0);
    return total / 1e9;
  }
  return null;
}

function extractTokenAmount(tx: HeliusEnhancedTransaction): number | null {
  if (tx.tokenTransfers?.length > 0) {
    return tx.tokenTransfers[0].tokenAmount;
  }
  return null;
}

async function storeTransaction(tx: HeliusEnhancedTransaction): Promise<void> {
  const type = classifyTransaction(tx);
  const walletAddress = tx.feePayer;
  const tokenMint = extractTokenMint(tx);
  const amountSol = extractSolAmount(tx);
  const amountTokens = extractTokenAmount(tx);

  // Only store if the wallet is being tracked
  const wallet = await prisma.wallet.findUnique({
    where: { address: walletAddress },
  });
  if (!wallet) return;

  await prisma.transaction.upsert({
    where: { signature: tx.signature },
    update: {},
    create: {
      signature: tx.signature,
      walletAddress,
      type,
      tokenMint,
      amountSol,
      amountTokens,
      timestamp: new Date(tx.timestamp * 1000),
      block: BigInt(tx.slot),
    },
  });

  // Update wallet lastActive
  await prisma.wallet.update({
    where: { address: walletAddress },
    data: { lastActive: new Date(tx.timestamp * 1000) },
  });
}

export function createWalletScannerWorker() {
  const worker = new Worker(
    'transaction-processing',
    async (job: Job) => {
      const tx = job.data as HeliusEnhancedTransaction;

      logger.debug({ signature: tx.signature, type: tx.type }, 'Processing transaction');

      // Step 1: Store the transaction
      await storeTransaction(tx);

      // Step 2: Check for SOL-out pattern
      if (hasSolTransfer(tx)) {
        await detectSolOut(tx);
      }

      // Step 3: Check for token buy (potential bundle candidate)
      if (isTokenBuy(tx)) {
        const tokenMint = extractTokenMint(tx);
        if (tokenMint) {
          await enqueueBundleCheck({
            tokenMint,
            block: tx.slot,
            walletAddress: tx.feePayer,
            signature: tx.signature,
          });
        }
      }
    },
    {
      connection: { url: env.REDIS_URL },
      concurrency: 5,
    }
  );

  worker.on('failed', (job, err) => {
    logger.error({ err, jobId: job?.id }, 'Wallet scanner job failed');
  });

  worker.on('error', (err) => {
    logger.error({ err }, 'Wallet scanner worker error');
  });

  return worker;
}
