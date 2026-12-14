import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import {
  getArchiveFeaturedMusic,
  mapArchiveFileToTrack,
  parseArchiveDuration,
  resetArchiveCacheForTests,
} from '../services/archiveService';

describe('Open CC Internet Archive Music Service', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    resetArchiveCacheForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
    vi.restoreAllMocks();
  });

  it('parses duration strings and maps Archive MP3 metadata into playable offline-ready Track', () => {
    expect(parseArchiveDuration('240.9')).toBe(241);
    expect(parseArchiveDuration('03:45')).toBe(225);
    expect(parseArchiveDuration('1:02:05')).toBe(3725);
    expect(parseArchiveDuration('')).toBe(0);

    const track = mapArchiveFileToTrack(
      {
        identifier: 'NS050',
        title: 'Another Day, Another Way',
        creator: 'No-Source Netlabel',
        date: '2012-01-01T00:00:00Z',
      },
      {
        name: '01-Christmas With Mr Rice.mp3',
        format: 'VBR MP3',
        length: '240.9',
        title: 'Christmas with Mr. Rice',
        artist: 'Multi-Panel',
        genre: 'folktronic',
      },
      0
    );

    expect(track).not.toBeNull();
    expect(track?.id).toBe('archive:NS050:0');
    expect(track?.sourceType).toBe('archive');
    expect(track?.durationSec).toBe(241);
    expect(track?.streamUrl).toBe(
      'https://archive.org/download/NS050/01-Christmas%20With%20Mr%20Rice.mp3'
    );
    expect(track?.artworkUrl).toBe('https://archive.org/services/img/NS050');
  });

  it('caches Archive featured tracks in IndexedDB and falls back offline', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          response: {
            docs: [{ identifier: 'NS050', title: 'Another Day', creator: 'No-Source' }],
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          files: [
            {
              name: '01-track.mp3',
              format: 'VBR MP3',
              length: '185',
              title: 'Sample CC Track',
              artist: 'Multi-Panel',
            },
          ],
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const first = await getArchiveFeaturedMusic();
    expect(first.tracks).toHaveLength(1);
    expect(first.tracks[0].title).toBe('Sample CC Track');

    await db.chart_cache.update('archive:featured:netlabels', { expiresAt: Date.now() - 1000 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));

    const offline = await getArchiveFeaturedMusic();
    expect(offline.fromCache).toBe(true);
    expect(offline.tracks).toHaveLength(1);
  });
});
