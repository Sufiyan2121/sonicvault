import React from 'react';
import { Clock, Globe, Play } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import { MobileHeader } from '../layout/MobileHeader';

export const ChartsView: React.FC = () => {
  const { togglePreviewPlaying } = useUiStore();

  return (
    <div className="space-y-6 -m-4 sm:-m-6">
      {/* Spotify Chart Hero */}
      <div className="p-5 sm:p-8 bg-gradient-to-b from-[#1e4d40] via-[#152e27] to-[#121212] flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-6">
        <div className="w-full lg:hidden">
          <MobileHeader title="Charts" />
        </div>
        <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-md bg-gradient-to-br from-[#148367] to-[#0a2d24] shadow-2xl flex flex-col items-center justify-center shrink-0 p-4 text-center">
          <Globe className="w-14 h-14 text-white mb-2" />
          <span className="text-lg font-extrabold tracking-tight text-white">Top 50</span>
          <span className="text-[11px] uppercase tracking-widest text-white/80">Global</span>
        </div>

        <div className="min-w-0">
          <div className="text-xs font-medium text-white">Live Global Charts</div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white mt-1">
            Top 50 — Global
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-2">
            Your daily update of the most played tracks right now • Connects to iTunes &amp; Audius in Phase 5
          </p>
        </div>
      </div>

      {/* Action Bar + Track Table */}
      <div className="px-4 sm:px-6 pb-6 space-y-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={togglePreviewPlaying}
            aria-label="Play Global Charts"
            className="w-14 h-14 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black flex items-center justify-center hover:scale-105 transition-transform shadow-xl"
          >
            <Play className="w-6 h-6 fill-current ml-0.5" />
          </button>
        </div>

        <div>
          <div className="grid grid-cols-[40px_1fr_80px] px-4 py-2 border-b border-white/10 text-xs font-medium text-[var(--text-secondary)]">
            <span>#</span>
            <span>Title</span>
            <span className="flex justify-end">
              <Clock className="w-4 h-4" />
            </span>
          </div>

          {[1, 2, 3, 4, 5].map((rank) => (
            <div
              key={rank}
              className="group grid grid-cols-[40px_1fr_80px] items-center px-4 py-2.5 rounded-md hover:bg-white/10 transition-colors"
            >
              <span className="font-mono-tabular text-sm text-[var(--text-secondary)] group-hover:hidden">
                {rank}
              </span>
              <span className="hidden group-hover:inline-flex text-white">
                <Play className="w-4 h-4 fill-current" />
              </span>

              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded bg-[#282828] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">Chart Track #{rank}</div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">
                    Live RSS &amp; Audius feed wires in Phase 5
                  </div>
                </div>
              </div>

              <span className="text-right font-mono-tabular text-xs text-[var(--text-secondary)]">
                3:24
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
