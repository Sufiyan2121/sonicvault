import React from 'react';
import { Compass, Disc3, FolderUp, Heart, Play, TrendingUp, Youtube } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUiStore } from '../../stores/useUiStore';
import type { HomeFilterChip } from '../../types/shell';
import { MobileHeader } from '../layout/MobileHeader';

const HOME_CHIPS: { id: HomeFilterChip; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'music', label: 'Music' },
  { id: 'offline', label: 'Offline' },
  { id: 'charts', label: 'Charts' },
];

export const HomeView: React.FC = () => {
  const { navigate, playlists: fallbackPlaylists, homeChip, setHomeChip, togglePreviewPlaying } =
    useUiStore();
  const dbPlaylists = useLibraryStore((s) => s.playlists);

  const quickTiles =
    dbPlaylists.length > 0
      ? dbPlaylists.slice(0, 6).map((p) => ({
          id: p.id,
          name: p.name,
          gradient: p.gradient ?? 'from-[#1db954] to-[#121212]',
        }))
      : fallbackPlaylists.slice(0, 6);

  const shelfCards = [
    {
      title: 'Trending Free (Audius)',
      desc: 'Full-length ad-free electronic, indie & hip-hop streams',
      gradient: 'from-[#065f46] to-[#121212]',
      icon: Disc3,
      action: () => navigate('charts'),
    },
    {
      title: 'Local Offline Vault',
      desc: 'MP3, FLAC, M4A & WAV stored on your device',
      gradient: 'from-[#1e3a8a] to-[#121212]',
      icon: FolderUp,
      action: () => navigate('library'),
    },
    {
      title: 'Top 50 — Global',
      desc: 'Live mainstream charts + 30s previews & YouTube bridge',
      gradient: 'from-[#7c2d12] to-[#121212]',
      icon: TrendingUp,
      action: () => navigate('charts'),
    },
    {
      title: 'YouTube Mode',
      desc: 'Paste any YouTube song or playlist into your queue',
      gradient: 'from-[#991b1b] to-[#121212]',
      icon: Youtube,
      action: () => navigate('search'),
    },
    {
      title: 'Browse Genres',
      desc: 'Explore Pop, Lo-Fi, Rock, Hip-Hop & Electronic',
      gradient: 'from-[#581c87] to-[#121212]',
      icon: Compass,
      action: () => navigate('search'),
    },
  ];

  return (
    <div className="space-y-6 -m-4 sm:-m-6 p-4 sm:p-6 bg-gradient-to-b from-[#203a31]/80 via-[#121212] to-[#121212]">
      {/* Mobile Top Header: Avatar + Spotify-Green Active Filter Pills */}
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
                  active
                    ? 'bg-[var(--accent)] text-black font-bold'
                    : 'bg-[#2a2a2a] text-white'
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

      {/* Spotify Compact 2-Column Mobile Shortcut Grid (Expands to 3-4 Columns on Desktop) */}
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
              className="group flex items-center justify-between gap-2 h-14 pr-2 rounded-[4px] bg-[#242424]/85 hover:bg-white/20 active:bg-white/25 transition-colors cursor-pointer overflow-hidden"
            >
              <div className="flex items-center gap-2.5 min-w-0 h-full">
                <div
                  className={`w-14 h-14 bg-gradient-to-br ${pl.gradient} flex items-center justify-center shrink-0`}
                >
                  {pl.id === 'liked-songs' ? (
                    <Heart className="w-5 h-5 text-white fill-white" />
                  ) : (
                    <Disc3 className="w-5 h-5 text-white/90" />
                  )}
                </div>
                <span className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-tight">
                  {pl.name}
                </span>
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

      {/* Spotify Horizontal Snap-Scroll Shelf on Mobile, Responsive Grid on Desktop */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
            Made For You
          </h2>
          <button
            type="button"
            onClick={() => navigate('charts')}
            className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
          >
            Show all
          </button>
        </div>

        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
          {shelfCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                onClick={card.action}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    card.action();
                  }
                }}
                className="group w-[148px] lg:w-auto shrink-0 snap-start lg:p-3.5 lg:rounded-lg lg:bg-[var(--bg-card)] lg:hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <div
                  className={`relative aspect-square rounded-md bg-gradient-to-br ${card.gradient} flex items-center justify-center mb-2.5 shadow-lg`}
                >
                  <Icon className="w-11 h-11 text-white/90" />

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
            );
          })}
        </div>
      </section>
    </div>
  );
};
