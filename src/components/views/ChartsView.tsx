import React, { useEffect, useState } from 'react';
import { Globe, Loader2, Play, RefreshCw, WifiOff } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import {
  CHART_COUNTRIES,
  CHART_GENRES,
  getTopCharts,
} from '../../services/chartsService';
import type { Track } from '../../types/music';
import { SonicArtwork } from '../common/SonicArtwork';
import { MobileHeader } from '../layout/MobileHeader';
import { ResolveFullTrackModal } from '../library/ResolveFullTrackModal';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

export const ChartsView: React.FC = () => {
  const [country, setCountry] = useState('us');
  const [genreId, setGenreId] = useState('');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [resolveTrack, setResolveTrack] = useState<Track | null>(null);

  const loadCharts = async (c: string, g: string) => {
    setLoading(true);
    try {
      const res = await getTopCharts(c, g);
      setTracks(res.tracks);
      setFromCache(res.fromCache);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCharts(country, genreId);
  }, [country, genreId]);

  const countryLabel = CHART_COUNTRIES.find((c) => c.code === country)?.label ?? 'Global';

  return (
    <div className="space-y-6 -m-4 sm:-m-6">
      {/* Spotify Chart Hero */}
      <div className="p-5 sm:p-8 bg-gradient-to-b from-[#1e4d40] via-[#152e27] to-[#121212] flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6">
        <div className="w-full lg:hidden">
          <MobileHeader title="Charts" />
        </div>

        <SonicArtwork
          variant="charts"
          label={`Top 50`}
          sublabel={countryLabel.toUpperCase()}
          size="lg"
          className="w-44 h-44 sm:w-52 sm:h-52 rounded-md shadow-2xl shrink-0"
        />

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-white">
            <Globe className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Live Mainstream Charts</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mt-1">
            Top 50 — {countryLabel}
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-2">
            30-second previews play instantly; tap the sparkle icon on any song for full-length Audius or YouTube matches.
          </p>

          {/* Country & Genre Selectors */}
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-4">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              aria-label="Chart country"
              className="px-3 py-1.5 rounded-full bg-black/40 text-xs font-semibold text-white outline-none cursor-pointer"
            >
              {CHART_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={genreId}
              onChange={(e) => setGenreId(e.target.value)}
              aria-label="Chart genre"
              className="px-3 py-1.5 rounded-full bg-black/40 text-xs font-semibold text-white outline-none cursor-pointer"
            >
              {CHART_GENRES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadCharts(country, genreId)}
              aria-label="Refresh charts"
              className="p-2 rounded-full bg-black/40 text-[var(--text-secondary)] hover:text-white"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Action Bar + Track Table */}
      <div className="px-4 sm:px-6 pb-8 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={tracks.length === 0}
            onClick={() => void playbackRouter.playTracksList(tracks, tracks[0].id)}
            aria-label="Play Global Charts"
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center hover:scale-105 transition-transform shadow-xl disabled:opacity-40"
          >
            <Play className="w-6 h-6 fill-current ml-0.5" />
          </button>

          {fromCache && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#242424] text-xs text-amber-300">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Showing cached charts</span>
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-5 h-5 animate-spin text-[var(--accent)]" />
            <span>Loading live Top 50 charts...</span>
          </div>
        ) : tracks.length > 0 ? (
          <VirtualizedTrackTable
            tracks={tracks}
            onResolveFull={(track) => setResolveTrack(track)}
          />
        ) : (
          <div className="p-8 rounded-lg bg-[#181818] text-center text-xs text-[var(--text-secondary)]">
            Unable to load charts right now. Check your internet connection or switch to Offline Vault.
          </div>
        )}
      </div>

      <ResolveFullTrackModal track={resolveTrack} onClose={() => setResolveTrack(null)} />
    </div>
  );
};
