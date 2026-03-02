export interface BundleData {
  id: string;
  tokenMint: string;
  detectedAt: string;
  walletAddresses: string[];
  blockStart: string; // BigInt serialized as string
  blockEnd: string;
  confidenceScore: number;
}
