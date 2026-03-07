'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Loader2, Bell } from 'lucide-react';
import { api } from '@/lib/api';
import type { CreateAlertInput } from '@/lib/api';

export function AlertConfigList() {
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState<CreateAlertInput>({
    alertTypes: ['new_side_wallet', 'bundle'],
    minSolThreshold: 0.1,
  });
  const [error, setError] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['alerts'],
    queryFn: () => api.alerts.list(),
  });

  const deleteAlert = async (id: string) => {
    await api.alerts.delete(id);
    qc.invalidateQueries({ queryKey: ['alerts'] });
  };

  const createAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await api.alerts.create(form);
      qc.invalidateQueries({ queryKey: ['alerts'] });
      setCreating(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create alert');
    }
  };

  if (isLoading) {
    return <Loader2 className="w-4 h-4 animate-spin text-accent" />;
  }

  return (
    <div className="space-y-3">
      {/* Existing configs */}
      {data?.data.map((cfg) => (
        <div
          key={cfg.id}
          className="flex items-center justify-between p-3 bg-surface border border-border rounded-lg"
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Bell className="w-3.5 h-3.5 text-accent" />
              <span className="text-sm text-[#e5e5e5]">
                {cfg.kolId ? `KOL: ${cfg.kolId.slice(0, 8)}...` : 'All KOLs'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>Min {cfg.minSolThreshold} SOL</span>
              <span>·</span>
              <span>{cfg.alertTypes.join(', ')}</span>
            </div>
          </div>
          <button
            onClick={() => deleteAlert(cfg.id)}
            className="text-muted hover:text-danger transition-colors p-1"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      ))}

      {data?.data.length === 0 && !creating && (
        <p className="text-sm text-muted">No alert configs yet.</p>
      )}

      {/* Create form */}
      {creating ? (
        <form onSubmit={createAlert} className="border border-border rounded-lg p-4 space-y-3">
          <p className="text-sm font-medium text-[#e5e5e5]">New Alert Config</p>

          <div>
            <label className="text-xs text-muted block mb-1">Min SOL threshold</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={form.minSolThreshold}
              onChange={(e) => setForm({ ...form, minSolThreshold: parseFloat(e.target.value) })}
              className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-[#e5e5e5] outline-none focus:border-accent/50 transition-colors"
            />
          </div>

          <div>
            <label className="text-xs text-muted block mb-1.5">Alert types</label>
            <div className="flex flex-wrap gap-2">
              {['new_side_wallet', 'bundle', 'trade'].map((t) => (
                <label key={t} className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.alertTypes.includes(t)}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        alertTypes: e.target.checked
                          ? [...form.alertTypes, t]
                          : form.alertTypes.filter((x) => x !== t),
                      })
                    }
                    className="accent-[#00ff88]"
                  />
                  <span className="text-xs text-[#e5e5e5]">{t.replace('_', ' ')}</span>
                </label>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex gap-2">
            <button
              type="submit"
              className="px-4 py-2 bg-accent text-black text-sm font-semibold rounded-lg hover:bg-accent-dim transition-colors"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="px-4 py-2 text-sm text-muted hover:text-[#e5e5e5] transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button
          onClick={() => setCreating(true)}
          className="flex items-center gap-2 text-sm text-muted hover:text-accent transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add alert config
        </button>
      )}
    </div>
  );
}
