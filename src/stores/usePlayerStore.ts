import { create } from 'zustand';
import { repos } from '../db/repositories';
import { DEFAULT_PLAYBACK_SESSION } from '../db/seed';
import type { AbLoopState, PlaybackStatus, RepeatMode, ShuffleMode } from '../types/audio';
import type { PlaybackSession } from '../types/settings';
import { interleaveSmartRecommendations } from '../utils/smartShuffle';
import { usePlaybackTimeStore } from './usePlaybackTimeStore';

function fisherYatesShuffle(ids: string[], pinnedFirstId?: string | null): string[] {
  const pool = pinnedFirstId ? ids.filter((id) => id !== pinnedFirstId) : [...ids];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pinnedFirstId && ids.includes(pinnedFirstId) ? [pinnedFirstId, ...pool] : pool;
}

export function pickRandomTrackId(ids: string[], excludeId?: string | null): string | null {
  if (ids.length === 0) return null;
  if (ids.length === 1) return ids[0];
  const candidates = excludeId ? ids.filter((id) => id !== excludeId) : ids;
  const pool = candidates.length > 0 ? candidates : ids;
  return pool[Math.floor(Math.random() * pool.length)] ?? ids[0];
}

interface PlayerState {
  status: PlaybackStatus;
  originalQueueIds: string[];
  activeQueueIds: string[];
  priorityQueueIds: string[];
  smartRecommendedIds: string[];
  currentIndex: number;
  currentTrackId: string | null;
  repeatMode: RepeatMode;
  shuffleMode: ShuffleMode;
  volume: number;
  muted: boolean;
  abLoop: AbLoopState;

  hydrateFromSession: (session?: PlaybackSession, defaultVolume?: number) => void;
  persistSession: () => Promise<void>;
  setStatus: (status: PlaybackStatus) => void;
  setQueueAndSelect: (queueIds: string[], startTrackId: string) => void;
  startShuffledQueue: (queueIds: string[], mode?: 'standard' | 'smart') => string | null;
  playNextInQueue: (trackId: string) => void;
  addToQueue: (trackId: string) => void;
  removeFromPriorityQueue: (index: number) => void;
  reorderPriorityQueue: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  toggleShuffle: (smart?: boolean) => void;
  applySmartRecommendations: (recIds: string[]) => void;
  appendAutoRecommendations: (recIds: string[]) => void;
  cycleRepeat: () => void;
  setVolume: (volume: number) => void;
  toggleMuted: () => void;
  setAbPointA: (sec: number) => void;
  setAbPointB: (sec: number) => void;
  clearAbLoop: () => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  status: 'idle',
  originalQueueIds: [],
  activeQueueIds: [],
  priorityQueueIds: [],
  smartRecommendedIds: [],
  currentIndex: -1,
  currentTrackId: null,
  repeatMode: 'off',
  shuffleMode: 'off',
  volume: 0.82,
  muted: false,
  abLoop: { pointASec: null, pointBSec: null, active: false },

  hydrateFromSession: (session, defaultVolume = 0.82) => {
    const s = session ?? DEFAULT_PLAYBACK_SESSION;
    set({
      originalQueueIds: s.originalQueueIds,
      activeQueueIds: s.activeQueueIds,
      priorityQueueIds: s.priorityQueueIds,
      currentIndex: s.currentIndex,
      currentTrackId: s.currentTrackId,
      repeatMode: s.repeatMode,
      shuffleMode: s.shuffleMode,
      volume: defaultVolume,
      status: s.currentTrackId ? 'paused' : 'idle',
    });
    if (s.currentPositionSec > 0) {
      usePlaybackTimeStore.getState().setPlaybackTime(s.currentPositionSec);
    }
  },

  persistSession: async () => {
    const state = get();
    const pos = usePlaybackTimeStore.getState().currentTimeSec;
    await repos.session.save({
      key: 'current_session',
      originalQueueIds: state.originalQueueIds,
      activeQueueIds: state.activeQueueIds,
      priorityQueueIds: state.priorityQueueIds,
      currentIndex: state.currentIndex,
      currentTrackId: state.currentTrackId,
      currentPositionSec: pos,
      repeatMode: state.repeatMode,
      shuffleMode: state.shuffleMode,
      updatedAt: Date.now(),
    });
  },

  setStatus: (status) => set({ status }),

  setQueueAndSelect: (queueIds, startTrackId) => {
    const { shuffleMode } = get();
    const original = [...queueIds];
    const active =
      shuffleMode === 'off' ? original : fisherYatesShuffle(original, startTrackId);
    const idx = Math.max(0, active.indexOf(startTrackId));
    set({
      originalQueueIds: original,
      activeQueueIds: active,
      smartRecommendedIds: [],
      currentIndex: idx,
      currentTrackId: startTrackId,
      abLoop: { pointASec: null, pointBSec: null, active: false },
    });
    void get().persistSession();
  },

