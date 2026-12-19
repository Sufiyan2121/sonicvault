import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { fetchLyricsForTrack } from '../services/lyricsService';
import type { Track } from '../types/music';
import {
  buildLyricsSignatureKey,
  cleanMetadataForLyrics,
  findActiveLyricIndex,
  parseLrcTimestamps,
} from '../utils/lrcParser';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import {
  fetchSameVibeRecommendations,
  interleaveSmartRecommendations,
  isRecordLabelChannel,
  selectSameVibeCandidates,
} from '../utils/smartShuffle';

describe('Phase 6: LRC Parser, Synced Lyrics Cache & Smart Shuffle', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('parses synced LRC timestamps including multi-timestamp lines and resolves active line index', () => {
    const raw = `
[00:15.50]Second verse
[00:05.00][00:30.25]Repeated chorus
[00:10.00]
`;
    const lines = parseLrcTimestamps(raw);
    expect(lines).toEqual([
      { timeSec: 5, text: 'Repeated chorus' },
      { timeSec: 15.5, text: 'Second verse' },
      { timeSec: 30.25, text: 'Repeated chorus' },
    ]);

    expect(findActiveLyricIndex(lines, 2)).toBe(-1);
    expect(findActiveLyricIndex(lines, 6)).toBe(0);
    expect(findActiveLyricIndex(lines, 16)).toBe(1);
    expect(findActiveLyricIndex(lines, 31)).toBe(2);
  });

  it('normalizes noisy titles/artists and caches LRCLIB responses in IndexedDB', async () => {
    expect(cleanMetadataForLyrics('Midnight City (Official Video) [HD]')).toBe('Midnight City');
    expect(buildLyricsSignatureKey('Karan Aujla - Topic', 'Ashke (Official Audio)')).toBe(
      'karan aujla::ashke'
    );

    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          trackName: 'Midnight City',
          artistName: 'M83',
          syncedLyrics: '[00:08.00]Waiting in a car\n[00:12.00]Waiting for a ride in the dark',
          plainLyrics: 'Waiting in a car\nWaiting for a ride in the dark',
          instrumental: false,
        }),
        { status: 200 }
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const track: Track = {
      id: 'local:test',
      sourceType: 'local',
      sourceId: 'test',
      title: 'Midnight City (Official Video)',
      artist: 'M83',
      album: 'Hurry Up',
      genre: 'Electronic',
      durationSec: 243,
      isOfflineReady: true,
      isLiked: false,
      playCount: 0,
      dateAdded: Date.now(),
    };

    const first = await fetchLyricsForTrack(track);
    expect(first.fromCache).toBe(false);
    expect(first.syncedLines).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const second = await fetchLyricsForTrack(track);
    expect(second.fromCache).toBe(true);
    expect(second.syncedLines).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('interleaves Smart Shuffle recommendations every N tracks cleanly', () => {
    const base = ['t1', 't2', 't3', 't4', 't5', 't6'];
    const recs = ['r1', 'r2', 'r3'];
    expect(interleaveSmartRecommendations(base, recs, 3)).toEqual([
      't1',
      't2',
      't3',
      'r1',
      't4',
      't5',
      't6',
      'r2',
      'r3',
    ]);
  });

  it('picks same-artist / same-vibe recommendations while skipping duplicate titles & previews', () => {
    const seed: Track = {
      id: 'yt:ashke',
      sourceType: 'youtube',
      sourceId: 'ashke',
      title: 'Ashke (Music Video) Karan Aujla',
      artist: 'Karan Aujla',
      album: 'Single',
      genre: 'YouTube',
      durationSec: 210,
      isOfflineReady: false,
      isLiked: false,
      playCount: 0,
      dateAdded: Date.now(),
    };

    const duplicateLyrics: Track = {
      ...seed,
      id: 'yt:ashke-lyrics',
      sourceId: 'ashke-lyrics',
      title: 'Ashke (Lyrics) - Karan Aujla',
    };
    const sameArtistYt: Track = {
      ...seed,
      id: 'yt:softly',
      sourceId: 'softly',
      title: 'Softly (Official Video)',
      artist: 'Karan Aujla',
    };
    const unrelatedPreview: Track = {
      ...seed,
      id: 'itunes:1',
      sourceType: 'itunes_preview',
      sourceId: '1',
      title: 'Other Song',
      artist: 'Other Artist',
    };
    const unrelatedFull: Track = {
      ...seed,
      id: 'audius:9',
      sourceType: 'audius',
      sourceId: '9',
      title: 'Chill Lo-Fi Beat',
      artist: 'LoFi Producer',
      genre: 'Lo-Fi',
    };

    const picks = selectSameVibeCandidates(
      seed,
      [duplicateLyrics, unrelatedPreview, unrelatedFull, sameArtistYt],
      new Set(),
      5
    );

    expect(picks.map((p) => p.id)).toEqual(['yt:softly', 'audius:9']);

    usePlayerStore.getState().setQueueAndSelect([seed.id], seed.id);
    usePlayerStore.getState().appendAutoRecommendations(picks.map((p) => p.id));
    expect(usePlayerStore.getState().activeQueueIds).toEqual(['yt:ashke', 'yt:softly', 'audius:9']);
    expect(usePlayerStore.getState().smartRecommendedIds).toEqual(['yt:softly', 'audius:9']);
  });

  it('ignores record label channels, skips jukeboxes, and resolves Bollywood genre via catalog + YouTube', async () => {
    expect(isRecordLabelChannel('Zee Music Company')).toBe(true);
    expect(isRecordLabelChannel('T-Series')).toBe(true);
    expect(isRecordLabelChannel('Arijit Singh')).toBe(false);

    await useSettingsStore.getState().updateSettings({
      converterApiUrl: 'https://sonicvault-converter.onrender.com',
    });

    const seed: Track = {
      id: 'yt:lpdRqn6xwiM',
      sourceType: 'youtube',
      sourceId: 'lpdRqn6xwiM',
      title: 'Zaalima | Raees | Shah Rukh Khan | Arijit Singh & Harshdeep Kaur',
      artist: 'Zee Music Company',
      album: 'YouTube Search',
      genre: 'YouTube',
      durationSec: 172,
      isOfflineReady: false,
      isLiked: false,
      playCount: 1,
      dateAdded: Date.now(),
    };

    const jukebox: Track = {
      ...seed,
      id: 'yt:jukebox123',
      sourceId: 'jukebox123',
      title: 'Best Of Arijit Singh Jukebox | Nonstop Mashup',
      artist: 'Arijit Singh',
      durationSec: 1800,
    };

    const jukeboxFiltered = selectSameVibeCandidates(seed, [jukebox], new Set(), 5);
    expect(jukeboxFiltered).toEqual([]);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('itunes.apple.com/search')) {
          if (url.includes('Zaalima')) {
            return new Response(
              JSON.stringify({
                results: [
                  {
                    trackId: 101,
                    trackName: 'Zaalima',
                    artistName: 'Arijit Singh & Harshdeep Kaur',
                    collectionName: 'Raees',
                    primaryGenreName: 'Bollywood',
                    previewUrl: 'https://audio.example.com/zaalima.m4a',
                  },
                ],
              }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              results: [
                {
                  trackId: 102,
                  trackName: 'Kesariya',
                  artistName: 'Pritam & Arijit Singh',
                  collectionName: 'Brahmastra',
                  primaryGenreName: 'Bollywood',
                  previewUrl: 'https://audio.example.com/kesariya.m4a',
                },
                {
                  trackId: 103,
                  trackName: 'Channa Mereya',
                  artistName: 'Arijit Singh',
                  collectionName: 'Ae Dil Hai Mushkil',
                  primaryGenreName: 'Bollywood',
                  previewUrl: 'https://audio.example.com/channa.m4a',
                },
              ],
            }),
            { status: 200 }
          );
        }

        if (url.includes('/api/converter/search')) {
          const decoded = decodeURIComponent(url);
          if (decoded.includes('kesariya')) {
            return new Response(
              JSON.stringify({
                items: [
                  {
                    videoId: 'BddP6PYo2gs',
                    title: 'Kesariya - Brahmastra | Arijit Singh',
                    artist: 'Sony Music India',
                    durationSec: 268,
                  },
                ],
              }),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify({
              items: [
                {
                  videoId: '284Ov7ysmfA',
                  title: 'Channa Mereya - Arijit Singh',
                  artist: 'Sony Music India',
                  durationSec: 289,
                },
              ],
            }),
            { status: 200 }
          );
        }

        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      })
    );

    const recs = await fetchSameVibeRecommendations(seed, new Set(), 5);
    expect(recs.length).toBeGreaterThanOrEqual(2);
    expect(recs.some((r) => r.id === 'yt:BddP6PYo2gs')).toBe(true);
    expect(recs.some((r) => r.id === 'yt:284Ov7ysmfA')).toBe(true);
    expect(recs[0]?.genre).toBe('Bollywood');
  });
});
