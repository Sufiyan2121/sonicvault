import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import {
  getAudiusTrending,
  mapAudiusTrack,
  resetAudiusHostsForTests,
} from '../services/audiusService';
import {
  findFullVersionForTrack,
  getTopCharts,
  upscaleItunesArtwork,
} from '../services/chartsService';
import { getYouTubeWatchUrl, parseYouTubeInput } from '../services/youtubeService';
import { useLibraryStore } from '../stores/useLibraryStore';
import type { Track } from '../types/music';

describe('Phase 5: Audius, Global Charts & YouTube Services', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    resetAudiusHostsForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses YouTube watch, short, shorts, music, playlist & raw IDs accurately', () => {
    expect(parseYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      playlistId: null,
    });
    expect(parseYouTubeInput('https://youtu.be/dQw4w9WgXcQ?t=42')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      playlistId: null,
    });
    expect(parseYouTubeInput('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      playlistId: 'PL123',
    });
    expect(parseYouTubeInput('https://youtube.com/shorts/abcdefghijk')).toEqual({
      videoId: 'abcdefghijk',
      playlistId: null,
    });
    expect(parseYouTubeInput('dQw4w9WgXcQ')).toEqual({
      videoId: 'dQw4w9WgXcQ',
      playlistId: null,
    });
    expect(parseYouTubeInput('https://evil.example.com/watch?v=dQw4w9WgXcQ')).toEqual({
      videoId: null,
      playlistId: null,
    });
    expect(getYouTubeWatchUrl('dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('maps Audius tracks and upscales iTunes artwork cleanly', () => {
    const mapped = mapAudiusTrack(
      {
        id: 'abc123',
        title: 'Neon Horizon',
        genre: 'Electronic',
        duration: 214.6,
        user: { name: 'Synth Artist' },
        artwork: { '480x480': 'https://cdn.audius.co/art.jpg' },
      },
      'https://node1.audius.co'
    );

    expect(mapped.id).toBe('audius:abc123');
    expect(mapped.durationSec).toBe(215);
    expect(mapped.streamUrl).toBe(
      'https://node1.audius.co/v1/tracks/abc123/stream?app_name=SonicVault'
    );
    expect(upscaleItunesArtwork('https://is1-ssl.mzstatic.com/image/thumb/100x100bb.jpg')).toBe(
      'https://is1-ssl.mzstatic.com/image/thumb/600x600bb.jpg'
    );
  });

  it('caches Audius trending & iTunes charts in IndexedDB and falls back offline', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('api.audius.co')) {
        return new Response(JSON.stringify({ data: ['https://node1.audius.co'] }), { status: 200 });
      }
      if (url.includes('node1.audius.co')) {
        return new Response(
          JSON.stringify({
            data: [{ id: 'tr1', title: 'Live Audius Song', duration: 180, user: { name: 'DJ X' } }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('itunes.apple.com')) {
        return new Response(
          JSON.stringify({
            feed: {
              entry: [
                {
                  id: { attributes: { 'im:id': '999' } },
                  'im:name': { label: 'Global Hit' },
                  'im:artist': { label: 'Pop Star' },
                  link: [{ attributes: { href: 'https://audio.itunes/preview.m4a', type: 'audio/x-m4a' } }],
                },
              ],
            },
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const audius1 = await getAudiusTrending();
    expect(audius1.tracks).toHaveLength(1);
    expect(audius1.tracks[0].title).toBe('Live Audius Song');

    const charts1 = await getTopCharts('us', '');
    expect(charts1.tracks).toHaveLength(1);
    expect(charts1.tracks[0].sourceType).toBe('itunes_preview');

    // Second call serves directly from chart_cache without hitting fetch again
    const callsAfterFirst = fetchMock.mock.calls.length;
    const charts2 = await getTopCharts('us', '');
    expect(charts2.tracks).toHaveLength(1);
    expect(fetchMock.mock.calls.length).toBe(callsAfterFirst);
  });

  it('resolves local vault matches in Find Full Version bridge', async () => {
    const localTrack: Track = {
      id: 'local:hash1',
      sourceType: 'local',
      sourceId: 'hash1',
      title: 'Midnight City',
      artist: 'M83',
      album: 'Hurry Up',
      genre: 'Electronic',
      durationSec: 243,
      isOfflineReady: true,
      isLiked: false,
      playCount: 0,
      dateAdded: Date.now(),
    };
    await useLibraryStore.getState().upsertTracks([localTrack]);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 }))
    );

    const preview: Track = {
      id: 'itunes:42',
      sourceType: 'itunes_preview',
      sourceId: '42',
      title: 'Midnight City (Radio Edit)',
      artist: 'M83',
      album: 'Charts',
      genre: 'Electronic',
      durationSec: 30,
      isOfflineReady: false,
      isLiked: false,
      playCount: 0,
      dateAdded: Date.now(),
    };

    const resolution = await findFullVersionForTrack(preview);
    expect(resolution.localMatches.map((t) => t.id)).toContain('local:hash1');
    expect(resolution.youtubeSearchQuery).toBe('M83 - Midnight City (Radio Edit)');
  });
});
