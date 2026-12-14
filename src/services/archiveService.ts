import { db } from '../db/database';
import { repos } from '../db/repositories';
import { useLibraryStore } from '../stores/useLibraryStore';
import type { Track } from '../types/music';

const CACHE_TTL_MS = 30 * 60 * 1000;
const metadataCache = new Map<string, ArchiveMetadataFile[]>();

interface ArchiveSearchDoc {
  identifier?: string;
  title?: string | string[];
  creator?: string | string[];
  genre?: string | string[];
  date?: string;
}

export interface ArchiveMetadataFile {
  name?: string;
  format?: string;
  length?: string;
  title?: string;
  artist?: string;
  creator?: string;
  album?: string;
  genre?: string;
}

function firstString(val?: string | string[]): string {
  if (Array.isArray(val)) return val[0]?.trim() || '';
  return typeof val === 'string' ? val.trim() : '';
}

export function parseArchiveDuration(rawLength?: string): number {
  if (!rawLength) return 0;
  const trimmed = rawLength.trim();
  if (!trimmed) return 0;

  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').map((p) => Number(p));
    if (parts.some((n) => !Number.isFinite(n))) return 0;
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    return 0;
  }

  const numeric = Number(trimmed);
  return Number.isFinite(numeric) && numeric > 0 ? Math.round(numeric) : 0;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

async function getItemAudioFiles(identifier: string): Promise<ArchiveMetadataFile[]> {
  const cached = metadataCache.get(identifier);
  if (cached) return cached;

  const meta = await fetchJsonWithTimeout<{ files?: ArchiveMetadataFile[] }>(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}`
  );
  const files = (Array.isArray(meta.files) ? meta.files : []).filter((f) => {
    const name = f.name?.toLowerCase() ?? '';
    const format = f.format?.toLowerCase() ?? '';
    return (
      (name.endsWith('.mp3') || format.includes('mp3')) &&
      !name.endsWith('_64kb.mp3') &&
      !name.includes('__ia_thumb')
    );
  });
  metadataCache.set(identifier, files);
  return files;
}

export function mapArchiveFileToTrack(
  doc: ArchiveSearchDoc,
  file: ArchiveMetadataFile,
  fileIndex = 0
): Track | null {
  const identifier = doc.identifier?.trim();
  const fileName = file.name?.trim();
  if (!identifier || !fileName) return null;

  const trackId = `archive:${identifier}:${fileIndex}`;
  const existing = useLibraryStore.getState().tracksById[trackId];
  const fallbackTitle = fileName
    .replace(/\.mp3$/i, '')
    .replace(/^\d+[-_.\s]+/, '')
    .replace(/[_-]+/g, ' ')
    .trim();

  const title =
    file.title?.trim() || firstString(doc.title) || fallbackTitle || 'Public Domain Track';
  const artist =
    file.artist?.trim() ||
    file.creator?.trim() ||
    firstString(doc.creator) ||
    'Internet Archive';
  const album = file.album?.trim() || firstString(doc.title) || 'Open CC Archive';
  const genre = file.genre?.trim() || firstString(doc.genre) || 'Open CC';
  const yearNum = doc.date ? new Date(doc.date).getFullYear() : NaN;

  const encodedPath = fileName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  return {
    id: trackId,
    sourceType: 'archive',
    sourceId: `${identifier}/${fileName}`,
    title,
    artist,
    album,
    genre,
    year: Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : undefined,
    durationSec: parseArchiveDuration(file.length),
    streamUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
    artworkUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    fileFormat: 'MP3',
    isOfflineReady: existing?.isOfflineReady ?? false,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? Date.now(),
    lastPlayedAt: existing?.lastPlayedAt,
  };
}

async function resolveDocsToTracks(docs: ArchiveSearchDoc[], limit: number): Promise<Track[]> {
  const subset = docs.filter((d) => Boolean(d.identifier)).slice(0, 8);
  const resolved = await Promise.all(
    subset.map(async (doc) => {
      const id = doc.identifier!;
      try {
        const files = await getItemAudioFiles(id);
        return files
          .slice(0, 2)
          .map((file, idx) => mapArchiveFileToTrack(doc, file, idx))
          .filter((t): t is Track => Boolean(t));
      } catch {
        return [];
      }
    })
  );
  return resolved.flat().slice(0, limit);
}

export async function getArchiveFeaturedMusic(): Promise<{ tracks: Track[]; fromCache: boolean }> {
  const cacheKey = 'archive:featured:netlabels';
  const now = Date.now();
  const cached = await repos.chartCache.getValid(cacheKey, now);
  if (cached) {
    return { tracks: cached.payloadItems as Track[], fromCache: false };
  }

  try {
    const q = 'mediatype:audio AND collection:netlabels AND format:"VBR MP3"';
    const url =
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}` +
      '&fl[]=identifier,title,creator,genre,date&sort[]=downloads+desc&rows=10&output=json';
    const json = await fetchJsonWithTimeout<{ response?: { docs?: ArchiveSearchDoc[] } }>(url);
    const docs = Array.isArray(json.response?.docs) ? json.response!.docs! : [];
    const tracks = await resolveDocsToTracks(docs, 10);

    await repos.chartCache.put({
      cacheKey,
      source: 'archive',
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

export async function searchArchiveMusic(query: string, limit = 12): Promise<Track[]> {
  const safe = query.replace(/[()":]/g, ' ').trim();
  if (!safe) return [];

  const q = `mediatype:audio AND (collection:netlabels OR collection:audio_music OR collection:etree OR collection:opensource_audio) AND format:"VBR MP3" AND (${safe})`;
  const url =
    `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}` +
    '&fl[]=identifier,title,creator,genre,date&sort[]=downloads+desc&rows=8&output=json';

  const json = await fetchJsonWithTimeout<{ response?: { docs?: ArchiveSearchDoc[] } }>(url);
  const docs = Array.isArray(json.response?.docs) ? json.response!.docs! : [];
  return resolveDocsToTracks(docs, limit);
}

export function resetArchiveCacheForTests(): void {
  metadataCache.clear();
}
