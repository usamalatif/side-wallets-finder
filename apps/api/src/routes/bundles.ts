import { Router } from 'express';
import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { getTokenMetadata } from '../services/dexscreener.js';

const router = Router();

// GET /api/bundles — recent bundles
router.get('/', async (req: Request, res: Response) => {
  const { cursor, limit = '20' } = req.query;
  const take = Math.min(parseInt(limit as string, 10) || 20, 100);

  const bundles = await prisma.bundle.findMany({
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor as string }, skip: 1 } : {}),
    orderBy: { detectedAt: 'desc' },
  });

  const hasMore = bundles.length > take;
  const data = hasMore ? bundles.slice(0, take) : bundles;

  res.json({
    data: data.map((b) => ({
      id: b.id,
      tokenMint: b.tokenMint,
      detectedAt: b.detectedAt.toISOString(),
      walletCount: b.walletAddresses.length,
      blockStart: b.blockStart.toString(),
      blockEnd: b.blockEnd.toString(),
      confidenceScore: b.confidenceScore,
    })),
    cursor: hasMore ? data[data.length - 1].id : null,
    hasMore,
  });
});

// GET /api/bundles/:id — bundle details with enrichment
router.get('/:id', async (req: Request, res: Response) => {
  const bundle = await prisma.bundle.findUnique({
    where: { id: req.params.id },
  });

  if (!bundle) {
    res.status(404).json({ error: 'Bundle not found' });
    return;
  }

  // Enrich with token metadata
  const tokenMeta = await getTokenMetadata(bundle.tokenMint);

  // Get wallet details
  const wallets = await prisma.wallet.findMany({
    where: { address: { in: bundle.walletAddresses } },
    include: { kol: { select: { id: true, name: true } } },
  });

  res.json({
    id: bundle.id,
    tokenMint: bundle.tokenMint,
    token: tokenMeta,
    detectedAt: bundle.detectedAt.toISOString(),
    blockStart: bundle.blockStart.toString(),
    blockEnd: bundle.blockEnd.toString(),
    confidenceScore: bundle.confidenceScore,
    wallets: wallets.map((w) => ({
      address: w.address,
      type: w.type,
      confidenceScore: w.confidenceScore,
      kol: w.kol,
    })),
  });
});

export default router;
