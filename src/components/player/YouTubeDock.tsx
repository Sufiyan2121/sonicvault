import React from 'react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';

/**
 * Keeps the official YouTube IFrame host mounted cleanly in the DOM so EngineB
 * stays responsive and visible per YouTube's player visibility guidelines whenever
 * a YouTube track is active.
 */
export const YouTubeDock: React.FC = () => {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );

  const isYouTubeActive = currentTrack?.sourceType === 'youtube';

  return (
    <div
      aria-hidden={!isYouTubeActive}
      className={
        isYouTubeActive
          ? 'fixed bottom-24 right-4 z-40 w-64 aspect-video rounded-lg overflow-hidden bg-black border border-white/15 shadow-2xl'
          : 'fixed -left-[9999px] -top-[9999px] w-56 aspect-video pointer-events-none opacity-0'
      }
    >
      <div id="sv-yt-player-host" className="w-full h-full" />
    </div>
  );
};
