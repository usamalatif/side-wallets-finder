'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, Bell, Send, LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/auth';
import { TelegramLink } from '@/components/account/telegram-link';
import { AlertConfigList } from '@/components/account/alert-config-list';

const TIER_COLORS = {
  FREE:  'bg-white/5 text-muted',
  PRO:   'bg-accent/10 text-accent',
  ELITE: 'bg-purple-500/10 text-purple-400',
  FUND:  'bg-amber-500/10 text-amber-400',
};

const TIER_FEATURES = {
  FREE:  { delay: '15 min delay', kols: '3 KOLs', scans: '5 scans/day' },
  PRO:   { delay: '5 min delay', kols: '25 KOLs', scans: '50 scans/day' },
  ELITE: { delay: 'Real-time', kols: '100 KOLs', scans: '500 scans/day' },
  FUND:  { delay: 'Real-time', kols: 'Unlimited', scans: 'Unlimited' },
};

export default function AccountPage() {
  const router = useRouter();
  const { user, logout } = useAuthStore();

  useEffect(() => {
    if (!user) router.replace('/login');
  }, [user, router]);

  if (!user) return null;

  const tier = user.tier;
  const features = TIER_FEATURES[tier];

  return (
    <div className="max-w-2xl space-y-6">
      {/* Profile */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-accent/10 border border-accent/20 flex items-center justify-center">
              <User className="w-5 h-5 text-accent" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#e5e5e5]">{user.email || 'Anonymous'}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs font-bold px-2 py-0.5 rounded ${TIER_COLORS[tier]}`}>
                  {tier}
                </span>
                <span className="text-xs text-muted">{features.delay}</span>
              </div>
            </div>
          </div>
          <button
            onClick={() => { logout(); router.push('/login'); }}
            className="flex items-center gap-1.5 text-xs text-muted hover:text-danger transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        {/* Tier limits */}
        <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-border">
          {Object.entries(features).map(([key, val]) => (
            <div key={key} className="text-center">
              <p className="text-xs text-muted capitalize">{key.replace('_', ' ')}</p>
              <p className="text-sm font-semibold text-[#e5e5e5] mt-0.5">{val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Telegram */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Send className="w-4 h-4 text-muted" />
          <h3 className="text-sm font-semibold text-[#e5e5e5]">Telegram Alerts</h3>
        </div>
        <TelegramLink />
      </div>

      {/* Alerts */}
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Bell className="w-4 h-4 text-muted" />
          <h3 className="text-sm font-semibold text-[#e5e5e5]">Alert Configs</h3>
        </div>
        <AlertConfigList />
      </div>
    </div>
  );
}
