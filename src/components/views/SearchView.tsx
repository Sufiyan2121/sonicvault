import React, { useMemo, useState } from 'react';
import { Compass, Disc3, Play, Search, Sparkles, X } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import { MobileHeader } from '../layout/MobileHeader';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

const EXPLORE_REELS = [
  { tag: '#lo-fi beats', gradient: 'from-[#1e3a8a] via-[#312e81] to-[#09090b]' },
  { tag: '#electronic', gradient: 'from-[#065f46] via-[#0f766e] to-[#09090b]' },
  { tag: '#indie vibes', gradient: 'from-[#881337] via-[#9d174d] to-[#09090b]' },
];

const GENRE_TILES = [
  { name: 'Pop', color: 'bg-[#dc148c]' },
  { name: 'Hip-Hop', color: 'bg-[#ba5d07]' },
  { name: 'Electronic', color: 'bg-[#006450]' },
  { name: 'Charts', color: 'bg-[#8400e7]' },
  { name: 'Rock', color: 'bg-[#e91429]' },
  { name: 'Lo-Fi & Chill', color: 'bg-[#1e3264]' },
  { name: 'R&B', color: 'bg-[#b02897]' },
  { name: 'Indie', color: 'bg-[#e8115b]' },
  { name: 'Workout', color: 'bg-[#777777]' },
  { name: 'Focus', color: 'bg-[#503750]' },
  { name: 'Ambient', color: 'bg-[#0d73ec]' },
  { name: 'Party', color: 'bg-[#af2896]' },
  { name: 'Acoustic', color: 'bg-[#148a08]' },
  { name: 'Live Archive', color: 'bg-[#477d95]' },
];

const SOURCE_TABS = ['All', 'Offline Vault', 'Playlists', 'Audius', 'Charts', 'YouTube'] as const;

export const SearchView: React.FC = () => {
  const navigate = useUiStore((s) => s.navigate);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const playlists = useLibraryStore((s) => s.playlists);
  const setQueueAndSelect = usePlayerStore((s) => s.setQueueAndSelect);

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<(typeof SOURCE_TABS)[number]>('All');

  const matchingTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return trackOrder
      .map((id) => tracksById[id])
      .filter((t): t is Track => Boolean(t))
      .filter((t) => {
        if (activeTab === 'Offline Vault' && !t.isOfflineReady) return false;
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q)
        );
      });
  }, [query, activeTab, trackOrder, tracksById]);

  const matchingPlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return playlists.filter((p) => p.name.toLowerCase().includes(q));
  }, [query, playlists]);

  const topTrack = matchingTracks[0];

  return (
    <div className="space-y-5">
      <MobileHeader
        title="Search"
        rightSlot={
          <button
            type="button"
            onClick={() => navigate('charts')}
            aria-label="Global Charts"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white"
          >
            <Compass className="w-5 h-5" />
          </button>
        }
      />

      {/* Sticky White Spotify Mobile Search Input */}
      <div className="lg:hidden relative">
        <Search className="w-5 h-5 text-black absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you want to listen to?"
          className="w-full pl-11 pr-10 py-3 rounded-[4px] bg-white text-black text-sm font-semibold placeholder:text-neutral-700 outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Desktop Search Input Sync */}
      <div className="hidden lg:block max-w-xl relative">
        <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter your Vault, playlists, or pick a genre below..."
          className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[#242424] text-sm text-white placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-white"
        />
      </div>

      {/* Source Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {SOURCE_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
              activeTab === tab
                ? 'bg-[var(--accent)] lg:bg-white text-black font-bold'
                : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {query.trim() ? (
        <div className="space-y-6">
          {matchingTracks.length > 0 || matchingPlaylists.length > 0 ? (
            <>
              {topTrack && (
                <section className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-5">
                  <div
                    onClick={() =>
                      setQueueAndSelect(
                        matchingTracks.map((t) => t.id),
                        topTrack.id
                      )
                    }
                    className="group p-5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer relative"
                  >
                    <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
                      Top result
                    </div>
                    <div className="w-24 h-24 rounded-md bg-[#282828] flex items-center justify-center mb-4">
                      <Disc3 className="w-12 h-12 text-[var(--accent)]" />
                    </div>
                    <div className="text-2xl font-extrabold text-white truncate">
                      {topTrack.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] mt-1">
                      Song • <span className="text-white font-semibold">{topTrack.artist}</span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Play ${topTrack.title}`}
                      className="absolute bottom-5 right-5 w-12 h-12 rounded-full bg-[var(--accent)] text-black flex items-center justify-center shadow-xl"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-sm font-bold text-white">Songs</div>
                    <VirtualizedTrackTable tracks={matchingTracks.slice(0, 12)} />
                  </div>
                </section>
              )}

              {matchingPlaylists.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-sm font-bold text-white">Matching Playlists</h2>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {matchingPlaylists.map((pl) => (
                      <button
                        key={pl.id}
                        type="button"
                        onClick={() => navigate('playlist', pl.id)}
                        className="p-3 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] text-left"
                      >
                        <div className="text-sm font-bold text-white truncate">{pl.name}</div>
                        <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {pl.isSmart ? 'Smart Playlist' : 'Playlist'}
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="p-8 rounded-lg bg-[var(--bg-card)] text-center space-y-2">
              <Sparkles className="w-8 h-8 text-[var(--accent)] mx-auto" />
              <div className="text-base font-bold text-white">
                No local matches for &ldquo;{query}&rdquo;
              </div>
              <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                Live online search across Audius, Apple Charts, and YouTube connects in Phase 5, or import matching songs into your Offline Vault now.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Spotify Mobile "Explore your genres" 3-Column Tall Mood Cards */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white">Explore your genres</h2>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {EXPLORE_REELS.map((reel) => (
                <button
                  key={reel.tag}
                  type="button"
                  onClick={() => setQuery(reel.tag.replace('#', ''))}
                  className={`relative h-40 sm:h-48 rounded-lg bg-gradient-to-b ${reel.gradient} border border-white/10 p-3 flex items-end text-left overflow-hidden group`}
                >
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <span className="relative z-10 text-xs sm:text-sm font-extrabold text-white leading-tight">
                    {reel.tag}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Spotify "Browse all" Tilted-Artwork Cards */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white">Browse all</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {GENRE_TILES.map((tile) => (
                <button
                  key={tile.name}
                  type="button"
                  onClick={() => setQuery(tile.name)}
                  className={`relative h-24 sm:h-32 p-3.5 sm:p-4 rounded-lg ${tile.color} text-left overflow-hidden hover:brightness-110 active:scale-[0.98] transition-all`}
                >
                  <span className="text-sm sm:text-lg font-extrabold text-white block max-w-[75%] leading-snug">
                    {tile.name}
                  </span>
                  <span className="absolute -right-3 -bottom-2 w-16 h-16 sm:w-20 sm:h-20 rounded bg-black/25 rotate-[25deg] shadow-2xl border border-white/10" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
