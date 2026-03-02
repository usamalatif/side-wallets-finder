import axios from 'axios';
import { logger } from '../lib/logger.js';

const DEX_BASE = 'https://api.dexscreener.com/latest/dex';

export async function getDexScreenerPrice(
  tokenMint: string
): Promise<number | null> {
  try {
    const { data } = await axios.get(`${DEX_BASE}/tokens/${tokenMint}`, {
      timeout: 5000,
    });
    const pair = data.pairs?.[0];
    return pair ? parseFloat(pair.priceUsd) : null;
  } catch (err) {
    logger.error({ err, tokenMint }, 'DexScreener price fetch failed');
    return null;
  }
}

export async function getTokenMetadata(tokenMint: string): Promise<{
  symbol: string;
  name: string;
  priceUsd: number;
  liquidity: number | null;
  volume24h: number | null;
  priceChange24h: number | null;
} | null> {
  try {
    const { data } = await axios.get(`${DEX_BASE}/tokens/${tokenMint}`, {
      timeout: 5000,
    });
    const pair = data.pairs?.[0];
    if (!pair) return null;

    return {
      symbol: pair.baseToken?.symbol || 'UNKNOWN',
      name: pair.baseToken?.name || 'Unknown Token',
      priceUsd: parseFloat(pair.priceUsd) || 0,
      liquidity: pair.liquidity?.usd ?? null,
      volume24h: pair.volume?.h24 ?? null,
      priceChange24h: pair.priceChange?.h24 ?? null,
    };
  } catch (err) {
    logger.error({ err, tokenMint }, 'DexScreener metadata fetch failed');
    return null;
  }
}
