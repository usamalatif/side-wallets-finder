/**
 * BubbleMaps detection (Method 1):
 * BubbleMaps clusters wallets by how they share token supply — wallets that
 * received tokens from the same source, or transfer between each other, end up
 * in the same cluster. If we find the KOL's known wallet in a cluster, every
 * other wallet in that cluster is a side wallet candidate.
 *
 * Public API: https://api.bubblemaps.io/map/token/sol/{mint}
 */
import axios from 'axios';
import { prisma } from '../../lib/prisma.js';
import { heliusService } from '../helius.js';
import { addOrUpdateEdge } from '../../lib/graph.js';
import { DETECTION } from '../../config/constants.js';
import { logger } from '../../lib/logger.js';

const BUBBLEMAPS_BASE = 'https://api.bubblemaps.io';
const MIN_CLUSTER_WALLET_PERCENTAGE = 0.005; // ignore dust wallets (<0.5% supply share)

interface BubbleMapsNode {
  address: string;
  amount: number;
  percentage: number;
  is_contract: boolean;
  cluster_id?: number;
  name?: string;
}

interface BubbleMapsLink {
  source: string;
  target: string;
  percentage: number;
}

interface BubbleMapsResponse {
  is_ok: boolean;
  dt_update?: string;
  nodes: BubbleMapsNode[];
  links: BubbleMapsLink[];
}

/**
 * Fetch BubbleMaps cluster data for a token.
 * Returns null if unavailable (API not indexed this token yet, rate limit, etc.)
 */
async function fetchBubbleMapsData(tokenMint: string): Promise<BubbleMapsResponse | null> {
  try {
    const { data } = await axios.get<BubbleMapsResponse>(
      `${BUBBLEMAPS_BASE}/map/token/sol/${tokenMint}`,
      { timeout: 8000 }
    );
    if (!data.is_ok || !data.nodes?.length) return null;
    return data;
  } catch {
    // Token not indexed by BubbleMaps, or API unavailable — not an error
    return null;
  }
}

/**
 * Given a BubbleMaps response and the KOL's wallet addresses, find all wallets
 * that are in the same cluster as any KOL wallet.
 *
 * BubbleMaps assigns a cluster_id to each node; wallets sharing the same
 * cluster_id are considered linked through supply flow.
 */
function findLinkedWallets(
  data: BubbleMapsResponse,
  kolAddresses: Set<string>
): Array<{ address: string; percentage: number }> {
  // Find which cluster_ids the KOL occupies
  const kolClusterIds = new Set<number>();
  for (const node of data.nodes) {
    if (kolAddresses.has(node.address) && node.cluster_id !== undefined) {
      kolClusterIds.add(node.cluster_id);
    }
  }

  if (kolClusterIds.size === 0) return [];

  // Return all non-KOL wallets in those same clusters with meaningful supply share
  return data.nodes
    .filter(
      (n) =>
        !kolAddresses.has(n.address) &&
        n.cluster_id !== undefined &&
        kolClusterIds.has(n.cluster_id) &&
        n.percentage >= MIN_CLUSTER_WALLET_PERCENTAGE &&
        !n.is_contract
    )
    .map((n) => ({ address: n.address, percentage: n.percentage }));
}

/**
 * Main entry point.
 * For the most recent tokens the KOL traded, check BubbleMaps for cluster links.
 * Any wallet in the same cluster as the KOL is created as a side wallet candidate.
 *
 * Returns the number of new wallets created.
 */
