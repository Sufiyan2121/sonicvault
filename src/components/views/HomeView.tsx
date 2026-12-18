import React, { useEffect, useState } from 'react';
import { BarChart3, Disc3, Download, Play, Sparkles, WifiOff, Youtube } from 'lucide-react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { getArchiveFeaturedMusic } from '../../services/archiveService';
import { getAudiusTrending } from '../../services/audiusService';
import { getTopCharts } from '../../services/chartsService';
import { downloadTrackForOffline } from '../../services/offlineDownloadService';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { useUiStore } from '../../stores/useUiStore';
import type { Track } from '../../types/music';
import type { HomeFilterChip } from '../../types/shell';
import { useTrackArtworkUrl } from '../../utils/artworkCache';
import { type CoverVariant } from '../common/SonicArtwork';
import { MobileHeader } from '../layout/MobileHeader';
import { PlaylistCoverMosaic } from '../library/PlaylistCoverMosaic';
import { ResolveFullTrackModal } from '../library/ResolveFullTrackModal';

const HOME_CHIPS: { id: HomeFilterChip; label: string; headerTint: string }[] = [
  { id: 'all', label: 'All', headerTint: 'from-[#1f4d3a]/85' },
  { id: 'music', label: 'Music', headerTint: 'from-[#1e3a6e]/85' },
  { id: 'offline', label: 'Offline', headerTint: 'from-[#0d5440]/85' },
  { id: 'charts', label: 'Charts', headerTint: 'from-[#5a224d]/85' },
];

const TrackShelfCard: React.FC<{
  track: Track;
  onPlay: () => void;
  onResolveFull?: () => void;
}> = ({ track, onPlay, onResolveFull }) => {
  const artUrl = useTrackArtworkUrl(track.id, track.artworkUrl);
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [artUrl]);

  return (
    <div
      onClick={onPlay}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlay();
        }
      }}
      className="group w-[148px] lg:w-auto shrink-0 snap-start lg:p-3.5 lg:rounded-lg lg:bg-[var(--bg-card)] lg:hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
    >
      <div className="relative aspect-square rounded-md bg-[#282828] flex items-center justify-center mb-2.5 shadow-lg overflow-hidden">
        {artUrl && !artFailed ? (
          <img
            src={artUrl}
            alt=""
            loading="lazy"
            onError={() => setArtFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <Disc3 className="w-11 h-11 text-[var(--accent)]" />
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          aria-label={`Play ${track.title}`}
          className="hidden lg:flex absolute bottom-2 right-2 w-11 h-11 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black items-center justify-center shadow-xl opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all"
        >
          <Play className="w-5 h-5 fill-current ml-0.5" />
        </button>

        {(track.sourceType === 'audius' || track.sourceType === 'archive') && !track.isOfflineReady && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void downloadTrackForOffline(track);
            }}
            title="Save for Offline"
            aria-label={`Save ${track.title} for offline`}
            className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white hover:text-[var(--accent)] flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        )}

        {track.sourceType === 'itunes_preview' && onResolveFull && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onResolveFull();
            }}
            title="Find Full Version"
            aria-label={`Find full version of ${track.title}`}
            className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/75 text-[10px] font-bold text-[var(--accent)] flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            <span>Full</span>
          </button>
        )}
      </div>

      <div className="text-[13px] sm:text-sm font-bold text-white truncate">{track.title}</div>
      <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{track.artist}</p>
    </div>
  );
};

