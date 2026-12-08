import React, { useState } from 'react';
import { Database, HardDrive, Palette, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { formatBytes } from '../../db/storageQuota';
import { useAudioFxStore } from '../../stores/useAudioFxStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { THEME_PRESETS } from '../../types/shell';
import { MobileHeader } from '../layout/MobileHeader';

export const SettingsView: React.FC = () => {
  const { themeAccent, setThemeAccent } = useUiStore();
  const {
    settings,
    quota,
    updateSettings,
    refreshQuota,
    enablePersistentStorage,
    clearChartCache,
    runOrphanCleanup,
  } = useSettingsStore();
  const { crossfadeSec, setCrossfadeSec } = useAudioFxStore();
  const [maintenanceNote, setMaintenanceNote] = useState<string | null>(null);

  const handlePersistRequest = async () => {
    const granted = await enablePersistentStorage();
    setMaintenanceNote(
      granted
        ? 'Persistent storage enabled — browser will protect your Offline Vault.'
        : 'Browser denied or does not support persistent storage flag (data still saves in IndexedDB).'
    );
  };

  const handleCleanOrphans = async () => {
    const count = await runOrphanCleanup();
    setMaintenanceNote(`Cleaned ${count} orphan blob record(s).`);
  };

  const handleClearCharts = async () => {
    await clearChartCache();
    setMaintenanceNote('Cleared cached remote chart responses.');
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <MobileHeader title="Settings" />
      <div className="hidden lg:block">
        <h1 className="text-2xl font-extrabold tracking-tight text-white">Settings</h1>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          All preferences below persist automatically in local IndexedDB across browser reloads.
        </p>
      </div>

      {/* Theme Accent Studio */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Palette className="w-4 h-4 text-[var(--accent)]" />
          <span>Accent Color (Spotify Green Default)</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {THEME_PRESETS.map((preset) => {
            const active = themeAccent === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setThemeAccent(preset.id)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-md text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#2a2a2a] ring-2 ring-[var(--accent)] text-white'
                    : 'bg-[#242424] text-[var(--text-secondary)] hover:text-white hover:bg-[#2a2a2a]'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full border border-white/25 shrink-0"
                  style={{ backgroundColor: preset.swatch }}
                />
                <span className="truncate">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Playback & Audio Preferences */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-white">Crossfade Duration</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Smooth equal-power overlap between Engine A tracks (0s = gapless/off)
            </div>
          </div>
          <span className="font-mono-tabular text-sm font-bold text-[var(--accent)]">
            {crossfadeSec}s
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={12}
          step={1}
          value={crossfadeSec}
          onChange={(e) => setCrossfadeSec(Number(e.target.value))}
          aria-label="Crossfade duration in seconds"
          className="w-full accent-[var(--accent)] cursor-pointer"
        />

        <div className="pt-3 border-t border-white/10 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Auto-Cache Synced Lyrics</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Save fetched LRCLIB lyrics locally for offline reading
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoCacheLyrics}
            onClick={() => void updateSettings({ autoCacheLyrics: !settings.autoCacheLyrics })}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              settings.autoCacheLyrics ? 'bg-[var(--accent)]' : 'bg-[#4d4d4d]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.autoCacheLyrics ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* IndexedDB Storage Quota & Maintenance */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Database className="w-4 h-4 text-[var(--accent)]" />
            <span>Local IndexedDB Storage &amp; Quota</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshQuota()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded bg-[#242424]">
            <div className="text-[11px] text-[var(--text-secondary)]">Total Used</div>
            <div className="text-sm font-bold font-mono-tabular text-white mt-0.5">
              {formatBytes(quota.usageBytes)}
            </div>
          </div>
          <div className="p-3 rounded bg-[#242424]">
            <div className="text-[11px] text-[var(--text-secondary)]">Audio Vault</div>
            <div className="text-sm font-bold font-mono-tabular text-white mt-0.5">
              {formatBytes(quota.audioBytes)}
            </div>
          </div>
          <div className="p-3 rounded bg-[#242424]">
            <div className="text-[11px] text-[var(--text-secondary)]">Cached Artwork</div>
            <div className="text-sm font-bold font-mono-tabular text-white mt-0.5">
              {formatBytes(quota.artworkBytes)}
            </div>
          </div>
          <div className="p-3 rounded bg-[#242424]">
            <div className="text-[11px] text-[var(--text-secondary)]">Browser Quota</div>
            <div className="text-sm font-bold font-mono-tabular text-white mt-0.5">
              {quota.quotaBytes > 0 ? formatBytes(quota.quotaBytes) : 'Dynamic'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handlePersistRequest()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
          >
            <HardDrive className="w-3.5 h-3.5" />
            <span>{quota.isPersisted ? 'Persistent Storage Active' : 'Enable Persistent Storage'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCleanOrphans()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-white text-xs font-semibold"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clean Orphan Blobs</span>
          </button>

          <button
            type="button"
            onClick={() => void handleClearCharts()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-white text-xs font-semibold"
          >
            <span>Clear Chart Cache</span>
          </button>
        </div>

        {maintenanceNote && (
          <div className="text-xs text-[var(--accent)] font-medium">{maintenanceNote}</div>
        )}
      </section>

      <section className="p-5 rounded-lg bg-[var(--bg-card)] flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-white">100% Free &amp; Local-First</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
            All 10 IndexedDB object stores and 8 built-in EQ presets are active. Optional YouTube API key setup
            and portable JSON backup/restore connect in Phases 5 and 7.
          </p>
        </div>
      </section>
    </div>
  );
};
