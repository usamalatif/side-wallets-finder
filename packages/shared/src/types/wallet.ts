export enum WalletType {
  MAIN = 'MAIN',
  SIDE = 'SIDE',
  FRESH = 'FRESH',
  UNKNOWN = 'UNKNOWN',
}

export type DiscoveryMethod = 'sol_out' | 'bundle' | 'supply' | 'graph';

export interface WalletData {
  address: string;
  kolId: string | null;
  type: WalletType;
  confidenceScore: number;
  discoveryMethod: DiscoveryMethod | null;
  firstSeen: string;
  lastActive: string | null;
  solBalance: number;
}

export interface WalletEdgeData {
  id: string;
  fromAddress: string;
  toAddress: string;
  relationshipType: string;
  totalSolTransferred: number;
  totalTransfers: number;
  firstTransferAt: string;
}

export interface WalletGraphResponse {
  nodes: Array<{
    id: string;
    attributes: {
      type: WalletType;
      confidenceScore: number;
      kolName?: string;
    };
  }>;
  edges: Array<{
    source: string;
    target: string;
    attributes: {
      type: string;
      totalSol: number;
      transfers: number;
    };
  }>;
}
