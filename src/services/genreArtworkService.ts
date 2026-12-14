import { db } from '../db/database';
import { repos } from '../db/repositories';
import { searchItunesCatalog } from './chartsService';

const GENRE_CACHE_KEY = 'genre-art:v1';
const GENRE_TTL_MS = 24 * 60 * 60 * 1000;

export interface GenreArtworkMap {
  [key: string]: string;
}

const GENRE_QUERY_LIST: { key: string; term: string }[] = [
  { key: 'Pop', term: 'pop hits' },
  { key: 'Hip-Hop', term: 'hip hop rap' },
  { key: 'Electronic', term: 'electronic edm' },
  { key: 'Charts', term: 'top hits' },
  { key: 'Rock', term: 'rock anthem' },
  { key: 'Lo-Fi', term: 'lofi chill beats' },
  { key: 'R&B', term: 'rnb soul' },
  { key: 'Indie', term: 'indie alternative' },
  { key: 'Workout', term: 'workout gym music' },
  { key: 'Focus', term: 'instrumental focus piano' },
  { key: 'Ambient', term: 'ambient atmospheric' },
  { key: 'Party', term: 'dance party' },
  { key: 'Acoustic', term: 'acoustic guitar' },
  { key: 'Synthwave', term: 'synthwave retrowave' },
  { key: '#lo-fi beats', term: 'lofi hip hop' },
  { key: '#electronic', term: 'electronic dance' },
  { key: '#indie vibes', term: 'indie pop' },
];

export async function getGenreArtworkMap(): Promise<GenreArtworkMap> {
  const now = Date.now();
  const cached = await repos.chartCache.getValid(GENRE_CACHE_KEY, now);
  if (cached && cached.payloadItems[0]) {
    return cached.payloadItems[0] as GenreArtworkMap;
  }

  const artMap: GenreArtworkMap = {};

  // Fetch lightweight 1-result artwork per genre in small batches to stay polite to iTunes API
  const batchSize = 6;
  for (let i = 0; i < GENRE_QUERY_LIST.length; i += batchSize) {
    const batch = GENRE_QUERY_LIST.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (item) => {
        try {
          const results = await searchItunesCatalog(item.term, 3);
          const withArt = results.find((r) => Boolean(r.artworkUrl));
          if (withArt?.artworkUrl) {
            artMap[item.key] = withArt.artworkUrl;
          }
        } catch {
          // Ignore single genre failure gracefully
        }
      })
    );
  }

  if (Object.keys(artMap).length > 0) {
    await repos.chartCache.put({
      cacheKey: GENRE_CACHE_KEY,
      source: 'itunes',
      payloadItems: [artMap],
      fetchedAt: now,
      expiresAt: now + GENRE_TTL_MS,
    });
    return artMap;
  }

  const stale = await db.chart_cache.get(GENRE_CACHE_KEY);
  if (stale && stale.payloadItems[0]) {
    return stale.payloadItems[0] as GenreArtworkMap;
  }
  return {};
}