export const HomeView: React.FC = () => {
  const {
    navigate,
    playlists: fallbackPlaylists,
    homeChip,
    setHomeChip,
    setYoutubeModalOpen,
    setWrappedModalOpen,
  } = useUiStore();
  const dbPlaylists = useLibraryStore((s) => s.playlists);
  const tracksById = useLibraryStore((s) => s.tracksById);
  const trackOrder = useLibraryStore((s) => s.trackOrder);
  const getPlaylistTrackIds = useLibraryStore((s) => s.getPlaylistTrackIds);

  const [audiusTracks, setAudiusTracks] = useState<Track[]>([]);
  const [archiveTracks, setArchiveTracks] = useState<Track[]>([]);
  const [chartTracks, setChartTracks] = useState<Track[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(true);
  const [offlineNotice, setOfflineNotice] = useState(false);
  const [resolveTrack, setResolveTrack] = useState<Track | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingRemote(true);

    void Promise.all([
      getAudiusTrending(),
      getTopCharts('us', ''),
      getArchiveFeaturedMusic(),
    ])
      .then(([audiusRes, chartsRes, archiveRes]) => {
        if (cancelled) return;
        setAudiusTracks(audiusRes.tracks.slice(0, 10));
        setChartTracks(chartsRes.tracks.slice(0, 10));
        setArchiveTracks(archiveRes.tracks.slice(0, 10));
        setOfflineNotice(
          (audiusRes.fromCache || chartsRes.fromCache || archiveRes.fromCache) &&
            typeof navigator !== 'undefined' &&
            !navigator.onLine
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingRemote(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeChipConfig = HOME_CHIPS.find((c) => c.id === homeChip) ?? HOME_CHIPS[0];

  const recentVaultTracks = trackOrder
    .map((id) => tracksById[id])
    .filter((t): t is Track => Boolean(t) && t.isOfflineReady)
    .slice(0, 10);

  const quickTiles = (
    dbPlaylists.length > 0
      ? dbPlaylists.map((p) => {
          const trackIds = getPlaylistTrackIds(p.id);
          return {
            id: p.id,
            name: p.name,
            isSmart: p.isSmart,
            trackIds,
            count: trackIds.length,
          };
        })
      : fallbackPlaylists.map((p) => ({
          id: p.id,
          name: p.name,
          isSmart: Boolean(p.isSmart),
          trackIds: [] as string[],
          count: p.trackCount,
        }))
  ).slice(0, 6);

  const ytTrackIds = trackOrder
    .filter((id) => tracksById[id]?.sourceType === 'youtube')
    .slice(0, 4);

  const starterCards: {
    id: string;
    playlistId: string;
    title: string;
    desc: string;
    variant: CoverVariant;
    sublabel: string;
    trackIds: string[];
    overrideArtUrls?: string[];
    onOpen: () => void;
  }[] = [
    {
      id: 'yt-mode',
      playlistId: 'mix-rose',
      title: 'Play from YouTube',
      desc: 'Paste any YouTube song link into your queue',
      variant: 'mix-rose',
      sublabel: 'YOUTUBE MODE',
      trackIds: ytTrackIds,
      overrideArtUrls: ytTrackIds
        .map((id) => tracksById[id]?.artworkUrl)
        .filter((u): u is string => Boolean(u)),
      onOpen: () => setYoutubeModalOpen(true),
    },
    {
      id: 'vault-card',
      playlistId: 'offline-ready',
      title: 'Offline Vault',
      desc: 'Import MP3, FLAC, M4A & WAV for airplane mode',
      variant: 'vault',
      sublabel: 'LOCAL STORAGE',
      trackIds: recentVaultTracks.map((t) => t.id),
      onOpen: () => navigate('library'),
    },
    {
      id: 'charts-card',
      playlistId: 'global-top-50',
      title: 'Top 50 — Global',
      desc: 'Live mainstream charts with Full Track bridge',
      variant: 'charts',
      sublabel: 'REAL-TIME',
      trackIds: [],
      overrideArtUrls: chartTracks
        .slice(0, 4)
        .map((t) => t.artworkUrl)
        .filter((u): u is string => Boolean(u)),
      onOpen: () => navigate('charts'),
    },
    {
      id: 'liked-card',
      playlistId: 'liked-songs',
      title: 'Liked Songs',
      desc: 'All your favorited tracks across every source',
      variant: 'liked',
      sublabel: 'COLLECTION',
      trackIds: getPlaylistTrackIds('liked-songs'),
      onOpen: () => navigate('playlist', 'liked-songs'),
    },
    {
      id: 'search-card',
      playlistId: 'mix-indigo',
      title: 'Discover Genres',
      desc: 'Search Audius, Charts, Local Vault & YouTube',
      variant: 'mix-indigo',
      sublabel: 'EXPLORE',
      trackIds: [],
      overrideArtUrls: audiusTracks
        .slice(0, 4)
        .map((t) => t.artworkUrl)
        .filter((u): u is string => Boolean(u)),
      onOpen: () => navigate('search'),
    },
  ];

  const renderSkeletonShelf = (title: string) => (
    <section className="space-y-3">
      <div className="text-lg sm:text-xl font-extrabold text-white">{title}</div>
      <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 lg:grid lg:grid-cols-5">
        {[1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="w-[148px] lg:w-auto shrink-0 p-3 rounded-lg bg-[var(--bg-card)] animate-pulse space-y-2.5"
          >
            <div className="aspect-square rounded-md bg-[#282828]" />
            <div className="h-3.5 w-3/4 rounded bg-[#282828]" />
            <div className="h-3 w-1/2 rounded bg-[#242424]" />
          </div>
        ))}
      </div>
    </section>
  );

  return (
    <div
      className={`space-y-6 -m-4 sm:-m-6 p-4 sm:p-6 bg-gradient-to-b ${activeChipConfig.headerTint} via-[#121212] to-[#121212] transition-colors duration-300`}
    >
      {/* Mobile Header + Clean Second-Row Filter Pills */}
      <MobileHeader
        title="SonicVault"
        rightSlot={
          <>
            <button
              type="button"
              onClick={() => setYoutubeModalOpen(true)}
              aria-label="Play YouTube URL"
              title="Play YouTube URL"
              className="w-10 h-10 rounded-full flex items-center justify-center text-rose-400 hover:bg-white/10"
            >
              <Youtube className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('stats')}
              aria-label="Sound Capsule Stats"
              title="Sound Capsule Stats"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-white/10"
            >
              <BarChart3 className="w-5 h-5" />
            </button>
          </>
        }
      />

      <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar -mt-2 pb-1">
        {HOME_CHIPS.map((chip) => {
          const active = homeChip === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => setHomeChip(chip.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium shrink-0 transition-colors ${
                active ? 'bg-[var(--accent)] text-black font-bold' : 'bg-[#2a2a2a] text-white'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Desktop Filter Pills */}
      <div className="hidden lg:flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {HOME_CHIPS.map((chip) => {
            const active = homeChip === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setHomeChip(chip.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  active ? 'bg-white text-black' : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setYoutubeModalOpen(true)}
          className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
        >
          + Play YouTube URL
        </button>
      </div>

      {offlineNotice && (
        <div className="px-3.5 py-2 rounded-lg bg-[#242424] border border-white/10 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span>Offline mode active — playing Offline Vault &amp; cached previews.</span>
        </div>
      )}

      {/* Spotify 2-Column Shortcut Grid */}
      <section aria-label="Pinned and recent shortcuts">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
          {quickTiles.map((pl) => (
            <div
              key={pl.id}
              onClick={() => navigate('playlist', pl.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('playlist', pl.id);
                }
              }}
              className="group flex items-center justify-between gap-2 h-14 pr-2 rounded-[4px] bg-white/10 hover:bg-white/20 active:bg-white/25 transition-colors cursor-pointer overflow-hidden"
            >
              <div className="flex items-center gap-2.5 min-w-0 h-full">
                <PlaylistCoverMosaic
                  playlistId={pl.id}
                  name={pl.name}
                  isSmart={pl.isSmart}
                  trackIds={pl.trackIds}
                  size="sm"
                  className="w-14 h-14 shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-white line-clamp-1 leading-tight">
                    {pl.name}
                  </div>
                  <div className="text-[10px] text-[var(--text-secondary)] truncate">
                    {pl.count} {pl.count === 1 ? 'song' : 'songs'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const ids = getPlaylistTrackIds(pl.id);
                  if (ids.length > 0) void playbackRouter.playQueueSelection(ids, ids[0]);
                }}
                aria-label={`Play ${pl.name}`}
                className="hidden lg:flex w-10 h-10 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-black items-center justify-center opacity-0 group-hover:opacity-100 transition-all shadow-lg shrink-0 hover:scale-105"
              >
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Compact SonicVault Wrapped Launch Card */}
      {homeChip === 'all' && (
        <section
          onClick={() => setWrappedModalOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setWrappedModalOpen(true);
            }
          }}
          className="p-4 sm:p-5 rounded-xl bg-gradient-to-r from-[#1db954]/20 via-[#7c3aed]/20 to-[#ec4899]/15 border border-white/10 hover:border-white/25 flex items-center justify-between gap-4 cursor-pointer transition-all"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[var(--accent)] text-black flex items-center justify-center shrink-0 shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-black text-white truncate">
                Your SonicVault Wrapped
              </div>
              <div className="text-xs text-white/75 truncate">
                Relive your top tracks, Audio Aura, Soundtown &amp; download a share card
              </div>
            </div>
          </div>
          <span className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-extrabold shrink-0">
            View
          </span>
        </section>
      )}

      {/* Jump Back Into Your Offline Vault */}
      {recentVaultTracks.length > 0 && (homeChip === 'all' || homeChip === 'offline') && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Jump Back Into Your Vault
            </h2>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
            >
              Show all
            </button>
          </div>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
            {recentVaultTracks.slice(0, 5).map((track) => (
              <TrackShelfCard
                key={track.id}
                track={track}
                onPlay={() => void playbackRouter.playTracksList(recentVaultTracks, track.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Live Trending Free on Audius */}
      {(homeChip === 'all' || homeChip === 'music') &&
        (loadingRemote ? (
          renderSkeletonShelf('Trending Free on Audius')
        ) : (
          audiusTracks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  Trending Free on Audius
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('search')}
                  className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
                >
                  Explore more
                </button>
              </div>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
                {audiusTracks.slice(0, 5).map((track) => (
                  <TrackShelfCard
                    key={track.id}
                    track={track}
                    onPlay={() => void playbackRouter.playTracksList(audiusTracks, track.id)}
                  />
                ))}
              </div>
            </section>
          )
        ))}

      {/* Live Global Top Charts Snapshot */}
      {(homeChip === 'all' || homeChip === 'charts') &&
        (loadingRemote ? (
          renderSkeletonShelf('Global Top Charts')
        ) : (
          chartTracks.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                  Global Top Charts
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('charts')}
                  className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
                >
                  Show all 50
                </button>
              </div>
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
                {chartTracks.slice(0, 5).map((track) => (
                  <TrackShelfCard
                    key={track.id}
                    track={track}
                    onPlay={() => void playbackRouter.playTracksList(chartTracks, track.id)}
                    onResolveFull={() => setResolveTrack(track)}
                  />
                ))}
              </div>
            </section>
          )
        ))}

      {/* Open CC & Public Domain Catalog (Internet Archive) */}
      {(homeChip === 'all' || homeChip === 'music') &&
        archiveTracks.length > 0 &&
        !loadingRemote && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
                Open CC &amp; Public Domain (Download Ready)
              </h2>
              <button
                type="button"
                onClick={() => navigate('search')}
                className="text-xs font-bold text-[var(--text-secondary)] hover:underline"
              >
                Search Archive
              </button>
            </div>
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
              {archiveTracks.slice(0, 5).map((track) => (
                <TrackShelfCard
                  key={track.id}
                  track={track}
                  onPlay={() => void playbackRouter.playTracksList(archiveTracks, track.id)}
                />
              ))}
            </div>
          </section>
        )}

      {/* Explore SonicVault Tools */}
      <section className="space-y-3">
        <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-white">
          Explore SonicVault
        </h2>
        <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-2 snap-x lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:overflow-visible">
          {starterCards.map((card) => (
            <div
              key={card.id}
              onClick={card.onOpen}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  card.onOpen();
                }
              }}
              className="group w-[148px] lg:w-auto shrink-0 snap-start lg:p-3.5 lg:rounded-lg lg:bg-[var(--bg-card)] lg:hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <div className="relative aspect-square rounded-md overflow-hidden mb-2.5 shadow-lg">
                <PlaylistCoverMosaic
                  playlistId={card.playlistId}
                  name={card.title}
                  isSmart={false}
                  trackIds={card.trackIds}
                  overrideArtUrls={card.overrideArtUrls}
                  sublabel={card.sublabel}
                  size="md"
                  className="w-full h-full"
                />
              </div>
              <div className="text-[13px] sm:text-sm font-bold text-white truncate">
                {card.title}
              </div>
              <p className="text-xs text-[var(--text-secondary)] line-clamp-2 mt-0.5 leading-snug">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      <ResolveFullTrackModal track={resolveTrack} onClose={() => setResolveTrack(null)} />
    </div>
  );
};
