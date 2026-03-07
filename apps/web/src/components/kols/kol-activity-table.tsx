'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, ChevronRight } from 'lucide-react';
import { api } from '@/lib/api';
import { AddressDisplay } from '@/components/common/address-display';
import { WalletTypeBadge } from '@/components/common/wallet-type-badge';
import { timeAgo, formatSol } from '@/lib/utils';

interface KolActivityTableProps {
  kolId: string;
}

export function KolActivityTable({ kolId }: KolActivityTableProps) {
  const [cursor, setCursor] = useState<string | undefined>();

  const { data, isLoading } = useQuery({
    queryKey: ['kol-activity', kolId, cursor],
    queryFn: () => api.kols.activity(kolId, cursor),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-5 h-5 text-accent animate-spin" />
      </div>
    );
  }

  if (!data?.data.length) {
    return (
      <div className="text-center py-12 text-muted text-sm">No activity yet</div>
    );
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left text-xs text-muted font-medium py-2 px-4">Wallet</th>
              <th className="text-left text-xs text-muted font-medium py-2 px-4">Type</th>
              <th className="text-left text-xs text-muted font-medium py-2 px-4">Action</th>
              <th className="text-left text-xs text-muted font-medium py-2 px-4">Amount</th>
              <th className="text-left text-xs text-muted font-medium py-2 px-4">Time</th>
            </tr>
          </thead>
          <tbody>
            {data.data.map((tx) => (
              <tr key={tx.signature} className="border-b border-border last:border-0 hover:bg-white/[0.02] transition-colors">
                <td className="py-3 px-4">
                  <AddressDisplay address={tx.walletAddress} chars={4} />
                </td>
                <td className="py-3 px-4">
                  {tx.walletType && <WalletTypeBadge type={tx.walletType} />}
                </td>
                <td className="py-3 px-4">
                  <span className={`text-xs font-mono uppercase ${
                    tx.type === 'swap' ? 'text-accent' :
                    tx.type === 'transfer' ? 'text-blue-400' : 'text-muted'
                  }`}>
                    {tx.type}
                  </span>
                </td>
                <td className="py-3 px-4 font-mono text-xs text-[#e5e5e5]">
                  {formatSol(tx.amountSol)}
                </td>
                <td className="py-3 px-4 text-xs text-muted">
                  {timeAgo(tx.timestamp)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.hasMore && (
        <div className="flex justify-center pt-4">
          <button
            onClick={() => setCursor(data.cursor ?? undefined)}
            className="flex items-center gap-1.5 text-xs text-muted hover:text-accent transition-colors"
          >
            Load more <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
