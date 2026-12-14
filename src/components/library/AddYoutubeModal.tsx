import React, { useEffect, useState } from 'react';
import { Download, ListPlus, Loader2, Play, X, Youtube } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import type { ConverterBitrate } from '../../services/converterService';
import { createYouTubeTrackFromUrl, parseYouTubeInput } from '../../services/youtubeService';
import { useConverterStore } from '../../stores/useConverterStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { useToastStore } from '../../stores/useToastStore';

interface AddYoutubeModalProps {
  open: boolean;
  initialUrl?: string;
  onClose: () => void;
}

const BITRATES: ConverterBitrate[] = ['128k', '192k', '320k'];

const STAGE_LABEL: Record<string, string> = {
  queued: 'Queued on converter...',
  inspecting: 'Fetching YouTube metadata...',
  downloading: 'Downloading audio stream...',
  converting: 'Encoding MP3 & embedding cover art...',
  saving: 'Saving MP3 to Offline Vault...',
  ready: 'Saved to Offline Vault!',
};

export const AddYoutubeModal: React.FC<AddYoutubeModalProps> = ({
  open,
  initialUrl = '',
  onClose,
}) => {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [bitrate, setBitrate] = useState<ConverterBitrate>('192k');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  const health = useConverterStore((s) => s.health);
  const checkingHealth = useConverterStore((s) => s.checkingHealth);
  const refreshHealth = useConverterStore((s) => s.refreshHealth);
  const startConversion = useConverterStore((s) => s.startConversion);
  const cancelConversion = useConverterStore((s) => s.cancelConversion);
  const jobsByVideoId = useConverterStore((s) => s.jobsByVideoId);

  useEffect(() => {
    if (open) {
      setUrlInput(initialUrl);
      setError(null);
      void refreshHealth();
    }
  }, [open, initialUrl, refreshHealth]);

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
  const activeJob = parsed.videoId ? jobsByVideoId[parsed.videoId] : undefined;
  const isConverting = Boolean(
    activeJob && activeJob.stage !== 'error' && activeJob.stage !== 'ready'
  );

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

  const handleConvertToVault = async () => {
    if (!parsed.videoId) {
      setError('Paste a valid youtube.com/watch?v=... or youtu.be/... link');
      return;
    }
    setError(null);
    const savedTrack = await startConversion(urlInput, bitrate);
    if (savedTrack) {
      onClose();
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
            <span>YouTube Stream &amp; MP3 Converter</span>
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
          Paste any YouTube song link to play via YouTube Mode or convert it to MP3 and save it directly into your Offline Vault.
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

        {/* MP3 Bitrate & Converter Status */}
        <div className="p-3 rounded-lg bg-[#181818] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white">MP3 Quality</span>
            <div className="flex items-center gap-1">
              {BITRATES.map((br) => (
                <button
                  key={br}
                  type="button"
                  disabled={isConverting}
                  onClick={() => setBitrate(br)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-mono-tabular font-bold transition-colors ${
                    bitrate === br
                      ? 'bg-[var(--accent)] text-black'
                      : 'bg-[#282828] text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  {br}
                </button>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] flex items-center justify-between gap-2">
            <span>
              {checkingHealth
                ? 'Checking Render converter backend...'
                : health?.online
                  ? `Converter ready (${health.ytdlpVersion ?? 'yt-dlp'})`
                  : health?.message ?? 'Converter status unknown'}
            </span>
          </div>

          {activeJob && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-white truncate pr-2">
                  {activeJob.stage === 'error'
                    ? activeJob.error
                    : STAGE_LABEL[activeJob.stage] || activeJob.stage}
                </span>
                <span className="font-mono-tabular text-[var(--accent)] shrink-0">
                  {activeJob.progress}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    activeJob.stage === 'error' ? 'bg-rose-500' : 'bg-[var(--accent)]'
                  }`}
                  style={{ width: `${Math.max(4, activeJob.progress)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={loading || isConverting || !parsed.videoId}
            onClick={() => void handleAction('queue')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#181818] hover:bg-[#333] text-xs font-bold text-white disabled:opacity-40"
          >
            <ListPlus className="w-4 h-4" />
            <span>Queue</span>
          </button>

          <button
            type="button"
            disabled={loading || isConverting || !parsed.videoId}
            onClick={() => void handleAction('play')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#181818] hover:bg-[#333] text-xs font-bold text-white disabled:opacity-40"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{loading ? 'Loading...' : 'Stream YT'}</span>
          </button>

          {isConverting && parsed.videoId ? (
            <button
              type="button"
              onClick={() => cancelConversion(parsed.videoId!)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Cancel</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={loading || !parsed.videoId || (health !== null && !health.configured)}
              onClick={() => void handleConvertToVault()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black text-xs font-bold disabled:opacity-40"
            >
              <Download className="w-4 h-4" />
              <span>Save MP3 Offline</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
