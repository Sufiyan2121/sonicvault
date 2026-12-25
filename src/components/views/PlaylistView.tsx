import React, { useMemo, useState } from 'react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronLeft,
  Copy,
  Disc3,
  Download,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Pin,
  Play,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { downloadTrackForOffline } from '../../services/offlineDownloadService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { formatDuration } from '../../utils/formatTime';
import { fetchSmartShuffleRecommendations } from '../../utils/smartShuffle';
import { PlaylistCoverMosaic } from '../library/PlaylistCoverMosaic';
import { ResolveFullTrackModal } from '../library/ResolveFullTrackModal';
import { SourceBadge } from '../library/SourceBadge';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

type PlaylistSort = 'custom' | 'title' | 'artist' | 'duration';

const SortablePlaylistRow: React.FC<{
  sortableId: string;
  track: Track;
  index: number;
  isCurrent: boolean;
  onPlay: () => void;
  onRemove: () => void;
}> = ({ sortableId, track, index, isCurrent, onPlay, onRemove }) => {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: sortableId,
  });
  const artUrl = useTrackArtworkUrl(track.id, track.artworkUrl);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onPlay}
      className="group grid grid-cols-[24px_24px_minmax(0,1fr)_auto] sm:grid-cols-[24px_32px_minmax(0,2fr)_minmax(0,1.2fr)_100px_110px] items-center gap-3 px-2 sm:px-3 h-14 rounded-md hover:bg-white/10 transition-colors cursor-pointer"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        aria-label={`Reorder ${track.title}`}
        className="text-[var(--text-muted)] hover:text-white cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      <div className="flex items-center justify-center">
        <span
          className={`font-mono-tabular text-xs text-center sm:group-hover:hidden ${
            isCurrent ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-secondary)]'
          }`}
        >
          {index + 1}
        </span>
        <span className="hidden sm:group-hover:flex items-center justify-center text-white">
          <Play className="w-4 h-4 fill-current" />
        </span>
      </div>

      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded bg-[#282828] flex items-center justify-center shrink-0 overflow-hidden">
          {artUrl ? (
            <img src={artUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <Disc3 className="w-5 h-5 text-[var(--text-secondary)]" />
          )}
        </div>
        <div className="min-w-0">
          <div
            className={`text-sm font-medium truncate ${
              isCurrent ? 'text-[var(--accent)]' : 'text-white'
            }`}
          >
            {track.title}
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate">{track.artist}</div>
        </div>
      </div>

      <div className="hidden sm:block text-xs text-[var(--text-secondary)] truncate">
        {track.album}
      </div>

      <div className="hidden sm:flex justify-end">
        <SourceBadge track={track} />
      </div>

      <div
        className="flex items-center justify-end gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${track.title} from playlist`}
          className="sm:opacity-0 sm:group-hover:opacity-100 p-1 text-[var(--text-secondary)] hover:text-rose-400"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        <span className="shrink-0 whitespace-nowrap font-mono-tabular text-xs text-[var(--text-secondary)] w-11 text-right">
          {track.sourceType === 'youtube' && track.durationSec === 0
            ? '--:--'
            : formatDuration(track.durationSec)}
        </span>
      </div>
    </div>
  );
};

