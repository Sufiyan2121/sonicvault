import type { Track } from '../types/music';

export interface MediaSessionActions {
  onPlay: () => void;
  onPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekTo: (sec: number) => void;
  onSeekBy: (deltaSec: number) => void;
  onStop: () => void;
}

export function activatePlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { audioSession?: { type: string } };
  if (nav.audioSession) {
    try {
      if (nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignore on browsers where audioSession.type is read-only
    }
  }
}

export function registerMediaSessionHandlers(actions: MediaSessionActions): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  const ms = navigator.mediaSession;
  const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // Some browsers omit specific optional actions
    }
  };

  bind('play', () => actions.onPlay());
  bind('pause', () => actions.onPause());
  bind('previoustrack', () => actions.onPrevious());
  bind('nexttrack', () => actions.onNext());
  bind('stop', () => actions.onStop());
  bind('seekbackward', (details) => actions.onSeekBy(-(details.seekOffset ?? 10)));
  bind('seekforward', (details) => actions.onSeekBy(details.seekOffset ?? 10));
  bind('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      actions.onSeekTo(details.seekTime);
    }
  });
}

export function updateMediaSessionMetadata(track: Track | null, artworkSrc?: string | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }

  const artwork: MediaImage[] = artworkSrc
    ? [{ src: artworkSrc, sizes: '512x512', type: 'image/webp' }]
    : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }];

  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork,
    });
  } catch {
    // ignore unsupported environments
  }
}

export function updateMediaSessionPlaybackState(state: 'playing' | 'paused' | 'none'): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // ignore
  }
}

export function updateMediaSessionPosition(
  positionSec: number,
  durationSec: number,
  playbackRate: number
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;

  try {
    navigator.mediaSession.setPositionState({
      duration: durationSec,
      playbackRate: Math.max(0.25, playbackRate),
      position: Math.max(0, Math.min(durationSec, positionSec)),
    });
  } catch {
    // ignore
  }
}
