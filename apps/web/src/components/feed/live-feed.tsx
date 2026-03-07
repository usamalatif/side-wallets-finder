'use client';

import { useEffect, useState, useRef } from 'react';
import { connectSocket, disconnectSocket } from '@/lib/socket';
import { FeedItem, type FeedEvent } from './feed-item';
import type { NewSideWalletEvent, BundleDetectedEvent, TradeEvent } from '@/lib/socket';

const MAX_EVENTS = 100;

export function LiveFeed() {
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const counter = useRef(0);

  const addEvent = (event: FeedEvent) => {
    setEvents((prev) => [event, ...prev].slice(0, MAX_EVENTS));
  };

  useEffect(() => {
    const socket = connectSocket();

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('wallet:new_side', (data: NewSideWalletEvent) => {
      addEvent({
        id: `ns-${++counter.current}`,
        type: 'new_side_wallet',
        timestamp: new Date().toISOString(),
        kolName: data.kolName,
        walletAddress: data.walletAddress,
        confidenceScore: data.confidenceScore,
        amountSol: data.amountSol,
        discoveryMethod: data.discoveryMethod,
      });
    });

    socket.on('bundle:detected', (data: BundleDetectedEvent) => {
      addEvent({
        id: `bd-${++counter.current}`,
        type: 'bundle',
        timestamp: new Date().toISOString(),
        walletCount: data.walletCount,
        tokenMint: data.tokenMint,
        tokenSymbol: data.tokenSymbol,
        knownKolsInvolved: data.knownKolsInvolved,
        confidenceScore: data.confidenceScore,
      });
    });

    socket.on('wallet:trade', (data: TradeEvent) => {
      addEvent({
        id: `tr-${++counter.current}`,
        type: 'trade',
        timestamp: new Date().toISOString(),
        walletAddress: data.walletAddress,
        kolName: data.kolName,
        amountSol: data.amountSol,
        tokenMint: data.tokenMint,
      });
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('wallet:new_side');
      socket.off('bundle:detected');
      socket.off('wallet:trade');
      disconnectSocket();
    };
  }, []);

  return (
    <div className="space-y-3">
      {events.length === 0 && (
        <div className="text-center py-20">
          <div className="w-10 h-10 rounded-full border border-accent/20 bg-accent/5 flex items-center justify-center mx-auto mb-4">
            <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
          </div>
          <p className="text-muted text-sm">
            {connected ? 'Listening for events...' : 'Connecting to live feed...'}
          </p>
          <p className="text-muted/50 text-xs mt-1">
            Events appear here in real-time as they are detected
          </p>
        </div>
      )}
      {events.map((event) => (
        <FeedItem key={event.id} event={event} />
      ))}
    </div>
  );
}
