import { useEffect } from 'react';
import { playbackRouter } from './audio/PlaybackRouter';
import { AppShell } from './components/layout/AppShell';
import { hydrateApp } from './db/hydrateApp';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useToastStore } from './stores/useToastStore';

export function App() {
  useKeyboardShortcuts(() => {
    useToastStore
      .getState()
      .pushToast(
        'Shortcuts: Space Play/Pause • ←/→ Seek • Shift+←/→ Skip • [ / ] A-B Loop • Q/Y/E Drawer • F Fullscreen',
        'info',
        5000
      );
  });

  useEffect(() => {
    void hydrateApp().then(() => {
      playbackRouter.init();
    });
  }, []);

  return <AppShell />;
}

export default App;
