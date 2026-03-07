import axios from 'axios';
import { Connection, PublicKey } from '@solana/web3.js';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { redis } from '../lib/redis.js';
import type { HeliusEnhancedTransaction } from '@shadowtrack/shared';

const HELIUS_API_BASE = 'https://api.helius.xyz/v0';

class HeliusService {
  private connection: Connection;
  private webhookId: string | null = null;

  constructor() {
    this.connection = new Connection(env.HELIUS_RPC_URL, 'confirmed');
  }

  async getWebhookId(): Promise<string | null> {
    if (this.webhookId) return this.webhookId;
    const cached = await redis.get('helius:webhook_id');
    if (cached) {
      this.webhookId = cached;
      return cached;
    }
    return null;
  }

  async setWebhookId(id: string): Promise<void> {
    this.webhookId = id;
    await redis.set('helius:webhook_id', id);
  }

  async createOrUpdateWebhook(addresses: string[]): Promise<string> {
    const existingId = await this.getWebhookId();

    if (existingId) {
      try {
        await axios.put(
          `${HELIUS_API_BASE}/webhooks/${existingId}?api-key=${env.HELIUS_API_KEY}`,
          {
            webhookURL: `${env.APP_URL}/api/webhooks/helius`,
            transactionTypes: ['ANY'],
            accountAddresses: addresses,
            webhookType: 'enhanced',
          }
        );
        logger.info({ webhookId: existingId, addressCount: addresses.length }, 'Updated Helius webhook');
        return existingId;
      } catch (err) {
        logger.warn({ err }, 'Failed to update webhook, creating new one');
      }
    }

    const { data } = await axios.post(
      `${HELIUS_API_BASE}/webhooks?api-key=${env.HELIUS_API_KEY}`,
      {
        webhookURL: `${env.APP_URL}/api/webhooks/helius`,
        transactionTypes: ['ANY'],
        accountAddresses: addresses,
        webhookType: 'enhanced',
      }
    );

    const newId = data.webhookID;
    await this.setWebhookId(newId);
    logger.info({ webhookId: newId, addressCount: addresses.length }, 'Created Helius webhook');
    return newId;
  }

  async addAddressesToWebhook(addresses: string[]): Promise<void> {
    const webhookId = await this.getWebhookId();
    if (!webhookId) {
      logger.warn('No webhook ID found, creating new webhook');
      await this.createOrUpdateWebhook(addresses);
      return;
    }

    try {
      // Get current webhook to merge addresses
      const { data: current } = await axios.get(
        `${HELIUS_API_BASE}/webhooks/${webhookId}?api-key=${env.HELIUS_API_KEY}`
      );

      const existingAddresses: string[] = current.accountAddresses || [];
      const merged = [...new Set([...existingAddresses, ...addresses])];

      await axios.put(
        `${HELIUS_API_BASE}/webhooks/${webhookId}?api-key=${env.HELIUS_API_KEY}`,
        {
          webhookURL: `${env.APP_URL}/api/webhooks/helius`,
          transactionTypes: ['ANY'],
          accountAddresses: merged,
          webhookType: 'enhanced',
        }
      );

      logger.info({ added: addresses.length, total: merged.length }, 'Added addresses to webhook');
    } catch (err) {
      logger.error({ err }, 'Failed to add addresses to webhook');
      throw err;
    }
  }

  async getSignatureCount(address: string): Promise<number> {
    try {
      const pubkey = new PublicKey(address);
      const signatures = await this.connection.getSignaturesForAddress(pubkey, {
        limit: 100,
      });
      return signatures.length;
    } catch (err) {
      logger.error({ err, address }, 'Failed to get signature count');
      return 0;
    }
  }

  async getTransactionHistory(
    address: string,
    limit: number = 100,
    type?: string,
    before?: string
  ): Promise<HeliusEnhancedTransaction[]> {
    try {
      const params = new URLSearchParams({
        'api-key': env.HELIUS_API_KEY,
        limit: String(limit),
      });
      if (type) params.set('type', type);
      if (before) params.set('before', before);

      const { data } = await axios.get<HeliusEnhancedTransaction[]>(
        `${HELIUS_API_BASE}/addresses/${address}/transactions?${params}`
      );
      return data;
    } catch (err) {
      logger.error({ err, address }, 'Failed to get transaction history');
      return [];
    }
  }

  /**
   * Fetch all TRANSFER-type transactions for an address, paginating until
   * `maxPages` pages are fetched or the results are exhausted.
   * This is the cheapest way to find SOL-out events on a high-volume wallet.
   */
  async getTransferHistory(
    address: string,
    maxPages: number = 5
  ): Promise<HeliusEnhancedTransaction[]> {
    const all: HeliusEnhancedTransaction[] = [];
    let before: string | undefined;

    for (let page = 0; page < maxPages; page++) {
      const page_txs = await this.getTransactionHistory(address, 100, 'TRANSFER', before);
      if (page_txs.length === 0) break;

      all.push(...page_txs);
      before = page_txs[page_txs.length - 1].signature;

      if (page_txs.length < 100) break; // last page
    }

    logger.debug({ address, total: all.length }, 'Fetched TRANSFER history');
    return all;
  }

  async getAssetsByOwner(address: string): Promise<unknown[]> {
    try {
      const { data } = await axios.post(env.HELIUS_RPC_URL, {
        jsonrpc: '2.0',
        id: 'get-assets',
        method: 'getAssetsByOwner',
        params: {
          ownerAddress: address,
          page: 1,
          limit: 1000,
        },
      });
      return data.result?.items || [];
    } catch (err) {
      logger.error({ err, address }, 'Failed to get assets by owner');
      return [];
    }
  }
}

export const heliusService = new HeliusService();
