'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { formatAddress } from '@/lib/utils';

export type WalletNodeType = 'MAIN' | 'SIDE' | 'FRESH' | 'UNKNOWN';

export interface WalletNodeData {
  address: string;
  type: WalletNodeType;
  confidenceScore: number;
  kolName: string | null;
  solBalance: number;
  isCenter: boolean;
}

const NODE_STYLES: Record<WalletNodeType, { fill: string; border: string; glow: string }> = {
  MAIN:    { fill: '#0d1f35', border: '#3b82f6', glow: '' },
  SIDE:    { fill: '#031a0e', border: '#00ff88', glow: '0 0 16px rgba(0,255,136,0.4)' },
  FRESH:   { fill: '#1f1200', border: '#f59e0b', glow: '' },
  UNKNOWN: { fill: '#141414', border: '#374151', glow: '' },
};

const LABEL_COLORS: Record<WalletNodeType, string> = {
  MAIN:    '#3b82f6',
  SIDE:    '#00ff88',
  FRESH:   '#f59e0b',
  UNKNOWN: '#6b7280',
};

export const WalletNode = memo(function WalletNode({ data, selected }: NodeProps) {
  const d = data as unknown as WalletNodeData;
  const style = NODE_STYLES[d.type];
  const labelColor = LABEL_COLORS[d.type];
  const size = d.isCenter ? 60 : 48;

  return (
    <div className="relative flex flex-col items-center" style={{ width: size + 32 }}>
      <Handle type="target" position={Position.Top} style={{ opacity: 0 }} />
      <Handle type="source" position={Position.Bottom} style={{ opacity: 0 }} />

      {/* Node circle */}
      <div
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          background: style.fill,
          border: `2px solid ${style.border}`,
          boxShadow: selected
            ? `0 0 0 3px ${style.border}44, ${style.glow}`
            : style.glow || undefined,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          cursor: 'pointer',
          transition: 'box-shadow 0.15s ease',
        }}
      >
        {/* Confidence arc for SIDE/FRESH */}
        {(d.type === 'SIDE' || d.type === 'FRESH') && d.confidenceScore > 0 && (
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            style={{ position: 'absolute', top: 0, left: 0, transform: 'rotate(-90deg)' }}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={size / 2 - 3}
              fill="none"
              stroke={style.border}
              strokeWidth={2}
              strokeOpacity={0.2}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={size / 2 - 3}
              fill="none"
              stroke={style.border}
              strokeWidth={2}
              strokeDasharray={`${(d.confidenceScore / 100) * Math.PI * (size - 6)} ${Math.PI * (size - 6)}`}
            />
          </svg>
        )}

        {/* Type label */}
        <span style={{ fontSize: 9, fontWeight: 700, color: labelColor, letterSpacing: 1, fontFamily: 'monospace', zIndex: 1 }}>
          {d.type}
        </span>
        {d.isCenter && (
          <span style={{ fontSize: 7, color: style.border, opacity: 0.7, zIndex: 1 }}>CENTER</span>
        )}
      </div>

      {/* Address label */}
      <div style={{ marginTop: 5, textAlign: 'center' }}>
        {d.kolName && (
          <p style={{ fontSize: 9, color: '#e5e5e5', fontWeight: 600, marginBottom: 1 }}>
            {d.kolName}
          </p>
        )}
        <p style={{ fontSize: 9, color: '#6b7280', fontFamily: 'monospace' }}>
          {formatAddress(d.address, 4)}
        </p>
      </div>
    </div>
  );
});
