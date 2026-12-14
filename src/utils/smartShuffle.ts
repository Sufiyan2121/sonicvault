import { getAudiusTrending, searchAudiusTracks } from '../services/audiusService';
import { useLibraryStore } from '../stores/useLibraryStore';
import type { Track } from '../types/music';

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

export async function fetchSmartShuffleRecommendations(
  seedTracks: Track[],
  excludeIds: Set<string>,
  maxCount = 5
): Promise<Track[]> {
  const genres = seedTracks
    .map((t) => t.genre)
    .filter((g) => g && g !== 'Unknown' && g !== 'YouTube');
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
      candidates = await searchAudiusTracks(seedTracks[0].artist, 10);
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
