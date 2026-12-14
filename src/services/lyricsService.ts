import { repos } from '../db/repositories';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { LyricLine, LyricsCacheEntry, Track } from '../types/music';
import {
  buildLyricsSignatureKey,
  cleanMetadataForLyrics,
  parseLrcTimestamps,
} from '../utils/lrcParser';

export interface ResolvedLyrics {
  syncedLines: LyricLine[];
  plainLines: string[];
  instrumental: boolean;
  fromCache: boolean;
}

interface LrclibRecord {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function toResolvedLyrics(entry: LyricsCacheEntry, fromCache: boolean): ResolvedLyrics {
  const syncedLines = entry.syncedLrc ? parseLrcTimestamps(entry.syncedLrc) : [];
  const plainLines = entry.plainLyrics
    ? entry.plainLyrics
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
    : [];
  return {
    syncedLines,
    plainLines,
    instrumental: entry.instrumental,
    fromCache,
  };
}

export async function fetchLyricsForTrack(track: Track): Promise<ResolvedLyrics> {
  const signatureKey = buildLyricsSignatureKey(track.artist, track.title);
  const cached = await repos.lyrics.get(signatureKey);
  if (cached) {
    return toResolvedLyrics(cached, true);
  }

  const cleanTitle = cleanMetadataForLyrics(track.title) || track.title;
  const cleanArtist = cleanMetadataForLyrics(track.artist) || track.artist;

  let record: LrclibRecord | null = null;

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (track.album && track.album !== 'Local Vault' && track.album !== 'YouTube Search') {
      params.set('album_name', track.album);
    }
    if (track.durationSec > 0) {
      params.set('duration', String(Math.round(track.durationSec)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`);
    if (res.ok) {
      record = (await res.json()) as LrclibRecord;
    }
  } catch {
    // Try search fallback below
  }

  if (!record) {
    try {
      const q = `${cleanArtist === 'Unknown Artist' || cleanArtist === 'YouTube' ? '' : cleanArtist} ${cleanTitle}`.trim();
      const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const list = (await res.json()) as LrclibRecord[];
        if (Array.isArray(list) && list.length > 0) {
          record =
            list.find((item) => {
              if (!item.syncedLyrics && !item.plainLyrics) return false;
              if (track.durationSec > 0 && typeof item.duration === 'number') {
                return Math.abs(item.duration - track.durationSec) <= 6;
              }
              return true;
            }) ?? list[0];
        }
      }
    } catch {
      // Offline or unreachable
    }
  }

  if (!record) {
    return { syncedLines: [], plainLines: [], instrumental: false, fromCache: false };
  }

  const entry: LyricsCacheEntry = {
    signatureKey,
    trackId: track.id,
    syncedLrc: record.syncedLyrics ?? null,
    plainLyrics: record.plainLyrics ?? null,
    instrumental: Boolean(record.instrumental),
    fetchedAt: Date.now(),
  };

  if (useSettingsStore.getState().settings.autoCacheLyrics) {
    await repos.lyrics.put(entry);
  }

  return toResolvedLyrics(entry, false);
}

export async function searchLyricsManual(query: string): Promise<ResolvedLyrics> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { syncedLines: [], plainLines: [], instrumental: false, fromCache: false };
  }

  const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(trimmed)}`);
  if (!res.ok) {
    return { syncedLines: [], plainLines: [], instrumental: false, fromCache: false };
  }
  const list = (await res.json()) as LrclibRecord[];
  const pick = list.find((i) => i.syncedLyrics) ?? list[0];
  if (!pick) {
    return { syncedLines: [], plainLines: [], instrumental: false, fromCache: false };
  }

  return toResolvedLyrics(
    {
      signatureKey: `manual::${trimmed.toLowerCase()}`,
      trackId: 'manual',
      syncedLrc: pick.syncedLyrics ?? null,
      plainLyrics: pick.plainLyrics ?? null,
      instrumental: Boolean(pick.instrumental),
      fetchedAt: Date.now(),
    },
    false
  );
}
