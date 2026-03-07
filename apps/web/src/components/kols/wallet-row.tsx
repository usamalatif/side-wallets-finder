import { ExternalLink } from 'lucide-react';
import { WalletTypeBadge } from '@/components/common/wallet-type-badge';
import { ConfidenceBar } from '@/components/common/confidence-bar';
import { AddressDisplay } from '@/components/common/address-display';
import { timeAgo, formatSol } from '@/lib/utils';
import type { WalletData } from '@/lib/api';

interface WalletRowProps {
  wallet: WalletData;
}

export function WalletRow({ wallet }: WalletRowProps) {
  return (
    <tr className="border-b border-border last:border-0 hover:bg-white/[0.02] transition-colors">
      <td className="py-3 px-4">
        <WalletTypeBadge type={wallet.type} />
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center gap-2">
          <AddressDisplay address={wallet.address} chars={6} />
          <a
            href={`https://solscan.io/account/${wallet.address}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted hover:text-accent transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </td>
      <td className="py-3 px-4 w-36">
        <ConfidenceBar score={wallet.confidenceScore} />
      </td>
      <td className="py-3 px-4 text-xs text-muted font-mono">
        {formatSol(wallet.solBalance)}
      </td>
      <td className="py-3 px-4 text-xs text-muted">
        {wallet.discoveryMethod?.replace('_', ' ') || '—'}
      </td>
      <td className="py-3 px-4 text-xs text-muted">
        {wallet.lastActive ? timeAgo(wallet.lastActive) : '—'}
      </td>
    </tr>
  );
}
