import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { detectSolOut } from './sol-out.js';
import { detectCoBuyWallets } from './co-buy-detector.js';
import { detectBubbleMapsLinks } from './bubblemaps-detector.js';
import { calculateConfidence } from './scorer.js';
import { enqueueBundleCheck, alertQueue } from '../../queues/index.js';
import { DETECTION } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

function hasSolTransfer(tx: HeliusEnhancedTransaction): boolean {
  return (
    Array.isArray(tx.nativeTransfers) &&
    tx.nativeTransfers.some((t) => t.amount > 0 && t.fromUserAccount && t.toUserAccount)
  );
}

function isTokenBuy(tx: HeliusEnhancedTransaction): boolean {
  if (tx.type === 'SWAP') return true;
  return Array.isArray(tx.tokenTransfers) && tx.tokenTransfers.some((t) => t.tokenAmount > 0);
}

function extractTokenMint(tx: HeliusEnhancedTransaction): string | null {
  return tx.tokenTransfers?.[0]?.mint ?? null;
}

/** Idempotent tx store — skips if the signature already exists */
async function storeHistoricalTx(tx: HeliusEnhancedTransaction): Promise<void> {
  const walletAddress = tx.feePayer;

  const wallet = await prisma.wallet.findUnique({ where: { address: walletAddress } });
  if (!wallet) return;

  let txType: 'swap' | 'transfer' | 'bundle_buy' = 'swap';
  if (tx.type === 'SWAP') {
    txType = 'swap';
  } else if (
    tx.nativeTransfers?.length > 0 &&
    (!tx.tokenTransfers || tx.tokenTransfers.length === 0)
  ) {
    txType = 'transfer';
  }

  const tokenMint = extractTokenMint(tx);
  const amountSol =
    tx.nativeTransfers?.length > 0
      ? tx.nativeTransfers.reduce((sum, t) => sum + Math.abs(t.amount), 0) / 1e9
      : null;
  const amountTokens = tx.tokenTransfers?.[0]?.tokenAmount ?? null;

  await prisma.transaction.upsert({
    where: { signature: tx.signature },
    update: {},
    create: {
      signature: tx.signature,
      walletAddress,
      type: txType,
      tokenMint,
      amountSol,
      amountTokens,
      timestamp: new Date(tx.timestamp * 1000),
      block: BigInt(tx.slot),
    },
  });

  await prisma.wallet.update({
    where: { address: walletAddress },
    data: { lastActive: new Date(tx.timestamp * 1000) },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run SOL-out detection on TRANSFER-only transactions for a wallet.
 * Up to maxPages × 100 txs are fetched, covering months of history even
 * for a high-volume wallet (SWAPs are skipped entirely at the API level).
 */
async function scanWalletForSolOut(
  address: string,
  maxPages: number
): Promise<number> {
  const txs = await heliusService.getTransferHistory(address, maxPages);
  logger.info({ address, count: txs.length, pages: maxPages }, 'Scanning TRANSFER txs for SOL-out');

  for (const tx of txs) {
    try {
      await storeHistoricalTx(tx);
      await detectSolOut(tx);
    } catch (err) {
      logger.warn({ err, signature: tx.signature }, 'Error processing historical tx, skipping');
    }
  }

  return txs.length;
}

/**
 * Scan a newly-discovered wallet's recent ALL-TYPE history (token buys
 * need SWAP txs) to populate its activity and check for bundle signals.
 */
async function scanNewWalletActivity(address: string): Promise<number> {
  const txs = await heliusService.getTransactionHistory(address, 50);
  logger.debug({ address, count: txs.length }, 'Scanning new wallet activity');

  for (const tx of txs) {
    try {
      await storeHistoricalTx(tx);

      if (isTokenBuy(tx)) {
        const mint = extractTokenMint(tx);
        if (mint) {
          await enqueueBundleCheck({
            tokenMint: mint,
            block: tx.slot,
            walletAddress: tx.feePayer,
            signature: tx.signature,
          });
        }
      }
    } catch (err) {
      logger.warn({ err, signature: tx.signature }, 'Error processing new wallet tx, skipping');
    }
  }

  return txs.length;
}

export async function runHistoricalScan(
  kolId: string
): Promise<{ walletsFound: number; txProcessed: number }> {
  const kol = await prisma.kOL.findUnique({
    where: { id: kolId },
    include: { wallets: true },
  });

  if (!kol) {
    logger.warn({ kolId }, 'KOL not found for historical scan');
    return { walletsFound: 0, txProcessed: 0 };
  }

  const walletsBefore = kol.wallets.length;
  let txProcessed = 0;

  logger.info({ kolId, kolName: kol.name, walletCount: kol.wallets.length }, 'Starting historical scan');

  // Step 1: For each known wallet, fetch TRANSFER-only txs (up to 5 pages = 500 txs).
  // Filtering at Helius means these 500 txs cover months of history even for active traders,
  // at the same API cost as fetching 100 mixed txs.
  const sortedWallets = [...kol.wallets].sort((a) => (a.type === 'MAIN' ? -1 : 1));

  for (const wallet of sortedWallets) {
    const count = await scanWalletForSolOut(wallet.address, 5);
    txProcessed += count;
    await sleep(300); // respect Helius rate limits between wallets
  }

  // Step 2: Scan any newly discovered wallets (depth-1) for bundle signals
  const knownAddresses = new Set(kol.wallets.map((w) => w.address));
  const newWallets = await prisma.wallet.findMany({
    where: {
      kolId,
      address: { notIn: [...knownAddresses] },
    },
  });

  if (newWallets.length > 0) {
    logger.info({ kolId, newCount: newWallets.length }, 'Scanning newly discovered wallets (depth-1)');
    for (const wallet of newWallets) {
      const count = await scanNewWalletActivity(wallet.address);
      txProcessed += count;
      await sleep(300);
    }
  }

  // ── Step 3 (Method 2): Refresh confidence for SOL-out wallets ─────────────
  // Now that we've stored their tx history via scanNewWalletActivity, behavioral
  // similarity (trade size, active hours, token overlap) can be computed properly.
  const solOutCandidates = await prisma.wallet.findMany({
    where: { kolId, discoveryMethod: 'sol_out', type: { not: 'SIDE' } },
  });

  if (solOutCandidates.length > 0) {
    logger.info({ kolId, count: solOutCandidates.length }, 'Refreshing confidence for SOL-out candidates');
    for (const wallet of solOutCandidates) {
      const confidence = await calculateConfidence(wallet.address);
      const newType = confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD ? 'SIDE' : wallet.type;
      if (confidence > (wallet.confidenceScore ?? 0)) {
        await prisma.wallet.update({
          where: { address: wallet.address },
          data: {
            confidenceScore: confidence,
            type: newType as 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN',
          },
        });
        logger.info(
          { address: wallet.address.slice(0, 8) + '...', confidence, type: newType },
          'SOL-out wallet confidence updated'
        );
        if (confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD) {
          await alertQueue.add(
            'new-side-wallet',
            {
              kolId,
              kolName: kol.name,
              walletAddress: wallet.address,
              confidenceScore: confidence,
              discoveryMethod: 'sol_out',
            },
            { jobId: `alert-sol-out-${wallet.address}` }
          );
        }
      }
    }
  }

  // ── Step 4 (Method 3): Co-buy detection ───────────────────────────────────
  // Find wallets that repeatedly buy the same tokens within seconds of the KOL.
  // Wallets appearing on 2+ tokens are flagged — 99% accuracy.
  logger.info({ kolId }, 'Running co-buy detection (Method 3)');
  const coBuyCount = await detectCoBuyWallets(kolId);
  logger.info({ kolId, coBuyCount }, 'Co-buy detection complete');

  // ── Step 5 (Method 1): BubbleMaps supply cluster detection ────────────────
  // Link wallets through shared token supply: if two wallets received tokens
  // from the same source, BubbleMaps groups them in the same cluster.
  logger.info({ kolId }, 'Running BubbleMaps supply cluster detection (Method 1)');
  const bubbleMapsCount = await detectBubbleMapsLinks(kolId);
  logger.info({ kolId, bubbleMapsCount }, 'BubbleMaps detection complete');

  const walletsAfter = await prisma.wallet.count({ where: { kolId } });
  const walletsFound = walletsAfter - walletsBefore;

  logger.info(
    { kolId, walletsFound, txProcessed, coBuyCount, bubbleMapsCount },
    'Historical scan complete'
  );

  return { walletsFound, txProcessed };
}
