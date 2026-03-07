import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { enqueueHistoricalScan } from '../queues/index.js';
import { logger } from '../lib/logger.js';

const router = Router();

// GET /api/kols — paginated list
router.get('/', async (req: Request, res: Response) => {
  const { cursor, limit = '20', search } = req.query;
  const take = Math.min(parseInt(limit as string, 10) || 20, 100);

  const where = search
    ? {
        OR: [
          { name: { contains: search as string, mode: 'insensitive' as const } },
          { twitterHandle: { contains: search as string, mode: 'insensitive' as const } },
        ],
      }
    : {};

  const kols = await prisma.kOL.findMany({
    where,
    take: take + 1,
    ...(cursor ? { cursor: { id: cursor as string }, skip: 1 } : {}),
    orderBy: { createdAt: 'desc' },
    include: {
      _count: { select: { wallets: true } },
    },
  });

  const hasMore = kols.length > take;
  const data = hasMore ? kols.slice(0, take) : kols;

  res.json({
    data: data.map((k) => ({
      id: k.id,
      name: k.name,
      twitterHandle: k.twitterHandle,
      verified: k.verified,
      walletCount: k._count.wallets,
      createdAt: k.createdAt.toISOString(),
    })),
    cursor: hasMore ? data[data.length - 1].id : null,
    hasMore,
  });
});

// GET /api/kols/:id — KOL details
router.get('/:id', async (req: Request, res: Response) => {
  const kol = await prisma.kOL.findUnique({
    where: { id: req.params.id },
    include: {
      wallets: {
        orderBy: { confidenceScore: 'desc' },
      },
    },
  });

  if (!kol) {
    res.status(404).json({ error: 'KOL not found' });
    return;
  }

  res.json({
    id: kol.id,
    name: kol.name,
    twitterHandle: kol.twitterHandle,
    verified: kol.verified,
    createdAt: kol.createdAt.toISOString(),
    wallets: kol.wallets.map((w) => ({
      address: w.address,
      type: w.type,
      confidenceScore: w.confidenceScore,
      discoveryMethod: w.discoveryMethod,
      firstSeen: w.firstSeen.toISOString(),
      lastActive: w.lastActive?.toISOString() || null,
      solBalance: w.solBalance,
    })),
  });
});

// GET /api/kols/:id/wallets — all wallets with confidence
router.get('/:id/wallets', async (req: Request, res: Response) => {
  const wallets = await prisma.wallet.findMany({
    where: { kolId: req.params.id },
    orderBy: { confidenceScore: 'desc' },
  });

  res.json({
    data: wallets.map((w) => ({
      address: w.address,
      type: w.type,
      confidenceScore: w.confidenceScore,
      discoveryMethod: w.discoveryMethod,
      firstSeen: w.firstSeen.toISOString(),
      lastActive: w.lastActive?.toISOString() || null,
      solBalance: w.solBalance,
    })),
  });
});

// GET /api/kols/:id/activity — recent activity
router.get('/:id/activity', async (req: Request, res: Response) => {
  const { limit = '50', cursor } = req.query;
  const take = Math.min(parseInt(limit as string, 10) || 50, 100);

  const wallets = await prisma.wallet.findMany({
    where: { kolId: req.params.id },
    select: { address: true },
  });
  const addresses = wallets.map((w) => w.address);

  if (addresses.length === 0) {
    res.json({ data: [], cursor: null, hasMore: false });
    return;
  }

  const transactions = await prisma.transaction.findMany({
    where: { walletAddress: { in: addresses } },
    take: take + 1,
    ...(cursor ? { cursor: { signature: cursor as string }, skip: 1 } : {}),
    orderBy: { timestamp: 'desc' },
    include: {
      wallet: { select: { type: true, kolId: true } },
    },
  });

  const hasMore = transactions.length > take;
  const data = hasMore ? transactions.slice(0, take) : transactions;

  res.json({
    data: data.map((t) => ({
      signature: t.signature,
      walletAddress: t.walletAddress,
      walletType: t.wallet.type,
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

// POST /api/kols — create new KOL
const createKolSchema = z.object({
  name: z.string().min(1),
  twitterHandle: z.string().optional(),
  mainWalletAddress: z.string().min(32).max(44),
});

router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const { name, twitterHandle, mainWalletAddress } = createKolSchema.parse(req.body);

    const kol = await prisma.kOL.create({
      data: {
        name,
        twitterHandle,
        wallets: {
          create: {
            address: mainWalletAddress,
            type: 'MAIN',
            confidenceScore: 100,
            discoveryMethod: 'manual',
          },
        },
      },
      include: { wallets: true },
    });

    res.status(201).json({
      id: kol.id,
      name: kol.name,
      twitterHandle: kol.twitterHandle,
      wallets: kol.wallets.map((w) => ({
        address: w.address,
        type: w.type,
      })),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten() });
      return;
    }
    throw err;
  }
});

// POST /api/kols/:id/scan — trigger historical scan for a KOL
router.post('/:id/scan', async (req: Request, res: Response) => {
  const kol = await prisma.kOL.findUnique({ where: { id: req.params.id } });
  if (!kol) {
    res.status(404).json({ error: 'KOL not found' });
    return;
  }

  logger.info({ kolId: req.params.id, kolName: kol.name }, 'Scan requested');
  const jobId = await enqueueHistoricalScan(req.params.id);
  res.json({ message: 'Scan started', jobId });
});

export default router;
