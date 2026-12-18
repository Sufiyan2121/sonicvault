import React, { useEffect } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Cloud,
  Compass,
  Download,
  HardDriveDownload,
  Home,
  RefreshCw,
  Search,
  Settings,
  Sliders,
  X,
  Youtube,
} from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { usePwaStore } from '../../stores/usePwaStore';
import { useToastStore } from '../../stores/useToastStore';
import { useUiStore } from '../../stores/useUiStore';
import type { RouteView } from '../../types/shell';
import { SonicVaultLogo } from '../common/SonicVaultLogo';

export const MobileProfileDrawer: React.FC = () => {
  const {
    mobileDrawerOpen,
    setMobileDrawerOpen,
    navigate,
    openFullScreenTab,
    setYoutubeModalOpen,
  } = useUiStore();
  const { installPrompt, isStandalone, checkingUpdate, promptInstall, refreshToLatest } = usePwaStore();
  const authUser = useAuthStore((s) => s.user);
  const authSyncing = useAuthStore((s) => s.syncing);
  const setAuthModalOpen = useAuthStore((s) => s.setAuthModalOpen);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  if (!mobileDrawerOpen) return null;

  const go = (view: RouteView) => {
    setMobileDrawerOpen(false);
    navigate(view);
  };

  const handleInstallClick = async () => {
    const res = await promptInstall();
    setMobileDrawerOpen(false);
    if (res === 'unavailable') {
      useToastStore
        .getState()
        .pushToast(
          'To install PWA: tap browser Share/Menu and select "Add to Home Screen" or "Install app"',
          'info',
          6000
        );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SonicVault Menu and Settings"
      className="fixed inset-0 z-50 lg:hidden flex"
    >
      {/* Backdrop */}
      <div
        onClick={() => setMobileDrawerOpen(false)}
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
      />

      {/* Left Slide-Over Panel */}
      <aside className="relative z-10 w-[84%] max-w-[320px] h-full bg-[#1f1f1f] flex flex-col justify-between p-5 shadow-2xl overflow-y-auto">
        <div className="space-y-5">
          {/* Header with Original SonicVault Logo */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <SonicVaultLogo className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-base font-extrabold text-white">SonicVault</div>
                <div className="text-xs text-[var(--accent)] font-semibold">
                  Ad-Free • Local First PWA
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close drawer"
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Complete Mobile Feature Navigation */}
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => go('home')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Home className="w-5 h-5 text-white" />
              <span>Home</span>
            </button>

            <button
              type="button"
              onClick={() => go('search')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Search className="w-5 h-5 text-white" />
              <span>Search Audius, Vault &amp; YT</span>
            </button>

            <button
              type="button"
              onClick={() => go('charts')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Compass className="w-5 h-5 text-[var(--accent)]" />
              <span>Global Charts (Top 50)</span>
            </button>

            <button
              type="button"
              onClick={() => go('library')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <HardDriveDownload className="w-5 h-5 text-[var(--accent)]" />
              <span>Offline Vault &amp; Import</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                setYoutubeModalOpen(true);
              }}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Youtube className="w-5 h-5 text-rose-400" />
              <span>Play / Add YouTube Link</span>
            </button>

            <button
              type="button"
              onClick={() => go('stats')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <BarChart3 className="w-5 h-5 text-white" />
              <span>Your Sound Capsule (Stats)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                openFullScreenTab('audio-fx');
              }}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Sliders className="w-5 h-5 text-white" />
              <span>5-Band EQ &amp; Vibe FX</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                openFullScreenTab('visualizer');
              }}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Activity className="w-5 h-5 text-white" />
              <span>Visualizer &amp; Lyrics Stage</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                setAuthModalOpen(true);
              }}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Cloud className={`w-5 h-5 ${authUser ? 'text-[var(--accent)]' : 'text-white'}`} />
              <div className="min-w-0 text-left">
                <div className="truncate">
                  {authUser ? 'Cloud Account & Sync' : 'Sign In / Cloud Sync'}
                </div>
                {authUser && (
                  <div className="text-[11px] font-normal text-[var(--text-secondary)] truncate">
                    {authSyncing ? 'Syncing...' : authUser.email}
                  </div>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => go('settings')}
              className="w-full flex items-center gap-3.5 px-2 py-2.5 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Settings className="w-5 h-5 text-white" />
              <span>Settings, Theme &amp; YouTube Key</span>
            </button>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3">
          {isStandalone ? (
            <div className="flex items-center gap-2 text-xs text-[var(--accent)] font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Installed as Standalone PWA</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-[var(--accent)] text-black text-xs font-bold"
            >
              <Download className="w-4 h-4" />
              <span>{installPrompt ? 'Install SonicVault App' : 'How to Install PWA'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void refreshToLatest()}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-full bg-white/10 hover:bg-white/15 text-white text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
            <span>{checkingUpdate ? 'Fetching Latest...' : 'Refresh & Fetch Latest Version'}</span>
          </button>
          <div className="text-[11px] text-[var(--text-secondary)]">
            SonicVault v0.1 • 100% Free &amp; Unrestricted
          </div>
        </div>
      </aside>
    </div>
  );
};
