import React, { useRef } from 'react';
import { Check, Disc3, Pause, Play, Sliders } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';

export const MobileMiniPlayer: React.FC = () => {
  const {
    previewPlaying,
    previewLiked,
    previewProgressPct,
    togglePreviewPlaying,
    togglePreviewLiked,
    setFullScreenOpen,
  } = useUiStore();

  const touchStartX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 60) {
      togglePreviewPlaying();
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
          <div className="w-10 h-10 rounded bg-[#181818] flex items-center justify-center shrink-0">
            <Disc3 className={`w-5 h-5 text-[var(--accent)] ${previewPlaying ? 'animate-spin' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-white truncate">SonicVault Ready</div>
            <div className="text-[11px] text-[#d1d5db] truncate">Ad-Free • Swipe to skip</div>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setFullScreenOpen(true)}
            aria-label="Audio FX"
            className="w-11 h-11 flex items-center justify-center text-[#d1d5db] hover:text-white"
          >
            <Sliders className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePreviewLiked}
            aria-label="Like track"
            className="w-11 h-11 flex items-center justify-center"
          >
            <span
              className={`w-5 h-5 rounded-full flex items-center justify-center ${
                previewLiked
                  ? 'bg-[var(--accent)] text-black'
                  : 'border-2 border-white/70 text-transparent'
              }`}
            >
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          </button>

          <button
            type="button"
            onClick={togglePreviewPlaying}
            aria-label={previewPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 flex items-center justify-center text-white"
          >
            {previewPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>

      {/* Spotify Bottom 2px White Progress Indicator */}
      <div className="w-full h-[2px] bg-white/20">
        <div style={{ width: `${previewProgressPct}%` }} className="h-full bg-white" />
      </div>
    </div>
  );
};
