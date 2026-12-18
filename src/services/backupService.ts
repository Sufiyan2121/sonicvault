import { db } from '../db/database';
import { repos } from '../db/repositories';
import { BUILT_IN_EQ_PRESETS, createSmartPlaylists, DEFAULT_APP_SETTINGS } from '../db/seed';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import type { EqPreset } from '../types/audio';
import type { ListeningEvent, Playlist, Track } from '../types/music';
import type { AppSettings } from '../types/settings';

export interface SonicVaultBackup {
  app: 'SonicVault';
  version: 1;
  exportedAt: number;
  settings: Partial<AppSettings>;
  eqPresets: EqPreset[];
  playlists: Playlist[];
  tracks: Track[];
  listeningHistory: ListeningEvent[];
}

export interface BackupImportSummary {
  mode: 'merge' | 'replace';
  tracksRestored: number;
  playlistsRestored: number;
  presetsRestored: number;
  historyEventsRestored: number;
  tracksAwaitingRelink: number;
}

export async function exportSonicVaultBackup(options?: {
  includeApiKeys?: boolean;
}): Promise<SonicVaultBackup> {
  const includeApiKeys = options?.includeApiKeys ?? false;
  const [settings, eqPresets, playlists, tracks, listeningHistory] = await Promise.all([
    repos.settings.get(),
    repos.eqPresets.getAll(),
    repos.playlists.getAll(),
    repos.tracks.getAll(),
    repos.history.getAll(),
  ]);

  const sanitizedSettings: Partial<AppSettings> = {
    ...(settings ?? DEFAULT_APP_SETTINGS),
    youtubeApiKey: includeApiKeys ? (settings?.youtubeApiKey ?? '') : '',
    rapidApiKey: includeApiKeys ? (settings?.rapidApiKey ?? '') : '',
    converterApiUrl: includeApiKeys ? (settings?.converterApiUrl ?? '') : '',
  };

  return {
    app: 'SonicVault',
    version: 1,
    exportedAt: Date.now(),
    settings: sanitizedSettings,
    eqPresets,
    playlists,
    tracks,
    listeningHistory,
  };
}

export function triggerBackupDownload(backup: SonicVaultBackup): string {
  const dateStamp = new Date(backup.exportedAt).toISOString().slice(0, 10);
  const filename = `sonicvault-backup-${dateStamp}.json`;
  const json = JSON.stringify(backup, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

function validateBackupPayload(raw: unknown): SonicVaultBackup {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON backup file');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== 'SonicVault' || obj.version !== 1) {
    throw new Error('Unsupported backup format (expected SonicVault v1)');
  }
  if (!Array.isArray(obj.tracks) || !Array.isArray(obj.playlists) || !Array.isArray(obj.eqPresets)) {
    throw new Error('Backup is missing required library collections');
  }

  return {
    app: 'SonicVault',
    version: 1,
    exportedAt: typeof obj.exportedAt === 'number' ? obj.exportedAt : Date.now(),
    settings: obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<AppSettings>) : {},
    eqPresets: obj.eqPresets as EqPreset[],
    playlists: obj.playlists as Playlist[],
    tracks: obj.tracks as Track[],
    listeningHistory: Array.isArray(obj.listeningHistory)
      ? (obj.listeningHistory as ListeningEvent[])
      : [],
  };
}

