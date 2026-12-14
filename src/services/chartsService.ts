import { db } from '../db/database';
import { repos } from '../db/repositories';
import { useLibraryStore } from '../stores/useLibraryStore';
import type { Track } from '../types/music';
import { buildCleanSongQuery, normalizeSongText } from '../utils/trackMatching';
import { searchAudiusTracks } from './audiusService';

const CACHE_TTL_MS = 30 * 60 * 1000;

export const CHART_COUNTRIES = [
  { code: 'us', label: 'Global / US' },
  { code: 'in', label: 'India' },
  { code: 'gb', label: 'United Kingdom' },
  { code: 'jp', label: 'Japan' },
  { code: 'de', label: 'Germany' },
  { code: 'br', label: 'Brazil' },
  { code: 'ca', label: 'Canada' },
] as const;

export const CHART_GENRES = [
  { id: '', label: 'All Genres' },
  { id: '14', label: 'Pop' },
  { id: '18', label: 'Hip-Hop / Rap' },
  { id: '7', label: 'Electronic' },
  { id: '21', label: 'Rock' },
  { id: '15', label: 'R&B / Soul' },
] as const;

interface ItunesRssEntry {
  id?: { attributes?: { 'im:id'?: string } };
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:collection'?: { 'im:name'?: { label?: string } };
  'im:image'?: { label?: string }[];
  category?: { attributes?: { label?: string } };
  link?: { attributes?: { href?: string; type?: string; 'im:duration'?: string } }[];
}

interface ItunesSearchResult {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  primaryGenreName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
}

export function upscaleItunesArtwork(url?: string): string | undefined {
  if (!url) return undefined;
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.');
}

function mapRssEntry(entry: ItunesRssEntry, index: number): Track | null {
  const sourceId = entry.id?.attributes?.['im:id'] || `rss-${index}`;
  const previewLink = entry.link?.find(
    (l) => l.attributes?.type?.includes('audio') || l.attributes?.href?.includes('.m4a')
  );
  const streamUrl = previewLink?.attributes?.href;
  const images = entry['im:image'] ?? [];
  const rawArt = images[images.length - 1]?.label;
  const existing = useLibraryStore.getState().tracksById[`itunes:${sourceId}`];

  return {
    id: `itunes:${sourceId}`,
    sourceType: 'itunes_preview',
    sourceId,
    title: entry['im:name']?.label?.trim() || 'Chart Track',
    artist: entry['im:artist']?.label?.trim() || 'Unknown Artist',
    album: entry['im:collection']?.['im:name']?.label?.trim() || 'Top Charts',
    genre: entry.category?.attributes?.label?.trim() || 'Pop',
    durationSec: 30,
    streamUrl,
    artworkUrl: upscaleItunesArtwork(rawArt),
    fileFormat: 'AAC 30s',
    isOfflineReady: false,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? Date.now(),
    lastPlayedAt: existing?.lastPlayedAt,
  };
}

function mapSearchItem(item: ItunesSearchResult): Track | null {
  if (!item.trackId || !item.previewUrl) return null;
  const sourceId = String(item.trackId);
  const existing = useLibraryStore.getState().tracksById[`itunes:${sourceId}`];

  return {
    id: `itunes:${sourceId}`,
    sourceType: 'itunes_preview',
    sourceId,
    title: item.trackName?.trim() || 'Preview Track',
    artist: item.artistName?.trim() || 'Unknown Artist',
    album: item.collectionName?.trim() || 'Single',
    genre: item.primaryGenreName?.trim() || 'Music',
    year: item.releaseDate ? new Date(item.releaseDate).getFullYear() || undefined : undefined,
    durationSec: 30,
    streamUrl: item.previewUrl,
    artworkUrl: upscaleItunesArtwork(item.artworkUrl100),
    fileFormat: 'AAC 30s',
    isOfflineReady: false,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? Date.now(),
    lastPlayedAt: existing?.lastPlayedAt,
  };
}

export async function getTopCharts(
  country = 'us',
  genreId = ''
): Promise<{ tracks: Track[]; fromCache: boolean }> {
  const cacheKey = `itunes:top:${country}:${genreId || 'all'}`;
  const now = Date.now();
  const cached = await repos.chartCache.getValid(cacheKey, now);
  if (cached) {
    return { tracks: cached.payloadItems as Track[], fromCache: false };
  }

  const genreSegment = genreId ? `/genre=${encodeURIComponent(genreId)}` : '';
  const url = `https://itunes.apple.com/${encodeURIComponent(country)}/rss/topsongs/limit=50${genreSegment}/json`;

  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { feed?: { entry?: ItunesRssEntry[] } };
    const entries = Array.isArray(data.feed?.entry) ? data.feed.entry : [];
    const tracks = entries
      .map((e, idx) => mapRssEntry(e, idx))
      .filter((t): t is Track => Boolean(t));

    await repos.chartCache.put({
      cacheKey,
      source: 'itunes',
      payloadItems: tracks,
      fetchedAt: now,
      expiresAt: now + CACHE_TTL_MS,
    });

    return { tracks, fromCache: false };
  } catch {
    const stale = await db.chart_cache.get(cacheKey);
    if (stale) {
      return { tracks: stale.payloadItems as Track[], fromCache: true };
    }
    return { tracks: [], fromCache: true };
  }
}

export async function searchItunesCatalog(query: string, limit = 20): Promise<Track[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&media=music&entity=song&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: ItunesSearchResult[] };
  return (Array.isArray(data.results) ? data.results : [])
    .map(mapSearchItem)
    .filter((t): t is Track => Boolean(t));
}

export interface FullTrackResolution {
  localMatches: Track[];
  audiusMatches: Track[];
  youtubeSearchQuery: string;
}

export async function findFullVersionForTrack(track: Track): Promise<FullTrackResolution> {
  const targetTitle = normalizeSongText(track.title);
  const targetArtist = normalizeSongText(track.artist);
  const cleanQuery = buildCleanSongQuery(track);

  const allLocal = Object.values(useLibraryStore.getState().tracksById).filter(
    (t) => t.sourceType === 'local' || t.isOfflineReady
  );

  const localMatches = allLocal.filter((candidate) => {
    const cTitle = normalizeSongText(candidate.title);
    const cArtist = normalizeSongText(candidate.artist);
    return (
      (targetTitle.length > 0 && cTitle.includes(targetTitle)) ||
      (targetTitle.length >= 4 && cTitle.includes(targetTitle.slice(0, 8)) && cArtist.includes(targetArtist))
    );
  });

  let audiusMatches: Track[] = [];
  try {
    audiusMatches = await searchAudiusTracks(cleanQuery, 8);
    if (audiusMatches.length === 0 && targetTitle && targetTitle !== cleanQuery.toLowerCase()) {
      audiusMatches = await searchAudiusTracks(targetTitle, 8);
    }
  } catch {
    audiusMatches = [];
  }

  return {
    localMatches,
    audiusMatches,
    youtubeSearchQuery: `${track.artist} - ${track.title}`,
  };
}
