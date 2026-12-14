import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initPwaListeners, usePwaStore } from './stores/usePwaStore';
import { useToastStore } from './stores/useToastStore';

initPwaListeners();

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    usePwaStore.getState().setNeedRefresh(updateSW);
  },
  onOfflineReady() {
    useToastStore.getState().pushToast('SonicVault is cached and ready for offline use', 'success');
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
