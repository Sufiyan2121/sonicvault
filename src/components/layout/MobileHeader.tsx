import React from 'react';
import { Menu, RefreshCw, Settings } from 'lucide-react';
import { usePwaStore } from '../../stores/usePwaStore';
import { useUiStore } from '../../stores/useUiStore';
import { SonicVaultLogo } from '../common/SonicVaultLogo';

interface MobileHeaderProps {
  title?: string;
  rightSlot?: React.ReactNode;
  hideSettingsButton?: boolean;
  children?: React.ReactNode;
}

/**
 * Spotify Mobile top header bar (< lg): left SonicVault menu button opens full drawer,
 * right area renders view actions plus a constant 1-tap Settings gear button.
 */
export const MobileHeader: React.FC<MobileHeaderProps> = ({
  title,
  rightSlot,
  hideSettingsButton = false,
  children,
}) => {
  const { activeView, setMobileDrawerOpen, navigate } = useUiStore();
  const checkingUpdate = usePwaStore((s) => s.checkingUpdate);
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const refreshToLatest = usePwaStore((s) => s.refreshToLatest);

  return (
    <div className="lg:hidden flex items-center justify-between gap-2 pb-3">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open SonicVault menu"
          title="Menu"
          className="relative flex items-center justify-center rounded-full shrink-0 active:scale-95 transition-transform"
        >
          <SonicVaultLogo className="w-8 h-8" />
          <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#242424] border border-black flex items-center justify-center">
            <Menu className="w-2.5 h-2.5 text-white" />
          </span>
        </button>

        {title && (
          <h1 className="text-xl font-extrabold tracking-tight text-white truncate">{title}</h1>
        )}

        {children}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {rightSlot}
        <button
          type="button"
          disabled={checkingUpdate}
          onClick={() => void refreshToLatest()}
          aria-label="Refresh app to latest version"
          title="Refresh & fetch latest app version"
          className={`relative w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
            updateAvailable
              ? 'text-[var(--accent)] bg-white/10'
              : 'text-white/85 hover:text-white hover:bg-white/10'
          }`}
        >
          <RefreshCw className={`w-[18px] h-[18px] ${checkingUpdate ? 'animate-spin' : ''}`} />
          {updateAvailable && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[var(--accent)]" />
          )}
        </button>
        {!hideSettingsButton && (
          <button
            type="button"
            onClick={() => navigate('settings')}
            aria-label="Settings"
            title="Settings"
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              activeView === 'settings'
                ? 'text-[var(--accent)] bg-white/10'
                : 'text-white hover:bg-white/10'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};
