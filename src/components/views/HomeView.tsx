import React from 'react';
import { Disc3, Play } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import type { HomeFilterChip } from '../../types/shell';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import {
  getVariantForPlaylistId,
  SonicArtwork,
  type CoverVariant,
} from '../common/SonicArtwork';
import { MobileHeader } from '../layout/MobileHeader';

const HOME_CHIPS: { id: HomeFilterChip; label: string; headerTint: string }[] = [
  { id: 'all', label: 'All', headerTint: 'from-[#1f4d3a]/85' },
  { id: 'music', label: 'Music', headerTint: 'from-[#1e3a6e]/85' },
  { id: 'offline', label: 'Offline', headerTint: 'from-[#0d5440]/85' },
  { id: 'charts', label: 'Charts', headerTint: 'from-[#5a224d]/85' },
];

interface ShelfCardItem {
  id: string;
  title: string;
  desc: string;
  variant: CoverVariant;
  sublabel: string;
  category: 'music' | 'offline' | 'charts';
  onOpen: () => void;
}

const RecentVaultCard: React.FC<{ track: Track; onPlay: () => void }> = ({ track, onPlay }) => {
  const artUrl = useTrackArtworkUrl(track.id, track.artworkUrl);

  return (
    <div
      onClick={onPlay}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlay();
        }
      }}
      className="group w-[148px] lg:w-auto shrink-0 snap-start lg:p-3.5 lg:rounded-lg lg:bg-[var(--bg-card)] lg:hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
    >
      <div className="relative aspect-square rounded-md bg-[#282828] flex items-center justify-center mb-2.5 shadow-lg overflow-hidden">
        {artUrl ? (
          <img src={artUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <Disc3 className="w-11 h-11 text-[var(--accent)]" />
        )}
        <span className="hidden lg:flex absolute bottom-2 right-2 w-11 h-11 rounded-full bg-[var(--accent)] text-black items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all">
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </span>
      </div>
      <div className="text-[13px] sm:text-sm font-bold text-white truncate">{track.title}</div>
      <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{track.artist}</p>
    </div>
  );
};

