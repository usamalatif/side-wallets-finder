import IORedis from 'ioredis';
import { env } from '../config/env.js';
import { logger } from './logger.js';

export const redis = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
});

redis.on('error', (err) => {
  logger.error({ err }, 'Redis connection error');
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

// BullMQ bundles its own ioredis version, so we pass config instead of instances
export function getBullMQConnectionConfig() {
  return {
    url: env.REDIS_URL,
    maxRetriesPerRequest: null as null,
    enableReadyCheck: false,
  };
}
