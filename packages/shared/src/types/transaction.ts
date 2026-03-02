export type TransactionType = 'swap' | 'transfer' | 'bundle_buy';

export interface TransactionData {
  signature: string;
  walletAddress: string;
  type: TransactionType;
  tokenMint: string | null;
  amountSol: number | null;
  amountTokens: number | null;
  timestamp: string;
  block: string; // BigInt serialized as string
}
