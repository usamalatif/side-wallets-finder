'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { formatAddress } from '@/lib/utils';

interface AddressDisplayProps {
  address: string;
  chars?: number;
  className?: string;
  showCopy?: boolean;
}

export function AddressDisplay({
  address,
  chars = 4,
  className = '',
  showCopy = true,
}: AddressDisplayProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-sm group ${className}`}>
      <span className="text-[#e5e5e5]">{formatAddress(address, chars)}</span>
      {showCopy && (
        <button
          onClick={copy}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-muted hover:text-accent"
        >
          {copied ? (
            <Check className="w-3 h-3 text-accent" />
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
      )}
    </span>
  );
}
