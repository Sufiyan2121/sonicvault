import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Settings,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';

type AuthMode = 'signin' | 'signup' | 'magic';

export const AuthModal: React.FC = () => {
  const {
    configured,
    user,
    authModalOpen,
    syncing,
    lastSyncedAt,
    syncError,
    setAuthModalOpen,
    signInWithEmail,
    signUpWithEmail,
    signInWithMagicLink,
    signInWithGoogle,
    signOut,
    syncNow,
  } = useAuthStore();
  const navigate = useUiStore((s) => s.navigate);

  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) {
      setErrorMsg(null);
      setInfoMsg(null);
      setBusy(false);
    }
  }, [authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    if (mode !== 'magic' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(cleanEmail, password);
        useToastStore.getState().pushToast('Signed in & syncing your library', 'success');
      } else if (mode === 'signup') {
        const result = await signUpWithEmail(cleanEmail, password);
        if (result.needsEmailConfirm) {
          setInfoMsg(
            'Account created! Check your email inbox to confirm your address, then sign in.'
          );
        } else {
          useToastStore.getState().pushToast('Account created & signed in!', 'success');
        }
      } else {
        await signInWithMagicLink(cleanEmail);
        setInfoMsg('Magic sign-in link sent! Open the link in your email on this device.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed');
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    const ok = await syncNow(false);
    if (ok) {
      useToastStore.getState().pushToast('Cloud library synced across devices', 'success');
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      useToastStore
        .getState()
        .pushToast('Signed out. Local tracks & Offline Vault stay on this device.', 'info');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to sign out');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => setAuthModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="SonicVault Cloud Account"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#181818] border border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent)]">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">SonicVault Cloud Sync</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Sync songs metadata, playlists, likes &amp; EQ across devices
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            aria-label="Close account modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {!configured ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3">
                <CloudOff className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-white/90 space-y-1.5">
                  <p className="font-semibold text-amber-300">Cloud Sync Not Configured Yet</p>
                  <p className="text-[var(--text-secondary)] leading-relaxed">
                    Add your free Supabase Project URL and Anon Key in Settings (or via{' '}
                    <code className="text-white/90">VITE_SUPABASE_URL</code> and{' '}
                    <code className="text-white/90">VITE_SUPABASE_ANON_KEY</code>) to enable
                    cross-device login &amp; sync.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthModalOpen(false);
                  navigate('settings');
                }}
                className="w-full py-2.5 px-4 rounded-full bg-[var(--accent)] text-black text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 transition"
              >
                <Settings className="w-4 h-4" />
                <span>Open Settings to Connect Supabase</span>
              </button>
            </div>
          ) : user ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs uppercase tracking-wider text-[var(--text-secondary)] font-semibold">
                    Signed in as
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Connected
                  </span>
                </div>
                <p className="text-sm font-bold text-white break-all">{user.email}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {lastSyncedAt
                    ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
                    : 'Not synced yet in this session'}
                </p>
                {syncError && (
                  <p className="text-xs text-rose-400 flex items-center gap-1.5 pt-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{syncError}</span>
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-white/[0.03] border border-white/5 p-3 text-xs text-[var(--text-secondary)] leading-relaxed">
                Your playlists, YouTube/Audius tracks, liked songs, stats, EQ presets, and
                preferences sync automatically. Offline MP3 downloads stay stored privately on each
                device.
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={syncing || busy}
                  onClick={() => void handleSyncNow()}
                  className="flex-1 py-2.5 px-4 rounded-full bg-[var(--accent)] text-black text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition"
                >
                  <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                  className="py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 transition"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/40 border border-white/10 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 rounded-lg transition ${
                    mode === 'signin'
                      ? 'bg-white/15 text-white'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 rounded-lg transition ${
                    mode === 'signup'
                      ? 'bg-white/15 text-white'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('magic');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-2 rounded-lg transition ${
                    mode === 'magic'
                      ? 'bg-white/15 text-white'
                      : 'text-[var(--text-secondary)] hover:text-white'
                  }`}
                >
                  Magic Link
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">Email</span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </label>

                {mode !== 'magic' && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-semibold text-[var(--text-secondary)]">
                      Password
                    </span>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/50 border border-white/10 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  </label>
                )}

                {errorMsg && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {infoMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-full bg-[var(--accent)] text-black text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-50 transition"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : mode === 'signin' ? (
                    <LogIn className="w-4 h-4" />
                  ) : mode === 'signup' ? (
                    <UserPlus className="w-4 h-4" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {mode === 'signin'
                      ? 'Sign In & Sync'
                      : mode === 'signup'
                      ? 'Create Account'
                      : 'Send Magic Link'}
                  </span>
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                  or
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="w-full py-2.5 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50 transition"
              >
                <span>Continue with Google</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
