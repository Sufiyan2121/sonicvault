import { useEffect, useState } from 'react';
import { repos } from '../db/repositories';

const MAX_CACHE_ENTRIES = 600;
const artworkUrlCache = new Map<string, string>();
const missingArtworkSet = new Set<string>();
const checkedLetterboxSet = new Set<string>();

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
  checkedLetterboxSet.delete(trackId);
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
  checkedLetterboxSet.clear();
}

/**
 * Strips baked-in top/bottom black bars (12.5% each) from previously saved 4:3 YouTube
 * artwork blobs so older Offline Vault entries also fill square covers cleanly, even offline.
 */
async function stripYouTubeLetterboxBlobIfNeeded(
  trackId: string,
  blob: Blob,
  dominantColor: string
): Promise<Blob> {
  if (
    !trackId.startsWith('yt:') ||
    checkedLetterboxSet.has(trackId) ||
    typeof createImageBitmap !== 'function'
  ) {
    return blob;
  }
  checkedLetterboxSet.add(trackId);

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;
    if (width <= 0 || height <= 0 || Math.abs(width / height - 4 / 3) >= 0.06) {
      return blob;
    }

    const cropY = Math.round(height * 0.125);
    const cropH = Math.max(1, Math.round(height * 0.75));
    let cropped: Blob | null = null;

    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, cropH);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, cropY, width, cropH, 0, 0, width, cropH);
        cropped = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 });
      }
    } else if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = cropH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, cropY, width, cropH, 0, 0, width, cropH);
        cropped = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/webp', 0.85);
        });
      }
    }

    if (cropped) {
      void repos.blobs.putArtwork({
        trackId,
        imageData: cropped,
        dominantColor,
        byteSize: cropped.size,
      });
      return cropped;
    }
    return blob;
  } catch {
    return blob;
  } finally {
    bitmap?.close();
  }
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
    void repos.blobs.getArtwork(trackId).then(async (record) => {
      if (cancelled) return;
      if (!record) {
        missingArtworkSet.add(trackId);
        setUrl(cleanRemoteUrl);
        return;
      }

      const displayBlob = await stripYouTubeLetterboxBlobIfNeeded(
        trackId,
        record.imageData,
        record.dominantColor
      );
      if (cancelled) return;

      if (artworkUrlCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = artworkUrlCache.keys().next().value;
        if (oldestKey) {
          invalidateCachedArtworkUrl(oldestKey);
        }
      }

      const objectUrl = URL.createObjectURL(displayBlob);
      artworkUrlCache.set(trackId, objectUrl);
      setUrl(objectUrl);
    });

    return () => {
      cancelled = true;
    };
  }, [trackId, cleanRemoteUrl]);

  return url;
}
