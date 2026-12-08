import React from 'react';
import { ChevronLeft, Heart, ListMusic, MoreHorizontal, Play, Shuffle } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import { formatDuration } from '../../utils/formatTime';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

export const PlaylistView: React.FC = () => {
  const activePlaylistId = useUiStore((s) => s.activePlaylistId);
  const goBack = useUiStore((s) => s.goBack);
  const playlists = useLibraryStore((s) => s.playlists);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);
  const setQueueAndSelect = usePlayerStore((s) => s.setQueueAndSelect);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);

  const current =
    playlists.find((p) => p.id === activePlaylistId) ??
    playlists[0] ?? {
      id: 'liked-songs',
      name: 'Liked Songs',
      description: '',
      gradient: 'from-[#450af5] to-[#c4efd9]',
      isSmart: true,
    };

  const trackIds = getPlaylistTrackIds(current.id);
  const tracks = trackIds.map((id) => tracksById[id]).filter((t): t is Track => Boolean(t));
  const totalSec = tracks.reduce((sum, t) => sum + t.durationSec, 0);

  const handlePlayAll = () => {
    if (trackIds.length > 0) {
      setQueueAndSelect(trackIds, trackIds[0]);
    }
  };

  return (
    <div className="-m-4 sm:-m-6">
      {/* Classic Spotify Playlist Gradient Hero */}
      <div className="p-5 sm:p-8 bg-gradient-to-b from-[#450af5]/70 via-[#2a1559] to-[#121212] flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6">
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

        <div
          className={`w-48 h-48 sm:w-56 sm:h-56 rounded-md bg-gradient-to-br ${
            current.gradient ?? 'from-[#450af5] to-[#c4efd9]'
          } shadow-[0_8px_40px_rgba(0,0,0,0.6)] flex items-center justify-center shrink-0 text-white`}
        >
          {current.id === 'liked-songs' ? (
            <Heart className="w-16 h-16 fill-white" />
          ) : (
            <ListMusic className="w-16 h-16" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <span className="text-xs font-medium text-white">
            {current.isSmart ? 'Smart Playlist' : 'Playlist'}
          </span>
          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-white mt-1 truncate">
            {current.name}
          </h1>
          <div className="flex items-center gap-2 text-xs text-white/90 mt-3">
            <span className="font-bold">SonicVault</span>
            <span className="text-[var(--text-secondary)]">•</span>
            <span className="text-[var(--text-secondary)] font-mono-tabular">
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
              {totalSec > 0 ? `, ${formatDuration(totalSec)}` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Spotify Action Strip + Virtualized Track Table */}
      <div className="px-6 pb-8 pt-4 space-y-4">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={handlePlayAll}
            disabled={tracks.length === 0}
            aria-label="Play playlist"
            className="w-14 h-14 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center shadow-xl hover:scale-105 transition-transform disabled:opacity-40"
          >
            <Play className="w-6 h-6 fill-current ml-0.5" />
          </button>

          <button
            type="button"
            onClick={() => toggleShuffle()}
            aria-label="Shuffle"
            className="p-2 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <Shuffle className="w-6 h-6" />
          </button>

          <button
            type="button"
            aria-label="More playlist options"
            className="p-2 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <MoreHorizontal className="w-6 h-6" />
          </button>
        </div>

        {tracks.length > 0 ? (
          <VirtualizedTrackTable tracks={tracks} />
        ) : (
          <div className="py-10 text-center text-xs text-[var(--text-secondary)]">
            No songs in <span className="text-white font-semibold">{current.name}</span> yet.
            Import local audio in Offline Vault or click the checkmark on any track to add it here.
          </div>
        )}
      </div>
    </div>
  );
};
