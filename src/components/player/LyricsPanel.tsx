import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic2, RefreshCw, Search } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import {
  fetchLyricsForTrack,
  searchLyricsManual,
  type ResolvedLyrics,
} from '../../services/lyricsService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlaybackTimeStore } from '../../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { findActiveLyricIndex } from '../../utils/lrcParser';

interface LyricsPanelProps {
  compact?: boolean;
}

export const LyricsPanel: React.FC<LyricsPanelProps> = ({ compact = false }) => {
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );
  const currentTimeSec = usePlaybackTimeStore((s) => s.currentTimeSec);

  const [lyrics, setLyrics] = useState<ResolvedLyrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [manualQuery, setManualQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  const activeLineRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!currentTrack) {
      setLyrics(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setAutoScroll(true);
    setManualQuery(`${currentTrack.artist} ${currentTrack.title}`);

    void fetchLyricsForTrack(currentTrack)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.id]);

  const activeIdx = lyrics ? findActiveLyricIndex(lyrics.syncedLines, currentTimeSec) : -1;

  useEffect(() => {
    if (!autoScroll || activeIdx < 0) return;
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeIdx, autoScroll]);

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    setLoading(true);
    try {
      const res = await searchLyricsManual(manualQuery);
      setLyrics(res);
      setSearchOpen(false);
      setAutoScroll(true);
    } finally {
      setLoading(false);
    }
  };

  if (!currentTrack) {
    return (
      <div className="p-5 rounded-xl bg-[#6c2b47] text-white space-y-2 min-h-[240px] flex flex-col justify-center">
        <Mic2 className="w-8 h-8 text-white/80 mb-1" />
        <div className="text-base font-bold">Synced Lyrics</div>
        <p className="text-xs text-white/75">
          Play any track to fetch time-synced karaoke lyrics from LRCLIB.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`rounded-xl bg-[#6c2b47] text-white flex flex-col overflow-hidden ${
        compact ? 'min-h-[300px] max-h-[460px]' : 'min-h-[340px] max-h-[60vh]'
      }`}
    >
      {/* Lyrics Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 bg-black/20 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Mic2 className="w-4 h-4 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider truncate">
            {lyrics?.fromCache ? 'Lyrics (Offline Cached)' : 'Synced Lyrics'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!autoScroll && lyrics && lyrics.syncedLines.length > 0 && (
            <button
              type="button"
              onClick={() => setAutoScroll(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-black text-[10px] font-bold"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Resync</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen((s) => !s)}
            aria-label="Search lyrics manually"
            className="p-1.5 rounded-full bg-black/25 hover:bg-black/40 text-white"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <form
          onSubmit={handleManualSearch}
          className="px-4 py-2.5 bg-black/25 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            value={manualQuery}
            onChange={(e) => setManualQuery(e.target.value)}
            placeholder="Artist + Song title..."
            className="flex-1 px-3 py-1.5 rounded bg-black/35 text-xs text-white placeholder:text-white/60 outline-none"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-full bg-white text-black text-xs font-bold"
          >
            Find
          </button>
        </form>
      )}

      {/* Scrollable Lyrics Stage */}
      <div
        onWheel={() => {
          if (autoScroll) setAutoScroll(false);
        }}
        onTouchMove={() => {
          if (autoScroll) setAutoScroll(false);
        }}
        className="flex-1 overflow-y-auto px-4 py-5 space-y-3"
      >
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-white/80">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Looking up synced lyrics...</span>
          </div>
        ) : lyrics?.instrumental ? (
          <div className="py-10 text-center text-sm font-bold text-white/80">
            Instrumental Track ♫
          </div>
        ) : lyrics && lyrics.syncedLines.length > 0 ? (
          lyrics.syncedLines.map((line, idx) => {
            const isActive = idx === activeIdx;
            const isPast = activeIdx >= 0 && idx < activeIdx;
            return (
              <button
                key={`${line.timeSec}:${idx}`}
                ref={isActive ? activeLineRef : undefined}
                type="button"
                onClick={() => {
                  playbackRouter.seekTo(line.timeSec);
                  setAutoScroll(true);
                }}
                className={`block w-full text-left font-bold leading-snug transition-all cursor-pointer ${
                  compact ? 'text-base' : 'text-xl sm:text-2xl'
                } ${
                  isActive
                    ? 'text-white scale-[1.01] origin-left'
                    : isPast
                      ? 'text-white/40 hover:text-white/80'
                      : 'text-white/70 hover:text-white'
                }`}
              >
                {line.text}
              </button>
            );
          })
        ) : lyrics && lyrics.plainLines.length > 0 ? (
          <div className="space-y-2.5">
            {lyrics.plainLines.map((line, idx) => (
              <p key={idx} className="text-sm sm:text-base font-semibold text-white/90 leading-relaxed">
                {line}
              </p>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center space-y-2">
            <p className="text-sm font-bold text-white/85">No lyrics found automatically</p>
            <p className="text-xs text-white/65">
              Tap the search icon above to look up a cleaned title or artist on LRCLIB.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
