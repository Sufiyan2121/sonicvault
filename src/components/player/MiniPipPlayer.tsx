import React, { useState } from 'react';
import { Disc3, Pause, PictureInPicture2, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useTrackArtworkUrl } from '../../utils/artworkCache';

interface DocPipWindow {
  document: Document;
  addEventListener: (type: string, cb: () => void) => void;
  close: () => void;
}

export const MiniPipPlayer: React.FC = () => {
  const [floatingOpen, setFloatingOpen] = useState(false);

  const status = usePlayerStore((s) => s.status);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const artUrl = useTrackArtworkUrl(currentTrack?.id ?? null, currentTrack?.artworkUrl);

  const isPlaying = status === 'playing';

  const openMiniPlayer = async () => {
    const win = window as Window & {
      documentPictureInPicture?: {
        requestWindow: (opts: { width: number; height: number }) => Promise<DocPipWindow>;
      };
    };

    if (win.documentPictureInPicture?.requestWindow) {
      try {
        const pipWin = await win.documentPictureInPicture.requestWindow({
          width: 340,
          height: 150,
        });
        pipWin.document.body.style.margin = '0';
        pipWin.document.body.style.background = '#121212';
        pipWin.document.body.style.color = '#ffffff';
        pipWin.document.body.style.fontFamily = 'system-ui, sans-serif';
        pipWin.document.body.style.display = 'flex';
        pipWin.document.body.style.flexDirection = 'column';
        pipWin.document.body.style.justifyContent = 'center';
        pipWin.document.body.style.padding = '16px';
        pipWin.document.body.style.gap = '12px';

        const info = pipWin.document.createElement('div');
        info.style.fontWeight = '700';
        info.style.fontSize = '14px';
        info.textContent = currentTrack
          ? `${currentTrack.title} — ${currentTrack.artist}`
          : 'SonicVault Mini-Player';

        const controls = pipWin.document.createElement('div');
        controls.style.display = 'flex';
        controls.style.gap = '10px';

        const makeBtn = (label: string, onClick: () => void) => {
          const btn = pipWin.document.createElement('button');
          btn.textContent = label;
          btn.style.padding = '8px 14px';
          btn.style.borderRadius = '999px';
          btn.style.border = 'none';
          btn.style.fontWeight = '700';
          btn.style.cursor = 'pointer';
          btn.style.background = '#1ed760';
          btn.style.color = '#000';
          btn.onclick = onClick;
          return btn;
        };

        controls.append(
          makeBtn('Prev', () => void playbackRouter.previousTrack()),
          makeBtn('Play / Pause', () => void playbackRouter.togglePlayPause()),
          makeBtn('Next', () => void playbackRouter.nextTrack(true))
        );

        pipWin.document.body.append(info, controls);
        return;
      } catch {
        // Fallback to in-app floating mini player
      }
    }

    setFloatingOpen((v) => !v);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void openMiniPlayer()}
        aria-label="Open Mini-Player"
        title="Mini-Player (Picture-in-Picture)"
        className={`p-1.5 transition-colors ${
          floatingOpen ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)] hover:text-white'
        }`}
      >
        <PictureInPicture2 className="w-4 h-4" />
      </button>

      {floatingOpen && (
        <div
          role="dialog"
          aria-label="Floating Mini Player"
          className="fixed top-20 right-4 z-50 w-72 p-3 rounded-xl bg-[#282828] border border-white/15 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded bg-[#181818] flex items-center justify-center shrink-0 overflow-hidden">
                {artUrl ? (
                  <img src={artUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Disc3 className="w-5 h-5 text-[var(--accent)]" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {currentTrack ? currentTrack.title : 'SonicVault'}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">
                  {currentTrack ? currentTrack.artist : 'Mini-Player'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFloatingOpen(false)}
              aria-label="Close Mini-Player"
              className="p-1 text-[var(--text-secondary)] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => void playbackRouter.previousTrack()}
              aria-label="Previous"
              className="p-1.5 text-white hover:text-[var(--accent)]"
            >
              <SkipBack className="w-4 h-4 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => void playbackRouter.togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-white text-black flex items-center justify-center"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void playbackRouter.nextTrack(true)}
              aria-label="Next"
              className="p-1.5 text-white hover:text-[var(--accent)]"
            >
              <SkipForward className="w-4 h-4 fill-current" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
