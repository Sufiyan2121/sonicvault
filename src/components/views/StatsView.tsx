import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  Disc3,
  Flame,
  HardDrive,
  Play,
  RefreshCw,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { repos } from '../../db/repositories';
import { formatBytes } from '../../db/storageQuota';
import { computeListeningStats, type StatsTimeframe } from '../../services/statsService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { ListeningEvent, SourceType } from '../../types/music';
import { MobileHeader } from '../layout/MobileHeader';

const TIMEFRAMES: { id: StatsTimeframe; label: string }[] = [
  { id: '7d', label: '7 Days' },
  { id: '30d', label: '30 Days' },
  { id: 'all', label: 'All Time' },
];

const SOURCE_BAR_COLORS: Record<SourceType, string> = {
  local: 'bg-[var(--accent)]',
  audius: 'bg-emerald-400',
  archive: 'bg-amber-400',
  itunes_preview: 'bg-sky-400',
  youtube: 'bg-rose-400',
};

function formatMinutesLabel(totalSec: number): string {
  const mins = Math.round(totalSec / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
  }
  return `${mins} min`;
}

export const StatsView: React.FC = () => {
  const navigate = useUiStore((s) => s.navigate);
  const setWrappedModalOpen = useUiStore((s) => s.setWrappedModalOpen);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const status = usePlayerStore((s) => s.status);
  const quota = useSettingsStore((s) => s.quota);

  const [timeframe, setTimeframe] = useState<StatsTimeframe>('30d');
  const [events, setEvents] = useState<ListeningEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const list = await repos.history.getAll();
      setEvents(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [currentTrackId, status]);

  const stats = useMemo(
    () => computeListeningStats(events, tracksById, timeframe),
    [events, tracksById, timeframe]
  );

  const maxHourSec = Math.max(1, ...stats.hourlyBucketsSec);

  const kpis = [
    { label: 'Listening Time', value: formatMinutesLabel(stats.totalListenedSec), icon: Clock },
    { label: 'Completed Plays', value: String(stats.totalPlays), icon: Disc3 },
    {
      label: 'Listening Streak',
      value: `${stats.streakDays} ${stats.streakDays === 1 ? 'day' : 'days'}`,
      icon: Flame,
    },
    { label: 'Offline Vault', value: formatBytes(quota.audioBytes), icon: HardDrive },
  ];

  const handleClearStats = async () => {
    await repos.history.clear();
    setEvents([]);
    useToastStore.getState().pushToast('Cleared local listening history', 'info');
  };

  return (
    <div className="space-y-6">
      <MobileHeader
        title="Your Sound Capsule"
        rightSlot={
          <button
            type="button"
            onClick={() => void loadHistory()}
            aria-label="Refresh stats"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        }
      />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="hidden lg:block">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Personal Listening Stats</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white mt-1">Mini Wrapped</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Private, local-only listening history tracked inside IndexedDB across every source.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="tablist"
            aria-label="Stats timeframe"
            className="inline-flex p-1 rounded-full bg-[#181818] border border-white/10"
          >
            {TIMEFRAMES.map((tf) => {
              const active = timeframe === tf.id;
              return (
                <button
                  key={tf.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTimeframe(tf.id)}
                  className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                    active ? 'bg-white text-black' : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  {tf.label}
                </button>
              );
            })}
          </div>

          {events.length > 0 && (
            <button
              type="button"
              onClick={() => void handleClearStats()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#242424] hover:bg-rose-500/20 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-300 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* SonicVault Wrapped Interactive Story Hero Banner */}
      <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-[#1db954]/25 via-[#7c3aed]/25 to-[#06b6d4]/20 border border-white/15 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-widest text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Interactive Story &amp; Shareable Card</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white">
            Your SonicVault Wrapped Is Ready
          </h2>
          <p className="text-xs text-white/75">
            Swipe through your top songs, #1 artist fan tier, Audio Aura, Soundtown, and export a shareable poster card.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setWrappedModalOpen(true)}
          className="px-5 py-2.5 rounded-full bg-[var(--accent)] hover:brightness-110 text-black text-xs font-extrabold inline-flex items-center gap-2 shadow-lg shrink-0 transition-transform hover:scale-105"
        >
          <Sparkles className="w-4 h-4" />
          <span>Open Wrapped Story</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="p-4 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] transition-colors"
            >
              <div className="flex items-center justify-between text-[var(--text-secondary)]">
                <span className="text-xs font-medium">{kpi.label}</span>
                <Icon className="w-4 h-4 text-[var(--accent)]" />
              </div>
              <div className="text-2xl font-extrabold font-mono-tabular text-white mt-2">
                {kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      {stats.totalListenedSec === 0 ? (
        <div className="p-8 rounded-xl bg-[var(--bg-card)] text-center space-y-3">
          <BarChart3 className="w-10 h-10 text-[var(--accent)] mx-auto" />
          <div className="text-base font-bold text-white">No listening activity in this window yet</div>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
            Play songs from your Offline Vault, Audius, Open CC Archive, or YouTube — listens longer than 5 seconds appear here automatically.
          </p>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="px-4 py-2 rounded-full bg-[var(--accent)] text-black text-xs font-bold"
            >
              Browse Music
            </button>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="px-4 py-2 rounded-full bg-[#242424] text-white text-xs font-bold"
            >
              Open Vault
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Top Tracks */}
          <section className="p-5 rounded-xl bg-[var(--bg-card)] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Top Tracks</h2>
              <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                {stats.uniqueTracks} unique
              </span>
            </div>
            <div className="space-y-1.5">
              {stats.topTracks.map((item, idx) => (
                <button
                  key={item.track.id}
                  type="button"
                  onClick={() =>
                    void playbackRouter.playTracksList(
                      stats.topTracks.map((t) => t.track),
                      item.track.id
                    )
                  }
                  className="w-full p-2 rounded-lg hover:bg-white/10 flex items-center justify-between gap-3 text-left group transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center text-xs font-mono-tabular font-bold text-[var(--text-secondary)] group-hover:hidden">
                      {idx + 1}
                    </span>
                    <Play className="w-4 h-4 text-[var(--accent)] fill-current hidden group-hover:block shrink-0 ml-0.5" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.track.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] truncate">
                        {item.track.artist}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-mono-tabular font-bold text-[var(--accent)]">
                      {formatMinutesLabel(item.listenedSec)}
                    </div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      {item.plays} {item.plays === 1 ? 'play' : 'plays'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Top Artists + Hourly Chart + Source Mix */}
          <div className="space-y-5">
            <section className="p-5 rounded-xl bg-[var(--bg-card)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Top Artists</h2>
                <span className="text-[11px] font-mono-tabular text-[var(--text-secondary)]">
                  {stats.uniqueArtists} artists
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {stats.topArtists.map((artist, idx) => (
                  <div
                    key={artist.artist}
                    className="p-2.5 rounded-lg bg-[#202020] flex items-center gap-2.5"
                  >
                    <div className="w-8 h-8 rounded-full bg-[#2e2e2e] flex items-center justify-center shrink-0">
                      <UserRound className="w-4 h-4 text-[var(--accent)]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        {idx + 1}. {artist.artist}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                        {formatMinutesLabel(artist.listenedSec)} • {artist.trackCount} tracks
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 24-Hour Listening Activity */}
            <section className="p-5 rounded-xl bg-[var(--bg-card)] space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Listening Activity by Hour</h2>
                <span className="text-[11px] text-[var(--text-secondary)]">00:00 – 23:00</span>
              </div>
              <div
                aria-label="Hourly listening bar chart"
                className="h-24 flex items-end gap-1 pt-2"
              >
                {stats.hourlyBucketsSec.map((sec, hour) => {
                  const pct = sec > 0 ? Math.max(10, Math.round((sec / maxHourSec) * 100)) : 4;
                  return (
                    <div
                      key={hour}
                      title={`${String(hour).padStart(2, '0')}:00 — ${formatMinutesLabel(sec)}`}
                      className="flex-1 h-full flex items-end"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t transition-all ${
                          sec > 0 ? 'bg-[var(--accent)]' : 'bg-white/10'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] font-mono-tabular text-[var(--text-muted)]">
                <span>00h</span>
                <span>06h</span>
                <span>12h</span>
                <span>18h</span>
                <span>23h</span>
              </div>
            </section>

            {/* Source Mix */}
            {stats.sourceMix.length > 0 && (
              <section className="p-5 rounded-xl bg-[var(--bg-card)] space-y-3">
                <h2 className="text-sm font-bold text-white">Source Mix</h2>
                <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#242424]">
                  {stats.sourceMix.map((seg) => (
                    <div
                      key={seg.sourceType}
                      style={{ width: `${Math.max(4, seg.percentage)}%` }}
                      className={SOURCE_BAR_COLORS[seg.sourceType] ?? 'bg-white'}
                      title={`${seg.label}: ${seg.percentage}%`}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  {stats.sourceMix.map((seg) => (
                    <div key={seg.sourceType} className="flex items-center gap-1.5">
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${
                          SOURCE_BAR_COLORS[seg.sourceType] ?? 'bg-white'
                        }`}
                      />
                      <span className="text-white font-semibold">{seg.label}</span>
                      <span className="text-[var(--text-secondary)] font-mono-tabular">
                        {seg.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
