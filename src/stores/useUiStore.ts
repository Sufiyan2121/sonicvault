import { create } from 'zustand';
import { repos } from '../db/repositories';
import type {
  DemoPlaylistSummary,
  HomeFilterChip,
  LibraryFilterChip,
  NavHistoryEntry,
  RightDrawerTab,
  RouteView,
  ThemeAccent,
} from '../types/shell';

interface UiState {
  activeView: RouteView;
  activePlaylistId: string | null;
  history: NavHistoryEntry[];
  historyIndex: number;

  sidebarWidth: number;
  sidebarCollapsed: boolean;
  libraryFilter: LibraryFilterChip;
  librarySearch: string;
  homeChip: HomeFilterChip;
  searchQuery: string;

  rightDrawerOpen: boolean;
  activeRightTab: RightDrawerTab;
  fullScreenOpen: boolean;
  fullScreenTab: 'player' | 'visualizer' | 'lyrics' | 'audio-fx' | 'queue';
  mobileDrawerOpen: boolean;
  youtubeModalOpen: boolean;
  wrappedModalOpen: boolean;

  themeAccent: ThemeAccent;
  amoledBlack: boolean;
  shortcutsModalOpen: boolean;

  // Phase 1 shell preview playback state (replaced by real PlaybackRouter in Phase 4)
  previewPlaying: boolean;
  previewLiked: boolean;
  previewShuffle: boolean;
  previewRepeat: 'off' | 'all' | 'one';
  previewVolume: number;
  previewMuted: boolean;
  previewProgressPct: number;

  playlists: DemoPlaylistSummary[];

  navigate: (view: RouteView, playlistId?: string) => void;
  goBack: () => void;
  goForward: () => void;
  setSidebarWidth: (width: number) => void;
  toggleSidebarCollapsed: () => void;
  setLibraryFilter: (chip: LibraryFilterChip) => void;
  setLibrarySearch: (query: string) => void;
  setHomeChip: (chip: HomeFilterChip) => void;
  setSearchQuery: (query: string) => void;
  toggleRightDrawer: (tab?: RightDrawerTab) => void;
  setActiveRightTab: (tab: RightDrawerTab) => void;
  setFullScreenOpen: (open: boolean) => void;
  openFullScreenTab: (tab: 'player' | 'visualizer' | 'lyrics' | 'audio-fx' | 'queue') => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setYoutubeModalOpen: (open: boolean) => void;
  setWrappedModalOpen: (open: boolean) => void;
  setThemeAccent: (accent: ThemeAccent) => void;
  setAmoledBlack: (enabled: boolean) => void;
  setShortcutsModalOpen: (open: boolean) => void;
  togglePreviewPlaying: () => void;
  togglePreviewLiked: () => void;
  togglePreviewShuffle: () => void;
  cyclePreviewRepeat: () => void;
  setPreviewVolume: (vol: number) => void;
  togglePreviewMuted: () => void;
  setPreviewProgressPct: (pct: number) => void;
  syncFromSettings: (prefs: {
    themeAccent: ThemeAccent;
    amoledBlack?: boolean;
    sidebarWidth: number;
    rightDrawerOpen: boolean;
    activeRightTab: RightDrawerTab;
  }) => void;
}

const INITIAL_PLAYLISTS: DemoPlaylistSummary[] = [
  {
    id: 'liked-songs',
    name: 'Liked Songs',
    subtitle: 'Playlist • 0 songs',
    trackCount: 0,
    isSmart: true,
    isPinned: true,
    category: 'playlists',
    gradient: 'from-[#450af5] to-[#c4efd9]',
  },
  {
    id: 'offline-ready',
    name: 'Offline Vault',
    subtitle: 'Local & Cached • 0 songs',
    trackCount: 0,
    isSmart: true,
    isPinned: true,
    category: 'offline',
    gradient: 'from-[#006450] to-[#1ed760]',
  },
  {
    id: 'global-top-50',
    name: 'Top 50 - Global',
    subtitle: 'Live Charts • Updated daily',
    trackCount: 50,
    isSmart: true,
    isPinned: false,
    category: 'charts',
    gradient: 'from-[#1e3264] to-[#27856a]',
  },
  {
    id: 'recently-played',
    name: 'Recently Played',
    subtitle: 'Smart Mix • 0 songs',
    trackCount: 0,
    isSmart: true,
    isPinned: false,
    category: 'playlists',
    gradient: 'from-[#8d67ab] to-[#282828]',
  },
  {
    id: 'heavy-rotation',
    name: 'On Repeat',
    subtitle: 'Most Played • 0 songs',
    trackCount: 0,
    isSmart: true,
    isPinned: false,
    category: 'playlists',
    gradient: 'from-[#ba5d07] to-[#e8115b]',
  },
];

