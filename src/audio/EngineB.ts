export interface EngineBCallbacks {
  onTimeUpdate: (currentSec: number, durationSec: number) => void;
  onStateChange: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  onError: (code: number, message: string) => void;
}

interface YTPlayerInstance {
  loadVideoById: (options: { videoId: string; startSeconds?: number }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string,
    config: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

let ytApiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const win = window as Window & {
      YT?: YTNamespace;
      onYouTubeIframeAPIReady?: () => void;
    };

    if (win.YT?.Player) {
      resolve(win.YT);
      return;
    }

    const previousCallback = win.onYouTubeIframeAPIReady;
    win.onYouTubeIframeAPIReady = () => {
      previousCallback?.();
      if (win.YT?.Player) {
        resolve(win.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize'));
      }
    };

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

export class EngineB {
  private player: YTPlayerInstance | null = null;
  private pollTimer: number | null = null;
  private callbacks: EngineBCallbacks;
  private hostElementId = 'sv-yt-player-host';
  private pendingVolume = 82;
  private pendingMuted = false;

  constructor(callbacks: EngineBCallbacks) {
    this.callbacks = callbacks;
  }

  private async ensurePlayer(initialVideoId: string, startSec: number): Promise<YTPlayerInstance> {
    if (this.player) {
      this.player.loadVideoById({ videoId: initialVideoId, startSeconds: startSec });
      return this.player;
    }

    const YT = await loadYouTubeIframeApi();
    return new Promise<YTPlayerInstance>((resolve) => {
      const instance = new YT.Player(this.hostElementId, {
        width: '100%',
        height: '100%',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          start: Math.floor(startSec),
        },
        events: {
          onReady: () => {
            instance.setVolume(this.pendingVolume);
            if (this.pendingMuted) instance.mute();
            else instance.unMute();
            this.player = instance;
            resolve(instance);
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.PLAYING) {
              this.startPolling();
              this.callbacks.onStateChange('playing');
            } else if (event.data === YT.PlayerState.PAUSED) {
              this.stopPolling();
              this.callbacks.onStateChange('paused');
            } else if (event.data === YT.PlayerState.BUFFERING) {
              this.callbacks.onStateChange('buffering');
            } else if (event.data === YT.PlayerState.ENDED) {
              this.stopPolling();
              this.callbacks.onStateChange('ended');
            }
          },
          onError: (event) => {
            this.stopPolling();
            const message =
              event.data === 101 || event.data === 150
                ? 'Video owner disabled external embedding — skipping to next track'
                : event.data === 100
                  ? 'YouTube video unavailable or private — skipping to next track'
                  : 'YouTube playback error — skipping to next track';
            this.callbacks.onError(event.data, message);
          },
        },
      });
    });
  }

  private startPolling(): void {
    this.stopPolling();
    this.pollTimer = window.setInterval(() => {
      if (!this.player) return;
      const cur = this.player.getCurrentTime();
      const dur = this.player.getDuration();
      this.callbacks.onTimeUpdate(
        Number.isFinite(cur) ? cur : 0,
        Number.isFinite(dur) ? dur : 0
      );
    }, 250);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async loadAndPlay(videoId: string, startSec = 0): Promise<void> {
    await this.ensurePlayer(videoId, startSec);
    this.player?.playVideo();
  }

  play(): void {
    this.player?.playVideo();
  }

  pause(): void {
    this.stopPolling();
    this.player?.pauseVideo();
  }

  stop(): void {
    this.stopPolling();
    this.player?.stopVideo();
  }

  seek(sec: number): void {
    this.player?.seekTo(Math.max(0, sec), true);
  }

  setVolume(volume01: number, muted: boolean): void {
    this.pendingVolume = Math.round(Math.max(0, Math.min(1, volume01)) * 100);
    this.pendingMuted = muted;
    if (!this.player) return;
    this.player.setVolume(this.pendingVolume);
    if (muted) this.player.mute();
    else this.player.unMute();
  }
}
