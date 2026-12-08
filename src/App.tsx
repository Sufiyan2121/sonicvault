import { useEffect } from 'react';
import { AppShell } from './components/layout/AppShell';
import { hydrateApp } from './db/hydrateApp';

export function App() {
  useEffect(() => {
    void hydrateApp();
  }, []);

  return <AppShell />;
}

export default App;
