import React from 'react';
import { BarChart3, Clock, Disc3, Flame, HardDrive } from 'lucide-react';
import { MobileHeader } from '../layout/MobileHeader';

export const StatsView: React.FC = () => {
  const kpis = [
    { label: 'Listening Time', value: '0 min', icon: Clock },
    { label: 'Tracks Played', value: '0', icon: Disc3 },
    { label: 'Listening Streak', value: '0 days', icon: Flame },
    { label: 'Offline Vault', value: '0 MB', icon: HardDrive },
  ];

  return (
    <div className="space-y-6">
      <MobileHeader title="Your Sound Capsule" />
      <div className="hidden lg:block">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Personal Listening Stats</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white mt-1">Mini Wrapped</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Private, local-only listening history &amp; top artists tracked inside IndexedDB (Phase 7).
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="p-4 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] transition-colors">
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="text-xs font-medium">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[var(--accent)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono-tabular text-white mt-2">{kpi.value}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
