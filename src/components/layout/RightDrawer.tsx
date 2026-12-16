import React from 'react';
import { Copy, Disc3, Heart, ListOrdered, Maximize2, Mic2, Sliders, X } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { copyYouTubeTrackLink } from '../../services/youtubeService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import type { RightDrawerTab } from '../../types/shell';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { AudioFxPanel } from '../player/AudioFxPanel';
import { LyricsPanel } from '../player/LyricsPanel';
import { QueuePanel } from '../player/QueuePanel';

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
    setActiveRightTab,
    toggleRightDrawer,
    setFullScreenOpen,
  } = useUiStore();

  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const priorityQueueIds = usePlayerStore((s) => s.priorityQueueIds);
  const activeQueueIds = usePlayerStore((s) => s.activeQueueIds);
  const currentIndex = usePlayerStore((s) => s.currentIndex);

  const tracksById = useLibraryStore((s) => s.tracksById);
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);

  const currentTrack = currentTrackId ? tracksById[currentTrackId] : undefined;
  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);

  const nextId =
    priorityQueueIds[0] ??
    (currentIndex >= 0 && currentIndex + 1 < activeQueueIds.length
      ? activeQueueIds[currentIndex + 1]
      : null);
  const nextTrack = nextId ? tracksById[nextId] : undefined;
  const nextArtUrl = useTrackArtworkUrl(nextTrack?.id ?? null, nextTrack?.artworkUrl);

  if (!rightDrawerOpen) return null;

  return (
    <aside
      aria-label="Now Playing View"
      className="hidden xl:flex flex-col w-[320px] shrink-0 h-full bg-[var(--bg-surface)] rounded-lg overflow-hidden"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <span className="text-sm font-bold text-white truncate">
          {activeRightTab === 'now-playing' && (currentTrack ? currentTrack.album : 'Now Playing')}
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

      {/* Context Tab Strip */}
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
            <div className="aspect-square rounded-lg bg-gradient-to-br from-[#2e2e38] via-[#1b2e26] to-[#121212] flex items-center justify-center shadow-xl overflow-hidden">
              {artUrl ? (
                <img src={artUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <Disc3 className="w-20 h-20 text-[var(--accent)]" />
              )}
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl font-bold text-white truncate">
                  {currentTrack ? currentTrack.title : 'SonicVault Ready'}
                </h2>
                <p className="text-sm text-[var(--text-secondary)] truncate">
                  {currentTrack ? currentTrack.artist : 'Pick any song • Ad-free'}
                </p>
                {currentTrack && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#242424] text-[10px] font-mono-tabular font-semibold text-[var(--accent)]">
                      {currentTrack.sourceType.toUpperCase()}
                      {currentTrack.fileFormat ? ` • ${currentTrack.fileFormat}` : ''}
                      {currentTrack.bitrateKbps ? ` • ${currentTrack.bitrateKbps}k` : ''}
                    </span>
                    {currentTrack.sourceType === 'youtube' && (
                      <button
                        type="button"
                        onClick={() => void copyYouTubeTrackLink(currentTrack)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Link</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {currentTrack && (
                <button
                  type="button"
                  onClick={() => void toggleLikeTrack(currentTrack.id)}
                  aria-label={currentTrack.isLiked ? 'Saved in Liked Songs' : 'Save to Liked Songs'}
                  className="p-1.5 flex items-center justify-center shrink-0 mt-0.5 transition-transform hover:scale-105"
                >
                  <Heart
                    className={`w-5 h-5 transition-colors ${
                      currentTrack.isLiked
                        ? 'text-[var(--accent)] fill-current'
                        : 'text-[var(--text-secondary)] hover:text-white'
                    }`}
                  />
                </button>
              )}
            </div>

            {/* Next in Queue Card */}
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
              {nextTrack ? (
                <button
                  type="button"
                  onClick={() => void playbackRouter.nextTrack(true)}
                  className="w-full flex items-center gap-3 text-left group"
                >
                  <div className="w-10 h-10 rounded bg-[#121212] flex items-center justify-center shrink-0 overflow-hidden">
                    {nextArtUrl ? (
                      <img src={nextArtUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <Disc3 className="w-5 h-5 text-[var(--text-secondary)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white group-hover:underline truncate">
                      {nextTrack.title}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)] truncate">
                      {nextTrack.artist}
                    </div>
                  </div>
                </button>
              ) : (
                <div className="text-xs text-[var(--text-secondary)]">
                  Queue is empty — import MP3s or add tracks to queue.
                </div>
              )}
            </div>
          </>
        )}

        {activeRightTab === 'queue' && <QueuePanel />}

        {activeRightTab === 'lyrics' && <LyricsPanel compact />}

        {activeRightTab === 'audio-fx' && <AudioFxPanel />}
      </div>
    </aside>
  );
};
