import { repos } from '../db/repositories';
import { DEFAULT_APP_SETTINGS, seedDatabase } from '../db/seed';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useUiStore } from '../stores/useUiStore';
import { useAuthStore } from '../stores/useAuthStore';

let bootstrapPromise: Promise<void> | null = null;

export function hydrateApp(): Promise<void> {
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    await seedDatabase();

    const [settings, presets, tracks, playlists, session] = await Promise.all([
      repos.settings.get(),
      repos.eqPresets.getAll(),
      repos.tracks.getAll(),
      repos.playlists.getAll(),
      repos.session.get(),
    ]);

    const resolvedSettings = settings
      ? { ...DEFAULT_APP_SETTINGS, ...settings }
      : DEFAULT_APP_SETTINGS;

    await useSettingsStore.getState().hydrateSettings(resolvedSettings);
    useAudioFxStore.getState().hydrateAudioFx(presets, resolvedSettings);
    useLibraryStore.getState().hydrateLibrary(tracks, playlists);
    usePlayerStore.getState().hydrateFromSession(session, resolvedSettings.defaultVolume);

    // Sync UI shell preferences with persisted settings
    useUiStore.getState().syncFromSettings({
      themeAccent: resolvedSettings.themeAccent,
      amoledBlack: resolvedSettings.amoledBlack,
      sidebarWidth: resolvedSettings.sidebarWidthPx,
      rightDrawerOpen: resolvedSettings.rightDrawerOpen,
      activeRightTab: resolvedSettings.activeRightTab,
    });

    // Initialize optional Supabase auth & multi-device sync
    void useAuthStore.getState().initAuth();
  })();

  return bootstrapPromise;
}

export function resetHydrateForTests(): void {
  bootstrapPromise = null;
}
