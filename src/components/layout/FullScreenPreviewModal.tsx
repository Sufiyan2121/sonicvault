import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Disc3,
  ListOrdered,
  Loader2,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { AudioFxPanel } from '../player/AudioFxPanel';
import { QueuePanel } from '../player/QueuePanel';
import { ScrubBar } from '../player/ScrubBar';

type SheetPanel = 'player' | 'audio-fx' | 'queue';

export const FullScreenPreviewModal: React.FC = () => {
  const { fullScreenOpen, setFullScreenOpen } = useUiStore();

  const status = usePlayerStore((s) => s.status);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const shuffleMode = usePlayerStore((s) => s.shuffleMode);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);

  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);

  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);
  const [panel, setPanel] = useState<SheetPanel>('player');

  useEffect(() => {
    if (!fullScreenOpen) {
      setPanel('player');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreenOpen, setFullScreenOpen]);

  if (!fullScreenOpen) return null;

  const isPlaying = status === 'playing';
  const isLoading = status === 'loading' || status === 'buffering';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-Screen Now Playing"
      className="fixed inset-0 z-50 overflow-y-auto bg-gradient-to-b from-[#2f3b38] via-[#171b1a] to-[#121212] text-white"
    >
      <div className="min-h-full max-w-lg mx-auto px-6 py-5 flex flex-col justify-between gap-6">
        {/* Spotify Top Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (panel !== 'player' ? setPanel('player') : setFullScreenOpen(false))}
            aria-label={panel !== 'player' ? 'Back to player' : 'Collapse player'}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-white/75">
              {panel === 'audio-fx'
                ? 'Audio FX Studio'
                : panel === 'queue'
                  ? 'Up Next Queue'
                  : 'Playing from your library'}
            </div>
            <div className="text-xs font-bold mt-0.5">
              {currentTrack ? currentTrack.album : 'SonicVault'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'player' ? 'audio-fx' : 'player'))}
            aria-label="Toggle Audio FX"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        {panel === 'audio-fx' ? (
          <div className="flex-1 overflow-y-auto pb-4">
            <AudioFxPanel />
          </div>
        ) : panel === 'queue' ? (
          <div className="flex-1 overflow-y-auto pb-4">
            <QueuePanel />
          </div>
        ) : (
          <>
            {/* Large Centered Album Art */}
            <div className="w-full aspect-square rounded-lg bg-[#181818] shadow-2xl flex items-center justify-center overflow-hidden">
              {artUrl ? (
                <img src={artUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <Disc3
                  className={`w-28 h-28 text-[var(--accent)] ${isPlaying ? 'animate-spin' : ''}`}
                />
              )}
            </div>

            {/* Track Title, Artist & Green Checkmark */}
            <div>
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-2xl font-bold truncate">
                    {currentTrack ? currentTrack.title : 'SonicVault Ready'}
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                    {currentTrack ? currentTrack.artist : 'Ad-Free Streaming & Offline Vault'}
                  </p>
                </div>

                {currentTrack && (
                  <button
                    type="button"
                    onClick={() => void toggleLikeTrack(currentTrack.id)}
                    aria-label="Like track"
                    className="w-11 h-11 flex items-center justify-center shrink-0"
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center ${
                        currentTrack.isLiked
                          ? 'bg-[var(--accent)] text-black'
                          : 'border-2 border-white/75 text-transparent'
                      }`}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </span>
                  </button>
                )}
              </div>

              {/* Interactive ScrubBar */}
              <div className="mt-5">
                <ScrubBar compact />
              </div>

              {/* Oversized Spotify Transport Controls */}
              <div className="flex items-center justify-between mt-4">
                <button
                  type="button"
                  onClick={() => toggleShuffle()}
                  aria-label="Shuffle"
                  className={`w-11 h-11 flex items-center justify-center ${
                    shuffleMode !== 'off' ? 'text-[var(--accent)]' : 'text-white/85'
                  }`}
                >
                  <Shuffle className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void playbackRouter.previousTrack()}
                  aria-label="Previous"
                  className="w-11 h-11 flex items-center justify-center"
                >
                  <SkipBack className="w-8 h-8 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => void playbackRouter.togglePlayPause()}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform"
                >
                  {isLoading ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" />
                  ) : (
                    <Play className="w-7 h-7 fill-current ml-1" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void playbackRouter.nextTrack(true)}
                  aria-label="Next"
                  className="w-11 h-11 flex items-center justify-center"
                >
                  <SkipForward className="w-8 h-8 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={cycleRepeat}
                  aria-label="Repeat"
                  className={`w-11 h-11 flex items-center justify-center ${
                    repeatMode !== 'off' ? 'text-[var(--accent)]' : 'text-white/85'
                  }`}
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-5 h-5" />
                  ) : (
                    <Repeat className="w-5 h-5" />
                  )}
                </button>
              </div>

              {/* Bottom Utility Strip */}
              <div className="flex items-center justify-between mt-4 text-white/80">
                <button
                  type="button"
                  onClick={() => setPanel('audio-fx')}
                  aria-label="Audio FX and EQ"
                  className="w-11 h-11 flex items-center justify-center hover:text-white"
                >
                  <Sliders className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPanel('queue')}
                  aria-label="Open queue"
                  className="w-11 h-11 flex items-center justify-center hover:text-white"
                >
                  <ListOrdered className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Spotify-Style Embedded Vibrant Lyrics Card */}
            <div className="rounded-xl p-5 bg-[#6c2b47] space-y-2 mb-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-white">Lyrics</span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-black/25 text-white">
                  Synced (Phase 6)
                </span>
              </div>
              <p className="text-lg font-bold leading-snug text-white">
                Tap any lyric line to jump straight to that moment.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
