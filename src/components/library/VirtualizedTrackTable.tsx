import React, { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  CheckCircle2,
  Clock,
  Copy,
  Disc3,
  Download,
  Heart,
  Link2,
  ListPlus,
  Loader2,
  MoreVertical,
  Pencil,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { downloadTrackForOffline } from '../../services/offlineDownloadService';
import { copyYouTubeTrackLink } from '../../services/youtubeService';
import { useConverterStore } from '../../stores/useConverterStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';
import type { Track } from '../../types/music';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { formatDuration } from '../../utils/formatTime';
import { TrackContextMenu } from './ContextMenu';
import { SourceBadge } from './SourceBadge';

interface TrackRowProps {
  track: Track;
  index: number;
  isCurrent: boolean;
  isSelected: boolean;
  selectable?: boolean;
  onPlay: () => void;
  onQueue: () => void;
  onToggleLike: () => void;
  onOpenMenu: (x: number, y: number) => void;
  onEdit?: (track: Track) => void;
  onDelete?: (track: Track) => void;
  onResolveFull?: (track: Track) => void;
  onToggleSelect?: (trackId: string) => void;
}

const OfflineSavedBadgeButton: React.FC<{ title: string }> = ({ title }) => (
  <button
    type="button"
    onClick={() =>
      useToastStore
        .getState()
        .pushToast(`"${title}" is saved in Offline Vault (use ⋮ menu to remove)`, 'info')
    }
    title="Saved in Offline Vault"
    aria-label={`${title} is saved in Offline Vault`}
    className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--accent)] hover:bg-white/10 transition-colors"
  >
    <CheckCircle2 className="w-3.5 h-3.5" />
  </button>
);

const YouTubeOfflineButton: React.FC<{ track: Track }> = ({ track }) => {
  const job = useConverterStore((s) => s.jobsByVideoId[track.sourceId]);
  const startConversion = useConverterStore((s) => s.startConversion);
  const cancelConversion = useConverterStore((s) => s.cancelConversion);
  const isConverting = Boolean(job && job.stage !== 'error' && job.stage !== 'ready');

  if (isConverting) {
    return (
      <button
        type="button"
        onClick={() => cancelConversion(track.sourceId)}
        title={`Converting (${job?.progress ?? 0}%) — Click to cancel`}
        aria-label={`Cancel MP3 conversion for ${track.title}`}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full shrink-0 whitespace-nowrap bg-white/10 text-[10px] font-mono-tabular text-[var(--accent)]"
      >
        <Loader2 className="w-3 h-3 animate-spin" />
        <span>{job?.progress ?? 0}%</span>
      </button>
    );
  }

  if (track.isOfflineReady) {
    return <OfflineSavedBadgeButton title={track.title} />;
  }

  return (
    <button
      type="button"
      onClick={() => void startConversion(track.sourceId)}
      title="Convert & Save MP3 Offline"
      aria-label={`Convert and save ${track.title} as MP3`}
      className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 transition-all sm:opacity-0 sm:group-hover:opacity-100 text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
    >
      <Download className="w-3.5 h-3.5" />
    </button>
  );
};

