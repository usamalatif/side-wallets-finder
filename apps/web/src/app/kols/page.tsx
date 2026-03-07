'use client';

import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users, Loader2, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { KolCard } from '@/components/kols/kol-card';
import { KolSearch } from '@/components/kols/kol-search';
import { StatCard } from '@/components/common/stat-card';

export default function KolsPage() {
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState<string | undefined>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['kols', search],
    queryFn: () => api.kols.list({ search: search || undefined, limit: 24 }),
  });

  const handleSearch = useCallback((val: string) => {
    setSearch(val);
    setCursor(undefined);
  }, []);

  const totalWallets = data?.data.reduce((sum, k) => sum + k.walletCount, 0) ?? 0;

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Stats row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="KOLs Tracked"
          value={data?.data.length ?? '—'}
          icon={Users}
          accent
        />
        <StatCard
          label="Total Wallets"
          value={totalWallets}
          icon={Users}
        />
        <StatCard
          label="Side Wallets"
          value="—"
          sub="Live detection"
        />
        <StatCard
          label="Bundles Detected"
          value="—"
          sub="Last 24h"
        />
      </div>

      {/* Search + header */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <div className="flex-1 max-w-md">
          <KolSearch onSearch={handleSearch} />
        </div>
        <a
          href="/account"
          className="flex items-center gap-2 px-4 py-2.5 bg-accent/10 border border-accent/20 text-accent text-sm font-medium rounded-xl hover:bg-accent/20 transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add KOL
        </a>
      </div>

      {/* Grid */}
      {isLoading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-accent animate-spin" />
        </div>
      )}

      {error && (
        <div className="text-center py-20">
          <p className="text-danger text-sm">Failed to load KOLs. Is the API running?</p>
          <p className="text-muted text-xs mt-1">{(error as Error).message}</p>
        </div>
      )}

      {data && data.data.length === 0 && (
        <div className="text-center py-20">
          <Users className="w-10 h-10 text-muted mx-auto mb-3" />
          <p className="text-muted text-sm">No KOLs found{search ? ` for "${search}"` : ''}</p>
        </div>
      )}

      {data && data.data.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {data.data.map((kol) => (
            <KolCard key={kol.id} kol={kol} />
          ))}
        </div>
      )}

      {data?.hasMore && (
        <div className="flex justify-center pt-4">
          <button
            onClick={() => setCursor(data.cursor ?? undefined)}
            className="px-6 py-2 text-sm text-muted hover:text-accent border border-border hover:border-accent/30 rounded-xl transition-colors"
          >
            Load more
          </button>
        </div>
      )}
    </div>
  );
}
