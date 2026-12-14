const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export const ALLOWED_BITRATES = new Set(['128k', '192k', '320k']);

/**
 * Validates user-supplied input as a YouTube URL or 11-char video ID and
 * returns a canonical watch URL so raw user strings never reach child processes.
 */
export function parseAllowedYouTubeUrl(rawInput) {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 512) return null;

  if (VIDEO_ID_REGEX.test(trimmed)) {
    return {
      videoId: trimmed,
      watchUrl: `https://www.youtube.com/watch?v=${trimmed}`,
    };
  }

  let parsed;
  try {
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withProtocol);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  let videoId = null;
  const segments = parsed.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    videoId = segments[0] ?? null;
  } else if (
    segments[0] === 'shorts' ||
    segments[0] === 'embed' ||
    segments[0] === 'live'
  ) {
    videoId = segments[1] ?? null;
  } else {
    videoId = parsed.searchParams.get('v');
  }

  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) {
    return null;
  }

  return {
    videoId,
    watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}

export function normalizeBitrate(rawBitrate) {
  if (typeof rawBitrate === 'string' && ALLOWED_BITRATES.has(rawBitrate)) {
    return rawBitrate;
  }
  return '192k';
}

export function parseAllowedOrigins(envValue = '') {
  const defaults = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173'];
  const configured = String(envValue || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set([...defaults, ...configured]);
}

export function isOriginAllowed(origin, allowedSet) {
  if (!origin) return true;
  if (allowedSet.has('*') || allowedSet.has(origin)) return true;

  for (const pattern of allowedSet) {
    if (pattern.startsWith('https://*.')) {
      const suffix = pattern.slice('https://*'.length);
      if (origin.startsWith('https://') && origin.endsWith(suffix)) {
        return true;
      }
    }
  }
  return false;
}

export function sanitizeHeaderValue(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) || fallback;
}
