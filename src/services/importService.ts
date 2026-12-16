import { db } from '../db/database';
import { repos } from '../db/repositories';
import { requestPersistentStorage } from '../db/storageQuota';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { ArtworkBlobRecord, AudioBlobRecord, Track } from '../types/music';
import { isSupportedAudioFile } from '../utils/fileHash';
import { normalizeSongText } from '../utils/trackMatching';
import type { WorkerParseResponse } from '../workers/metadataWorker';
import { parseSingleAudioFile, type ParsedAudioResult } from './parseAudioMetadata';

export interface ImportProgress {
  active: boolean;
  processed: number;
  total: number;
  imported: number;
  skippedDuplicates: number;
  failed: number;
  currentFile: string;
}

export interface ImportSummary {
  total: number;
  imported: number;
  relinked: number;
  skippedDuplicates: number;
  failed: number;
  importedTrackIds: string[];
}

const BATCH_SIZE = 25;

function createWorkerClient(): {
  parse: (file: File) => Promise<ParsedAudioResult>;
  dispose: () => void;
} {
  if (typeof Worker === 'undefined') {
    return {
      parse: (file) => parseSingleAudioFile(file),
      dispose: () => undefined,
    };
  }

  let worker: Worker | null = null;
  let nextId = 1;
  const pending = new Map<
    number,
    { resolve: (res: ParsedAudioResult) => void; reject: (err: Error) => void }
  >();

  try {
    worker = new Worker(new URL('../workers/metadataWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (evt: MessageEvent<WorkerParseResponse>) => {
      const msg = evt.data;
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      if (msg.ok && msg.result) {
        entry.resolve(msg.result);
      } else {
        entry.reject(new Error(msg.error || 'Worker parse error'));
      }
    };

    worker.onerror = () => {
      for (const entry of pending.values()) {
        entry.reject(new Error('Metadata worker crashed'));
      }
      pending.clear();
    };
  } catch {
    worker = null;
  }

  return {
    parse: (file) => {
      if (!worker) return parseSingleAudioFile(file);
      return new Promise<ParsedAudioResult>((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve, reject });
        worker!.postMessage({ id, file });
      }).catch(() => parseSingleAudioFile(file));
    },
    dispose: () => {
      worker?.terminate();
      pending.clear();
    },
  };
}

