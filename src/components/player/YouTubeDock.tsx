import React, { useState } from 'react';
import { Maximize2, Minimize2, Youtube } from 'lucide-react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';

/**
 * Keeps the official YouTube IFrame host mounted cleanly in the DOM so EngineB
 * stays responsive when streaming a non-offline YouTube track, while letting
 * the user minimize it and automatically hiding whenever Engine A plays.
 */
export const YouTubeDock: React.FC = () => {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const status = usePlayerStore((s) => s.status);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );

  const [minimized, setMinimized] = useState(false);

  const isYouTubeActive = Boolean(
    currentTrack &&
      currentTrack.sourceType === 'youtube' &&
      !currentTrack.isOfflineReady &&
      status !== 'idle'
  );

  const showFloatingVideo = isYouTubeActive && !minimized;

  return (
    <>
      {isYouTubeActive && minimized && (
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Show YouTube video player"
          className="fixed bottom-[136px] lg:bottom-24 right-3 sm:right-4 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#181818]/95 hover:bg-[#282828] border border-white/15 shadow-xl text-xs font-semibold text-white backdrop-blur-md transition-colors"
        >
          <Youtube className="w-3.5 h-3.5 text-rose-400" />
          <span>YouTube Video</span>
          <Maximize2 className="w-3 h-3 text-[var(--text-secondary)]" />
        </button>
      )}

      <div
        aria-hidden={!showFloatingVideo}
        className={
          showFloatingVideo
            ? 'fixed bottom-[136px] lg:bottom-24 right-3 sm:right-4 z-40 w-60 sm:w-64 rounded-xl overflow-hidden bg-[#181818] border border-white/15 shadow-2xl'
            : isYouTubeActive
              ? 'fixed bottom-[136px] lg:bottom-24 right-3 sm:right-4 z-0 w-24 aspect-video pointer-events-none opacity-[0.01]'
              : 'fixed -left-[9999px] -top-[9999px] w-56 aspect-video pointer-events-none opacity-0'
        }
      >
        {showFloatingVideo && (
          <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#121212] border-b border-white/10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white truncate">
              <Youtube className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{currentTrack?.title || 'YouTube Stream'}</span>
            </span>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              aria-label="Minimize YouTube video"
              title="Minimize video (audio keeps playing)"
              className="p-1 rounded hover:bg-white/10 text-[var(--text-secondary)] hover:text-white shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <div className="w-full aspect-video bg-black">
          <div id="sv-yt-player-host" className="w-full h-full" />
        </div>
      </div>
    </>
  );
};
