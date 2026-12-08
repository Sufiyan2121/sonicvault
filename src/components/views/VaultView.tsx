import React, { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  FolderPlus,
  HardDriveDownload,
  ListPlus,
  Music,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { formatBytes } from '../../db/storageQuota';
import { useImportStore } from '../../stores/useImportStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Track } from '../../types/music';
import { LOSSLESS_FORMATS } from '../../utils/fileHash';
import { MetadataEditorModal } from '../library/MetadataEditorModal';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';
import { MobileHeader } from '../layout/MobileHeader';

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
  const quota = useSettingsStore((s) => s.quota);

  const [filter, setFilter] = useState<VaultFilter>('all');
  const [sortBy, setSortBy] = useState<VaultSort>('recent');
  const [search, setSearch] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);

  const offlineTracks = useMemo(() => {
    const all = trackOrder
      .map((id) => tracksById[id])
      .filter((t): t is Track => Boolean(t) && t.isOfflineReady);

    const filtered = all.filter((t) => {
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
  }, [trackOrder, tracksById, filter, sortBy, search]);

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
      await createPlaylist(`Vault Mix (${selectedTrackIds.length})`, 'Created from Offline Vault', [...selectedTrackIds]);
    } else {
      for (const id of selectedTrackIds) {
        await addTrackToPlaylist(playlistId, id);
      }
    }
    clearTrackSelection();
    setSelectMode(false);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <MobileHeader title="Offline Vault" />

      {/* Header + Import Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="hidden lg:block text-2xl font-extrabold tracking-tight text-white">
              Offline Vault
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#242424] text-[11px] font-mono-tabular text-[var(--accent)]">
              {offlineTracks.length} track{offlineTracks.length === 1 ? '' : 's'} •{' '}
              {formatBytes(quota.audioBytes)}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Import local MP3, FLAC, M4A, or WAV files for 100% offline playback.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold transition-transform hover:scale-105"
          >
            <UploadCloud className="w-4 h-4" />
            <span>Import Files</span>
          </button>

          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#242424] hover:bg-[#2a2a2a] text-xs font-bold text-white transition-colors"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Import Folder</span>
          </button>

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
        </div>
      </div>

      {/* Filters, Search & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All'],
              ['local', 'Local Imports'],
              ['downloaded', 'Downloaded Open'],
              ['lossless', 'Lossless'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                filter === id
                  ? 'bg-white text-black'
                  : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter vault..."
              className="pl-8 pr-3 py-1.5 rounded-full bg-[#242424] text-xs text-white placeholder:text-[var(--text-secondary)] outline-none focus:ring-1 focus:ring-white w-44"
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

      {/* Track List or Empty Dropzone */}
      {offlineTracks.length > 0 ? (
        <VirtualizedTrackTable
          tracks={offlineTracks}
          selectable={selectMode}
          onEditTrack={(track) => setEditingTrack(track)}
          onDeleteTrack={(track) => void deleteTrack(track.id)}
        />
      ) : (
        <div className="rounded-lg p-12 bg-[var(--bg-card)] border border-dashed border-white/20 flex flex-col items-center justify-center text-center">
          <div className="w-14 h-14 rounded-full bg-[#242424] text-[var(--accent)] flex items-center justify-center mb-4">
            <HardDriveDownload className="w-7 h-7" />
          </div>
          <h2 className="text-base font-bold text-white">
            {search.trim() || filter !== 'all'
              ? 'No matching tracks in Offline Vault'
              : 'Drop Your Music Files Here'}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mt-1.5">
            A background Web Worker extracts ID3/Vorbis tags &amp; album covers, skips duplicates, and plays 100% offline.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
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

      <MetadataEditorModal track={editingTrack} onClose={() => setEditingTrack(null)} />
    </div>
  );
};
