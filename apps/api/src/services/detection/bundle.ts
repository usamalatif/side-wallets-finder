import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { addOrUpdateEdge } from '../../lib/graph.js';
import { calculateConfidence } from './scorer.js';
import { alertQueue } from '../../queues/index.js';
import { DETECTION } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';

export async function detectBundle(
  tokenMint: string,
  block: bigint,
  triggerWallet: string
): Promise<void> {
  // 1. Query all transactions for this token in blocks [N-1, N, N+1]
  const blockStart = block - 1n;
  const blockEnd = block + 1n;

  const recentBuys = await prisma.transaction.findMany({
    where: {
      tokenMint,
      block: { gte: blockStart, lte: blockEnd },
      type: { in: ['swap', 'bundle_buy'] },
    },
    select: { walletAddress: true, block: true, signature: true },
  });

  // 2. Get unique wallets
  const uniqueWallets = [...new Set(recentBuys.map((t) => t.walletAddress))];

  // 3. Check minimum threshold
  if (uniqueWallets.length < DETECTION.BUNDLE_WALLET_MIN) return;

  // 4. Check for existing bundle (dedup)
  const existing = await prisma.bundle.findFirst({
    where: {
      tokenMint,
      blockStart: { lte: blockEnd },
      blockEnd: { gte: blockStart },
    },
  });

  if (existing) {
    // Merge any new wallets into existing bundle
    const mergedWallets = [
      ...new Set([...existing.walletAddresses, ...uniqueWallets]),
    ];
    if (mergedWallets.length > existing.walletAddresses.length) {
      await prisma.bundle.update({
        where: { id: existing.id },
        data: { walletAddresses: mergedWallets, blockEnd },
      });
      logger.info(
        { bundleId: existing.id, newWallets: mergedWallets.length - existing.walletAddresses.length },
        'Updated existing bundle with new wallets'
      );
    }
    return;
  }

  // 5. Create Bundle record
  const bundle = await prisma.bundle.create({
    data: {
      tokenMint,
      walletAddresses: uniqueWallets,
      blockStart,
      blockEnd,
      confidenceScore: 0,
    },
  });

  logger.info(
    { bundleId: bundle.id, tokenMint, walletCount: uniqueWallets.length },
    'New bundle detected'
  );

  // 6. Cross-reference with known KOL wallets
  const knownWallets = await prisma.wallet.findMany({
    where: { address: { in: uniqueWallets }, kolId: { not: null } },
    include: { kol: true },
  });

  const hasKolWallet = knownWallets.length > 0;

  if (!hasKolWallet) return;

  // 7. Flag unknown wallets as potential sides
  const kolIds = [...new Set(knownWallets.map((w) => w.kolId!))];
  const unknownAddresses = uniqueWallets.filter(
    (a) => !knownWallets.some((w) => w.address === a)
  );

  for (const address of unknownAddresses) {
    const existingWallet = await prisma.wallet.findUnique({
      where: { address },
    });

    if (!existingWallet) {
      await prisma.wallet.create({
        data: {
          address,
          kolId: kolIds[0],
          type: 'UNKNOWN',
          discoveryMethod: 'bundle',
        },
      });

      // Register for monitoring
      try {
        await heliusService.addAddressesToWebhook([address]);
      } catch (err) {
        logger.error({ err, address }, 'Failed to add bundle wallet to webhook');
      }
    }
  }

  // 8. Create co-buy edges between all bundle wallets
  for (let i = 0; i < uniqueWallets.length; i++) {
    for (let j = i + 1; j < uniqueWallets.length; j++) {
      await prisma.walletEdge.upsert({
        where: {
          fromAddress_toAddress_relationshipType: {
            fromAddress: uniqueWallets[i],
            toAddress: uniqueWallets[j],
            relationshipType: 'bundle_co-buy',
          },
        },
        update: { totalTransfers: { increment: 1 } },
        create: {
          fromAddress: uniqueWallets[i],
          toAddress: uniqueWallets[j],
          relationshipType: 'bundle_co-buy',
          totalTransfers: 1,
        },
      });

      addOrUpdateEdge(uniqueWallets[i], uniqueWallets[j], 'bundle_co-buy', 0);
    }
  }

  // 9. Recalculate confidence for all wallets
  let maxConfidence = 0;
  for (const address of uniqueWallets) {
    const confidence = await calculateConfidence(address);
    const existingWallet = await prisma.wallet.findUnique({
      where: { address },
    });

    await prisma.wallet.update({
      where: { address },
      data: {
        confidenceScore: confidence,
        type:
          confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD
            ? 'SIDE'
            : existingWallet?.type || 'UNKNOWN',
      },
    });

    maxConfidence = Math.max(maxConfidence, confidence);
  }

  // 10. Update bundle confidence
  await prisma.bundle.update({
    where: { id: bundle.id },
    data: { confidenceScore: maxConfidence },
  });

  // 11. Emit alert
  await alertQueue.add(
    'bundle-detected',
    {
      bundleId: bundle.id,
      tokenMint,
      walletCount: uniqueWallets.length,
      knownKols: knownWallets.map((w) => ({
        id: w.kolId,
        name: w.kol?.name,
      })),
      confidenceScore: maxConfidence,
    },
    { jobId: `alert-bundle-${bundle.id}` }
  );
}
