import React, { useEffect, useState } from 'react';
import {
  Copy,
  Disc3,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  Play,
  X,
  Youtube,
} from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { searchArchiveMusic } from '../../services/archiveService';
import { findFullVersionForTrack, type FullTrackResolution } from '../../services/chartsService';
import { downloadTrackForOffline } from '../../services/offlineDownloadService';
import {
  copyYouTubeTrackLink,
  createYouTubeTrackFromUrl,
  searchYouTubeWithKey,
} from '../../services/youtubeService';
import { useConverterStore } from '../../stores/useConverterStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import type { Track } from '../../types/music';
import { normalizeArtworkUrl } from '../../utils/artworkCache';
import { buildCleanSongQuery } from '../../utils/trackMatching';
import { SourceBadge } from './SourceBadge';

interface ResolveFullTrackModalProps {
  track: Track | null;
  onClose: () => void;
}

export const ResolveFullTrackModal: React.FC<ResolveFullTrackModalProps> = ({
  track,
  onClose,
}) => {
  const youtubeApiKey = useSettingsStore((s) => s.settings.youtubeApiKey);
  const [loading, setLoading] = useState(false);
  const [resolution, setResolution] = useState<FullTrackResolution | null>(null);
  const [archiveMatches, setArchiveMatches] = useState<Track[]>([]);
  const [ytMatches, setYtMatches] = useState<Track[]>([]);
  const [pasteYtUrl, setPasteYtUrl] = useState('');

  useEffect(() => {
    if (!track) {
      setResolution(null);
      setArchiveMatches([]);
      setYtMatches([]);
      setPasteYtUrl('');
      return;
    }

    let cancelled = false;
    setLoading(true);
    const cleanQuery = buildCleanSongQuery(track);

    void Promise.all([
      findFullVersionForTrack(track),
      searchArchiveMusic(cleanQuery, 4).catch(() => [] as Track[]),
    ])
      .then(async ([res, arch]) => {
        if (cancelled) return;
        setResolution(res);
        setArchiveMatches(arch);
        if (youtubeApiKey.trim()) {
          try {
            const yt = await searchYouTubeWithKey(cleanQuery, youtubeApiKey, 4);
            if (!cancelled) setYtMatches(yt);
          } catch {
            // Ignore key quota/errors gracefully
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [track, youtubeApiKey]);

  useEffect(() => {
    if (!track) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [track, onClose]);

  if (!track) return null;

  const handlePlay = async (selected: Track) => {
    await playbackRouter.playTracksList([selected], selected.id);
    onClose();
  };

  const handlePastePlay = async (e: React.FormEvent) => {
    e.preventDefault();
    const ytTrack = await createYouTubeTrackFromUrl(pasteYtUrl);
    if (ytTrack) {
      await handlePlay(ytTrack);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Linked Streams Across Audius, YouTube and Vault"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-[#282828] border border-white/10 shadow-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-extrabold text-white">
            <Link2 className="w-5 h-5 text-[var(--accent)]" />
            <span>Linked Streams (Audius ↔ YouTube)</span>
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

        <div className="p-3 rounded-lg bg-[#181818] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded bg-[#242424] flex items-center justify-center shrink-0 overflow-hidden">
              {track.artworkUrl ? (
                <img
                  src={normalizeArtworkUrl(track.artworkUrl)}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                <Disc3 className="w-5 h-5 text-[var(--accent)]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{track.title}</div>
              <div className="text-xs text-[var(--text-secondary)] truncate">{track.artist}</div>
            </div>
          </div>
          <SourceBadge track={track} />
        </div>

        {loading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Matching Audius, YouTube &amp; Offline Vault...</span>
          </div>
        ) : (
          <div className="space-y-4">
            {resolution && resolution.localMatches.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent)]">
                  In Your Offline Vault
                </div>
                {resolution.localMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => void handlePlay(m)}
                    className="w-full p-2.5 rounded-lg bg-[#181818] hover:bg-[#333] flex items-center justify-between text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{m.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {m.artist} • {m.fileFormat || 'LOCAL'}
                      </div>
                    </div>
                    <Play className="w-4 h-4 text-[var(--accent)] fill-current shrink-0" />
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Audius Stream (Background &amp; Offline Download Ready)
              </div>
              {resolution && resolution.audiusMatches.length > 0 ? (
                resolution.audiusMatches.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="w-full p-2.5 rounded-lg bg-[#181818] hover:bg-[#333] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePlay(m)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-bold text-white truncate">{m.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {m.artist}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void downloadTrackForOffline(m)}
                        title="Save Audius track offline"
                        aria-label={`Download ${m.title} for offline`}
                        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePlay(m)}
                        aria-label={`Play ${m.title} on Audius`}
                        className="p-1.5 rounded-full bg-[var(--accent)] text-black"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-3 rounded-lg bg-[#181818] text-xs text-[var(--text-secondary)]">
                  No direct Audius match found for this track (many mainstream label tracks are only on YouTube).
                </div>
              )}
            </div>

            {archiveMatches.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Open CC / Public Domain (Internet Archive — Offline Download Ready)
                </div>
                {archiveMatches.map((m) => (
                  <div
                    key={m.id}
                    className="w-full p-2.5 rounded-lg bg-[#181818] hover:bg-[#333] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePlay(m)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-bold text-white truncate">{m.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {m.artist}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void downloadTrackForOffline(m)}
                        title="Save Open CC track offline"
                        aria-label={`Download ${m.title} for offline`}
                        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePlay(m)}
                        aria-label={`Play ${m.title} from Archive`}
                        className="p-1.5 rounded-full bg-[var(--accent)] text-black"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {ytMatches.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  YouTube Stream Matches
                </div>
                {ytMatches.map((m) => (
                  <div
                    key={m.id}
                    className="w-full p-2.5 rounded-lg bg-[#181818] hover:bg-[#333] flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePlay(m)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <div className="text-xs font-bold text-white truncate">{m.title}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] truncate">
                        {m.artist}
                      </div>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void useConverterStore.getState().startConversion(m.sourceId)}
                        title="Convert & Save MP3 Offline"
                        aria-label={`Convert ${m.title} to MP3`}
                        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--accent)]"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyYouTubeTrackLink(m)}
                        title="Copy YouTube link"
                        aria-label={`Copy YouTube link for ${m.title}`}
                        className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePlay(m)}
                        aria-label={`Play ${m.title} on YouTube`}
                        className="p-1.5 rounded-full bg-rose-500 text-white"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Zero-Key YouTube Lookup + Paste Bridge */}
            <div className="p-3.5 rounded-lg bg-[#181818] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Youtube className="w-4 h-4 text-rose-400" />
                  Play via YouTube Link
                </span>
                <a
                  href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                    resolution?.youtubeSearchQuery ?? `${track.artist} ${track.title}`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  <span>Search on YouTube</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <form onSubmit={handlePastePlay} className="flex items-center gap-2">
                <input
                  type="url"
                  value={pasteYtUrl}
                  onChange={(e) => setPasteYtUrl(e.target.value)}
                  placeholder="Paste YouTube URL here..."
                  className="flex-1 px-3 py-1.5 rounded bg-[#282828] text-xs text-white outline-none"
                />
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-full bg-[var(--accent)] text-black text-xs font-bold"
                >
                  Play
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