const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  isCurrent,
  isSelected,
  selectable,
  onPlay,
  onQueue,
  onToggleLike,
  onOpenMenu,
  onEdit,
  onDelete,
  onResolveFull,
  onToggleSelect,
}) => {
  const artUrl = useTrackArtworkUrl(track.id, track.artworkUrl);

  return (
    <div
      onClick={() => {
        if (selectable) {
          onToggleSelect?.(track.id);
        } else {
          onPlay();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu(e.clientX, e.clientY);
      }}
      className={`group grid items-center gap-3 px-2 sm:px-3 h-16 sm:h-14 rounded-md transition-colors cursor-pointer ${
        selectable
          ? 'grid-cols-[24px_minmax(0,1fr)_auto] sm:grid-cols-[24px_32px_minmax(0,1fr)_84px_240px] md:grid-cols-[24px_32px_minmax(0,1.7fr)_minmax(0,0.85fr)_84px_252px]'
          : 'grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[32px_minmax(0,1fr)_84px_240px] md:grid-cols-[32px_minmax(0,1.7fr)_minmax(0,0.85fr)_84px_252px]'
      } ${isSelected ? 'bg-[#2a2a2a]' : 'hover:bg-white/10 active:bg-white/15'}`}
    >
      {selectable && (
        <input
          type="checkbox"
          checked={isSelected}
          onClick={(e) => e.stopPropagation()}
          onChange={() => onToggleSelect?.(track.id)}
          aria-label={`Select ${track.title}`}
          className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
        />
      )}

      {/* # / Hover Play (Desktop) */}
      <div className="hidden sm:flex items-center justify-center">
        <span
          className={`font-mono-tabular text-xs group-hover:hidden ${
            isCurrent ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-secondary)]'
          }`}
        >
          {index + 1}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          aria-label={`Play ${track.title}`}
          className="hidden group-hover:flex items-center justify-center text-white"
        >
          <Play className="w-4 h-4 fill-current" />
        </button>
      </div>

      {/* Cover + Title + Artist */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-12 h-12 sm:w-10 sm:h-10 rounded bg-[#282828] flex items-center justify-center shrink-0 overflow-hidden">
          {artUrl ? (
            <img src={artUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <Disc3 className="w-5 h-5 text-[var(--text-secondary)]" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`text-sm font-medium truncate ${
                isCurrent ? 'text-[var(--accent)]' : 'text-white'
              }`}
            >
              {track.title}
            </span>
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate">
            {track.artist}
            {track.fileFormat ? ` • ${track.fileFormat}` : ''}
          </div>
        </div>
      </div>

      {/* Album (Tablet Landscape / Desktop) */}
      <div className="hidden md:block text-xs text-[var(--text-secondary)] truncate">
        {track.album}
      </div>

      {/* Source Badge (Desktop) */}
      <div className="hidden sm:flex items-center justify-end min-w-0">
        <SourceBadge track={track} />
      </div>

      {/* Actions + Duration */}
      <div
        className="flex items-center justify-end gap-0.5 sm:gap-1 min-w-0"
        onClick={(e) => e.stopPropagation()}
      >
        {(track.sourceType === 'audius' || track.sourceType === 'archive') &&
          (track.isOfflineReady ? (
            <OfflineSavedBadgeButton title={track.title} />
          ) : (
            <button
              type="button"
              onClick={() => void downloadTrackForOffline(track)}
              title="Save for Offline"
              aria-label="Save for Offline"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 transition-all sm:opacity-0 sm:group-hover:opacity-100 text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          ))}

        {track.sourceType === 'youtube' && (
          <YouTubeOfflineButton track={track} />
        )}

        {track.sourceType === 'itunes_preview' && onResolveFull && (
          <button
            type="button"
            onClick={() => onResolveFull(track)}
            title="Find Full Version"
            aria-label={`Find full version of ${track.title}`}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--accent)] hover:text-white hover:bg-white/10 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
        )}

        {track.sourceType === 'youtube' && (
          <button
            type="button"
            onClick={() => void copyYouTubeTrackLink(track)}
            title="Copy YouTube link"
            aria-label={`Copy YouTube link for ${track.title}`}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-white hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100 transition-all"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        )}

        {track.sourceType !== 'itunes_preview' && onResolveFull && (
          <button
            type="button"
            onClick={() => onResolveFull(track)}
            title="Switch / Link YouTube & Audius Streams"
            aria-label={`Link streams for ${track.title}`}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-[var(--accent)] hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100 transition-all"
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLike}
          aria-label={track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
          className={`w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 hover:bg-white/10 transition-all ${
            track.isLiked
              ? 'text-[var(--accent)] opacity-100'
              : 'text-[var(--text-secondary)] hover:text-white sm:opacity-0 sm:group-hover:opacity-100'
          }`}
        >
          <Heart className={`w-4 h-4 ${track.isLiked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={onQueue}
          title="Add to queue"
          aria-label={`Add ${track.title} to queue`}
          className="hidden sm:inline-flex items-center justify-center shrink-0 w-7 h-7 rounded-full sm:opacity-0 sm:group-hover:opacity-100 text-[var(--text-secondary)] hover:text-white hover:bg-white/10 transition-all"
        >
          <ListPlus className="w-3.5 h-3.5" />
        </button>

        {onEdit && track.sourceType === 'local' && (
          <button
            type="button"
            onClick={() => onEdit(track)}
            aria-label={`Edit ${track.title}`}
            className="hidden sm:inline-flex items-center justify-center shrink-0 w-7 h-7 rounded-full sm:opacity-0 sm:group-hover:opacity-100 text-[var(--text-secondary)] hover:text-white hover:bg-white/10 transition-all"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(track)}
            aria-label={`Delete ${track.title}`}
            className="hidden sm:inline-flex items-center justify-center shrink-0 w-7 h-7 rounded-full sm:opacity-0 sm:group-hover:opacity-100 text-[var(--text-secondary)] hover:text-rose-400 hover:bg-white/10 transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            onOpenMenu(rect.left, rect.bottom + 4);
          }}
          aria-label={`More options for ${track.title}`}
          className="w-7 h-7 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:text-white hover:bg-white/10 sm:opacity-0 sm:group-hover:opacity-100 transition-all"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        <span className="hidden sm:inline-block shrink-0 whitespace-nowrap font-mono-tabular text-xs text-[var(--text-secondary)] w-11 text-right">
          {track.sourceType === 'youtube' && track.durationSec === 0
            ? '--:--'
            : formatDuration(track.durationSec)}
        </span>
      </div>
    </div>
  );
};

interface VirtualizedTrackTableProps {
  tracks: Track[];
  selectable?: boolean;
  onPlayTrack?: (track: Track) => void;
  onEditTrack?: (track: Track) => void;
  onDeleteTrack?: (track: Track) => void;
  onResolveFull?: (track: Track) => void;
  onRemoveFromPlaylistAt?: (index: number) => void;
}

export const VirtualizedTrackTable: React.FC<VirtualizedTrackTableProps> = ({
  tracks,
  selectable = false,
  onPlayTrack,
  onEditTrack,
  onDeleteTrack,
  onResolveFull,
  onRemoveFromPlaylistAt,
}) => {
  const parentRef = useRef<HTMLDivElement>(null);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const selectedTrackIds = useLibraryStore((s) => s.selectedTrackIds);
  const toggleTrackSelection = useLibraryStore((s) => s.toggleTrackSelection);
  const upsertTracks = useLibraryStore((s) => s.upsertTracks);
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);

  const [menuState, setMenuState] = useState<{
    track: Track;
    index: number;
    pos: { x: number; y: number };
  } | null>(null);

  const rowVirtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (typeof window !== 'undefined' && window.innerWidth < 640 ? 64 : 56),
    overscan: 10,
  });

  const handleQueue = async (track: Track) => {
    if (!useLibraryStore.getState().tracksById[track.id]) {
      await upsertTracks([track]);
    }
    addToQueue(track.id);
    useToastStore.getState().pushToast(`Added "${track.title}" to queue`, 'info', 2200);
  };

  const handleToggleLike = async (track: Track) => {
    if (!useLibraryStore.getState().tracksById[track.id]) {
      await upsertTracks([track]);
    }
    await toggleLikeTrack(track.id);
  };

  return (
    <div className="flex flex-col">
      {/* Desktop Table Header */}
      <div
        className={`hidden sm:grid items-center gap-3 px-3 py-2 border-b border-white/10 text-xs font-medium text-[var(--text-secondary)] ${
          selectable
            ? 'grid-cols-[24px_32px_minmax(0,1fr)_84px_240px] md:grid-cols-[24px_32px_minmax(0,1.7fr)_minmax(0,0.85fr)_84px_252px]'
            : 'grid-cols-[32px_minmax(0,1fr)_84px_240px] md:grid-cols-[32px_minmax(0,1.7fr)_minmax(0,0.85fr)_84px_252px]'
        }`}
      >
        {selectable && <span />}
        <span className="text-center">#</span>
        <span>Title</span>
        <span className="hidden md:block">Album</span>
        <span className="text-right">Source</span>
        <span className="flex justify-end">
          <span className="w-11 flex justify-end">
            <Clock className="w-4 h-4" />
          </span>
        </span>
      </div>

      {/* Virtualized Viewport */}
      <div ref={parentRef} className="max-h-[540px] overflow-y-auto pt-1">
        <div style={{ height: `${rowVirtualizer.getTotalSize()}px`, position: 'relative' }}>
          {rowVirtualizer.getVirtualItems().map((virtualRow) => {
            const track = tracks[virtualRow.index];
            return (
              <div
                key={`${track.id}:${virtualRow.index}`}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
              >
                <TrackRow
                  track={track}
                  index={virtualRow.index}
                  isCurrent={currentTrackId === track.id}
                  isSelected={selectedTrackIds.includes(track.id)}
                  selectable={selectable}
                  onPlay={() =>
                    onPlayTrack
                      ? onPlayTrack(track)
                      : void playbackRouter.playTracksList(tracks, track.id)
                  }
                  onQueue={() => void handleQueue(track)}
                  onToggleLike={() => void handleToggleLike(track)}
                  onOpenMenu={(x, y) =>
                    setMenuState({ track, index: virtualRow.index, pos: { x, y } })
                  }
                  onEdit={onEditTrack}
                  onDelete={onDeleteTrack}
                  onResolveFull={onResolveFull}
                  onToggleSelect={toggleTrackSelection}
                />
              </div>
            );
          })}
        </div>
      </div>

      <TrackContextMenu
        track={menuState?.track ?? null}
        position={menuState?.pos ?? null}
        onClose={() => setMenuState(null)}
        onEdit={onEditTrack}
        onResolveFull={onResolveFull}
        onRemoveFromPlaylist={
          onRemoveFromPlaylistAt && menuState
            ? () => onRemoveFromPlaylistAt(menuState.index)
            : undefined
        }
      />
    </div>
  );
};
