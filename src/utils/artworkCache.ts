import { useEffect, useState } from 'react';
import { repos } from '../db/repositories';

const MAX_CACHE_ENTRIES = 600;
const artworkUrlCache = new Map<string, string>();
const missingArtworkSet = new Set<string>();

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
  const [url, setUrl] = useState<string | null>(() => {
    if (!trackId) return remoteArtworkUrl ?? null;
    return artworkUrlCache.get(trackId) ?? remoteArtworkUrl ?? null;
  });

  useEffect(() => {
    if (!trackId) {
      setUrl(remoteArtworkUrl ?? null);
      return;
    }

    const cached = artworkUrlCache.get(trackId);
    if (cached) {
      setUrl(cached);
      return;
    }

    if (missingArtworkSet.has(trackId)) {
      setUrl(remoteArtworkUrl ?? null);
      return;
    }

    let cancelled = false;
    void repos.blobs.getArtwork(trackId).then((record) => {
      if (cancelled) return;
      if (!record) {
        missingArtworkSet.add(trackId);
        setUrl(remoteArtworkUrl ?? null);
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
  }, [trackId, remoteArtworkUrl]);

  return url;
}
