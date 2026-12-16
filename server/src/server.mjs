import http from 'node:http';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { ConverterJobManager, getBinaryHealth, searchYouTubeCatalog } from './converter.mjs';
import {
  isOriginAllowed,
  parseAllowedOrigins,
  validateAudioProxyUrl,
} from './validation.mjs';

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 16_384) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

export function createConverterServer(options = {}) {
  const allowedOrigins = parseAllowedOrigins(options.corsOrigin ?? process.env.CORS_ORIGIN);
  const jobManager = options.jobManager ?? new ConverterJobManager(options);
  const healthFn = options.getBinaryHealth ?? getBinaryHealth;
  const searchFn = options.searchYouTube ?? searchYouTubeCatalog;
  const fetchFn = options.fetchImpl ?? globalThis.fetch;
  const validateProxyFn = options.validateAudioProxyUrl ?? validateAudioProxyUrl;

  const rateWindows = new Map();
  const maxJobsPerMinute = Number(options.maxJobsPerMinute || process.env.MAX_JOBS_PER_MINUTE || 10);

  function checkRateLimit(ip) {
    const now = Date.now();
    const recent = (rateWindows.get(ip) ?? []).filter((ts) => now - ts < 60_000);
    if (recent.length >= maxJobsPerMinute) return false;
    recent.push(now);
    rateWindows.set(ip, recent);
    return true;
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && isOriginAllowed(origin, allowedOrigins)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
      if (origin && !isOriginAllowed(origin, allowedOrigins)) {
        sendJson(res, 403, { error: 'Origin not allowed' });
        return;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (origin && !isOriginAllowed(origin, allowedOrigins)) {
      sendJson(res, 403, { error: 'Origin not allowed' });
      return;
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/converter/health') {
        const health = await healthFn();
        sendJson(res, health.ok ? 200 : 503, health);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/converter/search') {
        const q = (url.searchParams.get('q') || '').trim();
        const limit = Number(url.searchParams.get('limit') || 10);
        if (!q) {
          sendJson(res, 200, { items: [] });
          return;
        }
        const items = await searchFn(q, { limit });
        sendJson(res, 200, { items });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/converter/proxy-status') {
        const target = await validateProxyFn(url.searchParams.get('url') || '');
        if (!target) {
          sendJson(res, 400, { error: 'Invalid or disallowed audio URL' });
          return;
        }
        let upstream = await fetchFn(target, {
          method: 'HEAD',
          redirect: 'manual',
          signal: AbortSignal.timeout(10_000),
        });
        if (upstream.status === 405) {
          upstream = await fetchFn(target, {
            method: 'GET',
            headers: { Range: 'bytes=0-0' },
            redirect: 'manual',
            signal: AbortSignal.timeout(10_000),
          });
        }
        const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
        const ready =
          (upstream.status === 200 || upstream.status === 206) &&
          !contentType.includes('text/html');
        const contentLength = Number(upstream.headers.get('content-length') || 0) || null;
        sendJson(res, 200, {
          ready,
          status: upstream.status,
          contentLength,
        });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/converter/proxy-audio') {
        const target = await validateProxyFn(url.searchParams.get('url') || '');
        if (!target) {
          sendJson(res, 400, { error: 'Invalid or disallowed audio URL' });
          return;
        }
        const upstream = await fetchFn(target, {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(60_000),
        });
        if (!upstream.ok || !upstream.body) {
          sendJson(res, upstream.status === 404 ? 404 : 502, {
            error:
              upstream.status === 404
                ? 'Audio file is still encoding'
                : `Upstream CDN returned ${upstream.status}`,
          });
          return;
        }
        const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
        if (contentType.includes('text/html')) {
          sendJson(res, 502, { error: 'Upstream returned an HTML page instead of audio' });
          return;
        }
        const contentLength = Number(upstream.headers.get('content-length') || 0);
        if (contentLength > 100 * 1024 * 1024) {
          sendJson(res, 413, { error: 'Audio file exceeds 100 MB proxy limit' });
          return;
        }

        const headers = {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'no-store',
        };
        if (contentLength > 0) {
          headers['Content-Length'] = String(contentLength);
        }
        res.writeHead(200, headers);
        const nodeStream = Readable.fromWeb(upstream.body);
        nodeStream.on('error', () => {
          if (!res.writableEnded) res.end();
        });
        req.on('close', () => {
          if (!nodeStream.destroyed) nodeStream.destroy();
        });
        nodeStream.pipe(res);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/converter/jobs') {
        const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
          .split(',')[0]
          .trim();
        if (!checkRateLimit(ip)) {
          sendJson(res, 429, { error: 'Too many conversion requests. Please wait a minute.' });
          return;
        }
        const body = await readJsonBody(req);
        const job = jobManager.createJob(body.url, body.bitrate);
        sendJson(res, 202, job);
        return;
      }

      const jobEventsMatch = pathname.match(/^\/api\/converter\/jobs\/([^/]+)\/events$/);
      if (req.method === 'GET' && jobEventsMatch) {
        const jobId = decodeURIComponent(jobEventsMatch[1]);
        const snapshot = jobManager.getSnapshot(jobId);
        if (!snapshot) {
          sendJson(res, 404, { error: 'Job not found' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        jobManager.subscribe(jobId, res);
        return;
      }

      const jobFileMatch = pathname.match(/^\/api\/converter\/jobs\/([^/]+)\/file$/);
      if (req.method === 'GET' && jobFileMatch) {
        const jobId = decodeURIComponent(jobFileMatch[1]);
        const result = jobManager.streamJobFile(jobId, res);
        if (!result.ok) {
          sendJson(res, result.statusCode, { error: result.message });
        }
        return;
      }

      const jobItemMatch = pathname.match(/^\/api\/converter\/jobs\/([^/]+)$/);
      if (jobItemMatch && req.method === 'GET') {
        const jobId = decodeURIComponent(jobItemMatch[1]);
        const snapshot = jobManager.getSnapshot(jobId);
        if (!snapshot) {
          sendJson(res, 404, { error: 'Job not found' });
          return;
        }
        sendJson(res, 200, snapshot);
        return;
      }

      if (jobItemMatch && req.method === 'DELETE') {
        const jobId = decodeURIComponent(jobItemMatch[1]);
        const ok = jobManager.cancelJob(jobId);
        sendJson(res, ok ? 200 : 404, ok ? { cancelled: true } : { error: 'Job not found' });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const status = err?.statusCode || 500;
      sendJson(res, status, {
        error: err instanceof Error ? err.message : 'Unexpected converter error',
      });
    }
  });

  server.on('close', () => {
    if (!options.jobManager) {
      jobManager.dispose();
    }
  });

  return server;
}

const isEntrypoint =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const port = Number(process.env.PORT || 3001);
  const server = createConverterServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`SonicVault converter listening on :${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}
