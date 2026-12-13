import React, { useEffect, useState } from 'react';
import { Timer, X } from 'lucide-react';
import { useAudioFxStore } from '../../stores/useAudioFxStore';

const PRESET_MINUTES = [5, 10, 15, 30, 45, 60] as const;

export const SleepTimerPopover: React.FC = () => {
  const sleepTimer = useAudioFxStore((s) => s.sleepTimer);
  const startSleepTimer = useAudioFxStore((s) => s.startSleepTimer);
  const cancelSleepTimer = useAudioFxStore((s) => s.cancelSleepTimer);

  const [open, setOpen] = useState(false);
  const [remainingText, setRemainingText] = useState('');

  useEffect(() => {
    if (!sleepTimer.active || sleepTimer.mode !== 'duration' || !sleepTimer.endsAtMs) {
      setRemainingText('');
      return;
    }

    const update = () => {
      const ms = Math.max(0, (sleepTimer.endsAtMs ?? 0) - Date.now());
      const mins = Math.floor(ms / 60_000);
      const secs = Math.floor((ms % 60_000) / 1000);
      setRemainingText(`${mins}:${secs.toString().padStart(2, '0')}`);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimer]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Sleep Timer"
        title="Sleep Timer"
        className={`relative p-1.5 flex items-center gap-1 transition-colors ${
          sleepTimer.active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-white'
        }`}
      >
        <Timer className="w-4 h-4" />
        {sleepTimer.active && (
          <span className="text-[10px] font-mono-tabular font-bold">
            {sleepTimer.mode === 'end_of_track' ? 'END' : remainingText}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Sleep Timer"
          className="absolute bottom-10 right-0 w-64 p-4 rounded-xl bg-[#282828] border border-white/10 shadow-2xl z-50 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-white">
              Sleep Timer
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close sleep timer"
              className="text-[var(--text-secondary)] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {PRESET_MINUTES.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => {
                  startSleepTimer('duration', min);
                  setOpen(false);
                }}
                className="py-1.5 rounded-md bg-[#181818] hover:bg-[#3e3e3e] text-xs font-semibold text-white font-mono-tabular"
              >
                {min}m
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              startSleepTimer('end_of_track');
              setOpen(false);
            }}
            className="w-full py-2 rounded-md bg-[#181818] hover:bg-[#3e3e3e] text-xs font-semibold text-white"
          >
            Stop at End of Track
          </button>

          {sleepTimer.active && (
            <button
              type="button"
              onClick={() => {
                cancelSleepTimer();
                setOpen(false);
              }}
              className="w-full py-2 rounded-full bg-rose-600/90 hover:bg-rose-500 text-xs font-bold text-white"
            >
              Turn Off Timer
            </button>
          )}
        </div>
      )}
    </div>
  );
};
