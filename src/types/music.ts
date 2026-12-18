export type SourceType = 'local' | 'audius' | 'itunes_preview' | 'youtube' | 'archive';

export interface Track {
  id: string;
  sourceType: SourceType;
  sourceId: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  year?: number;
  durationSec: number;
  streamUrl?: string;
  artworkUrl?: string;
  dominantColor?: string;
  bitrateKbps?: number;
  fileFormat?: string;
  contentHash?: string;
  isOfflineReady: boolean;
  isLiked: boolean;
  playCount: number;
  dateAdded: number;
  lastPlayedAt?: number;
}

export interface AudioBlobRecord {
  trackId: string;
  audioData: Blob;
  mimeType: string;
  byteSize: number;
  savedAt: number;
}

export interface ArtworkBlobRecord {
  trackId: string;
  imageData: Blob;
  dominantColor: string;
  byteSize: number;
}

export type PlaylistCoverMode = 'mosaic' | 'custom' | 'gradient';

export interface Playlist {
  id: string;
  name: string;
  description: string;
  coverMode: PlaylistCoverMode;
  customCoverKey?: string;
  gradient?: string;
  trackIds: string[];
  isPinned: boolean;
  isSmart: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface LyricsCacheEntry {
  signatureKey: string;
  trackId: string;
  syncedLrc: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
  fetchedAt: number;
}

export interface ListeningEvent {
  eventId?: number;
  trackId: string;
  startedAt: number;
  listenedSec: number;
  completed: boolean;
  sourceType: SourceType;
}

export interface ChartCacheEntry {
  cacheKey: string;
  source: 'audius' | 'itunes' | 'archive';
  payloadItems: unknown[];
  fetchedAt: number;
  expiresAt: number;
}

export interface SyncTombstone {
  key: string;
  entityType: 'track' | 'playlist' | 'eq_preset';
  entityId: string;
  deletedAt: number;
}
