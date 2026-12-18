import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import {
  checkConverterHealth,
  convertYouTubeToVault,
  getConverterApiBaseUrl,
  searchYouTubeViaConverter,
} from '../services/converterService';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { normalizeArtworkUrl } from '../utils/artworkCache';

describe('YouTube-to-MP3 Converter Service', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('resolves converter URL from settings with trailing slash stripped', async () => {
    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com///',
    });
    expect(getConverterApiBaseUrl()).toBe('https://sonicvault-converter.onrender.com');
  });

  it('checks converter backend health and handles offline responses', async () => {
    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          ok: true,
          ytdlpVersion: '2026.12.01',
          ffmpegAvailable: true,
        }),
      })
    );

    const online = await checkConverterHealth();
    expect(online.online).toBe(true);
    expect(online.ytdlpVersion).toBe('2026.12.01');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network down')));
    const offline = await checkConverterHealth();
    expect(offline.configured).toBe(true);
    expect(offline.online).toBe(false);
  });

  it('searches YouTube via converter API and preserves existing offline flags', async () => {
    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com',
    });

    await useLibraryStore.getState().upsertTracks([
      {
        id: 'yt:dQw4w9WgXcQ',
        sourceType: 'youtube',
        sourceId: 'dQw4w9WgXcQ',
        title: 'Existing Offline Track',
        artist: 'Artist',
        album: 'YouTube MP3',
        genre: 'YouTube',
        durationSec: 212,
        fileFormat: 'MP3',
        bitrateKbps: 320,
        isOfflineReady: true,
        isLiked: true,
        playCount: 3,
        dateAdded: 1000,
      },
    ]);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          items: [
            {
              videoId: 'dQw4w9WgXcQ',
              title: 'Fresh Search Title',
              artist: 'Channel Name',
              durationSec: 212,
              artworkUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
              watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            },
          ],
        }),
      })
    );

    const results = await searchYouTubeViaConverter('test song');
    expect(results).toHaveLength(1);
    expect(results[0].isOfflineReady).toBe(true);
    expect(results[0].isLiked).toBe(true);
    expect(results[0].fileFormat).toBe('MP3');
  });

  it('converts a YouTube link to MP3 and saves audio + metadata into IndexedDB Offline Vault', async () => {
    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com',
    });

    // Force polling path cleanly inside jsdom tests
    vi.stubGlobal('EventSource', undefined);

    const mp3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/converter/jobs')) {
        return new Response(
          JSON.stringify({
            id: 'job-abc',
            videoId: 'dQw4w9WgXcQ',
            bitrate: '320k',
            stage: 'ready',
            progress: 100,
            title: 'Never Gonna Give You Up',
            artist: 'Rick Astley',
            durationSec: 213,
            artworkUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
            error: null,
            ready: true,
          }),
          { status: 202, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/converter/jobs/job-abc/file')) {
        return new Response(mp3Bytes, {
          status: 200,
          headers: {
            'Content-Type': 'audio/mpeg',
            'X-Track-Title': encodeURIComponent('Never Gonna Give You Up'),
            'X-Track-Artist': encodeURIComponent('Rick Astley'),
            'X-Track-Duration': '213',
          },
        });
      }
      // Artwork fetch fails gracefully
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const progressUpdates: number[] = [];
    const saved = await convertYouTubeToVault({
      urlOrId: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      bitrate: '320k',
      onProgress: (snap) => progressUpdates.push(snap.progress),
    });

    expect(saved.id).toBe('yt:dQw4w9WgXcQ');
    expect(saved.isOfflineReady).toBe(true);
    expect(saved.fileFormat).toBe('MP3');
    expect(saved.bitrateKbps).toBe(320);
    expect(progressUpdates).toContain(100);

    const storedTrack = await db.tracks.get('yt:dQw4w9WgXcQ');
    const storedAudio = await db.audio_blobs.get('yt:dQw4w9WgXcQ');
    expect(storedTrack?.isOfflineReady).toBe(true);
    expect(storedAudio?.byteSize).toBe(mp3Bytes.byteLength);
    expect(useLibraryStore.getState().tracksById['yt:dQw4w9WgXcQ']?.isOfflineReady).toBe(true);
  });

  it('converts a YouTube track via RapidAPI + Render CORS proxy and saves it to Offline Vault', async () => {
    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com',
      rapidApiKey: 'test-rapid-key-123',
      rapidApiHost: 'youtube-mp3-audio-video-downloader.p.rapidapi.com',
    });

    const mp3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x02]);
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('youtube.com/oembed')) {
        return new Response(
          JSON.stringify({ title: 'Ashke', author_name: 'Karan Aujla' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('youtube-mp3-audio-video-downloader.p.rapidapi.com/get_mp3_download_link/Pd1yGW_g2T8')) {
        expect((init?.headers as Record<string, string>)['x-rapidapi-key']).toBe('test-rapid-key-123');
        return new Response(
          JSON.stringify({
            file: 'https://s5-audio.12388101.xyz/dl_Pd1yGW_g2T8.mp3',
            reserved_file: 'https://s5-audio.postixx.de/dl_Pd1yGW_g2T8.mp3',
          }),
          { status: 200, headers: { 'Content-Type': 'text/html; charset=UTF-8' } }
        );
      }
      if (url.includes('/api/converter/proxy-status?')) {
        return new Response(JSON.stringify({ ready: true, status: 200 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/converter/proxy-audio?')) {
        return new Response(mp3Bytes, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const saved = await convertYouTubeToVault({
      urlOrId: 'https://www.youtube.com/watch?v=Pd1yGW_g2T8',
      bitrate: '192k',
    });

    expect(saved.id).toBe('yt:Pd1yGW_g2T8');
    expect(saved.title).toBe('Ashke');
    expect(saved.artist).toBe('Karan Aujla');
    expect(saved.isOfflineReady).toBe(true);
    expect(saved.fileFormat).toBe('MP3');

    const storedAudio = await db.audio_blobs.get('yt:Pd1yGW_g2T8');
    expect(storedAudio?.byteSize).toBe(mp3Bytes.byteLength);
  });

  it('normalizes 4:3 letterboxed YouTube thumbnails to 16:9 bar-free mqdefault thumbnails', () => {
    expect(normalizeArtworkUrl('https://i.ytimg.com/vi/Pd1yGW_g2T8/hqdefault.jpg')).toBe(
      'https://i.ytimg.com/vi/Pd1yGW_g2T8/mqdefault.jpg'
    );
    expect(
      normalizeArtworkUrl('https://i.ytimg.com/vi_webp/Pd1yGW_g2T8/sddefault.webp?sqp=123')
    ).toBe('https://i.ytimg.com/vi/Pd1yGW_g2T8/mqdefault.jpg');
    expect(normalizeArtworkUrl('https://example.com/album-cover.jpg')).toBe(
      'https://example.com/album-cover.jpg'
    );
  });
});
