import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export function verifyHeliusWebhook(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers['authorization'];

  if (!authHeader || authHeader !== env.HELIUS_WEBHOOK_SECRET) {
    logger.warn({ ip: req.ip }, 'Invalid Helius webhook signature');
    res.status(401).json({ error: 'Invalid webhook signature' });
    return;
  }

  // Parse raw body to JSON if it came as Buffer
  if (Buffer.isBuffer(req.body)) {
    try {
      req.body = JSON.parse(req.body.toString());
    } catch {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
  }

  next();
}

export function verifyHelioWebhook(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const secret = env.HELIO_WEBHOOK_SECRET;
  if (!secret) {
    logger.warn('Helio webhook secret not configured');
    res.status(500).json({ error: 'Webhook not configured' });
    return;
  }

  const authHeader = req.headers['authorization'];
  if (!authHeader || authHeader !== secret) {
    logger.warn({ ip: req.ip }, 'Invalid Helio webhook signature');
    res.status(401).json({ error: 'Invalid webhook signature' });
    return;
  }

  if (Buffer.isBuffer(req.body)) {
    try {
      req.body = JSON.parse(req.body.toString());
    } catch {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
  }

  next();
}