  startShuffledQueue: (queueIds, mode = 'standard') => {
    const currentId = get().currentTrackId;
    const startId = pickRandomTrackId(queueIds, currentId);
    if (!startId) return null;
    const original = [...queueIds];
    const active = fisherYatesShuffle(original, startId);
    set({
      shuffleMode: mode,
      originalQueueIds: original,
      activeQueueIds: active,
      smartRecommendedIds: [],
      currentIndex: 0,
      currentTrackId: startId,
      abLoop: { pointASec: null, pointBSec: null, active: false },
    });
    void get().persistSession();
    return startId;
  },

  playNextInQueue: (trackId) => {
    set((s) => ({ priorityQueueIds: [trackId, ...s.priorityQueueIds] }));
    void get().persistSession();
  },

  addToQueue: (trackId) => {
    set((s) => ({ priorityQueueIds: [...s.priorityQueueIds, trackId] }));
    void get().persistSession();
  },

  removeFromPriorityQueue: (index) => {
    set((s) => ({
      priorityQueueIds: s.priorityQueueIds.filter((_, idx) => idx !== index),
    }));
    void get().persistSession();
  },

  reorderPriorityQueue: (fromIndex, toIndex) => {
    set((s) => {
      const next = [...s.priorityQueueIds];
      const [moved] = next.splice(fromIndex, 1);
      if (moved === undefined) return s;
      next.splice(toIndex, 0, moved);
      return { priorityQueueIds: next };
    });
    void get().persistSession();
  },

  clearQueue: () => {
    set({
      priorityQueueIds: [],
      activeQueueIds: [],
      originalQueueIds: [],
      currentIndex: -1,
    });
    void get().persistSession();
  },

  toggleShuffle: (smart = false) => {
    const { shuffleMode, originalQueueIds, currentTrackId } = get();
    if (shuffleMode === 'off') {
      const mode: ShuffleMode = smart ? 'smart' : 'standard';
      const shuffled = fisherYatesShuffle(originalQueueIds, currentTrackId);
      set({
        shuffleMode: mode,
        activeQueueIds: shuffled,
        currentIndex: currentTrackId ? Math.max(0, shuffled.indexOf(currentTrackId)) : -1,
      });
    } else {
      const restored = [...originalQueueIds];
      set({
        shuffleMode: 'off',
        activeQueueIds: restored,
        smartRecommendedIds: [],
        currentIndex: currentTrackId ? Math.max(0, restored.indexOf(currentTrackId)) : -1,
      });
    }
    void get().persistSession();
  },

  applySmartRecommendations: (recIds) => {
    const { activeQueueIds, currentTrackId, shuffleMode } = get();
    if (shuffleMode === 'off' || recIds.length === 0) return;
    const merged = interleaveSmartRecommendations(activeQueueIds, recIds, 3);
    set({
      shuffleMode: 'smart',
      activeQueueIds: merged,
      smartRecommendedIds: recIds,
      currentIndex: currentTrackId ? Math.max(0, merged.indexOf(currentTrackId)) : -1,
    });
    void get().persistSession();
  },

  appendAutoRecommendations: (recIds) => {
    if (recIds.length === 0) return;
    const { activeQueueIds, originalQueueIds, smartRecommendedIds } = get();
    const existing = new Set(activeQueueIds);
    const additions = recIds.filter((id) => !existing.has(id));
    if (additions.length === 0) return;

    set({
      activeQueueIds: [...activeQueueIds, ...additions],
      originalQueueIds: [...originalQueueIds, ...additions],
      smartRecommendedIds: Array.from(new Set([...smartRecommendedIds, ...additions])),
    });
    void get().persistSession();
  },

  cycleRepeat: () => {
    set((s) => ({
      repeatMode: s.repeatMode === 'off' ? 'all' : s.repeatMode === 'all' ? 'one' : 'off',
    }));
    void get().persistSession();
  },

  setVolume: (volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    set({ volume: clamped, muted: clamped === 0 });
    void repos.settings.patch({ defaultVolume: clamped });
  },

  toggleMuted: () => set((s) => ({ muted: !s.muted })),

  setAbPointA: (sec) =>
    set((s) => {
      const b = s.abLoop.pointBSec;
      const validActive = b !== null && b > sec;
      return {
        abLoop: { pointASec: sec, pointBSec: b, active: validActive },
      };
    }),

  setAbPointB: (sec) =>
    set((s) => {
      const a = s.abLoop.pointASec;
      if (a === null || sec <= a) {
        return { abLoop: { pointASec: sec, pointBSec: null, active: false } };
      }
      return { abLoop: { pointASec: a, pointBSec: sec, active: true } };
    }),

  clearAbLoop: () => set({ abLoop: { pointASec: null, pointBSec: null, active: false } }),
}));
