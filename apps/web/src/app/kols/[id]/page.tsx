'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, Twitter, ShieldCheck, Wallet,
  Loader2, ShieldAlert, History, CheckCircle2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { connectSocket } from '@/lib/socket';
import { WalletRow } from '@/components/kols/wallet-row';
import { KolActivityTable } from '@/components/kols/kol-activity-table';
import { WalletGraph } from '@/components/graph/wallet-graph';
import { StatCard } from '@/components/common/stat-card';

type Tab = 'wallets' | 'activity' | 'graph';
type ScanState = 'idle' | 'scanning' | 'done';
interface ScanResult { walletsFound: number; txProcessed: number }

export default function KolDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('wallets');
  const [scanState, setScanState] = useState<ScanState>('idle');
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);

  const { data: kol, isLoading } = useQuery({
    queryKey: ['kol', id],
    queryFn: () => api.kols.get(id),
  });

  useEffect(() => {
    const socket = connectSocket();
    const handler = (data: { kolId: string } & ScanResult) => {
      if (data.kolId !== id) return;
      setScanResult({ walletsFound: data.walletsFound, txProcessed: data.txProcessed });
      setScanState('done');
      queryClient.invalidateQueries({ queryKey: ['kol', id] });
    };
    socket.on('scan:complete', handler);
    return () => { socket.off('scan:complete', handler); };
  }, [id, queryClient]);

  const handleScan = async () => {
    if (scanState === 'scanning') return;
    setScanState('scanning');
    setScanResult(null);
    try {
      await api.kols.scan(id);
    } catch {
      setScanState('idle');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-6 h-6 text-accent animate-spin" />
      </div>
    );
  }

  if (!kol) {
    return <div className="text-center py-20 text-muted">KOL not found</div>;
  }

  const mainWallet = kol.wallets.find((w) => w.type === 'MAIN');
  const sideWallets = kol.wallets.filter((w) => w.type === 'SIDE');
  const freshWallets = kol.wallets.filter((w) => w.type === 'FRESH');

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Back */}
      <Link
        href="/kols"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        All KOLs
      </Link>

      {/* Header */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center flex-shrink-0">
            <span className="text-2xl font-bold text-accent">
              {kol.name[0].toUpperCase()}
            </span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold text-[#e5e5e5]">{kol.name}</h2>
              {kol.verified && (
                <ShieldCheck className="w-5 h-5 text-accent" />
              )}
            </div>
            {kol.twitterHandle && (
              <a
                href={`https://twitter.com/${kol.twitterHandle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-accent transition-colors mt-1"
              >
                <Twitter className="w-3.5 h-3.5" />
                @{kol.twitterHandle}
              </a>
            )}
          </div>

          {/* Scan History button */}
          <div className="flex-shrink-0 flex flex-col items-end gap-1.5">
            <button
              onClick={handleScan}
              disabled={scanState === 'scanning'}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all border ${
                scanState === 'scanning'
                  ? 'bg-accent/10 text-accent border-accent/30 cursor-not-allowed'
                  : scanState === 'done'
                  ? 'bg-accent/10 text-accent border-accent/30 hover:bg-accent/20'
                  : 'bg-card text-muted border-border hover:text-[#e5e5e5] hover:border-accent/30'
              }`}
            >
              {scanState === 'scanning' ? (
                <><Loader2 className="w-3.5 h-3.5 animate-spin" />Scanning...</>
              ) : scanState === 'done' ? (
                <><CheckCircle2 className="w-3.5 h-3.5" />Scan Again</>
              ) : (
                <><History className="w-3.5 h-3.5" />Scan History</>
              )}
            </button>
            {scanResult && (
              <p className="text-[10px] text-muted">
                {scanResult.walletsFound > 0
                  ? <span className="text-accent">{scanResult.walletsFound} wallet{scanResult.walletsFound !== 1 ? 's' : ''} found</span>
                  : 'No new wallets'
                }
                {' · '}{scanResult.txProcessed} txs scanned
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <StatCard label="Total Wallets" value={kol.wallets.length} icon={Wallet} />
        <StatCard label="Side Wallets" value={sideWallets.length} icon={ShieldAlert} accent={sideWallets.length > 0} />
        <StatCard label="Fresh Wallets" value={freshWallets.length} />
        <StatCard
          label="Max Confidence"
          value={sideWallets.length > 0
            ? `${Math.max(...sideWallets.map((w) => w.confidenceScore)).toFixed(0)}%`
            : '—'
          }
          accent={sideWallets.length > 0}
        />
      </div>

      {/* Tabs */}
      <div>
        <div className="flex gap-0 border-b border-border mb-0">
          {(['wallets', 'activity', 'graph'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-5 py-2.5 text-sm font-medium capitalize transition-colors border-b-2 -mb-px ${
                tab === t
                  ? 'border-accent text-accent'
                  : 'border-transparent text-muted hover:text-[#e5e5e5]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Wallets tab */}
        {tab === 'wallets' && (
          <div className="bg-card border border-border rounded-b-xl rounded-tr-xl overflow-hidden">
            {kol.wallets.length === 0 ? (
              <div className="text-center py-12 text-muted text-sm">No wallets found</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left text-xs text-muted font-medium py-3 px-4">Type</th>
                      <th className="text-left text-xs text-muted font-medium py-3 px-4">Address</th>
                      <th className="text-left text-xs text-muted font-medium py-3 px-4 w-40">Confidence</th>
                      <th className="text-left text-xs text-muted font-medium py-3 px-4">Balance</th>
                      <th className="text-left text-xs text-muted font-medium py-3 px-4">Discovery</th>
                      <th className="text-left text-xs text-muted font-medium py-3 px-4">Last Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {kol.wallets.map((w) => (
                      <WalletRow key={w.address} wallet={w} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Activity tab */}
        {tab === 'activity' && (
          <div className="bg-card border border-border rounded-b-xl rounded-tr-xl overflow-hidden">
            <KolActivityTable kolId={id} />
          </div>
        )}

        {/* Graph tab */}
        {tab === 'graph' && (
          <div className="bg-card border border-border rounded-b-xl rounded-tr-xl p-4">
            {mainWallet ? (
              <WalletGraph centerAddress={mainWallet.address} />
            ) : (
              <div className="text-center py-12 text-muted text-sm">
                No main wallet found for this KOL
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
