import React from 'react';
import {
  Check,
  Disc3,
  ListOrdered,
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
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';

export const BottomPlayerBar: React.FC = () => {
  const {
    previewPlaying,
    previewLiked,
    previewShuffle,
    previewRepeat,
    previewVolume,
    previewMuted,
    previewProgressPct,
    rightDrawerOpen,
    activeRightTab,
    togglePreviewPlaying,
    togglePreviewLiked,
    togglePreviewShuffle,
    cyclePreviewRepeat,
    setPreviewVolume,
    togglePreviewMuted,
    setPreviewProgressPct,
    toggleRightDrawer,
    setFullScreenOpen,
  } = useUiStore();

  const effectiveVolume = previewMuted ? 0 : previewVolume;

  return (
    <footer
      aria-label="Playback bar"
      className="hidden lg:grid grid-cols-[minmax(220px,30%)_minmax(360px,40%)_minmax(220px,30%)] items-center h-[80px] px-4 bg-[var(--bg-canvas)] shrink-0 z-30"
    >
      {/* Left: 56x56 Album Art, Title, Artist & Spotify Green Check Circle */}
      <div className="flex items-center gap-3.5 min-w-0 pr-4">
        <button
          type="button"
          onClick={() => setFullScreenOpen(true)}
          aria-label="Open full-screen player"
          className="w-14 h-14 rounded bg-[#282828] flex items-center justify-center shrink-0 relative group overflow-hidden"
        >
          <Disc3 className={`w-7 h-7 text-[var(--accent)] ${previewPlaying ? 'animate-spin' : ''}`} />
        </button>

        <div className="min-w-0">
          <div className="text-sm font-medium text-white truncate hover:underline cursor-pointer">
            SonicVault Ready
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate hover:underline hover:text-white cursor-pointer">
            Zero Ads • Pick Any Track
          </div>
        </div>

        <button
          type="button"
          onClick={togglePreviewLiked}
          aria-label={previewLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
          className={`ml-1 w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 ${
            previewLiked
              ? 'bg-[var(--accent)] text-black'
              : 'border-2 border-[var(--text-secondary)] text-transparent hover:border-white'
          }`}
        >
          <Check className="w-3 h-3 stroke-[3]" />
        </button>
      </div>

      {/* Center: Transport Controls + White Play Button + Green-Hover Scrubber */}
      <div className="flex flex-col items-center gap-1.5 max-w-[680px] w-full mx-auto">
        <div className="flex items-center gap-5">
          <button
            type="button"
            onClick={togglePreviewShuffle}
            aria-label="Shuffle"
            aria-pressed={previewShuffle}
            className={`relative p-1 transition-colors ${
              previewShuffle ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            {previewShuffle && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
            )}
          </button>

          <button
            type="button"
            aria-label="Previous"
            className="p-1 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={togglePreviewPlaying}
            aria-label={previewPlaying ? 'Pause' : 'Play'}
            className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-transform"
          >
            {previewPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            aria-label="Next"
            className="p-1 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>

          <button
            type="button"
            onClick={cyclePreviewRepeat}
            aria-label={`Repeat: ${previewRepeat}`}
            className={`relative p-1 transition-colors ${
              previewRepeat !== 'off'
                ? 'text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            {previewRepeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
            {previewRepeat !== 'off' && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>

        {/* Scrubber Row */}
        <div className="w-full flex items-center gap-2">
          <span className="text-[11px] font-mono-tabular text-[var(--text-subdued)] w-9 text-right">
            0:00
          </span>
          <div
            role="slider"
            tabIndex={0}
            aria-label="Playback position"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={previewProgressPct}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pct = ((e.clientX - rect.left) / rect.width) * 100;
              setPreviewProgressPct(Math.round(pct));
            }}
            className="flex-1 h-3 flex items-center group cursor-pointer"
          >
            <div className="w-full h-1 rounded-full bg-[var(--track-bg)] relative">
              <div
                style={{ width: `${previewProgressPct}%` }}
                className="h-full rounded-full bg-white group-hover:bg-[var(--accent)] relative transition-colors"
              >
                <span className="hidden group-hover:block w-3 h-3 rounded-full bg-white shadow absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2" />
              </div>
            </div>
          </div>
          <span className="text-[11px] font-mono-tabular text-[var(--text-subdued)] w-9">
            3:42
          </span>
        </div>
      </div>

      {/* Right: Spotify Utility Icons & Volume Bar */}
      <div className="flex items-center justify-end gap-2 pl-4">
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

        <div className="flex items-center gap-1.5 ml-1">
          <button
            type="button"
            onClick={togglePreviewMuted}
            aria-label={previewMuted ? 'Unmute' : 'Mute'}
            className="p-1.5 text-[var(--text-secondary)] hover:text-white transition-colors"
          >
            {effectiveVolume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <div className="w-24 h-3 flex items-center group relative">
            <div className="w-full h-1 rounded-full bg-[var(--track-bg)] relative">
              <div
                style={{ width: `${effectiveVolume}%` }}
                className="h-full rounded-full bg-white group-hover:bg-[var(--accent)] transition-colors"
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={effectiveVolume}
              onChange={(e) => setPreviewVolume(Number(e.target.value))}
              aria-label="Volume"
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </div>
        </div>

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
