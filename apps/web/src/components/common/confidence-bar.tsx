import { cn } from '@/lib/utils';

interface ConfidenceBarProps {
  score: number;
  showLabel?: boolean;
  size?: 'sm' | 'md';
}

export function ConfidenceBar({ score, showLabel = true, size = 'sm' }: ConfidenceBarProps) {
  const color =
    score >= 70 ? '#00ff88' : score >= 40 ? '#f59e0b' : '#6b7280';

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className={cn(
        'flex-1 rounded-full bg-white/5 overflow-hidden',
        size === 'sm' ? 'h-1' : 'h-1.5'
      )}>
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
      {showLabel && (
        <span
          className="text-xs font-mono font-medium w-8 text-right flex-shrink-0"
          style={{ color }}
        >
          {Math.round(score)}%
        </span>
      )}
    </div>
  );
}
