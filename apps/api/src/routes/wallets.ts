import { Router } from 'express';
import type { Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { getSubgraph } from '../lib/graph.js';
import { heliusService } from '../services/helius.js';
import { requireAuth } from '../middleware/auth.js';
import { tierRateLimit } from '../middleware/rateLimiter.js';
import { transactionQueue } from '../queues/index.js';

const router = Router();

// GET /api/wallets/:address — wallet details
router.get('/:address', async (req: Request, res: Response) => {
  const wallet = await prisma.wallet.findUnique({
    where: { address: req.params.address },
    include: {
      kol: { select: { id: true, name: true, twitterHandle: true } },
      inEdges: {
        include: { from: { select: { address: true, type: true, kolId: true } } },
      },
    },
  });

  if (!wallet) {
    res.status(404).json({ error: 'Wallet not found' });
    return;
  }

  res.json({
    address: wallet.address,
    kol: wallet.kol,
    type: wallet.type,
    confidenceScore: wallet.confidenceScore,
    discoveryMethod: wallet.discoveryMethod,
    firstSeen: wallet.firstSeen.toISOString(),
    lastActive: wallet.lastActive?.toISOString() || null,
    solBalance: wallet.solBalance,
    fundedBy: wallet.inEdges
      .filter((e) => e.relationshipType === 'funded')
      .map((e) => ({
        address: e.fromAddress,
        type: e.from.type,
        totalSol: e.totalSolTransferred,
        transfers: e.totalTransfers,
      })),
  });
});

// GET /api/wallets/:address/graph — wallet relationship graph
router.get('/:address/graph', async (req: Request, res: Response) => {
  const { depth = '3' } = req.query;
  const maxDepth = Math.min(parseInt(depth as string, 10) || 3, 5);

  const graph = getSubgraph(req.params.address, maxDepth);

  // Enrich nodes with wallet data from DB
  const addresses = graph.nodes.map((n) => n.id);
  const wallets = await prisma.wallet.findMany({
    where: { address: { in: addresses } },
    include: { kol: { select: { name: true } } },
  });

  const walletMap = new Map(wallets.map((w) => [w.address, w]));

  const enrichedNodes = graph.nodes.map((n) => {
    const w = walletMap.get(n.id);
    return {
      id: n.id,
      attributes: {
        type: w?.type || 'UNKNOWN',
        confidenceScore: w?.confidenceScore || 0,
        kolName: w?.kol?.name || null,
        solBalance: w?.solBalance || 0,
      },
    };
  });

  res.json({
    nodes: enrichedNodes,
    edges: graph.edges,
  });
});

// GET /api/wallets/:address/txns — transaction history
router.get('/:address/txns', async (req: Request, res: Response) => {
  const { cursor, limit = '50' } = req.query;
  const take = Math.min(parseInt(limit as string, 10) || 50, 100);

  const transactions = await prisma.transaction.findMany({
    where: { walletAddress: req.params.address },
    take: take + 1,
    ...(cursor ? { cursor: { signature: cursor as string }, skip: 1 } : {}),
    orderBy: { timestamp: 'desc' },
  });

  const hasMore = transactions.length > take;
  const data = hasMore ? transactions.slice(0, take) : transactions;

  res.json({
    data: data.map((t) => ({
      signature: t.signature,
      walletAddress: t.walletAddress,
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

// POST /api/wallets/scan — on-demand scan
router.post(
  '/scan',
  requireAuth,
  tierRateLimit('scan'),
  async (req: Request, res: Response) => {
    const { address } = req.body;

    if (!address || typeof address !== 'string' || address.length < 32) {
      res.status(400).json({ error: 'Valid wallet address required' });
      return;
    }

    // Fetch transaction history from Helius
    const transactions = await heliusService.getTransactionHistory(address, 100);

    // Enqueue each for processing
    for (const tx of transactions) {
      await transactionQueue.add('process-tx', tx, {
        jobId: tx.signature,
      });
    }

    // Ensure wallet exists in DB
    await prisma.wallet.upsert({
      where: { address },
      update: { lastActive: new Date() },
      create: {
        address,
        type: 'UNKNOWN',
        discoveryMethod: 'manual_scan',
      },
    });

    res.json({
      message: 'Scan initiated',
      transactionsQueued: transactions.length,
    });
  }
);

export default router;
