import React, { useRef } from 'react';
import { Check, Disc3, Loader2, Pause, Play, Sliders } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlaybackTimeStore } from '../../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';

export const MobileMiniPlayer: React.FC = () => {
  const status = usePlayerStore((s) => s.status);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const currentTimeSec = usePlaybackTimeStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackTimeStore((s) => s.durationSec);

  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);
  const setFullScreenOpen = useUiStore((s) => s.setFullScreenOpen);
  const openFullScreenTab = useUiStore((s) => s.openFullScreenTab);

  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);
  const touchStartX = useRef<number | null>(null);

  const isPlaying = status === 'playing';
  const isLoading = status === 'loading' || status === 'buffering';
  const progressPct =
    durationSec > 0 ? Math.min(100, Math.max(0, (currentTimeSec / durationSec) * 100)) : 0;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (delta < -60) {
      void playbackRouter.nextTrack(true);
    } else if (delta > 60) {
      void playbackRouter.previousTrack();
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="lg:hidden mx-2 mb-1 rounded-md bg-[#282b2e] shadow-xl overflow-hidden shrink-0"
    >
      <div className="flex items-center justify-between gap-2 px-2 h-14">
        <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left min-h-[44px]"
        >
          <div className="w-10 h-10 rounded bg-[#181818] flex items-center justify-center shrink-0 overflow-hidden">
            {artUrl ? (
              <img src={artUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <Disc3 className={`w-5 h-5 text-[var(--accent)] ${isPlaying ? 'animate-spin' : ''}`} />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-white truncate">
              {currentTrack ? currentTrack.title : 'SonicVault Ready'}
            </div>
            <div className="text-[11px] text-[#d1d5db] truncate">
              {currentTrack ? currentTrack.artist : 'Tap to open • Swipe to skip'}
            </div>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => openFullScreenTab('audio-fx')}
            aria-label="Audio FX"
            className="w-11 h-11 flex items-center justify-center text-[#d1d5db] hover:text-white"
          >
            <Sliders className="w-4 h-4" />
          </button>

          {currentTrack && (
            <button
              type="button"
              onClick={() => void toggleLikeTrack(currentTrack.id)}
              aria-label="Like track"
              className="w-11 h-11 flex items-center justify-center"
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center ${
                  currentTrack.isLiked
                    ? 'bg-[var(--accent)] text-black'
                    : 'border-2 border-white/70 text-transparent'
                }`}
              >
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void playbackRouter.togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 flex items-center justify-center text-white"
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Spotify Bottom 2px White Progress Indicator */}
      <div className="w-full h-[2px] bg-white/20">
        <div style={{ width: `${progressPct}%` }} className="h-full bg-white" />
      </div>
    </div>
  );
};
