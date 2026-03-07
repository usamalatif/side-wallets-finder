'use client';

import { ShieldAlert, Zap, ArrowRightLeft } from 'lucide-react';
import { AddressDisplay } from '@/components/common/address-display';
import { formatSol, timeAgo } from '@/lib/utils';
import { motion } from 'framer-motion';

export type FeedEventType = 'new_side_wallet' | 'bundle' | 'trade';

export interface FeedEvent {
  id: string;
  type: FeedEventType;
  timestamp: string;
  kolName?: string;
  walletAddress?: string;
  confidenceScore?: number;
  amountSol?: number;
  tokenMint?: string;
  tokenSymbol?: string;
  walletCount?: number;
  knownKolsInvolved?: string[];
  discoveryMethod?: string;
}

const config = {
  new_side_wallet: {
    icon: ShieldAlert,
    label: 'NEW SIDE WALLET',
    border: 'border-accent/30',
    bg: 'bg-accent/5',
    iconColor: 'text-accent',
    labelColor: 'text-accent',
  },
  bundle: {
    icon: Zap,
    label: 'BUNDLE DETECTED',
    border: 'border-warning/30',
    bg: 'bg-warning/5',
    iconColor: 'text-warning',
    labelColor: 'text-warning',
  },
  trade: {
    icon: ArrowRightLeft,
    label: 'TRADE',
    border: 'border-border',
    bg: 'bg-card',
    iconColor: 'text-muted',
    labelColor: 'text-muted',
  },
};

interface FeedItemProps {
  event: FeedEvent;
}

export function FeedItem({ event }: FeedItemProps) {
  const cfg = config[event.type];
  const Icon = cfg.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`border ${cfg.border} ${cfg.bg} rounded-xl p-4`}
    >
      <div className="flex items-start gap-3">
        <div className={`mt-0.5 flex-shrink-0 ${cfg.iconColor}`}>
          <Icon className="w-4 h-4" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className={`text-[10px] font-bold tracking-widest ${cfg.labelColor}`}>
              {cfg.label}
            </span>
            <span className="text-[10px] text-muted font-mono flex-shrink-0">
              {timeAgo(event.timestamp)}
            </span>
          </div>

          {event.type === 'new_side_wallet' && (
            <div className="space-y-1">
              {event.kolName && (
                <p className="text-sm font-medium text-[#e5e5e5]">{event.kolName}</p>
              )}
              {event.walletAddress && (
                <AddressDisplay address={event.walletAddress} chars={6} />
              )}
              <div className="flex items-center gap-3 mt-2 text-xs text-muted">
                {event.confidenceScore != null && (
                  <span>
                    Confidence:{' '}
                    <span className="text-accent font-semibold">{event.confidenceScore}%</span>
                  </span>
                )}
                {event.amountSol != null && (
                  <span>Funded: <span className="text-[#e5e5e5]">{formatSol(event.amountSol)}</span></span>
                )}
                {event.discoveryMethod && (
                  <span className="capitalize">{event.discoveryMethod.replace('_', ' ')}</span>
                )}
              </div>
            </div>
          )}

          {event.type === 'bundle' && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-[#e5e5e5]">
                {event.walletCount} wallets coordinated on{' '}
                {event.tokenSymbol || (event.tokenMint ? event.tokenMint.slice(0, 8) + '...' : 'unknown token')}
              </p>
              {event.knownKolsInvolved && event.knownKolsInvolved.length > 0 && (
                <p className="text-xs text-muted">
                  KOLs: <span className="text-[#e5e5e5]">{event.knownKolsInvolved.join(', ')}</span>
                </p>
              )}
              {event.confidenceScore != null && (
                <p className="text-xs text-muted">
                  Confidence: <span className="text-warning font-semibold">{event.confidenceScore}%</span>
                </p>
              )}
            </div>
          )}

          {event.type === 'trade' && (
            <div className="space-y-1">
              {event.kolName && (
                <p className="text-sm text-[#e5e5e5]">{event.kolName}</p>
              )}
              {event.walletAddress && (
                <AddressDisplay address={event.walletAddress} chars={4} />
              )}
              {event.amountSol != null && (
                <p className="text-xs text-muted">
                  Amount: <span className="text-[#e5e5e5] font-mono">{formatSol(event.amountSol)}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
