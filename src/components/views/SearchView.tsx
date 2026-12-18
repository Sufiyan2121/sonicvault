import React, { useEffect, useMemo, useState } from 'react';
import { Compass, Disc3, Download, Link2, Loader2, Play, Search, X, Youtube } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { searchArchiveMusic } from '../../services/archiveService';
import { searchAudiusTracks } from '../../services/audiusService';
import { searchItunesCatalog } from '../../services/chartsService';
import { getGenreArtworkMap, type GenreArtworkMap } from '../../services/genreArtworkService';
import {
  getConverterApiBaseUrl,
  searchYouTubeViaConverter,
} from '../../services/converterService';
import { downloadTrackForOffline } from '../../services/offlineDownloadService';
import {
  createYouTubeTrackFromUrl,
  parseYouTubeInput,
  searchYouTubeWithKey,
} from '../../services/youtubeService';
import { useConverterStore } from '../../stores/useConverterStore';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import { normalizeArtworkUrl } from '../../utils/artworkCache';
import { buildCrossSourceLinks, findLinkedTracks } from '../../utils/trackMatching';
import { MobileHeader } from '../layout/MobileHeader';
import { AddYoutubeModal } from '../library/AddYoutubeModal';
import { ResolveFullTrackModal } from '../library/ResolveFullTrackModal';
import { VirtualizedTrackTable } from '../library/VirtualizedTrackTable';

const EXPLORE_REELS = [
  { tag: '#lo-fi beats', gradient: 'from-[#1e3a8a] via-[#312e81] to-[#09090b]' },
  { tag: '#electronic', gradient: 'from-[#065f46] via-[#0f766e] to-[#09090b]' },
  { tag: '#indie vibes', gradient: 'from-[#881337] via-[#9d174d] to-[#09090b]' },
];

const GENRE_TILES = [
  { name: 'Pop', color: 'bg-[#dc148c]' },
  { name: 'Hip-Hop', color: 'bg-[#ba5d07]' },
  { name: 'Electronic', color: 'bg-[#006450]' },
  { name: 'Charts', color: 'bg-[#8400e7]' },
  { name: 'Rock', color: 'bg-[#e91429]' },
  { name: 'Lo-Fi', color: 'bg-[#1e3264]' },
  { name: 'R&B', color: 'bg-[#b02897]' },
  { name: 'Indie', color: 'bg-[#e8115b]' },
  { name: 'Workout', color: 'bg-[#777777]' },
  { name: 'Focus', color: 'bg-[#503750]' },
  { name: 'Ambient', color: 'bg-[#0d73ec]' },
  { name: 'Party', color: 'bg-[#af2896]' },
  { name: 'Acoustic', color: 'bg-[#148a08]' },
  { name: 'Synthwave', color: 'bg-[#477d95]' },
];

const SOURCE_TABS = ['All', 'YouTube', 'Offline Vault', 'Audius', 'Open CC', 'Charts'] as const;

