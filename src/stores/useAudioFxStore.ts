import { create } from 'zustand';
import { repos } from '../db/repositories';
import { BUILT_IN_EQ_PRESETS } from '../db/seed';
import { notifyLocalDataChanged } from '../services/syncEvents';
import type { EqPreset, SleepTimerState, VibeMode, VisualizerStyle } from '../types/audio';
import type { AppSettings } from '../types/settings';

interface AudioFxState {
  presets: EqPreset[];
  activePresetId: string;
  preampDb: number;
  bandGainsDb: [number, number, number, number, number];
  eqBypassed: boolean;
  vibeMode: VibeMode;
  crossfadeSec: number;
  playbackRate: number;
  visualizerStyle: VisualizerStyle;
  sleepTimer: SleepTimerState;

  hydrateAudioFx: (presets: EqPreset[], settings: AppSettings) => void;
  selectPreset: (presetId: string) => void;
  setBandGain: (bandIndex: 0 | 1 | 2 | 3 | 4, gainDb: number) => void;
  setPreampDb: (preampDb: number) => void;
  toggleEqBypass: () => void;
  setVibeMode: (mode: VibeMode) => void;
  setCrossfadeSec: (sec: number) => void;
  setPlaybackRate: (rate: number) => void;
  setVisualizerStyle: (style: VisualizerStyle) => void;
  saveCustomPreset: (name: string) => Promise<EqPreset>;
  deleteCustomPreset: (presetId: string) => Promise<void>;
  startSleepTimer: (mode: 'duration' | 'end_of_track', minutes?: number) => void;
  cancelSleepTimer: () => void;
}

export const useAudioFxStore = create<AudioFxState>((set, get) => ({
  presets: BUILT_IN_EQ_PRESETS,
  activePresetId: 'eq-flat',
  preampDb: 0,
  bandGainsDb: [0, 0, 0, 0, 0],
  eqBypassed: false,
  vibeMode: 'normal',
  crossfadeSec: 0,
  playbackRate: 1,
  visualizerStyle: 'bars',
  sleepTimer: { active: false, mode: 'duration', endsAtMs: null, totalMinutes: null },

  hydrateAudioFx: (presets, settings) => {
    const list = presets.length > 0 ? presets : BUILT_IN_EQ_PRESETS;
    const active = list.find((p) => p.id === settings.activeEqPresetId) ?? list[0];
    set({
      presets: list,
      activePresetId: active.id,
      preampDb: active.preampDb,
      bandGainsDb: [...active.bandGainsDb],
      vibeMode: active.vibeMode,
      eqBypassed: settings.eqBypassed,
      crossfadeSec: settings.crossfadeSec,
      playbackRate: settings.playbackRate,
      visualizerStyle: settings.visualizerStyle,
    });
  },

  selectPreset: (presetId) => {
    const preset = get().presets.find((p) => p.id === presetId);
    if (!preset) return;
    set({
      activePresetId: preset.id,
      preampDb: preset.preampDb,
      bandGainsDb: [...preset.bandGainsDb],
      vibeMode: preset.vibeMode,
    });
    void repos.settings.patch({ activeEqPresetId: preset.id });
    notifyLocalDataChanged();
  },

  setBandGain: (bandIndex, gainDb) => {
    const clamped = Math.max(-12, Math.min(12, gainDb));
    set((state) => {
      const next: [number, number, number, number, number] = [...state.bandGainsDb];
      next[bandIndex] = clamped;
      return { bandGainsDb: next, activePresetId: 'custom-unsaved' };
    });
  },

  setPreampDb: (preampDb) => {
    const clamped = Math.max(-12, Math.min(12, preampDb));
    set({ preampDb: clamped, activePresetId: 'custom-unsaved' });
  },

  toggleEqBypass: () => {
    const next = !get().eqBypassed;
    set({ eqBypassed: next });
    void repos.settings.patch({ eqBypassed: next });
    notifyLocalDataChanged();
  },

  setVibeMode: (mode) => {
    const rate = mode === 'slowed_reverb' ? 0.84 : mode === 'nightcore' ? 1.22 : 1;
    set({ vibeMode: mode, playbackRate: rate });
    void repos.settings.patch({ playbackRate: rate });
    notifyLocalDataChanged();
  },

  setCrossfadeSec: (sec) => {
    const clamped = Math.max(0, Math.min(12, Math.round(sec)));
    set({ crossfadeSec: clamped });
    void repos.settings.patch({ crossfadeSec: clamped });
    notifyLocalDataChanged();
  },

  setPlaybackRate: (rate) => {
    const clamped = Math.max(0.5, Math.min(2, Number(rate.toFixed(2))));
    set({ playbackRate: clamped });
    void repos.settings.patch({ playbackRate: clamped });
    notifyLocalDataChanged();
  },

  setVisualizerStyle: (style) => {
    set({ visualizerStyle: style });
    void repos.settings.patch({ visualizerStyle: style });
    notifyLocalDataChanged();
  },

  saveCustomPreset: async (name) => {
    const { preampDb, bandGainsDb, vibeMode } = get();
    const preset: EqPreset = {
      id: `eq-custom-${crypto.randomUUID()}`,
      name: name.trim() || 'Custom Preset',
      isBuiltIn: false,
      preampDb,
      bandGainsDb: [...bandGainsDb],
      vibeMode,
    };
    await repos.eqPresets.put(preset);
    await repos.tombstones.remove(`eq_preset:${preset.id}`);
    set((state) => ({
      presets: [...state.presets, preset],
      activePresetId: preset.id,
    }));
    void repos.settings.patch({ activeEqPresetId: preset.id });
    notifyLocalDataChanged();
    return preset;
  },

  deleteCustomPreset: async (presetId) => {
    const target = get().presets.find((p) => p.id === presetId);
    if (!target || target.isBuiltIn) return;
    await repos.eqPresets.remove(presetId);
    await repos.tombstones.put({
      key: `eq_preset:${presetId}`,
      entityType: 'eq_preset',
      entityId: presetId,
      deletedAt: Date.now(),
    });
    set((state) => {
      const remaining = state.presets.filter((p) => p.id !== presetId);
      const fallbackActive =
        state.activePresetId === presetId ? 'eq-flat' : state.activePresetId;
      return { presets: remaining, activePresetId: fallbackActive };
    });
    notifyLocalDataChanged();
  },

  startSleepTimer: (mode, minutes = 15) => {
    const endsAtMs = mode === 'duration' ? Date.now() + minutes * 60_000 : null;
    set({
      sleepTimer: {
        active: true,
        mode,
        endsAtMs,
        totalMinutes: mode === 'duration' ? minutes : null,
      },
    });
  },

  cancelSleepTimer: () =>
    set({
      sleepTimer: { active: false, mode: 'duration', endsAtMs: null, totalMinutes: null },
    }),
}));
