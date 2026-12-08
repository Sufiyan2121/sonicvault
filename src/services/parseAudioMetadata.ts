import { parseBlob, selectCover } from 'music-metadata';
import { processEmbeddedArtwork, type ProcessedArtwork } from '../utils/artworkColor';
import { computeFileFingerprint, getFileExtension, parseFilenameFallback } from '../utils/fileHash';

export interface ParsedAudioResult {
  contentHash: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year?: number;
  durationSec: number;
  bitrateKbps?: number;
  fileFormat: string;
  mimeType: string;
  artwork: ProcessedArtwork | null;
}

export async function parseSingleAudioFile(file: File): Promise<ParsedAudioResult> {
  const [contentHash, fallback] = await Promise.all([
    computeFileFingerprint(file),
    Promise.resolve(parseFilenameFallback(file.name)),
  ]);

  const ext = getFileExtension(file.name).toUpperCase() || 'AUDIO';
  const mimeType = file.type || 'audio/mpeg';

  try {
    const metadata = await parseBlob(file, { duration: true, skipCovers: false });
    const common = metadata.common;
    const format = metadata.format;

    const cover = selectCover(common.picture);
    let artwork: ProcessedArtwork | null = null;
    if (cover) {
      artwork = await processEmbeddedArtwork(cover.data, cover.format);
    }

    const title = common.title?.trim() || fallback.title;
    const artist = common.artist?.trim() || common.albumartist?.trim() || fallback.artist;
    const album = common.album?.trim() || 'Local Vault';
    const genre = common.genre?.[0]?.trim() || 'Unknown';
    const year = typeof common.year === 'number' ? common.year : undefined;
    const durationSec = typeof format.duration === 'number' && Number.isFinite(format.duration)
      ? Math.max(0, Math.round(format.duration))
      : 0;
    const bitrateKbps =
      typeof format.bitrate === 'number' && format.bitrate > 0
        ? Math.round(format.bitrate / 1000)
        : undefined;
    const fileFormat = format.container?.toUpperCase() || ext;

    return {
      contentHash,
      title,
      artist,
      album,
      genre,
      year,
      durationSec,
      bitrateKbps,
      fileFormat,
      mimeType,
      artwork,
    };
  } catch {
    return {
      contentHash,
      title: fallback.title,
      artist: fallback.artist,
      album: 'Local Vault',
      genre: 'Unknown',
      durationSec: 0,
      fileFormat: ext,
      mimeType,
      artwork: null,
    };
  }
}
