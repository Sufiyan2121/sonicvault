import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  Database,
  Download,
  Eye,
  EyeOff,
  HardDrive,
  Keyboard,
  LogIn,
  LogOut,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Youtube,
} from 'lucide-react';
import {
  clearPlaybackDiagnostics,
  getPlaybackDiagnostics,
  subscribePlaybackDiagnostics,
  type PlaybackDiagnosticEntry,
} from '../../audio/playbackDiagnostics';
import { formatBytes } from '../../db/storageQuota';
import {
  exportSonicVaultBackup,
  importSonicVaultBackup,
  triggerBackupDownload,
} from '../../services/backupService';
import { DEFAULT_RAPIDAPI_HOST } from '../../services/converterService';
import { resetSupabaseClientCache } from '../../services/supabaseClient';
import { testYouTubeApiKey } from '../../services/youtubeService';
import { useAudioFxStore } from '../../stores/useAudioFxStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useConverterStore } from '../../stores/useConverterStore';
import { usePwaStore } from '../../stores/usePwaStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import { THEME_PRESETS } from '../../types/shell';
import { MobileHeader } from '../layout/MobileHeader';

export const SettingsView: React.FC = () => {
  const {
    themeAccent,
    setThemeAccent,
    amoledBlack,
    setAmoledBlack,
    setShortcutsModalOpen,
  } = useUiStore();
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
  const {
    installPrompt,
    isStandalone,
    updateAvailable,
    checkingUpdate,
    promptInstall,
    applyUpdate,
    refreshToLatest,
  } = usePwaStore();

  const [maintenanceNote, setMaintenanceNote] = useState<string | null>(null);
  const [ytKeyDraft, setYtKeyDraft] = useState(settings.youtubeApiKey);
  const [showYtKey, setShowYtKey] = useState(false);
  const [ytGuideOpen, setYtGuideOpen] = useState(false);
  const [ytStatus, setYtStatus] = useState<string | null>(null);
  const [converterUrlDraft, setConverterUrlDraft] = useState(settings.converterApiUrl ?? '');
  const [rapidKeyDraft, setRapidKeyDraft] = useState(settings.rapidApiKey ?? '');
  const [showRapidKey, setShowRapidKey] = useState(false);
  const [converterNote, setConverterNote] = useState<string | null>(null);
  const [includeKeysInBackup, setIncludeKeysInBackup] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [backupNote, setBackupNote] = useState<string | null>(null);
  const [supabaseUrlDraft, setSupabaseUrlDraft] = useState(settings.supabaseUrl ?? '');
  const [supabaseAnonKeyDraft, setSupabaseAnonKeyDraft] = useState(
    settings.supabaseAnonKey ?? ''
  );
  const [showSupabaseKey, setShowSupabaseKey] = useState(false);
  const [supabaseConfigOpen, setSupabaseConfigOpen] = useState(false);
  const [supabaseNote, setSupabaseNote] = useState<string | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagEntries, setDiagEntries] = useState<PlaybackDiagnosticEntry[]>(() =>
    getPlaybackDiagnostics()
  );
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return subscribePlaybackDiagnostics(() => {
      setDiagEntries(getPlaybackDiagnostics());
    });
  }, []);

  useEffect(() => {
    setYtKeyDraft(settings.youtubeApiKey);
    setConverterUrlDraft(settings.converterApiUrl ?? '');
    setRapidKeyDraft(settings.rapidApiKey ?? '');
    setSupabaseUrlDraft(settings.supabaseUrl ?? '');
    setSupabaseAnonKeyDraft(settings.supabaseAnonKey ?? '');
  }, [
    settings.youtubeApiKey,
    settings.converterApiUrl,
    settings.rapidApiKey,
    settings.supabaseUrl,
    settings.supabaseAnonKey,
  ]);

  const {
    configured: cloudConfigured,
    user: authUser,
    syncing: cloudSyncing,
    lastSyncedAt,
    syncError,
    setAuthModalOpen,
    syncNow,
    signOut,
    refreshConfig,
  } = useAuthStore();

  const converterHealth = useConverterStore((s) => s.health);
  const checkingConverter = useConverterStore((s) => s.checkingHealth);
  const refreshConverterHealth = useConverterStore((s) => s.refreshHealth);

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

  const handleSaveYtKey = async () => {
    await updateSettings({ youtubeApiKey: ytKeyDraft.trim() });
    setYtStatus(ytKeyDraft.trim() ? 'YouTube API key saved locally.' : 'YouTube API key cleared.');
  };

  const handleTestYtKey = async () => {
    if (!ytKeyDraft.trim()) {
      setYtStatus('Enter a YouTube Data API v3 key first.');
      return;
    }
    setYtStatus('Testing key...');
    const res = await testYouTubeApiKey(ytKeyDraft);
    setYtStatus(res.message);
  };

  const handleSaveConverterUrl = async () => {
    const cleaned = converterUrlDraft.trim().replace(/\/+$/, '');
    await updateSettings({ converterApiUrl: cleaned });
    setConverterUrlDraft(cleaned);
    const res = await refreshConverterHealth(cleaned || undefined);
    setConverterNote(
      cleaned
        ? `Saved Render Converter URL — ${res.message}`
        : 'Cleared custom Converter URL (falling back to build env / local proxy).'
    );
  };

  const handleTestConverter = async () => {
    setConverterNote('Checking Render converter backend...');
    const res = await refreshConverterHealth(
      converterUrlDraft.trim() ? converterUrlDraft.trim() : undefined
    );
    setConverterNote(res.message);
  };

  const handleSaveRapidKey = async () => {
    const cleanedKey = rapidKeyDraft.trim();
    await updateSettings({
      rapidApiKey: cleanedKey,
      rapidApiHost: settings.rapidApiHost?.trim() || DEFAULT_RAPIDAPI_HOST,
    });
    setRapidKeyDraft(cleanedKey);
    const res = await refreshConverterHealth(
      converterUrlDraft.trim() ? converterUrlDraft.trim() : undefined
    );
    setConverterNote(
      cleanedKey
        ? `RapidAPI Key saved locally on this device — ${res.message}`
        : 'RapidAPI Key cleared.'
    );
  };

  const handleExportBackup = async () => {
    const backup = await exportSonicVaultBackup({ includeApiKeys: includeKeysInBackup });
    const filename = triggerBackupDownload(backup);
    setBackupNote(
      `Exported ${backup.playlists.length} playlists, ${backup.tracks.length} tracks, and ${backup.listeningHistory.length} stats entries to ${filename}.`
    );
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const summary = await importSonicVaultBackup(text, restoreMode);
      const relinkMsg =
        summary.tracksAwaitingRelink > 0
          ? ` Re-import your local music folder in Vault to relink ${summary.tracksAwaitingRelink} offline audio file(s).`
          : '';
      setBackupNote(
        `Restored (${summary.mode}): ${summary.playlistsRestored} playlists, ${summary.tracksRestored} tracks, ${summary.historyEventsRestored} stats events.${relinkMsg}`
      );
      useToastStore.getState().pushToast('Backup restored successfully', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import backup JSON';
      setBackupNote(msg);
      useToastStore.getState().pushToast(msg, 'error');
    }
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

      {/* Account & Multi-Device Cloud Sync */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            {cloudConfigured ? (
              <Cloud className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            ) : (
              <CloudOff className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div>
              <h2 className="text-sm font-bold text-white">
                Account &amp; Multi-Device Cloud Sync
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                Sign in on your phone and laptop to sync saved songs metadata, playlists, likes,
                EQ presets, stats, and preferences. Offline MP3 downloads always stay local on each
                device.
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider shrink-0 ${
              authUser
                ? 'bg-emerald-500/15 text-emerald-300'
                : cloudConfigured
                  ? 'bg-white/10 text-[var(--text-secondary)]'
                  : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {authUser ? 'Signed In' : cloudConfigured ? 'Ready' : 'Setup Needed'}
          </span>
        </div>

        {authUser ? (
          <div className="p-3.5 rounded-lg bg-[#1c1c1c] border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{authUser.email}</div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {lastSyncedAt
                  ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                  : 'Ready to sync across devices'}
              </div>
              {syncError && <div className="text-[11px] text-rose-400 mt-1">{syncError}</div>}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() => void syncNow(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                <span>{cloudSyncing ? 'Syncing...' : 'Sync Now'}</span>
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#2a2a2a] hover:bg-[#353535] text-white text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In / Create Account</span>
            </button>
          </div>
        )}

        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(settings.syncApiKeys)}
            onChange={(e) => void updateSettings({ syncApiKeys: e.target.checked })}
            className="accent-[var(--accent)]"
          />
          <span>Sync YouTube / RapidAPI keys &amp; converter URL across my signed-in devices</span>
        </label>

        <div className="pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => setSupabaseConfigOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-white"
          >
            {supabaseConfigOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
            <span>Supabase Project Connection (Optional Custom Override)</span>
          </button>

          {supabaseConfigOpen && (
            <div className="mt-3 space-y-3 p-3.5 rounded-lg bg-[#161616] border border-white/10">
              <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                Normally configured via Vercel environment variables (
                <code className="text-white/90">VITE_SUPABASE_URL</code> and{' '}
                <code className="text-white/90">VITE_SUPABASE_ANON_KEY</code>). You can also paste
                them here to connect or override on this device.
              </p>

              <div className="space-y-2">
                <input
                  type="url"
                  value={supabaseUrlDraft}
                  onChange={(e) => setSupabaseUrlDraft(e.target.value)}
                  placeholder="https://your-project-id.supabase.co"
                  aria-label="Supabase Project URL"
                  className="w-full px-3 py-2 rounded-md bg-[#242424] text-xs text-white placeholder:text-white/30 outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />

                <div className="relative">
                  <input
                    type={showSupabaseKey ? 'text' : 'password'}
                    value={supabaseAnonKeyDraft}
                    onChange={(e) => setSupabaseAnonKeyDraft(e.target.value)}
                    placeholder="Supabase Publishable / Anon Key"
                    aria-label="Supabase Anon Key"
                    className="w-full pl-3 pr-9 py-2 rounded-md bg-[#242424] text-xs text-white placeholder:text-white/30 outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSupabaseKey((v) => !v)}
                    aria-label={showSupabaseKey ? 'Hide Supabase key' : 'Show Supabase key'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-white"
                  >
                    {showSupabaseKey ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await updateSettings({
                      supabaseUrl: supabaseUrlDraft.trim(),
                      supabaseAnonKey: supabaseAnonKeyDraft.trim(),
                    });
                    resetSupabaseClientCache();
                    await refreshConfig();
                    setSupabaseNote('Supabase settings saved.');
                  }}
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-bold hover:bg-[#eaeaea]"
                >
                  Save Cloud Config
                </button>
                {supabaseNote && (
                  <span className="text-xs text-[var(--accent)] font-medium">{supabaseNote}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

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

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-white">AMOLED Pure Black Mode</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Uses #000000 surfaces for OLED phones &amp; maximum battery savings
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={amoledBlack}
            aria-label="Toggle AMOLED Pure Black mode"
            onClick={() => setAmoledBlack(!amoledBlack)}
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              amoledBlack ? 'bg-[var(--accent)]' : 'bg-[#4d4d4d]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                amoledBlack ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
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

        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-white">Auto-Queue Same Vibe</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Automatically queues similar artist &amp; vibe recommendations when your song or playlist ends
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.autoPlaySimilarVibe ?? true}
            aria-label="Toggle Auto-Queue Same Vibe"
            onClick={() =>
              void updateSettings({
                autoPlaySimilarVibe: !(settings.autoPlaySimilarVibe ?? true),
              })
            }
            className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
              (settings.autoPlaySimilarVibe ?? true) ? 'bg-[var(--accent)]' : 'bg-[#4d4d4d]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                (settings.autoPlaySimilarVibe ?? true) ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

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

      {/* Optional YouTube Data API v3 Key */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Youtube className="w-4 h-4 text-rose-400" />
            <span>YouTube Search Key (Optional)</span>
          </div>
          <button
            type="button"
            onClick={() => setYtGuideOpen((o) => !o)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)]"
          >
            <span>Free Setup Guide</span>
            {ytGuideOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Pasting YouTube links works out of the box with zero API key. Add your own free Google Cloud{' '}
          <strong>YouTube Data API v3</strong> key below if you also want in-app YouTube keyword search (stored only on your device).
        </p>

        {ytGuideOpen && (
          <ol className="text-xs text-[var(--text-secondary)] space-y-1.5 list-decimal list-inside p-3 rounded bg-[#181818]">
            <li>Open Google Cloud Console and create a free project.</li>
            <li>Enable <strong>YouTube Data API v3</strong> under APIs &amp; Services.</li>
            <li>Go to Credentials → Create Credentials → API Key.</li>
            <li>Paste the key below and tap Test Key (10,000 free quota units/day).</li>
          </ol>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <input
              type={showYtKey ? 'text' : 'password'}
              value={ytKeyDraft}
              onChange={(e) => setYtKeyDraft(e.target.value)}
              placeholder="AIzaSy... (optional)"
              aria-label="YouTube Data API v3 Key"
              className="w-full pl-3 pr-10 py-2 rounded bg-[#242424] text-xs text-white font-mono-tabular outline-none focus:ring-1 focus:ring-white"
            />
            <button
              type="button"
              onClick={() => setShowYtKey((s) => !s)}
              aria-label={showYtKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-white"
            >
              {showYtKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveYtKey()}
            className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold"
          >
            Save Key
          </button>

          <button
            type="button"
            onClick={() => void handleTestYtKey()}
            className="px-4 py-2 rounded-full bg-[#242424] hover:bg-[#333] text-white text-xs font-semibold"
          >
            Test Key
          </button>
        </div>

        {ytStatus && <div className="text-xs text-[var(--accent)] font-medium">{ytStatus}</div>}
      </section>

      {/* YouTube-to-MP3 Converter Backend (Render Docker) */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Server className="w-4 h-4 text-[var(--accent)]" />
            <span>YouTube-to-MP3 Converter (Render Backend)</span>
          </div>
          {converterHealth && (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono-tabular font-bold ${
                converterHealth.online
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'bg-[#242424] text-[var(--text-secondary)]'
              }`}
            >
              {converterHealth.online ? 'ONLINE' : converterHealth.configured ? 'OFFLINE' : 'UNSET'}
            </span>
          )}
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Connect your Render Docker converter service (<code className="text-white">server/Dockerfile</code>) to search YouTube without an API key, convert links to tagged MP3s, and save them straight into your Offline Vault.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="url"
            value={converterUrlDraft}
            onChange={(e) => setConverterUrlDraft(e.target.value)}
            placeholder="https://sonicvault-converter.onrender.com"
            aria-label="Render Converter Backend URL"
            className="flex-1 min-w-[220px] px-3 py-2 rounded bg-[#242424] text-xs text-white font-mono-tabular outline-none focus:ring-1 focus:ring-white"
          />

          <button
            type="button"
            onClick={() => void handleSaveConverterUrl()}
            className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold"
          >
            Save URL
          </button>

          <button
            type="button"
            disabled={checkingConverter}
            onClick={() => void handleTestConverter()}
            className="px-4 py-2 rounded-full bg-[#242424] hover:bg-[#333] text-white text-xs font-semibold disabled:opacity-50"
          >
            {checkingConverter ? 'Checking...' : 'Test Connection'}
          </button>
        </div>

        <div className="space-y-2 pt-2 border-t border-white/10">
          <div className="text-xs font-bold text-white">
            RapidAPI Key (Managed YouTube-to-MP3 Provider)
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            Paste your <code className="text-white">x-rapidapi-key</code> from{' '}
            <code className="text-white">youtube-mp3-audio-video-downloader</code> (stored only on this device). SonicVault calls RapidAPI from your browser and uses your Render URL above as a CORS-safe MP3 downloader.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <input
                type={showRapidKey ? 'text' : 'password'}
                value={rapidKeyDraft}
                onChange={(e) => setRapidKeyDraft(e.target.value)}
                placeholder="RapidAPI Key (optional if using local server)"
                aria-label="RapidAPI Key"
                className="w-full pl-3 pr-10 py-2 rounded bg-[#242424] text-xs text-white font-mono-tabular outline-none focus:ring-1 focus:ring-white"
              />
              <button
                type="button"
                onClick={() => setShowRapidKey((s) => !s)}
                aria-label={showRapidKey ? 'Hide RapidAPI key' : 'Show RapidAPI key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-white"
              >
                {showRapidKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleSaveRapidKey()}
              className="px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
            >
              Save RapidAPI Key
            </button>
          </div>
        </div>

        {converterNote && (
          <div className="text-xs text-[var(--accent)] font-medium">{converterNote}</div>
        )}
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

      {/* Install as Mobile / Desktop PWA App */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Smartphone className="w-4 h-4 text-[var(--accent)]" />
          <span>Install SonicVault App (PWA)</span>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {isStandalone
            ? 'SonicVault is running in standalone app mode with offline service-worker caching active.'
            : 'Install SonicVault on your phone or desktop home screen for full-screen playback and offline vault access.'}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          {!isStandalone && (
            <button
              type="button"
              onClick={async () => {
                const res = await promptInstall();
                if (res === 'unavailable') {
                  useToastStore
                    .getState()
                    .pushToast(
                      'On iPhone Safari tap Share → "Add to Home Screen". On Android Chrome tap ⋮ → "Install app".',
                      'info',
                      6000
                    );
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{installPrompt ? 'Install App Now' : 'Show Install Instructions'}</span>
            </button>
          )}
          {updateAvailable ? (
            <button
              type="button"
              onClick={() => void applyUpdate()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-bold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Update PWA Now</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={checkingUpdate}
              onClick={() => void refreshToLatest()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#333] text-white text-xs font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
              <span>{checkingUpdate ? 'Refreshing...' : 'Refresh & Fetch Latest Version'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Portable JSON Backup & Smart Relinking */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-white">
                Portable JSON Backup &amp; Restore
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
                Export playlists, likes, play counts, EQ presets, and settings as JSON (excluding binary MP3s; API keys masked by default). Re-importing your music folder later automatically relinks audio files by hash.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#242424] hover:bg-[#333] text-xs font-semibold text-white shrink-0"
          >
            <Keyboard className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Shortcuts</span>
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
          <input
            type="checkbox"
            checked={includeKeysInBackup}
            onChange={(e) => setIncludeKeysInBackup(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          <span>Include saved API keys in exported backup</span>
        </label>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export JSON Backup</span>
          </button>

          <select
            value={restoreMode}
            onChange={(e) => setRestoreMode(e.target.value as 'merge' | 'replace')}
            aria-label="Backup restore mode"
            className="px-3 py-2 rounded-full bg-[#242424] text-xs font-semibold text-white outline-none cursor-pointer"
          >
            <option value="merge">Merge with Existing</option>
            <option value="replace">Replace Library Metadata</option>
          </select>

          <button
            type="button"
            onClick={() => backupFileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-black text-xs font-bold"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Backup (.json)</span>
          </button>

          <input
            ref={backupFileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportBackup(f);
              e.target.value = '';
            }}
          />
        </div>

        {backupNote && (
          <div className="text-xs text-[var(--accent)] font-medium leading-relaxed">{backupNote}</div>
        )}
      </section>

      {/* Mobile Audio Playback Diagnostics */}
      <section className="p-5 rounded-lg bg-[var(--bg-card)] space-y-3">
        <button
          type="button"
          onClick={() => setDiagOpen((v) => !v)}
          className="w-full flex items-center justify-between text-left"
        >
          <div>
            <h2 className="text-sm font-bold text-white">Playback Diagnostics Log</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Recent audio transitions &amp; errors ({diagEntries.length} events)
            </p>
          </div>
          {diagOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-secondary)]" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-secondary)]" />
          )}
        </button>

        {diagOpen && (
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const text = diagEntries
                    .map((e) => `[${e.at}] ${e.event}${e.detail ? ` — ${e.detail}` : ''}`)
                    .join('\n');
                  await navigator.clipboard.writeText(text || 'No events recorded yet');
                  useToastStore.getState().pushToast('Diagnostics log copied', 'success');
                }}
                className="px-3.5 py-1.5 rounded-full bg-[var(--accent)] text-black text-xs font-bold"
              >
                Copy Log
              </button>
              <button
                type="button"
                onClick={() => clearPlaybackDiagnostics()}
                className="px-3.5 py-1.5 rounded-full bg-[#242424] text-white text-xs font-semibold"
              >
                Clear
              </button>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-md bg-black/50 p-3 font-mono-tabular text-[11px] text-white/80 space-y-1">
              {diagEntries.length === 0 ? (
                <div className="text-[var(--text-secondary)]">No playback events logged yet.</div>
              ) : (
                diagEntries
                  .slice()
                  .reverse()
                  .map((entry, idx) => (
                    <div key={`${entry.at}:${idx}`} className="break-all">
                      <span className="text-[var(--accent)]">[{entry.at}]</span>{' '}
                      <span className="font-semibold text-white">{entry.event}</span>
                      {entry.detail ? ` — ${entry.detail}` : ''}
                    </div>
                  ))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
