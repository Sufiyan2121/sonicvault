import { getAudiusTrending, searchAudiusTracks } from '../services/audiusService';
import { searchItunesCatalog } from '../services/chartsService';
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

const LABEL_CHANNEL_RE =
  /\b(t-?series|zee\s*music(\s*company)?|sony\s*music(\s*india)?|yrf|yash\s*raj|tips\s*(official|music)?|saregama|speed\s*records|white\s*hill|desi\s*music\s*factory|times\s*music|universal\s*music|warner\s*music|atlantic\s*records|columbia\s*records|vevo)\b/i;

const JUKEBOX_RE =
  /\b(jukebox|mashup|megamix|non\s*-?\s*stop|full\s+album|all\s+songs|playlist\s+mix|audio\s+jukebox|back\s+to\s+back|slowed\s*(&|and|\+)\s*reverb|lofi\s+mix|1\s+hour)\b/i;

export function isRecordLabelChannel(artist?: string): boolean {
  if (!artist) return false;
  return LABEL_CHANNEL_RE.test(artist);
}

function extractCleanArtist(artist?: string): string {
  if (!artist || isRecordLabelChannel(artist)) return '';
  const cleaned = artist
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\b(official|vevo)\b/gi, '')
    .replace(/[•|&,+].*$/, '')
    .trim();
  return GENERIC_ARTISTS.has(cleaned.toLowerCase()) ? '' : cleaned;
}

function extractValidGenre(genre?: string): string {
  if (!genre) return '';
  const trimmed = genre.trim();
  return GENERIC_GENRES.has(trimmed.toLowerCase()) ? '' : trimmed;
}

function extractTitleLookupSeed(title: string): string {
  const segments = title
    .split('|')
    .map((s) => normalizeSongText(s))
    .filter(Boolean);
  if (segments.length >= 2) {
    return `${segments[0]} ${segments[1]}`.trim();
  }
  return normalizeSongText(title);
}

function isIndividualTrack(track: Track): boolean {
  if (JUKEBOX_RE.test(track.title)) return false;
  if (track.durationSec > 540) return false;
  if (track.durationSec > 0 && track.durationSec < 60 && track.sourceType !== 'itunes_preview') {
    return false;
  }
  return true;
}

/**
 * Interleaves genre-matched tracks every 3-4 songs for Smart Shuffle.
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
 * matching `seedTrack`, filtering out excluded IDs, jukeboxes, and duplicate titles.
 */
