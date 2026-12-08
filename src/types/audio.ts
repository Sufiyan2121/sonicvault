export type VibeMode = 'normal' | 'slowed_reverb' | 'nightcore';

export type VisualizerStyle = 'bars' | 'wave' | 'radial';

export type RepeatMode = 'off' | 'all' | 'one';

export type ShuffleMode = 'off' | 'standard' | 'smart';

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'crossfading'
  | 'error';

export interface EqPreset {
  id: string;
  name: string;
  isBuiltIn: boolean;
  preampDb: number;
  bandGainsDb: [number, number, number, number, number];
  vibeMode: VibeMode;
}

export interface AbLoopState {
  pointASec: number | null;
  pointBSec: number | null;
  active: boolean;
}

export interface SleepTimerState {
  active: boolean;
  mode: 'duration' | 'end_of_track';
  endsAtMs: number | null;
  totalMinutes: number | null;
}
