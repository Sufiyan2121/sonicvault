import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  Copy,
  Disc3,
  ListOrdered,
  Loader2,
  Mic2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { copyYouTubeTrackLink } from '../../services/youtubeService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useUiStore } from '../../stores/useUiStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { AudioFxPanel } from '../player/AudioFxPanel';
import { LyricsPanel } from '../player/LyricsPanel';
import { QueuePanel } from '../player/QueuePanel';
import { ScrubBar } from '../player/ScrubBar';
import { VisualizerCanvas } from '../player/VisualizerCanvas';

type OverlayTab = 'player' | 'visualizer' | 'lyrics' | 'audio-fx' | 'queue';

export const FullScreenPreviewModal: React.FC = () => {
  const { fullScreenOpen, fullScreenTab, setFullScreenOpen } = useUiStore();

  const status = usePlayerStore((s) => s.status);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const shuffleMode = usePlayerStore((s) => s.shuffleMode);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);

  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const toggleLikeTrack = useLibraryStore((s) => s.toggleLikeTrack);

  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);
  const [panel, setPanel] = useState<OverlayTab>(fullScreenTab);

  useEffect(() => {
    if (!fullScreenOpen) {
      setPanel('player');
      return;
    }
    setPanel(fullScreenTab);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullScreenOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullScreenOpen, fullScreenTab, setFullScreenOpen]);

  if (!fullScreenOpen) return null;

  const isPlaying = status === 'playing';
  const isLoading = status === 'loading' || status === 'buffering';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full-Screen Immersive Player"
      className="fixed inset-0 z-50 overflow-y-auto bg-gradient-to-b from-[#2f3b38] via-[#171b1a] to-[#121212] text-white"
    >
      <div className="min-h-full max-w-xl mx-auto px-5 py-5 flex flex-col justify-between gap-5">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (panel !== 'player' ? setPanel('player') : setFullScreenOpen(false))}
            aria-label={panel !== 'player' ? 'Back to player' : 'Collapse player'}
            className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-white/10"
          >
            <ChevronDown className="w-6 h-6" />
          </button>

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-white/75">
              Playing from your library
            </div>
            <div className="text-xs font-bold mt-0.5 truncate max-w-[200px]">
              {currentTrack ? currentTrack.album : 'SonicVault'}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'visualizer' ? 'player' : 'visualizer'))}
            aria-label="Toggle Audio Visualizer"
            className={`w-11 h-11 flex items-center justify-center rounded-full ${
              panel === 'visualizer' ? 'bg-[var(--accent)] text-black' : 'hover:bg-white/10'
            }`}
          >
            <Activity className="w-5 h-5" />
          </button>
        </div>

        {/* Stage Switcher Pills */}
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {(
            [
              ['player', 'Cover'],
              ['visualizer', 'Visualizer'],
              ['lyrics', 'Lyrics'],
              ['audio-fx', 'Audio FX'],
              ['queue', 'Queue'],
            ] as [OverlayTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPanel(id)}
              className={`px-3 py-1 rounded-full text-xs font-bold transition-colors ${
                panel === id ? 'bg-white text-black' : 'bg-white/10 text-white/80 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Center Dynamic Stage */}
        {panel === 'audio-fx' ? (
          <div className="flex-1 overflow-y-auto">
            <AudioFxPanel />
          </div>
        ) : panel === 'queue' ? (
          <div className="flex-1 overflow-y-auto">
            <QueuePanel />
          </div>
        ) : panel === 'lyrics' ? (
          <div className="flex-1">
            <LyricsPanel />
          </div>
        ) : panel === 'visualizer' ? (
          <div className="my-auto py-4">
            <VisualizerCanvas heightPx={260} />
          </div>
        ) : (
          <div className="w-full max-w-sm mx-auto aspect-square rounded-lg bg-[#181818] shadow-2xl flex items-center justify-center overflow-hidden">
            {artUrl ? (
              <img src={artUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              <Disc3
                className={`w-28 h-28 text-[var(--accent)] ${isPlaying ? 'animate-spin' : ''}`}
              />
            )}
          </div>
        )}

        {/* Persistent Track Info + Scrubber + Transport */}
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold truncate">
                {currentTrack ? currentTrack.title : 'SonicVault Ready'}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] truncate mt-0.5">
                {currentTrack ? currentTrack.artist : 'Ad-Free Streaming & Offline Vault'}
              </p>
            </div>

            {currentTrack && (
              <div className="flex items-center gap-1 shrink-0">
                {currentTrack.sourceType === 'youtube' && (
                  <button
                    type="button"
                    onClick={() => void copyYouTubeTrackLink(currentTrack)}
                    aria-label="Copy YouTube link"
                    title="Copy YouTube link"
                    className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleLikeTrack(currentTrack.id)}
                  aria-label="Like track"
                  className="w-11 h-11 flex items-center justify-center shrink-0"
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center ${
                      currentTrack.isLiked
                        ? 'bg-[var(--accent)] text-black'
                        : 'border-2 border-white/75 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                </button>
              </div>
            )}
          </div>

          <div className="mt-4">
            <ScrubBar compact />
          </div>

          <div className="flex items-center justify-between mt-4">
            <button
              type="button"
              onClick={() => toggleShuffle()}
              aria-label="Shuffle"
              className={`w-11 h-11 flex items-center justify-center ${
                shuffleMode !== 'off' ? 'text-[var(--accent)]' : 'text-white/85'
              }`}
            >
              <Shuffle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void playbackRouter.previousTrack()}
              aria-label="Previous"
              className="w-11 h-11 flex items-center justify-center"
            >
              <SkipBack className="w-8 h-8 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => void playbackRouter.togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform"
            >
              {isLoading ? (
                <Loader2 className="w-7 h-7 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ml-1" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void playbackRouter.nextTrack(true)}
              aria-label="Next"
              className="w-11 h-11 flex items-center justify-center"
            >
              <SkipForward className="w-8 h-8 fill-current" />
            </button>
            <button
              type="button"
              onClick={cycleRepeat}
              aria-label="Repeat"
              className={`w-11 h-11 flex items-center justify-center ${
                repeatMode !== 'off' ? 'text-[var(--accent)]' : 'text-white/85'
              }`}
            >
              {repeatMode === 'one' ? (
                <Repeat1 className="w-5 h-5" />
              ) : (
                <Repeat className="w-5 h-5" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between mt-3 text-white/80">
            <button
              type="button"
              onClick={() => setPanel('audio-fx')}
              aria-label="Audio FX"
              className="w-11 h-11 flex items-center justify-center hover:text-white"
            >
              <Sliders className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setPanel('lyrics')}
              aria-label="Synced Lyrics"
              className="w-11 h-11 flex items-center justify-center hover:text-white"
            >
              <Mic2 className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setPanel('queue')}
              aria-label="Open queue"
              className="w-11 h-11 flex items-center justify-center hover:text-white"
            >
              <ListOrdered className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Embedded Spotify-Style Synced Lyrics Card below player */}
        {panel === 'player' && <LyricsPanel compact />}
      </div>
    </div>
  );
};
