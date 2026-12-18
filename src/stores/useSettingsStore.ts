import { create } from 'zustand';
import { repos } from '../db/repositories';
import { DEFAULT_APP_SETTINGS } from '../db/seed';
import { notifyLocalDataChanged } from '../services/syncEvents';
import {
  cleanOrphanBlobs,
  getStorageQuotaEstimate,
  requestPersistentStorage,
} from '../db/storageQuota';
import type { AppSettings, StorageQuotaInfo } from '../types/settings';

interface SettingsState {
  settings: AppSettings;
  quota: StorageQuotaInfo;
  hydrated: boolean;

  hydrateSettings: (settings?: AppSettings) => Promise<void>;
  updateSettings: (changes: Partial<AppSettings>) => Promise<void>;
  refreshQuota: () => Promise<void>;
  enablePersistentStorage: () => Promise<boolean>;
  clearChartCache: () => Promise<void>;
  runOrphanCleanup: () => Promise<number>;
}

const INITIAL_QUOTA: StorageQuotaInfo = {
  usageBytes: 0,
  quotaBytes: 0,
  audioBytes: 0,
  artworkBytes: 0,
  isPersisted: false,
  supported: false,
};

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_APP_SETTINGS,
  quota: INITIAL_QUOTA,
  hydrated: false,

  hydrateSettings: async (loadedSettings) => {
    const next = loadedSettings ?? DEFAULT_APP_SETTINGS;
    document.documentElement.setAttribute('data-theme', next.themeAccent);
    set({ settings: next, hydrated: true });
    await get().refreshQuota();
  },

  updateSettings: async (changes) => {
    const merged: AppSettings = {
      ...get().settings,
      ...changes,
      key: 'user_preferences',
    };
    if (changes.themeAccent) {
      document.documentElement.setAttribute('data-theme', changes.themeAccent);
    }
    set({ settings: merged });
    await repos.settings.save(merged);
    notifyLocalDataChanged();
  },

  refreshQuota: async () => {
    const quota = await getStorageQuotaEstimate();
    set({ quota });
  },

  enablePersistentStorage: async () => {
    const granted = await requestPersistentStorage();
    await get().refreshQuota();
    return granted;
  },

  clearChartCache: async () => {
    await repos.chartCache.clearAll();
    await get().refreshQuota();
  },

  runOrphanCleanup: async () => {
    const removed = await cleanOrphanBlobs();
    await get().refreshQuota();
    return removed;
  },
}));
