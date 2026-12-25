import { AudioContextManager, computeEqualPowerGains } from './AudioContextManager';
import { logPlaybackEvent } from './playbackDiagnostics';

export interface EngineATrackSource {
  trackId: string;
  url: string;
  isBlobUrl: boolean;
  isRemoteStream: boolean;
}

export interface EngineACallbacks {
  onTimeUpdate: (currentSec: number, durationSec: number, bufferedPct: number) => void;
  onCanPlay: (durationSec: number) => void;
  onEnded: () => void;
  onCrossfadeRequestNext: () => EngineATrackSource | null;
  onCrossfadeCommitted: (nextTrackId: string) => void;
  onGaplessRequestNext?: () => EngineATrackSource | null;
  onGaplessCommitted?: (nextTrackId: string) => void;
  onBuffering: (buffering: boolean) => void;
  onExternalPause?: () => void;
  onError: (message: string) => void;
}

function createSilentWavDataUri(): string {
  const sampleRate = 8000;
  const numSamples = 80;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

let cachedSilentWavUri: string | null = null;
function getSilentWavDataUri(): string {
  if (!cachedSilentWavUri) {
    cachedSilentWavUri = createSilentWavDataUri();
  }
  return cachedSilentWavUri;
}

export class EngineA {
  private decks: [HTMLAudioElement, HTMLAudioElement];
  private deckObjectUrls: [string | null, string | null] = [null, null];
  private activeDeck: 0 | 1 = 0;

  private fallbackDecks: [HTMLAudioElement, HTMLAudioElement];
  private fallbackObjectUrls: [string | null, string | null] = [null, null];
  private activeFallbackDeck: 0 | 1 = 0;
  private usingFallback = false;
  private fallbackUnlocked = false;
  private handoffInFlight = false;
  private stagedFallbackSource: EngineATrackSource | null = null;
  private preEndHandoffTimer: number | null = null;
  private retiringFallbackTimers: [number | null, number | null] = [null, null];

  private crossfadeSec = 0;
  private crossfading = false;
  private crossfadeTimer: number | null = null;
  private crossfadeTargetTrackId: string | null = null;

  private playbackRate = 1;
  private preservesPitch = true;
  private volume = 0.82;
  private muted = false;
  private dspDesired = false;
  private currentSource: EngineATrackSource | null = null;
  private pendingSeekAbort = new WeakMap<HTMLAudioElement, AbortController>();
  private userPaused = false;
  private isTransitioning = false;
  private playbackStartedAtMs = 0;
  private startupRecoveryAttempts = 0;
  private startupRecoveryTimer: number | null = null;
  private recoveryAttempts = 0;
  private stallRecoveryTimer: number | null = null;

  private dsp: AudioContextManager;
  private callbacks: EngineACallbacks;

  constructor(dsp: AudioContextManager, callbacks: EngineACallbacks) {
    this.dsp = dsp;
    this.callbacks = callbacks;

    this.decks = [this.createDeckElement(0), this.createDeckElement(1)];
    this.fallbackDecks = [this.createFallbackElement(0), this.createFallbackElement(1)];
  }

  private createDeckElement(deckIndex: 0 | 1): HTMLAudioElement {
    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');

    el.addEventListener('timeupdate', () => {
      if (this.usingFallback || this.activeDeck !== deckIndex) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      const bufferedPct = this.computeBufferedPct(el, dur);
      this.callbacks.onTimeUpdate(el.currentTime, dur, bufferedPct);
      this.maybeTriggerCrossfade(el.currentTime, dur);
    });

    el.addEventListener('loadedmetadata', () => {
      if (this.usingFallback || this.activeDeck !== deckIndex) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      this.callbacks.onCanPlay(dur);
    });

    el.addEventListener('waiting', () => {
      if (!this.usingFallback && this.activeDeck === deckIndex) {
        this.callbacks.onBuffering(true);
      }
    });

    el.addEventListener('playing', () => {
      if (!this.usingFallback && this.activeDeck === deckIndex) {
        this.isTransitioning = false;
        this.clearStallRecovery();
        this.recoveryAttempts = 0;
        this.callbacks.onBuffering(false);
        logPlaybackEvent('engineA.playing', `deck=${deckIndex} id=${this.currentSource?.trackId ?? '?'}`);
      }
    });

    el.addEventListener('pause', () => {
      if (
        !this.usingFallback &&
        this.activeDeck === deckIndex &&
        !this.userPaused &&
        !this.isTransitioning &&
        !this.crossfading &&
        !el.ended &&
        Boolean(el.getAttribute('src'))
      ) {
        this.handleUnexpectedPause(el, `deck=${deckIndex}`);
      }
    });

    el.addEventListener('stalled', () => {
      if (!this.usingFallback && this.activeDeck === deckIndex && this.currentSource?.isRemoteStream) {
        logPlaybackEvent('engineA.stalled', `deck=${deckIndex} rs=${el.readyState}`);
        this.scheduleStallRecovery(el);
      }
    });

    el.addEventListener('ended', () => {
      if (this.usingFallback || this.activeDeck !== deckIndex || this.crossfading) return;
      this.clearStallRecovery();
      logPlaybackEvent('engineA.ended', `deck=${deckIndex} id=${this.currentSource?.trackId ?? '?'}`);
      this.callbacks.onEnded();
    });

    el.addEventListener('error', () => {
      if (
        !this.usingFallback &&
        this.activeDeck === deckIndex &&
        Boolean(el.getAttribute('src'))
      ) {
        const errCode = el.error?.code;
        logPlaybackEvent('engineA.error', `deck=${deckIndex} code=${errCode ?? '?'} msg=${el.error?.message ?? ''}`);
        if ((this.currentSource?.isRemoteStream || errCode === 2) && this.recoveryAttempts < 2) {
          this.scheduleStallRecovery(el, 400);
          return;
        }
        this.clearStallRecovery();
        this.callbacks.onError(
          errCode ? `Audio playback error (code ${errCode})` : 'Unable to play audio stream or file'
        );
      }
    });

    return el;
  }

  private createFallbackElement(fallbackIndex: 0 | 1): HTMLAudioElement {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');

    const isActive = () => this.usingFallback && this.activeFallbackDeck === fallbackIndex;

    el.addEventListener('timeupdate', () => {
      if (!isActive()) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      this.callbacks.onTimeUpdate(el.currentTime, dur, this.computeBufferedPct(el, dur));
      this.maybeTriggerFallbackHandoff(fallbackIndex, el.currentTime, dur);
    });

    el.addEventListener('loadedmetadata', () => {
      if (!isActive()) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      this.callbacks.onCanPlay(dur);
    });

    el.addEventListener('waiting', () => {
      if (isActive()) this.callbacks.onBuffering(true);
    });

    el.addEventListener('playing', () => {
      if (isActive()) {
        this.isTransitioning = false;
        this.clearStallRecovery();
        this.recoveryAttempts = 0;
        this.callbacks.onBuffering(false);
        this.schedulePreEndHandoff(el, fallbackIndex);
        logPlaybackEvent(
          'engineA.playing',
          `fallback=${fallbackIndex} id=${this.currentSource?.trackId ?? '?'}`
        );
      }
    });

    el.addEventListener('pause', () => {
      if (
        isActive() &&
        !this.userPaused &&
        !this.isTransitioning &&
        !this.handoffInFlight &&
        !el.ended &&
        Boolean(el.getAttribute('src'))
      ) {
        this.handleUnexpectedPause(el, `fallback=${fallbackIndex}`);
      }
    });

    el.addEventListener('stalled', () => {
      if (isActive() && this.currentSource?.isRemoteStream) {
        logPlaybackEvent('engineA.stalled', `fallback=${fallbackIndex} rs=${el.readyState}`);
        this.scheduleStallRecovery(el);
      }
    });

    el.addEventListener('ended', () => {
      if (isActive()) {
        this.clearPreEndHandoffTimer();
        this.clearStallRecovery();
        logPlaybackEvent(
          'engineA.ended',
          `fallback=${fallbackIndex} id=${this.currentSource?.trackId ?? '?'}`
        );
        this.callbacks.onEnded();
      }
    });

    el.addEventListener('error', () => {
      if (isActive() && Boolean(el.getAttribute('src'))) {
        const errCode = el.error?.code;
        logPlaybackEvent(
          'engineA.error',
          `fallback=${fallbackIndex} code=${errCode ?? '?'} msg=${el.error?.message ?? ''}`
        );
        if ((this.currentSource?.isRemoteStream || errCode === 2) && this.recoveryAttempts < 2) {
          this.scheduleStallRecovery(el, 400);
          return;
        }
        this.clearStallRecovery();
        this.callbacks.onError(
          errCode ? `Audio playback error (code ${errCode})` : 'Unable to play audio stream or file'
        );
      }
    });

    return el;
  }

  private clearStartupRecovery(): void {
    if (this.startupRecoveryTimer !== null) {
      window.clearTimeout(this.startupRecoveryTimer);
      this.startupRecoveryTimer = null;
    }
  }

  private handleUnexpectedPause(el: HTMLAudioElement, label: string): void {
    const withinStartupWindow =
      el.currentTime < 1.5 && Date.now() - this.playbackStartedAtMs < 4500;
    const vis = typeof document !== 'undefined' ? document.visibilityState : '?';

    if (withinStartupWindow && this.startupRecoveryAttempts < 2) {
      this.startupRecoveryAttempts += 1;
      logPlaybackEvent(
        'engineA.startupPauseRecover',
        `${label} attempt=${this.startupRecoveryAttempts} t=${el.currentTime.toFixed(1)} rs=${el.readyState} vis=${vis}`
      );
      this.clearStartupRecovery();
      this.startupRecoveryTimer = window.setTimeout(() => {
        this.startupRecoveryTimer = null;
        if (this.userPaused || el.ended || !el.paused || !el.getAttribute('src')) return;
        void el.play().catch((err) => {
          const msg = err instanceof Error ? `${err.name}: ${err.message}` : 'Startup resume failed';
          logPlaybackEvent('engineA.startupRecoverFailed', `${label} ${msg}`);
          this.callbacks.onExternalPause?.();
        });
      }, 200);
      return;
    }

    logPlaybackEvent(
      'engineA.unexpectedPause',
      `${label} t=${el.currentTime.toFixed(1)} rs=${el.readyState} vis=${vis}`
    );
    this.callbacks.onExternalPause?.();
  }

  private scheduleUrlRevoke(url: string | null, currentUrl: string): void {
    if (!url || url === currentUrl) return;
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private clearStallRecovery(): void {
    if (this.stallRecoveryTimer !== null) {
      window.clearTimeout(this.stallRecoveryTimer);
      this.stallRecoveryTimer = null;
    }
  }

  private scheduleStallRecovery(el: HTMLAudioElement, delayMs = 1500): void {
    if (this.userPaused || this.recoveryAttempts >= 2 || !el.getAttribute('src')) return;
    if (this.stallRecoveryTimer !== null) return;

    this.stallRecoveryTimer = window.setTimeout(() => {
      this.stallRecoveryTimer = null;
      if (this.userPaused || el.ended || !el.getAttribute('src')) return;
      if (!el.paused && el.readyState >= 2) return;

      this.recoveryAttempts += 1;
      const resumeSec = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      this.callbacks.onBuffering(true);
      this.scheduleInitialSeek(el, resumeSec);
      el.load();
      void el.play().catch((err) => {
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : 'Stall recovery play failed';
        logPlaybackEvent('engineA.recoveryFailed', msg);
      });
    }, delayMs);
  }

  private computeBufferedPct(el: HTMLAudioElement, duration: number): number {
    if (duration <= 0 || el.buffered.length === 0) return 0;
    const end = el.buffered.end(el.buffered.length - 1);
    return Math.min(100, Math.round((end / duration) * 100));
  }

  private revokeDeckUrl(deckIndex: 0 | 1): void {
    const old = this.deckObjectUrls[deckIndex];
    if (old) {
      URL.revokeObjectURL(old);
      this.deckObjectUrls[deckIndex] = null;
    }
  }

  private revokeFallbackUrl(idx: 0 | 1): void {
    const old = this.fallbackObjectUrls[idx];
    if (old) {
      URL.revokeObjectURL(old);
      this.fallbackObjectUrls[idx] = null;
    }
  }

  private clearRetiringFallback(idx: 0 | 1): void {
    const timer = this.retiringFallbackTimers[idx];
    if (timer !== null) {
      window.clearTimeout(timer);
      this.retiringFallbackTimers[idx] = null;
    }
  }

  private clearPreEndHandoffTimer(): void {
    if (this.preEndHandoffTimer !== null) {
      window.clearTimeout(this.preEndHandoffTimer);
      this.preEndHandoffTimer = null;
    }
  }

  private schedulePreEndHandoff(el: HTMLAudioElement, fallbackIndex: 0 | 1): void {
    this.clearPreEndHandoffTimer();
    if (!this.usingFallback || this.activeFallbackDeck !== fallbackIndex || el.paused) return;
    const dur = Number.isFinite(el.duration) ? el.duration : 0;
    if (dur < 2) return;
    const remainingSec = dur - el.currentTime;
    const waitMs = Math.max(0, (remainingSec - 0.75) * 1000);
    if (waitMs > 600_000) return;

    this.preEndHandoffTimer = window.setTimeout(() => {
      this.preEndHandoffTimer = null;
      if (!this.usingFallback || this.activeFallbackDeck !== fallbackIndex || el.paused) return;
      const liveDur = Number.isFinite(el.duration) ? el.duration : 0;
      this.maybeTriggerFallbackHandoff(fallbackIndex, el.currentTime, liveDur);
    }, waitMs);
  }

  private activeFallbackElement(): HTMLAudioElement {
    return this.fallbackDecks[this.activeFallbackDeck];
  }

  warmUpForGesture(): void {
    if (this.fallbackUnlocked) return;
    this.fallbackUnlocked = true;
    const inactiveIdx: 0 | 1 = this.activeFallbackDeck === 0 ? 1 : 0;
    const peer = this.fallbackDecks[inactiveIdx];
    if (peer.getAttribute('src')) return;

    peer.muted = true;
    peer.src = getSilentWavDataUri();
    void peer
      .play()
      .then(() => {
        if (!this.usingFallback || this.activeFallbackDeck !== inactiveIdx) {
          if (peer.getAttribute('src')?.startsWith('data:audio/wav')) {
            peer.pause();
            peer.removeAttribute('src');
            peer.muted = false;
          }
        }
      })
      .catch(() => {
        this.fallbackUnlocked = false;
        if (!this.usingFallback || this.activeFallbackDeck !== inactiveIdx) {
          if (peer.getAttribute('src')?.startsWith('data:audio/wav')) {
            peer.removeAttribute('src');
            peer.muted = false;
          }
        }
      });
  }

  stageFallbackNext(source: EngineATrackSource): boolean {
    if (this.dspDesired || this.handoffInFlight) return false;
    const peerIdx: 0 | 1 = this.activeFallbackDeck === 0 ? 1 : 0;
    const peer = this.fallbackDecks[peerIdx];
    if (this.stagedFallbackSource?.trackId === source.trackId && peer.getAttribute('src') === source.url) {
      return true;
    }

    this.clearRetiringFallback(peerIdx);
    peer.pause();
    this.scheduleUrlRevoke(this.fallbackObjectUrls[peerIdx], source.url);
    this.fallbackObjectUrls[peerIdx] = source.isBlobUrl ? source.url : null;
    this.stagedFallbackSource = source;
    peer.muted = false;
    peer.preload = 'auto';
    peer.src = source.url;
    return true;
  }

  getStagedFallbackTrackId(): string | null {
    return this.stagedFallbackSource?.trackId ?? null;
  }

  consumeStagedFallbackSource(trackId: string): EngineATrackSource | null {
    if (!this.stagedFallbackSource || this.stagedFallbackSource.trackId !== trackId) {
      return null;
    }
    const source = this.stagedFallbackSource;
    const peerIdx: 0 | 1 = this.activeFallbackDeck === 0 ? 1 : 0;
    this.fallbackObjectUrls[peerIdx] = null;
    this.fallbackDecks[peerIdx].removeAttribute('src');
    this.stagedFallbackSource = null;
    return source;
  }

  clearStagedFallback(): void {
    const peerIdx: 0 | 1 = this.activeFallbackDeck === 0 ? 1 : 0;
    if (this.stagedFallbackSource) {
      this.fallbackDecks[peerIdx].pause();
      this.fallbackDecks[peerIdx].removeAttribute('src');
      this.revokeFallbackUrl(peerIdx);
      this.stagedFallbackSource = null;
    }
  }

  private cancelCrossfade(): void {
    if (this.crossfadeTimer !== null) {
      window.clearInterval(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.crossfading = false;
    this.crossfadeTargetTrackId = null;
  }

  private async playWithRetry(el: HTMLAudioElement): Promise<void> {
    try {
      await el.play();
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if ((name === 'AbortError' || name === 'InvalidStateError') && !this.userPaused) {
        await new Promise<void>((r) => window.setTimeout(r, 200));
        if (!this.userPaused && el.getAttribute('src')) {
          el.load();
          await el.play();
          return;
        }
      }
      throw err;
    }
  }

  private scheduleInitialSeek(el: HTMLAudioElement, startPosSec: number): void {
    this.pendingSeekAbort.get(el)?.abort();
    this.pendingSeekAbort.delete(el);

    if (startPosSec <= 0) return;

    if (el.readyState >= 1) {
      const target =
        Number.isFinite(el.duration) && el.duration > 0
          ? Math.min(startPosSec, el.duration)
          : startPosSec;
      el.currentTime = target;
      return;
    }

    const controller = new AbortController();
    this.pendingSeekAbort.set(el, controller);
    el.addEventListener(
      'loadedmetadata',
      () => {
        const target =
          Number.isFinite(el.duration) && el.duration > 0
            ? Math.min(startPosSec, el.duration)
            : startPosSec;
        el.currentTime = target;
      },
      { once: true, signal: controller.signal }
    );
  }

  setCrossfadeSec(sec: number): void {
    this.crossfadeSec = Math.max(0, Math.min(12, sec));
  }

  setDspDesired(desired: boolean): void {
    if (this.dspDesired === desired) return;
    this.dspDesired = desired;

    // Hot-swap mid-playback only if audio is actively playing
    if (!this.currentSource) return;

    if (desired && this.usingFallback && !this.activeFallbackElement().paused) {
      const resumeSec = this.activeFallbackElement().currentTime || 0;
      void this.loadAndPlay(this.currentSource, resumeSec).catch(() => undefined);
    } else if (!desired && !this.usingFallback && !this.decks[this.activeDeck].paused) {
      const resumeSec = this.decks[this.activeDeck].currentTime || 0;
      void this.loadAndPlay(this.currentSource, resumeSec).catch(() => undefined);
    }
  }

  setPlaybackRate(rate: number, preservesPitch: boolean): void {
    this.playbackRate = rate;
    this.preservesPitch = preservesPitch;
    for (const el of [...this.decks, ...this.fallbackDecks]) {
      el.playbackRate = rate;
      if (Math.abs(rate - 1) > 0.001) {
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = preservesPitch;
      }
    }
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    this.dsp.setMasterVolume(volume, muted);
    this.activeFallbackElement().volume = muted ? 0 : volume;
  }

  async loadAndPlay(source: EngineATrackSource, startPosSec = 0): Promise<void> {
    this.cancelCrossfade();
    this.clearStallRecovery();
    this.clearStartupRecovery();
    this.clearPreEndHandoffTimer();
    this.handoffInFlight = false;
    this.userPaused = false;
    this.isTransitioning = true;
    this.playbackStartedAtMs = Date.now();
    this.startupRecoveryAttempts = 0;
    this.recoveryAttempts = 0;
    this.currentSource = source;

    const deckIdx = this.activeDeck;
    const otherIdx: 0 | 1 = deckIdx === 0 ? 1 : 0;

    // Reset inactive deck cleanly
    if (this.decks[otherIdx].getAttribute('src')) {
      this.decks[otherIdx].pause();
      this.decks[otherIdx].removeAttribute('src');
    }
    this.revokeDeckUrl(otherIdx);

    // Use native hardware <audio> pipeline when EQ/Vibe/Speed/Crossfade are all off
    // so mobile streams play crystal-clear without dropping OS audio focus.
    if (!this.dspDesired) {
      if (this.decks[deckIdx].getAttribute('src')) {
        this.decks[deckIdx].pause();
        this.decks[deckIdx].removeAttribute('src');
      }
      this.revokeDeckUrl(deckIdx);
      await this.playViaFallback(source, startPosSec);
      return;
    }

    this.stopFallback();

    const el = this.decks[deckIdx];
    const oldDeckUrl = this.deckObjectUrls[deckIdx];
    this.deckObjectUrls[deckIdx] = source.isBlobUrl ? source.url : null;

    const connected = this.dsp.connectAudioElement(el, deckIdx);
    this.dsp.setDeckGain(deckIdx, 1);
    this.dsp.setDeckGain(otherIdx, 0);

    if (connected) {
      this.usingFallback = false;
      el.crossOrigin = source.isRemoteStream ? 'anonymous' : null;
      el.src = source.url;
      el.playbackRate = this.playbackRate;
      if (Math.abs(this.playbackRate - 1) > 0.001) {
        (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = this.preservesPitch;
      }

      this.scheduleInitialSeek(el, startPosSec);
      this.scheduleUrlRevoke(oldDeckUrl, source.url);

      await this.dsp.resumeIfNeeded();

      try {
        await this.playWithRetry(el);
        return;
      } catch (err) {
        // Retry without Web Audio CORS requirement for third-party remote streams
        if (source.isRemoteStream) {
          el.pause();
          el.removeAttribute('src');
          await this.playViaFallback(source, startPosSec);
          return;
        }
        throw err;
      }
    }

    if (oldDeckUrl && oldDeckUrl !== source.url) {
      URL.revokeObjectURL(oldDeckUrl);
    }

    await this.playViaFallback(source, startPosSec);
  }

  private async playViaFallback(source: EngineATrackSource, startPosSec: number): Promise<void> {
    this.usingFallback = true;
    const idx = this.activeFallbackDeck;
    const peerIdx: 0 | 1 = idx === 0 ? 1 : 0;

    this.clearRetiringFallback(idx);
    this.clearRetiringFallback(peerIdx);
    this.fallbackDecks[peerIdx].pause();
    this.fallbackDecks[peerIdx].removeAttribute('src');
    this.scheduleUrlRevoke(this.fallbackObjectUrls[peerIdx], source.url);
    this.fallbackObjectUrls[peerIdx] = null;
    this.stagedFallbackSource = null;

    const el = this.fallbackDecks[idx];
    const oldFallbackUrl = this.fallbackObjectUrls[idx];
    this.fallbackObjectUrls[idx] = source.isBlobUrl ? source.url : null;

    el.muted = false;
    el.src = source.url;
    el.volume = this.muted ? 0 : this.volume;
    el.playbackRate = this.playbackRate;
    if (Math.abs(this.playbackRate - 1) > 0.001) {
      (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = this.preservesPitch;
    }
    this.scheduleInitialSeek(el, startPosSec);
    this.scheduleUrlRevoke(oldFallbackUrl, source.url);

    await this.playWithRetry(el);
  }

  private stopFallback(): void {
    this.clearPreEndHandoffTimer();
    this.clearRetiringFallback(0);
    this.clearRetiringFallback(1);
    this.handoffInFlight = false;
    this.stagedFallbackSource = null;
    for (const idx of [0, 1] as const) {
      this.fallbackDecks[idx].pause();
      this.fallbackDecks[idx].removeAttribute('src');
      this.revokeFallbackUrl(idx);
    }
    this.usingFallback = false;
  }

  private maybeTriggerFallbackHandoff(
    fallbackIndex: 0 | 1,
    currentSec: number,
    durationSec: number
  ): void {
    if (
      !this.usingFallback ||
      this.activeFallbackDeck !== fallbackIndex ||
      this.handoffInFlight ||
      this.userPaused ||
      durationSec < 2
    ) {
      return;
    }

    const remaining = durationSec - currentSec;
    if (remaining > 0.85 || remaining <= 0.02) return;

    const nextSource = this.callbacks.onGaplessRequestNext?.();
    if (!nextSource) return;

    this.startFallbackHandoff(fallbackIndex, nextSource);
  }

  private startFallbackHandoff(outIdx: 0 | 1, nextSource: EngineATrackSource): void {
    const inIdx: 0 | 1 = outIdx === 0 ? 1 : 0;
    const outEl = this.fallbackDecks[outIdx];
    const inEl = this.fallbackDecks[inIdx];

    this.handoffInFlight = true;
    this.clearPreEndHandoffTimer();
    this.clearRetiringFallback(inIdx);

    if (this.stagedFallbackSource?.trackId === nextSource.trackId) {
      this.stagedFallbackSource = null;
    }

    if (inEl.getAttribute('src') !== nextSource.url) {
      this.scheduleUrlRevoke(this.fallbackObjectUrls[inIdx], nextSource.url);
      this.fallbackObjectUrls[inIdx] = nextSource.isBlobUrl ? nextSource.url : null;
      inEl.src = nextSource.url;
    } else if (nextSource.isBlobUrl && !this.fallbackObjectUrls[inIdx]) {
      this.fallbackObjectUrls[inIdx] = nextSource.url;
    }

    inEl.muted = false;
    inEl.volume = this.muted ? 0 : this.volume;
    inEl.playbackRate = this.playbackRate;
    if (inEl.readyState >= 1) {
      inEl.currentTime = 0;
    }

    void inEl
      .play()
      .then(() => {
        if (!this.usingFallback || this.userPaused) {
          inEl.pause();
          inEl.removeAttribute('src');
          this.handoffInFlight = false;
          return;
        }

        // Switch active deck BEFORE retiring outEl so outEl's tail never fires onEnded
        this.activeFallbackDeck = inIdx;
        this.currentSource = nextSource;
        this.isTransitioning = false;
        this.playbackStartedAtMs = Date.now();
        this.startupRecoveryAttempts = 0;
        this.recoveryAttempts = 0;
        this.handoffInFlight = false;

        this.callbacks.onGaplessCommitted?.(nextSource.trackId);
        this.schedulePreEndHandoff(inEl, inIdx);
        const vis = typeof document !== 'undefined' ? document.visibilityState : '?';
        logPlaybackEvent(
          'engineA.gaplessHandoff',
          `fallback=${inIdx} id=${nextSource.trackId} vis=${vis}`
        );

        outEl.volume = Math.min(outEl.volume, 0.15);
        this.clearRetiringFallback(outIdx);
        this.retiringFallbackTimers[outIdx] = window.setTimeout(() => {
          this.retiringFallbackTimers[outIdx] = null;
          if (this.activeFallbackDeck === outIdx) return;
          outEl.pause();
          outEl.removeAttribute('src');
          const staleUrl = this.fallbackObjectUrls[outIdx];
          this.fallbackObjectUrls[outIdx] = null;
          this.scheduleUrlRevoke(staleUrl, nextSource.url);
        }, 220);
      })
      .catch((err) => {
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : 'Handoff play failed';
        logPlaybackEvent('engineA.handoffFailed', `fallback=${inIdx} ${msg}`);
        this.handoffInFlight = false;
        if (this.activeFallbackDeck === outIdx) {
          inEl.pause();
          inEl.removeAttribute('src');
          this.revokeFallbackUrl(inIdx);
        }
      });
  }

  private maybeTriggerCrossfade(currentSec: number, durationSec: number): void {
    if (
      this.crossfading ||
      this.usingFallback ||
      this.crossfadeSec <= 0 ||
      durationSec < this.crossfadeSec * 2.5
    ) {
      return;
    }

    const remaining = durationSec - currentSec;
    if (remaining > this.crossfadeSec || remaining <= 0.25) return;

    const nextSource = this.callbacks.onCrossfadeRequestNext();
    if (!nextSource) return;

    this.startCrossfade(nextSource, remaining);
  }

  private startCrossfade(nextSource: EngineATrackSource, fadeDurationSec: number): void {
    const outDeck = this.activeDeck;
    const inDeck: 0 | 1 = outDeck === 0 ? 1 : 0;
    const inEl = this.decks[inDeck];

    this.crossfading = true;
    this.crossfadeTargetTrackId = nextSource.trackId;

    this.revokeDeckUrl(inDeck);
    if (nextSource.isBlobUrl) {
      this.deckObjectUrls[inDeck] = nextSource.url;
    }

    this.dsp.connectAudioElement(inEl, inDeck);
    this.dsp.setDeckGain(inDeck, 0);

    inEl.crossOrigin = nextSource.isRemoteStream ? 'anonymous' : null;
    inEl.src = nextSource.url;
    inEl.playbackRate = this.playbackRate;
    (inEl as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = this.preservesPitch;

    const startTime = performance.now();
    const fadeMs = Math.max(400, fadeDurationSec * 1000);

    void inEl
      .play()
      .then(() => {
        const tick = () => {
          if (!this.crossfading) {
            if (this.crossfadeTimer !== null) {
              window.clearInterval(this.crossfadeTimer);
              this.crossfadeTimer = null;
            }
            return;
          }
          const progress = Math.min(1, (performance.now() - startTime) / fadeMs);
          const { outgoing, incoming } = computeEqualPowerGains(progress);
          this.dsp.setDeckGain(outDeck, outgoing);
          this.dsp.setDeckGain(inDeck, incoming);

          if (progress >= 1) {
            if (this.crossfadeTimer !== null) {
              window.clearInterval(this.crossfadeTimer);
              this.crossfadeTimer = null;
            }
            this.decks[outDeck].pause();
            this.decks[outDeck].removeAttribute('src');
            this.revokeDeckUrl(outDeck);
            this.activeDeck = inDeck;
            const committedId = this.crossfadeTargetTrackId;
            this.crossfading = false;
            this.crossfadeTargetTrackId = null;
            if (committedId) {
              this.callbacks.onCrossfadeCommitted(committedId);
            }
          }
        };
        this.crossfadeTimer = window.setInterval(tick, 50);
      })
      .catch(() => {
        this.cancelCrossfade();
      });
  }

  async resume(): Promise<void> {
    this.userPaused = false;
    this.clearStallRecovery();
    this.clearStartupRecovery();
    if (!this.usingFallback) {
      this.dsp.ensureInitialized();
      await this.dsp.resumeIfNeeded();
    }
    const el = this.usingFallback ? this.activeFallbackElement() : this.decks[this.activeDeck];
    await el.play();
  }

  pause(): void {
    this.userPaused = true;
    this.clearStallRecovery();
    this.clearStartupRecovery();
    this.clearPreEndHandoffTimer();
    this.cancelCrossfade();
    if (this.usingFallback) {
      this.clearRetiringFallback(0);
      this.clearRetiringFallback(1);
      this.fallbackDecks[0].pause();
      this.fallbackDecks[1].pause();
    } else {
      this.decks[this.activeDeck].pause();
    }
  }

  stopAll(): void {
    this.userPaused = true;
    this.clearStallRecovery();
    this.clearStartupRecovery();
    this.clearPreEndHandoffTimer();
    this.cancelCrossfade();
    this.currentSource = null;
    this.decks[0].pause();
    this.decks[1].pause();
    this.decks[0].removeAttribute('src');
    this.decks[1].removeAttribute('src');
    this.revokeDeckUrl(0);
    this.revokeDeckUrl(1);
    this.stopFallback();
  }

  seek(sec: number): void {
    const el = this.usingFallback ? this.activeFallbackElement() : this.decks[this.activeDeck];
    if (Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.max(0, Math.min(el.duration, sec));
      if (this.usingFallback && !el.paused) {
        this.schedulePreEndHandoff(el, this.activeFallbackDeck);
      }
    }
  }

  isDspActive(): boolean {
    return !this.usingFallback;
  }
}
