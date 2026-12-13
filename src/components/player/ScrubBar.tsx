import React, { useRef, useState } from 'react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { usePlaybackTimeStore } from '../../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { formatDuration } from '../../utils/formatTime';

interface ScrubBarProps {
  compact?: boolean;
}

export const ScrubBar: React.FC<ScrubBarProps> = ({ compact = false }) => {
  const currentTimeSec = usePlaybackTimeStore((s) => s.currentTimeSec);
  const durationSec = usePlaybackTimeStore((s) => s.durationSec);
  const abLoop = usePlayerStore((s) => s.abLoop);

  const trackRef = useRef<HTMLDivElement>(null);
  const [draggingPct, setDraggingPct] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<{ pct: number; sec: number } | null>(null);

  const livePct =
    durationSec > 0 ? Math.min(100, Math.max(0, (currentTimeSec / durationSec) * 100)) : 0;
  const displayPct = draggingPct ?? livePct;
  const displaySec =
    draggingPct !== null ? (draggingPct / 100) * durationSec : currentTimeSec;

  const pctFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (durationSec <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pct = pctFromClientX(e.clientX);
    setDraggingPct(pct);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pct = pctFromClientX(e.clientX);
    if (durationSec > 0) {
      setHoverTime({ pct, sec: (pct / 100) * durationSec });
    }
    if (draggingPct !== null) {
      setDraggingPct(pct);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingPct === null) return;
    const pct = pctFromClientX(e.clientX);
    setDraggingPct(null);
    if (durationSec > 0) {
      playbackRouter.seekTo((pct / 100) * durationSec);
    }
  };

  const pointAPct =
    abLoop.pointASec !== null && durationSec > 0
      ? Math.min(100, Math.max(0, (abLoop.pointASec / durationSec) * 100))
      : null;
  const pointBPct =
    abLoop.pointBSec !== null && durationSec > 0
      ? Math.min(100, Math.max(0, (abLoop.pointBSec / durationSec) * 100))
      : null;

  return (
    <div className="w-full flex items-center gap-2">
      <span className="text-[11px] font-mono-tabular text-[var(--text-subdued)] w-9 text-right shrink-0">
        {formatDuration(displaySec)}
      </span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Track playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationSec)}
        aria-valuenow={Math.round(displaySec)}
        aria-valuetext={`${formatDuration(displaySec)} of ${formatDuration(durationSec)}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => setHoverTime(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            playbackRouter.seekTo(currentTimeSec + 5);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            playbackRouter.seekTo(currentTimeSec - 5);
          }
        }}
        className={`flex-1 ${compact ? 'h-4' : 'h-3'} flex items-center group relative cursor-pointer touch-none`}
      >
        {hoverTime && durationSec > 0 && (
          <div
            style={{ left: `${hoverTime.pct}%` }}
            className="hidden lg:block absolute -top-7 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#282828] text-[10px] font-mono-tabular text-white shadow pointer-events-none"
          >
            {formatDuration(hoverTime.sec)}
          </div>
        )}

        <div className="w-full h-1 rounded-full bg-[var(--track-bg)] relative">
          {/* A-B Loop Highlight Span */}
          {pointAPct !== null && pointBPct !== null && (
            <div
              style={{ left: `${pointAPct}%`, width: `${Math.max(0, pointBPct - pointAPct)}%` }}
              className="absolute inset-y-0 bg-[var(--accent)]/40 rounded-full"
            />
          )}

          {/* Active Progress Fill */}
          <div
            style={{ width: `${displayPct}%` }}
            className="h-full rounded-full bg-white group-hover:bg-[var(--accent)] relative transition-colors"
          >
            <span className="hidden group-hover:block w-3 h-3 rounded-full bg-white shadow absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2" />
          </div>

          {/* A / B Loop Pins */}
          {pointAPct !== null && (
            <span
              style={{ left: `${pointAPct}%` }}
              title="Loop Point A"
              className="absolute -top-1 w-1.5 h-3 rounded-full bg-[var(--accent)] -translate-x-1/2"
            />
          )}
          {pointBPct !== null && (
            <span
              style={{ left: `${pointBPct}%` }}
              title="Loop Point B"
              className="absolute -top-1 w-1.5 h-3 rounded-full bg-[var(--accent)] -translate-x-1/2"
            />
          )}
        </div>
      </div>

      <span className="text-[11px] font-mono-tabular text-[var(--text-subdued)] w-9 shrink-0">
        {formatDuration(durationSec)}
      </span>
    </div>
  );
};
