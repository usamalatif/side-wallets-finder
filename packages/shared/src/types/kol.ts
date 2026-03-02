import { WalletData } from './wallet.js';

export interface KOLData {
  id: string;
  name: string;
  twitterHandle: string | null;
  verified: boolean;
  createdAt: string;
}

export interface KOLWithWallets extends KOLData {
  wallets: WalletData[];
}
