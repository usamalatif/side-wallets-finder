'use client';

import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { LogIn, LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/auth';

const pageTitles: Record<string, string> = {
  '/kols': 'KOL Tracker',
  '/feed': 'Live Feed',
  '/account': 'Account',
  '/login': 'Sign In',
  '/register': 'Create Account',
};

function getTitle(pathname: string): string {
  if (pathname.startsWith('/kols/')) return 'KOL Detail';
  return pageTitles[pathname] || 'ShadowTrack';
}

export function TopBar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  const title = getTitle(pathname);

  return (
    <header className="h-14 border-b border-border flex items-center justify-between px-6 bg-surface/80 backdrop-blur-sm sticky top-0 z-20">
      <h1 className="text-sm font-semibold text-[#e5e5e5]">{title}</h1>
      <div className="flex items-center gap-3">
        {/* Live indicator */}
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
          Live
        </div>

        {user ? (
          <button
            onClick={logout}
            className="flex items-center gap-1.5 text-xs text-muted hover:text-[#e5e5e5] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        ) : (
          <Link
            href="/login"
            className="flex items-center gap-1.5 text-xs text-accent hover:text-accent-dim transition-colors"
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
