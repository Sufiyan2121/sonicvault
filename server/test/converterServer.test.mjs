import assert from 'node:assert/strict';
import test from 'node:test';
import { formatConverterError } from '../src/converter.mjs';
import { createConverterServer } from '../src/server.mjs';
import {
  isOriginAllowed,
  isPrivateOrReservedIp,
  normalizeBitrate,
  parseAllowedOrigins,
  parseAllowedYouTubeUrl,
  validateAudioProxyUrl,
} from '../src/validation.mjs';

test('parseAllowedYouTubeUrl accepts standard YouTube formats and rejects non-YouTube URLs', () => {
  assert.deepEqual(parseAllowedYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  assert.deepEqual(parseAllowedYouTubeUrl('https://youtu.be/dQw4w9WgXcQ?t=12'), {
    videoId: 'dQw4w9WgXcQ',
    watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  assert.deepEqual(parseAllowedYouTubeUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  assert.deepEqual(parseAllowedYouTubeUrl('https://youtube.com/shorts/dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });
  assert.deepEqual(parseAllowedYouTubeUrl('dQw4w9WgXcQ'), {
    videoId: 'dQw4w9WgXcQ',
    watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  });

  // SSRF / non-YouTube rejections
  assert.equal(parseAllowedYouTubeUrl('http://127.0.0.1:8080/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseAllowedYouTubeUrl('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseAllowedYouTubeUrl('file:///etc/passwd'), null);
  assert.equal(parseAllowedYouTubeUrl('not-a-valid-id'), null);
});

test('normalizeBitrate and origin matching behave safely', () => {
  assert.equal(normalizeBitrate('320k'), '320k');
  assert.equal(normalizeBitrate('999k'), '192k');

  const allowed = parseAllowedOrigins('https://sonicvault.vercel.app,https://*.vercel.app');
  assert.equal(isOriginAllowed('https://sonicvault.vercel.app', allowed), true);
  assert.equal(isOriginAllowed('https://sonicvault-git-main.vercel.app', allowed), true);
  assert.equal(isOriginAllowed('https://attacker.example', allowed), false);
});

test('formatConverterError maps common yt-dlp errors to readable messages', () => {
  assert.match(
    formatConverterError('ERROR: Sign in to confirm you’re not a bot'),
    /bot check/i
  );
  assert.match(
    formatConverterError('WARNING: Unable to download API page: HTTP Error 403: Forbidden'),
    /403 Forbidden/i
  );
  assert.match(formatConverterError('ERROR: Private video'), /private or unavailable/i);
});

test('HTTP server handles health, search, job creation, cancellation, and CORS checks', async () => {
  const jobs = new Map();
  const mockJobManager = {
    createJob(url, bitrate) {
      const parsed = parseAllowedYouTubeUrl(url);
      if (!parsed) {
        const err = new Error('Invalid YouTube URL');
        err.statusCode = 400;
        throw err;
      }
      const job = {
        id: 'job-1',
        videoId: parsed.videoId,
        bitrate: normalizeBitrate(bitrate),
        stage: 'ready',
        progress: 100,
        title: 'Mock Song',
        artist: 'Mock Artist',
        durationSec: 185,
        artworkUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        error: null,
        ready: true,
      };
      jobs.set(job.id, job);
      return job;
    },
    getSnapshot(id) {
      return jobs.get(id) ?? null;
    },
    cancelJob(id) {
      return jobs.delete(id);
    },
    subscribe() {
      return false;
    },
    streamJobFile() {
      return { ok: false, statusCode: 404, message: 'No file in mock' };
    },
    dispose() {},
  };

  const server = createConverterServer({
    corsOrigin: 'https://sonicvault.vercel.app',
    jobManager: mockJobManager,
    getBinaryHealth: async () => ({
      ok: true,
      ytdlpAvailable: true,
      ytdlpVersion: '2026.12.01',
      ffmpegAvailable: true,
      ffmpegVersion: 'ffmpeg version 7.0',
    }),
    searchYouTube: async (q) => [
      {
        videoId: 'dQw4w9WgXcQ',
        title: `Result for ${q}`,
        artist: 'Test Channel',
        durationSec: 212,
        artworkUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      },
    ],
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/converter/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);

    const searchRes = await fetch(`${baseUrl}/api/converter/search?q=lofi`);
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.equal(searchJson.items.length, 1);
    assert.equal(searchJson.items[0].videoId, 'dQw4w9WgXcQ');

    const badRes = await fetch(`${baseUrl}/api/converter/jobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://evil.com/x' }),
    });
    assert.equal(badRes.status, 400);

    const createRes = await fetch(`${baseUrl}/api/converter/jobs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://sonicvault.vercel.app',
      },
      body: JSON.stringify({ url: 'https://youtu.be/dQw4w9WgXcQ', bitrate: '320k' }),
    });
    assert.equal(createRes.status, 202);
    assert.equal(
      createRes.headers.get('access-control-allow-origin'),
      'https://sonicvault.vercel.app'
    );
    const createdJob = await createRes.json();
    assert.equal(createdJob.id, 'job-1');
    assert.equal(createdJob.bitrate, '320k');

    const blockedRes = await fetch(`${baseUrl}/api/converter/health`, {
      headers: { Origin: 'https://blocked.example' },
    });
    assert.equal(blockedRes.status, 403);

    const cancelRes = await fetch(`${baseUrl}/api/converter/jobs/job-1`, {
      method: 'DELETE',
    });
    assert.equal(cancelRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('validateAudioProxyUrl blocks private IPs and localhost while allowing public HTTPS URLs', async () => {
  assert.equal(isPrivateOrReservedIp('127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('169.254.169.254'), true);
  assert.equal(isPrivateOrReservedIp('192.168.1.10'), true);
  assert.equal(isPrivateOrReservedIp('10.0.0.5'), true);
  assert.equal(isPrivateOrReservedIp('::1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);

  assert.equal(await validateAudioProxyUrl('http://s5-audio.12388101.xyz/a.mp3'), null);
  assert.equal(await validateAudioProxyUrl('https://localhost/a.mp3'), null);
  assert.equal(await validateAudioProxyUrl('https://169.254.169.254/latest/meta-data'), null);
  assert.equal(
    await validateAudioProxyUrl('https://s5-audio.12388101.xyz/dl_test.mp3', {
      skipDnsLookup: true,
    }),
    'https://s5-audio.12388101.xyz/dl_test.mp3'
  );
});

test('proxy-status and proxy-audio stream RapidAPI CDN audio and reject invalid targets', async () => {
  let probeAttempt = 0;
  const server = createConverterServer({
    validateAudioProxyUrl: (raw) => validateAudioProxyUrl(raw, { skipDnsLookup: true }),
    fetchImpl: async (target, init) => {
      assert.equal(target, 'https://s5-audio.12388101.xyz/dl_Pd1yGW_g2T8.mp3');
      if (init?.method === 'HEAD') {
        probeAttempt += 1;
        if (probeAttempt === 1) {
          return new Response(null, { status: 404 });
        }
        return new Response(null, {
          status: 200,
          headers: { 'content-type': 'application/octet-stream', 'content-length': '7' },
        });
      }
      return new Response(new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x01]), {
        status: 200,
        headers: { 'content-type': 'application/octet-stream', 'content-length': '7' },
      });
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const cdnUrl = encodeURIComponent('https://s5-audio.12388101.xyz/dl_Pd1yGW_g2T8.mp3');

  try {
    const ssrfRes = await fetch(
      `${baseUrl}/api/converter/proxy-status?url=${encodeURIComponent('https://127.0.0.1/secret')}`
    );
    assert.equal(ssrfRes.status, 400);

    const notReady = await (await fetch(`${baseUrl}/api/converter/proxy-status?url=${cdnUrl}`)).json();
    assert.equal(notReady.ready, false);

    const ready = await (await fetch(`${baseUrl}/api/converter/proxy-status?url=${cdnUrl}`)).json();
    assert.equal(ready.ready, true);
    assert.equal(ready.contentLength, 7);

    const audioRes = await fetch(`${baseUrl}/api/converter/proxy-audio?url=${cdnUrl}`);
    assert.equal(audioRes.status, 200);
    assert.equal(audioRes.headers.get('content-type'), 'audio/mpeg');
    const bytes = new Uint8Array(await audioRes.arrayBuffer());
    assert.equal(bytes.length, 7);
    assert.equal(bytes[0], 0x49);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
