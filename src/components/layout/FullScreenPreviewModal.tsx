import React, { useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Disc3,
  ListOrdered,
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
import { useUiStore } from '../../stores/useUiStore';

export const FullScreenPreviewModal: React.FC = () => {
  const {
    fullScreenOpen,
    previewPlaying,
    previewLiked,
    previewShuffle,
    previewRepeat,
    previewProgressPct,
    setFullScreenOpen,
    togglePreviewPlaying,
    togglePreviewLiked,
    togglePreviewShuffle,
    cyclePreviewRepeat,
    setPreviewProgressPct,
    toggleRightDrawer,
  } = useUiStore();

  useEffect(() => {
    if (!fullScreenOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreenOpen, setFullScreenOpen]);

  if (!fullScreenOpen) return null;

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
            onClick={() => setFullScreenOpen(false)}
            aria-label="Collapse player"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-white/75">
              Playing from your library
            </div>
            <div className="text-xs font-bold mt-0.5">SonicVault Vault</div>
          </div>

          <button
            type="button"
            aria-label="More options"
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>

        {/* Large Centered Album Art */}
        <div className="w-full aspect-square rounded-lg bg-[#181818] shadow-2xl flex flex-col items-center justify-center p-6">
          <Disc3 className={`w-28 h-28 text-[var(--accent)] ${previewPlaying ? 'animate-spin' : ''}`} />
        </div>

        {/* Track Title, Artist & Green Checkmark */}
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-2xl font-bold truncate">SonicVault Ready</h2>
              <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                Ad-Free Streaming &amp; Offline Vault
              </p>
            </div>
            <button
              type="button"
              onClick={togglePreviewLiked}
              aria-label="Like track"
              className="w-11 h-11 flex items-center justify-center shrink-0"
            >
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center ${
                  previewLiked
                    ? 'bg-[var(--accent)] text-black'
                    : 'border-2 border-white/75 text-transparent'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </span>
            </button>
          </div>

          {/* Scrubber */}
          <div className="mt-5">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Playback position"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={previewProgressPct}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setPreviewProgressPct(Math.round(((e.clientX - rect.left) / rect.width) * 100));
              }}
              className="w-full h-4 flex items-center cursor-pointer"
            >
              <div className="w-full h-1 rounded-full bg-white/25 relative">
                <div style={{ width: `${previewProgressPct}%` }} className="h-full rounded-full bg-white relative">
                  <span className="w-3 h-3 rounded-full bg-white absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2" />
                </div>
              </div>
            </div>
            <div className="flex justify-between text-[11px] font-mono-tabular text-[var(--text-secondary)] mt-1">
              <span>0:00</span>
              <span>3:42</span>
            </div>
          </div>

          {/* Oversized Spotify Transport Controls */}
          <div className="flex items-center justify-between mt-4">
            <button
              type="button"
              onClick={togglePreviewShuffle}
              aria-label="Shuffle"
              className={`w-11 h-11 flex items-center justify-center ${
                previewShuffle ? 'text-[var(--accent)]' : 'text-white/85'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>
            <button type="button" aria-label="Previous" className="w-11 h-11 flex items-center justify-center">
              <SkipBack className="w-8 h-8 fill-current" />
            </button>
            <button
              type="button"
              onClick={togglePreviewPlaying}
              aria-label={previewPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform"
            >
              {previewPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>
            <button type="button" aria-label="Next" className="w-11 h-11 flex items-center justify-center">
              <SkipForward className="w-8 h-8 fill-current" />
            </button>
            <button
              type="button"
              onClick={cyclePreviewRepeat}
              aria-label="Repeat"
              className={`w-11 h-11 flex items-center justify-center ${
                previewRepeat !== 'off' ? 'text-[var(--accent)]' : 'text-white/85'
              }`}
            >
              {previewRepeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
            </button>
          </div>

          {/* Bottom Utility Strip */}
          <div className="flex items-center justify-between mt-4 text-white/80">
            <button
              type="button"
              onClick={() => {
                setFullScreenOpen(false);
                toggleRightDrawer('audio-fx');
              }}
              aria-label="Audio FX and EQ"
              className="w-11 h-11 flex items-center justify-center hover:text-white"
            >
              <Sliders className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setFullScreenOpen(false);
                toggleRightDrawer('queue');
              }}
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
      </div>
    </div>
  );
};