export const useUiStore = create<UiState>((set, get) => ({
  activeView: 'home',
  activePlaylistId: null,
  history: [{ view: 'home' }],
  historyIndex: 0,

  sidebarWidth: 280,
  sidebarCollapsed: false,
  libraryFilter: 'all',
  librarySearch: '',
  homeChip: 'all',
  searchQuery: '',

  rightDrawerOpen: true,
  activeRightTab: 'now-playing',
  fullScreenOpen: false,
  fullScreenTab: 'player',
  mobileDrawerOpen: false,
  youtubeModalOpen: false,
  wrappedModalOpen: false,

  themeAccent: 'spotify-green',
  amoledBlack: false,
  shortcutsModalOpen: false,

  previewPlaying: false,
  previewLiked: true,
  previewShuffle: false,
  previewRepeat: 'off',
  previewVolume: 82,
  previewMuted: false,
  previewProgressPct: 28,

  playlists: INITIAL_PLAYLISTS,

  navigate: (view, playlistId) => {
    const { history, historyIndex, activeView, activePlaylistId } = get();
    if (view === activeView && (playlistId ?? null) === activePlaylistId) return;
    const nextEntry: NavHistoryEntry = { view, playlistId };
    const nextHistory = [...history.slice(0, historyIndex + 1), nextEntry];
    set({
      activeView: view,
      activePlaylistId: playlistId ?? null,
      history: nextHistory,
      historyIndex: nextHistory.length - 1,
    });
  },

  goBack: () => {
    const { history, historyIndex } = get();
    if (historyIndex <= 0) return;
    const target = history[historyIndex - 1];
    set({
      activeView: target.view,
      activePlaylistId: target.playlistId ?? null,
      historyIndex: historyIndex - 1,
    });
  },

  goForward: () => {
    const { history, historyIndex } = get();
    if (historyIndex >= history.length - 1) return;
    const target = history[historyIndex + 1];
    set({
      activeView: target.view,
      activePlaylistId: target.playlistId ?? null,
      historyIndex: historyIndex + 1,
    });
  },

  setSidebarWidth: (width) => {
    const clamped = Math.max(240, Math.min(360, width));
    set({ sidebarWidth: clamped });
    void repos.settings.patch({ sidebarWidthPx: clamped });
  },

  toggleSidebarCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setLibraryFilter: (chip) =>
    set((s) => ({ libraryFilter: s.libraryFilter === chip ? 'all' : chip })),
  setLibrarySearch: (query) => set({ librarySearch: query }),
  setHomeChip: (chip) => set({ homeChip: chip }),
  setSearchQuery: (query) => set({ searchQuery: query }),

  toggleRightDrawer: (tab) =>
    set((s) => {
      if (tab && (!s.rightDrawerOpen || s.activeRightTab !== tab)) {
        void repos.settings.patch({ rightDrawerOpen: true, activeRightTab: tab });
        return { rightDrawerOpen: true, activeRightTab: tab };
      }
      const nextOpen = !s.rightDrawerOpen;
      void repos.settings.patch({ rightDrawerOpen: nextOpen });
      return { rightDrawerOpen: nextOpen };
    }),

  setActiveRightTab: (tab) => {
    set({ rightDrawerOpen: true, activeRightTab: tab });
    void repos.settings.patch({ rightDrawerOpen: true, activeRightTab: tab });
  },
  setFullScreenOpen: (open) => set({ fullScreenOpen: open }),
  openFullScreenTab: (tab) => set({ fullScreenOpen: true, fullScreenTab: tab }),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setYoutubeModalOpen: (open) => set({ youtubeModalOpen: open }),
  setWrappedModalOpen: (open) => set({ wrappedModalOpen: open }),

  setThemeAccent: (accent) => {
    document.documentElement.setAttribute('data-theme', accent);
    set({ themeAccent: accent });
    void repos.settings.patch({ themeAccent: accent });
  },

  setAmoledBlack: (enabled) => {
    document.documentElement.setAttribute('data-amoled', enabled ? 'true' : 'false');
    set({ amoledBlack: enabled });
    void repos.settings.patch({ amoledBlack: enabled });
  },

  setShortcutsModalOpen: (open) => set({ shortcutsModalOpen: open }),

  togglePreviewPlaying: () => set((s) => ({ previewPlaying: !s.previewPlaying })),
  togglePreviewLiked: () => set((s) => ({ previewLiked: !s.previewLiked })),
  togglePreviewShuffle: () => set((s) => ({ previewShuffle: !s.previewShuffle })),
  cyclePreviewRepeat: () =>
    set((s) => ({
      previewRepeat: s.previewRepeat === 'off' ? 'all' : s.previewRepeat === 'all' ? 'one' : 'off',
    })),
  setPreviewVolume: (vol) => set({ previewVolume: Math.max(0, Math.min(100, vol)), previewMuted: vol === 0 }),
  togglePreviewMuted: () => set((s) => ({ previewMuted: !s.previewMuted })),
  setPreviewProgressPct: (pct) => set({ previewProgressPct: Math.max(0, Math.min(100, pct)) }),
  syncFromSettings: (prefs) => {
    document.documentElement.setAttribute('data-theme', prefs.themeAccent);
    document.documentElement.setAttribute('data-amoled', prefs.amoledBlack ? 'true' : 'false');
    set({
      themeAccent: prefs.themeAccent,
      amoledBlack: Boolean(prefs.amoledBlack),
      sidebarWidth: Math.max(240, Math.min(360, prefs.sidebarWidth)),
      rightDrawerOpen: prefs.rightDrawerOpen,
      activeRightTab: prefs.activeRightTab,
    });
  },
}));
