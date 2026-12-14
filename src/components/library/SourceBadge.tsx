import React from 'react';
import type { Track } from '../../types/music';

interface SourceBadgeProps {
  track: Track;
}

export const SourceBadge: React.FC<SourceBadgeProps> = ({ track }) => {
  let label = 'LOCAL';
  let style = 'bg-[#242424] text-[var(--accent)]';

  if (track.sourceType === 'local') {
    label = track.fileFormat || 'LOCAL';
  } else if (track.sourceType === 'audius') {
    label = track.isOfflineReady ? 'OFFLINE' : 'AUDIUS';
    style = track.isOfflineReady
      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
      : 'bg-[#242424] text-emerald-300';
  } else if (track.sourceType === 'itunes_preview') {
    label = 'PREVIEW 30s';
    style = 'bg-[#242424] text-sky-300';
  } else if (track.sourceType === 'youtube') {
    label = track.isOfflineReady ? 'MP3 OFFLINE' : 'YOUTUBE';
    style = track.isOfflineReady
      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
      : 'bg-rose-500/20 text-rose-300';
  } else if (track.sourceType === 'archive') {
    label = track.isOfflineReady ? 'OFFLINE' : 'OPEN CC';
    style = track.isOfflineReady
      ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
      : 'bg-amber-500/15 text-amber-300';
  }

  return (
    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono-tabular font-semibold ${style}`}>
      {label}
    </span>
  );
};
