'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Users, Radio, User, Activity, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/auth';

const navItems = [
  { href: '/kols', icon: Users, label: 'KOLs' },
  { href: '/feed', icon: Radio, label: 'Live Feed' },
  { href: '/account', icon: User, label: 'Account' },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user } = useAuthStore();

  return (
    <aside className="fixed left-0 top-0 h-full w-56 bg-surface border-r border-border flex flex-col z-30">
      {/* Logo */}
      <div className="p-5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-md bg-accent/10 border border-accent/30 flex items-center justify-center">
            <ShieldAlert className="w-4 h-4 text-accent" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#e5e5e5] tracking-tight">ShadowTrack</p>
            <p className="text-[10px] text-muted">KOL Intelligence</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5">
        {navItems.map(({ href, icon: Icon, label }) => {
          const active = pathname === href || pathname.startsWith(href + '/');
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-all',
                active
                  ? 'bg-accent/10 text-accent border border-accent/20'
                  : 'text-muted hover:text-[#e5e5e5] hover:bg-white/5'
              )}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              {label}
              {href === '/feed' && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              )}
            </Link>
          );
        })}
      </nav>

      {/* User info */}
      <div className="p-3 border-t border-border">
        {user ? (
          <div className="px-3 py-2 rounded-md bg-card">
            <p className="text-xs text-[#e5e5e5] truncate">{user.email}</p>
            <div className="flex items-center gap-1.5 mt-1">
              <span className={cn(
                'text-[10px] font-semibold px-1.5 py-0.5 rounded',
                user.tier === 'FREE' && 'bg-white/5 text-muted',
                user.tier === 'PRO' && 'bg-accent/10 text-accent',
                user.tier === 'ELITE' && 'bg-purple-500/10 text-purple-400',
                user.tier === 'FUND' && 'bg-amber-500/10 text-amber-400',
              )}>
                {user.tier}
              </span>
              {user.telegramChatId && (
                <span className="text-[10px] text-muted">• TG linked</span>
              )}
            </div>
          </div>
        ) : (
          <Link
            href="/login"
            className="block w-full text-center text-xs text-muted hover:text-accent transition-colors py-2"
          >
            Sign in →
          </Link>
        )}
      </div>
    </aside>
  );
}
