import React from 'react';
import { useLibraryStore } from '../../stores/useLibraryStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import { usePwaStore } from '../../stores/usePwaStore';
import { useUiStore } from '../../stores/useUiStore';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { RightDrawer } from './RightDrawer';
import { BottomPlayerBar } from './BottomPlayerBar';
import { MobileMiniPlayer } from './MobileMiniPlayer';
import { MobileNav } from './MobileNav';
import { MobileProfileDrawer } from './MobileProfileDrawer';
import { FullScreenPreviewModal } from './FullScreenPreviewModal';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { ToastContainer } from './ToastContainer';
import { AddYoutubeModal } from '../library/AddYoutubeModal';
import { AuthModal } from '../auth/AuthModal';
import { WrappedStoryModal } from '../stats/WrappedStoryModal';
import { DropzoneOverlay } from '../library/DropzoneOverlay';
import { YouTubeDock } from '../player/YouTubeDock';
import { HomeView } from '../views/HomeView';
import { SearchView } from '../views/SearchView';
import { MobileLibraryView } from '../views/MobileLibraryView';
import { ChartsView } from '../views/ChartsView';
import { VaultView } from '../views/VaultView';
import { PlaylistView } from '../views/PlaylistView';
import { StatsView } from '../views/StatsView';
import { SettingsView } from '../views/SettingsView';

export const AppShell: React.FC = () => {
  const activeView = useUiStore((s) => s.activeView);
  const youtubeModalOpen = useUiStore((s) => s.youtubeModalOpen);
  const setYoutubeModalOpen = useUiStore((s) => s.setYoutubeModalOpen);
  const updateAvailable = usePwaStore((s) => s.updateAvailable);
  const applyUpdate = usePwaStore((s) => s.applyUpdate);
  const currentTrackId = usePlayerStore((s) => s.currentTrackId);
  const status = usePlayerStore((s) => s.status);
  const currentTrack = useLibraryStore((s) =>
    currentTrackId ? s.tracksById[currentTrackId] : undefined
  );

  const renderView = () => {
    switch (activeView) {
      case 'home':
        return <HomeView />;
      case 'search':
        return <SearchView />;
      case 'your-library':
        return <MobileLibraryView />;
      case 'charts':
        return <ChartsView />;
      case 'library':
        return <VaultView />;
      case 'playlist':
        return <PlaylistView />;
      case 'stats':
        return <StatsView />;
      case 'settings':
        return <SettingsView />;
    }
  };

  return (
    <div className="h-[100dvh] w-screen flex flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#sv-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-1.5 focus:rounded-full focus:bg-[var(--accent)] focus:text-black focus:text-xs focus:font-bold"
      >
        Skip to main content
      </a>

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {currentTrack && status === 'playing'
          ? `Now playing ${currentTrack.title} by ${currentTrack.artist}`
          : ''}
      </div>

      {/* Spotify Desktop Global Top Bar (Hidden on Mobile; mobile uses native per-screen headers) */}
      <TopBar />

      {updateAvailable && (
        <div className="px-4 py-2 bg-[#163826] border-b border-[var(--accent)]/40 flex items-center justify-between gap-3 text-xs z-40">
          <span className="text-white font-medium">
            A new version of SonicVault PWA is ready.
          </span>
          <button
            type="button"
            onClick={() => void applyUpdate()}
            className="px-3 py-1 rounded-full bg-[var(--accent)] text-black font-bold shrink-0"
          >
            Update Now
          </button>
        </div>
      )}

      {/* Spotify 3-Panel Rounded Bento Area on Desktop, Full-Screen Clean Surface on Mobile */}
      <div className="flex-1 flex gap-2 px-0 lg:px-2 min-h-0 overflow-hidden">
        <Sidebar />

        <main
          id="sv-main-content"
          aria-label="Main view"
          className="flex-1 min-w-0 min-h-0 overflow-y-auto bg-[var(--bg-surface)] lg:rounded-lg"
        >
          <div className="p-4 sm:p-6 pb-6">{renderView()}</div>
        </main>

        <RightDrawer />
      </div>

      {/* Desktop Persistent Player Bar */}
      <BottomPlayerBar />

      {/* Mobile Floating Mini-Player + Bottom Tab Bar */}
      <MobileMiniPlayer />
      <MobileNav />

      {/* Mobile Profile Slide-Over Drawer */}
      <MobileProfileDrawer />

      {/* Full-Screen Immersive Sheet & Shortcuts Modal */}
      <FullScreenPreviewModal />
      <KeyboardShortcutsModal />

      {/* Global Drag & Drop Audio Import Overlay */}
      <DropzoneOverlay />

      {/* YouTube IFrame Bridge Host & Global Modals */}
      <AddYoutubeModal
        open={youtubeModalOpen}
        onClose={() => setYoutubeModalOpen(false)}
      />
      <AuthModal />
      <WrappedStoryModal />
      <YouTubeDock />
      <ToastContainer />
    </div>
  );
};
