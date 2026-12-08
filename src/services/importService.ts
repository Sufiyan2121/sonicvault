import { db } from '../db/database';
import { repos } from '../db/repositories';
import { requestPersistentStorage } from '../db/storageQuota';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { ArtworkBlobRecord, AudioBlobRecord, Track } from '../types/music';
import { isSupportedAudioFile } from '../utils/fileHash';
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
    return { total: 0, imported: 0, skippedDuplicates: 0, failed: 0, importedTrackIds: [] };
  }

  const existingTracks = await repos.tracks.getAll();
  const knownHashes = new Set<string>(
    existingTracks.map((t) => t.contentHash).filter((h): h is string => Boolean(h))
  );

  const workerClient = createWorkerClient();
  let processed = 0;
  let imported = 0;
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
          const trackId = `local:${parsed.contentHash}`;

          tracksToWrite.push({
            id: trackId,
            sourceType: 'local',
            sourceId: parsed.contentHash,
            title: parsed.title,
            artist: parsed.artist,
            album: parsed.album,
            genre: parsed.genre,
            year: parsed.year,
            durationSec: parsed.durationSec,
            dominantColor: parsed.artwork?.dominantColor,
            bitrateKbps: parsed.bitrateKbps,
            fileFormat: parsed.fileFormat,
            contentHash: parsed.contentHash,
            isOfflineReady: true,
            isLiked: false,
            playCount: 0,
            dateAdded: now,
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
          imported++;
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

  if (imported > 0) {
    void requestPersistentStorage().then(() => useSettingsStore.getState().refreshQuota());
  } else {
    void useSettingsStore.getState().refreshQuota();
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
    skippedDuplicates,
    failed,
    importedTrackIds,
  };
}
