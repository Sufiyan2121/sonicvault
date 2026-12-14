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
});
