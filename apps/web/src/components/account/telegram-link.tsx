'use client';

import { useState } from 'react';
import { Send, CheckCircle, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';

export function TelegramLink() {
  const { user, setAuth, token } = useAuthStore();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  if (user?.telegramChatId) {
    return (
      <div className="flex items-center gap-2 text-sm text-accent">
        <CheckCircle className="w-4 h-4" />
        Telegram connected
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      await api.auth.linkTelegram(code.trim());
      // Refresh user data
      const { user: freshUser } = await api.auth.me();
      if (token) setAuth(freshUser, token);
      setSuccess(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to link');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex items-center gap-2 text-sm text-accent">
        <CheckCircle className="w-4 h-4" />
        Telegram linked successfully!
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-accent/5 border border-accent/20 rounded-lg p-3 text-xs text-muted">
        <p className="font-medium text-[#e5e5e5] mb-1">How to link Telegram</p>
        <ol className="space-y-1 list-decimal list-inside">
          <li>Open Telegram and message <span className="text-accent font-mono">@ShadowTrackBot</span></li>
          <li>Send <span className="text-accent font-mono">/connect</span> — you'll receive a 6-digit code</li>
          <li>Enter the code below</li>
        </ol>
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="6-digit code"
          maxLength={6}
          className="flex-1 bg-surface border border-border rounded-lg px-3 py-2 text-sm text-[#e5e5e5] placeholder:text-muted outline-none focus:border-accent/50 font-mono tracking-widest transition-colors"
        />
        <button
          type="submit"
          disabled={loading || code.length < 6}
          className="flex items-center gap-1.5 px-4 py-2 bg-accent/10 border border-accent/20 text-accent text-sm font-medium rounded-lg hover:bg-accent/20 transition-colors disabled:opacity-40"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          Link
        </button>
      </form>
      {error && (
        <p className="text-xs text-danger">{error}</p>
      )}
    </div>
  );
}
