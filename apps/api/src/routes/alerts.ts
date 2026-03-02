import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

const router = Router();

// All alert routes require auth
router.use(requireAuth);

// GET /api/alerts — user's alert configs
router.get('/', async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;

  const configs = await prisma.alertConfig.findMany({
    where: { userId: user!.userId },
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { tier: true } },
    },
  });

  res.json({
    data: configs.map((c) => ({
      id: c.id,
      kolId: c.kolId,
      walletAddress: c.walletAddress,
      minSolThreshold: c.minSolThreshold,
      alertTypes: c.alertTypes,
      active: c.active,
      createdAt: c.createdAt.toISOString(),
    })),
  });
});

const createAlertSchema = z.object({
  kolId: z.string().optional(),
  walletAddress: z.string().optional(),
  minSolThreshold: z.number().min(0).default(0.1),
  alertTypes: z
    .array(z.enum(['new_side_wallet', 'trade', 'bundle']))
    .min(1),
});

// POST /api/alerts — create alert config
router.post('/', async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;

  try {
    const data = createAlertSchema.parse(req.body);

    const config = await prisma.alertConfig.create({
      data: {
        userId: user!.userId,
        kolId: data.kolId,
        walletAddress: data.walletAddress,
        minSolThreshold: data.minSolThreshold,
        alertTypes: data.alertTypes,
      },
    });

    res.status(201).json({
      id: config.id,
      kolId: config.kolId,
      walletAddress: config.walletAddress,
      minSolThreshold: config.minSolThreshold,
      alertTypes: config.alertTypes,
      active: config.active,
      createdAt: config.createdAt.toISOString(),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten() });
      return;
    }
    throw err;
  }
});

const updateAlertSchema = z.object({
  minSolThreshold: z.number().min(0).optional(),
  alertTypes: z.array(z.enum(['new_side_wallet', 'trade', 'bundle'])).optional(),
  active: z.boolean().optional(),
});

// PUT /api/alerts/:id — update alert config
router.put('/:id', async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;

  try {
    const data = updateAlertSchema.parse(req.body);

    const config = await prisma.alertConfig.findFirst({
      where: { id: req.params.id, userId: user!.userId },
    });

    if (!config) {
      res.status(404).json({ error: 'Alert config not found' });
      return;
    }

    const updated = await prisma.alertConfig.update({
      where: { id: req.params.id },
      data,
    });

    res.json({
      id: updated.id,
      kolId: updated.kolId,
      walletAddress: updated.walletAddress,
      minSolThreshold: updated.minSolThreshold,
      alertTypes: updated.alertTypes,
      active: updated.active,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten() });
      return;
    }
    throw err;
  }
});

// DELETE /api/alerts/:id — delete alert config
router.delete('/:id', async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;

  const config = await prisma.alertConfig.findFirst({
    where: { id: req.params.id, userId: user!.userId },
  });

  if (!config) {
    res.status(404).json({ error: 'Alert config not found' });
    return;
  }

  await prisma.alertConfig.delete({ where: { id: req.params.id } });
  res.status(204).send();
});

export default router;
