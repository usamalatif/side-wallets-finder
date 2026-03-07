import { cn } from '@/lib/utils';

type WalletType = 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN';

const config: Record<WalletType, { label: string; className: string }> = {
  MAIN:    { label: 'MAIN',    className: 'bg-blue-500/10 text-blue-400 border-blue-500/20' },
  SIDE:    { label: 'SIDE',    className: 'bg-accent/10 text-accent border-accent/20' },
  FRESH:   { label: 'FRESH',   className: 'bg-amber-500/10 text-amber-400 border-amber-500/20' },
  UNKNOWN: { label: 'UNKNOWN', className: 'bg-white/5 text-muted border-white/10' },
};

interface WalletTypeBadgeProps {
  type: WalletType | string;
  size?: 'xs' | 'sm';
}

export function WalletTypeBadge({ type, size = 'xs' }: WalletTypeBadgeProps) {
  const cfg = config[type as WalletType] || config.UNKNOWN;
  return (
    <span className={cn(
      'inline-flex items-center font-mono font-semibold border rounded tracking-wider',
      size === 'xs' ? 'text-[10px] px-1.5 py-0.5' : 'text-xs px-2 py-0.5',
      cfg.className
    )}>
      {cfg.label}
    </span>
  );
}
