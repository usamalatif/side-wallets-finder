import { Router } from 'express';
import type { Request, Response } from 'express';
import { verifyHeliusWebhook, verifyHelioWebhook } from '../middleware/webhookAuth.js';
import { enqueueTransaction } from '../queues/index.js';
import { prisma } from '../lib/prisma.js';
import { logger } from '../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

const router = Router();

// Helius webhook — receive enhanced transaction events
router.post('/helius', verifyHeliusWebhook, async (req: Request, res: Response) => {
  const transactions: HeliusEnhancedTransaction[] = req.body;

  // Acknowledge immediately
  res.status(200).json({ received: true });

  // Enqueue each transaction for async processing
  for (const tx of transactions) {
    try {
      await enqueueTransaction(tx);
    } catch (err) {
      logger.error({ err, signature: tx.signature }, 'Failed to enqueue transaction');
    }
  }
});

// Helio webhook — receive payment/subscription events
router.post('/helio', verifyHelioWebhook, async (req: Request, res: Response) => {
  const event = req.body;

  res.status(200).json({ received: true });

  try {
    switch (event.event) {
      case 'PAYMENT_SUCCESS': {
        const { customerEmail, planId, customerId } = event.data;
        const tier = planIdToTier(planId);
        if (tier && customerEmail) {
          await prisma.user.update({
            where: { email: customerEmail },
            data: { tier, helioCustomerId: customerId },
          });
          logger.info({ email: customerEmail, tier }, 'Subscription activated');
        }
        break;
      }
      case 'SUBSCRIPTION_CANCELLED': {
        const { customerId } = event.data;
        if (customerId) {
          await prisma.user.updateMany({
            where: { helioCustomerId: customerId },
            data: { tier: 'FREE' },
          });
          logger.info({ customerId }, 'Subscription cancelled');
        }
        break;
      }
      default:
        logger.debug({ event: event.event }, 'Unhandled Helio event');
    }
  } catch (err) {
    logger.error({ err, event: event.event }, 'Failed to process Helio webhook');
  }
});

function planIdToTier(planId: string): 'PRO' | 'ELITE' | 'FUND' | null {
  const { HELIO_PLAN_ID_PRO, HELIO_PLAN_ID_ELITE, HELIO_PLAN_ID_FUND } = process.env;
  if (planId === HELIO_PLAN_ID_PRO) return 'PRO';
  if (planId === HELIO_PLAN_ID_ELITE) return 'ELITE';
  if (planId === HELIO_PLAN_ID_FUND) return 'FUND';
  return null;
}

export default router;
