import { beforeEach, describe, expect, it } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../db/database';
import { repos } from '../db/repositories';
import { DEFAULT_APP_SETTINGS, seedDatabase } from '../db/seed';
import {
  hydrateCloudTrackForLocal,
  sanitizeSettingsForCloud,
  sanitizeTrackForCloud,
  syncWithCloud,
} from '../services/syncService';
import type { Playlist, Track } from '../types/music';

function makeTrack(overrides: Partial<Track> = {}): Track {
  return {
    id: overrides.id ?? 'yt-abc123',
    sourceType: overrides.sourceType ?? 'youtube',
    sourceId: overrides.sourceId ?? 'abc123',
    title: overrides.title ?? 'Song',
    artist: overrides.artist ?? 'Artist',
    album: overrides.album ?? 'Single',
    genre: overrides.genre ?? 'Pop',
    durationSec: overrides.durationSec ?? 210,
    fileFormat: overrides.fileFormat ?? 'YT',
    dateAdded: overrides.dateAdded ?? 1_700_000_000_000,
    playCount: overrides.playCount ?? 0,
    isLiked: overrides.isLiked ?? false,
    isOfflineReady: overrides.isOfflineReady ?? false,
    ...overrides,
  };
}

interface MockTables {
  sv_tracks: Array<Record<string, unknown>>;
  sv_playlists: Array<Record<string, unknown>>;
  sv_eq_presets: Array<Record<string, unknown>>;
  sv_user_settings: Array<Record<string, unknown>>;
  sv_listening_history: Array<Record<string, unknown>>;
}

function createMockSupabase(initial: Partial<MockTables> = {}): {
  client: SupabaseClient;
  tables: MockTables;
} {
  const tables: MockTables = {
    sv_tracks: [...(initial.sv_tracks ?? [])],
    sv_playlists: [...(initial.sv_playlists ?? [])],
    sv_eq_presets: [...(initial.sv_eq_presets ?? [])],
    sv_user_settings: [...(initial.sv_user_settings ?? [])],
    sv_listening_history: [...(initial.sv_listening_history ?? [])],
  };

  const client = {
    from(tableName: keyof MockTables) {
      let filterUserId: string | null = null;
      let singleMode = false;

      const executeSelect = () => {
        const rows = tables[tableName].filter((r) =>
          filterUserId ? r.user_id === filterUserId : true
        );
        if (singleMode) {
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        }
        return Promise.resolve({ data: rows, error: null });
      };

      const query = {
        select() {
          return query;
        },
        eq(col: string, val: string) {
          if (col === 'user_id') filterUserId = val;
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return executeSelect();
        },
        maybeSingle() {
          singleMode = true;
          return executeSelect();
        },
        then(resolve: (value: unknown) => unknown, reject?: (err: unknown) => unknown) {
          return executeSelect().then(resolve, reject);
        },
        upsert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
          const items = Array.isArray(payload) ? payload : [payload];
          const existing = tables[tableName];
          for (const item of items) {
            const idx = existing.findIndex((r) => {
              if (tableName === 'sv_user_settings') return r.user_id === item.user_id;
              if (tableName === 'sv_listening_history') {
                return r.user_id === item.user_id && r.dedup_key === item.dedup_key;
              }
              return r.user_id === item.user_id && r.id === item.id;
            });
            if (idx >= 0) existing[idx] = { ...existing[idx], ...item };
            else existing.push(item);
          }
          return Promise.resolve({ error: null });
        },
      };

      return query;
    },
  } as unknown as SupabaseClient;

  return { client, tables };
}

