import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Disc3,
  Download,
  Flame,
  ListPlus,
  MapPin,
  Pause,
  Play,
  Share2,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { repos } from '../../db/repositories';
import { buildWrappedReport, type StatsTimeframe } from '../../services/statsService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { ListeningEvent } from '../../types/music';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import {
  downloadOrShareWrappedPoster,
  WRAPPED_POSTER_THEMES,
  type WrappedPosterThemeId,
} from '../../utils/wrappedExport';

const TOTAL_SLIDES = 6;
const SLIDE_DURATION_MS = 6500;

const SLIDE_BACKGROUNDS = [
  'from-[#0d3b22] via-[#121212] to-[#050505]',
  'from-[#1e1b4b] via-[#121212] to-[#050505]',
  'from-[#4a044e] via-[#16121e] to-[#050505]',
  'from-[#0f293a] via-[#121212] to-[#050505]',
  'from-[#3b0764] via-[#141418] to-[#050505]',
  'from-[#091c12] via-[#121212] to-[#050505]',
];

export const WrappedStoryModal: React.FC = () => {
  const open = useUiStore((s) => s.wrappedModalOpen);
  const setOpen = useUiStore((s) => s.setWrappedModalOpen);
  const navigate = useUiStore((s) => s.navigate);

  const tracksById = useLibraryStore((s) => s.tracksById);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const playerStatus = usePlayerStore((s) => s.status);

  const [timeframe, setTimeframe] = useState<StatsTimeframe>('all');
  const [events, setEvents] = useState<ListeningEvent[]>([]);
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [posterTheme, setPosterTheme] = useState<WrappedPosterThemeId>('spotify-green');
  const [exporting, setExporting] = useState(false);
  const [savingPlaylist, setSavingPlaylist] = useState(false);

  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setSlide(0);
    setPaused(false);
    setProgressPct(0);
    void repos.history.getAll().then(setEvents);
  }, [open]);

  const report = useMemo(
    () => buildWrappedReport(events, tracksById, timeframe),
    [events, tracksById, timeframe]
  );

  const topTrack = report.topTrack?.track ?? null;
  const topArtUrl = useTrackArtworkUrl(topTrack?.id ?? null, topTrack?.artworkUrl);
  const selectedThemeObj =
    WRAPPED_POSTER_THEMES.find((t) => t.id === posterTheme) ?? WRAPPED_POSTER_THEMES[0];

  const goNext = useCallback(() => {
    setSlide((s) => Math.min(TOTAL_SLIDES - 1, s + 1));
    setProgressPct(0);
  }, []);

  const goPrev = useCallback(() => {
    setSlide((s) => Math.max(0, s - 1));
    setProgressPct(0);
  }, []);

  // Auto-advance timer for slides 0..4; slide 5 stays open for user export/save
  useEffect(() => {
    if (!open || paused || slide >= TOTAL_SLIDES - 1 || !report.hasData) return;
    const stepMs = 50;
    const increment = (stepMs / SLIDE_DURATION_MS) * 100;

    const timer = window.setInterval(() => {
      setProgressPct((prev) => {
        if (prev + increment >= 100) {
          goNext();
          return 0;
        }
        return prev + increment;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [open, paused, slide, report.hasData, goNext]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen, goNext, goPrev]);

  if (!open) return null;

  const isTopPlaying =
    Boolean(topTrack) && currentTrackId === topTrack?.id && playerStatus === 'playing';

  const handleToggleTopAnthem = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!topTrack) return;
    if (currentTrackId === topTrack.id) {
      void playbackRouter.togglePlayPause();
    } else {
      void playbackRouter.playTracksList(
        report.stats.topTracks.map((t) => t.track),
        topTrack.id
      );
    }
  };

  const handleExportPoster = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setExporting(true);
    try {
      const outcome = await downloadOrShareWrappedPoster(report, posterTheme);
      useToastStore
        .getState()
        .pushToast(
          outcome === 'shared'
            ? 'Wrapped poster shared!'
            : 'Saved Wrapped poster PNG to downloads',
          'success'
        );
    } catch (err) {
      useToastStore
        .getState()
        .pushToast(
          err instanceof Error ? err.message : 'Unable to export poster',
          'error'
        );
    } finally {
      setExporting(false);
    }
  };

  const handleSaveWrappedPlaylist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const trackIds = report.stats.topTracks.map((t) => t.track.id);
    if (trackIds.length === 0) return;

    setSavingPlaylist(true);
    try {
      const pl = await createPlaylist(
        `SonicVault Wrapped ${report.yearLabel}`,
        `My top ${trackIds.length} songs • ${report.aura.title}`,
        trackIds
      );
      useToastStore.getState().pushToast(`Created "${pl.name}" playlist!`, 'success');
      setOpen(false);
      navigate('playlist', pl.id);
    } finally {
      setSavingPlaylist(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="SonicVault Wrapped Story"
    >
      <div
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (delta > 45) goPrev();
          else if (delta < -45) goNext();
        }}
        className={`relative w-full h-full sm:h-[min(860px,92vh)] sm:max-w-[460px] sm:rounded-3xl overflow-hidden bg-gradient-to-b ${
          SLIDE_BACKGROUNDS[slide] ?? SLIDE_BACKGROUNDS[0]
        } border-0 sm:border sm:border-white/15 shadow-2xl flex flex-col`}
      >
        {/* Top Segmented Story Progress Bars & Header */}
        <div className="relative z-20 px-4 pt-3.5 pb-2 space-y-2.5 bg-gradient-to-b from-black/75 to-transparent">
          {report.hasData && (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: TOTAL_SLIDES }).map((_, idx) => {
                const width =
                  idx < slide ? '100%' : idx === slide ? `${Math.min(100, progressPct)}%` : '0%';
                return (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Go to Wrapped slide ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSlide(idx);
                      setProgressPct(0);
                    }}
                    className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden cursor-pointer"
                  >
                    <div
                      className="h-full bg-white transition-[width] duration-75"
                      style={{ width }}
                    />
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                SonicVault Wrapped {report.yearLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {topTrack && (
                <button
                  type="button"
                  onClick={handleToggleTopAnthem}
                  aria-label={isTopPlaying ? 'Pause #1 song' : 'Play #1 song'}
                  title={isTopPlaying ? `Playing ${topTrack.title}` : `Play #1 Song: ${topTrack.title}`}
                  className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-[11px] font-bold transition-colors ${
                    isTopPlaying
                      ? 'bg-[var(--accent)] text-black'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">{isTopPlaying ? 'Playing #1' : 'Play #1'}</span>
                </button>
              )}

              {report.hasData && slide < TOTAL_SLIDES - 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPaused((p) => !p);
                  }}
                  aria-label={paused ? 'Resume story' : 'Pause story'}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                >
                  {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                }}
                aria-label="Close Wrapped"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Slide Content */}
        {!report.hasData ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-7 space-y-4">
            <div className="w-20 h-20 rounded-full bg-[var(--accent-soft)] flex items-center justify-center">
              <Sparkles className="w-10 h-10 text-[var(--accent)]" />
            </div>
            <h2 className="text-2xl font-black text-white">Your Wrapped Is Warming Up</h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Play a few songs from YouTube, Audius, or your Offline Vault for at least 5 seconds
              and SonicVault will craft your full story, Audio Aura, and shareable poster card.
            </p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('search');
              }}
              className="px-6 py-2.5 rounded-full bg-[var(--accent)] text-black text-sm font-bold"
            >
              Play Some Music
            </button>
          </div>
        ) : (
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = (e.clientX - rect.left) / rect.width;
              if (relX < 0.32) goPrev();
              else if (slide < TOTAL_SLIDES - 1) goNext();
            }}
            className="relative flex-1 px-6 pb-6 pt-2 flex flex-col justify-between overflow-y-auto select-none cursor-pointer"
          >
            {/* SLIDE 0: Intro */}
            {slide === 0 && (
              <div className="my-auto space-y-6">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-extrabold uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Ready to Unwrap</span>
                </div>
                <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.05]">
                  Your {report.yearLabel} in SonicVault.
                </h1>
                <p className="text-sm text-white/80 leading-relaxed">
                  Every late-night replay, YouTube discovery, and Offline Vault session — zero ads,
                  all yours.
                </p>

                <div
                  className="inline-flex p-1 rounded-full bg-black/50 border border-white/10"
                  onClick={(e) => e.stopPropagation()}
                >
                  {(
                    [
                      ['all', 'All Time'],
                      ['30d', '30 Days'],
                      ['7d', '7 Days'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTimeframe(id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                        timeframe === id ? 'bg-white text-black' : 'text-white/70 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="p-4 rounded-2xl bg-white/10 backdrop-blur">
                    <div className="text-xs text-white/70">Tracks Explored</div>
                    <div className="text-3xl font-black font-mono-tabular text-white mt-1">
                      {report.stats.uniqueTracks}
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/10 backdrop-blur">
                    <div className="text-xs text-white/70">Artists Heard</div>
                    <div className="text-3xl font-black font-mono-tabular text-[var(--accent)] mt-1">
                      {report.stats.uniqueArtists}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 1: Minutes Listened & Peak Clock */}
            {slide === 1 && (
              <div className="my-auto space-y-6">
                <div className="text-xs font-bold uppercase tracking-widest text-[var(--accent)]">
                  Listening Time
                </div>
                <div>
                  <div className="text-6xl font-black font-mono-tabular text-white tracking-tight">
                    {report.totalMinutes.toLocaleString()}
                  </div>
                  <div className="text-xl font-extrabold text-white/90 mt-1">
                    minutes tuned in ({report.totalHours}h)
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white/10 text-sm font-semibold text-white/90 leading-relaxed">
                  {report.funComparison}.
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-white/60">
                      <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Peak Hour</span>
                    </div>
                    <div className="text-xl font-black text-white">{report.peakHourLabel}</div>
                    <div className="text-[11px] text-white/70">{report.timeOfDayLabel}</div>
                  </div>

                  <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-white/60">
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                      <span>Streak</span>
                    </div>
                    <div className="text-xl font-black text-white">
                      {report.stats.streakDays} {report.stats.streakDays === 1 ? 'day' : 'days'}
                    </div>
                    <div className="text-[11px] text-white/70">
                      {report.stats.totalPlays} completed plays
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 2: Top Artists */}
            {slide === 2 && (
              <div className="my-auto space-y-5">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-fuchsia-300">
                    Your #1 Artist
                  </div>
                  <h2 className="text-4xl font-black text-white mt-1 leading-tight break-words">
                    {report.topArtist?.artist ?? 'Your Library'}
                  </h2>
                  <div className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-fuchsia-500/25 border border-fuchsia-300/30 text-xs font-extrabold text-fuchsia-200">
                    <span>{report.topArtistFanTier}</span>
                    {report.topArtistSharePct > 0 && (
                      <span>• {report.topArtistSharePct}% of your plays</span>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-white/60">
                    Top 5 Artists
                  </div>
                  {report.stats.topArtists.slice(0, 5).map((a, idx) => (
                    <div
                      key={a.artist}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-center text-base font-black font-mono-tabular text-fuchsia-300">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-bold text-white truncate">{a.artist}</span>
                      </div>
                      <span className="text-xs font-mono-tabular text-white/75 shrink-0">
                        {Math.max(1, Math.round(a.listenedSec / 60))}m
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 3: Top Song Anthem & Top 5 */}
            {slide === 3 && (
              <div className="my-auto space-y-4">
                <div className="text-xs font-bold uppercase tracking-widest text-sky-300">
                  Your #1 Anthem
                </div>

                {topTrack && (
                  <div
                    onClick={handleToggleTopAnthem}
                    className="p-4 rounded-2xl bg-white/10 border border-white/15 flex items-center gap-4 hover:bg-white/15 transition-colors"
                  >
                    <div className="w-20 h-20 rounded-xl bg-[#222] overflow-hidden shrink-0 shadow-lg flex items-center justify-center">
                      {topArtUrl ? (
                        <img src={topArtUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Disc3 className="w-10 h-10 text-[var(--accent)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-lg font-black text-white truncate">{topTrack.title}</div>
                      <div className="text-xs text-white/75 truncate">{topTrack.artist}</div>
                      <div className="text-xs font-mono-tabular text-sky-300 font-bold mt-1.5">
                        {report.topTrack?.plays ?? 1}{' '}
                        {(report.topTrack?.plays ?? 1) === 1 ? 'play' : 'plays'} • Tap to{' '}
                        {isTopPlaying ? 'pause' : 'play'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 pt-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-white/60">
                    Top 5 Tracks
                  </div>
                  {report.stats.topTracks.slice(0, 5).map((item, idx) => (
                    <button
                      key={item.track.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void playbackRouter.playTracksList(
                          report.stats.topTracks.map((t) => t.track),
                          item.track.id
                        );
                      }}
                      className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-black/35 hover:bg-white/15 text-left transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 text-center text-sm font-black font-mono-tabular text-sky-300">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">
                            {item.track.title}
                          </div>
                          <div className="text-[11px] text-white/65 truncate">
                            {item.track.artist}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono-tabular text-white/75 shrink-0">
                        {item.plays}x
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SLIDE 4: Audio Aura & Soundtown */}
            {slide === 4 && (
              <div className="my-auto space-y-5">
                <div className="text-xs font-bold uppercase tracking-widest text-purple-300">
                  Your Audio Aura
                </div>

                {/* Glowing Aura Orbs */}
                <div className="relative h-36 rounded-3xl overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center">
                  <div
                    className="w-36 h-36 rounded-full blur-2xl opacity-75 -mr-8"
                    style={{ backgroundColor: report.aura.colors[0] }}
                  />
                  <div
                    className="w-36 h-36 rounded-full blur-2xl opacity-75 -ml-8"
                    style={{ backgroundColor: report.aura.colors[1] }}
                  />
                  <div className="relative z-10 text-center px-4">
                    <div className="text-2xl font-black text-white drop-shadow">
                      {report.aura.title}
                    </div>
                  </div>
                </div>

                <p className="text-sm text-white/85 leading-relaxed">{report.aura.subtitle}</p>

                <div className="flex flex-wrap gap-2">
                  {report.aura.traits.map((trait) => (
                    <span
                      key={trait}
                      className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-white"
                    >
                      {trait}
                    </span>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-black/45 border border-white/10 flex items-center gap-3">
                  <MapPin className="w-5 h-5 text-[var(--accent)] shrink-0" />
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-white/60 font-bold">
                      Your Soundtown
                    </div>
                    <div className="text-base font-extrabold text-white">{report.soundTown}</div>
                  </div>
                </div>
              </div>
            )}

            {/* SLIDE 5: Shareable Summary Poster Card & Playlist Creator */}
            {slide === 5 && (
              <div className="my-auto space-y-4" onClick={(e) => e.stopPropagation()}>
                {/* Stylized Spotify-Wrapped Summary Card */}
                <div
                  className="p-5 rounded-2xl border border-white/15 shadow-2xl space-y-4 relative overflow-hidden"
                  style={{
                    background: `linear-gradient(145deg, ${selectedThemeObj.bgStart} 0%, ${selectedThemeObj.bgEnd} 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-black uppercase tracking-widest"
                      style={{ color: selectedThemeObj.accent }}
                    >
                      SonicVault Wrapped {report.yearLabel}
                    </span>
                    <span className="text-[11px] font-bold text-white/70">{report.aura.title}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <div
                        className="text-[10px] font-extrabold uppercase tracking-wider"
                        style={{ color: selectedThemeObj.accent }}
                      >
                        Top Artists
                      </div>
                      {report.stats.topArtists.slice(0, 5).map((a, i) => (
                        <div key={a.artist} className="truncate text-white font-semibold">
                          <span className="text-white/50 mr-1.5">{i + 1}</span>
                          {a.artist}
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1.5">
                      <div
                        className="text-[10px] font-extrabold uppercase tracking-wider"
                        style={{ color: selectedThemeObj.accent }}
                      >
                        Top Songs
                      </div>
                      {report.stats.topTracks.slice(0, 5).map((t, i) => (
                        <div key={t.track.id} className="truncate text-white font-semibold">
                          <span className="text-white/50 mr-1.5">{i + 1}</span>
                          {t.track.title}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase text-white/60 font-bold">
                        Minutes Listened
                      </div>
                      <div className="text-xl font-black font-mono-tabular text-white">
                        {report.totalMinutes.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase text-white/60 font-bold">Soundtown</div>
                      <div
                        className="text-xs font-extrabold"
                        style={{ color: selectedThemeObj.accent }}
                      >
                        {report.soundTown}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Color Card Theme Switcher */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white/70">Card Style</span>
                  <div className="flex items-center gap-2">
                    {WRAPPED_POSTER_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPosterTheme(t.id)}
                        title={t.label}
                        aria-label={`Select ${t.label} card theme`}
                        className={`w-6 h-6 rounded-full border-2 transition-transform ${
                          posterTheme === t.id ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: t.accent }}
                      />
                    ))}
                  </div>
                </div>

                {/* Export / Share & Save Playlist Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={(e) => void handleExportPoster(e)}
                    className="py-2.5 px-4 rounded-full bg-[var(--accent)] hover:brightness-110 text-black text-xs font-extrabold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {typeof navigator !== 'undefined' && 'share' in navigator ? (
                      <Share2 className="w-4 h-4" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    <span>{exporting ? 'Rendering...' : 'Save / Share Card'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingPlaylist}
                    onClick={(e) => void handleSaveWrappedPlaylist(e)}
                    className="py-2.5 px-4 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ListPlus className="w-4 h-4" />
                    <span>{savingPlaylist ? 'Saving...' : 'Save Top Playlist'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Nav Hint & Controls */}
            <div
              className="pt-4 flex items-center justify-between text-xs text-white/60"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                disabled={slide === 0}
                onClick={goPrev}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>

              <span className="font-mono-tabular">
                {slide + 1} / {TOTAL_SLIDES}
              </span>

              <button
                type="button"
                disabled={slide === TOTAL_SLIDES - 1}
                onClick={goNext}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white text-black font-bold hover:bg-white/90 disabled:opacity-30"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
