import type { User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { getSupabaseClient, getSupabaseConfig } from '../services/supabaseClient';
import { registerLocalChangeHandler } from '../services/syncEvents';
import { syncWithCloud, type CloudSyncSummary } from '../services/syncService';
import { useToastStore } from './useToastStore';

interface AuthState {
  configured: boolean;
  initialized: boolean;
  user: User | null;
  authModalOpen: boolean;
  syncing: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;

  initAuth: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  setAuthModalOpen: (open: boolean) => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string) => Promise<{ needsEmailConfirm: boolean }>;
  signInWithMagicLink: (email: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: (silent?: boolean) => Promise<CloudSyncSummary | null>;
}

let syncTimer: number | null = null;
let listenersBound = false;
let authSubscriptionUnsub: (() => void) | null = null;

function scheduleSync(): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const { user, configured } = useAuthStore.getState();
  if (!configured || !user) return;

  if (syncTimer !== null) {
    window.clearTimeout(syncTimer);
  }
  syncTimer = window.setTimeout(() => {
    syncTimer = null;
    void useAuthStore.getState().syncNow(true);
  }, 2500);
}

export const useAuthStore = create<AuthState>((set, get) => ({
  configured: false,
  initialized: false,
  user: null,
  authModalOpen: false,
  syncing: false,
  lastSyncedAt: null,
  syncError: null,

  setAuthModalOpen: (open) => set({ authModalOpen: open }),

  refreshConfig: async () => {
    if (authSubscriptionUnsub) {
      authSubscriptionUnsub();
      authSubscriptionUnsub = null;
    }
    set({ initialized: false });
    await get().initAuth();
  },

  initAuth: async () => {
    if (typeof window === 'undefined') return;
    registerLocalChangeHandler(scheduleSync);

    if (!listenersBound) {
      listenersBound = true;
      window.addEventListener('online', () => {
        if (get().user) {
          void get().syncNow(true);
        }
      });
    }

    const client = getSupabaseClient();
    if (!client) {
      set({
        configured: Boolean(getSupabaseConfig()),
        initialized: true,
        user: null,
      });
      return;
    }

    set({ configured: true });

    const { data: sessionData } = await client.auth.getSession();
    const initialUser = sessionData.session?.user ?? null;
    set({ user: initialUser, initialized: true });

    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user ?? null;
      const prevUserId = get().user?.id;
      set({ user: nextUser, syncError: null });

      if (nextUser && (event === 'SIGNED_IN' || nextUser.id !== prevUserId)) {
        void get().syncNow(true);
      }
    });
    authSubscriptionUnsub = () => listener.subscription.unsubscribe();

    if (initialUser && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      void get().syncNow(true);
    }
  },

  signInWithEmail: async (email, password) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase URL & Anon Key are not configured.');
    const { error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(error.message);
    set({ authModalOpen: false });
    useToastStore.getState().pushToast('Signed in — syncing library across devices...', 'success');
  },

  signUpWithEmail: async (email, password) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase URL & Anon Key are not configured.');
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (error) throw new Error(error.message);
    const needsEmailConfirm = !data.session;
    if (!needsEmailConfirm) {
      set({ authModalOpen: false });
      useToastStore.getState().pushToast('Account created & synced!', 'success');
    }
    return { needsEmailConfirm };
  },

  signInWithMagicLink: async (email) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase URL & Anon Key are not configured.');
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (error) throw new Error(error.message);
  },

  signInWithGoogle: async () => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Supabase URL & Anon Key are not configured.');
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
      },
    });
    if (error) throw new Error(error.message);
  },

  signOut: async () => {
    if (syncTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(syncTimer);
      syncTimer = null;
    }
    const client = getSupabaseClient();
    if (client) {
      await client.auth.signOut();
    }
    set({ user: null, lastSyncedAt: null, syncError: null });
    useToastStore.getState().pushToast('Signed out (local Offline Vault kept on device)', 'info');
  },

  syncNow: async (silent = false) => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) return null;
    if (get().syncing) return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!silent) {
        useToastStore.getState().pushToast('Offline — sync will resume when back online', 'info');
      }
      return null;
    }

    set({ syncing: true, syncError: null });
    try {
      const summary = await syncWithCloud(client, user.id);
      set({ syncing: false, lastSyncedAt: summary.syncedAt, syncError: null });
      if (!silent) {
        useToastStore
          .getState()
          .pushToast('Cloud library & playlists synced across devices', 'success');
      }
      return summary;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cloud sync failed';
      set({ syncing: false, syncError: message });
      if (!silent) {
        useToastStore.getState().pushToast(message, 'error', 6000);
      }
      return null;
    }
  },
}));
