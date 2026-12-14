import { create } from 'zustand';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaState {
  installPrompt: BeforeInstallPromptEvent | null;
  isStandalone: boolean;
  updateAvailable: boolean;
  updateFn: ((reloadPage?: boolean) => Promise<void>) | null;

  setInstallPrompt: (event: BeforeInstallPromptEvent | null) => void;
  setStandalone: (standalone: boolean) => void;
  setNeedRefresh: (updateFn: (reloadPage?: boolean) => Promise<void>) => void;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  applyUpdate: () => Promise<void>;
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
