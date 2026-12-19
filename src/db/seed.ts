import type { EqPreset } from '../types/audio';
import type { Playlist } from '../types/music';
import type { AppSettings, PlaybackSession } from '../types/settings';
import { db, type SonicVaultDB } from './database';

export const BUILT_IN_EQ_PRESETS: EqPreset[] = [
  {
    id: 'eq-flat',
    name: 'Flat',
    isBuiltIn: true,
    preampDb: 0,
    bandGainsDb: [0, 0, 0, 0, 0],
    vibeMode: 'normal',
  },
  {
    id: 'eq-bass-boost',
    name: 'Bass Boost',
    isBuiltIn: true,
    preampDb: -3,
    bandGainsDb: [6, 3.5, 0, -0.5, 1],
    vibeMode: 'normal',
  },
  {
    id: 'eq-vocal-clarity',
    name: 'Vocal Clarity',
    isBuiltIn: true,
    preampDb: -1.5,
    bandGainsDb: [-2.5, -1, 3.5, 4.5, 2],
    vibeMode: 'normal',
  },
  {
    id: 'eq-electronic',
    name: 'Electronic / EDM',
    isBuiltIn: true,
    preampDb: -2.5,
    bandGainsDb: [5, 1.5, -1.5, 3, 4.5],
    vibeMode: 'normal',
  },
  {
    id: 'eq-pop',
    name: 'Pop',
    isBuiltIn: true,
    preampDb: -1.5,
    bandGainsDb: [2, 1, 2, 3, 1.5],
    vibeMode: 'normal',
  },
  {
    id: 'eq-rock',
    name: 'Rock',
    isBuiltIn: true,
    preampDb: -2,
    bandGainsDb: [4, 2, -1, 3.5, 4],
    vibeMode: 'normal',
  },
  {
    id: 'eq-acoustic',
    name: 'Acoustic',
    isBuiltIn: true,
    preampDb: -1,
    bandGainsDb: [1.5, 2.5, 1.5, 2, 3],
    vibeMode: 'normal',
  },
  {
    id: 'eq-late-night',
    name: 'Late Night',
    isBuiltIn: true,
    preampDb: -1,
    bandGainsDb: [-3, 1.5, 2, 1, -2.5],
    vibeMode: 'normal',
  },
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  key: 'user_preferences',
  themeAccent: 'spotify-green',
  amoledBlack: false,
  compactDensity: false,
  showSourceBadges: true,
  crossfadeSec: 0,
  defaultVolume: 0.82,
  playbackRate: 1,
  youtubeApiKey: '',
  converterApiUrl: '',
  rapidApiKey: '',
  rapidApiHost: 'youtube-mp3-audio-video-downloader.p.rapidapi.com',
  supabaseUrl: '',
  supabaseAnonKey: '',
  syncApiKeys: false,
  activeEqPresetId: 'eq-flat',
  eqBypassed: false,
  smartShuffleEnabled: true,
  autoPlaySimilarVibe: true,
  autoCacheLyrics: true,
  visualizerStyle: 'bars',
  sidebarWidthPx: 280,
  rightDrawerOpen: true,
  activeRightTab: 'now-playing',
};

export const DEFAULT_PLAYBACK_SESSION: PlaybackSession = {
  key: 'current_session',
  originalQueueIds: [],
  activeQueueIds: [],
  priorityQueueIds: [],
  currentIndex: -1,
  currentTrackId: null,
  currentPositionSec: 0,
  repeatMode: 'off',
  shuffleMode: 'off',
  updatedAt: Date.now(),
};

export function createSmartPlaylists(now = Date.now()): Playlist[] {
  return [
    {
      id: 'liked-songs',
      name: 'Liked Songs',
      description: 'All your favorited tracks across local & streaming sources.',
      coverMode: 'gradient',
      gradient: 'from-[#450af5] to-[#c4efd9]',
      trackIds: [],
      isPinned: true,
      isSmart: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'offline-ready',
      name: 'Offline Vault',
      description: 'Local audio files and cached open tracks ready without internet.',
      coverMode: 'gradient',
      gradient: 'from-[#006450] to-[#1ed760]',
      trackIds: [],
      isPinned: true,
      isSmart: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'recently-played',
      name: 'Recently Played',
      description: 'Your latest listening history in reverse chronological order.',
      coverMode: 'gradient',
      gradient: 'from-[#8d67ab] to-[#282828]',
      trackIds: [],
      isPinned: false,
      isSmart: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'heavy-rotation',
      name: 'On Repeat',
      description: 'Your most played songs ranked by total plays.',
      coverMode: 'gradient',
      gradient: 'from-[#ba5d07] to-[#e8115b]',
      trackIds: [],
      isPinned: false,
      isSmart: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export async function seedDatabase(database: SonicVaultDB = db): Promise<void> {
  await database.transaction(
    'rw',
    [database.eq_presets, database.playlists, database.app_settings, database.playback_session],
    async () => {
      for (const preset of BUILT_IN_EQ_PRESETS) {
        const existing = await database.eq_presets.get(preset.id);
        if (!existing) {
          await database.eq_presets.put(preset);
        }
      }

      const smartPlaylists = createSmartPlaylists();
      for (const playlist of smartPlaylists) {
        const existing = await database.playlists.get(playlist.id);
        if (!existing) {
          await database.playlists.put(playlist);
        }
      }

      const settings = await database.app_settings.get('user_preferences');
      if (!settings) {
        await database.app_settings.put(DEFAULT_APP_SETTINGS);
      }

      const session = await database.playback_session.get('current_session');
      if (!session) {
        await database.playback_session.put({
          ...DEFAULT_PLAYBACK_SESSION,
          updatedAt: Date.now(),
        });
      }
    }
  );
}