export async function detectBubbleMapsLinks(kolId: string): Promise<number> {
  const kol = await prisma.kOL.findUnique({
    where: { id: kolId },
    include: { wallets: true },
  });
  if (!kol) return 0;

  const kolAddresses = new Set(kol.wallets.map((w) => w.address));
  const mainWallet = kol.wallets.find((w) => w.type === 'MAIN');
  if (!mainWallet) return 0;

  // Get token mints the KOL recently traded — fetch live from Helius SWAP history
  // so this works even if no transactions are stored in the DB yet.
  const mintSet = new Map<string, number>(); // mint → most-recent slot

  for (const wallet of kol.wallets) {
    const swaps = await heliusService.getTransactionHistory(wallet.address, 100, 'SWAP');
    for (const tx of swaps) {
      const mint = tx.tokenTransfers?.[0]?.mint;
      if (mint && (!mintSet.has(mint) || tx.slot > mintSet.get(mint)!)) {
        mintSet.set(mint, tx.slot);
      }
    }
  }

  // Also check stored DB transactions as a supplement
  const storedMints = await prisma.transaction.findMany({
    where: {
      walletAddress: { in: [...kolAddresses] },
      tokenMint: { not: null },
      type: 'swap',
    },
    select: { tokenMint: true, block: true },
    distinct: ['tokenMint'],
    take: 50,
    orderBy: { timestamp: 'desc' },
  });
  for (const row of storedMints) {
    const mint = row.tokenMint!;
    const slot = Number(row.block ?? 0);
    if (!mintSet.has(mint) || slot > mintSet.get(mint)!) {
      mintSet.set(mint, slot);
    }
  }

  // Sort by most-recent, take top 20
  const tokenMints = [...mintSet.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([mint]) => mint);

  if (tokenMints.length === 0) {
    logger.debug({ kolId }, 'BubbleMaps: no token mints to check');
    return 0;
  }

  logger.info({ kolId, kolName: kol.name, tokens: tokenMints.length }, 'BubbleMaps analysis: checking tokens');

  let walletsCreated = 0;

  for (const mint of tokenMints) {
    const data = await fetchBubbleMapsData(mint);
    if (!data) continue;

    const linked = findLinkedWallets(data, kolAddresses);
    if (linked.length === 0) continue;

    logger.info(
      { mint: mint.slice(0, 8) + '...', linkedWallets: linked.length },
      'BubbleMaps cluster match found'
    );

    for (const { address, percentage } of linked) {
      // Confidence scales with supply percentage (bigger holder = stronger signal)
      const confidence = Math.min(40 + Math.round(percentage * 1000), 80);
      const walletType = confidence >= DETECTION.CONFIDENCE_ALERT_THRESHOLD ? 'SIDE' : 'UNKNOWN';

      const existing = await prisma.wallet.findUnique({ where: { address } });

      if (!existing) {
        await prisma.wallet.create({
          data: {
            address,
            kolId: kol.id,
            type: walletType,
            discoveryMethod: 'bubblemaps',
            confidenceScore: confidence,
            firstSeen: new Date(),
          },
        });
        walletsCreated++;

        try {
          await heliusService.addAddressesToWebhook([address]);
        } catch (err) {
          logger.warn({ err, address }, 'Failed to register BubbleMaps wallet for monitoring');
        }
      } else if (existing.confidenceScore < confidence) {
        await prisma.wallet.update({
          where: { address },
          data: { confidenceScore: confidence, type: walletType },
        });
      }

      // Edge: supply_link relationship
      await prisma.walletEdge.upsert({
        where: {
          fromAddress_toAddress_relationshipType: {
            fromAddress: mainWallet.address,
            toAddress: address,
            relationshipType: 'supply_link',
          },
        },
        update: {},
        create: {
          fromAddress: mainWallet.address,
          toAddress: address,
          relationshipType: 'supply_link',
          totalTransfers: 1,
        },
      });

      addOrUpdateEdge(mainWallet.address, address, 'supply_link', 0);

      logger.info(
        { address: address.slice(0, 8) + '...', supplyPct: percentage.toFixed(3), confidence },
        'BubbleMaps side wallet candidate'
      );
    }

    await new Promise((r) => setTimeout(r, 500)); // BubbleMaps rate limit
  }

  return walletsCreated;
}
