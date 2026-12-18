import type { EqPreset } from '../types/audio';
import type {
  ArtworkBlobRecord,
  AudioBlobRecord,
  ChartCacheEntry,
  ListeningEvent,
  LyricsCacheEntry,
  Playlist,
  SyncTombstone,
  Track,
} from '../types/music';
import type { AppSettings, PlaybackSession } from '../types/settings';
import { db, type SonicVaultDB } from './database';

export function createRepositories(database: SonicVaultDB = db) {
  return {
    tracks: {
      getAll: () => database.tracks.orderBy('dateAdded').reverse().toArray(),
      getById: (id: string) => database.tracks.get(id),
      getByContentHash: (hash: string) => database.tracks.where('contentHash').equals(hash).first(),
      upsert: (track: Track) => database.tracks.put(track),
      bulkUpsert: (tracks: Track[]) => database.tracks.bulkPut(tracks),
      update: (id: string, changes: Partial<Track>) => database.tracks.update(id, changes),
      remove: async (id: string) => {
        await database.transaction(
          'rw',
          [database.tracks, database.audio_blobs, database.artwork_blobs, database.playlists],
          async () => {
            await database.tracks.delete(id);
            await database.audio_blobs.delete(id);
            await database.artwork_blobs.delete(id);
            const allPlaylists = await database.playlists.toArray();
            for (const pl of allPlaylists) {
              if (!pl.isSmart && pl.trackIds.includes(id)) {
                await database.playlists.update(pl.id, {
                  trackIds: pl.trackIds.filter((tid) => tid !== id),
                  updatedAt: Date.now(),
                });
              }
            }
          }
        );
      },
    },

    blobs: {
      getAudio: (trackId: string) => database.audio_blobs.get(trackId),
      putAudio: (record: AudioBlobRecord) => database.audio_blobs.put(record),
      deleteAudio: (trackId: string) => database.audio_blobs.delete(trackId),
      getArtwork: (trackId: string) => database.artwork_blobs.get(trackId),
      putArtwork: (record: ArtworkBlobRecord) => database.artwork_blobs.put(record),
      deleteArtwork: (trackId: string) => database.artwork_blobs.delete(trackId),
    },

    playlists: {
      getAll: () => database.playlists.toArray(),
      getById: (id: string) => database.playlists.get(id),
      put: (playlist: Playlist) => database.playlists.put(playlist),
      update: (id: string, changes: Partial<Playlist>) => database.playlists.update(id, changes),
      remove: (id: string) => database.playlists.delete(id),
    },

    lyrics: {
      get: (signatureKey: string) => database.lyrics_cache.get(signatureKey),
      put: async (entry: LyricsCacheEntry) => {
        await database.lyrics_cache.put(entry);
        const count = await database.lyrics_cache.count();
        if (count > 1000) {
          const oldest = await database.lyrics_cache
            .orderBy('fetchedAt')
            .limit(count - 1000)
            .primaryKeys();
          await database.lyrics_cache.bulkDelete(oldest);
        }
      },
    },

    history: {
      add: (event: Omit<ListeningEvent, 'eventId'>) => database.listening_history.add(event),
      getAll: () => database.listening_history.orderBy('startedAt').reverse().toArray(),
      getSince: (sinceMs: number) =>
        database.listening_history.where('startedAt').aboveOrEqual(sinceMs).reverse().toArray(),
      clear: () => database.listening_history.clear(),
    },

    eqPresets: {
      getAll: () => database.eq_presets.toArray(),
      put: (preset: EqPreset) => database.eq_presets.put(preset),
      remove: (id: string) => database.eq_presets.delete(id),
    },

    settings: {
      get: () => database.app_settings.get('user_preferences'),
      save: (settings: AppSettings) => database.app_settings.put(settings),
      patch: async (changes: Partial<AppSettings>) => {
        const current = await database.app_settings.get('user_preferences');
        if (!current) return;
        await database.app_settings.put({ ...current, ...changes, key: 'user_preferences' });
      },
    },

    session: {
      get: () => database.playback_session.get('current_session'),
      save: (session: PlaybackSession) => database.playback_session.put(session),
    },

    chartCache: {
      getValid: async (cacheKey: string, now = Date.now()): Promise<ChartCacheEntry | undefined> => {
        const entry = await database.chart_cache.get(cacheKey);
        if (!entry || entry.expiresAt <= now) return undefined;
        return entry;
      },
      put: (entry: ChartCacheEntry) => database.chart_cache.put(entry),
      clearExpired: (now = Date.now()) =>
        database.chart_cache.where('expiresAt').belowOrEqual(now).delete(),
      clearAll: () => database.chart_cache.clear(),
    },

    tombstones: {
      getAll: () => database.sync_tombstones.toArray(),
      put: (tombstone: SyncTombstone) => database.sync_tombstones.put(tombstone),
      remove: (key: string) => database.sync_tombstones.delete(key),
      bulkRemove: (keys: string[]) => database.sync_tombstones.bulkDelete(keys),
      clear: () => database.sync_tombstones.clear(),
    },
  };
}

export const repos = createRepositories();