export const SearchView: React.FC = () => {
  const navigate = useUiStore((s) => s.navigate);
  const query = useUiStore((s) => s.searchQuery);
  const setQuery = useUiStore((s) => s.setSearchQuery);

  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const youtubeApiKey = useSettingsStore((s) => s.settings.youtubeApiKey);
  const converterApiUrl = useSettingsStore((s) => s.settings.converterApiUrl);

  const [activeTab, setActiveTab] = useState<(typeof SOURCE_TABS)[number]>('All');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [audiusResults, setAudiusResults] = useState<Track[]>([]);
  const [archiveResults, setArchiveResults] = useState<Track[]>([]);
  const [itunesResults, setItunesResults] = useState<Track[]>([]);
  const [ytResults, setYtResults] = useState<Track[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  const [ytModalOpen, setYtModalOpen] = useState(false);
  const [resolveTrack, setResolveTrack] = useState<Track | null>(null);
  const [genreArt, setGenreArt] = useState<GenreArtworkMap>({});

  useEffect(() => {
    let cancelled = false;
    void getGenreArtworkMap().then((map) => {
      if (!cancelled) setGenreArt(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const ytParsed = useMemo(() => parseYouTubeInput(query), [query]);

  const localResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return trackOrder
      .map((id) => tracksById[id])
      .filter((t): t is Track => Boolean(t) && t.isOfflineReady)
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q)
      );
  }, [query, trackOrder, tracksById]);

  useEffect(() => {
    const q = query.trim();
    if (!q || ytParsed.videoId) {
      setAudiusResults([]);
      setArchiveResults([]);
      setItunesResults([]);
      setYtResults([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);

    const timer = window.setTimeout(() => {
      setRecentSearches((prev) => [q, ...prev.filter((item) => item !== q)].slice(0, 8));

      const tasks: Promise<void>[] = [
        searchAudiusTracks(q, 16)
          .then((res) => {
            if (!cancelled) setAudiusResults(res);
          })
          .catch(() => {
            if (!cancelled) setAudiusResults([]);
          }),
        searchArchiveMusic(q, 10)
          .then((res) => {
            if (!cancelled) setArchiveResults(res);
          })
          .catch(() => {
            if (!cancelled) setArchiveResults([]);
          }),
        searchItunesCatalog(q, 16)
          .then((res) => {
            if (!cancelled) setItunesResults(res);
          })
          .catch(() => {
            if (!cancelled) setItunesResults([]);
          }),
      ];

      if (youtubeApiKey.trim()) {
        tasks.push(
          searchYouTubeWithKey(q, youtubeApiKey, 10)
            .then((res) => {
              if (!cancelled) setYtResults(res);
            })
            .catch(() => {
              if (!cancelled) setYtResults([]);
            })
        );
      } else if (getConverterApiBaseUrl() !== null) {
        tasks.push(
          searchYouTubeViaConverter(q, 10)
            .then((res) => {
              if (!cancelled) setYtResults(res);
            })
            .catch(() => {
              if (!cancelled) setYtResults([]);
            })
        );
      } else {
        setYtResults([]);
      }

      void Promise.all(tasks).finally(() => {
        if (!cancelled) setSearchingRemote(false);
      });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, ytParsed.videoId, youtubeApiKey, converterApiUrl]);

  const combinedResults = useMemo(() => {
    if (activeTab === 'Offline Vault') return localResults;
    if (activeTab === 'Audius') return audiusResults;
    if (activeTab === 'Open CC') return archiveResults;
    if (activeTab === 'Charts') return itunesResults;
    if (activeTab === 'YouTube') return ytResults;
    return [
      ...ytResults,
      ...localResults,
      ...audiusResults,
      ...archiveResults,
      ...itunesResults,
    ];
  }, [activeTab, localResults, audiusResults, archiveResults, itunesResults, ytResults]);

  const linkedBundle = useMemo(() => {
    const fullPool = [
      ...ytResults,
      ...localResults,
      ...audiusResults,
      ...archiveResults,
      ...itunesResults,
    ];
    if (activeTab === 'All') {
      return buildCrossSourceLinks(query, fullPool);
    }
    const first = combinedResults[0];
    return first ? findLinkedTracks(first, fullPool, 0.35) : null;
  }, [
    activeTab,
    combinedResults,
    query,
    ytResults,
    localResults,
    audiusResults,
    archiveResults,
    itunesResults,
  ]);

  const topTrack = linkedBundle?.primary ?? combinedResults[0];

  const handlePlayDetectedYoutube = async () => {
    const track = await createYouTubeTrackFromUrl(query);
    if (track) {
      await playbackRouter.playTracksList([track], track.id);
    }
  };

  return (
    <div className="space-y-5">
      <MobileHeader
        title="Search"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setYtModalOpen(true)}
              aria-label="Paste YouTube URL"
              className="w-10 h-10 rounded-full flex items-center justify-center text-rose-400"
            >
              <Youtube className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('charts')}
              aria-label="Global Charts"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white"
            >
              <Compass className="w-5 h-5" />
            </button>
          </>
        }
      />

      {/* Mobile White Search Box */}
      <div className="lg:hidden relative">
        <Search className="w-5 h-5 text-black absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="What do you want to listen to?"
          aria-label="Search songs, artists, or YouTube links"
          className="w-full pl-11 pr-10 py-3 rounded-[4px] bg-white text-black text-sm font-semibold placeholder:text-neutral-700 outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Source Chips + Desktop Add YouTube Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {SOURCE_TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                activeTab === tab
                  ? 'bg-[var(--accent)] lg:bg-white text-black font-bold'
                  : 'bg-[#232323] text-white hover:bg-[#2a2a2a]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setYtModalOpen(true)}
          className="hidden lg:inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#242424] hover:bg-[#333] text-xs font-bold text-white shrink-0"
        >
          <Youtube className="w-4 h-4 text-rose-400" />
          <span>Add YouTube Link</span>
        </button>
      </div>

      {/* Direct YouTube URL Detection Banner */}
      {ytParsed.videoId && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-400/30 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Youtube className="w-6 h-6 text-rose-400 shrink-0" />
            <div>
              <div className="text-sm font-bold text-white">YouTube Link Detected</div>
              <div className="text-xs text-[var(--text-secondary)] font-mono-tabular">
                Video ID: {ytParsed.videoId}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void useConverterStore.getState().startConversion(query)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <Download className="w-4 h-4 text-[var(--accent)]" />
              <span>Convert &amp; Save MP3</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePlayDetectedYoutube()}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--accent)] text-black text-xs font-bold"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play YouTube Track</span>
            </button>
          </div>
        </div>
      )}

      {query.trim() && !ytParsed.videoId ? (
        <div className="space-y-5">
          {searchingRemote && combinedResults.length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
              <span>Searching YouTube, Vault, Audius &amp; Charts...</span>
            </div>
          ) : combinedResults.length > 0 ? (
            <>
              {topTrack && (
                <section className="grid grid-cols-1 lg:grid-cols-[340px_1fr] items-start gap-5">
                  <div
                    onClick={() => void playbackRouter.playTracksList([topTrack], topTrack.id)}
                    className="group p-5 rounded-lg bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer relative space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                        Top result
                      </div>
                      {linkedBundle && (linkedBundle.audius || linkedBundle.youtube) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold text-[var(--accent)]">
                          <Link2 className="w-3 h-3" />
                          <span>
                            {linkedBundle.audius && linkedBundle.youtube
                              ? 'Audius + YouTube Linked'
                              : 'Multi-Stream'}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="w-24 h-24 rounded-md bg-[#282828] flex items-center justify-center overflow-hidden">
                      {topTrack.artworkUrl ? (
                        <img
                          src={normalizeArtworkUrl(topTrack.artworkUrl)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Disc3 className="w-12 h-12 text-[var(--accent)]" />
                      )}
                    </div>
                    <div>
                      <div className="text-xl sm:text-2xl font-extrabold text-white truncate pr-12">
                        {topTrack.title}
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">
                        {topTrack.sourceType.toUpperCase()} •{' '}
                        <span className="text-white font-semibold">{topTrack.artist}</span>
                      </div>
                    </div>

                    {/* Linked Same-Song Dual Stream Buttons */}
                    {linkedBundle && (
                      <div
                        className="flex flex-wrap items-center gap-1.5 pt-1 pr-12"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {linkedBundle.audius && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void playbackRouter.playTracksList(
                                  [linkedBundle.audius!],
                                  linkedBundle.audius!.id
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              <span>Audius</span>
                            </button>
                            {!linkedBundle.audius.isOfflineReady && (
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadTrackForOffline(linkedBundle.audius!)
                                }
                                title="Download Audius stream for offline vault"
                                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
                              >
                                <Download className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}

                        {linkedBundle.youtube && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                void playbackRouter.playTracksList(
                                  [linkedBundle.youtube!],
                                  linkedBundle.youtube!.id
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[11px] font-bold"
                            >
                              <Youtube className="w-3 h-3" />
                              <span>YouTube</span>
                            </button>
                            {!linkedBundle.youtube.isOfflineReady && (
                              <button
                                type="button"
                                onClick={() =>
                                  void useConverterStore
                                    .getState()
                                    .startConversion(linkedBundle.youtube!.sourceId)
                                }
                                title="Convert YouTube track to MP3 & save offline"
                                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[var(--accent)]"
                              >
                                <Download className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => setResolveTrack(topTrack)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>All Streams</span>
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      aria-label={`Play ${topTrack.title}`}
                      className="absolute bottom-5 right-5 w-12 h-12 rounded-full bg-[var(--accent)] text-black flex items-center justify-center shadow-xl"
                    >
                      <Play className="w-5 h-5 fill-current ml-0.5" />
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">
                        Songs ({combinedResults.length})
                      </span>
                      {searchingRemote && (
                        <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                      )}
                    </div>
                    <VirtualizedTrackTable
                      tracks={combinedResults}
                      onPlayTrack={(t) => void playbackRouter.playTracksList([t], t.id)}
                      onResolveFull={(t) => setResolveTrack(t)}
                    />
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="p-8 rounded-lg bg-[var(--bg-card)] text-center space-y-2">
              <div className="text-base font-bold text-white">
                No results for &ldquo;{query}&rdquo; in {activeTab}
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Try another keyword, switch to &ldquo;All&rdquo;, or paste a direct YouTube link.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {recentSearches.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Recent searches
              </h2>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="px-3 py-1 rounded-full bg-[#242424] hover:bg-[#333] text-xs font-medium text-white"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Explore your genres */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white">Explore your genres</h2>
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
              {EXPLORE_REELS.map((reel) => {
                const art = genreArt[reel.tag];
                return (
                  <button
                    key={reel.tag}
                    type="button"
                    onClick={() => setQuery(reel.tag.replace('#', ''))}
                    className={`relative h-40 sm:h-48 rounded-lg bg-gradient-to-b ${reel.gradient} border border-white/10 p-3 flex items-end text-left overflow-hidden group`}
                  >
                    {art && (
                      <img
                        src={normalizeArtworkUrl(art)}
                        alt=""
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                    <span className="relative z-10 text-xs sm:text-sm font-extrabold text-white leading-tight drop-shadow">
                      {reel.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Browse all */}
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-white">Browse all</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {GENRE_TILES.map((tile) => {
                const art = genreArt[tile.name];
                return (
                  <button
                    key={tile.name}
                    type="button"
                    onClick={() => setQuery(tile.name)}
                    className={`relative h-24 sm:h-32 p-3.5 sm:p-4 rounded-lg ${tile.color} text-left overflow-hidden hover:brightness-110 active:scale-[0.98] transition-all`}
                  >
                    <span className="relative z-10 text-sm sm:text-lg font-extrabold text-white block max-w-[70%] leading-snug drop-shadow">
                      {tile.name}
                    </span>
                    <div className="absolute -right-3 -bottom-2 w-16 h-16 sm:w-20 sm:h-20 rounded bg-black/30 rotate-[25deg] shadow-2xl border border-white/15 overflow-hidden flex items-center justify-center">
                      {art ? (
                        <img
                          src={normalizeArtworkUrl(art)}
                          alt=""
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Disc3 className="w-8 h-8 text-white/40" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      <AddYoutubeModal open={ytModalOpen} onClose={() => setYtModalOpen(false)} />
      <ResolveFullTrackModal track={resolveTrack} onClose={() => setResolveTrack(null)} />
    </div>
  );
};
