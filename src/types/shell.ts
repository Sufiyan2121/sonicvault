export type RouteView =
  | 'home'
  | 'search'
  | 'your-library'
  | 'charts'
  | 'library'
  | 'playlist'
  | 'stats'
  | 'settings';

export type RightDrawerTab = 'now-playing' | 'queue' | 'lyrics' | 'audio-fx';

export type HomeFilterChip = 'all' | 'music' | 'offline' | 'charts';

export type ThemeAccent =
  | 'spotify-green'
  | 'cyber-cyan'
  | 'solar-amber'
  | 'ultraviolet'
  | 'crimson-rose';

export interface ThemePreset {
  id: ThemeAccent;
  label: string;
  swatch: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  { id: 'spotify-green', label: 'Spotify Green (Default)', swatch: '#1ed760' },
  { id: 'cyber-cyan', label: 'Cyber Cyan', swatch: '#22d3ee' },
  { id: 'solar-amber', label: 'Solar Amber', swatch: '#f59e0b' },
  { id: 'ultraviolet', label: 'Ultraviolet', swatch: '#a855f7' },
  { id: 'crimson-rose', label: 'Crimson Rose', swatch: '#fb7185' },
];

export type LibraryFilterChip = 'all' | 'playlists' | 'offline' | 'charts';

export interface NavHistoryEntry {
  view: RouteView;
  playlistId?: string;
}

export interface DemoPlaylistSummary {
  id: string;
  name: string;
  subtitle: string;
  trackCount: number;
  isSmart?: boolean;
  isPinned?: boolean;
  category: 'playlists' | 'offline' | 'charts';
  gradient: string;
}
