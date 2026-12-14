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
import { interleaveSmartRecommendations } from '../utils/smartShuffle';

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
});
