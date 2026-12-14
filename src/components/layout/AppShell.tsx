import React from 'react';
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
import { ToastContainer } from './ToastContainer';
import { AddYoutubeModal } from '../library/AddYoutubeModal';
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

      {/* Full-Screen Immersive Sheet */}
      <FullScreenPreviewModal />

      {/* Global Drag & Drop Audio Import Overlay */}
      <DropzoneOverlay />

      {/* YouTube IFrame Bridge Host & Global Modals */}
      <AddYoutubeModal
        open={youtubeModalOpen}
        onClose={() => setYoutubeModalOpen(false)}
      />
      <YouTubeDock />
      <ToastContainer />
    </div>
  );
};
