'use client';

import { useState, useEffect } from 'react';
import { Radio, Wifi, WifiOff } from 'lucide-react';
import { LiveFeed } from '@/components/feed/live-feed';
import { getSocket, connectSocket } from '@/lib/socket';

export default function FeedPage() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socket = connectSocket();
    setConnected(socket.connected);

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    return () => {
      socket.off('connect');
      socket.off('disconnect');
    };
  }, []);

  return (
    <div className="max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-[#e5e5e5] flex items-center gap-2">
            <Radio className="w-4 h-4 text-accent" />
            Live Intelligence Feed
          </h2>
          <p className="text-xs text-muted mt-1">
            Real-time detection events — side wallets, bundles, trades
          </p>
        </div>

        <div className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-full border ${
          connected
            ? 'text-accent border-accent/20 bg-accent/5'
            : 'text-muted border-border bg-card'
        }`}>
          {connected ? (
            <><Wifi className="w-3 h-3" /> Connected</>
          ) : (
            <><WifiOff className="w-3 h-3" /> Connecting...</>
          )}
        </div>
      </div>

      {/* Feed */}
      <LiveFeed />
    </div>
  );
}
