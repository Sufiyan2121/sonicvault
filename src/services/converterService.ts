import { db } from '../db/database';
import { repos } from '../db/repositories';
import { requestPersistentStorage } from '../db/storageQuota';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useToastStore } from '../stores/useToastStore';
import type { Track } from '../types/music';
import { invalidateCachedArtworkUrl } from '../utils/artworkCache';
import { processEmbeddedArtwork } from '../utils/artworkColor';
import { getYouTubeWatchUrl, parseYouTubeInput } from './youtubeService';

export type ConverterBitrate = '128k' | '192k' | '320k';

export type ConverterStage =
  | 'queued'
  | 'inspecting'
  | 'downloading'
  | 'converting'
  | 'saving'
  | 'ready'
  | 'error'
  | 'cancelled';

export interface ConverterJobSnapshot {
  id: string;
  videoId: string;
  bitrate: ConverterBitrate;
  stage: ConverterStage;
  progress: number;
  title: string;
  artist: string;
  durationSec: number;
  artworkUrl: string;
  error: string | null;
  ready: boolean;
}

export interface ConverterHealthResult {
  configured: boolean;
  online: boolean;
  baseUrl: string | null;
  ytdlpVersion: string | null;
  ffmpegAvailable: boolean;
  message: string;
}

interface SearchApiEntry {
  videoId: string;
  title: string;
  artist: string;
  durationSec: number;
  artworkUrl: string;
  watchUrl: string;
}

function normalizeBaseUrl(raw?: string): string | null {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function getConverterApiBaseUrl(overrideUrl?: string): string | null {
  if (overrideUrl !== undefined) {
    return normalizeBaseUrl(overrideUrl);
  }

  const settingUrl = normalizeBaseUrl(useSettingsStore.getState().settings.converterApiUrl);
  if (settingUrl) return settingUrl;

  const envUrl = normalizeBaseUrl(import.meta.env.VITE_CONVERTER_API_URL as string | undefined);
  if (envUrl) return envUrl;

  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return '';
  }

  return null;
}

