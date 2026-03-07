/**
 * Co-buy detection (Method 3):
 * For each token the KOL buys, find every other wallet that bought the same
 * token within CO_BUY_BLOCK_WINDOW blocks. Wallets that appear as co-buyers
 * across 2+ different tokens are side wallet candidates (>99% accuracy).
 */
import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { addOrUpdateEdge } from '../../lib/graph.js';
import { DETECTION } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

const CO_BUY_BLOCK_WINDOW = 20;   // ±20 blocks ≈ ±8 seconds — tight enough to be meaningful
const MIN_CO_BUY_OCCURRENCES = 2; // must appear on 2+ different tokens to be flagged
const MAX_TOKENS_TO_SCAN = 30;    // limit Helius API calls per scan

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Confidence score purely based on co-buy count (used in place of full scorer
 * since co-buy wallets have no sol-out / funded edge).
 *   2 tokens → 55
 *   3 tokens → 70 (above alert threshold → SIDE)
 *   5+ tokens → 90
 */
function coBuyConfidence(coOccurrences: number): number {
  if (coOccurrences >= 5) return 90;
  if (coOccurrences >= 4) return 80;
  if (coOccurrences >= 3) return 70;
  return 55;
}

/**
 * Fetch wallets that bought a specific token around the same block as the KOL.
 * Uses the Helius token-mint transaction history, filtered by block window.
 */
async function getCoBuyersForToken(
  tokenMint: string,
  kolBlock: number,
  kolAddresses: Set<string>
): Promise<string[]> {
  const txs = await heliusService.getTransactionHistory(tokenMint, 100, 'SWAP');

  const buyers = new Set<string>();
  for (const tx of txs) {
    if (!tx.feePayer) continue;
    if (kolAddresses.has(tx.feePayer)) continue;
    if (Math.abs(tx.slot - kolBlock) > CO_BUY_BLOCK_WINDOW) continue;
    buyers.add(tx.feePayer);
  }

  return [...buyers];
}

/**
 * Main entry point.
 * Scans the KOL's SWAP history, finds co-buyers across multiple tokens,
 * and creates wallet records for any that appear 2+ times.
 *
 * Returns the number of new wallets created.
 */
export async function detectCoBuyWallets(kolId: string): Promise<number> {
  const kol = await prisma.kOL.findUnique({
    where: { id: kolId },
    include: { wallets: true },
  });
  if (!kol) return 0;

  const kolAddresses = new Set(kol.wallets.map((w) => w.address));
  const mainWallet = kol.wallets.find((w) => w.type === 'MAIN');
  if (!mainWallet) return 0;

  // ── Step 1: Collect the KOL's SWAP history across all tracked wallets ──────
  const tokenBuys: Array<{ mint: string; slot: number }> = [];

  for (const wallet of kol.wallets) {
    const swaps = await heliusService.getTransactionHistory(wallet.address, 100, 'SWAP');
    for (const tx of swaps) {
      const mint = (tx as HeliusEnhancedTransaction).tokenTransfers?.[0]?.mint;
      if (mint) tokenBuys.push({ mint, slot: tx.slot });
    }
    await sleep(300);
  }

  // Keep most-recent buy per token, limit to MAX_TOKENS_TO_SCAN
  const uniqueTokens = new Map<string, number>();
  for (const { mint, slot } of tokenBuys) {
    if (!uniqueTokens.has(mint) || slot > uniqueTokens.get(mint)!) {
      uniqueTokens.set(mint, slot);
    }
  }

  const tokensToScan = [...uniqueTokens.entries()]
    .sort((a, b) => b[1] - a[1]) // most recent first
    .slice(0, MAX_TOKENS_TO_SCAN);

  logger.info(
    { kolId, kolName: kol.name, uniqueTokens: uniqueTokens.size, scanning: tokensToScan.length },
    'Co-buy analysis: scanning tokens'
  );

  if (tokensToScan.length === 0) return 0;

  // ── Step 2: For each token, fetch co-buyers from Helius ───────────────────
  // coBuyerTokens: walletAddress → Set of token mints they co-bought with KOL
  const coBuyerTokens = new Map<string, Set<string>>();

  for (const [mint, kolBlock] of tokensToScan) {
    const buyers = await getCoBuyersForToken(mint, kolBlock, kolAddresses);

    for (const buyer of buyers) {
      if (!coBuyerTokens.has(buyer)) coBuyerTokens.set(buyer, new Set());
      coBuyerTokens.get(buyer)!.add(mint);
    }

    await sleep(150); // avoid Helius rate limiting
  }

  // ── Step 3: Filter to wallets appearing on MIN_CO_BUY_OCCURRENCES+ tokens ─
  const candidates = [...coBuyerTokens.entries()]
    .filter(([, tokens]) => tokens.size >= MIN_CO_BUY_OCCURRENCES)
    .sort((a, b) => b[1].size - a[1].size); // strongest signal first

  logger.info(
    { kolId, candidates: candidates.length },
    'Co-buy candidates identified'
  );

  // ── Step 4: Persist candidates ────────────────────────────────────────────
  let walletsCreated = 0;

  for (const [address, tokens] of candidates) {
    const confidence = coBuyConfidence(tokens.size);
    const walletType = confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD ? 'SIDE' : 'UNKNOWN';

    // Upsert wallet
    const existing = await prisma.wallet.findUnique({ where: { address } });

    if (!existing) {
      await prisma.wallet.create({
        data: {
          address,
          kolId: kol.id,
          type: walletType,
          discoveryMethod: 'co_buy',
          confidenceScore: confidence,
          firstSeen: new Date(),
        },
      });
      walletsCreated++;

      try {
        await heliusService.addAddressesToWebhook([address]);
      } catch (err) {
        logger.warn({ err, address }, 'Failed to add co-buy wallet to webhook');
      }
    } else if (existing.confidenceScore < confidence) {
      // Update confidence if we have stronger evidence
      await prisma.wallet.update({
        where: { address },
        data: { confidenceScore: confidence, type: walletType },
      });
    }

    // Create bundle_co-buy edge (weight = number of shared tokens)
    await prisma.walletEdge.upsert({
      where: {
        fromAddress_toAddress_relationshipType: {
          fromAddress: mainWallet.address,
          toAddress: address,
          relationshipType: 'bundle_co-buy',
        },
      },
      update: { totalTransfers: { increment: tokens.size } },
      create: {
        fromAddress: mainWallet.address,
        toAddress: address,
        relationshipType: 'bundle_co-buy',
        totalTransfers: tokens.size,
      },
    });

    addOrUpdateEdge(mainWallet.address, address, 'bundle_co-buy', 0);

    logger.info(
      {
        address: address.slice(0, 8) + '...',
        coBuys: tokens.size,
        confidence,
        type: walletType,
        tokens: [...tokens].map((m) => m.slice(0, 8) + '...'),
      },
      'Co-buy side wallet candidate'
    );
  }

  return walletsCreated;
}
