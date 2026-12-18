import { getAudiusTrending, searchAudiusTracks } from '../services/audiusService';
import { getConverterApiBaseUrl, searchYouTubeViaConverter } from '../services/converterService';
import { searchYouTubeWithKey } from '../services/youtubeService';
import { useLibraryStore } from '../stores/useLibraryStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Track } from '../types/music';
import { normalizeSongText, scoreTrackSimilarity } from './trackMatching';

const GENERIC_ARTISTS = new Set([
  '',
  'youtube',
  'youtube search',
  'unknown',
  'unknown artist',
  'various artists',
]);

const GENERIC_GENRES = new Set([
  '',
  'unknown',
  'youtube',
  'single',
  'local',
  'audius',
  'charts',
  'itunes',
]);

function extractCleanArtist(artist?: string): string {
  if (!artist) return '';
  const cleaned = artist
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\b(official|vevo)\b/gi, '')
    .replace(/[•|].*$/, '')
    .trim();
  return GENERIC_ARTISTS.has(cleaned.toLowerCase()) ? '' : cleaned;
}

function extractValidGenre(genre?: string): string {
  if (!genre) return '';
  const trimmed = genre.trim();
  return GENERIC_GENRES.has(trimmed.toLowerCase()) ? '' : trimmed;
}

/**
 * Interleaves genre-matched Audius tracks every 3-4 songs for Smart Shuffle.
 */
export function interleaveSmartRecommendations(
  baseQueueIds: string[],
  recommendedIds: string[],
  interval = 3
): string[] {
  if (recommendedIds.length === 0) return baseQueueIds;
  const result: string[] = [];
  let recIdx = 0;

  for (let i = 0; i < baseQueueIds.length; i++) {
    result.push(baseQueueIds[i]);
    if ((i + 1) % interval === 0 && recIdx < recommendedIds.length) {
      result.push(recommendedIds[recIdx++]);
    }
  }

  while (recIdx < recommendedIds.length) {
    result.push(recommendedIds[recIdx++]);
  }
  return result;
}

/**
 * Pure helper that ranks and deduplicates candidate tracks by artist/genre/source vibe
 * matching `seedTrack`, filtering out excluded IDs and duplicate titles.
 */
export function selectSameVibeCandidates(
  seedTrack: Track,
  candidates: Track[],
  excludeIds: Set<string>,
  maxCount = 5
): Track[] {
  const seedTitleNorm = normalizeSongText(seedTrack.title);
  const seedArtistNorm = normalizeSongText(extractCleanArtist(seedTrack.artist));
  const seedGenre = extractValidGenre(seedTrack.genre).toLowerCase();

  const seenTitleNorms = new Set<string>(seedTitleNorm ? [seedTitleNorm] : []);
  const seenIds = new Set<string>(excludeIds);
  seenIds.add(seedTrack.id);

  const scored: Array<{ track: Track; score: number }> = [];

  for (const candidate of candidates) {
    if (seenIds.has(candidate.id)) continue;
    if (candidate.sourceType === 'itunes_preview' && !candidate.isOfflineReady) continue;

    const candTitleNorm = normalizeSongText(candidate.title);
    if (!candTitleNorm || seenTitleNorms.has(candTitleNorm)) continue;
    if (scoreTrackSimilarity(seedTrack, candidate) >= 0.68) continue;

    let score = 0;
    const candArtistNorm = normalizeSongText(extractCleanArtist(candidate.artist));
    if (
      seedArtistNorm &&
      candArtistNorm &&
      (candArtistNorm.includes(seedArtistNorm) || seedArtistNorm.includes(candArtistNorm))
    ) {
      score += 6;
    }

    const candGenre = extractValidGenre(candidate.genre).toLowerCase();
    if (seedGenre && candGenre && candGenre === seedGenre) {
      score += 4;
    }

    if (candidate.sourceType === seedTrack.sourceType) {
      score += 3;
    }
    if (candidate.isOfflineReady) score += 2;
    if (candidate.isLiked) score += 1;

    scored.push({ track: candidate, score });
  }

  scored.sort((a, b) => b.score - a.score);

  const picked: Track[] = [];
  for (const entry of scored) {
    if (picked.length >= maxCount) break;
    const normTitle = normalizeSongText(entry.track.title);
    if (seenTitleNorms.has(normTitle)) continue;
    seenTitleNorms.add(normTitle);
    picked.push(entry.track);
  }

  return picked;
}

