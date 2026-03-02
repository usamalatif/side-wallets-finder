export enum SubscriptionTier {
  FREE = 'FREE',
  PRO = 'PRO',
  ELITE = 'ELITE',
  FUND = 'FUND',
}

export interface UserData {
  id: string;
  email: string | null;
  telegramChatId: string | null;
  tier: SubscriptionTier;
  createdAt: string;
}
