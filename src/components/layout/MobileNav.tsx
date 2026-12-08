import React from 'react';
import { HardDriveDownload, Home, Library, Search } from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';
import type { RouteView } from '../../types/shell';

const MOBILE_TABS: { id: RouteView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'your-library', label: 'Your Library', icon: Library },
  { id: 'library', label: 'Vault', icon: HardDriveDownload },
];

export const MobileNav: React.FC = () => {
  const { activeView, navigate } = useUiStore();

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden flex items-center justify-around min-h-[60px] pb-[env(safe-area-inset-bottom)] px-1 bg-gradient-to-t from-black via-black/95 to-black/80 shrink-0 z-30"
    >
      {MOBILE_TABS.map((tab) => {
        const Icon = tab.icon;
        const active =
          activeView === tab.id || (tab.id === 'your-library' && activeView === 'playlist');
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => navigate(tab.id)}
            className={`min-w-[64px] min-h-[48px] flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors ${
              active ? 'text-white' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Icon className={`w-6 h-6 ${active ? 'stroke-[2.4]' : ''}`} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