export async function fetchSmartShuffleRecommendations(
  seedTracks: Track[],
  excludeIds: Set<string>,
  maxCount = 5
): Promise<Track[]> {
  const genres = seedTracks
    .map((t) => extractValidGenre(t.genre))
    .filter(Boolean);
  const primaryGenre = genres[0] ?? '';

  let candidates: Track[] = [];
  try {
    const trending = await getAudiusTrending(primaryGenre, 'week');
    candidates = trending.tracks;
  } catch {
    candidates = [];
  }

  if (candidates.length === 0 && seedTracks[0]) {
    try {
      candidates = await searchAudiusTracks(
        extractCleanArtist(seedTracks[0].artist) || seedTracks[0].title,
        10
      );
    } catch {
      candidates = [];
    }
  }

  const fresh = candidates
    .filter((t) => !excludeIds.has(t.id))
    .slice(0, maxCount);

  if (fresh.length > 0) {
    await useLibraryStore.getState().upsertTracks(fresh);
  }
  return fresh;
}

/**
 * Fetches full-length tracks matching the artist, genre, or vibe of the currently playing
 * track across your library, YouTube (when configured), and Audius.
 */
export async function fetchSameVibeRecommendations(
  seedTrack: Track,
  excludeIds: Set<string>,
  maxCount = 5
): Promise<Track[]> {
  const libraryTracks = Object.values(useLibraryStore.getState().tracksById);
  const localMatches = selectSameVibeCandidates(seedTrack, libraryTracks, excludeIds, maxCount)
    .filter((t) => {
      const aNorm = normalizeSongText(extractCleanArtist(t.artist));
      const seedANorm = normalizeSongText(extractCleanArtist(seedTrack.artist));
      const g = extractValidGenre(t.genre).toLowerCase();
      const seedG = extractValidGenre(seedTrack.genre).toLowerCase();
      return Boolean((seedANorm && aNorm && aNorm.includes(seedANorm)) || (seedG && g === seedG));
    })
    .slice(0, 2);

  const cleanArtist = extractCleanArtist(seedTrack.artist);
  const validGenre = extractValidGenre(seedTrack.genre);
  const cleanTitle = normalizeSongText(seedTrack.title);
  const titleSeed = cleanTitle.split(' ').slice(0, 3).join(' ');

  const vibeQuery = cleanArtist
    ? `${cleanArtist} songs`
    : validGenre
      ? `${validGenre} ${titleSeed}`.trim()
      : `${titleSeed} songs`.trim();

  const remoteCandidates: Track[] = [];
  const settings = useSettingsStore.getState().settings;
  const ytKey = settings.youtubeApiKey.trim();
  const hasConverter = getConverterApiBaseUrl() !== null;

  if ((seedTrack.sourceType === 'youtube' || ytKey || hasConverter) && vibeQuery) {
    try {
      const ytTracks = ytKey
        ? await searchYouTubeWithKey(vibeQuery, ytKey, 10)
        : hasConverter
          ? await searchYouTubeViaConverter(vibeQuery, 10)
          : [];
      remoteCandidates.push(...ytTracks);
    } catch {
      // Fallback seamlessly to Audius below
    }
  }

  const audiusQuery = cleanArtist || validGenre || titleSeed;
  if (remoteCandidates.length < maxCount && audiusQuery) {
    try {
      const audiusSearch = await searchAudiusTracks(audiusQuery, 10);
      remoteCandidates.push(...audiusSearch);
    } catch {
      // Ignore network issues
    }
  }

  if (remoteCandidates.length < maxCount) {
    try {
      const trending = await getAudiusTrending(validGenre, 'week');
      remoteCandidates.push(...trending.tracks);
    } catch {
      // Ignore offline mode
    }
  }

  const combinedExclude = new Set<string>([...excludeIds, ...localMatches.map((t) => t.id)]);
  const remoteMatches = selectSameVibeCandidates(
    seedTrack,
    remoteCandidates,
    combinedExclude,
    Math.max(0, maxCount - localMatches.length)
  );

  if (remoteMatches.length > 0) {
    await useLibraryStore.getState().upsertTracks(remoteMatches);
  }

  return [...localMatches, ...remoteMatches].slice(0, maxCount);
}
