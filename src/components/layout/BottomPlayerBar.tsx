import React from 'react';
import {
  Check,
  Disc3,
  ListOrdered,
  Loader2,
  Maximize2,
  Mic2,
  Pause,
  Play,
  PlaySquare,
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
import { MiniPipPlayer } from '../player/MiniPipPlayer';
import { ScrubBar } from '../player/ScrubBar';
import { SleepTimerPopover } from '../player/SleepTimerPopover';
import { VolumeSlider } from '../player/VolumeSlider';

export const BottomPlayerBar: React.FC = () => {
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

  const {
    rightDrawerOpen,
    activeRightTab,
    toggleRightDrawer,
    setFullScreenOpen,
  } = useUiStore();

  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);
  const isPlaying = status === 'playing';
  const isLoading = status === 'loading' || status === 'buffering';

  return (
    <footer
      aria-label="Playback bar"
      className="hidden lg:grid grid-cols-[minmax(220px,30%)_minmax(360px,40%)_minmax(220px,30%)] items-center h-[84px] px-4 py-1.5 bg-[var(--bg-canvas)] shrink-0 z-30"
    >
      {/* Left: 56x56 Album Art, Title, Artist & Spotify Green Check Circle */}
      <div className="flex items-center gap-3.5 min-w-0 pr-4">
        <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          aria-label="Open full-screen player"
          className="w-14 h-14 rounded bg-[#282828] flex items-center justify-center shrink-0 relative group overflow-hidden"
        >
          {artUrl ? (
            <img src={artUrl} alt="" className="w-full h-full object-cover" />
          ) : (
            <Disc3 className={`w-7 h-7 text-[var(--accent)] ${isPlaying ? 'animate-spin' : ''}`} />
          )}
        </button>

        <div className="min-w-0">
          <div className="text-sm font-medium text-white truncate hover:underline cursor-pointer">
            {currentTrack ? currentTrack.title : 'SonicVault Ready'}
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate hover:underline hover:text-white cursor-pointer">
            {currentTrack ? currentTrack.artist : 'Zero Ads • Pick Any Track'}
          </div>
        </div>

        {currentTrack && (
          <button
            type="button"
            onClick={() => void toggleLikeTrack(currentTrack.id)}
            aria-label={currentTrack.isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
            className={`ml-1 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 ${
              currentTrack.isLiked
                ? 'bg-[var(--accent)] text-black'
                : 'border-2 border-[var(--text-secondary)] text-transparent hover:border-white'
            }`}
          >
            <Check className="w-3 h-3 stroke-[3]" />
          </button>
        )}
      </div>

      {/* Center: Transport Controls + White Play Button + Interactive ScrubBar */}
      <div className="flex flex-col items-center gap-1.5 max-w-[680px] w-full mx-auto">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={() => toggleShuffle()}
            aria-label="Shuffle"
            aria-pressed={shuffleMode !== 'off'}
            className={`relative p-1 transition-colors ${
              shuffleMode !== 'off'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            {shuffleMode !== 'off' && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void playbackRouter.previousTrack()}
            aria-label="Previous"
            className="p-1 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => void playbackRouter.togglePlayPause()}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
          >
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void playbackRouter.nextTrack(true)}
            aria-label="Next"
            className="p-1 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeat}
            aria-label={`Repeat: ${repeatMode}`}
            className={`relative p-1 transition-colors ${
              repeatMode !== 'off'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            {repeatMode !== 'off' && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>

        <ScrubBar />
      </div>

      {/* Right: Drawer Toggles, Sleep Timer, Volume Bar & Fullscreen */}
      <div className="flex items-center justify-end gap-1.5 pl-4">
        <button
          type="button"
          onClick={() => toggleRightDrawer('now-playing')}
          aria-label="Now Playing View"
          className={`relative p-1.5 transition-colors ${
            rightDrawerOpen && activeRightTab === 'now-playing'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <PlaySquare className="w-4 h-4" />
          {rightDrawerOpen && activeRightTab === 'now-playing' && (
            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleRightDrawer('lyrics')}
          aria-label="Lyrics"
          className={`relative p-1.5 transition-colors ${
            rightDrawerOpen && activeRightTab === 'lyrics'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <Mic2 className="w-4 h-4" />
          {rightDrawerOpen && activeRightTab === 'lyrics' && (
            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleRightDrawer('queue')}
          aria-label="Queue"
          className={`relative p-1.5 transition-colors ${
            rightDrawerOpen && activeRightTab === 'queue'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <ListOrdered className="w-4 h-4" />
          {rightDrawerOpen && activeRightTab === 'queue' && (
            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleRightDrawer('audio-fx')}
          aria-label="Audio FX and Equalizer"
          className={`relative p-1.5 transition-colors ${
            rightDrawerOpen && activeRightTab === 'audio-fx'
              ? 'text-[var(--accent)]'
              : 'text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          {rightDrawerOpen && activeRightTab === 'audio-fx' && (
            <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <SleepTimerPopover />

        <VolumeSlider />

        <MiniPipPlayer />

        <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          aria-label="Full screen"
          className="p-1.5 text-[var(--text-secondary)] hover:text-white transition-colors"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
    </footer>
  );
};
