import React, { useState } from 'react';
import {
  FolderPlus,
  Heart,
  ListFilter,
  ListMusic,
  Pin,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUiStore } from '../../stores/useUiStore';
import type { LibraryFilterChip } from '../../types/shell';
import { MobileHeader } from '../layout/MobileHeader';

const CHIPS: { id: Exclude<LibraryFilterChip, 'all'>; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'offline', label: 'Offline' },
  { id: 'charts', label: 'Charts' },
];

export const MobileLibraryView: React.FC = () => {
  const { navigate, libraryFilter, setLibraryFilter, playlists: fallbackPlaylists } = useUiStore();
  const dbPlaylists = useLibraryStore((s) => s.playlists);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleCreatePlaylist = async () => {
    const customCount = dbPlaylists.filter((p) => !p.isSmart).length + 1;
    const created = await createPlaylist(`My Playlist #${customCount}`);
    navigate('playlist', created.id);
  };

  const items =
    dbPlaylists.length > 0
      ? dbPlaylists.map((pl) => {
          const count = getPlaylistTrackIds(pl.id).length;
          const category: 'playlists' | 'offline' | 'charts' =
            pl.id === 'offline-ready' ? 'offline' : 'playlists';
          return {
            id: pl.id,
            name: pl.name,
            subtitle: `${pl.isSmart ? 'Smart' : 'Playlist'} • ${count} ${count === 1 ? 'song' : 'songs'}`,
            isPinned: pl.isPinned,
            category,
            gradient: pl.gradient ?? 'from-[#1db954] to-[#121212]',
          };
        })
      : fallbackPlaylists;

  const filtered = items.filter((pl) => {
    const matchesChip = libraryFilter === 'all' || pl.category === libraryFilter;
    const matchesQuery = !query.trim() || pl.name.toLowerCase().includes(query.trim().toLowerCase());
    return matchesChip && matchesQuery;
  });

  return (
    <div className="space-y-3">
      <MobileHeader
        title="Your Library"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search library"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white"
            >
              {searchOpen ? <X className="w-5 h-5" /> : <Search className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => void handleCreatePlaylist()}
              aria-label="Create playlist"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white"
            >
              <Plus className="w-6 h-6" />
            </button>
          </>
        }
      />

      {searchOpen && (
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search in Your Library"
          className="w-full px-3.5 py-2.5 rounded-md bg-[#242424] text-sm text-white placeholder:text-[var(--text-secondary)] outline-none"
        />
      )}

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {libraryFilter !== 'all' && (
          <button
            type="button"
            onClick={() => setLibraryFilter(libraryFilter)}
            aria-label="Clear filter"
            className="px-3 py-1.5 rounded-full bg-[#242424] text-white text-xs font-medium shrink-0"
          >
            ×
          </button>
        )}
        {CHIPS.map((chip) => {
          const active = libraryFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setLibraryFilter(chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                active ? 'bg-[var(--accent)] text-black font-bold' : 'bg-[#242424] text-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Sort Bar */}
      <div className="flex items-center justify-between pt-1">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
          <ListFilter className="w-4 h-4" />
          <span>Recents</span>
        </div>
        <button
          type="button"
          onClick={() => navigate('library')}
          className="text-xs font-semibold text-[var(--accent)]"
        >
          Open Offline Vault
        </button>
      </div>

      {/* Library Rows (64x64 Square Covers — Exact Spotify Mobile Look) */}
      <div className="space-y-1">
        {filtered.map((pl) => (
          <button
            key={pl.id}
            type="button"
            onClick={() => navigate('playlist', pl.id)}
            className="w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md"
          >
            <div
              className={`w-16 h-16 rounded-md bg-gradient-to-br ${pl.gradient} flex items-center justify-center shrink-0`}
            >
              {pl.id === 'liked-songs' ? (
                <Heart className="w-6 h-6 text-white fill-white" />
              ) : (
                <ListMusic className="w-6 h-6 text-white/90" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-white truncate">{pl.name}</div>
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] truncate mt-0.5">
                {pl.isPinned && (
                  <Pin className="w-3 h-3 text-[var(--accent)] fill-current shrink-0 rotate-45" />
                )}
                <span className="truncate">{pl.subtitle}</span>
              </div>
            </div>
          </button>
        ))}

        {/* Quick Import Local Music Row */}
        <button
          type="button"
          onClick={() => navigate('library')}
          className="w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md"
        >
          <div className="w-16 h-16 rounded-md bg-[#242424] flex items-center justify-center shrink-0 text-[var(--text-secondary)]">
            <FolderPlus className="w-6 h-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-white">Import local audio</div>
            <div className="text-xs text-[var(--text-secondary)] mt-0.5">
              Add MP3, FLAC, M4A, or WAV files offline
            </div>
          </div>
        </button>
      </div>
    </div>
  );
};
