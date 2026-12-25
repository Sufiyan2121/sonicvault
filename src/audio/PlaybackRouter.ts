import { repos } from '../db/repositories';
import { notifyLocalDataChanged } from '../services/syncEvents';
import { useAudioFxStore } from '../stores/useAudioFxStore';
import { useLibraryStore } from '../stores/useLibraryStore';
import { usePlaybackTimeStore } from '../stores/usePlaybackTimeStore';
import { usePlayerStore } from '../stores/usePlayerStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useToastStore } from '../stores/useToastStore';
import type { RepeatMode } from '../types/audio';
import type { Track } from '../types/music';
import { fetchSameVibeRecommendations } from '../utils/smartShuffle';
import { AudioContextManager } from './AudioContextManager';
import { EngineA, type EngineATrackSource } from './EngineA';
import { EngineB } from './EngineB';
import { logPlaybackEvent } from './playbackDiagnostics';
import {
  activatePlaybackAudioSession,
  registerMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from './mediaSession';

export interface NextTrackResolution {
  trackId: string | null;
  nextIndex: number;
  consumedPriority: boolean;
}

export function computeNextTrackStep(params: {
  priorityQueueIds: string[];
  activeQueueIds: string[];
  currentIndex: number;
  currentTrackId: string | null;
  repeatMode: RepeatMode;
  manualSkip?: boolean;
}): NextTrackResolution {
  const {
    priorityQueueIds,
    activeQueueIds,
    currentIndex,
    currentTrackId,
    repeatMode,
    manualSkip = false,
  } = params;

  if (!manualSkip && repeatMode === 'one' && currentTrackId) {
    return { trackId: currentTrackId, nextIndex: currentIndex, consumedPriority: false };
  }

  if (priorityQueueIds.length > 0) {
    return {
      trackId: priorityQueueIds[0],
      nextIndex: currentIndex,
      consumedPriority: true,
    };
  }

  if (activeQueueIds.length === 0) {
    return { trackId: null, nextIndex: -1, consumedPriority: false };
  }

  const nextIdx = currentIndex + 1;
  if (nextIdx < activeQueueIds.length) {
    return {
      trackId: activeQueueIds[nextIdx],
      nextIndex: nextIdx,
      consumedPriority: false,
    };
  }

  if (repeatMode === 'all') {
    return {
      trackId: activeQueueIds[0],
      nextIndex: 0,
      consumedPriority: false,
    };
  }

  return { trackId: null, nextIndex: currentIndex, consumedPriority: false };
}

export function computePreviousTrackStep(params: {
  activeQueueIds: string[];
  currentIndex: number;
  currentTimeSec: number;
  repeatMode: RepeatMode;
}): { restartCurrent: boolean; trackId: string | null; prevIndex: number } {
  const { activeQueueIds, currentIndex, currentTimeSec, repeatMode } = params;

  if (currentTimeSec > 3) {
    return {
      restartCurrent: true,
      trackId: activeQueueIds[currentIndex] ?? null,
      prevIndex: currentIndex,
    };
  }

  if (activeQueueIds.length === 0) {
    return { restartCurrent: false, trackId: null, prevIndex: -1 };
  }

  if (currentIndex > 0) {
    const prevIdx = currentIndex - 1;
    return { restartCurrent: false, trackId: activeQueueIds[prevIdx], prevIndex: prevIdx };
  }

  if (repeatMode === 'all') {
    const lastIdx = activeQueueIds.length - 1;
    return { restartCurrent: false, trackId: activeQueueIds[lastIdx], prevIndex: lastIdx };
  }

  return {
    restartCurrent: true,
    trackId: activeQueueIds[0] ?? null,
    prevIndex: 0,
  };
}

function shouldUseEngineADsp(fx: ReturnType<typeof useAudioFxStore.getState>): boolean {
  if (fx.crossfadeSec > 0) return true;
  if (fx.vibeMode !== 'normal') return true;
  if (Math.abs(fx.playbackRate - 1) > 0.001) return true;
  if (!fx.eqBypassed) {
    if (Math.abs(fx.preampDb) > 0.05) return true;
    if (fx.bandGainsDb.some((g) => Math.abs(g) > 0.05)) return true;
  }
  return false;
}

class PlaybackRouterController {
  readonly dsp = new AudioContextManager();
  private engineA: EngineA;
  private engineB: EngineB;

  private activeEngine: 'none' | 'engineA' | 'engineB' = 'none';
  private initialized = false;
  private lastSessionSaveMs = 0;

  // Listening history tracking for current track session
  private sessionTrackId: string | null = null;
  private sessionStartMs = 0;
  private sessionAccumulatedSec = 0;
  private lastTickWallMs = 0;
  private sessionCountedPlay = false;

  // Sleep timer interval
  private sleepInterval: number | null = null;

  // Pre-resolved next EngineA source to avoid async IndexedDB gaps between songs on mobile
  private prefetchedNext: { trackId: string; source: EngineATrackSource } | null = null;
  private prefetchingTrackId: string | null = null;
  private vibeFetchInFlightForTrackId: string | null = null;
  private vibeFetchPromise: Promise<Track[]> | null = null;
  private consecutivePlayErrors = 0;

  constructor() {
    this.engineA = new EngineA(this.dsp, {
      onTimeUpdate: (cur, dur, buf) => this.handleTimeTick(cur, dur, buf),
      onCanPlay: (dur) => {
        const cur = usePlaybackTimeStore.getState().currentTimeSec;
        usePlaybackTimeStore.getState().setPlaybackTime(cur, dur);
        const curId = usePlayerStore.getState().currentTrackId;
        const curTrack = curId ? useLibraryStore.getState().tracksById[curId] : undefined;
        if (curTrack && curTrack.durationSec === 0 && Number.isFinite(dur) && dur > 0) {
          void useLibraryStore
            .getState()
            .upsertTracks([{ ...curTrack, durationSec: Math.round(dur) }]);
        }
      },
      onEnded: () => void this.handleTrackEnded(),
      onCrossfadeRequestNext: () => this.prepareCrossfadeNext(),
      onCrossfadeCommitted: (nextId) => this.commitTransition(nextId, false),
      onGaplessRequestNext: () => this.prepareGaplessNext(),
      onGaplessCommitted: (nextId) => this.commitTransition(nextId, true),
      onBuffering: (buffering) => {
        const status = usePlayerStore.getState().status;
        if (buffering && status === 'playing') {
          usePlayerStore.getState().setStatus('buffering');
        } else if (!buffering && status === 'buffering') {
          usePlayerStore.getState().setStatus('playing');
        }
      },
      onExternalPause: () => {
        usePlayerStore.getState().setStatus('paused');
        updateMediaSessionPlaybackState('paused');
      },
      onError: (msg) => {
        const curId = usePlayerStore.getState().currentTrackId;
        const curTrack = curId ? useLibraryStore.getState().tracksById[curId] : undefined;
        if (curTrack) {
          this.handleTrackLoadFailure(curTrack, msg);
        } else {
          useToastStore.getState().pushToast(msg, 'warning');
          void this.nextTrack(false);
        }
      },
    });

    this.engineB = new EngineB({
      onTimeUpdate: (cur, dur) => this.handleTimeTick(cur, dur, 100),
      onStateChange: (state) => {
        if (state === 'playing') {
          this.consecutivePlayErrors = 0;
          usePlayerStore.getState().setStatus('playing');
          updateMediaSessionPlaybackState('playing');
        } else if (state === 'paused') {
          usePlayerStore.getState().setStatus('paused');
          updateMediaSessionPlaybackState('paused');
        } else if (state === 'buffering') {
          usePlayerStore.getState().setStatus('buffering');
        } else if (state === 'ended') {
          void this.handleTrackEnded();
        }
      },
      onError: (_code, message) => {
        useToastStore.getState().pushToast(message, 'warning');
        window.setTimeout(() => {
          void this.nextTrack(false);
        }, 1500);
      },
    });
  }

  init(): void {
    if (this.initialized) return;
    this.initialized = true;

    activatePlaybackAudioSession();

    registerMediaSessionHandlers({
      onPlay: () => {
        logPlaybackEvent('mediaSession.play');
        void this.resume();
      },
      onPause: () => {
        logPlaybackEvent('mediaSession.pause');
        this.pause();
      },
      onPrevious: () => void this.previousTrack(),
      onNext: () => void this.nextTrack(true),
      onSeekTo: (sec) => this.seekTo(sec),
      onSeekBy: (delta) =>
        this.seekTo(usePlaybackTimeStore.getState().currentTimeSec + delta),
      onStop: () => this.stop(),
    });

    // Subscribe to Audio FX & Player settings reactively
    useAudioFxStore.subscribe((fx) => {
      const useDsp = shouldUseEngineADsp(fx);
      this.engineA.setDspDesired(useDsp);
      if (useDsp) {
        this.dsp.ensureInitialized();
        this.dsp.applyEq(fx.preampDb, fx.bandGainsDb, fx.eqBypassed);
        this.dsp.applyVibeMode(fx.vibeMode);
      }
      const preservesPitch = fx.vibeMode === 'normal';
      this.engineA.setPlaybackRate(fx.playbackRate, preservesPitch);
      this.engineA.setCrossfadeSec(fx.crossfadeSec);
      this.syncSleepTimerLoop(fx.sleepTimer.active);
    });

    usePlayerStore.subscribe((player) => {
      this.engineA.setVolume(player.volume, player.muted);
      this.engineB.setVolume(player.volume, player.muted);
    });

    // Apply initial FX & Volume
    const fx = useAudioFxStore.getState();
    this.engineA.setDspDesired(shouldUseEngineADsp(fx));
    this.engineA.setCrossfadeSec(fx.crossfadeSec);
    this.engineA.setPlaybackRate(fx.playbackRate, fx.vibeMode === 'normal');
    const pl = usePlayerStore.getState();
    this.engineA.setVolume(pl.volume, pl.muted);

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (
          this.activeEngine === 'engineA' &&
          usePlayerStore.getState().status === 'playing'
        ) {
          void this.dsp.resumeIfNeeded();
        }
      });
    }
  }

  private syncSleepTimerLoop(active: boolean): void {
    if (active && this.sleepInterval === null) {
      this.sleepInterval = window.setInterval(() => this.evaluateSleepTimer(), 500);
    } else if (!active && this.sleepInterval !== null) {
      window.clearInterval(this.sleepInterval);
      this.sleepInterval = null;
      this.dsp.setSleepFadeMultiplier(1);
    }
  }

  private evaluateSleepTimer(): void {
    const fx = useAudioFxStore.getState();
    if (!fx.sleepTimer.active) {
      this.dsp.setSleepFadeMultiplier(1);
      return;
    }

    if (fx.sleepTimer.mode !== 'duration' || !fx.sleepTimer.endsAtMs) return;

    const remainingMs = fx.sleepTimer.endsAtMs - Date.now();
    if (remainingMs <= 0) {
      this.pause();
      this.dsp.setSleepFadeMultiplier(1);
      fx.cancelSleepTimer();
      useToastStore.getState().pushToast('Sleep timer complete — playback paused', 'info');
      return;
    }

    if (remainingMs <= 15_000) {
      this.dsp.setSleepFadeMultiplier(remainingMs / 15_000);
    } else {
      this.dsp.setSleepFadeMultiplier(1);
    }
  }

  private handleTimeTick(currentSec: number, durationSec: number, bufferedPct: number): void {
    usePlaybackTimeStore.getState().setPlaybackTime(currentSec, durationSec, bufferedPct);

    const player = usePlayerStore.getState();
    const fx = useAudioFxStore.getState();

    // Enforce A-B Loop
    if (
      player.abLoop.active &&
      player.abLoop.pointASec !== null &&
      player.abLoop.pointBSec !== null &&
      currentSec >= player.abLoop.pointBSec
    ) {
      this.seekTo(player.abLoop.pointASec);
      return;
    }

    // Track listening duration for stats
    if (player.status === 'playing' && this.sessionTrackId) {
      const now = Date.now();
      if (this.lastTickWallMs > 0) {
        const delta = Math.min(2, (now - this.lastTickWallMs) / 1000);
        this.sessionAccumulatedSec += delta;
      }
      this.lastTickWallMs = now;

      const threshold = durationSec > 4 ? Math.min(20, durationSec * 0.5) : 2;
      if (!this.sessionCountedPlay && this.sessionAccumulatedSec >= threshold) {
        this.sessionCountedPlay = true;
        void this.recordTrackPlay(this.sessionTrackId);
      }
    }

    // Pre-resolve the upcoming track right before the current song finishes so blob handles never go stale
    if (player.status === 'playing' && durationSec > 0 && durationSec - currentSec <= 20) {
      void this.prefetchNextTrackSource();
    }

    // Update Media Session position & periodically save playback position
    updateMediaSessionPosition(currentSec, durationSec, fx.playbackRate);
    const nowMs = Date.now();
    if (nowMs - this.lastSessionSaveMs > 5000) {
      this.lastSessionSaveMs = nowMs;
      void player.persistSession();
    }
  }

  private async recordTrackPlay(trackId: string): Promise<void> {
    const track = useLibraryStore.getState().tracksById[trackId];
    if (!track) return;
    const updated: Track = {
      ...track,
      playCount: track.playCount + 1,
      lastPlayedAt: Date.now(),
    };
    await useLibraryStore.getState().upsertTracks([updated]);
  }

  private async flushListeningSession(): Promise<void> {
    if (!this.sessionTrackId || this.sessionAccumulatedSec < 5) {
      this.sessionTrackId = null;
      this.sessionAccumulatedSec = 0;
      this.lastTickWallMs = 0;
      this.sessionCountedPlay = false;
      return;
    }

    const trackIdToFlush = this.sessionTrackId;
    const startedAtToFlush = this.sessionStartMs;
    const listenedSecToFlush = Math.round(this.sessionAccumulatedSec);
    const completedToFlush = this.sessionCountedPlay;

    this.sessionTrackId = null;
    this.sessionAccumulatedSec = 0;
    this.lastTickWallMs = 0;
    this.sessionCountedPlay = false;

    const track = useLibraryStore.getState().tracksById[trackIdToFlush];
    const sourceType = track?.sourceType ?? 'local';
    await repos.history.add({
      trackId: trackIdToFlush,
      startedAt: startedAtToFlush,
      listenedSec: listenedSecToFlush,
      completed: completedToFlush,
      sourceType,
    });
    notifyLocalDataChanged();
  }

  private clearPrefetchedNext(keepTrackId?: string): void {
    if (!keepTrackId || this.engineA.getStagedFallbackTrackId() !== keepTrackId) {
      this.engineA.clearStagedFallback();
    }
    if (!this.prefetchedNext) return;
    if (keepTrackId && this.prefetchedNext.trackId === keepTrackId) return;
    if (this.prefetchedNext.source.isBlobUrl) {
      URL.revokeObjectURL(this.prefetchedNext.source.url);
    }
    this.prefetchedNext = null;
  }

  private consumePrefetchedNext(trackId: string): EngineATrackSource | null {
    const staged = this.engineA.consumeStagedFallbackSource(trackId);
    if (staged) return staged;

    if (!this.prefetchedNext || this.prefetchedNext.trackId !== trackId) {
      return null;
    }
    const source = this.prefetchedNext.source;
    this.prefetchedNext = null;
    return source;
  }

  private async prefetchNextTrackSource(): Promise<void> {
    const player = usePlayerStore.getState();
    const step = computeNextTrackStep({
      priorityQueueIds: player.priorityQueueIds,
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTrackId: player.currentTrackId,
      repeatMode: player.repeatMode,
      manualSkip: false,
    });
    const nextId = step.trackId;
    if (!nextId || nextId === player.currentTrackId) return;
    if (
      this.prefetchedNext?.trackId === nextId ||
      this.engineA.getStagedFallbackTrackId() === nextId ||
      this.prefetchingTrackId === nextId
    ) {
      return;
    }

    const nextTrack = useLibraryStore.getState().tracksById[nextId];
    if (!nextTrack || (nextTrack.sourceType === 'youtube' && !nextTrack.isOfflineReady)) {
      return;
    }

    this.prefetchingTrackId = nextId;
    try {
      const source = await this.resolveEngineASource(nextTrack);
      const stillCurrent = usePlayerStore.getState().currentTrackId === player.currentTrackId;
      if (!source || !stillCurrent) {
        if (source?.isBlobUrl) URL.revokeObjectURL(source.url);
        return;
      }
      if (this.engineA.stageFallbackNext(source)) {
        this.clearPrefetchedNext(nextId);
        return;
      }
      this.clearPrefetchedNext(nextId);
      this.prefetchedNext = { trackId: nextId, source };
    } finally {
      if (this.prefetchingTrackId === nextId) {
        this.prefetchingTrackId = null;
      }
    }
  }

  private maybeFillSameVibeQueue(seedTrack: Track): Promise<Track[]> {
    const enabled = useSettingsStore.getState().settings.autoPlaySimilarVibe ?? true;
    if (!enabled) return Promise.resolve([]);

    const player = usePlayerStore.getState();
    if (player.repeatMode === 'one') return Promise.resolve([]);

    const hasUpcoming =
      player.priorityQueueIds.length > 0 ||
      (player.currentIndex >= 0 && player.currentIndex < player.activeQueueIds.length - 1);
    if (hasUpcoming) return Promise.resolve([]);

    if (this.vibeFetchInFlightForTrackId === seedTrack.id && this.vibeFetchPromise) {
      return this.vibeFetchPromise;
    }

    this.vibeFetchInFlightForTrackId = seedTrack.id;
    const excludeIds = new Set<string>([
      seedTrack.id,
      ...player.activeQueueIds,
      ...player.priorityQueueIds,
    ]);

    const promise = fetchSameVibeRecommendations(seedTrack, excludeIds, 5)
      .then((recs) => {
        if (recs.length === 0) return recs;
        const latestPlayer = usePlayerStore.getState();
        if (latestPlayer.currentTrackId !== seedTrack.id) return [];
        latestPlayer.appendAutoRecommendations(recs.map((r) => r.id));
        void this.prefetchNextTrackSource();
        return recs;
      })
      .catch(() => [])
      .finally(() => {
        if (this.vibeFetchInFlightForTrackId === seedTrack.id) {
          this.vibeFetchInFlightForTrackId = null;
          this.vibeFetchPromise = null;
        }
      });

    this.vibeFetchPromise = promise;
    return promise;
  }

  private async resolveEngineASource(track: Track): Promise<EngineATrackSource | null> {
    if (track.sourceType === 'local' || track.isOfflineReady) {
      const blobRecord = await repos.blobs.getAudio(track.id);
      if (blobRecord) {
        const url = URL.createObjectURL(blobRecord.audioData);
        return { trackId: track.id, url, isBlobUrl: true, isRemoteStream: false };
      }
    }

    if (track.streamUrl) {
      return {
        trackId: track.id,
        url: track.streamUrl,
        isBlobUrl: false,
        isRemoteStream: true,
      };
    }

    return null;
  }

  private prepareCrossfadeNext(): EngineATrackSource | null {
    const player = usePlayerStore.getState();
    const step = computeNextTrackStep({
      priorityQueueIds: player.priorityQueueIds,
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTrackId: player.currentTrackId,
      repeatMode: player.repeatMode,
      manualSkip: false,
    });
    if (!step.trackId) return null;

    const nextTrack = useLibraryStore.getState().tracksById[step.trackId];
    if (!nextTrack || (nextTrack.sourceType === 'youtube' && !nextTrack.isOfflineReady)) {
      return null;
    }

    // Only remote stream URLs can be prepared synchronously for pre-crossfade; local blobs crossfade cleanly via async load fallback if needed
    if (nextTrack.streamUrl && !nextTrack.isOfflineReady) {
      return {
        trackId: nextTrack.id,
        url: nextTrack.streamUrl,
        isBlobUrl: false,
        isRemoteStream: true,
      };
    }
    return null;
  }

  private prepareGaplessNext(): EngineATrackSource | null {
    const fx = useAudioFxStore.getState();
    if (fx.sleepTimer.active && fx.sleepTimer.mode === 'end_of_track') return null;

    const player = usePlayerStore.getState();
    if (player.repeatMode === 'one') return null;

    const step = computeNextTrackStep({
      priorityQueueIds: player.priorityQueueIds,
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTrackId: player.currentTrackId,
      repeatMode: player.repeatMode,
      manualSkip: false,
    });
    if (!step.trackId || step.trackId === player.currentTrackId) return null;

    return this.consumePrefetchedNext(step.trackId);
  }

  private commitTransition(nextTrackId: string, isGapless: boolean): void {
    const player = usePlayerStore.getState();
    const step = computeNextTrackStep({
      priorityQueueIds: player.priorityQueueIds,
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTrackId: player.currentTrackId,
      repeatMode: player.repeatMode,
      manualSkip: false,
    });

    if (step.consumedPriority) {
      player.removeFromPriorityQueue(0);
    }
    this.consecutivePlayErrors = 0;
    usePlayerStore.setState({
      currentTrackId: nextTrackId,
      currentIndex: step.nextIndex,
      abLoop: { pointASec: null, pointBSec: null, active: false },
      status: 'playing',
    });

    const nextTrack = useLibraryStore.getState().tracksById[nextTrackId] ?? null;
    updateMediaSessionMetadata(nextTrack, nextTrack?.artworkUrl ?? null);
    updateMediaSessionPlaybackState('playing');
    void this.flushListeningSession();
    this.sessionTrackId = nextTrackId;
    this.sessionStartMs = Date.now();
    this.sessionAccumulatedSec = 0;
    this.sessionCountedPlay = false;
    this.lastTickWallMs = Date.now();
    void player.persistSession();

    if (nextTrack) {
      logPlaybackEvent(
        'router.transition',
        `${isGapless ? 'gapless' : 'crossfade'} -> ${nextTrack.title}`
      );
      void this.maybeFillSameVibeQueue(nextTrack);
    }
    window.setTimeout(() => {
      void this.prefetchNextTrackSource();
    }, isGapless ? 350 : 50);
  }

  async playTrackById(trackId: string, startPosSec = 0): Promise<void> {
    this.init();
    activatePlaybackAudioSession();
    this.engineA.warmUpForGesture();
    const track = useLibraryStore.getState().tracksById[trackId];
    if (!track) {
      logPlaybackEvent('router.missingTrack', trackId);
      return;
    }
    logPlaybackEvent(
      'router.playTrack',
      `${track.title} (${track.sourceType}, offline=${String(track.isOfflineReady)})`
    );

    void this.flushListeningSession();
    this.sessionTrackId = track.id;
    this.sessionStartMs = Date.now();
    this.sessionAccumulatedSec = 0;
    this.lastTickWallMs = Date.now();
    this.sessionCountedPlay = false;

    usePlayerStore.getState().setStatus('loading');
    usePlaybackTimeStore.getState().setPlaybackTime(startPosSec, track.durationSec, 0);

    if (track.sourceType === 'youtube' && !track.isOfflineReady) {
      this.clearPrefetchedNext();
      this.dsp.setActivePlayback(false);
      if (this.activeEngine === 'engineA') {
        this.engineA.pause();
      }
      this.activeEngine = 'engineB';
      updateMediaSessionMetadata(track, track.artworkUrl ?? null);
      try {
        await this.engineB.loadAndPlay(track.sourceId, startPosSec);
        this.consecutivePlayErrors = 0;
        usePlayerStore.getState().setStatus('playing');
        updateMediaSessionPlaybackState('playing');
        void this.maybeFillSameVibeQueue(track);
      } catch {
        this.handleTrackLoadFailure(track, 'Failed to load YouTube track');
      }
      return;
    }

    // Engine A playback (Local, Offline, Audius, Previews)
    if (this.activeEngine === 'engineB') {
      this.engineB.stop();
    }

    const prefetched = this.consumePrefetchedNext(track.id);
    this.clearPrefetchedNext();
    const source = prefetched ?? (await this.resolveEngineASource(track));
    if (!source) {
      this.handleTrackLoadFailure(
        track,
        `Cannot play "${track.title}" offline on this device`
      );
      return;
    }

    const fx = useAudioFxStore.getState();
    const useDsp = shouldUseEngineADsp(fx);
    this.engineA.setDspDesired(useDsp);
    if (useDsp) {
      this.dsp.ensureInitialized();
      this.dsp.applyEq(fx.preampDb, fx.bandGainsDb, fx.eqBypassed);
      this.dsp.applyVibeMode(fx.vibeMode);
      this.dsp.setMasterVolume(
        usePlayerStore.getState().volume,
        usePlayerStore.getState().muted
      );
    }

    this.activeEngine = 'engineA';

    try {
      this.dsp.setActivePlayback(useDsp);
      await this.engineA.loadAndPlay(source, startPosSec);
      this.onEngineAPlayingStarted(track);
    } catch (firstErr) {
      // If a prefetched blob URL became stale on mobile, re-resolve fresh from IndexedDB once
      if (prefetched) {
        try {
          if (source.isBlobUrl) URL.revokeObjectURL(source.url);
          const freshSource = await this.resolveEngineASource(track);
          if (freshSource) {
            await this.engineA.loadAndPlay(freshSource, startPosSec);
            this.onEngineAPlayingStarted(track);
            return;
          }
        } catch {
          // Fall through to failure handler
        }
      }
      this.dsp.setActivePlayback(false);
      const reason = firstErr instanceof Error && firstErr.message ? ` (${firstErr.message})` : '';
      this.handleTrackLoadFailure(track, `Unable to play "${track.title}"${reason}`);
    }
  }

  private onEngineAPlayingStarted(track: Track): void {
    this.consecutivePlayErrors = 0;
    usePlayerStore.getState().setStatus('playing');
    updateMediaSessionMetadata(track, track.artworkUrl ?? null);
    updateMediaSessionPlaybackState('playing');
    void this.maybeFillSameVibeQueue(track);
    void this.prefetchNextTrackSource();
  }

  private handleTrackLoadFailure(track: Track, fallbackMessage: string): void {
    logPlaybackEvent('router.loadFailure', `${track.id}: ${fallbackMessage}`);
    const player = usePlayerStore.getState();
    const hasMore =
      player.priorityQueueIds.length > 0 ||
      player.currentIndex < player.activeQueueIds.length - 1 ||
      (player.repeatMode === 'all' && player.activeQueueIds.length > 1);

    if (hasMore && this.consecutivePlayErrors < 3) {
      this.consecutivePlayErrors += 1;
      useToastStore
        .getState()
        .pushToast(`Skipping unavailable track "${track.title}"`, 'warning');
      window.setTimeout(() => {
        void this.nextTrack(false);
      }, 600);
      return;
    }

    this.consecutivePlayErrors = 0;
    player.setStatus('error');
    useToastStore.getState().pushToast(fallbackMessage, 'error');
  }

  async playQueueSelection(queueIds: string[], startTrackId: string): Promise<void> {
    usePlayerStore.getState().setQueueAndSelect(queueIds, startTrackId);
    await this.playTrackById(startTrackId, 0);
  }

  async playTracksList(tracks: Track[], startTrackId: string): Promise<void> {
    if (tracks.length === 0) return;
    await useLibraryStore.getState().upsertTracks(tracks);
    await this.playQueueSelection(
      tracks.map((t) => t.id),
      startTrackId
    );
  }

  async playShuffledList(tracks: Track[], smart = false): Promise<void> {
    if (tracks.length === 0) return;
    await useLibraryStore.getState().upsertTracks(tracks);
    const startId = usePlayerStore
      .getState()
      .startShuffledQueue(
        tracks.map((t) => t.id),
        smart ? 'smart' : 'standard'
      );
    if (startId) {
      await this.playTrackById(startId, 0);
    }
  }

  async togglePlayPause(): Promise<void> {
    const player = usePlayerStore.getState();
    if (player.status === 'playing' || player.status === 'buffering') {
      this.pause();
      return;
    }

    if (this.activeEngine === 'none' && player.currentTrackId) {
      const pos = usePlaybackTimeStore.getState().currentTimeSec;
      await this.playTrackById(player.currentTrackId, pos);
      return;
    }

    await this.resume();
  }

  async resume(): Promise<void> {
    activatePlaybackAudioSession();
    const player = usePlayerStore.getState();
    if (!player.currentTrackId) return;

    if (this.activeEngine === 'none') {
      await this.playTrackById(
        player.currentTrackId,
        usePlaybackTimeStore.getState().currentTimeSec
      );
      return;
    }

    this.lastTickWallMs = Date.now();
    if (this.activeEngine === 'engineB') {
      this.dsp.setActivePlayback(false);
      this.engineB.play();
    } else {
      this.dsp.setActivePlayback(this.engineA.isDspActive());
      await this.engineA.resume();
    }
    player.setStatus('playing');
    updateMediaSessionPlaybackState('playing');
  }

  pause(): void {
    this.dsp.setActivePlayback(false);
    if (this.activeEngine === 'engineB') {
      this.engineB.pause();
    } else if (this.activeEngine === 'engineA') {
      this.engineA.pause();
    }
    this.lastTickWallMs = 0;
    usePlayerStore.getState().setStatus('paused');
    updateMediaSessionPlaybackState('paused');
    void usePlayerStore.getState().persistSession();
  }

  stop(): void {
    this.clearPrefetchedNext();
    this.dsp.setActivePlayback(false);
    this.engineA.stopAll();
    this.engineB.stop();
    this.activeEngine = 'none';
    usePlayerStore.getState().setStatus('idle');
    updateMediaSessionPlaybackState('none');
    void this.flushListeningSession();
  }

  seekTo(sec: number): void {
    const duration = usePlaybackTimeStore.getState().durationSec;
    const clamped = duration > 0 ? Math.max(0, Math.min(duration, sec)) : Math.max(0, sec);
    usePlaybackTimeStore.getState().setPlaybackTime(clamped);

    if (this.activeEngine === 'engineB') {
      this.engineB.seek(clamped);
    } else if (this.activeEngine === 'engineA') {
      this.engineA.seek(clamped);
    }
    void usePlayerStore.getState().persistSession();
  }

  isEngineADspActive(): boolean {
    return this.activeEngine === 'engineA' && this.engineA.isDspActive();
  }

  replay(): void {
    this.seekTo(0);
    if (usePlayerStore.getState().status !== 'playing') {
      void this.resume();
    }
  }

  private async handleTrackEnded(): Promise<void> {
    if (this.engineA.isDspActive()) {
      void this.dsp.resumeIfNeeded();
    }
    const fx = useAudioFxStore.getState();
    if (fx.sleepTimer.active && fx.sleepTimer.mode === 'end_of_track') {
      this.pause();
      fx.cancelSleepTimer();
      useToastStore.getState().pushToast('End-of-track sleep timer complete', 'info');
      return;
    }
    await this.nextTrack(false);
  }

  async nextTrack(manualSkip = true): Promise<void> {
    let player = usePlayerStore.getState();
    let step = computeNextTrackStep({
      priorityQueueIds: player.priorityQueueIds,
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTrackId: player.currentTrackId,
      repeatMode: player.repeatMode,
      manualSkip,
    });

    const singleTrackLoopingWithAll =
      !manualSkip &&
      player.repeatMode === 'all' &&
      player.priorityQueueIds.length === 0 &&
      player.activeQueueIds.length <= 1;

    if ((!step.trackId || singleTrackLoopingWithAll) && !manualSkip && player.currentTrackId) {
      const currentTrack = useLibraryStore.getState().tracksById[player.currentTrackId];
      if (currentTrack) {
        await this.maybeFillSameVibeQueue(currentTrack);
        player = usePlayerStore.getState();
        step = computeNextTrackStep({
          priorityQueueIds: player.priorityQueueIds,
          activeQueueIds: player.activeQueueIds,
          currentIndex: player.currentIndex,
          currentTrackId: player.currentTrackId,
          repeatMode: player.repeatMode,
          manualSkip,
        });
      }
    }

    if (!step.trackId) {
      await this.flushListeningSession();
      this.pause();
      this.seekTo(0);
      return;
    }

    if (step.consumedPriority) {
      player.removeFromPriorityQueue(0);
    }

    usePlayerStore.setState({
      currentTrackId: step.trackId,
      currentIndex: step.nextIndex,
      abLoop: { pointASec: null, pointBSec: null, active: false },
    });
    void player.persistSession();

    if (step.trackId === player.currentTrackId && !manualSkip) {
      await this.flushListeningSession();
      this.sessionTrackId = step.trackId;
      this.sessionStartMs = Date.now();
      this.sessionAccumulatedSec = 0;
      this.lastTickWallMs = Date.now();
      this.sessionCountedPlay = false;
      this.replay();
      return;
    }

    await this.playTrackById(step.trackId, 0);
  }

  async previousTrack(): Promise<void> {
    const player = usePlayerStore.getState();
    const curTime = usePlaybackTimeStore.getState().currentTimeSec;
    const step = computePreviousTrackStep({
      activeQueueIds: player.activeQueueIds,
      currentIndex: player.currentIndex,
      currentTimeSec: curTime,
      repeatMode: player.repeatMode,
    });

    if (!step.trackId) return;

    if (step.restartCurrent) {
      this.replay();
      return;
    }

    usePlayerStore.setState({
      currentTrackId: step.trackId,
      currentIndex: step.prevIndex,
      abLoop: { pointASec: null, pointBSec: null, active: false },
    });
    void player.persistSession();
    await this.playTrackById(step.trackId, 0);
  }

  getActiveEngine(): 'none' | 'engineA' | 'engineB' {
    return this.activeEngine;
  }

  isDspAvailableForCurrent(): boolean {
    return this.activeEngine !== 'engineB' && this.engineA.isDspActive();
  }
}

export const playbackRouter = new PlaybackRouterController();
