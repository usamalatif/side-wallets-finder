import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { addOrUpdateEdge } from '../../lib/graph.js';
import { calculateConfidence } from './scorer.js';
import { alertQueue } from '../../queues/index.js';
import { DETECTION, KNOWN_PROGRAMS } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

/**
 * Returns true if the address is an SPL token account (not a user wallet).
 * Token accounts appear as fromTokenAccount/toTokenAccount in token transfers.
 */
function isTokenAccount(address: string, tx: HeliusEnhancedTransaction): boolean {
  return (tx.tokenTransfers ?? []).some(
    (t) => t.fromTokenAccount === address || t.toTokenAccount === address
  );
}

/**
 * Returns true if this address receives SOL as part of a DEX/AMM interaction
 * (i.e. the recipient is involved in token transfers in the same tx, meaning
 * it's a pool or vault, not a user wallet).
 */
function isPoolAddress(address: string, tx: HeliusEnhancedTransaction): boolean {
  // If the recipient also has token balance changes in this tx it's a pool/vault
  return (tx.accountData ?? []).some(
    (a) => a.account === address && a.tokenBalanceChanges?.length > 0
  );
}

export async function detectSolOut(
  tx: HeliusEnhancedTransaction
): Promise<void> {
  // Skip swap transactions entirely — SOL in swaps goes to DEX pools, not wallets
  if (tx.type === 'SWAP') return;

  const solTransfers = (tx.nativeTransfers || []).filter(
    (t) => t.fromUserAccount && t.toUserAccount && t.amount > 0
  );

  for (const transfer of solTransfers) {
    const senderAddress = transfer.fromUserAccount;
    const recipientAddress = transfer.toUserAccount;
    const amountSol = transfer.amount / 1e9;

    // Skip known program / DEX addresses
    if (KNOWN_PROGRAMS.has(recipientAddress)) continue;

    // Skip SPL token accounts (they receive rent SOL when created)
    if (isTokenAccount(recipientAddress, tx)) continue;

    // Skip pool/vault addresses involved in token activity within this tx
    if (isPoolAddress(recipientAddress, tx)) continue;

    // Skip dust amounts — real wallet funding is at least MIN_SOL_OUT_AMOUNT
    // Token account rent = ~0.002 SOL, ATA creation = ~0.002 SOL
    if (amountSol < DETECTION.MIN_SOL_OUT_AMOUNT) continue;

    // Is the sender a known KOL wallet?
    const senderWallet = await prisma.wallet.findUnique({
      where: { address: senderAddress },
      include: { kol: true },
    });

    if (!senderWallet || !senderWallet.kolId) continue;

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
