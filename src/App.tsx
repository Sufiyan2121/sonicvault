import { useEffect } from 'react';
import { playbackRouter } from './audio/PlaybackRouter';
import { AppShell } from './components/layout/AppShell';
import { hydrateApp } from './db/hydrateApp';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useUiStore } from './stores/useUiStore';

export function App() {
  useKeyboardShortcuts(() => {
    const ui = useUiStore.getState();
    ui.setShortcutsModalOpen(!ui.shortcutsModalOpen);
  });

  useEffect(() => {
    void hydrateApp().then(() => {
      playbackRouter.init();
    });
  }, []);

  return <AppShell />;
}

export default App;
