import { Router } from 'express';
import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';

const router = Router();

// GET /api/feed — live activity feed
router.get('/', async (req: Request, res: Response) => {
  const { cursor, limit = '50', kolId, type } = req.query;
  const take = Math.min(parseInt(limit as string, 10) || 50, 100);

  const where: Record<string, unknown> = {};

  if (kolId) {
    const wallets = await prisma.wallet.findMany({
      where: { kolId: kolId as string },
      select: { address: true },
    });
    where.walletAddress = { in: wallets.map((w) => w.address) };
  }

  if (type) {
    where.type = type as string;
  }

  const transactions = await prisma.transaction.findMany({
    where,
    take: take + 1,
    ...(cursor ? { cursor: { signature: cursor as string }, skip: 1 } : {}),
    orderBy: { timestamp: 'desc' },
    include: {
      wallet: {
        select: {
          type: true,
          kolId: true,
          kol: { select: { name: true, twitterHandle: true } },
        },
      },
    },
  });

  const hasMore = transactions.length > take;
  const data = hasMore ? transactions.slice(0, take) : transactions;

  res.json({
    data: data.map((t) => ({
      signature: t.signature,
      walletAddress: t.walletAddress,
      walletType: t.wallet.type,
      kolName: t.wallet.kol?.name || null,
      kolHandle: t.wallet.kol?.twitterHandle || null,
      type: t.type,
      tokenMint: t.tokenMint,
      amountSol: t.amountSol,
      amountTokens: t.amountTokens,
      timestamp: t.timestamp.toISOString(),
      block: t.block.toString(),
    })),
    cursor: hasMore ? data[data.length - 1].signature : null,
    hasMore,
  });
});

export default router;
