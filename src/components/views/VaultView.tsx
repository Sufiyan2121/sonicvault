import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  FolderPlus,
  HardDriveDownload,
  ListPlus,
  Music,
  Play,
  Search,
  ShieldCheck,
  Shuffle,
  Trash2,
  UploadCloud,
  Youtube,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { formatBytes } from '../../db/storageQuota';
import { useImportStore } from '../../stores/useImportStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Track } from '../../types/music';
import { LOSSLESS_FORMATS } from '../../utils/fileHash';
import { SonicArtwork } from '../common/SonicArtwork';
import { MobileHeader } from '../layout/MobileHeader';
import { AddYoutubeModal } from '../library/AddYoutubeModal';
import { MetadataEditorModal } from '../library/MetadataEditorModal';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

type VaultFilter = 'all' | 'local' | 'downloaded' | 'lossless';
type VaultSort = 'recent' | 'title' | 'artist' | 'plays';

export const VaultView: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const runImport = useImportStore((s) => s.runImport);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const playlists = useLibraryStore((s) => s.playlists);
  const selectedTrackIds = useLibraryStore((s) => s.selectedTrackIds);
  const clearTrackSelection = useLibraryStore((s) => s.clearTrackSelection);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);

  const shuffleMode = usePlayerStore((s) => s.shuffleMode);
  const quota = useSettingsStore((s) => s.quota);
  const enablePersistentStorage = useSettingsStore((s) => s.enablePersistentStorage);

  const [filter, setFilter] = useState<VaultFilter>('all');
  const [sortBy, setSortBy] = useState<VaultSort>('recent');
  const [search, setSearch] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [ytModalOpen, setYtModalOpen] = useState(false);

  const allOfflineTracks = useMemo(
    () =>
      trackOrder
        .map((id) => tracksById[id])
        .filter((t): t is Track => Boolean(t) && t.isOfflineReady),
    [trackOrder, tracksById]
  );

  const losslessCount = useMemo(
    () =>
      allOfflineTracks.filter((t) => LOSSLESS_FORMATS.has((t.fileFormat || '').toUpperCase()))
        .length,
    [allOfflineTracks]
  );

  const offlineTracks = useMemo(() => {
    const filtered = allOfflineTracks.filter((t) => {
      if (filter === 'local' && t.sourceType !== 'local') return false;
      if (filter === 'downloaded' && t.sourceType === 'local') return false;
      if (filter === 'lossless' && !LOSSLESS_FORMATS.has((t.fileFormat || '').toUpperCase())) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'artist') return a.artist.localeCompare(b.artist);
      if (sortBy === 'plays') return b.playCount - a.playCount;
      return b.dateAdded - a.dateAdded;
    });
  }, [allOfflineTracks, filter, sortBy, search]);

  const customPlaylists = playlists.filter((p) => !p.isSmart);

  const handleBulkDelete = async () => {
    for (const id of selectedTrackIds) {
      await deleteTrack(id);
    }
    clearTrackSelection();
    setSelectMode(false);
  };

  const handleBulkAddToPlaylist = async (playlistId: string) => {
    if (!playlistId) return;
    if (playlistId === '__new__') {
      await createPlaylist(
        `Vault Mix (${selectedTrackIds.length})`,
        'Created from Offline Vault',
        [...selectedTrackIds]
      );
    } else {
      for (const id of selectedTrackIds) {
        await addTrackToPlaylist(playlistId, id);
      }
    }
    clearTrackSelection();
    setSelectMode(false);
  };

  const handlePlayVault = () => {
    if (offlineTracks.length === 0) return;
    void playbackRouter.playQueueSelection(
      offlineTracks.map((t) => t.id),
      offlineTracks[0].id
    );
  };

  const handleShuffleVault = () => {
    if (offlineTracks.length === 0) return;
    void playbackRouter.playShuffledList(offlineTracks, false);
  };

  return (
    <div className="-m-4 sm:-m-6">
      {/* Spotify-Style Emerald Vault Hero Banner */}
      <div className="p-4 sm:p-8 bg-gradient-to-b from-[#0f4c3a]/85 via-[#122620] to-[#121212] space-y-5">
        <MobileHeader title="Offline Vault" />

        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-5">
          <SonicArtwork
            variant="vault"
            label="Offline Vault"
            sublabel="ZERO INTERNET"
            size="lg"
            className="w-36 h-36 sm:w-48 sm:h-48 rounded-lg shadow-[0_12px_40px_rgba(0,0,0,0.6)] shrink-0"
          />

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/35 text-[10px] font-bold uppercase tracking-widest text-[var(--accent)]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{quota.isPersisted ? 'Protected Offline Storage' : 'Offline Ready Vault'}</span>
            </div>

            <h1 className="hidden lg:block text-4xl xl:text-5xl font-extrabold tracking-tight text-white mt-2">
              Offline Vault
            </h1>

            <p className="text-xs text-white/80 mt-1.5 max-w-xl">
              Your private, ad-free audio vault stored directly in your browser. Works on airplanes, subways, and zero signal.
            </p>

            {/* Live KPI Badges */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3 text-xs font-mono-tabular">
              <span className="px-2.5 py-1 rounded bg-black/30 text-white">
                {allOfflineTracks.length} {allOfflineTracks.length === 1 ? 'track' : 'tracks'}
              </span>
              <span className="px-2.5 py-1 rounded bg-black/30 text-white">
                {losslessCount} lossless
              </span>
              <span className="px-2.5 py-1 rounded bg-black/30 text-[var(--accent)]">
                {formatBytes(quota.audioBytes)} audio
              </span>
              {!quota.isPersisted && (
                <button
                  type="button"
                  onClick={() => void enablePersistentStorage()}
                  className="px-2.5 py-1 rounded bg-white/15 hover:bg-white/25 text-white font-sans font-semibold transition-colors"
                >
                  Lock Storage
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Strip (Play Vault + Import Buttons) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePlayVault}
              disabled={offlineTracks.length === 0}
              aria-label="Play Offline Vault"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center shadow-xl hover:scale-105 transition-transform disabled:opacity-40"
            >
              <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-current ml-0.5" />
            </button>

            <button
              type="button"
              onClick={handleShuffleVault}
              disabled={offlineTracks.length === 0}
              aria-label="Shuffle Vault"
              className={`p-2 transition-colors disabled:opacity-40 ${
                shuffleMode !== 'off'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              <Shuffle className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-black text-xs font-bold hover:scale-105 transition-transform"
            >
              <UploadCloud className="w-4 h-4" />
              <span>Import Files</span>
            </button>

            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold text-white transition-colors"
            >
              <FolderPlus className="w-4 h-4" />
              <span>Import Folder</span>
            </button>

            <button
              type="button"
              onClick={() => setYtModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-bold text-rose-200 transition-colors"
            >
              <Youtube className="w-4 h-4 text-rose-400" />
              <span>YouTube to MP3</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hidden Pickers */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.m4a,.aac,.flac,.wav,.ogg,.opus,.webm"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void runImport(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void runImport(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Body: Filters, Search, Sort & Track List */}
      <div className="p-4 sm:p-6 pt-3 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                ['all', 'All'],
                ['local', 'Local Imports'],
                ['downloaded', 'Downloaded'],
                ['lossless', 'Lossless'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                  filter === id
                    ? 'bg-[var(--accent)] lg:bg-white text-black font-bold'
                    : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter vault..."
                className="pl-8 pr-3 py-1.5 rounded-full bg-[#242424] text-xs text-white placeholder:text-[var(--text-secondary)] outline-none focus:ring-1 focus:ring-white w-full sm:w-44"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as VaultSort)}
              aria-label="Sort vault tracks"
              className="px-3 py-1.5 rounded-full bg-[#242424] text-xs font-medium text-white outline-none cursor-pointer"
            >
              <option value="recent">Recently Added</option>
              <option value="title">Title A–Z</option>
              <option value="artist">Artist A–Z</option>
              <option value="plays">Most Played</option>
            </select>

            <button
              type="button"
              onClick={() => {
                if (selectMode) clearTrackSelection();
                setSelectMode((s) => !s);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                selectMode
                  ? 'bg-[var(--accent)] text-black font-bold'
                  : 'bg-[#242424] text-[var(--text-secondary)] hover:text-white'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Select</span>
            </button>
          </div>
        </div>

        {/* Bulk Selection Bar */}
        {selectMode && selectedTrackIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#242424] border border-white/10">
            <span className="text-xs font-bold text-white">
              {selectedTrackIds.length} track{selectedTrackIds.length === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5">
                <ListPlus className="w-4 h-4 text-[var(--accent)]" />
                <select
                  defaultValue=""
                  onChange={(e) => {
                    void handleBulkAddToPlaylist(e.target.value);
                    e.target.value = '';
                  }}
                  aria-label="Add selected tracks to playlist"
                  className="px-3 py-1.5 rounded-full bg-[#181818] text-xs font-semibold text-white outline-none cursor-pointer"
                >
                  <option value="" disabled>
                    Add to Playlist...
                  </option>
                  <option value="__new__">+ New Playlist from Selection</option>
                  {customPlaylists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </div>
        )}

        {/* Track List or Atmospheric Empty State */}
        {offlineTracks.length > 0 ? (
          <VirtualizedTrackTable
            tracks={offlineTracks}
            selectable={selectMode}
            onEditTrack={(track) => setEditingTrack(track)}
            onDeleteTrack={(track) => void deleteTrack(track.id)}
          />
        ) : (
          <div className="rounded-xl p-8 sm:p-12 bg-[var(--bg-card)] border border-dashed border-white/15 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
              <HardDriveDownload className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-extrabold text-white">
              {search.trim() || filter !== 'all'
                ? 'No matching tracks in Offline Vault'
                : 'Build Your Zero-Internet Library'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mt-1.5 leading-relaxed">
              Tap <strong>Import Files</strong> or drop a music folder here. SonicVault extracts album art &amp; tags in the background and skips duplicates automatically.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 mt-5">
              {['MP3', 'FLAC', 'M4A', 'WAV', 'OGG', 'OPUS'].map((fmt) => (
                <span
                  key={fmt}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#242424] text-[11px] font-mono-tabular text-[var(--text-secondary)]"
                >
                  <Music className="w-3 h-3 text-[var(--accent)]" />
                  {fmt}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <MetadataEditorModal track={editingTrack} onClose={() => setEditingTrack(null)} />
      <AddYoutubeModal open={ytModalOpen} onClose={() => setYtModalOpen(false)} />
    </div>
  );
};
