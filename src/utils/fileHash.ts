export const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  'mp3',
  'm4a',
  'aac',
  'flac',
  'wav',
  'ogg',
  'opus',
  'webm',
]);

export const LOSSLESS_FORMATS = new Set(['FLAC', 'WAV', 'ALAC', 'AIFF']);

export function getFileExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function isSupportedAudioFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  if (SUPPORTED_AUDIO_EXTENSIONS.has(ext)) return true;
  return file.type.startsWith('audio/');
}

export function parseFilenameFallback(filename: string): { artist: string; title: string } {
  const withoutExt = filename.replace(/\.[^/.]+$/, '').trim();
  // Strip leading track numbers like "01 - ", "01. ", "1 "
  const cleaned = withoutExt.replace(/^\d{1,3}[\s._-]+/, '').trim();
  const dashParts = cleaned.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    const artist = dashParts[0].trim();
    const title = dashParts.slice(1).join(' - ').trim();
    if (artist && title) {
      return { artist, title };
    }
  }
  return {
    artist: 'Unknown Artist',
    title: cleaned || withoutExt || 'Untitled Track',
  };
}

function fnv1aHex(bytes: Uint8Array, seed = 0x811c9dc5): string {
  let hash = seed >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

async function readBlobAsBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') {
    return new Uint8Array(await blob.arrayBuffer());
  }
  if (typeof Response !== 'undefined') {
    return new Uint8Array(await new Response(blob).arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read blob'));
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Computes a fast, deterministic content fingerprint using file size + head/tail 64KB slices
 * so even 100MB FLAC files deduplicate in <1ms.
 */
export async function computeFileFingerprint(file: File): Promise<string> {
  const sliceBytes = 65_536;
  const head = await readBlobAsBytes(file.slice(0, Math.min(sliceBytes, file.size)));
  const tailStart = Math.max(0, file.size - sliceBytes);
  const tail =
    file.size > sliceBytes
      ? await readBlobAsBytes(file.slice(tailStart, file.size))
      : new Uint8Array(0);

  const sizeBytes = new TextEncoder().encode(`:${file.size}:`);
  const combined = new Uint8Array(head.length + sizeBytes.length + tail.length);
  combined.set(head, 0);
  combined.set(sizeBytes, head.length);
  combined.set(tail, head.length + sizeBytes.length);

  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', combined);
      return Array.from(new Uint8Array(digest))
        .slice(0, 16)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to deterministic FNV-1a fallback
    }
  }

  return `${fnv1aHex(head)}-${fnv1aHex(tail)}-${file.size.toString(16)}`;
}
