import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from '../db/database';
import { repos } from '../db/repositories';
import { BUILT_IN_EQ_PRESETS, createSmartPlaylists, DEFAULT_APP_SETTINGS } from '../db/seed';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import type { EqPreset } from '../types/audio';
import type { ListeningEvent, Playlist, SyncTombstone, Track } from '../types/music';
import type { AppSettings } from '../types/settings';

export interface CloudSyncSummary {
  tracksSynced: number;
  playlistsSynced: number;
  presetsSynced: number;
  historySynced: number;
  syncedAt: number;
}

interface CloudRow<T> {
  id: string;
  data: T;
  updated_at: number;
  deleted_at: number | null;
}

interface CloudSettingsRow {
  settings: Partial<AppSettings>;
  updated_at: number;
}

interface CloudHistoryRow {
  dedup_key: string;
  track_id: string;
  started_at: number;
  listened_sec: number;
  completed: boolean;
  source_type: Track['sourceType'];
}

export function sanitizeTrackForCloud(track: Track): Track {
  return {
    ...track,
    isOfflineReady: false,
    fileFormat: track.sourceType === 'youtube' ? 'YT' : track.fileFormat,
  };
}

export function hydrateCloudTrackForLocal(
  cloudTrack: Track,
  hasLocalBlob: boolean,
  localTrack?: Track
): Track {
  const mergedPlayCount = Math.max(localTrack?.playCount ?? 0, cloudTrack.playCount ?? 0);
  const mergedLastPlayed =
    Math.max(localTrack?.lastPlayedAt ?? 0, cloudTrack.lastPlayedAt ?? 0) || undefined;
  const mergedLiked = Boolean(localTrack?.isLiked || cloudTrack.isLiked);

  return {
    ...cloudTrack,
    isLiked: mergedLiked,
    playCount: mergedPlayCount,
    lastPlayedAt: mergedLastPlayed,
    isOfflineReady: hasLocalBlob,
    fileFormat:
      hasLocalBlob && localTrack?.fileFormat
        ? localTrack.fileFormat
        : cloudTrack.sourceType === 'youtube' && !hasLocalBlob
          ? 'YT'
          : cloudTrack.fileFormat,
    bitrateKbps: hasLocalBlob ? (localTrack?.bitrateKbps ?? cloudTrack.bitrateKbps) : cloudTrack.bitrateKbps,
    dominantColor: localTrack?.dominantColor ?? cloudTrack.dominantColor,
  };
}

export function sanitizeSettingsForCloud(settings: AppSettings): Partial<AppSettings> {
  const syncKeys = Boolean(settings.syncApiKeys);
  return {
    themeAccent: settings.themeAccent,
    amoledBlack: settings.amoledBlack ?? false,
    compactDensity: settings.compactDensity,
    showSourceBadges: settings.showSourceBadges,
    crossfadeSec: settings.crossfadeSec,
    defaultVolume: settings.defaultVolume,
    playbackRate: settings.playbackRate,
    activeEqPresetId: settings.activeEqPresetId,
    eqBypassed: settings.eqBypassed,
    smartShuffleEnabled: settings.smartShuffleEnabled,
    autoPlaySimilarVibe: settings.autoPlaySimilarVibe ?? true,
    autoCacheLyrics: settings.autoCacheLyrics,
    visualizerStyle: settings.visualizerStyle,
    sidebarWidthPx: settings.sidebarWidthPx,
    rightDrawerOpen: settings.rightDrawerOpen,
    activeRightTab: settings.activeRightTab,
    syncApiKeys: syncKeys,
    ...(syncKeys
      ? {
          youtubeApiKey: settings.youtubeApiKey,
          rapidApiKey: settings.rapidApiKey ?? '',
          rapidApiHost: settings.rapidApiHost ?? '',
          converterApiUrl: settings.converterApiUrl ?? '',
        }
      : {}),
  };
}

