import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: LucideIcon;
  accent?: boolean;
  sub?: string;
}

export function StatCard({ label, value, icon: Icon, accent, sub }: StatCardProps) {
  return (
    <div className={cn(
      'rounded-xl border p-4 flex flex-col gap-2',
      accent
        ? 'bg-accent/5 border-accent/20'
        : 'bg-card border-border'
    )}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted font-medium uppercase tracking-wider">{label}</span>
        {Icon && (
          <Icon className={cn('w-4 h-4', accent ? 'text-accent' : 'text-muted')} />
        )}
      </div>
      <p className={cn(
        'text-2xl font-bold tracking-tight',
        accent ? 'text-accent' : 'text-[#e5e5e5]'
      )}>
        {value}
      </p>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </div>
  );
}
