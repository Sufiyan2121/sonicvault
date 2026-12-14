import type { LyricLine } from '../types/music';

const LRC_TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

export function parseLrcTimestamps(rawLrc: string): LyricLine[] {
  if (!rawLrc.trim()) return [];

  const parsed: LyricLine[] = [];
  const rawLines = rawLrc.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const timestamps: number[] = [];
    LRC_TIMESTAMP_RE.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = LRC_TIMESTAMP_RE.exec(rawLine)) !== null) {
      const mins = Number.parseInt(match[1], 10);
      const secs = Number.parseInt(match[2], 10);
      const fracRaw = match[3] ?? '0';
      const frac =
        fracRaw.length === 3
          ? Number.parseInt(fracRaw, 10) / 1000
          : fracRaw.length === 2
            ? Number.parseInt(fracRaw, 10) / 100
            : Number.parseInt(fracRaw, 10) / 10;
      timestamps.push(mins * 60 + secs + frac);
    }

    if (timestamps.length === 0) continue;

    const text = rawLine.replace(LRC_TIMESTAMP_RE, '').trim();
    if (!text) continue;

    for (const timeSec of timestamps) {
      parsed.push({ timeSec: Number(timeSec.toFixed(2)), text });
    }
  }

  return parsed.sort((a, b) => a.timeSec - b.timeSec);
}

export function findActiveLyricIndex(lines: LyricLine[], currentTimeSec: number): number {
  if (lines.length === 0) return -1;
  let active = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].timeSec <= currentTimeSec + 0.15) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}

export function cleanMetadataForLyrics(raw: string): string {
  return raw
    .replace(/\([^)]*(official|video|audio|lyrics|hd|4k|live|remix|feat\.?|ft\.?)[^)]*\)/gi, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s-\s*Topic$/i, '')
    .replace(/\s+(feat\.?|ft\.?)\s+.+$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildLyricsSignatureKey(artist: string, title: string): string {
  const cleanArtist = cleanMetadataForLyrics(artist).toLowerCase();
  const cleanTitle = cleanMetadataForLyrics(title).toLowerCase();
  return `${cleanArtist}::${cleanTitle}`;
}
