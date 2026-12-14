import React, { useEffect } from 'react';
import {
  Copy,
  Download,
  ExternalLink,
  Heart,
  Link2,
  ListEnd,
  ListMusic,
  ListPlus,
  Mic2,
  Pencil,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import {
  downloadTrackForOffline,
  removeOfflineTrackCopy,
} from '../../services/offlineDownloadService';
import { copyYouTubeTrackLink, getYouTubeWatchUrl } from '../../services/youtubeService';
import { useConverterStore } from '../../stores/useConverterStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';

interface TrackContextMenuProps {
  track: Track | null;
  position: { x: number; y: number } | null;
  onClose: () => void;
  onEdit?: (track: Track) => void;
  onResolveFull?: (track: Track) => void;
  onRemoveFromPlaylist?: () => void;
}

export const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
  track,
  position,
  onClose,
  onEdit,
  onResolveFull,
  onRemoveFromPlaylist,
}) => {
  const playlists = useLibraryStore((s) => s.playlists);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const upsertTracks = useLibraryStore((s) => s.upsertTracks);
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);
  const deleteTrack = useLibraryStore((s) => s.deleteTrack);
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const setActiveRightTab = useUiStore((s) => s.setActiveRightTab);

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track || !position) return null;

  const customPlaylists = playlists.filter((p) => !p.isSmart);

  const ensureStored = async () => {
    if (!useLibraryStore.getState().tracksById[track.id]) {
      await upsertTracks([track]);
    }
  };

  const left = Math.min(
    position.x,
    typeof window !== 'undefined' ? window.innerWidth - 240 : position.x
  );
  const top = Math.min(
    position.y,
    typeof window !== 'undefined' ? window.innerHeight - 360 : position.y
  );

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        role="menu"
        style={{ left: `${Math.max(8, left)}px`, top: `${Math.max(8, top)}px` }}
        onClick={(e) => e.stopPropagation()}
        className="fixed w-56 py-1.5 rounded-lg bg-[#282828] border border-white/15 shadow-2xl text-xs font-medium text-white"
      >
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void playbackRouter.playTracksList([track], track.id);
            onClose();
          }}
          className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
        >
          <Play className="w-4 h-4 text-[var(--accent)]" />
          <span>Play Now</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void ensureStored().then(() => {
              playNextInQueue(track.id);
              useToastStore.getState().pushToast(`Playing "${track.title}" next`, 'info');
            });
            onClose();
          }}
          className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
        >
          <ListEnd className="w-4 h-4" />
          <span>Play Next</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void ensureStored().then(() => {
              addToQueue(track.id);
              useToastStore.getState().pushToast(`Added "${track.title}" to queue`, 'info');
            });
            onClose();
          }}
          className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
        >
          <ListPlus className="w-4 h-4" />
          <span>Add to Queue</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void ensureStored().then(() => toggleLikeTrack(track.id));
            onClose();
          }}
          className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
        >
          <Heart className={`w-4 h-4 ${track.isLiked ? 'text-[var(--accent)] fill-current' : ''}`} />
          <span>{track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}</span>
        </button>

        {(track.sourceType === 'audius' || track.sourceType === 'archive') && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void (track.isOfflineReady
                ? removeOfflineTrackCopy(track)
                : downloadTrackForOffline(track));
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
          >
            <Download className="w-4 h-4 text-[var(--accent)]" />
            <span>{track.isOfflineReady ? 'Remove Offline Copy' : 'Save for Offline'}</span>
          </button>
        )}

        {track.sourceType === 'youtube' && (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                if (track.isOfflineReady) {
                  void removeOfflineTrackCopy(track);
                } else {
                  void useConverterStore.getState().startConversion(track.sourceId);
                }
                onClose();
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
            >
              <Download className="w-4 h-4 text-[var(--accent)]" />
              <span>{track.isOfflineReady ? 'Remove Offline MP3' : 'Convert & Save MP3'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void copyYouTubeTrackLink(track);
                onClose();
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
            >
              <Copy className="w-4 h-4 text-rose-300" />
              <span>Copy YouTube Link</span>
            </button>
            <a
              href={getYouTubeWatchUrl(track.sourceId)}
              target="_blank"
              rel="noreferrer"
              onClick={onClose}
              role="menuitem"
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
            >
              <ExternalLink className="w-4 h-4 text-rose-300" />
              <span>Open on YouTube</span>
            </a>
          </>
        )}

        {onResolveFull && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onResolveFull(track);
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
          >
            {track.sourceType === 'itunes_preview' ? (
              <>
                <Sparkles className="w-4 h-4 text-[var(--accent)]" />
                <span>Find Full Version</span>
              </>
            ) : (
              <>
                <Link2 className="w-4 h-4 text-[var(--accent)]" />
                <span>Linked Streams (Audius ↔ YT)</span>
              </>
            )}
          </button>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            void playbackRouter.playTracksList([track], track.id);
            setActiveRightTab('lyrics');
            onClose();
          }}
          className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left"
        >
          <Mic2 className="w-4 h-4" />
          <span>View Lyrics</span>
        </button>

        {customPlaylists.length > 0 && (
          <div className="my-1 border-t border-white/10 pt-1">
            <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Add to Playlist
            </div>
            {customPlaylists.slice(0, 5).map((pl) => (
              <button
                key={pl.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  void ensureStored().then(async () => {
                    await addTrackToPlaylist(pl.id, track.id);
                    useToastStore
                      .getState()
                      .pushToast(`Added "${track.title}" to "${pl.name}"`, 'success');
                  });
                  onClose();
                }}
                className="w-full px-3.5 py-1.5 flex items-center gap-2 hover:bg-white/10 text-left truncate"
              >
                <ListMusic className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
                <span className="truncate">{pl.name}</span>
              </button>
            ))}
          </div>
        )}

        {track.sourceType === 'local' && onEdit && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onEdit(track);
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-left border-t border-white/10"
          >
            <Pencil className="w-4 h-4" />
            <span>Edit Metadata</span>
          </button>
        )}

        {onRemoveFromPlaylist && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRemoveFromPlaylist();
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/20 text-rose-300 text-left"
          >
            <Trash2 className="w-4 h-4" />
            <span>Remove from Playlist</span>
          </button>
        )}

        {track.sourceType === 'local' && !onRemoveFromPlaylist && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void deleteTrack(track.id);
              onClose();
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/20 text-rose-300 text-left"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete from Vault</span>
          </button>
        )}
      </div>
    </div>
  );
};
