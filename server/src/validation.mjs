import dns from 'node:dns/promises';
import net from 'node:net';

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

export function isPrivateOrReservedIp(ip) {
  const version = net.isIP(ip);
  if (!version) return true;

  if (version === 4) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }

  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(lower.slice('::ffff:'.length));
  }
  return false;
}

/**
 * Validates external HTTPS audio CDN URLs before proxying them, blocking
 * localhost, private networks, and DNS-rebound internal addresses.
 */
export async function validateAudioProxyUrl(rawUrl, options = {}) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) return null;

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }

  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host) ? null : parsed.toString();
  }

  if (options.skipDnsLookup) {
    return parsed.toString();
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
