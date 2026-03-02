import { Router } from 'express';
import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { redis } from '../lib/redis.js';
import { env } from '../config/env.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password } = registerSchema.parse(req.body);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.create({
      data: { email, passwordHash },
    });

    const token = jwt.sign(
      { userId: user.id, tier: user.tier },
      env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        tier: user.tier,
      },
      token,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten() });
      return;
    }
    throw err;
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = loginSchema.parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = jwt.sign(
      { userId: user.id, tier: user.tier },
      env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      user: {
        id: user.id,
        email: user.email,
        tier: user.tier,
      },
      token,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: 'Validation failed', details: err.flatten() });
      return;
    }
    throw err;
  }
});

router.post('/telegram/link', requireAuth, async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;
  const { code } = req.body;

  if (!code) {
    res.status(400).json({ error: 'Connection code required' });
    return;
  }

  // Look up the Telegram chatId from the one-time code in Redis
  const chatId = await redis.get(`telegram:link:${code}`);
  if (!chatId) {
    res.status(400).json({ error: 'Invalid or expired code' });
    return;
  }

  await prisma.user.update({
    where: { id: user!.userId },
    data: { telegramChatId: chatId },
  });

  // Delete the used code
  await redis.del(`telegram:link:${code}`);

  res.json({ message: 'Telegram linked successfully' });
});

router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const { user } = req as AuthRequest;

  const fullUser = await prisma.user.findUnique({
    where: { id: user!.userId },
    select: {
      id: true,
      email: true,
      telegramChatId: true,
      tier: true,
      createdAt: true,
    },
  });

  if (!fullUser) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({ user: fullUser });
});

export default router;