export async function syncWithCloud(
  client: SupabaseClient,
  userId: string
): Promise<CloudSyncSummary> {
  const [
    localTracks,
    localPlaylists,
    localPresets,
    localSettings,
    localHistory,
    localTombstones,
    audioBlobKeysRaw,
  ] = await Promise.all([
    repos.tracks.getAll(),
    repos.playlists.getAll(),
    repos.eqPresets.getAll(),
    repos.settings.get(),
    repos.history.getAll(),
    repos.tombstones.getAll(),
    db.audio_blobs.toCollection().primaryKeys(),
  ]);

  const audioBlobKeys = new Set(audioBlobKeysRaw.map(String));
  const tombstoneByKey = new Map<string, SyncTombstone>(
    localTombstones.map((t) => [t.key, t])
  );

  const [
    { data: remoteTrackRows, error: tracksErr },
    { data: remotePlaylistRows, error: playlistsErr },
    { data: remotePresetRows, error: presetsErr },
    { data: remoteSettingsRow, error: settingsErr },
    { data: remoteHistoryRows, error: historyErr },
  ] = await Promise.all([
    client.from('sv_tracks').select('id, data, updated_at, deleted_at').eq('user_id', userId),
    client.from('sv_playlists').select('id, data, updated_at, deleted_at').eq('user_id', userId),
    client.from('sv_eq_presets').select('id, data, updated_at, deleted_at').eq('user_id', userId),
    client
      .from('sv_user_settings')
      .select('settings, updated_at')
      .eq('user_id', userId)
      .maybeSingle(),
    client
      .from('sv_listening_history')
      .select('dedup_key, track_id, started_at, listened_sec, completed, source_type')
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(1000),
  ]);

  const firstErr = tracksErr || playlistsErr || presetsErr || settingsErr || historyErr;
  if (firstErr) {
    throw new Error(firstErr.message || 'Cloud sync query failed');
  }

  // 1. Reconcile Tracks
  const localTrackMap = new Map(localTracks.map((t) => [t.id, t]));
  const remoteTrackMap = new Map(
    ((remoteTrackRows ?? []) as CloudRow<Track>[]).map((r) => [r.id, r])
  );

  const tracksToPutLocal: Track[] = [];
  const trackIdsToDeleteLocal: string[] = [];
  const trackRowsToPush: Array<{
    user_id: string;
    id: string;
    data: Track;
    updated_at: number;
    deleted_at: number | null;
  }> = [];

  for (const [id, remote] of remoteTrackMap.entries()) {
    const local = localTrackMap.get(id);
    const tomb = tombstoneByKey.get(`track:${id}`);

    if (tomb && tomb.deletedAt >= remote.updated_at) {
      if (!remote.deleted_at || remote.deleted_at < tomb.deletedAt) {
        trackRowsToPush.push({
          user_id: userId,
          id,
          data: sanitizeTrackForCloud(remote.data),
          updated_at: tomb.deletedAt,
          deleted_at: tomb.deletedAt,
        });
      }
      continue;
    }

    if (remote.deleted_at) {
      if (local && local.dateAdded > remote.deleted_at) {
        trackRowsToPush.push({
          user_id: userId,
          id,
          data: sanitizeTrackForCloud(local),
          updated_at: local.dateAdded,
          deleted_at: null,
        });
      } else if (local) {
        trackIdsToDeleteLocal.push(id);
      }
      continue;
    }

    const merged = hydrateCloudTrackForLocal(remote.data, audioBlobKeys.has(id), local);
    tracksToPutLocal.push(merged);
    if (
      local &&
      (local.isLiked !== remote.data.isLiked ||
        (local.playCount ?? 0) > (remote.data.playCount ?? 0) ||
        local.title !== remote.data.title ||
        local.artist !== remote.data.artist)
    ) {
      trackRowsToPush.push({
        user_id: userId,
        id,
        data: sanitizeTrackForCloud(merged),
        updated_at: Math.max(Date.now(), remote.updated_at),
        deleted_at: null,
      });
    }
  }

  for (const local of localTracks) {
    if (!remoteTrackMap.has(local.id)) {
      const updated = Math.max(local.dateAdded || 0, local.lastPlayedAt || 0, Date.now());
      trackRowsToPush.push({
        user_id: userId,
        id: local.id,
        data: sanitizeTrackForCloud(local),
        updated_at: updated,
        deleted_at: null,
      });
    }
  }

  for (const tomb of localTombstones) {
    if (tomb.entityType === 'track' && !remoteTrackMap.has(tomb.entityId)) {
      trackRowsToPush.push({
        user_id: userId,
        id: tomb.entityId,
        data: { id: tomb.entityId } as Track,
        updated_at: tomb.deletedAt,
        deleted_at: tomb.deletedAt,
      });
    }
  }

  // 2. Reconcile Playlists (custom playlists + pinned smart status)
  const localPlaylistMap = new Map(localPlaylists.map((p) => [p.id, p]));
  const remotePlaylistMap = new Map(
    ((remotePlaylistRows ?? []) as CloudRow<Playlist>[]).map((r) => [r.id, r])
  );

  const playlistsToPutLocal: Playlist[] = [];
  const playlistIdsToDeleteLocal: string[] = [];
  const playlistRowsToPush: Array<{
    user_id: string;
    id: string;
    data: Playlist;
    updated_at: number;
    deleted_at: number | null;
  }> = [];

  for (const [id, remote] of remotePlaylistMap.entries()) {
    const local = localPlaylistMap.get(id);
    const tomb = tombstoneByKey.get(`playlist:${id}`);

    if (tomb && tomb.deletedAt >= remote.updated_at && !remote.data.isSmart) {
      if (!remote.deleted_at || remote.deleted_at < tomb.deletedAt) {
        playlistRowsToPush.push({
          user_id: userId,
          id,
          data: remote.data,
          updated_at: tomb.deletedAt,
          deleted_at: tomb.deletedAt,
        });
      }
      continue;
    }

    if (remote.deleted_at && !remote.data.isSmart) {
      if (local && local.updatedAt > remote.deleted_at) {
        playlistRowsToPush.push({
          user_id: userId,
          id,
          data: local,
          updated_at: local.updatedAt,
          deleted_at: null,
        });
      } else if (local && !local.isSmart) {
        playlistIdsToDeleteLocal.push(id);
      }
      continue;
    }

    if (!local || remote.updated_at >= local.updatedAt) {
      playlistsToPutLocal.push(remote.data);
    } else {
      playlistRowsToPush.push({
        user_id: userId,
        id,
        data: local,
        updated_at: local.updatedAt,
        deleted_at: null,
      });
    }
  }

  for (const local of localPlaylists) {
    if (!remotePlaylistMap.has(local.id)) {
      playlistRowsToPush.push({
        user_id: userId,
        id: local.id,
        data: local,
        updated_at: local.updatedAt || Date.now(),
        deleted_at: null,
      });
    }
  }

  for (const tomb of localTombstones) {
    if (tomb.entityType === 'playlist' && !remotePlaylistMap.has(tomb.entityId)) {
      playlistRowsToPush.push({
        user_id: userId,
        id: tomb.entityId,
        data: { id: tomb.entityId } as Playlist,
        updated_at: tomb.deletedAt,
        deleted_at: tomb.deletedAt,
      });
    }
  }

  // 3. Reconcile Custom EQ Presets
  const localPresetMap = new Map(localPresets.map((p) => [p.id, p]));
  const remotePresetMap = new Map(
    ((remotePresetRows ?? []) as CloudRow<EqPreset>[]).map((r) => [r.id, r])
  );
  const presetsToPutLocal: EqPreset[] = [];
  const presetIdsToDeleteLocal: string[] = [];
  const presetRowsToPush: Array<{
    user_id: string;
    id: string;
    data: EqPreset;
    updated_at: number;
    deleted_at: number | null;
  }> = [];

  for (const [id, remote] of remotePresetMap.entries()) {
    const local = localPresetMap.get(id);
    const tomb = tombstoneByKey.get(`eq_preset:${id}`);

    if (tomb && tomb.deletedAt >= remote.updated_at && !remote.data.isBuiltIn) {
      if (!remote.deleted_at || remote.deleted_at < tomb.deletedAt) {
        presetRowsToPush.push({
          user_id: userId,
          id,
          data: remote.data,
          updated_at: tomb.deletedAt,
          deleted_at: tomb.deletedAt,
        });
      }
      continue;
    }

    if (remote.deleted_at && !remote.data.isBuiltIn) {
      if (local && !local.isBuiltIn) {
        presetIdsToDeleteLocal.push(id);
      }
      continue;
    }

    if (!local) {
      presetsToPutLocal.push(remote.data);
    }
  }

  for (const local of localPresets) {
    if (!local.isBuiltIn && !remotePresetMap.has(local.id)) {
      presetRowsToPush.push({
        user_id: userId,
        id: local.id,
        data: local,
        updated_at: Date.now(),
        deleted_at: null,
      });
    }
  }

  // 4. Reconcile Listening History (append-only deduplicated union)
  const localHistoryMap = new Map<string, ListeningEvent>(
    localHistory.map((ev) => [`${ev.trackId}:${ev.startedAt}`, ev])
  );
  const remoteHistoryList = (remoteHistoryRows ?? []) as CloudHistoryRow[];
  const remoteHistoryKeys = new Set(remoteHistoryList.map((r) => r.dedup_key));

  const historyToAddLocal: Omit<ListeningEvent, 'eventId'>[] = [];
  for (const row of remoteHistoryList) {
    if (!localHistoryMap.has(row.dedup_key)) {
      historyToAddLocal.push({
        trackId: row.track_id,
        startedAt: row.started_at,
        listenedSec: row.listened_sec,
        completed: row.completed,
        sourceType: row.source_type,
      });
    }
  }

  const historyRowsToPush: Array<CloudHistoryRow & { user_id: string }> = [];
  for (const [key, ev] of localHistoryMap.entries()) {
    if (!remoteHistoryKeys.has(key)) {
      historyRowsToPush.push({
        user_id: userId,
        dedup_key: key,
        track_id: ev.trackId,
        started_at: ev.startedAt,
        listened_sec: ev.listenedSec,
        completed: ev.completed,
        source_type: ev.sourceType,
      });
    }
  }

  // 5. Reconcile Settings
  const currentSettings = localSettings ?? DEFAULT_APP_SETTINGS;
  const typedRemoteSettings = remoteSettingsRow as CloudSettingsRow | null;
  let mergedSettings: AppSettings = currentSettings;
  let pushSettings = false;

  if (typedRemoteSettings?.settings) {
    const r = typedRemoteSettings.settings;
    mergedSettings = {
      ...DEFAULT_APP_SETTINGS,
      ...currentSettings,
      ...r,
      youtubeApiKey: r.youtubeApiKey || currentSettings.youtubeApiKey,
      rapidApiKey: r.rapidApiKey || currentSettings.rapidApiKey || '',
      rapidApiHost: r.rapidApiHost || currentSettings.rapidApiHost || '',
      converterApiUrl: r.converterApiUrl || currentSettings.converterApiUrl || '',
      supabaseUrl: currentSettings.supabaseUrl || '',
      supabaseAnonKey: currentSettings.supabaseAnonKey || '',
      key: 'user_preferences',
    };
  } else {
    pushSettings = true;
  }

  // Apply local DB updates in a single transaction
  await db.transaction(
    'rw',
    [db.tracks, db.playlists, db.eq_presets, db.listening_history, db.app_settings],
    async () => {
      if (tracksToPutLocal.length > 0) await db.tracks.bulkPut(tracksToPutLocal);
      for (const id of trackIdsToDeleteLocal) {
        await db.tracks.delete(id);
      }

      if (playlistsToPutLocal.length > 0) await db.playlists.bulkPut(playlistsToPutLocal);
      for (const id of playlistIdsToDeleteLocal) {
        await db.playlists.delete(id);
      }

      // Guarantee smart playlists and built-in EQ presets always exist
      const existingSmartIds = new Set((await db.playlists.toArray()).map((p) => p.id));
      for (const smart of createSmartPlaylists()) {
        if (!existingSmartIds.has(smart.id)) {
          await db.playlists.put(smart);
        }
      }

      if (presetsToPutLocal.length > 0) await db.eq_presets.bulkPut(presetsToPutLocal);
      for (const id of presetIdsToDeleteLocal) {
        await db.eq_presets.delete(id);
      }
      const existingPresetIds = new Set((await db.eq_presets.toArray()).map((p) => p.id));
      for (const builtIn of BUILT_IN_EQ_PRESETS) {
        if (!existingPresetIds.has(builtIn.id)) {
          await db.eq_presets.put(builtIn);
        }
      }

      if (historyToAddLocal.length > 0) {
        await db.listening_history.bulkAdd(historyToAddLocal);
      }

      await db.app_settings.put(mergedSettings);
    }
  );

  // Push deltas up to Supabase
  const pushOps: PromiseLike<unknown>[] = [];
  if (trackRowsToPush.length > 0) {
    pushOps.push(client.from('sv_tracks').upsert(trackRowsToPush, { onConflict: 'user_id,id' }));
  }
  if (playlistRowsToPush.length > 0) {
    pushOps.push(
      client.from('sv_playlists').upsert(playlistRowsToPush, { onConflict: 'user_id,id' })
    );
  }
  if (presetRowsToPush.length > 0) {
    pushOps.push(
      client.from('sv_eq_presets').upsert(presetRowsToPush, { onConflict: 'user_id,id' })
    );
  }
  if (historyRowsToPush.length > 0) {
    pushOps.push(
      client
        .from('sv_listening_history')
        .upsert(historyRowsToPush, { onConflict: 'user_id,dedup_key' })
    );
  }
  if (pushSettings || localSettings) {
    pushOps.push(
      client.from('sv_user_settings').upsert(
        {
          user_id: userId,
          settings: sanitizeSettingsForCloud(mergedSettings),
          updated_at: Date.now(),
        },
        { onConflict: 'user_id' }
      )
    );
  }

  if (pushOps.length > 0) {
    const results = (await Promise.all(pushOps)) as Array<{ error?: { message?: string } | null }>;
    const pushErr = results.find((r) => r?.error)?.error;
    if (pushErr) {
      throw new Error(pushErr.message || 'Cloud sync upload failed');
    }
  }

  // Re-hydrate live Zustand stores
  const [freshSettings, freshPresets, freshTracks, freshPlaylists] = await Promise.all([
    repos.settings.get(),
    repos.eqPresets.getAll(),
    repos.tracks.getAll(),
    repos.playlists.getAll(),
  ]);

  const resolvedSettings = freshSettings
    ? { ...DEFAULT_APP_SETTINGS, ...freshSettings }
    : DEFAULT_APP_SETTINGS;

  await useSettingsStore.getState().hydrateSettings(resolvedSettings);
  useAudioFxStore.getState().hydrateAudioFx(freshPresets, resolvedSettings);
  useLibraryStore.getState().hydrateLibrary(freshTracks, freshPlaylists);
  useUiStore.getState().syncFromSettings({
    themeAccent: resolvedSettings.themeAccent,
    amoledBlack: resolvedSettings.amoledBlack ?? false,
    sidebarWidth: resolvedSettings.sidebarWidthPx,
    rightDrawerOpen: resolvedSettings.rightDrawerOpen,
    activeRightTab: resolvedSettings.activeRightTab,
  });

  return {
    tracksSynced: tracksToPutLocal.length + trackRowsToPush.length,
    playlistsSynced: playlistsToPutLocal.length + playlistRowsToPush.length,
    presetsSynced: presetsToPutLocal.length + presetRowsToPush.length,
    historySynced: historyToAddLocal.length + historyRowsToPush.length,
    syncedAt: Date.now(),
  };
}
