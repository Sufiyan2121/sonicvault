import React from 'react';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { usePlayerStore } from '../../stores/usePlayerStore';

export const VolumeSlider: React.FC = () => {
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMuted = usePlayerStore((s) => s.toggleMuted);

  const effectivePct = muted ? 0 : Math.round(volume * 100);
  const Icon = effectivePct === 0 ? VolumeX : effectivePct < 50 ? Volume1 : Volume2;

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleMuted}
        aria-label={muted ? 'Unmute' : 'Mute'}
        className="p-1.5 text-[var(--text-secondary)] hover:text-white transition-colors"
      >
        <Icon className="w-4 h-4" />
      </button>

      <div className="w-24 h-3 flex items-center group relative">
        <div className="w-full h-1 rounded-full bg-[var(--track-bg)] relative">
          <div
            style={{ width: `${effectivePct}%` }}
            className="h-full rounded-full bg-white group-hover:bg-[var(--accent)] relative transition-colors"
          >
            <span className="hidden group-hover:block w-3 h-3 rounded-full bg-white shadow absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2" />
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={effectivePct}
          onChange={(e) => setVolume(Number(e.target.value) / 100)}
          aria-label="Master volume"
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </div>
    </div>
  );
};
