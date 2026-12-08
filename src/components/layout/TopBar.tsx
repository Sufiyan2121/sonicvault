import React, { useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Compass,
  HardDriveDownload,
  Home,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useUiStore } from '../../stores/useUiStore';

export const TopBar: React.FC = () => {
  const {
    history,
    historyIndex,
    activeView,
    goBack,
    goForward,
    navigate,
  } = useUiStore();

  const [quickQuery, setQuickQuery] = useState('');
  const canGoBack = historyIndex > 0;
  const canGoForward = historyIndex < history.length - 1;

  return (
    <header className="flex items-center justify-between gap-3 h-16 px-3 lg:px-4 bg-[var(--bg-canvas)] shrink-0 z-30">
      {/* Left: Brand Mark (SonicVault) + Back/Forward Chevrons */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => navigate('home')}
          className="flex items-center gap-2.5 rounded-full focus-visible:outline-2 shrink-0 group"
          title="SonicVault Home"
        >
          <span className="w-8 h-8 rounded-full bg-[var(--accent)] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 64 64" className="w-5 h-5" fill="none" aria-hidden="true">
              <path
                d="M17 24.5C26.5 21.5 38.5 22.2 47.5 27"
                stroke="#000000"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <path
                d="M19.5 33.5C27.5 31 37.5 31.6 44.5 35.5"
                stroke="#000000"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <path
                d="M22 42C28.5 40 36 40.5 41.5 43.5"
                stroke="#000000"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="font-bold text-base tracking-tight text-white group-hover:text-[var(--accent)] transition-colors">
            SonicVault
          </span>
        </button>

        <div className="hidden md:flex items-center gap-1.5 ml-1">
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

      {/* Center: Spotify Home Circle + Iconic Wide Search Pill */}
      <div className="hidden lg:flex items-center gap-2 flex-1 max-w-[540px] mx-auto">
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
            value={quickQuery}
            onFocus={() => navigate('search')}
            onChange={(e) => {
              setQuickQuery(e.target.value);
              if (activeView !== 'search') navigate('search');
            }}
            placeholder="What do you want to play?"
            aria-label="What do you want to play?"
            className="w-full bg-transparent text-sm text-white placeholder:text-[var(--text-secondary)] outline-none"
          />
          {quickQuery && (
            <button
              type="button"
              onClick={() => setQuickQuery('')}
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

      {/* Right: Quick Vault Pill, Stats, Settings Profile Circle (Zero Upsells) */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('library')}
          className={`hidden sm:inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold transition-transform hover:scale-105 ${
            activeView === 'library'
              ? 'bg-white text-black'
              : 'bg-white text-black hover:bg-[#f0f0f0]'
          }`}
        >
          <HardDriveDownload className="w-3.5 h-3.5" />
          <span>Offline Vault</span>
        </button>

        <button
          type="button"
          onClick={() => navigate('stats')}
          aria-label="Listening Stats (Mini Wrapped)"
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
          aria-label="Settings & Theme Studio"
          title="Settings"
          className={`w-9 h-9 rounded-full flex items-center justify-center p-1 transition-transform hover:scale-105 ${
            activeView === 'settings' ? 'bg-white text-black' : 'bg-[#1f1f1f] text-white'
          }`}
        >
          <span
            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold ${
              activeView === 'settings'
                ? 'bg-black text-white'
                : 'bg-[var(--accent)] text-black'
            }`}
          >
            <Settings className="w-4 h-4" />
          </span>
        </button>
      </div>
    </header>
  );
};
