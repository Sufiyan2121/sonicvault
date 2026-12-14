import { useLibraryStore } from '../stores/useLibraryStore';
import { useToastStore } from '../stores/useToastStore';
import type { Track } from '../types/music';
import { decodeHtmlEntities } from '../utils/trackMatching';

export function getYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId.trim())}`;
}

export async function copyYouTubeTrackLink(track: Pick<Track, 'sourceType' | 'sourceId' | 'title'>): Promise<boolean> {
  if (track.sourceType !== 'youtube' || !track.sourceId) return false;
  const watchUrl = getYouTubeWatchUrl(track.sourceId);

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(watchUrl);
    } else if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = watchUrl;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    useToastStore.getState().pushToast(`Copied YouTube link: ${watchUrl}`, 'success');
    return true;
  } catch {
    useToastStore.getState().pushToast(`YouTube link: ${watchUrl}`, 'info', 6000);
    return false;
  }
}

export interface ParsedYouTubeInput {
  videoId: string | null;
  playlistId: string | null;
}

export function parseYouTubeInput(rawInput: string): ParsedYouTubeInput {
  const trimmed = rawInput.trim();
  if (!trimmed) return { videoId: null, playlistId: null };

  // Raw 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return { videoId: trimmed, playlistId: null };
  }

  try {
    const normalized = trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (
      host !== 'youtube.com' &&
      host !== 'm.youtube.com' &&
      host !== 'music.youtube.com' &&
      host !== 'youtu.be'
    ) {
      return { videoId: null, playlistId: null };
    }

    const playlistId = url.searchParams.get('list');
    let videoId: string | null = null;

    if (host === 'youtu.be') {
      videoId = url.pathname.split('/').filter(Boolean)[0] ?? null;
    } else if (url.pathname.startsWith('/shorts/')) {
      videoId = url.pathname.split('/')[2] ?? null;
    } else if (url.pathname.startsWith('/embed/')) {
      videoId = url.pathname.split('/')[2] ?? null;
    } else {
      videoId = url.searchParams.get('v');
    }

    if (videoId && !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      videoId = null;
    }

    return { videoId, playlistId };
  } catch {
    return { videoId: null, playlistId: null };
  }
}

export async function createYouTubeTrackFromUrl(rawUrl: string): Promise<Track | null> {
  const { videoId } = parseYouTubeInput(rawUrl);
  if (!videoId) return null;

  const existing = useLibraryStore.getState().tracksById[`yt:${videoId}`];
  let title = existing?.title ?? `YouTube Track (${videoId})`;
  let artist = existing?.artist ?? 'YouTube';
  const artworkUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(oembedUrl);
    if (res.ok) {
      const meta = (await res.json()) as { title?: string; author_name?: string };
      if (meta.title?.trim()) title = meta.title.trim();
      if (meta.author_name?.trim()) artist = meta.author_name.trim();
    }
  } catch {
    // Fallback to videoId title cleanly if offline or oEmbed throttled
  }

  const track: Track = {
    id: `yt:${videoId}`,
    sourceType: 'youtube',
    sourceId: videoId,
    title,
    artist,
    album: 'YouTube Mode',
    genre: 'YouTube',
    durationSec: existing?.durationSec ?? 0,
    artworkUrl,
    fileFormat: 'YT',
    isOfflineReady: false,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? Date.now(),
    lastPlayedAt: existing?.lastPlayedAt,
  };

  await useLibraryStore.getState().upsertTracks([track]);
  return track;
}

interface YtSearchApiItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
  };
}

export async function searchYouTubeWithKey(
  query: string,
  apiKey: string,
  maxResults = 12
): Promise<Track[]> {
  const trimmedKey = apiKey.trim();
  const trimmedQuery = query.trim();
  if (!trimmedKey || !trimmedQuery) return [];

  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=${maxResults}&q=${encodeURIComponent(
    trimmedQuery
  )}&key=${encodeURIComponent(trimmedKey)}`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube API error (${res.status})`);
  }

  const data = (await res.json()) as { items?: YtSearchApiItem[] };
  const items = Array.isArray(data.items) ? data.items : [];
  const now = Date.now();

  return items
    .map((item): Track | null => {
      const videoId = item.id?.videoId;
      if (!videoId) return null;
      const existing = useLibraryStore.getState().tracksById[`yt:${videoId}`];
      return {
        id: `yt:${videoId}`,
        sourceType: 'youtube',
        sourceId: videoId,
        title: item.snippet?.title ? decodeHtmlEntities(item.snippet.title.trim()) : 'YouTube Track',
        artist: item.snippet?.channelTitle ? decodeHtmlEntities(item.snippet.channelTitle.trim()) : 'YouTube',
        album: 'YouTube Search',
        genre: 'YouTube',
        durationSec: existing?.durationSec ?? 0,
        artworkUrl:
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        fileFormat: 'YT',
        isOfflineReady: false,
        isLiked: existing?.isLiked ?? false,
        playCount: existing?.playCount ?? 0,
        dateAdded: existing?.dateAdded ?? now,
        lastPlayedAt: existing?.lastPlayedAt,
      };
    })
    .filter((t): t is Track => Boolean(t));
}

export async function testYouTubeApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  try {
    const results = await searchYouTubeWithKey('lofi hip hop', apiKey, 1);
    return results.length > 0
      ? { ok: true, message: 'YouTube Data API v3 key verified!' }
      : { ok: true, message: 'Key accepted by Google API.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Invalid or restricted API key',
    };
  }
}