export async function importAudioFiles(
  inputFiles: FileList | File[],
  onProgress?: (progress: ImportProgress) => void
): Promise<ImportSummary> {
  const candidates = Array.from(inputFiles).filter(isSupportedAudioFile);
  const total = candidates.length;

  if (total === 0) {
    return {
      total: 0,
      imported: 0,
      relinked: 0,
      skippedDuplicates: 0,
      failed: 0,
      importedTrackIds: [],
    };
  }

  const existingTracks = await repos.tracks.getAll();
  const existingAudioKeys = new Set(await db.audio_blobs.toCollection().primaryKeys());

  // Only skip hashes whose audio blob is actually stored offline
  const knownHashes = new Set<string>(
    existingTracks
      .filter((t) => Boolean(t.contentHash) && t.isOfflineReady && existingAudioKeys.has(t.id))
      .map((t) => t.contentHash!)
  );

  // Restored local tracks from backup awaiting audio-blob relink
  const relinkByHash = new Map<string, Track>();
  const relinkByMeta = new Map<string, Track>();
  for (const t of existingTracks) {
    if (t.sourceType === 'local' && (!t.isOfflineReady || !existingAudioKeys.has(t.id))) {
      if (t.contentHash) relinkByHash.set(t.contentHash, t);
      const metaKey = `${normalizeSongText(t.title)}|${normalizeSongText(t.artist)}`;
      if (metaKey !== '|') relinkByMeta.set(metaKey, t);
    }
  }

  const workerClient = createWorkerClient();
  let processed = 0;
  let imported = 0;
  let relinked = 0;
  let skippedDuplicates = 0;
  let failed = 0;
  const importedTrackIds: string[] = [];

  try {
    for (let start = 0; start < total; start += BATCH_SIZE) {
      const batch = candidates.slice(start, start + BATCH_SIZE);
      const tracksToWrite: Track[] = [];
      const audioToWrite: AudioBlobRecord[] = [];
      const artworkToWrite: ArtworkBlobRecord[] = [];

      for (const file of batch) {
        onProgress?.({
          active: true,
          processed,
          total,
          imported,
          skippedDuplicates,
          failed,
          currentFile: file.name,
        });

        try {
          const parsed = await workerClient.parse(file);
          if (knownHashes.has(parsed.contentHash)) {
            skippedDuplicates++;
            processed++;
            continue;
          }

          knownHashes.add(parsed.contentHash);
          const now = Date.now();
          const parsedMetaKey = `${normalizeSongText(parsed.title)}|${normalizeSongText(parsed.artist)}`;
          const relinkTarget =
            relinkByHash.get(parsed.contentHash) ?? relinkByMeta.get(parsedMetaKey);

          const trackId = relinkTarget?.id ?? `local:${parsed.contentHash}`;
          if (relinkTarget) {
            relinked++;
            relinkByHash.delete(parsed.contentHash);
            relinkByMeta.delete(parsedMetaKey);
          } else {
            imported++;
          }

          tracksToWrite.push({
            id: trackId,
            sourceType: 'local',
            sourceId: parsed.contentHash,
            title: relinkTarget?.title || parsed.title,
            artist: relinkTarget?.artist || parsed.artist,
            album: relinkTarget?.album || parsed.album,
            genre: relinkTarget?.genre || parsed.genre,
            year: relinkTarget?.year ?? parsed.year,
            durationSec: parsed.durationSec || relinkTarget?.durationSec || 0,
            dominantColor: parsed.artwork?.dominantColor ?? relinkTarget?.dominantColor,
            bitrateKbps: parsed.bitrateKbps ?? relinkTarget?.bitrateKbps,
            fileFormat: parsed.fileFormat,
            contentHash: parsed.contentHash,
            isOfflineReady: true,
            isLiked: relinkTarget?.isLiked ?? false,
            playCount: relinkTarget?.playCount ?? 0,
            dateAdded: relinkTarget?.dateAdded ?? now,
            lastPlayedAt: relinkTarget?.lastPlayedAt,
          });

          audioToWrite.push({
            trackId,
            audioData: file,
            mimeType: parsed.mimeType,
            byteSize: file.size,
            savedAt: now,
          });

          if (parsed.artwork) {
            artworkToWrite.push({
              trackId,
              imageData: parsed.artwork.imageData,
              dominantColor: parsed.artwork.dominantColor,
              byteSize: parsed.artwork.byteSize,
            });
          }

          importedTrackIds.push(trackId);
        } catch {
          failed++;
        }
        processed++;
      }

      if (tracksToWrite.length > 0) {
        await db.transaction(
          'rw',
          [db.tracks, db.audio_blobs, db.artwork_blobs],
          async () => {
            await db.tracks.bulkPut(tracksToWrite);
            await db.audio_blobs.bulkPut(audioToWrite);
            if (artworkToWrite.length > 0) {
              await db.artwork_blobs.bulkPut(artworkToWrite);
            }
          }
        );
        await useLibraryStore.getState().upsertTracks(tracksToWrite);
      }

      onProgress?.({
        active: true,
        processed,
        total,
        imported,
        skippedDuplicates,
        failed,
        currentFile: '',
      });
    }
  } finally {
    workerClient.dispose();
  }

  if (imported > 0 || relinked > 0) {
    await requestPersistentStorage().then(() => useSettingsStore.getState().refreshQuota());
  } else {
    await useSettingsStore.getState().refreshQuota();
  }

  onProgress?.({
    active: false,
    processed,
    total,
    imported,
    skippedDuplicates,
    failed,
    currentFile: '',
  });

  return {
    total,
    imported,
    relinked,
    skippedDuplicates,
    failed,
    importedTrackIds,
  };
}