describe('syncService', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await seedDatabase(db);
  });

  it('sanitizes tracks for cloud without leaking device-local offline flags', () => {
    const localConverted = makeTrack({
      sourceType: 'youtube',
      fileFormat: 'MP3',
      isOfflineReady: true,
    });
    const sanitized = sanitizeTrackForCloud(localConverted);
    expect(sanitized.isOfflineReady).toBe(false);
    expect(sanitized.fileFormat).toBe('YT');
  });

  it('hydrates cloud tracks with per-device offline status and max play count merge', () => {
    const remote = makeTrack({ id: 'yt-1', isLiked: true, playCount: 4, isOfflineReady: false });
    const local = makeTrack({
      id: 'yt-1',
      isLiked: false,
      playCount: 9,
      isOfflineReady: true,
      fileFormat: 'MP3',
      bitrateKbps: 192,
    });

    const onPhoneWithoutBlob = hydrateCloudTrackForLocal(remote, false, undefined);
    expect(onPhoneWithoutBlob.isOfflineReady).toBe(false);
    expect(onPhoneWithoutBlob.isLiked).toBe(true);
    expect(onPhoneWithoutBlob.playCount).toBe(4);

    const onLaptopWithBlob = hydrateCloudTrackForLocal(remote, true, local);
    expect(onLaptopWithBlob.isOfflineReady).toBe(true);
    expect(onLaptopWithBlob.isLiked).toBe(true);
    expect(onLaptopWithBlob.playCount).toBe(9);
    expect(onLaptopWithBlob.fileFormat).toBe('MP3');
    expect(onLaptopWithBlob.bitrateKbps).toBe(192);
  });

  it('respects syncApiKeys privacy setting when serializing settings for cloud', () => {
    const base = {
      ...DEFAULT_APP_SETTINGS,
      youtubeApiKey: 'yt-secret',
      rapidApiKey: 'rapid-secret',
      converterApiUrl: 'https://converter.example.com',
      supabaseUrl: 'https://proj.supabase.co',
      supabaseAnonKey: 'anon-key',
    };

    const privateCloud = sanitizeSettingsForCloud({ ...base, syncApiKeys: false });
    expect(privateCloud.youtubeApiKey).toBeUndefined();
    expect(privateCloud.rapidApiKey).toBeUndefined();
    expect((privateCloud as Record<string, unknown>).supabaseUrl).toBeUndefined();

    const sharedCloud = sanitizeSettingsForCloud({ ...base, syncApiKeys: true });
    expect(sharedCloud.youtubeApiKey).toBe('yt-secret');
    expect(sharedCloud.rapidApiKey).toBe('rapid-secret');
    expect(sharedCloud.converterApiUrl).toBe('https://converter.example.com');
    expect((sharedCloud as Record<string, unknown>).supabaseAnonKey).toBeUndefined();
  });

  it('performs bidirectional sync including remote pulls, local pushes, and tombstone deletions', async () => {
    const userId = 'user-123';
    const localKeep = makeTrack({ id: 'yt-local-keep', title: 'Local Song', isOfflineReady: true });
    const localToDeleteRemote = makeTrack({ id: 'yt-deleted-elsewhere', title: 'Old Song' });

    await repos.tracks.bulkUpsert([localKeep, localToDeleteRemote]);
    await db.audio_blobs.put({
      trackId: localKeep.id,
      audioData: new Blob(['audio'], { type: 'audio/mpeg' }),
      mimeType: 'audio/mpeg',
      byteSize: 5,
      savedAt: Date.now(),
    });

    const localPlaylist: Playlist = {
      id: 'pl-local-1',
      name: 'Gym Mix',
      description: 'Heavy beats',
      coverMode: 'gradient',
      gradient: 'from-[#1db954] to-[#121212]',
      trackIds: [localKeep.id],
      isPinned: false,
      isSmart: false,
      createdAt: 1000,
      updatedAt: 2000,
    };
    await repos.playlists.put(localPlaylist);

    // Simulate deleting another track locally before signing in / syncing
    await repos.tombstones.put({
      key: 'track:yt-deleted-locally',
      entityType: 'track',
      entityId: 'yt-deleted-locally',
      deletedAt: 5000,
    });

    const remotePhoneTrack = makeTrack({
      id: 'yt-from-phone',
      title: 'Phone Track',
      isLiked: true,
      playCount: 3,
    });

    const { client, tables } = createMockSupabase({
      sv_tracks: [
        {
          user_id: userId,
          id: remotePhoneTrack.id,
          data: remotePhoneTrack,
          updated_at: 3000,
          deleted_at: null,
        },
        {
          user_id: userId,
          id: 'yt-deleted-elsewhere',
          data: localToDeleteRemote,
          updated_at: 9_999_999_999_999,
          deleted_at: 9_999_999_999_999,
        },
        {
          user_id: userId,
          id: 'yt-deleted-locally',
          data: makeTrack({ id: 'yt-deleted-locally' }),
          updated_at: 1000,
          deleted_at: null,
        },
      ],
    });

    const summary = await syncWithCloud(client, userId);
    expect(summary.tracksSynced).toBeGreaterThan(0);

    const syncedLocalTracks = await repos.tracks.getAll();
    const ids = syncedLocalTracks.map((t) => t.id).sort();
    expect(ids).toEqual(['yt-from-phone', 'yt-local-keep']);

    // Local blob preserved isOfflineReady for localKeep, but remote track stays stream-only
    expect(syncedLocalTracks.find((t) => t.id === 'yt-local-keep')?.isOfflineReady).toBe(true);
    expect(syncedLocalTracks.find((t) => t.id === 'yt-from-phone')?.isOfflineReady).toBe(false);

    // Cloud received local playlist & local tombstone deletion
    expect(tables.sv_playlists.some((p) => p.id === 'pl-local-1')).toBe(true);
    const cloudDeletedRow = tables.sv_tracks.find((r) => r.id === 'yt-deleted-locally');
    expect(cloudDeletedRow?.deleted_at).toBe(5000);
  });
});
