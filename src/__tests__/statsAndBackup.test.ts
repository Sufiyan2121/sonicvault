import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/database';
import { hydrateApp, resetHydrateForTests } from '../db/hydrateApp';
import { repos } from '../db/repositories';
import { exportSonicVaultBackup, importSonicVaultBackup } from '../services/backupService';
import { importAudioFiles } from '../services/importService';
import {
  buildWrappedReport,
  computeListeningStats,
  computeStreakDays,
} from '../services/statsService';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { ListeningEvent, Track } from '../types/music';

function makeLocalFile(content: string, name: string): File {
  return new File([content], name, { type: 'audio/mpeg' });
}

describe('Phase 7: Mini Wrapped Stats & JSON Backup/Relinking', () => {
  beforeEach(async () => {
    resetHydrateForTests();
    await db.delete();
    await db.open();
    await hydrateApp();
  });

  it('computes timeframes, daily streaks, top tracks, top artists, and source mix accurately', () => {
    const dayMs = 24 * 60 * 60 * 1000;
    const now = new Date('2026-12-16T15:00:00Z').getTime();

    const tracksById: Record<string, Track> = {
      t1: {
        id: 't1',
        sourceType: 'local',
        sourceId: 'h1',
        title: 'Midnight Drift',
        artist: 'Neon Echo',
        album: 'Vault',
        genre: 'Synthwave',
        durationSec: 210,
        isOfflineReady: true,
        isLiked: true,
        playCount: 3,
        dateAdded: now - 10 * dayMs,
      },
      t2: {
        id: 't2',
        sourceType: 'audius',
        sourceId: 'a2',
        title: 'Skyline Pulse',
        artist: 'Luna',
        album: 'Audius',
        genre: 'Electronic',
        durationSec: 180,
        isOfflineReady: false,
        isLiked: false,
        playCount: 1,
        dateAdded: now - 20 * dayMs,
      },
    };

    const events: ListeningEvent[] = [
      { trackId: 't1', startedAt: now - 1 * 60 * 60 * 1000, listenedSec: 200, completed: true, sourceType: 'local' },
      { trackId: 't1', startedAt: now - dayMs, listenedSec: 150, completed: true, sourceType: 'local' },
      { trackId: 't2', startedAt: now - 12 * dayMs, listenedSec: 180, completed: true, sourceType: 'audius' },
    ];

    expect(computeStreakDays(events, now)).toBe(2);

    const sevenDays = computeListeningStats(events, tracksById, '7d', now);
    expect(sevenDays.totalListenedSec).toBe(350);
    expect(sevenDays.totalPlays).toBe(2);
    expect(sevenDays.topTracks[0].track.id).toBe('t1');
    expect(sevenDays.topArtists[0].artist).toBe('Neon Echo');
    expect(sevenDays.sourceMix[0].percentage).toBe(100);

    const thirtyDays = computeListeningStats(events, tracksById, '30d', now);
    expect(thirtyDays.totalListenedSec).toBe(530);
    expect(thirtyDays.totalPlays).toBe(3);
    expect(thirtyDays.sourceMix).toHaveLength(2);
  });

  it('masks API keys by default on backup export and relinks restored local tracks on re-import', async () => {
    await useSettingsStore.getState().updateSettings({ youtubeApiKey: 'AIzaSecretTest123' });

    const originalFile = makeLocalFile('audio-bytes-unique-alpha', 'Daft Punk - Voyager.mp3');
    const firstImport = await importAudioFiles([originalFile]);
    expect(firstImport.imported).toBe(1);
    const localId = firstImport.importedTrackIds[0];

    await useLibraryStore.getState().toggleLikeTrack(localId);
    const pl = await useLibraryStore.getState().createPlaylist('Roadtrip', 'Late night');
    await useLibraryStore.getState().addTrackToPlaylist(pl.id, localId);
    await repos.history.add({
      trackId: localId,
      startedAt: Date.now() - 1000,
      listenedSec: 95,
      completed: true,
      sourceType: 'local',
    });

    const maskedBackup = await exportSonicVaultBackup();
    expect(maskedBackup.settings.youtubeApiKey).toBe('');
    expect(maskedBackup.tracks.some((t) => t.id === localId && t.isLiked)).toBe(true);
    expect(maskedBackup.playlists.some((p) => p.name === 'Roadtrip')).toBe(true);

    const unmaskedBackup = await exportSonicVaultBackup({ includeApiKeys: true });
    expect(unmaskedBackup.settings.youtubeApiKey).toBe('AIzaSecretTest123');

    // Simulate clean device reset before restoring JSON
    await db.delete();
    await db.open();
    resetHydrateForTests();
    await hydrateApp();

    const restoredSummary = await importSonicVaultBackup(JSON.stringify(maskedBackup), 'replace');
    expect(restoredSummary.tracksAwaitingRelink).toBe(1);
    expect(restoredSummary.playlistsRestored).toBeGreaterThanOrEqual(5);

    const restoredTrackBeforeRelink = useLibraryStore.getState().tracksById[localId];
    expect(restoredTrackBeforeRelink?.isLiked).toBe(true);
    expect(restoredTrackBeforeRelink?.isOfflineReady).toBe(false);

    // Re-import the matching local audio file -> should relink seamlessly instead of skipping
    const relinkImport = await importAudioFiles([
      makeLocalFile('audio-bytes-unique-alpha', 'Daft Punk - Voyager.mp3'),
    ]);
    expect(relinkImport.relinked).toBe(1);
    expect(relinkImport.skippedDuplicates).toBe(0);

    const relinkedTrack = useLibraryStore.getState().tracksById[localId];
    expect(relinkedTrack?.isOfflineReady).toBe(true);
    expect(relinkedTrack?.isLiked).toBe(true);

    const audioBlob = await repos.blobs.getAudio(localId);
    expect(audioBlob).toBeDefined();
  });

  it('rejects malformed backup payloads safely', async () => {
    await expect(importSonicVaultBackup('{"app":"Other","version":2}', 'merge')).rejects.toThrow(
      /Unsupported backup/
    );
  });

  it('resets offline YouTube MP3 tracks without local audio blobs back to streaming mode on restore', async () => {
    await useLibraryStore.getState().upsertTracks([
      {
        id: 'yt:Pd1yGW_g2T8',
        sourceType: 'youtube',
        sourceId: 'Pd1yGW_g2T8',
        title: 'Ashke',
        artist: 'Karan Aujla',
        album: 'YouTube MP3',
        genre: 'YouTube',
        durationSec: 184,
        fileFormat: 'MP3',
        bitrateKbps: 192,
        isOfflineReady: true,
        isLiked: true,
        playCount: 2,
        dateAdded: Date.now(),
      },
    ]);

    const backup = await exportSonicVaultBackup();
    await db.delete();
    await db.open();
    resetHydrateForTests();
    await hydrateApp();

    await importSonicVaultBackup(JSON.stringify(backup), 'replace');
    const restoredYt = useLibraryStore.getState().tracksById['yt:Pd1yGW_g2T8'];
    expect(restoredYt?.isOfflineReady).toBe(false);
    expect(restoredYt?.fileFormat).toBe('YT');
    expect(restoredYt?.isLiked).toBe(true);
  });

  it('builds Spotify-Wrapped story reports with aura, fan tier, soundtown, and playCount fallback', () => {
    const now = new Date('2026-12-18T23:15:00').getTime();
    const tracksById: Record<string, Track> = {
      'yt:ashke': {
        id: 'yt:ashke',
        sourceType: 'youtube',
        sourceId: 'ashke',
        title: 'Ashke',
        artist: 'Karan Aujla',
        album: 'Single',
        genre: 'Punjabi Pop',
        durationSec: 210,
        isOfflineReady: false,
        isLiked: true,
        playCount: 6,
        dateAdded: now - 10000,
      },
      'yt:softly': {
        id: 'yt:softly',
        sourceType: 'youtube',
        sourceId: 'softly',
        title: 'Softly',
        artist: 'Karan Aujla',
        album: 'Single',
        genre: 'Punjabi Pop',
        durationSec: 180,
        isOfflineReady: false,
        isLiked: false,
        playCount: 2,
        dateAdded: now - 9000,
      },
    };

    const lateNightEvents: ListeningEvent[] = [
      {
        trackId: 'yt:ashke',
        startedAt: now - 200_000,
        listenedSec: 420,
        completed: true,
        sourceType: 'youtube',
      },
      {
        trackId: 'yt:softly',
        startedAt: now - 100_000,
        listenedSec: 180,
        completed: true,
        sourceType: 'youtube',
      },
    ];

    const wrapped = buildWrappedReport(lateNightEvents, tracksById, 'all', now);
    expect(wrapped.hasData).toBe(true);
    expect(wrapped.yearLabel).toBe('2026');
    expect(wrapped.topTrack?.track.id).toBe('yt:ashke');
    expect(wrapped.topArtist?.artist).toBe('Karan Aujla');
    expect(wrapped.topArtistFanTier).toBe('Top 0.5% Superfan');
    expect(wrapped.topGenre).toBe('Punjabi Pop');
    expect(wrapped.aura.title).toBe('Midnight Nocturne');
    expect(wrapped.soundTown).toBe('Chandigarh Afterhours');

    // Synced track playCount fallback works even before detailed history arrives
    const fallbackWrapped = buildWrappedReport([], tracksById, 'all', now);
    expect(fallbackWrapped.hasData).toBe(true);
    expect(fallbackWrapped.topTrack?.track.id).toBe('yt:ashke');
    expect(fallbackWrapped.totalMinutes).toBeGreaterThan(0);
  });
});
