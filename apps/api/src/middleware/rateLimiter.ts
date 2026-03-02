import type { Request, Response, NextFunction } from 'express';
import { redis } from '../lib/redis.js';
import { TIER_LIMITS } from '@shadowtrack/shared';
import type { AuthRequest } from './auth.js';
import type { SubscriptionTier } from '@shadowtrack/shared';

export function tierRateLimit(resource: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = (req as AuthRequest).user;
    const tier = (user?.tier || 'FREE') as SubscriptionTier;
    const limits = TIER_LIMITS[tier];

    if (resource === 'scan') {
      const userId = user?.userId || req.ip || 'anonymous';
      const dailyKey = `ratelimit:scan:${userId}:${new Date().toISOString().split('T')[0]}`;
      const count = await redis.incr(dailyKey);
      if (count === 1) await redis.expire(dailyKey, 86400);

      if (count > limits.scansPerDay) {
        res.status(429).json({
          error: 'Scan limit exceeded',
          limit: limits.scansPerDay,
          tier,
        });
        return;
      }
    }

    next();
  };
}
