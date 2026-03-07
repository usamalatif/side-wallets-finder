import type { Server as SocketIOServer } from 'socket.io';

let io: SocketIOServer | null = null;

export function setSocketIO(socketIO: SocketIOServer): void {
  io = socketIO;
}

export function emitNewSideWallet(data: {
  kolId: string;
  kolName: string;
  walletAddress: string;
  confidenceScore: number;
  discoveryMethod: string;
}): void {
  io?.emit('wallet:new_side', {
    ...data,
    timestamp: new Date().toISOString(),
  });
}

export function emitTrade(data: {
  walletAddress: string;
  kolId: string;
  tokenMint: string;
  tokenSymbol: string;
  type: 'buy' | 'sell';
  amountSol: number;
}): void {
  io?.emit('wallet:trade', {
    ...data,
    timestamp: new Date().toISOString(),
  });
}

export function emitBundleDetected(data: {
  bundleId: string;
  tokenMint: string;
  tokenSymbol: string;
  walletCount: number;
  knownKolsInvolved: string[];
  confidenceScore: number;
}): void {
  io?.emit('bundle:detected', data);
}

export function emitScanComplete(
  kolId: string,
  result: { walletsFound: number; txProcessed: number }
): void {
  io?.emit('scan:complete', {
    kolId,
    ...result,
    timestamp: new Date().toISOString(),
  });
}
