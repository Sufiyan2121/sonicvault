import React, { useState } from 'react';
import { Compass, Disc3, FolderUp, Heart, Play, TrendingUp, Youtube } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';

const HOME_CHIPS = ['All', 'Music', 'Offline', 'Charts'] as const;

export const HomeView: React.FC = () => {
  const { navigate, playlists, togglePreviewPlaying } = useUiStore();
  const [selectedChip, setSelectedChip] = useState<(typeof HOME_CHIPS)[number]>('All');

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
      title: 'Discover Charts',
      desc: 'Explore Pop, Lo-Fi, Rock, Hip-Hop & Electronic',
      gradient: 'from-[#581c87] to-[#121212]',
      icon: Compass,
      action: () => navigate('search'),
    },
  ];

  return (
    <div className="space-y-8 -m-4 sm:-m-6 p-4 sm:p-6 bg-gradient-to-b from-[#203a31] via-[#121212] to-[#121212]">
      {/* Spotify Home Filter Chips */}
      <div className="flex items-center gap-2">
        {HOME_CHIPS.map((chip) => {
          const active = selectedChip === chip;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setSelectedChip(chip)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                active
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>

      {/* Spotify 2x4 Compact Shortcut Tiles */}
      <section aria-label="Pinned and recent shortcuts">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {playlists.map((pl) => (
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
              className="group flex items-center justify-between gap-3 h-14 pr-3 rounded bg-white/10 hover:bg-white/20 transition-colors cursor-pointer overflow-hidden"
            >
              <div className="flex items-center gap-3 min-w-0 h-full">
                <div
                  className={`w-14 h-14 bg-gradient-to-br ${pl.gradient} flex items-center justify-center shrink-0`}
                >
                  {pl.id === 'liked-songs' ? (
                    <Heart className="w-5 h-5 text-white fill-white" />
                  ) : (
                    <Disc3 className="w-5 h-5 text-white/90" />
                  )}
                </div>
                <span className="text-sm font-bold text-white truncate">{pl.name}</span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePreviewPlaying();
                }}
                aria-label={`Play ${pl.name}`}
                className="w-10 h-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg shrink-0 hover:scale-105"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Spotify Horizontal Shelf Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-white hover:underline cursor-pointer">
            Made For You ({selectedChip})
          </h2>
          <button
            type="button"
            onClick={() => navigate('charts')}
            className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
          >
            Show all
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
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
                className="group p-3.5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <div
                  className={`relative aspect-square rounded-md bg-gradient-to-br ${card.gradient} flex items-center justify-center mb-3 shadow-lg`}
                >
                  <Icon className="w-12 h-12 text-white/90" />

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePreviewPlaying();
                    }}
                    aria-label={`Play ${card.title}`}
                    className="absolute bottom-2 right-2 w-12 h-12 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all hover:scale-105"
                  >
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </button>
                </div>

                <div className="text-sm font-bold text-white truncate">{card.title}</div>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-1 leading-relaxed">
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
