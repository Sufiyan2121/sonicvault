import { useEffect } from 'react';
import { playbackRouter } from '../audio/PlaybackRouter';
import { useLibraryStore } from '../stores/useLibraryStore';
import { usePlaybackTimeStore } from '../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useToastStore } from '../stores/useToastStore';
import { useUiStore } from '../stores/useUiStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function useKeyboardShortcuts(onOpenShortcutsModal?: () => void): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useUiStore.getState().navigate('search');
        return;
      }

      if (e.key === 'Escape') {
        const ui = useUiStore.getState();
        if (ui.fullScreenOpen) ui.setFullScreenOpen(false);
        if (ui.mobileDrawerOpen) ui.setMobileDrawerOpen(false);
        return;
      }

      if (isEditableElement(e.target)) return;

      const player = usePlayerStore.getState();
      const curTime = usePlaybackTimeStore.getState().currentTimeSec;
      const ui = useUiStore.getState();

      switch (e.key) {
        case ' ': {
          e.preventDefault();
          void playbackRouter.togglePlayPause();
          break;
        }
        case 'ArrowLeft': {
          e.preventDefault();
          if (e.shiftKey) {
            void playbackRouter.previousTrack();
          } else {
            playbackRouter.seekTo(curTime - 5);
          }
          break;
        }
        case 'ArrowRight': {
          e.preventDefault();
          if (e.shiftKey) {
            void playbackRouter.nextTrack(true);
          } else {
            playbackRouter.seekTo(curTime + 5);
          }
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          player.setVolume(player.volume + 0.05);
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          player.setVolume(player.volume - 0.05);
          break;
        }
        case 'm':
        case 'M': {
          player.toggleMuted();
          break;
        }
        case 'l':
        case 'L': {
          if (player.currentTrackId) {
            void useLibraryStore.getState().toggleLikeTrack(player.currentTrackId);
          }
          break;
        }
        case 's':
        case 'S': {
          player.toggleShuffle();
          break;
        }
        case 'r':
        case 'R': {
          player.cycleRepeat();
          break;
        }
        case 'q':
        case 'Q': {
          ui.toggleRightDrawer('queue');
          break;
        }
        case 'y':
        case 'Y': {
          ui.toggleRightDrawer('lyrics');
          break;
        }
        case 'e':
        case 'E': {
          ui.toggleRightDrawer('audio-fx');
          break;
        }
        case 'f':
        case 'F': {
          ui.setFullScreenOpen(!ui.fullScreenOpen);
          break;
        }
        case '[': {
          player.setAbPointA(curTime);
          useToastStore.getState().pushToast(`A–B Loop Point A set`, 'info', 2000);
          break;
        }
        case ']': {
          player.setAbPointB(curTime);
          useToastStore.getState().pushToast(`A–B Loop active`, 'success', 2000);
          break;
        }
        case '\\': {
          player.clearAbLoop();
          useToastStore.getState().pushToast(`A–B Loop cleared`, 'info', 1800);
          break;
        }
        case '/': {
          e.preventDefault();
          ui.navigate('search');
          break;
        }
        case '?': {
          onOpenShortcutsModal?.();
          break;
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenShortcutsModal]);
}
