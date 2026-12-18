import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { repos } from '../db/repositories';
import { BUILT_IN_EQ_PRESETS, seedDatabase } from '../db/seed';
import { cleanOrphanBlobs, formatBytes } from '../db/storageQuota';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Track } from '../types/music';

function makeTrack(overrides: Partial<Track> = {}): Track {
  const id = overrides.id ?? `local:${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    sourceType: 'local',
    sourceId: id,
    title: 'Test Track',
    artist: 'Test Artist',
    album: 'Test Album',
    genre: 'Electronic',
    durationSec: 210,
    isOfflineReady: true,
    isLiked: false,
    playCount: 0,
    dateAdded: Date.now(),
    ...overrides,
  };
}

describe('Phase 2: IndexedDB Schema, Seeding & Zustand Stores', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
  });

  it('creates all 11 object stores and seeds built-in presets, smart playlists, settings & session idempotently', async () => {
    const storeNames = db.tables.map((t) => t.name).sort();
    expect(storeNames).toEqual([
      'app_settings',
      'artwork_blobs',
      'audio_blobs',
      'chart_cache',
      'eq_presets',
      'listening_history',
      'lyrics_cache',
      'playback_session',
      'playlists',
      'sync_tombstones',
      'tracks',
    ]);

    await seedDatabase(db);
    await seedDatabase(db); // idempotent check

    const presets = await db.eq_presets.toArray();
    const playlists = await db.playlists.toArray();
    const settings = await db.app_settings.get('user_preferences');
    const session = await db.playback_session.get('current_session');

    expect(presets).toHaveLength(BUILT_IN_EQ_PRESETS.length);
    expect(playlists.map((p) => p.id).sort()).toEqual([
      'heavy-rotation',
      'liked-songs',
      'offline-ready',
      'recently-played',
    ]);
    expect(settings?.themeAccent).toBe('spotify-green');
    expect(session?.repeatMode).toBe('off');
  });

  it('hydrates stores from IndexedDB and resolves smart & custom playlists accurately', async () => {
    await hydrateApp();

    expect(useSettingsStore.getState().hydrated).toBe(true);
    expect(useAudioFxStore.getState().presets).toHaveLength(8);

    const t1 = makeTrack({ id: 't1', isLiked: true, isOfflineReady: true, playCount: 5, lastPlayedAt: 200 });
    const t2 = makeTrack({ id: 't2', isLiked: false, isOfflineReady: false, sourceType: 'audius', playCount: 12, lastPlayedAt: 100 });

    await useLibraryStore.getState().upsertTracks([t1, t2]);
    const customPl = await useLibraryStore.getState().createPlaylist('Road Trip', 'Night drive', ['t1', 't2']);

    expect(useLibraryStore.getState().getPlaylistTrackIds('liked-songs')).toEqual(['t1']);
    expect(useLibraryStore.getState().getPlaylistTrackIds('offline-ready')).toEqual(['t1']);
    expect(useLibraryStore.getState().getPlaylistTrackIds('recently-played')).toEqual(['t1', 't2']);
    expect(useLibraryStore.getState().getPlaylistTrackIds('heavy-rotation')).toEqual(['t2', 't1']);
    expect(useLibraryStore.getState().getPlaylistTrackIds(customPl.id)).toEqual(['t1', 't2']);

    // Delete t1 and verify cascading cleanup from custom playlist & IndexedDB
    await useLibraryStore.getState().deleteTrack('t1');
    expect(useLibraryStore.getState().getPlaylistTrackIds(customPl.id)).toEqual(['t2']);
    expect(await repos.tracks.getById('t1')).toBeUndefined();
  });

  it('manages queue, Fisher-Yates shuffle pinning, priority queue & A-B loop', () => {
    const player = usePlayerStore.getState();
    player.setQueueAndSelect(['a', 'b', 'c', 'd', 'e'], 'c');

    expect(usePlayerStore.getState().currentTrackId).toBe('c');
    expect(usePlayerStore.getState().currentIndex).toBe(2);

    player.toggleShuffle();
    const shuffled = usePlayerStore.getState().activeQueueIds;
    expect(shuffled).toHaveLength(5);
    expect(shuffled[0]).toBe('c');

    player.toggleShuffle();
    expect(usePlayerStore.getState().activeQueueIds).toEqual(['a', 'b', 'c', 'd', 'e']);

    player.playNextInQueue('x');
    player.addToQueue('y');
    expect(usePlayerStore.getState().priorityQueueIds).toEqual(['x', 'y']);

    player.setAbPointA(30);
    player.setAbPointB(60);
    expect(usePlayerStore.getState().abLoop).toEqual({
      pointASec: 30,
      pointBSec: 60,
      active: true,
    });
    player.clearAbLoop();
    expect(usePlayerStore.getState().abLoop.active).toBe(false);
  });

  it('cleans orphaned audio and artwork blobs and formats bytes cleanly', async () => {
    await seedDatabase(db);
    await repos.blobs.putAudio({
      trackId: 'ghost-track',
      audioData: new Blob(['1234'], { type: 'audio/mpeg' }),
      mimeType: 'audio/mpeg',
      byteSize: 4,
      savedAt: Date.now(),
    });
    await repos.blobs.putArtwork({
      trackId: 'ghost-track',
      imageData: new Blob(['img'], { type: 'image/webp' }),
      dominantColor: '#1ed760',
      byteSize: 3,
    });

    const removed = await cleanOrphanBlobs(db);
    expect(removed).toBe(2);
    expect(formatBytes(1536)).toBe('1.5 KB');
  });
});
