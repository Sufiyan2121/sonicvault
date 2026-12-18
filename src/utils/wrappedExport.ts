import type { WrappedReport } from '../services/statsService';

export type WrappedPosterThemeId = 'spotify-green' | 'ultraviolet' | 'sunset-flame' | 'cyber-cyan';

export interface WrappedPosterTheme {
  id: WrappedPosterThemeId;
  label: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  orbA: string;
  orbB: string;
}

export const WRAPPED_POSTER_THEMES: WrappedPosterTheme[] = [
  {
    id: 'spotify-green',
    label: 'Acid Green',
    bgStart: '#071a0e',
    bgEnd: '#09090b',
    accent: '#1db954',
    orbA: 'rgba(29, 185, 84, 0.42)',
    orbB: 'rgba(163, 230, 53, 0.28)',
  },
  {
    id: 'ultraviolet',
    label: 'Ultraviolet',
    bgStart: '#1f0b38',
    bgEnd: '#09090b',
    accent: '#c084fc',
    orbA: 'rgba(168, 85, 247, 0.45)',
    orbB: 'rgba(236, 72, 153, 0.30)',
  },
  {
    id: 'sunset-flame',
    label: 'Sunset Flame',
    bgStart: '#360d14',
    bgEnd: '#09090b',
    accent: '#fb923c',
    orbA: 'rgba(249, 115, 22, 0.45)',
    orbB: 'rgba(244, 63, 94, 0.32)',
  },
  {
    id: 'cyber-cyan',
    label: 'Cyber Cyan',
    bgStart: '#072230',
    bgEnd: '#09090b',
    accent: '#22d3ee',
    orbA: 'rgba(34, 211, 238, 0.42)',
    orbB: 'rgba(99, 102, 241, 0.32)',
  },
];

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let truncated = text;
  while (truncated.length > 1 && ctx.measureText(`${truncated}...`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderWrappedPosterBlob(
  report: WrappedReport,
  themeId: WrappedPosterThemeId
): Promise<Blob> {
  const theme = WRAPPED_POSTER_THEMES.find((t) => t.id === themeId) ?? WRAPPED_POSTER_THEMES[0];
  const width = 1080;
  const height = 1620;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bgStart);
  bg.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Kinetic glow orbs
  const orb1 = ctx.createRadialGradient(220, 260, 20, 220, 260, 520);
  orb1.addColorStop(0, theme.orbA);
  orb1.addColorStop(1, 'transparent');
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, width, height);

  const orb2 = ctx.createRadialGradient(860, 1280, 20, 860, 1280, 580);
  orb2.addColorStop(0, theme.orbB);
  orb2.addColorStop(1, 'transparent');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, width, height);

  // Header badge + Title
  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`SONICVAULT WRAPPED • ${report.yearLabel}`, 76, 118);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.fillText('My Sound Capsule', 76, 198);

  // Featured Top Anthem card
  drawRoundedRect(ctx, 76, 250, width - 152, 230, 32);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('#1 ANTHEM', 116, 312);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 46px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    ellipsize(ctx, report.topTrack?.track.title ?? 'Play tracks to unlock', width - 240),
    116,
    376
  );

  ctx.fillStyle = '#d4d4d8';
  ctx.font = '600 30px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    ellipsize(ctx, report.topTrack?.track.artist ?? 'SonicVault Library', width - 240),
    116,
    430
  );

  // Two-column Top Artists + Top Songs
  const colY = 545;
  const colWidth = 440;

  ctx.fillStyle = theme.accent;
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('TOP ARTISTS', 76, colY);
  ctx.fillText('TOP SONGS', 564, colY);

  const artists = report.stats.topArtists.slice(0, 5);
  const songs = report.stats.topTracks.slice(0, 5);

  for (let i = 0; i < 5; i++) {
    const rowY = colY + 64 + i * 74;
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${i + 1}`, 76, rowY);
    ctx.fillText(`${i + 1}`, 564, rowY);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px system-ui, -apple-system, sans-serif';
    ctx.fillText(ellipsize(ctx, artists[i]?.artist ?? '—', colWidth - 46), 120, rowY);
    ctx.fillText(ellipsize(ctx, songs[i]?.track.title ?? '—', colWidth - 46), 608, rowY);
  }

  // Bottom KPI Strip
  const kpiY = 990;
  const kpis = [
    { label: 'MINUTES LISTENED', val: report.totalMinutes.toLocaleString() },
    { label: 'AUDIO AURA', val: report.aura.title },
    { label: 'SOUNDTOWN', val: report.soundTown },
  ];

  kpis.forEach((item, idx) => {
    const y = kpiY + idx * 145;
    drawRoundedRect(ctx, 76, y, width - 152, 118, 24);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.fill();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(item.label, 112, y + 44);

    ctx.fillStyle = idx === 1 ? theme.accent : '#ffffff';
    ctx.font = '800 40px system-ui, -apple-system, sans-serif';
    ctx.fillText(ellipsize(ctx, item.val, width - 230), 112, y + 92);
  });

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Built with SonicVault • Multi-Device Sync & Offline Vault', 76, height - 74);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG poster'));
    }, 'image/png');
  });
}

export async function downloadOrShareWrappedPoster(
  report: WrappedReport,
  themeId: WrappedPosterThemeId
): Promise<'shared' | 'downloaded'> {
  const blob = await renderWrappedPosterBlob(report, themeId);
  const fileName = `sonicvault-wrapped-${report.yearLabel}.png`;

  if (typeof navigator !== 'undefined' && 'canShare' in navigator && 'share' in navigator) {
    try {
      const file = new File([blob], fileName, { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `My SonicVault Wrapped ${report.yearLabel}`,
          text: `My #1 song was ${report.topTrack?.track.title ?? 'on SonicVault'}!`,
        });
        return 'shared';
      }
    } catch {
      // User dismissed native share or browser refused file share -> download cleanly
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
