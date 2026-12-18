import Dexie, { type EntityTable, type Table } from 'dexie';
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

export class SonicVaultDB extends Dexie {
  tracks!: Table<Track, string>;
  audio_blobs!: Table<AudioBlobRecord, string>;
  artwork_blobs!: Table<ArtworkBlobRecord, string>;
  playlists!: Table<Playlist, string>;
  lyrics_cache!: Table<LyricsCacheEntry, string>;
  listening_history!: EntityTable<ListeningEvent, 'eventId'>;
  eq_presets!: Table<EqPreset, string>;
  app_settings!: Table<AppSettings, 'user_preferences'>;
  playback_session!: Table<PlaybackSession, 'current_session'>;
  chart_cache!: Table<ChartCacheEntry, string>;
  sync_tombstones!: Table<SyncTombstone, string>;

  constructor(dbName = 'SonicVaultDB') {
    super(dbName);

    this.version(1).stores({
      tracks: '&id, sourceType, sourceId, isOfflineReady, isLiked, dateAdded, playCount, contentHash',
      audio_blobs: '&trackId, savedAt',
      artwork_blobs: '&trackId',
      playlists: '&id, isPinned, isSmart, updatedAt',
      lyrics_cache: '&signatureKey, trackId, fetchedAt',
      listening_history: '++eventId, trackId, startedAt, sourceType',
      eq_presets: '&id, isBuiltIn',
      app_settings: '&key',
      playback_session: '&key',
      chart_cache: '&cacheKey, expiresAt',
    });

    this.version(2).stores({
      tracks: '&id, sourceType, sourceId, isOfflineReady, isLiked, dateAdded, playCount, contentHash',
      audio_blobs: '&trackId, savedAt',
      artwork_blobs: '&trackId',
      playlists: '&id, isPinned, isSmart, updatedAt',
      lyrics_cache: '&signatureKey, trackId, fetchedAt',
      listening_history: '++eventId, trackId, startedAt, sourceType',
      eq_presets: '&id, isBuiltIn',
      app_settings: '&key',
      playback_session: '&key',
      chart_cache: '&cacheKey, expiresAt',
      sync_tombstones: '&key, entityType, deletedAt',
    });
  }
}

export const db = new SonicVaultDB();
