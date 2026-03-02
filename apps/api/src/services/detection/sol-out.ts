import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { addOrUpdateEdge } from '../../lib/graph.js';
import { calculateConfidence } from './scorer.js';
import { alertQueue } from '../../queues/index.js';
import { DETECTION } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

export async function detectSolOut(
  tx: HeliusEnhancedTransaction
): Promise<void> {
  const solTransfers = (tx.nativeTransfers || []).filter(
    (t) => t.fromUserAccount && t.toUserAccount && t.amount > 0
  );

  for (const transfer of solTransfers) {
    const senderAddress = transfer.fromUserAccount;
    const recipientAddress = transfer.toUserAccount;
    const amountSol = transfer.amount / 1e9;

    // Is the sender a known KOL wallet?
    const senderWallet = await prisma.wallet.findUnique({
      where: { address: senderAddress },
      include: { kol: true },
    });

    if (!senderWallet || !senderWallet.kolId) continue;

    // Skip if recipient is a known program/system address
    if (recipientAddress === '11111111111111111111111111111111') continue;

    // Check if recipient already exists
    let recipientWallet = await prisma.wallet.findUnique({
      where: { address: recipientAddress },
    });

    if (!recipientWallet) {
      // Fetch transaction count for the recipient
      const txCount = await heliusService.getSignatureCount(recipientAddress);

      const walletType = txCount < DETECTION.FRESH_WALLET_TX_THRESHOLD ? 'FRESH' : 'UNKNOWN';

      recipientWallet = await prisma.wallet.create({
        data: {
          address: recipientAddress,
          kolId: senderWallet.kolId,
          type: walletType,
          discoveryMethod: 'sol_out',
          firstSeen: new Date(),
          solBalance: amountSol,
        },
      });

      // Register for webhook monitoring
      try {
        await heliusService.addAddressesToWebhook([recipientAddress]);
      } catch (err) {
        logger.error({ err, address: recipientAddress }, 'Failed to add address to webhook');
      }

      logger.info(
        {
          kol: senderWallet.kol?.name,
          recipient: recipientAddress,
          type: walletType,
          amountSol,
          txCount,
        },
        'New wallet discovered via SOL-out'
      );
    }

    // Create or update the wallet edge
    await prisma.walletEdge.upsert({
      where: {
        fromAddress_toAddress_relationshipType: {
          fromAddress: senderAddress,
          toAddress: recipientAddress,
          relationshipType: 'funded',
        },
      },
      update: {
        totalSolTransferred: { increment: amountSol },
        totalTransfers: { increment: 1 },
      },
      create: {
        fromAddress: senderAddress,
        toAddress: recipientAddress,
        relationshipType: 'funded',
        totalSolTransferred: amountSol,
        totalTransfers: 1,
      },
    });

    // Update in-memory graph
    addOrUpdateEdge(senderAddress, recipientAddress, 'funded', amountSol);

    // Calculate confidence score
    const confidence = await calculateConfidence(recipientAddress);
    const newType =
      confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD
        ? 'SIDE'
        : recipientWallet.type;

    await prisma.wallet.update({
      where: { address: recipientAddress },
      data: {
        confidenceScore: confidence,
        type: newType as 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN',
      },
    });

    // Trigger alert if confidence is high enough
    if (confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD) {
      await alertQueue.add(
        'new-side-wallet',
        {
          kolId: senderWallet.kolId,
          kolName: senderWallet.kol?.name,
          walletAddress: recipientAddress,
          confidenceScore: confidence,
          discoveryMethod: 'sol_out',
          amountSol,
        },
        { jobId: `alert-sol-out-${recipientAddress}` }
      );
    }
  }
}
