import { create } from 'zustand';
import { useToastStore } from './useToastStore';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaState {
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  updateAvailable: boolean;
  checkingUpdate: boolean;
  updateFn: ((reloadPage?: boolean) => Promise<void>) | null;

  setInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setStandalone: (standalone: boolean) => void;
  setNeedRefresh: (updateFn: (reloadPage?: boolean) => Promise<void>) => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => Promise<void>;
  refreshToLatest: () => Promise<void>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    nav.standalone === true
  );
}

export const usePwaStore = create<PwaState>((set, get) => ({
  installPrompt: null,
  isStandalone: detectStandalone(),
  updateAvailable: false,
  checkingUpdate: false,
  updateFn: null,

  setInstallPrompt: (event) => set({ installPrompt: event }),
  setStandalone: (standalone) => set({ isStandalone: standalone }),
  setNeedRefresh: (updateFn) => set({ updateAvailable: true, updateFn }),

  promptInstall: async () => {
    const promptEv = get().installPrompt;
    if (!promptEv) return 'unavailable';
    await promptEv.prompt();
    const result = await promptEv.userChoice;
    if (result.outcome === 'accepted') {
      set({ installPrompt: null, isStandalone: true });
    }
    return result.outcome;
  },

  applyUpdate: async () => {
    const fn = get().updateFn;
    if (fn) {
      await fn(true);
    } else if (typeof window !== 'undefined') {
      window.location.reload();
    }
  },

  refreshToLatest: async () => {
    if (typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      useToastStore
        .getState()
        .pushToast('You are offline — reconnect to fetch the latest version', 'warning');
      return;
    }

    set({ checkingUpdate: true });
    try {
      const fn = get().updateFn;
      if (fn) {
        await fn(true);
        return;
      }

      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            try {
              await reg.update();
              await reg.unregister();
            } catch {
              // Ignore individual registration cleanup errors
            }
          })
        );
      }

      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((key) => window.caches.delete(key)));
      }

      window.location.reload();
    } finally {
      set({ checkingUpdate: false });
    }
  },
}));

export function initPwaListeners(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    usePwaStore.getState().setInstallPrompt(event as BeforeInstallPromptEvent);
  });

  window.addEventListener('appinstalled', () => {
    usePwaStore.getState().setInstallPrompt(null);
    usePwaStore.getState().setStandalone(true);
  });
}
