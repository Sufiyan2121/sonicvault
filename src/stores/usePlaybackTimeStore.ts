import { create } from 'zustand';

interface PlaybackTimeState {
  currentTimeSec: number;
  durationSec: number;
  bufferedPct: number;
  setPlaybackTime: (currentTimeSec: number, durationSec?: number, bufferedPct?: number) => void;
  resetPlaybackTime: () => void;
}

export const usePlaybackTimeStore = create<PlaybackTimeState>((set) => ({
  currentTimeSec: 0,
  durationSec: 0,
  bufferedPct: 0,

  setPlaybackTime: (currentTimeSec, durationSec, bufferedPct) =>
    set((state) => ({
      currentTimeSec,
      durationSec: durationSec ?? state.durationSec,
      bufferedPct: bufferedPct ?? state.bufferedPct,
    })),

  resetPlaybackTime: () => set({ currentTimeSec: 0, durationSec: 0, bufferedPct: 0 }),
}));
