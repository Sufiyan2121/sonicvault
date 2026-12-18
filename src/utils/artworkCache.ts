import { useEffect, useState } from 'react';
import { repos } from '../db/repositories';

const MAX_CACHE_ENTRIES = 600;
const artworkUrlCache = new Map<string, string>();
const missingArtworkSet = new Set<string>();

const YT_LETTERBOX_THUMB_RE =
  /^https?:\/\/(?:i\d?\.ytimg\.com|img\.youtube\.com)\/vi(?:_webp)?\/([^/?#]+)\/(?:hqdefault|sddefault|default|0)\.(?:jpg|jpeg|webp)(?:\?.*)?$/i;

/**
 * Rewrites 4:3 letterboxed YouTube thumbnail URLs (hqdefault/sddefault/default/0)
 * to 16:9 bar-free mqdefault.jpg so square object-cover containers fill completely.
 */
export function normalizeArtworkUrl(url?: string): string | undefined {
  if (!url) return url;
  const match = url.match(YT_LETTERBOX_THUMB_RE);
  if (match) {
    return `https://i.ytimg.com/vi/${match[1]}/mqdefault.jpg`;
  }
  return url;
}

export function invalidateCachedArtworkUrl(trackId: string): void {
  missingArtworkSet.delete(trackId);
  const existing = artworkUrlCache.get(trackId);
  if (existing) {
    URL.revokeObjectURL(existing);
    artworkUrlCache.delete(trackId);
  }
}

export function clearArtworkUrlCache(): void {
  for (const url of artworkUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  artworkUrlCache.clear();
  missingArtworkSet.clear();
}

export function useTrackArtworkUrl(trackId: string | null, remoteArtworkUrl?: string): string | null {
  const cleanRemoteUrl = normalizeArtworkUrl(remoteArtworkUrl) ?? null;
  const [url, setUrl] = useState<string | null>(() => {
    if (!trackId) return cleanRemoteUrl;
    return artworkUrlCache.get(trackId) ?? cleanRemoteUrl;
  });

  useEffect(() => {
    if (!trackId) {
      setUrl(cleanRemoteUrl);
      return;
    }

    const cached = artworkUrlCache.get(trackId);
    if (cached) {
      setUrl(cached);
      return;
    }

    if (missingArtworkSet.has(trackId)) {
      setUrl(cleanRemoteUrl);
      return;
    }

    let cancelled = false;
    void repos.blobs.getArtwork(trackId).then((record) => {
      if (cancelled) return;
      if (!record) {
        missingArtworkSet.add(trackId);
        setUrl(cleanRemoteUrl);
        return;
      }

      if (artworkUrlCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = artworkUrlCache.keys().next().value;
        if (oldestKey) {
          invalidateCachedArtworkUrl(oldestKey);
        }
      }

      const objectUrl = URL.createObjectURL(record.imageData);
      artworkUrlCache.set(trackId, objectUrl);
      setUrl(objectUrl);
    });

    return () => {
      cancelled = true;
    };
  }, [trackId, cleanRemoteUrl]);

  return url;
}
