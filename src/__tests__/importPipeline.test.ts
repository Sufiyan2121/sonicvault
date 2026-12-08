import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { repos } from '../db/repositories';
import { importAudioFiles } from '../services/importService';
import { useLibraryStore } from '../stores/useLibraryStore';
import {
  computeFileFingerprint,
  isSupportedAudioFile,
  parseFilenameFallback,
} from '../utils/fileHash';
import { formatDuration } from '../utils/formatTime';

describe('Phase 3: Local Vault Import, Metadata & Deduplication', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  it('parses filename fallback tags and filters supported audio files', () => {
    expect(parseFilenameFallback('01 - Daft Punk - Around The World.mp3')).toEqual({
      artist: 'Daft Punk',
      title: 'Around The World',
    });
    expect(parseFilenameFallback('04. Midnight City.flac')).toEqual({
      artist: 'Unknown Artist',
      title: 'Midnight City',
    });

    const mp3 = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    const flac = new File(['abc'], 'lossless.flac', { type: '' });
    const txt = new File(['abc'], 'readme.txt', { type: 'text/plain' });

    expect(isSupportedAudioFile(mp3)).toBe(true);
    expect(isSupportedAudioFile(flac)).toBe(true);
    expect(isSupportedAudioFile(txt)).toBe(false);
    expect(formatDuration(185)).toBe('3:05');
    expect(formatDuration(3665)).toBe('1:01:05');
  });

  it('computes deterministic file fingerprints and deduplicates re-imports', async () => {
    const f1 = new File(['audio-bytes-track-one'], '01 - Artist A - Song One.mp3', {
      type: 'audio/mpeg',
    });
    const f1Clone = new File(['audio-bytes-track-one'], '01 - Artist A - Song One.mp3', {
      type: 'audio/mpeg',
    });
    const f2 = new File(['audio-bytes-track-two-different'], 'Track Two.flac', {
      type: 'audio/flac',
    });
    const ignored = new File(['notes'], 'cover.jpg', { type: 'image/jpeg' });

    expect(await computeFileFingerprint(f1)).toBe(await computeFileFingerprint(f1Clone));
    expect(await computeFileFingerprint(f1)).not.toBe(await computeFileFingerprint(f2));

    const progressUpdates: number[] = [];
    const firstRun = await importAudioFiles([f1, f2, ignored], (p) => {
      progressUpdates.push(p.processed);
    });

    expect(firstRun.total).toBe(2);
    expect(firstRun.imported).toBe(2);
    expect(firstRun.skippedDuplicates).toBe(0);
    expect(firstRun.failed).toBe(0);
    expect(progressUpdates.length).toBeGreaterThan(0);

    const tracks = await repos.tracks.getAll();
    expect(tracks).toHaveLength(2);
    expect(useLibraryStore.getState().getPlaylistTrackIds('offline-ready')).toHaveLength(2);

    const storedBlob = await repos.blobs.getAudio(firstRun.importedTrackIds[0]);
    expect(storedBlob?.byteSize).toBeGreaterThan(0);

    // Re-importing the exact same files skips both as duplicates
    const secondRun = await importAudioFiles([f1Clone, f2]);
    expect(secondRun.imported).toBe(0);
    expect(secondRun.skippedDuplicates).toBe(2);
    expect(await repos.tracks.getAll()).toHaveLength(2);
  });
});
