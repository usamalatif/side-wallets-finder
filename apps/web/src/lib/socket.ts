'use client';

import { io, type Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function connectSocket(): Socket {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket(): void {
  socket?.disconnect();
}

// Typed socket events
export interface NewSideWalletEvent {
  kolId: string;
  kolName: string;
  walletAddress: string;
  confidenceScore: number;
  discoveryMethod: string;
  amountSol?: number;
}

export interface BundleDetectedEvent {
  bundleId: string;
  tokenMint: string;
  tokenSymbol: string;
  walletCount: number;
  knownKolsInvolved: string[];
  confidenceScore: number;
}

export interface TradeEvent {
  walletAddress: string;
  kolName?: string;
  type: string;
  tokenMint?: string;
  amountSol?: number;
}