export async function importSonicVaultBackup(
  rawJson: string,
  mode: 'merge' | 'replace' = 'merge'
): Promise<BackupImportSummary> {
  const parsed = validateBackupPayload(JSON.parse(rawJson));
  const currentSettings = (await repos.settings.get()) ?? DEFAULT_APP_SETTINGS;

  // Check which trackIds currently have playable local blobs in IndexedDB
  const existingBlobKeys = new Set(await db.audio_blobs.toCollection().primaryKeys());

  let tracksAwaitingRelink = 0;
  const preparedTracks: Track[] = parsed.tracks.map((t) => {
    const hasLocalBlob = existingBlobKeys.has(t.id);
    if (t.sourceType === 'local' && !hasLocalBlob) {
      tracksAwaitingRelink++;
      return { ...t, isOfflineReady: false };
    }
    if (
      (t.sourceType === 'audius' || t.sourceType === 'archive' || t.sourceType === 'youtube') &&
      !hasLocalBlob
    ) {
      return {
        ...t,
        isOfflineReady: false,
        fileFormat: t.sourceType === 'youtube' ? 'YT' : t.fileFormat,
      };
    }
    return { ...t, isOfflineReady: hasLocalBlob || t.isOfflineReady };
  });

  if (mode === 'replace') {
    await db.transaction(
      'rw',
      [db.tracks, db.playlists, db.eq_presets, db.listening_history, db.app_settings],
      async () => {
        await db.tracks.clear();
        await db.playlists.clear();
        await db.eq_presets.clear();
        await db.listening_history.clear();

        if (preparedTracks.length > 0) {
          await db.tracks.bulkPut(preparedTracks);
        }

        const playlistMap = new Map<string, Playlist>();
        for (const smart of createSmartPlaylists()) playlistMap.set(smart.id, smart);
        for (const pl of parsed.playlists) playlistMap.set(pl.id, pl);
        await db.playlists.bulkPut(Array.from(playlistMap.values()));

        const presetMap = new Map<string, EqPreset>();
        for (const builtIn of BUILT_IN_EQ_PRESETS) presetMap.set(builtIn.id, builtIn);
        for (const preset of parsed.eqPresets) presetMap.set(preset.id, preset);
        await db.eq_presets.bulkPut(Array.from(presetMap.values()));

        if (parsed.listeningHistory.length > 0) {
          const cleanEvents = parsed.listeningHistory.map((ev) => ({
            trackId: ev.trackId,
            startedAt: ev.startedAt,
            listenedSec: ev.listenedSec,
            completed: ev.completed,
            sourceType: ev.sourceType,
          }));
          await db.listening_history.bulkAdd(cleanEvents);
        }

        const nextSettings: AppSettings = {
          ...DEFAULT_APP_SETTINGS,
          ...currentSettings,
          ...parsed.settings,
          youtubeApiKey: parsed.settings.youtubeApiKey || currentSettings.youtubeApiKey,
          rapidApiKey: parsed.settings.rapidApiKey || currentSettings.rapidApiKey || '',
          converterApiUrl: parsed.settings.converterApiUrl || currentSettings.converterApiUrl || '',
          key: 'user_preferences',
        };
        await db.app_settings.put(nextSettings);
      }
    );
  } else {
    await db.transaction(
      'rw',
      [db.tracks, db.playlists, db.eq_presets, db.listening_history, db.app_settings],
      async () => {
        const existingTracks = await db.tracks.toArray();
        const existingTrackMap = new Map(existingTracks.map((t) => [t.id, t]));

        const mergedTracks = preparedTracks.map((restored) => {
          const cur = existingTrackMap.get(restored.id);
          if (!cur) return restored;
          return {
            ...restored,
            ...cur,
            isLiked: cur.isLiked || restored.isLiked,
            playCount: Math.max(cur.playCount, restored.playCount),
            lastPlayedAt:
              Math.max(cur.lastPlayedAt ?? 0, restored.lastPlayedAt ?? 0) || undefined,
            isOfflineReady: cur.isOfflineReady || restored.isOfflineReady,
          };
        });
        if (mergedTracks.length > 0) {
          await db.tracks.bulkPut(mergedTracks);
        }

        const existingPlaylists = await db.playlists.toArray();
        const existingPlMap = new Map(existingPlaylists.map((p) => [p.id, p]));
        for (const pl of parsed.playlists) {
          const cur = existingPlMap.get(pl.id);
          if (!cur) {
            await db.playlists.put(pl);
          } else if (!pl.isSmart) {
            const combinedIds = Array.from(new Set([...cur.trackIds, ...pl.trackIds]));
            await db.playlists.put({ ...cur, trackIds: combinedIds, updatedAt: Date.now() });
          }
        }

        for (const preset of parsed.eqPresets) {
          const exists = await db.eq_presets.get(preset.id);
          if (!exists) {
            await db.eq_presets.put(preset);
          }
        }

        const existingHistory = await db.listening_history.toArray();
        const historyKeys = new Set(existingHistory.map((e) => `${e.trackId}:${e.startedAt}`));
        const newEvents = parsed.listeningHistory
          .filter((e) => !historyKeys.has(`${e.trackId}:${e.startedAt}`))
          .map((e) => ({
            trackId: e.trackId,
            startedAt: e.startedAt,
            listenedSec: e.listenedSec,
            completed: e.completed,
            sourceType: e.sourceType,
          }));
        if (newEvents.length > 0) {
          await db.listening_history.bulkAdd(newEvents);
        }
      }
    );
  }

  // Re-hydrate live Zustand stores from DB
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
    mode,
    tracksRestored: preparedTracks.length,
    playlistsRestored: parsed.playlists.length,
    presetsRestored: parsed.eqPresets.length,
    historyEventsRestored: parsed.listeningHistory.length,
    tracksAwaitingRelink,
  };
}
