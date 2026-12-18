import { db } from '../db/database';
import { repos } from '../db/repositories';
import { requestPersistentStorage } from '../db/storageQuota';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import { useToastStore } from '../stores/useToastStore';
import type { Track } from '../types/music';
import { invalidateCachedArtworkUrl, normalizeArtworkUrl } from '../utils/artworkCache';
import { processEmbeddedArtwork } from '../utils/artworkColor';

/**
 * Downloads a CORS-accessible remote stream (Audius or Internet Archive CC)
 * directly into IndexedDB audio_blobs & artwork_blobs for Airplane Mode playback.
 */
export async function downloadTrackForOffline(track: Track): Promise<boolean> {
  if (!track.streamUrl) return false;

  try {
    const audioRes = await fetch(track.streamUrl);
    if (!audioRes.ok) {
      throw new Error(`HTTP ${audioRes.status}`);
    }
    const audioBlob = await audioRes.blob();
    const mimeType = audioBlob.type || 'audio/mpeg';
    const now = Date.now();

    let dominantColor = track.dominantColor;
    const remoteArtUrl = normalizeArtworkUrl(track.artworkUrl);
    if (remoteArtUrl) {
      try {
        const artRes = await fetch(remoteArtUrl);
        if (artRes.ok) {
          const artBuf = new Uint8Array(await artRes.arrayBuffer());
          const processed = await processEmbeddedArtwork(
            artBuf,
            artRes.headers.get('content-type') || 'image/jpeg'
          );
          if (processed) {
            await repos.blobs.putArtwork({
              trackId: track.id,
              imageData: processed.imageData,
              dominantColor: processed.dominantColor,
              byteSize: processed.byteSize,
            });
            invalidateCachedArtworkUrl(track.id);
            dominantColor = processed.dominantColor;
          }
        }
      } catch {
        // Artwork offline caching is optional
      }
    }

    const updatedTrack: Track = {
      ...track,
      dominantColor,
      isOfflineReady: true,
      dateAdded: track.dateAdded || now,
    };

    await db.transaction('rw', [db.tracks, db.audio_blobs], async () => {
      await db.tracks.put(updatedTrack);
      await db.audio_blobs.put({
        trackId: track.id,
        audioData: audioBlob,
        mimeType,
        byteSize: audioBlob.size,
        savedAt: now,
      });
    });

    await useLibraryStore.getState().upsertTracks([updatedTrack]);
    void requestPersistentStorage().then(() => useSettingsStore.getState().refreshQuota());
    useToastStore
      .getState()
      .pushToast(
        `Saved "${track.title}" for offline playback (${(audioBlob.size / (1024 * 1024)).toFixed(1)} MB)`,
        'success'
      );
    return true;
  } catch {
    useToastStore
      .getState()
      .pushToast(`Could not download "${track.title}" for offline`, 'error');
    return false;
  }
}

export async function removeOfflineTrackCopy(track: Track): Promise<void> {
  await repos.blobs.deleteAudio(track.id);
  const updated: Track = { ...track, isOfflineReady: false };
  await useLibraryStore.getState().upsertTracks([updated]);
  await useSettingsStore.getState().refreshQuota();
  useToastStore.getState().pushToast(`Removed offline copy of "${track.title}"`, 'info');
}
