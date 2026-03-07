import { prisma } from '../../lib/prisma.js';
import { walletGraph } from '../../lib/graph.js';
import { CONFIDENCE_WEIGHTS } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';

export async function calculateConfidence(
  walletAddress: string
): Promise<number> {
  let score = 0;

  try {
    // 1. Funded by known KOL? (35 points)
    const fundedEdges = await prisma.walletEdge.findMany({
      where: { toAddress: walletAddress, relationshipType: 'funded' },
      include: { from: true },
    });
    const fundedByKol = fundedEdges.some((e) => e.from.type === 'MAIN');
    if (fundedByKol) score += CONFIDENCE_WEIGHTS.FUNDED_BY_KOL;

    // 2. Bundle co-occurrence OR co-buy pattern (25 points)
    // Fires via the bundle detector (3+ wallets, 3-block window) OR the co-buy
    // detector (same wallet buys same tokens as KOL across 2+ different tokens).
    const bundles = await prisma.bundle.findMany({
      where: { walletAddresses: { has: walletAddress } },
    });
    if (bundles.length > 0) {
      score += CONFIDENCE_WEIGHTS.BUNDLE_CO_OCCURRENCE;
    } else {
      const coBuyEdges = await prisma.walletEdge.findMany({
        where: { toAddress: walletAddress, relationshipType: 'bundle_co-buy' },
      });
      const totalCoBuys = coBuyEdges.reduce((sum, e) => sum + e.totalTransfers, 0);
      if (totalCoBuys >= 3) score += CONFIDENCE_WEIGHTS.BUNDLE_CO_OCCURRENCE;
      else if (totalCoBuys >= 2) score += Math.round(CONFIDENCE_WEIGHTS.BUNDLE_CO_OCCURRENCE * 0.6);
      else if (totalCoBuys >= 1) score += Math.round(CONFIDENCE_WEIGHTS.BUNDLE_CO_OCCURRENCE * 0.3);
    }

    // 3. Behavioral similarity (20 points max)
    const behavioralScore = await calculateBehavioralSimilarity(walletAddress);
    score += (behavioralScore / 100) * CONFIDENCE_WEIGHTS.BEHAVIORAL_SIMILARITY;

    // 4. Common funder with other known sides? (12 points)
    if (walletGraph.hasNode(walletAddress)) {
      const inNeighbors = walletGraph.inNeighbors(walletAddress);
      for (const funder of inNeighbors) {
        const funderOutNeighbors = walletGraph.outNeighbors(funder);
        const knownSides = await prisma.wallet.findMany({
          where: {
            address: { in: funderOutNeighbors },
            type: 'SIDE',
          },
        });
        if (knownSides.length > 0) {
          score += CONFIDENCE_WEIGHTS.COMMON_FUNDER;
          break;
        }
      }
    }

    // 5. Supply receipt via BubbleMaps (8 points)
    // Fires when the wallet shares a token supply cluster with the KOL.
    const supplyLinks = await prisma.walletEdge.count({
      where: { toAddress: walletAddress, relationshipType: 'supply_link' },
    });
    if (supplyLinks > 0) score += CONFIDENCE_WEIGHTS.SUPPLY_RECEIPT;
  } catch (err) {
    logger.error({ err, walletAddress }, 'Error calculating confidence');
  }

  return Math.min(Math.round(score), 100);
}

async function calculateBehavioralSimilarity(
  walletAddress: string
): Promise<number> {
  let similarity = 0;

  try {
    const wallet = await prisma.wallet.findUnique({
      where: { address: walletAddress },
      include: { kol: { include: { wallets: true } } },
    });

    if (!wallet?.kol) return 0;

    const mainWallet = wallet.kol.wallets.find((w) => w.type === 'MAIN');
    if (!mainWallet) return 0;

    // Trade size comparison (+40)
    const [sideAvg, mainAvg] = await Promise.all([
      getAverageTradeSizeSol(walletAddress),
      getAverageTradeSizeSol(mainWallet.address),
    ]);
    if (mainAvg > 0 && sideAvg > 0) {
      const diff = Math.abs(sideAvg - mainAvg) / mainAvg;
      if (diff < 0.2) similarity += 40;
    }

    // Active hours comparison (+30)
    const [sideHours, mainHours] = await Promise.all([
      getActiveHours(walletAddress),
      getActiveHours(mainWallet.address),
    ]);
    const hourOverlap = calculateHourOverlap(sideHours, mainHours);
    similarity += Math.round(hourOverlap * 30);

    // Token overlap (+30)
    const [sideTokens, mainTokens] = await Promise.all([
      getHeldTokens(walletAddress),
      getHeldTokens(mainWallet.address),
    ]);
    if (sideTokens.size > 0) {
      const intersection = new Set(
        [...sideTokens].filter((t) => mainTokens.has(t))
      );
      const overlap = intersection.size / sideTokens.size;
      similarity += Math.round(overlap * 30);
    }
  } catch (err) {
    logger.error({ err, walletAddress }, 'Error calculating behavioral similarity');
  }

  return similarity;
}

async function getAverageTradeSizeSol(address: string): Promise<number> {
  const result = await prisma.transaction.aggregate({
    where: { walletAddress: address, type: 'swap', amountSol: { not: null } },
    _avg: { amountSol: true },
  });
  return result._avg.amountSol ?? 0;
}

async function getActiveHours(address: string): Promise<Set<number>> {
  const txns = await prisma.transaction.findMany({
    where: { walletAddress: address },
    select: { timestamp: true },
    take: 100,
    orderBy: { timestamp: 'desc' },
  });

  const hours = new Set<number>();
  for (const tx of txns) {
    hours.add(tx.timestamp.getUTCHours());
  }
  return hours;
}

function calculateHourOverlap(a: Set<number>, b: Set<number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const intersection = new Set([...a].filter((h) => b.has(h)));
  return intersection.size / Math.max(a.size, b.size);
}

async function getHeldTokens(address: string): Promise<Set<string>> {
  const txns = await prisma.transaction.findMany({
    where: { walletAddress: address, tokenMint: { not: null } },
    select: { tokenMint: true },
    distinct: ['tokenMint'],
  });
  return new Set(txns.map((t) => t.tokenMint!));
}
