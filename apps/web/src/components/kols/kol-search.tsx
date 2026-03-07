'use client';

import { useState, useEffect } from 'react';
import { Search, X } from 'lucide-react';

interface KolSearchProps {
  onSearch: (value: string) => void;
}

export function KolSearch({ onSearch }: KolSearchProps) {
  const [value, setValue] = useState('');

  useEffect(() => {
    const t = setTimeout(() => onSearch(value), 300);
    return () => clearTimeout(t);
  }, [value, onSearch]);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search KOLs by name or handle..."
        className="w-full bg-card border border-border rounded-xl pl-10 pr-9 py-2.5 text-sm text-[#e5e5e5] placeholder:text-muted outline-none focus:border-accent/40 transition-colors"
      />
      {value && (
        <button
          onClick={() => setValue('')}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-[#e5e5e5]"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
