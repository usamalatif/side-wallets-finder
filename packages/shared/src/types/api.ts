import { SubscriptionTier } from './user.js';

export interface PaginatedResponse<T> {
  data: T[];
  cursor: string | null;
  hasMore: boolean;
  total?: number;
}

export interface ApiError {
  error: string;
  details?: unknown;
}

export interface TierLimits {
  maxKols: number;
  alertDelay: number; // seconds, 0 = real-time
  scansPerDay: number;
  hasGraph: boolean;
  hasBundles: boolean;
  hasApi: boolean;
}

export const TIER_LIMITS: Record<SubscriptionTier, TierLimits> = {
  [SubscriptionTier.FREE]: {
    maxKols: 5,
    alertDelay: 15 * 60,
    scansPerDay: 3,
    hasGraph: false,
    hasBundles: false,
    hasApi: false,
  },
  [SubscriptionTier.PRO]: {
    maxKols: 50,
    alertDelay: 0,
    scansPerDay: 50,
    hasGraph: true,
    hasBundles: false,
    hasApi: false,
  },
  [SubscriptionTier.ELITE]: {
    maxKols: Infinity,
    alertDelay: 0,
    scansPerDay: Infinity,
    hasGraph: true,
    hasBundles: true,
    hasApi: true,
  },
  [SubscriptionTier.FUND]: {
    maxKols: Infinity,
    alertDelay: 0,
    scansPerDay: Infinity,
    hasGraph: true,
    hasBundles: true,
    hasApi: true,
  },
} as const;
