import React from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Compass,
  HardDriveDownload,
  Home,
  RefreshCw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import { usePwaStore } from '../../stores/usePwaStore';
import { useUiStore } from '../../stores/useUiStore';
import { SonicVaultLogo } from '../common/SonicVaultLogo';

export const TopBar: React.FC = () => {
  const {
    history,
    historyIndex,
    activeView,
    searchQuery,
    goBack,
    goForward,
    navigate,
    setSearchQuery,
  } = useUiStore();
  const authUser = useAuthStore((s) => s.user);
  const authSyncing = useAuthStore((s) => s.syncing);
  const setAuthModalOpen = useAuthStore((s) => s.setAuthModalOpen);

  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;
  const checkingUpdate = usePwaStore((s) => s.checkingUpdate);
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const refreshToLatest = usePwaStore((s) => s.refreshToLatest);

  return (
    <header className="hidden lg:flex items-center justify-between gap-3 h-16 px-4 bg-[var(--bg-canvas)] shrink-0 z-30">
      {/* Left: Original SonicVault Logo + Back/Forward Chevrons */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 rounded-full focus-visible:outline-2 shrink-0 group"
          title="SonicVault Home"
        >
          <SonicVaultLogo className="w-8 h-8 shrink-0" />
          <span className="font-extrabold text-base tracking-tight text-white group-hover:text-[var(--accent)] transition-colors">
            SonicVault
          </span>
        </button>

        <div className="flex items-center gap-1.5 ml-1">
          <button
            type="button"
            onClick={goBack}
            disabled={!canGoBack}
            aria-label="Go back"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-surface)] text-white disabled:opacity-35 hover:bg-[var(--bg-hover)] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goForward}
            disabled={!canGoForward}
            aria-label="Go forward"
            className="w-8 h-8 rounded-full flex items-center justify-center bg-[var(--bg-surface)] text-white disabled:opacity-35 hover:bg-[var(--bg-hover)] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center: Spotify Home Circle + Wide Search Pill */}
      <div className="flex items-center gap-2 flex-1 max-w-[540px] mx-auto">
        <button
          type="button"
          onClick={() => navigate('home')}
          aria-label="Home"
          title="Home"
          className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-transform hover:scale-105 ${
            activeView === 'home'
              ? 'bg-[var(--bg-hover)] text-white'
              : 'bg-[#1f1f1f] text-[var(--text-secondary)] hover:text-white'
          }`}
        >
          <Home className="w-6 h-6" />
        </button>

        <div className="flex items-center flex-1 h-12 rounded-full bg-[#1f1f1f] hover:bg-[#2a2a2a] focus-within:ring-2 focus-within:ring-white px-3.5 transition-colors">
          <Search className="w-5 h-5 text-[var(--text-secondary)] shrink-0 mr-3" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => navigate('search')}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (activeView !== 'search') navigate('search');
            }}
            placeholder="What do you want to play?"
            aria-label="What do you want to play?"
            className="w-full bg-transparent text-sm text-white placeholder:text-[var(--text-secondary)] outline-none focus:outline-none focus-visible:outline-none border-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="p-1 text-[var(--text-secondary)] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="h-6 w-px bg-white/20 mx-2.5 shrink-0" />
          <button
            type="button"
            onClick={() => navigate('charts')}
            aria-label="Browse Global Charts"
            title="Browse Global Charts"
            className={`p-1 rounded-full transition-colors ${
              activeView === 'charts' ? 'text-white' : 'text-[var(--text-secondary)] hover:text-white'
            }`}
          >
            <Compass className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Right: Offline Vault, Stats, Settings */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('library')}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-white text-black hover:bg-[#f0f0f0] transition-transform hover:scale-105"
        >
          <HardDriveDownload className="w-3.5 h-3.5" />
          <span>Offline Vault</span>
        </button>

        <button
          type="button"
          disabled={checkingUpdate}
          onClick={() => void refreshToLatest()}
          aria-label="Refresh app to latest version"
          title="Refresh & fetch latest app version"
          className={`relative w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
            updateAvailable
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-[#1f1f1f] text-[var(--text-secondary)] hover:text-white hover:bg-[#2a2a2a]'
          }`}
        >
          <RefreshCw className={`w-4 h-4 ${checkingUpdate ? 'animate-spin' : ''}`} />
          {updateAvailable && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--accent)]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setAuthModalOpen(true)}
          aria-label={authUser ? `Cloud account: ${authUser.email}` : 'Sign in for cloud sync'}
          title={
            authUser
              ? `Synced as ${authUser.email} — Open Cloud Account`
              : 'Sign in to sync library & playlists across devices'
          }
          className={`relative inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold transition-colors ${
            authUser
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-110'
              : 'bg-[#1f1f1f] text-[var(--text-secondary)] hover:text-white hover:bg-[#2a2a2a]'
          }`}
        >
          <Cloud className={`w-4 h-4 ${authSyncing ? 'animate-pulse' : ''}`} />
          <span className="hidden lg:inline max-w-[120px] truncate">
            {authUser ? authUser.email?.split('@')[0] || 'Synced' : 'Sign In'}
          </span>
          {authUser && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={() => navigate('stats')}
          aria-label="Listening Stats"
          title="Listening Stats"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
            activeView === 'stats'
              ? 'bg-[var(--bg-hover)] text-white'
              : 'bg-[#1f1f1f] text-[var(--text-secondary)] hover:text-white hover:bg-[#2a2a2a]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => navigate('settings')}
          aria-label="Settings"
          title="Settings"
          className={`w-9 h-9 rounded-full flex items-center justify-center p-1 transition-transform hover:scale-105 ${
            activeView === 'settings' ? 'bg-white text-black' : 'bg-[#1f1f1f] text-white'
          }`}
        >
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center ${
              activeView === 'settings' ? 'bg-black text-white' : 'bg-[var(--accent)] text-black'
            }`}
          >
            <Settings className="w-4 h-4" />
          </span>
        </button>
      </div>
    </header>
  );
};
