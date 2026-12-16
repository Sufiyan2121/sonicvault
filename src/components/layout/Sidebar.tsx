import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FolderPlus,
  Library,
  ListFilter,
  Pin,
  Play,
  Plus,
  Search,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUiStore } from '../../stores/useUiStore';
import type { LibraryFilterChip } from '../../types/shell';
import { CreatePlaylistModal } from '../library/CreatePlaylistModal';
import { PlaylistCoverMosaic } from '../library/PlaylistCoverMosaic';

const FILTER_CHIPS: { id: Exclude<LibraryFilterChip, 'all'>; label: string }[] = [
  { id: 'playlists', label: 'Playlists' },
  { id: 'offline', label: 'Offline' },
  { id: 'charts', label: 'Charts' },
];

export const Sidebar: React.FC = () => {
  const {
    activeView,
    activePlaylistId,
    sidebarWidth,
    sidebarCollapsed,
    libraryFilter,
    librarySearch,
    playlists: fallbackPlaylists,
    navigate,
    setSidebarWidth,
    toggleSidebarCollapsed,
    setLibraryFilter,
    setLibrarySearch,
  } = useUiStore();

  const dbPlaylists = useLibraryStore((s) => s.playlists);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);

  const [searchOpen, setSearchOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const draggingRef = useRef(false);

  const handleResizeStart = (e: React.MouseEvent<HTMLDivElement>) => {
    if (sidebarCollapsed) return;
    e.preventDefault();
    draggingRef.current = true;
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const onMove = (moveEvt: MouseEvent) => {
      if (!draggingRef.current) return;
      setSidebarWidth(startWidth + (moveEvt.clientX - startX));
    };

    const onUp = () => {
      draggingRef.current = false;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleCreatePlaylist = () => {
    setCreateModalOpen(true);
  };

  const sidebarItems =
    dbPlaylists.length > 0
      ? dbPlaylists.map((pl) => {
          const trackIds = getPlaylistTrackIds(pl.id);
          const count = trackIds.length;
          const category: 'playlists' | 'offline' | 'charts' =
            pl.id === 'offline-ready' ? 'offline' : 'playlists';
          return {
            id: pl.id,
            name: pl.name,
            subtitle: `${pl.isSmart ? 'Smart' : 'Playlist'} • ${count} ${count === 1 ? 'song' : 'songs'}`,
            isPinned: pl.isPinned,
            isSmart: pl.isSmart,
            trackIds,
            category,
            gradient: pl.gradient ?? 'from-[#1db954] to-[#121212]',
          };
        })
      : fallbackPlaylists.map((pl) => ({
          ...pl,
          isSmart: Boolean(pl.isSmart),
          trackIds: [] as string[],
        }));

  const filteredPlaylists = sidebarItems.filter((pl) => {
    const matchesChip = libraryFilter === 'all' || pl.category === libraryFilter;
    const matchesSearch =
      !librarySearch.trim() || pl.name.toLowerCase().includes(librarySearch.trim().toLowerCase());
    return matchesChip && matchesSearch;
  });

  const widthPx = sidebarCollapsed ? 72 : sidebarWidth;

  return (
    <aside
      aria-label="Your Library"
      style={{ width: `${widthPx}px` }}
      className="relative hidden lg:flex flex-col shrink-0 h-full bg-[var(--bg-surface)] rounded-lg overflow-hidden select-none transition-[width] duration-150"
    >
      {/* Library Card Header */}
      <div
        className={`flex items-center h-14 px-4 shrink-0 ${
          sidebarCollapsed ? 'justify-center px-0' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          title={sidebarCollapsed ? 'Expand Your Library' : 'Collapse Your Library'}
          className="flex items-center gap-3 text-[var(--text-secondary)] hover:text-white transition-colors font-bold text-sm"
        >
          <Library className="w-6 h-6 shrink-0" />
          {!sidebarCollapsed && <span>Your Library</span>}
        </button>

        {!sidebarCollapsed && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate('library')}
              title="Import local audio files"
              aria-label="Import local audio files"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f] transition-colors"
            >
              <FolderPlus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleCreatePlaylist()}
              title="Create playlist"
              aria-label="Create playlist"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f] transition-colors"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title="Collapse library"
              aria-label="Collapse library"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Collapsed Quick Expand / Add */}
      {sidebarCollapsed && (
        <div className="flex flex-col items-center gap-2 pb-2">
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label="Expand library"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f]"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Pills Row (Spotify Exact Chips) */}
      {!sidebarCollapsed && (
        <div className="px-3 pb-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {libraryFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setLibraryFilter(libraryFilter)}
              aria-label="Clear filter"
              className="px-2.5 py-1.5 rounded-full bg-[#232323] text-white text-xs font-medium hover:bg-[#2a2a2a] shrink-0"
            >
              ×
            </button>
          )}
          {FILTER_CHIPS.map((chip) => {
            const active = libraryFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setLibraryFilter(chip.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors shrink-0 ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      )}

      {/* In-Library Search & Sort Row */}
      {!sidebarCollapsed && (
        <div className="px-3 py-1.5 flex items-center justify-between gap-2">
          {searchOpen ? (
            <div className="flex items-center flex-1 bg-[#242424] rounded px-2.5 py-1">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] mr-2 shrink-0" />
              <input
                type="text"
                autoFocus
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                onBlur={() => {
                  if (!librarySearch) setSearchOpen(false);
                }}
                placeholder="Search in Your Library"
                className="w-full bg-transparent text-xs text-white placeholder:text-[var(--text-secondary)] outline-none"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search in Your Library"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f]"
            >
              <Search className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-white transition-colors shrink-0"
          >
            <span>Recents</span>
            <ListFilter className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Scrollable Playlists & Vault List */}
      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
        {filteredPlaylists.map((pl) => {
          const isActive = activeView === 'playlist' && activePlaylistId === pl.id;
          return (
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
              title={sidebarCollapsed ? pl.name : undefined}
              className={`group flex items-center gap-3 p-2 rounded-md cursor-pointer transition-colors ${
                isActive ? 'bg-[#232323]' : 'hover:bg-[#1f1f1f]'
              } ${sidebarCollapsed ? 'justify-center px-0' : ''}`}
            >
              {/* 48x48 Square Rounded Artwork with Hover Play */}
              <div className="relative w-12 h-12 rounded-md shrink-0 overflow-hidden">
                <PlaylistCoverMosaic
                  playlistId={pl.id}
                  name={pl.name}
                  isSmart={pl.isSmart}
                  trackIds={pl.trackIds}
                  size="sm"
                  className="w-12 h-12"
                />

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const ids = getPlaylistTrackIds(pl.id);
                    if (ids.length > 0) {
                      void playbackRouter.playQueueSelection(ids, ids[0]);
                    }
                  }}
                  aria-label={`Play ${pl.name}`}
                  className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity"
                >
                  <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                </button>
              </div>

              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-medium truncate ${
                      isActive ? 'text-[var(--accent)]' : 'text-white'
                    }`}
                  >
                    {pl.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)] truncate mt-0.5">
                    {pl.isPinned && (
                      <Pin className="w-3 h-3 text-[var(--accent)] fill-current shrink-0 rotate-45" />
                    )}
                    <span className="truncate">{pl.subtitle}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Right Edge Resize Handle */}
      {!sidebarCollapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize library sidebar"
          onMouseDown={handleResizeStart}
          className="absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-white/30 transition-colors"
        />
      )}

      <CreatePlaylistModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </aside>
  );
};
