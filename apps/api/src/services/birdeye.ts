import axios from 'axios';
import { redis } from '../lib/redis.js';
import { env } from '../config/env.js';
import { DETECTION } from '../config/constants.js';
import { logger } from '../lib/logger.js';
import { getDexScreenerPrice } from './dexscreener.js';

const BIRDEYE_BASE = 'https://public-api.birdeye.so';

export async function getTokenPrice(
  tokenMint: string
): Promise<number | null> {
  // Check Redis cache first
  const cacheKey = `birdeye:price:${tokenMint}`;
  const cached = await redis.get(cacheKey);
  if (cached) return parseFloat(cached);

  // Check daily limit
  const dailyKey = `birdeye:daily:${new Date().toISOString().split('T')[0]}`;
  const dailyCount = await redis.incr(dailyKey);
  if (dailyCount === 1) await redis.expire(dailyKey, 86400);

  if (dailyCount > DETECTION.BIRDEYE_DAILY_LIMIT) {
    logger.warn('Birdeye daily limit reached, falling back to DexScreener');
    return getDexScreenerPrice(tokenMint);
  }

  try {
    const { data } = await axios.get(`${BIRDEYE_BASE}/defi/price`, {
      params: { address: tokenMint },
      headers: {
        'X-API-KEY': env.BIRDEYE_API_KEY,
        accept: 'application/json',
      },
      timeout: 5000,
    });

    const price = data.data?.value ?? null;
    if (price !== null) {
      await redis.setex(cacheKey, DETECTION.BIRDEYE_CACHE_TTL, price.toString());
    }
    return price;
  } catch (err) {
    logger.error({ err, tokenMint }, 'Birdeye price fetch failed');
    return getDexScreenerPrice(tokenMint);
  }
}

export async function getTokenOverview(tokenMint: string): Promise<{
  symbol: string;
  name: string;
  price: number;
  mc: number;
  v24h: number;
} | null> {
  try {
    const { data } = await axios.get(
      `${BIRDEYE_BASE}/defi/token_overview`,
      {
        params: { address: tokenMint },
        headers: {
          'X-API-KEY': env.BIRDEYE_API_KEY,
          accept: 'application/json',
        },
        timeout: 5000,
      }
    );

    const d = data.data;
    if (!d) return null;

    return {
      symbol: d.symbol || 'UNKNOWN',
      name: d.name || 'Unknown Token',
      price: d.price || 0,
      mc: d.mc || 0,
      v24h: d.v24hUSD || 0,
    };
  } catch (err) {
    logger.error({ err, tokenMint }, 'Birdeye token overview fetch failed');
    return null;
  }
}
