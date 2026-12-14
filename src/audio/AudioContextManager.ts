import type { VibeMode } from '../types/audio';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Sinusoidal equal-power crossfade curve so midpoint maintains constant perceived loudness.
 * t in [0, 1]: returns { outgoing, incoming }.
 */
export function computeEqualPowerGains(t: number): { outgoing: number; incoming: number } {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    outgoing: Math.cos(clamped * (Math.PI / 2)),
    incoming: Math.sin(clamped * (Math.PI / 2)),
  };
}

function createSyntheticImpulseResponse(
  ctx: AudioContext,
  durationSec = 2.4,
  decay = 3.2
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const channelData = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay) * 0.25;
      channelData[i] = (Math.random() * 2 - 1) * env;
    }
  }
  return impulse;
}

export class AudioContextManager {
  private ctx: AudioContext | null = null;
  private deckGains: [GainNode | null, GainNode | null] = [null, null];
  private connectedElements = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>();

  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private vibeLowpass: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private masterVolume = 0.82;
  private sleepFadeMultiplier = 1;
  private keepResumed = false;
  private convolverConnected = false;

  setActivePlayback(active: boolean): void {
    this.keepResumed = active;
    if (active) {
      void this.resumeIfNeeded();
    }
  }

  async resumeIfNeeded(): Promise<void> {
    if (!this.ctx) return;
    const state = this.ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      await this.ctx.resume().catch(() => undefined);
    }
  }

  ensureInitialized(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      const ctx = new AudioCtx({ latencyHint: 'playback' });
      this.ctx = ctx;

      ctx.addEventListener('statechange', () => {
        const s = ctx.state as string;
        if (this.keepResumed && (s === 'suspended' || s === 'interrupted')) {
          void ctx.resume().catch(() => undefined);
        }
      });

      const deck0 = ctx.createGain();
      const deck1 = ctx.createGain();
      deck0.gain.value = 1;
      deck1.gain.value = 0;
      this.deckGains = [deck0, deck1];

      const preamp = ctx.createGain();
      preamp.gain.value = 1;
      this.preampNode = preamp;

      deck0.connect(preamp);
      deck1.connect(preamp);

      // 5-Band EQ Chain
      let tail: AudioNode = preamp;
      this.eqNodes = EQ_FREQUENCIES.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        filter.gain.value = 0;
        tail.connect(filter);
        tail = filter;
        return filter;
      });

      // Vibe FX Stage: Warm LowPass + Parallel Dry/Wet Reverb Convolver
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 20000;
      this.vibeLowpass = lowpass;

      const dry = ctx.createGain();
      dry.gain.value = 1;
      this.dryGain = dry;

      const wet = ctx.createGain();
      wet.gain.value = 0;
      this.wetGain = wet;

      const convolver = ctx.createConvolver();
      convolver.buffer = createSyntheticImpulseResponse(ctx);
      this.convolver = convolver;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -0.5;
      limiter.knee.value = 12;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.18;
      this.limiter = limiter;

      const master = ctx.createGain();
      master.gain.value = this.masterVolume * this.sleepFadeMultiplier;
      this.masterGain = master;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;
      this.analyser = analyser;

      tail.connect(lowpass);
      lowpass.connect(dry);
      convolver.connect(wet);
      dry.connect(limiter);
      wet.connect(limiter);
      limiter.connect(master);
      master.connect(analyser);
      analyser.connect(ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }

    return this.ctx;
  }

  connectAudioElement(el: HTMLAudioElement, deckIndex: 0 | 1): boolean {
    const ctx = this.ensureInitialized();
    const targetGain = this.deckGains[deckIndex];
    if (!ctx || !targetGain) return false;

    try {
      let source = this.connectedElements.get(el);
      if (!source) {
        source = ctx.createMediaElementSource(el);
        this.connectedElements.set(el, source);
      }
      source.disconnect();
      source.connect(targetGain);
      return true;
    } catch {
      return false;
    }
  }

  setDeckGain(deckIndex: 0 | 1, gainValue: number): void {
    const node = this.deckGains[deckIndex];
    if (!node || !this.ctx) return;
    node.gain.setTargetAtTime(Math.max(0, Math.min(1, gainValue)), this.ctx.currentTime, 0.015);
  }

  applyEq(
    preampDb: number,
    bandGainsDb: [number, number, number, number, number],
    bypassed: boolean
  ): void {
    if (!this.ctx || !this.preampNode) return;
    const now = this.ctx.currentTime;
    const targetPreamp = bypassed ? 1 : dbToGain(preampDb);
    this.preampNode.gain.setTargetAtTime(targetPreamp, now, 0.02);

    this.eqNodes.forEach((node, idx) => {
      const db = bypassed ? 0 : (bandGainsDb[idx] ?? 0);
      node.gain.setTargetAtTime(db, now, 0.02);
    });
  }

  applyVibeMode(mode: VibeMode): void {
    if (!this.ctx || !this.vibeLowpass || !this.dryGain || !this.wetGain || !this.convolver) {
      return;
    }
    const now = this.ctx.currentTime;

    if (mode === 'slowed_reverb') {
      if (!this.convolverConnected) {
        this.vibeLowpass.connect(this.convolver);
        this.convolverConnected = true;
      }
      this.vibeLowpass.frequency.setTargetAtTime(7500, now, 0.05);
      this.dryGain.gain.setTargetAtTime(0.68, now, 0.05);
      this.wetGain.gain.setTargetAtTime(0.32, now, 0.05);
    } else {
      if (this.convolverConnected) {
        try {
          this.vibeLowpass.disconnect(this.convolver);
        } catch {
          // ignore if not connected
        }
        this.convolverConnected = false;
      }
      this.vibeLowpass.frequency.setTargetAtTime(20000, now, 0.05);
      this.dryGain.gain.setTargetAtTime(1, now, 0.05);
      this.wetGain.gain.setTargetAtTime(0, now, 0.05);
    }
  }

  setMasterVolume(volume: number, muted: boolean): void {
    this.masterVolume = muted ? 0 : Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  setSleepFadeMultiplier(mult: number): void {
    this.sleepFadeMultiplier = Math.max(0, Math.min(1, mult));
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.masterVolume * this.sleepFadeMultiplier;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  dispose(): void {
    this.convolver?.disconnect();
    this.limiter?.disconnect();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