export function selectSameVibeCandidates(
  seedTrack: Track,
  candidates: Track[],
  excludeIds: Set<string>,
  maxCount = 5,
  allowPreviews = false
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
    if (!allowPreviews && candidate.sourceType === 'itunes_preview' && !candidate.isOfflineReady) {
      continue;
    }
    if (!isIndividualTrack(candidate)) continue;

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

async function resolveRealIdentityAndIdeas(
  seedTrack: Track
): Promise<{ artist: string; genre: string; ideas: Track[] }> {
  let resolvedArtist = extractCleanArtist(seedTrack.artist);
  let resolvedGenre = extractValidGenre(seedTrack.genre);
  const ideas: Track[] = [];

  const seedLookup = `${extractTitleLookupSeed(seedTrack.title)} ${resolvedArtist}`.trim();
  if (!seedLookup) {
    return { artist: resolvedArtist, genre: resolvedGenre, ideas };
  }

  try {
    const matches = await searchItunesCatalog(seedLookup, 5);
    const bestMatch =
      matches.find((m) => scoreTrackSimilarity(seedTrack, m) >= 0.45) ?? matches[0];
    if (bestMatch) {
      const primaryFromCatalog = extractCleanArtist(bestMatch.artist);
      if (primaryFromCatalog) resolvedArtist = primaryFromCatalog;
      const genreFromCatalog = extractValidGenre(bestMatch.genre);
      if (genreFromCatalog) resolvedGenre = genreFromCatalog;
    }
  } catch {
    // Offline or iTunes unavailable; proceed with existing metadata
  }

  const queries: string[] = [];
  if (resolvedArtist) queries.push(resolvedArtist);
  if (resolvedGenre && resolvedGenre !== resolvedArtist) queries.push(resolvedGenre);

  const batches = await Promise.allSettled(
    queries.map((q) => searchItunesCatalog(q, 10))
  );
  for (const b of batches) {
    if (b.status === 'fulfilled') {
      ideas.push(...b.value);
    }
  }

  return { artist: resolvedArtist, genre: resolvedGenre, ideas };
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

  const pool = candidates.filter((t) => !excludeIds.has(t.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const fresh = pool.slice(0, maxCount);

  if (fresh.length > 0) {
    await useLibraryStore.getState().upsertTracks(fresh);
  }
  return fresh;
}

/**
 * Fetches full-length tracks matching the artist, genre, or vibe of the currently playing
 * track across your library, music catalog metadata + YouTube (when configured), and Audius.
 */
export async function fetchSameVibeRecommendations(
  seedTrack: Track,
  excludeIds: Set<string>,
  maxCount = 5
): Promise<Track[]> {
  const { artist: realArtist, genre: realGenre, ideas: catalogIdeas } =
    await resolveRealIdentityAndIdeas(seedTrack);

  const enrichedSeed: Track = {
    ...seedTrack,
    artist: realArtist || seedTrack.artist,
    genre: realGenre || seedTrack.genre,
  };

  const libraryTracks = Object.values(useLibraryStore.getState().tracksById);
  const localMatches = selectSameVibeCandidates(enrichedSeed, libraryTracks, excludeIds, maxCount)
    .filter((t) => {
      const aNorm = normalizeSongText(extractCleanArtist(t.artist));
      const seedANorm = normalizeSongText(realArtist);
      const g = extractValidGenre(t.genre).toLowerCase();
      const seedG = realGenre.toLowerCase();
      return Boolean((seedANorm && aNorm && aNorm.includes(seedANorm)) || (seedG && g === seedG));
    })
    .slice(0, 2);

  const distinctIdeas = selectSameVibeCandidates(
    enrichedSeed,
    catalogIdeas,
    new Set([...excludeIds, ...localMatches.map((t) => t.id)]),
    maxCount,
    true
  );

  const remoteCandidates: Track[] = [];
  const settings = useSettingsStore.getState().settings;
  const ytKey = settings.youtubeApiKey.trim();
  const hasConverter = getConverterApiBaseUrl() !== null;
  const canSearchYt = Boolean(ytKey) || hasConverter;

  if (canSearchYt && (seedTrack.sourceType === 'youtube' || ytKey || hasConverter)) {
    const searchYt = (q: string, limit: number) =>
      ytKey ? searchYouTubeWithKey(q, ytKey, limit) : searchYouTubeViaConverter(q, limit);

    if (distinctIdeas.length > 0) {
      const resolvedYtBatches = await Promise.allSettled(
        distinctIdeas.slice(0, 4).map(async (idea) => {
          const cleanIdeaTitle = normalizeSongText(idea.title);
          const cleanIdeaArtist = extractCleanArtist(idea.artist);
          const q = `${cleanIdeaTitle} ${cleanIdeaArtist}`.trim();
          const ytHits = await searchYt(q, 3);
          const validHit = ytHits.find((t) => isIndividualTrack(t)) ?? ytHits[0];
          if (!validHit) return null;
          return {
            ...validHit,
            genre: extractValidGenre(idea.genre) || realGenre || validHit.genre,
          };
        })
      );

      for (const res of resolvedYtBatches) {
        if (res.status === 'fulfilled' && res.value) {
          remoteCandidates.push(res.value);
        }
      }
    }

    if (remoteCandidates.length < maxCount) {
      const fallbackYtQuery = realArtist
        ? `${realArtist} official song`
        : realGenre
          ? `${realGenre} hit song`
          : `${normalizeSongText(seedTrack.title)} song`;
      try {
        const ytFallback = await searchYt(fallbackYtQuery, 10);
        remoteCandidates.push(
          ...ytFallback.map((t) => ({
            ...t,
            genre: realGenre || t.genre,
          }))
        );
      } catch {
        // Fallback smoothly to Audius below
      }
    }
  }

  const audiusQuery =
    realArtist || realGenre || normalizeSongText(seedTrack.title).split(' ').slice(0, 3).join(' ');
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
      const trending = await getAudiusTrending(realGenre, 'week');
      remoteCandidates.push(...trending.tracks);
    } catch {
      // Ignore offline mode
    }
  }

  const combinedExclude = new Set<string>([...excludeIds, ...localMatches.map((t) => t.id)]);
  const remoteMatches = selectSameVibeCandidates(
    enrichedSeed,
    remoteCandidates,
    combinedExclude,
    Math.max(0, maxCount - localMatches.length)
  );

  if (remoteMatches.length > 0) {
    await useLibraryStore.getState().upsertTracks(remoteMatches);
  }

  return [...localMatches, ...remoteMatches].slice(0, maxCount);
}
