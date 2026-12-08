const DEFAULT_DOMINANT_COLOR = '#1db954';

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function sampleDominantHex(data: Uint8ClampedArray): string {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    // Prefer colorful mid-bright pixels over near-black or near-white backgrounds
    if (max < 32 || min > 235) continue;
    const weight = max - min > 25 ? 2 : 1;
    rSum += r * weight;
    gSum += g * weight;
    bSum += b * weight;
    count += weight;
  }

  if (count === 0) return DEFAULT_DOMINANT_COLOR;
  return rgbToHex(rSum / count, gSum / count, bSum / count);
}

export interface ProcessedArtwork {
  imageData: Blob;
  dominantColor: string;
  byteSize: number;
}

/**
 * Downscales embedded cover art to <=512px WebP/JPEG and extracts dominant color.
 * Runs safely in both Web Workers (OffscreenCanvas) and Main Thread (Canvas fallback).
 */
export async function processEmbeddedArtwork(
  bytes: Uint8Array,
  mimeType: string
): Promise<ProcessedArtwork | null> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const rawBlob = new Blob([copy.buffer], { type: mimeType || 'image/jpeg' });

  if (typeof createImageBitmap !== 'function') {
    return {
      imageData: rawBlob,
      dominantColor: DEFAULT_DOMINANT_COLOR,
      byteSize: rawBlob.size,
    };
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(rawBlob);
    const maxDim = 512;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    let resizedBlob: Blob = rawBlob;
    let dominantColor = DEFAULT_DOMINANT_COLOR;

    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, width, height);
        resizedBlob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 });
      }

      const sampleCanvas = new OffscreenCanvas(16, 16);
      const sampleCtx = sampleCanvas.getContext('2d');
      if (sampleCtx) {
        sampleCtx.drawImage(bitmap, 0, 0, 16, 16);
        const imgData = sampleCtx.getImageData(0, 0, 16, 16);
        dominantColor = sampleDominantHex(imgData.data);
      }
    } else if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, width, height);
        resizedBlob = await new Promise<Blob>((resolve) => {
          canvas.toBlob((b) => resolve(b ?? rawBlob), 'image/webp', 0.82);
        });
      }

      const sampleCanvas = document.createElement('canvas');
      sampleCanvas.width = 16;
      sampleCanvas.height = 16;
      const sampleCtx = sampleCanvas.getContext('2d');
      if (sampleCtx) {
        sampleCtx.drawImage(bitmap, 0, 0, 16, 16);
        dominantColor = sampleDominantHex(sampleCtx.getImageData(0, 0, 16, 16).data);
      }
    }

    return {
      imageData: resizedBlob,
      dominantColor,
      byteSize: resizedBlob.size,
    };
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}

export async function processArtworkFile(file: File): Promise<ProcessedArtwork | null> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return processEmbeddedArtwork(bytes, file.type || 'image/jpeg');
}
