import type { Track } from '../types/music';

const NOISE_TERMS = new Set([
  'official',
  'video',
  'audio',
  'music',
  'lyrics',
  'lyric',
  'hd',
  '4k',
  'mv',
  'visualizer',
  'explicit',
  'remastered',
  'version',
  'full',
  'song',
  'ft',
  'feat',
  'featuring',
  'prod',
  'by',
]);

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function normalizeSongText(value: string): string {
  const decoded = decodeHtmlEntities(value).toLowerCase();
  const stripped = decoded
    .split('|')[0]
    .replace(/\([^)]*\)|\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/\b(feat\.?|ft\.?|featuring|official\s+(music\s+)?(video|audio)|lyrics?|full\s+song)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return stripped;
}

function tokenizeMeaningful(value: string): string[] {
  return normalizeSongText(value)
    .split(' ')
    .filter((w) => w.length > 0 && !NOISE_TERMS.has(w));
}

export function buildCleanSongQuery(track: Pick<Track, 'title' | 'artist'>): string {
  const titleNorm = normalizeSongText(track.title);
  const artistClean =
    normalizeSongText(track.artist) === 'youtube' ||
    normalizeSongText(track.artist) === 'youtube search'
      ? ''
      : normalizeSongText(track.artist);

  const titleWords = titleNorm.split(' ').filter(Boolean);
  const artistWords = artistClean.split(' ').filter(Boolean);

  const uniqueArtistWords = artistWords.filter((w) => !titleWords.includes(w));
  const combined = [...titleWords.slice(0, 6), ...uniqueArtistWords.slice(0, 3)].join(' ');
  return combined.trim() || track.title.trim();
}

export function scoreTrackSimilarity(a: Track, b: Track): number {
  const aTitleNorm = normalizeSongText(a.title);
  const bTitleNorm = normalizeSongText(b.title);
  if (!aTitleNorm || !bTitleNorm) return 0;

  if (aTitleNorm === bTitleNorm) return 0.95;

  const aTokens = tokenizeMeaningful(a.title);
  const bTokens = tokenizeMeaningful(b.title);
  if (aTokens.length === 0 || bTokens.length === 0) return 0;

  const bSet = new Set(bTokens);
  const aSet = new Set(aTokens);
  let overlap = 0;
  for (const t of aSet) {
    if (bSet.has(t)) overlap++;
  }

  const unionSize = new Set([...aTokens, ...bTokens]).size;
  let score = unionSize > 0 ? overlap / unionSize : 0;

  if (aTitleNorm.includes(bTitleNorm) || bTitleNorm.includes(aTitleNorm)) {
    score = Math.max(score, 0.72);
  }

  const aArtist = normalizeSongText(a.artist);
  const bArtist = normalizeSongText(b.artist);
  if (
    aArtist &&
    bArtist &&
    aArtist !== 'youtube' &&
    bArtist !== 'youtube' &&
    (aArtist.includes(bArtist) || bArtist.includes(aArtist) || aTitleNorm.includes(bArtist) || bTitleNorm.includes(aArtist))
  ) {
    score = Math.min(1, score + 0.2);
  }

  return score;
}

export interface LinkedSourceBundle {
  primary: Track;
  local?: Track;
  audius?: Track;
  youtube?: Track;
  itunes?: Track;
}

export function findLinkedTracks(
  reference: Track,
  candidates: Track[],
  minScore = 0.35
): LinkedSourceBundle {
  const bundle: LinkedSourceBundle = { primary: reference };

  if (reference.sourceType === 'local' || reference.isOfflineReady) bundle.local = reference;
  if (reference.sourceType === 'audius') bundle.audius = reference;
  if (reference.sourceType === 'youtube') bundle.youtube = reference;
  if (reference.sourceType === 'itunes_preview') bundle.itunes = reference;

  let bestLocal = 0;
  let bestAudius = 0;
  let bestYoutube = 0;
  let bestItunes = 0;

  for (const candidate of candidates) {
    if (candidate.id === reference.id) continue;
    const score = scoreTrackSimilarity(reference, candidate);
    if (score < minScore) continue;

    if ((candidate.sourceType === 'local' || candidate.isOfflineReady) && score > bestLocal && !bundle.local) {
      bestLocal = score;
      bundle.local = candidate;
    } else if (candidate.sourceType === 'audius' && score > bestAudius && reference.sourceType !== 'audius') {
      bestAudius = score;
      bundle.audius = candidate;
    } else if (candidate.sourceType === 'youtube' && score > bestYoutube && reference.sourceType !== 'youtube') {
      bestYoutube = score;
      bundle.youtube = candidate;
    } else if (candidate.sourceType === 'itunes_preview' && score > bestItunes && reference.sourceType !== 'itunes_preview') {
      bestItunes = score;
      bundle.itunes = candidate;
    }
  }

  return bundle;
}

/**
 * Picks the strongest cross-linked song bundle from search results (preferring a track
 * matched across both Audius and YouTube, or pairing the top results for the query).
 */
export function buildCrossSourceLinks(query: string, pool: Track[]): LinkedSourceBundle | null {
  if (pool.length === 0) return null;

  const audiusList = pool.filter((t) => t.sourceType === 'audius');
  const ytList = pool.filter((t) => t.sourceType === 'youtube');
  const localList = pool.filter((t) => t.sourceType === 'local' || t.isOfflineReady);

  let bestBundle: LinkedSourceBundle | null = null;
  let bestPairScore = 0;

  for (const a of audiusList.slice(0, 8)) {
    for (const y of ytList.slice(0, 8)) {
      const s = scoreTrackSimilarity(a, y);
      if (s >= 0.35 && s > bestPairScore) {
        bestPairScore = s;
        bestBundle = findLinkedTracks(a, pool, 0.35);
      }
    }
  }

  if (bestBundle) return bestBundle;

  // Secondary fallback: if query matched directly on both sources even if titles vary (e.g. remixes/edits)
  const cleanQ = normalizeSongText(query);
  if (cleanQ && audiusList.length > 0 && ytList.length > 0) {
    const aTop = audiusList[0];
    const yTop = ytList[0];
    const baseBundle = findLinkedTracks(aTop, pool, 0.3);
    if (!baseBundle.youtube) {
      baseBundle.youtube = yTop;
    }
    return baseBundle;
  }

  const primary = localList[0] ?? audiusList[0] ?? ytList[0] ?? pool[0];
  return findLinkedTracks(primary, pool, 0.3);
}
