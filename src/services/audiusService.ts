import { db } from '../db/database';
import { repos } from '../db/repositories';
import { useLibraryStore } from '../stores/useLibraryStore';
import type { Track } from '../types/music';
import { downloadTrackForOffline, removeOfflineTrackCopy } from './offlineDownloadService';

const APP_NAME = 'SonicVault';
const CACHE_TTL_MS = 30 * 60 * 1000;
const FALLBACK_HOSTS = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

let cachedHosts: string[] | null = null;
let activeHostIndex = 0;

interface RawAudiusTrack {
  id: string;
  title?: string;
  genre?: string;
  duration?: number;
  release_date?: string;
  user?: {
    name?: string;
    handle?: string;
  };
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function getHealthyAudiusHosts(): Promise<string[]> {
  if (cachedHosts && cachedHosts.length > 0) {
    return cachedHosts;
  }

  try {
    const res = await fetchWithTimeout('https://api.audius.co', 4000);
    if (res.ok) {
      const json = (await res.json()) as { data?: string[] };
      if (Array.isArray(json.data) && json.data.length > 0) {
        cachedHosts = json.data.map((h) => h.replace(/\/+$/, ''));
        activeHostIndex = 0;
        return cachedHosts;
      }
    }
  } catch {
    // Fallback to known public discovery hosts
  }

  cachedHosts = [...FALLBACK_HOSTS];
  return cachedHosts;
}

async function audiusFetchJson<T>(pathAndQuery: string): Promise<{ host: string; data: T }> {
  const hosts = await getHealthyAudiusHosts();
  let lastError: Error | null = null;

  for (let offset = 0; offset < Math.min(hosts.length, 4); offset++) {
    const idx = (activeHostIndex + offset) % hosts.length;
    const host = hosts[idx];
    const separator = pathAndQuery.includes('?') ? '&' : '?';
    const url = `${host}${pathAndQuery}${separator}app_name=${APP_NAME}`;

    try {
      const res = await fetchWithTimeout(url, 4500);
      if (res.ok) {
        activeHostIndex = idx;
        const json = (await res.json()) as { data: T };
        return { host, data: json.data };
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Audius host unreachable');
    }
  }

  throw lastError ?? new Error('All Audius discovery nodes failed');
}

export function mapAudiusTrack(raw: RawAudiusTrack, host: string): Track {
  const art =
    raw.artwork?.['480x480'] || raw.artwork?.['1000x1000'] || raw.artwork?.['150x150'];
  const existing = useLibraryStore.getState().tracksById[`audius:${raw.id}`];

  return {
    id: `audius:${raw.id}`,
    sourceType: 'audius',
    sourceId: raw.id,
    title: raw.title?.trim() || 'Untitled Track',
    artist: raw.user?.name?.trim() || raw.user?.handle || 'Audius Artist',
    album: 'Audius Streaming',
    genre: raw.genre?.trim() || 'Independent',
    year: raw.release_date ? new Date(raw.release_date).getFullYear() || undefined : undefined,
    durationSec: typeof raw.duration === 'number' ? Math.max(0, Math.round(raw.duration)) : 0,
    streamUrl: `${host}/v1/tracks/${encodeURIComponent(raw.id)}/stream?app_name=${APP_NAME}`,
    artworkUrl: art,
    fileFormat: 'MP3',
    isOfflineReady: existing?.isOfflineReady ?? false,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? Date.now(),
    lastPlayedAt: existing?.lastPlayedAt,
  };
}

export async function getAudiusTrending(
  genre = '',
  time: 'week' | 'month' | 'allTime' = 'week'
): Promise<{ tracks: Track[]; fromCache: boolean }> {
  const cacheKey = `audius:trending:${genre || 'all'}:${time}`;
  const now = Date.now();
  const cached = await repos.chartCache.getValid(cacheKey, now);
  if (cached) {
    return { tracks: cached.payloadItems as Track[], fromCache: false };
  }

  try {
    const genreParam = genre ? `&genre=${encodeURIComponent(genre)}` : '';
    const { host, data } = await audiusFetchJson<RawAudiusTrack[]>(
      `/v1/tracks/trending?time=${time}&limit=25${genreParam}`
    );
    const tracks = (Array.isArray(data) ? data : []).map((t) => mapAudiusTrack(t, host));

    await repos.chartCache.put({
      cacheKey,
      source: 'audius',
      payloadItems: tracks,
      fetchedAt: now,
      expiresAt: now + CACHE_TTL_MS,
    });

    return { tracks, fromCache: false };
  } catch {
    // Fallback to stale cache when offline
    const stale = await db.chart_cache.get(cacheKey);
    if (stale) {
      return { tracks: stale.payloadItems as Track[], fromCache: true };
    }
    return { tracks: [], fromCache: true };
  }
}

export async function searchAudiusTracks(query: string, limit = 25): Promise<Track[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const { host, data } = await audiusFetchJson<RawAudiusTrack[]>(
    `/v1/tracks/search?query=${encodeURIComponent(trimmed)}&limit=${limit}`
  );
  return (Array.isArray(data) ? data : []).map((t) => mapAudiusTrack(t, host));
}

export async function downloadAudiusTrackForOffline(track: Track): Promise<boolean> {
  return downloadTrackForOffline(track);
}

export async function removeOfflineAudiusCopy(track: Track): Promise<void> {
  return removeOfflineTrackCopy(track);
}

export function resetAudiusHostsForTests(): void {
  cachedHosts = null;
  activeHostIndex = 0;
}
