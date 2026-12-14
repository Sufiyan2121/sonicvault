import React, { useEffect, useState } from 'react';
import { ListPlus, Play, X, Youtube } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { createYouTubeTrackFromUrl, parseYouTubeInput } from '../../services/youtubeService';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';

interface AddYoutubeModalProps {
  open: boolean;
  initialUrl?: string;
  onClose: () => void;
}

export const AddYoutubeModal: React.FC<AddYoutubeModalProps> = ({
  open,
  initialUrl = '',
  onClose,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  useEffect(() => {
    if (open) {
      setUrlInput(initialUrl);
      setError(null);
    }
  }, [open, initialUrl]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const parsed = parseYouTubeInput(urlInput);

  const handleAction = async (mode: 'play' | 'queue') => {
    if (!parsed.videoId) {
      setError('Paste a valid youtube.com/watch?v=... or youtu.be/... link');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const track = await createYouTubeTrackFromUrl(urlInput);
      if (!track) {
        setError('Could not resolve YouTube video ID');
        return;
      }

      if (mode === 'play') {
        await playbackRouter.playTracksList([track], track.id);
      } else {
        addToQueue(track.id);
        useToastStore.getState().pushToast(`Queued "${track.title}" (YouTube)`, 'success');
      }
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add YouTube Track"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-[#282828] border border-white/10 shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-extrabold text-white">
            <Youtube className="w-5 h-5 text-rose-400" />
            <span>Play from YouTube</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Paste any YouTube song link to play the full track inside SonicVault&apos;s unified queue via the official YouTube player.
        </p>

        <div>
          <input
            type="url"
            autoFocus
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              setError(null);
            }}
            placeholder="https://www.youtube.com/watch?v=..."
            className="w-full px-3.5 py-2.5 rounded-md bg-[#3e3e3e] text-sm text-white placeholder:text-[var(--text-secondary)] outline-none focus:ring-2 focus:ring-white"
          />
          {error && <div className="text-xs text-rose-400 mt-1.5">{error}</div>}
          {parsed.videoId && (
            <div className="text-[11px] font-mono-tabular text-[var(--accent)] mt-1.5">
              Video ID detected: {parsed.videoId}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={loading || !parsed.videoId}
            onClick={() => void handleAction('queue')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#181818] hover:bg-[#333] text-xs font-bold text-white disabled:opacity-40"
          >
            <ListPlus className="w-4 h-4" />
            <span>Add to Queue</span>
          </button>

          <button
            type="button"
            disabled={loading || !parsed.videoId}
            onClick={() => void handleAction('play')}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold disabled:opacity-40"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{loading ? 'Loading...' : 'Play Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
