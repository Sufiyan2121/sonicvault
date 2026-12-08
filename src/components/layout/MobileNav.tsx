import React from 'react';
import { Compass, HardDriveDownload, Home, Library, Search } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import type { RouteView } from '../../types/shell';

const MOBILE_TABS: { id: RouteView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'playlist', label: 'Your Library', icon: Library },
  { id: 'charts', label: 'Charts', icon: Compass },
  { id: 'library', label: 'Vault', icon: HardDriveDownload },
];

export const MobileNav: React.FC = () => {
  const { activeView, navigate } = useUiStore();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden flex items-center justify-around h-16 px-1 bg-gradient-to-t from-black via-black/95 to-black/80 shrink-0 z-30"
    >
      {MOBILE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active = activeView === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate(tab.id, tab.id === 'playlist' ? 'liked-songs' : undefined)}
            className={`min-w-[56px] min-h-[44px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
              active ? 'text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Icon className="w-5 h-5" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
