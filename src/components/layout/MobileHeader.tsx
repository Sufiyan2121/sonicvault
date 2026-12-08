import React from 'react';
import { useUiStore } from '../../stores/useUiStore';
import { SonicVaultLogo } from '../common/SonicVaultLogo';

interface MobileHeaderProps {
  title?: string;
  rightSlot?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Spotify Mobile top header bar (< lg): left circular SonicVault avatar opens profile drawer.
 */
export const MobileHeader: React.FC<MobileHeaderProps> = ({ title, rightSlot, children }) => {
  const setMobileDrawerOpen = useUiStore((s) => s.setMobileDrawerOpen);

  return (
    <div className="lg:hidden flex items-center justify-between gap-2 pb-3">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Open SonicVault menu"
          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
        >
          <SonicVaultLogo className="w-8 h-8" />
        </button>

        {title && (
          <h1 className="text-xl font-extrabold tracking-tight text-white truncate">{title}</h1>
        )}

        {children}
      </div>

      {rightSlot && <div className="flex items-center gap-1 shrink-0">{rightSlot}</div>}
    </div>
  );
};
