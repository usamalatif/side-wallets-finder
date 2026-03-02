import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  APP_URL: z.string().url().default('http://localhost:3001'),
  JWT_SECRET: z.string().min(32),

  DATABASE_URL: z.string().startsWith('postgresql://'),
  REDIS_URL: z.string(),

  HELIUS_API_KEY: z.string().min(1),
  HELIUS_RPC_URL: z.string().url(),
  HELIUS_WEBHOOK_SECRET: z.string().min(1),

  BIRDEYE_API_KEY: z.string().min(1),

  SOLSCAN_API_KEY: z.string().optional(),

  HELIO_API_KEY: z.string().optional(),
  HELIO_WEBHOOK_SECRET: z.string().optional(),
  HELIO_PLAN_ID_PRO: z.string().optional(),
  HELIO_PLAN_ID_ELITE: z.string().optional(),
  HELIO_PLAN_ID_FUND: z.string().optional(),

  TELEGRAM_BOT_TOKEN: z.string().min(1),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    console.error('Invalid environment variables:');
    console.error(result.error.flatten().fieldErrors);
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();
