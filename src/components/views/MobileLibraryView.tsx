import React, { useMemo, useState } from 'react';
import {
  FolderPlus,
  LayoutGrid,
  List,
  ListFilter,
  Pin,
  Plus,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUiStore } from '../../stores/useUiStore';
import type { LibraryFilterChip } from '../../types/shell';
import { MobileHeader } from '../layout/MobileHeader';
import { CreatePlaylistModal } from '../library/CreatePlaylistModal';
import { PlaylistCoverMosaic } from '../library/PlaylistCoverMosaic';

type ExtendedChip = Exclude<LibraryFilterChip, 'all'> | 'artists';
type SortMode = 'recents' | 'alpha' | 'tracks';

const CHIPS: { id: ExtendedChip; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'offline', label: 'Offline' },
  { id: 'artists', label: 'Artists' },
  { id: 'charts', label: 'Charts' },
];

export const MobileLibraryView: React.FC = () => {
  const { navigate, playlists: fallbackPlaylists } = useUiStore();
  const dbPlaylists = useLibraryStore((s) => s.playlists);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);

  const [activeChip, setActiveChip] = useState<ExtendedChip | 'all'>('all');
  const [sortMode, setSortMode] = useState<SortMode>('recents');
  const [gridView, setGridView] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const handleCreatePlaylist = () => {
    setCreateModalOpen(true);
  };

  const cycleSort = () => {
    setSortMode((prev) =>
      prev === 'recents' ? 'alpha' : prev === 'alpha' ? 'tracks' : 'recents'
    );
  };

  const playlistItems = useMemo(() => {
    const base =
      dbPlaylists.length > 0
        ? dbPlaylists.map((pl) => {
            const trackIds = getPlaylistTrackIds(pl.id);
            const count = trackIds.length;
            const category: 'playlists' | 'offline' | 'charts' =
              pl.id === 'offline-ready' ? 'offline' : 'playlists';
            return {
              id: pl.id,
              name: pl.name,
              count,
              trackIds,
              isSmart: pl.isSmart,
              subtitle: `${pl.isSmart ? 'Smart' : 'Playlist'} • ${count} ${count === 1 ? 'song' : 'songs'}`,
              isPinned: pl.isPinned,
              category,
            };
          })
        : fallbackPlaylists.map((pl) => ({
            id: pl.id,
            name: pl.name,
            count: pl.trackCount,
            trackIds: [] as string[],
            isSmart: Boolean(pl.isSmart),
            subtitle: pl.subtitle,
            isPinned: Boolean(pl.isPinned),
            category: pl.category,
          }));

    const filtered = base.filter((pl) => {
      if (activeChip !== 'all' && activeChip !== 'artists' && pl.category !== activeChip) {
        return false;
      }
      if (query.trim() && !pl.name.toLowerCase().includes(query.trim().toLowerCase())) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortMode === 'alpha') return a.name.localeCompare(b.name);
      if (sortMode === 'tracks') return b.count - a.count;
      return 0;
    });
  }, [dbPlaylists, fallbackPlaylists, getPlaylistTrackIds, activeChip, query, sortMode]);

  const artistItems = useMemo(() => {
    const counts = new Map<string, number>();
    for (const id of trackOrder) {
      const t = tracksById[id];
      if (!t) continue;
      counts.set(t.artist, (counts.get(t.artist) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .filter(([name]) => !query.trim() || name.toLowerCase().includes(query.trim().toLowerCase()))
      .map(([name, count]) => ({ name, count }));
  }, [trackOrder, tracksById, query]);

  const sortLabel =
    sortMode === 'recents' ? 'Recents' : sortMode === 'alpha' ? 'Alphabetical' : 'Most songs';

  return (
    <div className="space-y-3.5">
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
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {activeChip !== 'all' && (
          <button
            type="button"
            onClick={() => setActiveChip('all')}
            aria-label="Clear filter"
            className="px-3 py-1.5 rounded-full bg-[#242424] text-white text-xs font-medium shrink-0"
          >
            ×
          </button>
        )}
        {CHIPS.map((chip) => {
          const active = activeChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setActiveChip(active ? 'all' : chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                active ? 'bg-[var(--accent)] text-black font-bold' : 'bg-[#242424] text-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Sort & Grid/List Toggle Row */}
      <div className="flex items-center justify-between pt-0.5">
        <button
          type="button"
          onClick={cycleSort}
          className="flex items-center gap-1.5 text-xs font-semibold text-white py-1"
        >
          <ListFilter className="w-4 h-4" />
          <span>{sortLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setGridView((g) => !g)}
          aria-label={gridView ? 'Switch to list view' : 'Switch to grid view'}
          className="p-2 text-[var(--text-secondary)] hover:text-white"
        >
          {gridView ? <List className="w-4 h-4" /> : <LayoutGrid className="w-4 h-4" />}
        </button>
      </div>

      {/* Artists View when Artists Chip Active */}
      {activeChip === 'artists' ? (
        artistItems.length > 0 ? (
          <div className={gridView ? 'grid grid-cols-3 gap-3' : 'space-y-1.5'}>
            {artistItems.map((artist) => (
              <button
                key={artist.name}
                type="button"
                onClick={() => navigate('library')}
                className={
                  gridView
                    ? 'flex flex-col items-center text-center gap-2 p-2 rounded-lg active:bg-white/5'
                    : 'w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md'
                }
              >
                <div
                  className={`${
                    gridView ? 'w-24 h-24' : 'w-16 h-16'
                  } rounded-full bg-[#242424] flex items-center justify-center shrink-0 text-[var(--text-secondary)]`}
                >
                  <UserRound className="w-7 h-7" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">{artist.name}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Artist • {artist.count} {artist.count === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div className="p-8 rounded-lg bg-[#181818] text-center space-y-2">
            <UserRound className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
            <div className="text-sm font-bold text-white">No local artists yet</div>
            <p className="text-xs text-[var(--text-secondary)]">
              Import songs in Offline Vault to group your library automatically by artist.
            </p>
          </div>
        )
      ) : gridView ? (
        /* Spotify 3-Column Library Grid View */
        <div className="grid grid-cols-3 gap-3">
          {playlistItems.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => navigate('playlist', pl.id)}
              className="text-left space-y-1.5 active:scale-95 transition-transform"
            >
              <PlaylistCoverMosaic
                playlistId={pl.id}
                name={pl.name}
                isSmart={pl.isSmart}
                trackIds={pl.trackIds}
                size="sm"
                className="w-full aspect-square rounded-md"
              />
              <div className="text-xs font-semibold text-white truncate">{pl.name}</div>
              <div className="text-[10px] text-[var(--text-secondary)] truncate">
                {pl.count} songs
              </div>
            </button>
          ))}
        </div>
      ) : (
        /* Classic Spotify 64x64 Library List View */
        <div className="space-y-1">
          {playlistItems.map((pl) => (
            <button
              key={pl.id}
              type="button"
              onClick={() => navigate('playlist', pl.id)}
              className="w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md"
            >
              <PlaylistCoverMosaic
                playlistId={pl.id}
                name={pl.name}
                isSmart={pl.isSmart}
                trackIds={pl.trackIds}
                size="sm"
                className="w-16 h-16 rounded-md shrink-0"
              />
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

          {/* Quick Import Action Row */}
          <button
            type="button"
            onClick={() => navigate('library')}
            className="w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md"
          >
            <div className="w-16 h-16 rounded-md bg-[#242424] flex items-center justify-center shrink-0 text-white">
              <FolderPlus className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-white">Import local audio</div>
              <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                Add MP3, FLAC, M4A, or WAV files offline
              </div>
            </div>
          </button>

          {/* Create Playlist Action Row */}
          <button
            type="button"
            onClick={() => void handleCreatePlaylist()}
            className="w-full flex items-center gap-3.5 py-1.5 text-left active:bg-white/5 rounded-md"
          >
            <div className="w-16 h-16 rounded-md bg-[#242424] flex items-center justify-center shrink-0 text-white">
              <Plus className="w-7 h-7" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold text-white">Create playlist</div>
              <div className="text-xs text-[var(--text-secondary)] mt-0.5">
                Mix local files, Audius &amp; YouTube links
              </div>
            </div>
          </button>
        </div>
      )}

      <CreatePlaylistModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </div>
  );
};
