import { beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../stores/useUiStore';

describe('useUiStore (Phase 1 Spotify UI Shell)', () => {
  beforeEach(() => {
    useUiStore.setState({
      activeView: 'home',
      activePlaylistId: null,
      history: [{ view: 'home' }],
      historyIndex: 0,
      sidebarWidth: 280,
      sidebarCollapsed: false,
      libraryFilter: 'all',
      rightDrawerOpen: true,
      activeRightTab: 'now-playing',
      themeAccent: 'spotify-green',
    });
  });

  it('tracks navigation history for Back and Forward actions', () => {
    const store = useUiStore.getState();
    store.navigate('search');
    store.navigate('playlist', 'liked-songs');

    expect(useUiStore.getState().activeView).toBe('playlist');
    expect(useUiStore.getState().activePlaylistId).toBe('liked-songs');

    useUiStore.getState().goBack();
    expect(useUiStore.getState().activeView).toBe('search');

    useUiStore.getState().goForward();
    expect(useUiStore.getState().activeView).toBe('playlist');
  });

  it('clamps sidebar resize width between 240px and 360px', () => {
    useUiStore.getState().setSidebarWidth(120);
    expect(useUiStore.getState().sidebarWidth).toBe(240);

    useUiStore.getState().setSidebarWidth(500);
    expect(useUiStore.getState().sidebarWidth).toBe(360);
  });

  it('defaults to spotify-green and switches accent themes cleanly', () => {
    expect(useUiStore.getState().themeAccent).toBe('spotify-green');
    useUiStore.getState().setThemeAccent('cyber-cyan');
    expect(document.documentElement.getAttribute('data-theme')).toBe('cyber-cyan');
  });
});
