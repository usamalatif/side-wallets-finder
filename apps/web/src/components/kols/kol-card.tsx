import Link from 'next/link';
import { Twitter, Wallet, ShieldCheck } from 'lucide-react';
import type { KOLSummary } from '@/lib/api';

interface KolCardProps {
  kol: KOLSummary;
}

export function KolCard({ kol }: KolCardProps) {
  return (
    <Link
      href={`/kols/${kol.id}`}
      className="block bg-card border border-border rounded-xl p-4 hover:border-accent/30 hover:bg-accent/[0.02] transition-all group"
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center flex-shrink-0">
            <span className="text-sm font-bold text-accent">{kol.name[0].toUpperCase()}</span>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-semibold text-[#e5e5e5] group-hover:text-accent transition-colors">
                {kol.name}
              </p>
              {kol.verified && (
                <ShieldCheck className="w-3.5 h-3.5 text-accent" />
              )}
            </div>
            {kol.twitterHandle && (
              <div className="flex items-center gap-1 mt-0.5">
                <Twitter className="w-3 h-3 text-muted" />
                <span className="text-xs text-muted">@{kol.twitterHandle}</span>
              </div>
            )}
          </div>
        </div>
        <span className="text-[10px] text-muted font-mono">
          {new Date(kol.createdAt).toLocaleDateString()}
        </span>
      </div>

      {/* Wallets count */}
      <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-border">
        <Wallet className="w-3.5 h-3.5 text-muted" />
        <span className="text-xs text-muted">
          <span className="text-[#e5e5e5] font-medium">{kol.walletCount}</span> wallet{kol.walletCount !== 1 ? 's' : ''} tracked
        </span>
      </div>
    </Link>
  );
}
