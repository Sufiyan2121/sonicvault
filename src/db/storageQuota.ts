import type { StorageQuotaInfo } from '../types/settings';
import { db, type SonicVaultDB } from './database';

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    const already = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getStorageQuotaEstimate(
  database: SonicVaultDB = db
): Promise<StorageQuotaInfo> {
  const supported = typeof navigator !== 'undefined' && Boolean(navigator.storage?.estimate);
  let usageBytes = 0;
  let quotaBytes = 0;
  let isPersisted = false;

  if (supported) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    } catch {
      // ignore unsupported browser estimate failures
    }
    try {
      if (navigator.storage.persisted) {
        isPersisted = await navigator.storage.persisted();
      }
    } catch {
      // ignore
    }
  }

  let audioBytes = 0;
  let artworkBytes = 0;

  await database.audio_blobs.each((row) => {
    audioBytes += row.byteSize;
  });
  await database.artwork_blobs.each((row) => {
    artworkBytes += row.byteSize;
  });

  return {
    usageBytes,
    quotaBytes,
    audioBytes,
    artworkBytes,
    isPersisted,
    supported,
  };
}

export async function cleanOrphanBlobs(database: SonicVaultDB = db): Promise<number> {
  const trackKeys = new Set(await database.tracks.toCollection().primaryKeys());
  let removedCount = 0;

  const audioKeys = await database.audio_blobs.toCollection().primaryKeys();
  const orphanAudio = audioKeys.filter((k) => !trackKeys.has(k));
  if (orphanAudio.length > 0) {
    await database.audio_blobs.bulkDelete(orphanAudio);
    removedCount += orphanAudio.length;
  }

  const artKeys = await database.artwork_blobs.toCollection().primaryKeys();
  const orphanArt = artKeys.filter((k) => !trackKeys.has(k));
  if (orphanArt.length > 0) {
    await database.artwork_blobs.bulkDelete(orphanArt);
    removedCount += orphanArt.length;
  }

  return removedCount;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}
