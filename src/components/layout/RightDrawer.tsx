import React from 'react';
import { Check, Disc3, ListOrdered, Maximize2, Mic2, Sliders, X } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import type { RightDrawerTab } from '../../types/shell';

const TABS: { id: RightDrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'now-playing', label: 'Playing', icon: Disc3 },
  { id: 'queue', label: 'Queue', icon: ListOrdered },
  { id: 'lyrics', label: 'Lyrics', icon: Mic2 },
  { id: 'audio-fx', label: 'Audio FX', icon: Sliders },
];

export const RightDrawer: React.FC = () => {
  const {
    rightDrawerOpen,
    activeRightTab,
    previewLiked,
    setActiveRightTab,
    toggleRightDrawer,
    togglePreviewLiked,
    setFullScreenOpen,
  } = useUiStore();

  if (!rightDrawerOpen) return null;

  return (
    <aside
      aria-label="Now Playing View"
      className="hidden xl:flex flex-col w-[320px] shrink-0 h-full bg-[var(--bg-surface)] rounded-lg overflow-hidden"
    >
      {/* Top Bar (Spotify Now Playing Header) */}
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <span className="text-sm font-bold text-white truncate">
          {activeRightTab === 'now-playing' && 'Liked Songs'}
          {activeRightTab === 'queue' && 'Queue'}
          {activeRightTab === 'lyrics' && 'Lyrics'}
          {activeRightTab === 'audio-fx' && 'Audio FX Studio'}
        </span>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFullScreenOpen(true)}
            aria-label="Expand Now Playing"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f] transition-colors"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleRightDrawer()}
            aria-label="Close Now Playing View"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-[#1f1f1f] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Context Tab Strip */}
      <div className="px-4 pb-3 flex items-center gap-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeRightTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveRightTab(tab.id)}
              className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
                active
                  ? 'bg-white text-black'
                  : 'bg-[#232323] text-[var(--text-secondary)] hover:text-white hover:bg-[#2a2a2a]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Drawer Content */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
        {activeRightTab === 'now-playing' && (
          <>
            {/* Square Cover Art */}
            <div className="aspect-square rounded-lg bg-gradient-to-br from-[#2e2e38] via-[#1b2e26] to-[#121212] flex items-center justify-center shadow-xl">
              <Disc3 className="w-20 h-20 text-[var(--accent)]" />
            </div>

            {/* Track Title + Artist + Spotify Green Checkmark */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-white truncate hover:underline cursor-pointer">
                  SonicVault Ready
                </h2>
                <p className="text-sm text-[var(--text-secondary)] truncate hover:underline cursor-pointer">
                  Pick any song • Ad-free
                </p>
              </div>
              <button
                type="button"
                onClick={togglePreviewLiked}
                aria-label={previewLiked ? 'Saved in Liked Songs' : 'Save to Liked Songs'}
                className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-1 transition-transform hover:scale-105 ${
                  previewLiked
                    ? 'bg-[var(--accent)] text-black'
                    : 'border-2 border-[var(--text-secondary)] text-transparent hover:border-white'
                }`}
              >
                <Check className="w-4 h-4 stroke-[3]" />
              </button>
            </div>

            {/* Spotify-Style "Next in queue" Card */}
            <div className="p-4 rounded-lg bg-[#242424] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">Next in queue</span>
                <button
                  type="button"
                  onClick={() => setActiveRightTab('queue')}
                  className="text-xs font-bold text-[var(--text-secondary)] hover:text-white hover:underline"
                >
                  Open queue
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded bg-[#121212] flex items-center justify-center shrink-0">
                  <Disc3 className="w-5 h-5 text-[var(--text-secondary)]" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">Your Queue is Empty</div>
                  <div className="text-xs text-[var(--text-secondary)] truncate">
                    Import MP3s or browse Audius &amp; Charts
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeRightTab === 'queue' && (
          <div className="space-y-3">
            <div className="text-xs font-bold text-[var(--text-secondary)]">Now playing</div>
            <div className="p-2.5 rounded-md bg-[#242424] flex items-center gap-3">
              <div className="w-10 h-10 rounded bg-[#121212] flex items-center justify-center shrink-0">
                <Disc3 className="w-5 h-5 text-[var(--accent)]" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--accent)] truncate">SonicVault Ready</div>
                <div className="text-xs text-[var(--text-secondary)] truncate">Ad-Free Player</div>
              </div>
            </div>
            <div className="text-xs font-bold text-[var(--text-secondary)] pt-2">Next up</div>
            <div className="p-4 rounded-lg bg-[#181818] text-xs text-[var(--text-secondary)]">
              Drag-and-drop queue ordering and Smart Shuffle arrive in Phase 4.
            </div>
          </div>
        )}

        {activeRightTab === 'lyrics' && (
          <div className="p-5 rounded-lg bg-[#6c2b47] text-white space-y-3 min-h-[260px]">
            <div className="text-xs font-bold uppercase tracking-wider text-white/75">
              Synced Lyrics • LRCLIB
            </div>
            <p className="text-lg font-bold leading-snug">
              Play any track in Phase 6 to view live karaoke-synced lyrics here.
            </p>
            <p className="text-sm text-white/70">
              Tap any lyric line to seek straight to that moment—even offline when cached.
            </p>
          </div>
        )}

        {activeRightTab === 'audio-fx' && (
          <div className="space-y-4">
            <div className="p-4 rounded-lg bg-[#242424] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-white">5-Band Equalizer</span>
                <span className="text-xs font-bold text-[var(--accent)]">Flat</span>
              </div>
              <div className="grid grid-cols-5 gap-2 pt-2">
                {['60Hz', '230', '910', '3.6k', '14k'].map((band) => (
                  <div key={band} className="flex flex-col items-center gap-2">
                    <div className="w-1 h-24 rounded-full bg-[#4d4d4d] flex items-center justify-center">
                      <div className="w-3 h-3 rounded-full bg-white" />
                    </div>
                    <span className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                      {band}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-[#181818] text-xs text-[var(--text-secondary)]">
              Crossfade, Slowed + Reverb, Nightcore, A–B Loop, and Sleep Timer wire up in Phase 4.
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