export async function checkConverterHealth(
  overrideUrl?: string
): Promise<ConverterHealthResult> {
  const baseUrl = getConverterApiBaseUrl(overrideUrl);
  if (baseUrl === null) {
    return {
      configured: false,
      online: false,
      baseUrl: null,
      ytdlpVersion: null,
      ffmpegAvailable: false,
      message: 'Set your Render Converter URL in Settings to enable in-app MP3 conversion.',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 65_000);

  try {
    const res = await fetch(`${baseUrl}/api/converter/health`, {
      signal: controller.signal,
    });
    const data = (await res.json()) as {
      ok?: boolean;
      ytdlpVersion?: string | null;
      ytdlpError?: string | null;
      ffmpegAvailable?: boolean;
      ffmpegError?: string | null;
    };

    if (!res.ok || !data.ok) {
      const detail = data.ytdlpError || data.ffmpegError;
      return {
        configured: true,
        online: false,
        baseUrl,
        ytdlpVersion: data.ytdlpVersion ?? null,
        ffmpegAvailable: Boolean(data.ffmpegAvailable),
        message: detail
          ? `Converter server error: ${detail}`
          : 'Converter server responded, but yt-dlp or ffmpeg is unavailable.',
      };
    }

    return {
      configured: true,
      online: true,
      baseUrl,
      ytdlpVersion: data.ytdlpVersion ?? null,
      ffmpegAvailable: Boolean(data.ffmpegAvailable),
      message: `Converter online (yt-dlp ${data.ytdlpVersion ?? 'ready'}).`,
    };
  } catch {
    return {
      configured: true,
      online: false,
      baseUrl,
      ytdlpVersion: null,
      ffmpegAvailable: false,
      message: 'Could not reach converter backend (server may be asleep or offline).',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function searchYouTubeViaConverter(
  query: string,
  limit = 10,
  overrideUrl?: string
): Promise<Track[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];

  const baseUrl = getConverterApiBaseUrl(overrideUrl);
  if (baseUrl === null) return [];

  const res = await fetch(
    `${baseUrl}/api/converter/search?q=${encodeURIComponent(cleanQuery)}&limit=${encodeURIComponent(String(limit))}`
  );
  if (!res.ok) {
    throw new Error(`Converter search failed (${res.status})`);
  }

  const data = (await res.json()) as { items?: SearchApiEntry[] };
  const items = Array.isArray(data.items) ? data.items : [];
  const existingTracks = useLibraryStore.getState().tracksById;
  const now = Date.now();

  return items.map((entry) => {
    const id = `yt:${entry.videoId}`;
    const existing = existingTracks[id];
    return {
      id,
      sourceType: 'youtube',
      sourceId: entry.videoId,
      title: entry.title || `YouTube Track (${entry.videoId})`,
      artist: entry.artist || 'YouTube',
      album: existing?.album ?? 'YouTube Search',
      genre: existing?.genre ?? 'YouTube',
      durationSec: entry.durationSec || existing?.durationSec || 0,
      artworkUrl: entry.artworkUrl || `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`,
      fileFormat: existing?.isOfflineReady ? existing.fileFormat || 'MP3' : 'YT',
      bitrateKbps: existing?.bitrateKbps,
      isOfflineReady: existing?.isOfflineReady ?? false,
      isLiked: existing?.isLiked ?? false,
      playCount: existing?.playCount ?? 0,
      dateAdded: existing?.dateAdded ?? now,
      lastPlayedAt: existing?.lastPlayedAt,
    };
  });
}

async function waitForJobCompletion(
  baseUrl: string,
  initialJob: ConverterJobSnapshot,
  onProgress: (job: ConverterJobSnapshot) => void,
  signal?: AbortSignal
): Promise<ConverterJobSnapshot> {
  if (initialJob.stage === 'ready') return initialJob;
  if (initialJob.stage === 'error' || initialJob.stage === 'cancelled') {
    throw new Error(initialJob.error || 'Conversion failed.');
  }

  const pollUntilDone = async (): Promise<ConverterJobSnapshot> => {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Conversion cancelled', 'AbortError');
      }
      await new Promise((resolve) => window.setTimeout(resolve, 900));
      if (signal?.aborted) {
        throw new DOMException('Conversion cancelled', 'AbortError');
      }

      const res = await fetch(`${baseUrl}/api/converter/jobs/${encodeURIComponent(initialJob.id)}`, {
        signal,
      });
      if (!res.ok) {
        throw new Error(`Lost connection to conversion job (${res.status})`);
      }
      const snap = (await res.json()) as ConverterJobSnapshot;
      onProgress(snap);
      if (snap.stage === 'ready') return snap;
      if (snap.stage === 'error' || snap.stage === 'cancelled') {
        throw new Error(snap.error || 'Conversion failed.');
      }
    }
  };

  if (typeof EventSource === 'undefined') {
    return pollUntilDone();
  }

  return new Promise<ConverterJobSnapshot>((resolve, reject) => {
    const eventsUrl = `${baseUrl}/api/converter/jobs/${encodeURIComponent(initialJob.id)}/events`;
    const es = new EventSource(eventsUrl);
    let settled = false;

    const cleanup = () => {
      es.close();
      signal?.removeEventListener('abort', onAbort);
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Conversion cancelled', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });

    es.onmessage = (event) => {
      if (settled) return;
      try {
        const snap = JSON.parse(event.data) as ConverterJobSnapshot;
        onProgress(snap);
        if (snap.stage === 'ready') {
          settled = true;
          cleanup();
          resolve(snap);
        } else if (snap.stage === 'error' || snap.stage === 'cancelled') {
          settled = true;
          cleanup();
          reject(new Error(snap.error || 'Conversion failed.'));
        }
      } catch {
        // Ignore malformed frame
      }
    };

    es.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      void pollUntilDone().then(resolve, reject);
    };
  });
}

function decodeHeaderText(raw: string | null, fallback: string): string {
  if (!raw) return fallback;
  try {
    return decodeURIComponent(raw).trim() || fallback;
  } catch {
    return raw.trim() || fallback;
  }
}

export async function convertYouTubeToVault(params: {
  urlOrId: string;
  bitrate?: ConverterBitrate;
  overrideBaseUrl?: string;
  signal?: AbortSignal;
  onProgress?: (snapshot: ConverterJobSnapshot) => void;
}): Promise<Track> {
  const { urlOrId, bitrate = '192k', overrideBaseUrl, signal, onProgress } = params;
  const parsed = parseYouTubeInput(urlOrId);
  if (!parsed.videoId) {
    throw new Error('Paste a valid YouTube link or 11-character video ID.');
  }

  const trackId = `yt:${parsed.videoId}`;
  const existing = useLibraryStore.getState().tracksById[trackId];
  if (existing?.isOfflineReady) {
    const existingBlob = await repos.blobs.getAudio(trackId);
    if (existingBlob) {
      useToastStore
        .getState()
        .pushToast(`"${existing.title}" is already saved in your Offline Vault`, 'info');
      return existing;
    }
  }

  const baseUrl = getConverterApiBaseUrl(overrideBaseUrl);
  if (baseUrl === null) {
    throw new Error('Converter URL is not configured. Add your Render backend URL in Settings.');
  }

  const watchUrl = getYouTubeWatchUrl(parsed.videoId);
  const createRes = await fetch(`${baseUrl}/api/converter/jobs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: watchUrl, bitrate }),
    signal,
  });

  if (!createRes.ok) {
    let message = `Converter error (${createRes.status})`;
    try {
      const errBody = (await createRes.json()) as { error?: string };
      if (errBody.error) message = errBody.error;
    } catch {
      // Ignore JSON error parse failure
    }
    throw new Error(message);
  }

  const initialJob = (await createRes.json()) as ConverterJobSnapshot;
  onProgress?.(initialJob);

  const onAbortCancelServer = () => {
    void fetch(`${baseUrl}/api/converter/jobs/${encodeURIComponent(initialJob.id)}`, {
      method: 'DELETE',
    }).catch(() => {});
  };
  signal?.addEventListener('abort', onAbortCancelServer, { once: true });

  let completedJob: ConverterJobSnapshot;
  try {
    completedJob = await waitForJobCompletion(
      baseUrl,
      initialJob,
      (snap) => onProgress?.(snap),
      signal
    );
  } finally {
    signal?.removeEventListener('abort', onAbortCancelServer);
  }

  onProgress?.({
    ...completedJob,
    stage: 'saving',
    progress: 96,
  });

  const fileRes = await fetch(
    `${baseUrl}/api/converter/jobs/${encodeURIComponent(completedJob.id)}/file`,
    { signal }
  );
  if (!fileRes.ok) {
    throw new Error(`Failed to download converted MP3 (${fileRes.status})`);
  }

  const audioBlob = await fileRes.blob();
  if (audioBlob.size === 0) {
    throw new Error('Converted MP3 was empty.');
  }

  const title = decodeHeaderText(fileRes.headers.get('X-Track-Title'), completedJob.title);
  const artist = decodeHeaderText(fileRes.headers.get('X-Track-Artist'), completedJob.artist);
  const headerDur = Number(fileRes.headers.get('X-Track-Duration') || 0);
  const durationSec = headerDur > 0 ? headerDur : completedJob.durationSec || existing?.durationSec || 0;
  const artworkUrl =
    completedJob.artworkUrl || existing?.artworkUrl || `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`;

  let dominantColor = existing?.dominantColor;
  try {
    const artRes = await fetch(artworkUrl, { signal });
    if (artRes.ok) {
      const artBuf = new Uint8Array(await artRes.arrayBuffer());
      const processed = await processEmbeddedArtwork(
        artBuf,
        artRes.headers.get('content-type') || 'image/jpeg'
      );
      if (processed) {
        await repos.blobs.putArtwork({
          trackId,
          imageData: processed.imageData,
          dominantColor: processed.dominantColor,
          byteSize: processed.byteSize,
        });
        invalidateCachedArtworkUrl(trackId);
        dominantColor = processed.dominantColor;
      }
    }
  } catch {
    // Artwork offline caching is optional
  }

  const now = Date.now();
  const bitrateNum = Number.parseInt(bitrate, 10) || 192;
  const savedTrack: Track = {
    id: trackId,
    sourceType: 'youtube',
    sourceId: parsed.videoId,
    title,
    artist,
    album:
      existing?.album && existing.album !== 'YouTube Mode' && existing.album !== 'YouTube Search'
        ? existing.album
        : 'YouTube MP3',
    genre: existing?.genre ?? 'YouTube',
    durationSec,
    artworkUrl,
    dominantColor,
    bitrateKbps: bitrateNum,
    fileFormat: 'MP3',
    isOfflineReady: true,
    isLiked: existing?.isLiked ?? false,
    playCount: existing?.playCount ?? 0,
    dateAdded: existing?.dateAdded ?? now,
    lastPlayedAt: existing?.lastPlayedAt,
  };

  await db.transaction('rw', [db.tracks, db.audio_blobs], async () => {
    await db.tracks.put(savedTrack);
    await db.audio_blobs.put({
      trackId,
      audioData: audioBlob,
      mimeType: 'audio/mpeg',
      byteSize: audioBlob.size,
      savedAt: now,
    });
  });

  await useLibraryStore.getState().upsertTracks([savedTrack]);
  void requestPersistentStorage().then(() => useSettingsStore.getState().refreshQuota());

  onProgress?.({
    ...completedJob,
    stage: 'ready',
    progress: 100,
    title: savedTrack.title,
    artist: savedTrack.artist,
  });

  useToastStore
    .getState()
    .pushToast(
      `Converted "${savedTrack.title}" to MP3 (${(audioBlob.size / (1024 * 1024)).toFixed(1)} MB) & saved to Offline Vault`,
      'success'
    );

  return savedTrack;
}
