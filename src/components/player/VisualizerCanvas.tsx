import React, { useEffect, useRef } from 'react';
import { playbackRouter } from '../../audio/PlaybackRouter';
import { useAudioFxStore } from '../../stores/useAudioFxStore';
import { usePlayerStore } from '../../stores/usePlayerStore';
import type { VisualizerStyle } from '../../types/audio';

interface VisualizerCanvasProps {
  className?: string;
  heightPx?: number;
}

const STYLES: { id: VisualizerStyle; label: string }[] = [
  { id: 'bars', label: 'Bars' },
  { id: 'wave', label: 'Wave' },
  { id: 'radial', label: 'Radial' },
];

export const VisualizerCanvas: React.FC<VisualizerCanvasProps> = ({
  className = '',
  heightPx = 220,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const status = usePlayerStore((s) => s.status);
  const visualizerStyle = useAudioFxStore((s) => s.visualizerStyle);
  const setVisualizerStyle = useAudioFxStore((s) => s.setVisualizerStyle);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const analyser = playbackRouter.dsp.getAnalyser();
    const bufferLen = analyser ? analyser.frequencyBinCount : 64;
    const dataArray = new Uint8Array(bufferLen);

    const drawIdle = (w: number, h: number, accent: string) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.28;
      const barCount = 32;
      const step = w / barCount;
      for (let i = 0; i < barCount; i++) {
        const barH = 6 + Math.sin(i * 0.5) * 4;
        ctx.fillRect(i * step + step * 0.25, h / 2 - barH / 2, step * 0.5, barH);
      }
      ctx.globalAlpha = 1;
    };

    const renderFrame = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(100, Math.floor(rect.width * dpr));
      const targetH = Math.max(60, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      const accent =
        getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#1ed760';

      if (document.hidden || status !== 'playing' || prefersReducedMotion) {
        drawIdle(w, h, accent);
        return;
      }

      const useLiveAnalyser = Boolean(analyser) && playbackRouter.isEngineADspActive();
      const fillFallbackFreq = (arr: Uint8Array) => {
        const t = performance.now() / 220;
        for (let i = 0; i < arr.length; i++) {
          const wave = Math.sin(t + i * 0.42) * 0.35 + Math.cos(t * 0.65 - i * 0.25) * 0.25 + 0.4;
          arr[i] = Math.max(12, Math.min(245, Math.round(wave * 220)));
        }
      };
      const fillFallbackWave = (arr: Uint8Array) => {
        const t = performance.now() / 160;
        for (let i = 0; i < arr.length; i++) {
          const s = Math.sin(t + i * 0.32) * 38 + Math.cos(t * 1.3 - i * 0.14) * 18;
          arr[i] = Math.max(0, Math.min(255, Math.round(128 + s)));
        }
      };

      ctx.clearRect(0, 0, w, h);

      if (visualizerStyle === 'bars') {
        if (useLiveAnalyser && analyser) analyser.getByteFrequencyData(dataArray);
        else fillFallbackFreq(dataArray);
        const bars = 48;
        const barSlot = w / bars;
        const barW = Math.max(2, barSlot * 0.62);

        for (let i = 0; i < bars; i++) {
          const val = dataArray[Math.min(bufferLen - 1, i)] / 255;
          const barH = Math.max(4, val * (h * 0.72));
          const x = i * barSlot + (barSlot - barW) / 2;
          const y = h * 0.78 - barH;

          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, 4);
          ctx.fill();

          // Subtle mirror reflection
          ctx.globalAlpha = 0.16;
          ctx.fillRect(x, h * 0.79, barW, barH * 0.25);
          ctx.globalAlpha = 1;
        }
      } else if (visualizerStyle === 'wave') {
        if (useLiveAnalyser && analyser) analyser.getByteTimeDomainData(dataArray);
        else fillFallbackWave(dataArray);
        ctx.lineWidth = Math.max(2, 2.5 * dpr);
        ctx.strokeStyle = accent;
        ctx.beginPath();

        const slice = w / bufferLen;
        for (let i = 0; i < bufferLen; i++) {
          const v = dataArray[i] / 128;
          const y = (v * h) / 2;
          const x = i * slice;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        if (useLiveAnalyser && analyser) analyser.getByteFrequencyData(dataArray);
        else fillFallbackFreq(dataArray);
        const cx = w / 2;
        const cy = h / 2;
        const baseRadius = Math.min(w, h) * 0.24;
        const count = 48;

        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(2, 2.5 * dpr);
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const amp = (dataArray[i % bufferLen] / 255) * (Math.min(w, h) * 0.2);
          const x1 = cx + Math.cos(angle) * baseRadius;
          const y1 = cy + Math.sin(angle) * baseRadius;
          const x2 = cx + Math.cos(angle) * (baseRadius + amp + 4);
          const y2 = cy + Math.sin(angle) * (baseRadius + amp + 4);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    renderFrame();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [status, visualizerStyle]);

  return (
    <div className={`space-y-2.5 ${className}`}>
      <div className="flex items-center justify-end gap-1.5">
        {STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setVisualizerStyle(s.id)}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
              visualizerStyle === s.id
                ? 'bg-[var(--accent)] text-black'
                : 'bg-black/40 text-white/75 hover:text-white'
            }`}
          >
            {s.label}
          </button>
        ))}
      </div>

      <canvas
        ref={canvasRef}
        style={{ height: `${heightPx}px` }}
        aria-label="Audio frequency visualizer"
        className="w-full rounded-xl bg-black/35 border border-white/10 block"
      />
    </div>
  );
};
