import { db } from '../db/database';
import { repos } from '../db/repositories';
import { requestPersistentStorage } from '../db/storageQuota';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useToastStore } from '../stores/useToastStore';
import type { Track } from '../types/music';
import { invalidateCachedArtworkUrl, normalizeArtworkUrl } from '../utils/artworkCache';
import { processEmbeddedArtwork } from '../utils/artworkColor';
import { getYouTubeWatchUrl, parseYouTubeInput } from './youtubeService';

export const DEFAULT_RAPIDAPI_HOST = 'youtube-mp3-audio-video-downloader.p.rapidapi.com';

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
  rapidApiConfigured?: boolean;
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
  const settings = useSettingsStore.getState().settings;
  const rapidApiConfigured = Boolean(settings.rapidApiKey?.trim());
  const baseUrl = getConverterApiBaseUrl(overrideUrl);

  if (baseUrl === null) {
    return {
      configured: rapidApiConfigured,
      online: false,
      baseUrl: null,
      ytdlpVersion: null,
      ffmpegAvailable: false,
      rapidApiConfigured,
      message: rapidApiConfigured
        ? 'RapidAPI key is set, but add your Render Backend URL in Settings for CORS-safe MP3 downloads.'
        : 'Set your Render Converter URL and RapidAPI Key in Settings to enable in-app MP3 conversion.',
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
      if (rapidApiConfigured && res.ok !== undefined) {
        return {
          configured: true,
          online: true,
          baseUrl,
          ytdlpVersion: data.ytdlpVersion ?? null,
          ffmpegAvailable: Boolean(data.ffmpegAvailable),
          rapidApiConfigured: true,
          message: 'RapidAPI + Render Proxy ready.',
        };
      }
      const detail = data.ytdlpError || data.ffmpegError;
      return {
        configured: true,
        online: false,
        baseUrl,
        ytdlpVersion: data.ytdlpVersion ?? null,
        ffmpegAvailable: Boolean(data.ffmpegAvailable),
        rapidApiConfigured,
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
      rapidApiConfigured,
      message: rapidApiConfigured
        ? 'RapidAPI + Render Proxy online.'
        : `Converter online (yt-dlp ${data.ytdlpVersion ?? 'ready'}).`,
    };
  } catch {
    return {
      configured: true,
      online: false,
      baseUrl,
      ytdlpVersion: null,
      ffmpegAvailable: false,
      rapidApiConfigured,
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
      artworkUrl:
        normalizeArtworkUrl(entry.artworkUrl) ||
        `https://i.ytimg.com/vi/${entry.videoId}/mqdefault.jpg`,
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

async function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('Conversion cancelled', 'AbortError');
  }
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Conversion cancelled', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchYouTubeOembedMeta(
  videoId: string,
  existing: Track | undefined,
  signal?: AbortSignal
): Promise<{ title: string; artist: string; artworkUrl: string }> {
  let title = existing?.title ?? `YouTube Track (${videoId})`;
  let artist = existing?.artist ?? 'YouTube';
  const artworkUrl =
    normalizeArtworkUrl(existing?.artworkUrl) ||
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

  if (!existing || existing.title.startsWith('YouTube Track (')) {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        getYouTubeWatchUrl(videoId)
      )}&format=json`;
      const res = await fetch(oembedUrl, { signal });
      if (res.ok) {
        const meta = (await res.json()) as { title?: string; author_name?: string };
        if (meta.title?.trim()) title = meta.title.trim();
        if (meta.author_name?.trim()) artist = meta.author_name.trim();
      }
    } catch {
      // Fall back to existing metadata
    }
  }

  return { title, artist, artworkUrl };
}

async function saveMp3BlobToVault(params: {
  videoId: string;
  bitrate: ConverterBitrate;
  audioBlob: Blob;
  title: string;
  artist: string;
  durationSec: number;
  artworkUrl: string;
  existing?: Track;
  signal?: AbortSignal;
}): Promise<Track> {
  const {
    videoId,
    bitrate,
    audioBlob,
    title,
    artist,
    durationSec,
    artworkUrl,
    existing,
    signal,
  } = params;
  const trackId = `yt:${videoId}`;

  if (audioBlob.size === 0) {
    throw new Error('Converted MP3 was empty.');
  }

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
    sourceId: videoId,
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
  void requestPersistentStorage()
    .then(() => useSettingsStore.getState().refreshQuota())
    .catch(() => {});

  useToastStore
    .getState()
    .pushToast(
      `Converted "${savedTrack.title}" to MP3 (${(audioBlob.size / (1024 * 1024)).toFixed(1)} MB) & saved to Offline Vault`,
      'success'
    );

  return savedTrack;
}

async function convertViaRapidApi(params: {
  videoId: string;
  bitrate: ConverterBitrate;
  rapidApiKey: string;
  rapidApiHost: string;
  baseUrl: string | null;
  existing?: Track;
  signal?: AbortSignal;
  onProgress?: (snapshot: ConverterJobSnapshot) => void;
}): Promise<Track> {
  const {
    videoId,
    bitrate,
    rapidApiKey,
    rapidApiHost,
    baseUrl,
    existing,
    signal,
    onProgress,
  } = params;

  const emit = (stage: ConverterStage, progress: number, title: string, artist: string, artworkUrl: string) => {
    onProgress?.({
      id: `rapid:${videoId}`,
      videoId,
      bitrate,
      stage,
      progress,
      title,
      artist,
      durationSec: existing?.durationSec ?? 0,
      artworkUrl,
      error: null,
      ready: stage === 'ready',
    });
  };

  emit(
    'inspecting',
    8,
    existing?.title ?? `YouTube Track (${videoId})`,
    existing?.artist ?? 'YouTube',
    normalizeArtworkUrl(existing?.artworkUrl) ?? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
  );

  const meta = await fetchYouTubeOembedMeta(videoId, existing, signal);
  emit('downloading', 18, meta.title, meta.artist, meta.artworkUrl);

  const query = new URLSearchParams({ wait_until_the_file_is_ready: 'false' });
  if (bitrate === '128k') {
    query.set('quality', 'low');
  }

  const endpointUrl = `https://${rapidApiHost}/get_mp3_download_link/${encodeURIComponent(
    videoId
  )}?${query.toString()}`;

  const apiRes = await fetch(endpointUrl, {
    method: 'GET',
    headers: {
      'x-rapidapi-key': rapidApiKey,
      'x-rapidapi-host': rapidApiHost,
    },
    signal,
  });

  const rawBody = await apiRes.text();
  if (!apiRes.ok) {
    if (apiRes.status === 401 || apiRes.status === 403) {
      throw new Error('RapidAPI rejected the key or subscription. Check your RapidAPI Key in Settings.');
    }
    if (apiRes.status === 429) {
      throw new Error('RapidAPI monthly free quota reached (HTTP 429).');
    }
    throw new Error(`RapidAPI error (${apiRes.status}): ${rawBody.slice(0, 140)}`);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    throw new Error('RapidAPI returned an unexpected non-JSON response.');
  }

  const candidates = [
    payload.file,
    payload.reserved_file,
    payload.link,
    payload.mp3_url,
    payload.download_url,
  ].filter((v): v is string => typeof v === 'string' && v.startsWith('https://'));

  if (candidates.length === 0) {
    const errMsg = typeof payload.error === 'string' ? payload.error : 'RapidAPI did not return an MP3 file link.';
    throw new Error(errMsg);
  }

  if (baseUrl === null) {
    throw new Error('Add your Render Backend URL in Settings so SonicVault can download the RapidAPI MP3 cleanly.');
  }

  let readyUrl: string | null = null;
  const maxAttempts = 75;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const pct = Math.min(90, 26 + Math.round((attempt / maxAttempts) * 60));
    emit('converting', pct, meta.title, meta.artist, meta.artworkUrl);

    for (const candidate of candidates) {
      try {
        const statusRes = await fetch(
          `${baseUrl}/api/converter/proxy-status?url=${encodeURIComponent(candidate)}`,
          { signal }
        );
        if (statusRes.ok) {
          const statusJson = (await statusRes.json()) as { ready?: boolean };
          if (statusJson.ready) {
            readyUrl = candidate;
            break;
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
      }
    }

    if (readyUrl) break;
    await abortableSleep(4000, signal);
  }

  if (!readyUrl) {
    throw new Error('RapidAPI MP3 encoding timed out before the file became downloadable.');
  }

  emit('saving', 94, meta.title, meta.artist, meta.artworkUrl);

  const fileRes = await fetch(
    `${baseUrl}/api/converter/proxy-audio?url=${encodeURIComponent(readyUrl)}`,
    { signal }
  );
  if (!fileRes.ok) {
    throw new Error(`Failed to download MP3 via Render proxy (${fileRes.status}).`);
  }

  const audioBlob = await fileRes.blob();
  const savedTrack = await saveMp3BlobToVault({
    videoId,
    bitrate,
    audioBlob,
    title: meta.title,
    artist: meta.artist,
    durationSec: existing?.durationSec ?? 0,
    artworkUrl: meta.artworkUrl,
    existing,
    signal,
  });

  emit('ready', 100, savedTrack.title, savedTrack.artist, meta.artworkUrl);
  return savedTrack;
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
  const settings = useSettingsStore.getState().settings;
  const rapidApiKey = settings.rapidApiKey?.trim();
  const rapidApiHost = settings.rapidApiHost?.trim() || DEFAULT_RAPIDAPI_HOST;

  if (rapidApiKey) {
    return convertViaRapidApi({
      videoId: parsed.videoId,
      bitrate,
      rapidApiKey,
      rapidApiHost,
      baseUrl,
      existing,
      signal,
      onProgress,
    });
  }

  if (baseUrl === null) {
    throw new Error('Configure your Render Backend URL and RapidAPI Key in Settings.');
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
  const title = decodeHeaderText(fileRes.headers.get('X-Track-Title'), completedJob.title);
  const artist = decodeHeaderText(fileRes.headers.get('X-Track-Artist'), completedJob.artist);
  const headerDur = Number(fileRes.headers.get('X-Track-Duration') || 0);
  const durationSec = headerDur > 0 ? headerDur : completedJob.durationSec || existing?.durationSec || 0;
  const artworkUrl =
    normalizeArtworkUrl(completedJob.artworkUrl) ||
    normalizeArtworkUrl(existing?.artworkUrl) ||
    `https://i.ytimg.com/vi/${parsed.videoId}/mqdefault.jpg`;

  const savedTrack = await saveMp3BlobToVault({
    videoId: parsed.videoId,
    bitrate,
    audioBlob,
    title,
    artist,
    durationSec,
    artworkUrl,
    existing,
    signal,
  });

  onProgress?.({
    ...completedJob,
    stage: 'ready',
    progress: 100,
    title: savedTrack.title,
    artist: savedTrack.artist,
  });

  return savedTrack;
}