export const PlaylistView: React.FC = () => {
  const activePlaylistId = useUiStore((s) => s.activePlaylistId);
  const goBack = useUiStore((s) => s.goBack);
  const navigate = useUiStore((s) => s.navigate);

  const playlists = useLibraryStore((s) => s.playlists);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const togglePinPlaylist = useLibraryStore((s) => s.togglePinPlaylist);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);
  const reorderPlaylistTracks = useLibraryStore((s) => s.reorderPlaylistTracks);

  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const shuffleMode = usePlayerStore((s) => s.shuffleMode);
  const applySmartRecommendations = usePlayerStore((s) => s.applySmartRecommendations);

  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState<PlaylistSort>('custom');
  const [editingHeader, setEditingHeader] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [downloadingBatch, setDownloadingBatch] = useState(false);
  const [smartBusy, setSmartBusy] = useState(false);
  const [resolveTrack, setResolveTrack] = useState<Track | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const current =
    playlists.find((p) => p.id === activePlaylistId) ??
    playlists[0] ?? {
      id: 'liked-songs',
      name: 'Liked Songs',
      description: '',
      gradient: 'from-[#450af5] to-[#c4efd9]',
      isSmart: true,
      isPinned: true,
      trackIds: [],
    };

  const trackIds = getPlaylistTrackIds(current.id);
  const rawTracks = useMemo(
    () => trackIds.map((id) => tracksById[id]).filter((t): t is Track => Boolean(t)),
    [trackIds, tracksById]
  );

  const displayedTracks = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? rawTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        )
      : rawTracks;

    if (sortBy === 'title') return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'artist') return [...filtered].sort((a, b) => a.artist.localeCompare(b.artist));
    if (sortBy === 'duration') return [...filtered].sort((a, b) => b.durationSec - a.durationSec);
    return filtered;
  }, [rawTracks, filterText, sortBy]);

  const totalSec = rawTracks.reduce((sum, t) => sum + t.durationSec, 0);
  const audiusToDownload = rawTracks.filter(
    (t) => (t.sourceType === 'audius' || t.sourceType === 'archive') && !t.isOfflineReady
  );
  const canDragReorder = !current.isSmart && sortBy === 'custom' && !filterText.trim();

  const handlePlayAll = () => {
    if (displayedTracks.length > 0) {
      void playbackRouter.playTracksList(displayedTracks, displayedTracks[0].id);
    }
  };

  const handleSmartShuffle = async () => {
    const sourceTracks = displayedTracks.length > 0 ? displayedTracks : rawTracks;
    if (sourceTracks.length === 0) return;
    setSmartBusy(true);
    try {
      await playbackRouter.playShuffledList(sourceTracks, true);

      // Offline Vault stays 100% offline & randomized over downloaded tracks
      if (current.id === 'pl:vault') {
        useToastStore
          .getState()
          .pushToast(`Shuffled ${sourceTracks.length} offline tracks`, 'success');
        return;
      }

      const recs = await fetchSmartShuffleRecommendations(sourceTracks, new Set(trackIds), 5);
      if (recs.length > 0) {
        applySmartRecommendations(recs.map((r) => r.id));
        useToastStore
          .getState()
          .pushToast(`Smart Shuffle added ${recs.length} matching tracks`, 'success');
      }
    } finally {
      setSmartBusy(false);
    }
  };

  const handleDownloadAllAudius = async () => {
    if (audiusToDownload.length === 0) return;
    setDownloadingBatch(true);
    let saved = 0;
    try {
      for (const track of audiusToDownload) {
        const ok = await downloadTrackForOffline(track);
        if (ok) saved++;
      }
      useToastStore
        .getState()
        .pushToast(`Saved ${saved}/${audiusToDownload.length} tracks offline`, 'success');
    } finally {
      setDownloadingBatch(false);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fromIdx = Number(String(active.id).split(':')[1]);
    const toIdx = Number(String(over.id).split(':')[1]);
    if (Number.isInteger(fromIdx) && Number.isInteger(toIdx)) {
      void reorderPlaylistTracks(current.id, fromIdx, toIdx);
    }
  };

  const handleSaveRename = async (e: React.FormEvent) => {
    e.preventDefault();
    await renamePlaylist(current.id, draftName, draftDesc);
    setEditingHeader(false);
    useToastStore.getState().pushToast('Playlist updated', 'success');
  };

  return (
    <div className="-m-4 sm:-m-6">
      {/* Classic Spotify Playlist Gradient Hero */}
      <div className="p-5 sm:p-8 bg-gradient-to-b from-[#450af5]/60 via-[#2a1559]/75 to-[#121212] flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6">
        <div className="w-full flex lg:hidden items-center justify-start -mb-2">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-white"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        </div>

        <PlaylistCoverMosaic
          playlistId={current.id}
          name={current.name}
          isSmart={current.isSmart}
          trackIds={trackIds}
          className="w-48 h-48 sm:w-56 sm:h-56 rounded-md shadow-[0_8px_40px_rgba(0,0,0,0.6)] shrink-0"
        />

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <span className="text-xs font-medium text-white">
            {current.isSmart ? 'Smart Playlist' : 'Playlist'}
          </span>

          {editingHeader && !current.isSmart ? (
            <form onSubmit={handleSaveRename} className="mt-2 space-y-2 max-w-md">
              <input
                type="text"
                required
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full px-3 py-1.5 rounded bg-black/40 text-xl font-extrabold text-white outline-none focus:ring-2 focus:ring-white"
              />
              <input
                type="text"
                value={draftDesc}
                onChange={(e) => setDraftDesc(e.target.value)}
                placeholder="Description..."
                className="w-full px-3 py-1.5 rounded bg-black/40 text-xs text-white outline-none"
              />
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-1 rounded-full bg-white text-black text-xs font-bold"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingHeader(false)}
                  className="px-3 py-1 rounded-full bg-black/40 text-xs text-white"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-center sm:justify-start gap-2 mt-1">
                <h1
                  onClick={() => {
                    if (!current.isSmart) {
                      setDraftName(current.name);
                      setDraftDesc(current.description);
                      setEditingHeader(true);
                    }
                  }}
                  className={`text-3xl sm:text-5xl font-extrabold tracking-tight text-white truncate ${
                    !current.isSmart ? 'cursor-pointer hover:underline' : ''
                  }`}
                >
                  {current.name}
                </h1>
                {!current.isSmart && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(current.name);
                      setDraftDesc(current.description);
                      setEditingHeader(true);
                    }}
                    aria-label="Rename playlist"
                    className="p-1.5 text-white/70 hover:text-white"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
              {current.description && (
                <p className="text-xs text-white/75 mt-1.5 line-clamp-2">{current.description}</p>
              )}
            </>
          )}

          <div className="flex items-center justify-center sm:justify-start gap-2 text-xs text-white/90 mt-3">
            <span className="font-bold">SonicVault</span>
            <span className="text-[var(--text-secondary)]">•</span>
            <span className="text-[var(--text-secondary)] font-mono-tabular">
              {rawTracks.length} {rawTracks.length === 1 ? 'song' : 'songs'}
              {totalSec > 0 ? `, ${formatDuration(totalSec)}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Action Strip + Filters + Tracks */}
      <div className="px-4 sm:px-6 pb-8 pt-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={handlePlayAll}
              disabled={displayedTracks.length === 0}
              aria-label="Play playlist"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center shadow-xl hover:scale-105 transition-transform disabled:opacity-40"
            >
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </button>

            <button
              type="button"
              disabled={rawTracks.length === 0 || smartBusy}
              onClick={() => void handleSmartShuffle()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold transition-colors ${
                shuffleMode === 'smart'
                  ? 'bg-[var(--accent)] text-black'
                  : 'bg-[#242424] hover:bg-[#333] text-white'
              } disabled:opacity-40`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{smartBusy ? 'Mixing...' : 'Smart Shuffle'}</span>
            </button>

            {audiusToDownload.length > 0 && (
              <button
                type="button"
                disabled={downloadingBatch}
                onClick={() => void handleDownloadAllAudius()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#242424] hover:bg-[#333] text-xs font-bold text-white"
              >
                <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>
                  {downloadingBatch
                    ? 'Saving...'
                    : `Save All (${audiusToDownload.length})`}
                </span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="More playlist options"
                className="p-2 text-[var(--text-secondary)] hover:text-white transition-colors"
              >
                <MoreHorizontal className="w-6 h-6" />
              </button>

              {menuOpen && (
                <div className="absolute left-0 mt-1 w-48 py-1 rounded-lg bg-[#282828] border border-white/15 shadow-2xl z-30 text-xs font-medium text-white">
                  <button
                    type="button"
                    onClick={() => {
                      void togglePinPlaylist(current.id);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-white/10 text-left"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{current.isPinned ? 'Unpin from Library' : 'Pin to Library'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void createPlaylist(`${current.name} (Copy)`, current.description, [...trackIds]);
                      setMenuOpen(false);
                      useToastStore.getState().pushToast('Duplicated playlist', 'success');
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-white/10 text-left"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate Playlist</span>
                  </button>
                  {!current.isSmart && (
                    <button
                      type="button"
                      onClick={() => {
                        void deletePlaylist(current.id);
                        setMenuOpen(false);
                        navigate('home');
                      }}
                      className="w-full px-3.5 py-2 flex items-center gap-2 hover:bg-rose-500/20 text-rose-300 text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Playlist</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Find in playlist..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-[#242424] text-xs text-white placeholder:text-[var(--text-secondary)] outline-none w-full sm:w-44"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PlaylistSort)}
              aria-label="Sort playlist tracks"
              className="px-3 py-1.5 rounded-full bg-[#242424] text-xs font-medium text-white outline-none cursor-pointer"
            >
              <option value="custom">Custom Order</option>
              <option value="title">Title</option>
              <option value="artist">Artist</option>
              <option value="duration">Duration</option>
            </select>
          </div>
        </div>

        {displayedTracks.length > 0 ? (
          canDragReorder ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={displayedTracks.map((_, idx) => `pl:${idx}`)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-0.5">
                  {displayedTracks.map((track, idx) => (
                    <SortablePlaylistRow
                      key={`${track.id}:${idx}`}
                      sortableId={`pl:${idx}`}
                      track={track}
                      index={idx}
                      isCurrent={currentTrackId === track.id}
                      onPlay={() => void playbackRouter.playTracksList(displayedTracks, track.id)}
                      onRemove={() => void removeTrackFromPlaylist(current.id, idx)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <VirtualizedTrackTable
              tracks={displayedTracks}
              onResolveFull={(t) => setResolveTrack(t)}
              onRemoveFromPlaylistAt={
                !current.isSmart
                  ? (idx) => void removeTrackFromPlaylist(current.id, idx)
                  : undefined
              }
            />
          )
        ) : (
          <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
            No songs in <span className="text-white font-semibold">{current.name}</span> yet.
            Import local audio in Offline Vault or add tracks from Search &amp; Charts.
          </div>
        )}
      </div>

      <ResolveFullTrackModal track={resolveTrack} onClose={() => setResolveTrack(null)} />
    </div>
  );
};