export const HomeView: React.FC = () => {
  const {
    navigate,
    playlists: fallbackPlaylists,
    homeChip,
    setHomeChip,
    togglePreviewPlaying,
  } = useUiStore();
  const dbPlaylists = useLibraryStore((s) => s.playlists);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);
  const setQueueAndSelect = usePlayerStore((s) => s.setQueueAndSelect);

  const activeChipConfig = HOME_CHIPS.find((c) => c.id === homeChip) ?? HOME_CHIPS[0];

  const recentTracks = trackOrder
    .slice(0, 10)
    .map((id) => tracksById[id])
    .filter((t): t is Track => Boolean(t));

  const quickTiles = (
    dbPlaylists.length > 0
      ? dbPlaylists.map((p) => ({
          id: p.id,
          name: p.name,
          count: getPlaylistTrackIds(p.id).length,
          variant: getVariantForPlaylistId(p.id),
        }))
      : fallbackPlaylists.map((p) => ({
          id: p.id,
          name: p.name,
          count: p.trackCount,
          variant: getVariantForPlaylistId(p.id),
        }))
  ).slice(0, 6);

  const madeForYou: ShelfCardItem[] = [
    {
      id: 'mix-1',
      title: 'Daily Mix 01',
      desc: 'Ad-free Audius indie, electronic & chill picks',
      variant: 'mix-emerald',
      sublabel: 'DAILY MIX 01',
      category: 'music',
      onOpen: () => navigate('charts'),
    },
    {
      id: 'offline-vault-card',
      title: 'Offline Vault',
      desc: 'Your local MP3, FLAC, M4A & WAV files ready anytime',
      variant: 'vault',
      sublabel: 'ZERO INTERNET',
      category: 'offline',
      onOpen: () => navigate('library'),
    },
    {
      id: 'global-50',
      title: 'Top 50 — Global',
      desc: 'Live mainstream daily charts & previews',
      variant: 'charts',
      sublabel: 'LIVE CHARTS',
      category: 'charts',
      onOpen: () => navigate('charts'),
    },
    {
      id: 'night-drive',
      title: 'Slowed & Late Night',
      desc: 'Smooth nocturnal vibes tailored for Reverb FX',
      variant: 'mix-indigo',
      sublabel: 'MOOD MIX',
      category: 'music',
      onOpen: () => navigate('search'),
    },
    {
      id: 'liked-mix',
      title: 'Liked Songs',
      desc: 'Every favorite track across all sources',
      variant: 'liked',
      sublabel: 'COLLECTION',
      category: 'offline',
      onOpen: () => navigate('playlist', 'liked-songs'),
    },
  ];

  const discoverMore: ShelfCardItem[] = [
    {
      id: 'bass-edm',
      title: 'Bass & Club Energy',
      desc: 'Best paired with the Bass Boost 5-band EQ preset',
      variant: 'mix-amber',
      sublabel: 'HIGH ENERGY',
      category: 'music',
      onOpen: () => navigate('search'),
    },
    {
      id: 'youtube-bridge',
      title: 'YouTube Song Bridge',
      desc: 'Paste any YouTube music link straight into your queue',
      variant: 'mix-rose',
      sublabel: 'ON DEMAND',
      category: 'charts',
      onOpen: () => navigate('search'),
    },
    {
      id: 'on-repeat',
      title: 'On Repeat',
      desc: 'The tracks you play most often in SonicVault',
      variant: 'repeat',
      sublabel: 'HEAVY ROTATION',
      category: 'offline',
      onOpen: () => navigate('playlist', 'heavy-rotation'),
    },
    {
      id: 'recently-played',
      title: 'Recently Played',
      desc: 'Jump straight back into your last listening session',
      variant: 'recent',
      sublabel: 'HISTORY',
      category: 'offline',
      onOpen: () => navigate('playlist', 'recently-played'),
    },
    {
      id: 'ambient-focus',
      title: 'Deep Focus & Study',
      desc: 'Lo-fi beats, acoustic loops & A–B study sections',
      variant: 'mix-violet',
      sublabel: 'FOCUS',
      category: 'music',
      onOpen: () => navigate('search'),
    },
  ];

  const filterShelf = (items: ShelfCardItem[]) =>
    homeChip === 'all' ? items : items.filter((item) => item.category === homeChip);

  const visibleMadeForYou = filterShelf(madeForYou);
  const visibleDiscoverMore = filterShelf(discoverMore);

  const renderShelf = (title: string, items: ShelfCardItem[], onShowAll: () => void) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onShowAll}
            className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
          >
            Show all
          </button>
        </div>

        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
          {items.map((card) => (
            <div
              key={card.id}
              onClick={card.onOpen}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  card.onOpen();
                }
              }}
              className="group w-[148px] lg:w-auto shrink-0 snap-start lg:p-3.5 lg:rounded-lg lg:bg-[var(--bg-card)] lg:hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <div className="relative aspect-square rounded-md overflow-hidden mb-2.5 shadow-lg">
                <SonicArtwork
                  variant={card.variant}
                  label={card.title}
                  sublabel={card.sublabel}
                  size="md"
                  className="w-full h-full"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePreviewPlaying();
                  }}
                  aria-label={`Play ${card.title}`}
                  className="hidden lg:flex absolute bottom-2 right-2 w-12 h-12 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all hover:scale-105"
                >
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </button>
              </div>

              <div className="text-[13px] sm:text-sm font-bold text-white truncate">
                {card.title}
              </div>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5 leading-snug">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div
      className={`space-y-6 -m-4 sm:-m-6 p-4 sm:p-6 bg-gradient-to-b ${activeChipConfig.headerTint} via-[#121212] to-[#121212] transition-colors duration-300`}
    >
      {/* Mobile Header: SonicVault Avatar + Spotify-Green Active Filter Pills */}
      <MobileHeader>
        <div className="flex items-center gap-2 overflow-x-auto py-0.5">
          {HOME_CHIPS.map((chip) => {
            const active = homeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setHomeChip(chip.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                  active ? 'bg-[var(--accent)] text-black font-bold' : 'bg-[#2a2a2a] text-white'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </MobileHeader>

      {/* Desktop Filter Pills */}
      <div className="hidden lg:flex items-center gap-2">
        {HOME_CHIPS.map((chip) => {
          const active = homeChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setHomeChip(chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                active ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Spotify 2-Column Mobile Shortcut Grid */}
      <section aria-label="Pinned and recent shortcuts">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {quickTiles.map((pl) => (
            <div
              key={pl.id}
              onClick={() => navigate('playlist', pl.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('playlist', pl.id);
                }
              }}
              className="group flex items-center justify-between gap-2 h-14 pr-2 rounded-[4px] bg-white/10 hover:bg-white/20 active:bg-white/25 transition-colors cursor-pointer overflow-hidden"
            >
              <div className="flex items-center gap-2.5 min-w-0 h-full">
                <SonicArtwork
                  variant={pl.variant}
                  size="sm"
                  className="w-14 h-14 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white line-clamp-1 leading-tight">
                    {pl.name}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    {pl.count} {pl.count === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePreviewPlaying();
                }}
                aria-label={`Play ${pl.name}`}
                className="hidden lg:flex w-10 h-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg shrink-0 hover:scale-105"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Live Vault Shelf (Appears automatically once the user imports tracks!) */}
      {recentTracks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Jump Back Into Your Vault
            </h2>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
            >
              Show all
            </button>
          </div>
          <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
            {recentTracks.slice(0, 5).map((track) => (
              <RecentVaultCard
                key={track.id}
                track={track}
                onPlay={() =>
                  setQueueAndSelect(
                    recentTracks.map((t) => t.id),
                    track.id
                  )
                }
              />
            ))}
          </div>
        </section>
      )}

      {renderShelf('Made For You', visibleMadeForYou, () => navigate('charts'))}
      {renderShelf('Explore SonicVault', visibleDiscoverMore, () => navigate('search'))}
    </div>
  );
};
