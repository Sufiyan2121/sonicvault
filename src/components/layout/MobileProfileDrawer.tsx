import React, { useEffect } from 'react';
import {
  BarChart3,
  Compass,
  HardDriveDownload,
  Settings,
  Sliders,
  X,
} from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import { SonicVaultLogo } from '../common/SonicVaultLogo';

export const MobileProfileDrawer: React.FC = () => {
  const { mobileDrawerOpen, setMobileDrawerOpen, navigate, setFullScreenOpen } = useUiStore();

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDrawerOpen, setMobileDrawerOpen]);

  if (!mobileDrawerOpen) return null;

  const go = (view: 'stats' | 'charts' | 'library' | 'settings') => {
    setMobileDrawerOpen(false);
    navigate(view);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="SonicVault Profile and Settings"
      className="fixed inset-0 z-50 lg:hidden flex"
    >
      {/* Backdrop */}
      <div
        onClick={() => setMobileDrawerOpen(false)}
        className="fixed inset-0 bg-black/70 backdrop-blur-xs"
      />

      {/* Left Slide-Over Panel */}
      <aside className="relative z-10 w-[82%] max-w-[320px] h-full bg-[#1f1f1f] flex flex-col justify-between p-5 shadow-2xl">
        <div className="space-y-6">
          {/* Header with Original SonicVault Logo */}
          <div className="flex items-center justify-between pb-4 border-b border-white/10">
            <div className="flex items-center gap-3">
              <SonicVaultLogo className="w-10 h-10 shrink-0" />
              <div>
                <div className="text-base font-extrabold text-white">SonicVault</div>
                <div className="text-xs text-[var(--accent)] font-semibold">
                  Ad-Free • Local First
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

          {/* Navigation Items (Matches Spotify Mobile Profile Drawer) */}
          <nav className="space-y-1">
            <button
              type="button"
              onClick={() => go('charts')}
              className="w-full flex items-center gap-4 px-2 py-3 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Compass className="w-5 h-5 text-white" />
              <span>Global Charts (Top 50)</span>
            </button>

            <button
              type="button"
              onClick={() => go('stats')}
              className="w-full flex items-center gap-4 px-2 py-3 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <BarChart3 className="w-5 h-5 text-white" />
              <span>Your Sound Capsule (Stats)</span>
            </button>

            <button
              type="button"
              onClick={() => go('library')}
              className="w-full flex items-center gap-4 px-2 py-3 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <HardDriveDownload className="w-5 h-5 text-white" />
              <span>Offline Vault &amp; Import</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                setFullScreenOpen(true);
              }}
              className="w-full flex items-center gap-4 px-2 py-3 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Sliders className="w-5 h-5 text-white" />
              <span>Now Playing &amp; Audio FX</span>
            </button>

            <button
              type="button"
              onClick={() => go('settings')}
              className="w-full flex items-center gap-4 px-2 py-3 rounded-lg text-sm font-semibold text-white hover:bg-white/10"
            >
              <Settings className="w-5 h-5 text-white" />
              <span>Settings and privacy</span>
            </button>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 text-[11px] text-[var(--text-secondary)]">
          SonicVault v0.1 • 100% Free &amp; Unrestricted
        </div>
      </aside>
    </div>
  );
};
