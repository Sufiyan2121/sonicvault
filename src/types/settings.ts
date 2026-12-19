import type { RepeatMode, ShuffleMode, VisualizerStyle } from './audio';
import type { RightDrawerTab, ThemeAccent } from './shell';

export interface AppSettings {
  key: 'user_preferences';
  themeAccent: ThemeAccent;
  amoledBlack?: boolean;
  compactDensity: boolean;
  showSourceBadges: boolean;
  crossfadeSec: number;
  defaultVolume: number;
  playbackRate: number;
  youtubeApiKey: string;
  converterApiUrl?: string;
  rapidApiKey?: string;
  rapidApiHost?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  syncApiKeys?: boolean;
  activeEqPresetId: string;
  eqBypassed: boolean;
  smartShuffleEnabled: boolean;
  autoPlaySimilarVibe?: boolean;
  autoCacheLyrics: boolean;
  visualizerStyle: VisualizerStyle;
  sidebarWidthPx: number;
  rightDrawerOpen: boolean;
  activeRightTab: RightDrawerTab;
}

export interface PlaybackSession {
  key: 'current_session';
  originalQueueIds: string[];
  activeQueueIds: string[];
  priorityQueueIds: string[];
  currentIndex: number;
  currentTrackId: string | null;
  currentPositionSec: number;
  repeatMode: RepeatMode;
  shuffleMode: ShuffleMode;
  updatedAt: number;
}

export interface StorageQuotaInfo {
  usageBytes: number;
  quotaBytes: number;
  audioBytes: number;
  artworkBytes: number;
  isPersisted: boolean;
  supported: boolean;
}
