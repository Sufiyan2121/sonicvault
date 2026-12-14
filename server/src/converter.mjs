import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { normalizeBitrate, parseAllowedYouTubeUrl, sanitizeHeaderValue } from './validation.mjs';

const DEFAULT_MAX_DURATION_SEC = 30 * 60;
const DEFAULT_MAX_CONCURRENT = 2;
const DEFAULT_JOB_TTL_MS = 10 * 60 * 1000;

function runCapture(bin, args, timeoutMs = 25_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      const tail = stderr.trim().split('\n').slice(-2).join(' | ');
      reject(
        new Error(
          tail
            ? `${bin} timed out after ${Math.round(timeoutMs / 1000)}s (${tail})`
            : `${bin} timed out after ${Math.round(timeoutMs / 1000)}s`
        )
      );
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(stderr.trim() || `${bin} exited with code ${code}`));
      }
    });
  });
}

/**
 * Translates raw yt-dlp / ffmpeg stderr into concise user-facing guidance.
 */
export function formatConverterError(rawMessage) {
  const msg = String(rawMessage || '').trim();
  const lower = msg.toLowerCase();

  if (lower.includes('sign in to confirm') || lower.includes('not a bot')) {
    return 'YouTube blocked this cloud IP with a bot check. Try again later or use a different track.';
  }
  if (lower.includes('http error 403') || lower.includes('403: forbidden')) {
    return 'YouTube returned HTTP 403 Forbidden to the Render cloud server IP. Cloud datacenter IPs are blocked by YouTube for stream extraction; try Audius/Open CC or run the converter from a residential machine.';
  }
  if (lower.includes('private video') || lower.includes('video unavailable')) {
    return 'This YouTube video is private or unavailable.';
  }
  if (lower.includes('age') && lower.includes('sign in')) {
    return 'This video requires age verification and cannot be converted.';
  }
  if (lower.includes('enoent')) {
    return 'Converter binary (yt-dlp or ffmpeg) is missing on the server.';
  }
  const cleanedLines = msg
    .split('\n')
    .map((l) => l.replace(/;\s*please report this issue on.*$/i, '').trim())
    .filter(Boolean);
  return cleanedLines.slice(-4).join(' | ').slice(0, 400) || 'Conversion failed.';
}

export async function getBinaryHealth({ ytdlpBin = 'yt-dlp', ffmpegBin = 'ffmpeg' } = {}) {
  const result = {
    ok: false,
    ytdlpAvailable: false,
    ytdlpVersion: null,
    ytdlpError: null,
    ffmpegAvailable: false,
    ffmpegVersion: null,
    ffmpegError: null,
  };

  try {
    const { stdout } = await runCapture(ytdlpBin, ['--version'], 20_000);
    result.ytdlpAvailable = true;
    result.ytdlpVersion = stdout.trim() || 'installed';
  } catch (err) {
    result.ytdlpAvailable = false;
    result.ytdlpError = err instanceof Error ? err.message : String(err);
  }

  try {
    const { stdout } = await runCapture(ffmpegBin, ['-version'], 20_000);
    result.ffmpegAvailable = true;
    result.ffmpegVersion = stdout.split('\n')[0]?.trim() || 'installed';
  } catch (err) {
    result.ffmpegAvailable = false;
    result.ffmpegError = err instanceof Error ? err.message : String(err);
  }

  result.ok = result.ytdlpAvailable && result.ffmpegAvailable;
  return result;
}

export async function searchYouTubeCatalog(
  query,
  { limit = 10, ytdlpBin = 'yt-dlp' } = {}
) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];
  const safeLimit = Math.max(1, Math.min(20, Number(limit) || 10));

  const { stdout } = await runCapture(
    ytdlpBin,
    [
      '--dump-single-json',
      '--flat-playlist',
      '--no-warnings',
      '--skip-download',
      `ytsearch${safeLimit}:${cleanQuery}`,
    ],
    25_000
  );

  const parsed = JSON.parse(stdout);
  const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];

  return entries
    .map((entry) => {
      const videoId = typeof entry?.id === 'string' ? entry.id : null;
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
      const thumbs = Array.isArray(entry.thumbnails) ? entry.thumbnails : [];
      const bestThumb =
        thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      return {
        videoId,
        title: typeof entry.title === 'string' ? entry.title.trim() : `YouTube Track (${videoId})`,
        artist:
          (typeof entry.uploader === 'string' && entry.uploader.trim()) ||
          (typeof entry.channel === 'string' && entry.channel.trim()) ||
          'YouTube',
        durationSec: Number.isFinite(entry.duration) ? Math.max(0, Math.round(entry.duration)) : 0,
        artworkUrl: bestThumb,
        watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
      };
    })
    .filter(Boolean);
}

export class ConverterJobManager {
  constructor(options = {}) {
    this.ytdlpBin = options.ytdlpBin || process.env.YTDLP_BIN || 'yt-dlp';
    this.ffmpegBin = options.ffmpegBin || process.env.FFMPEG_BIN || 'ffmpeg';
    this.maxDurationSec = Number(options.maxDurationSec || process.env.MAX_DURATION_SEC || DEFAULT_MAX_DURATION_SEC);
    this.maxConcurrent = Number(options.maxConcurrent || process.env.MAX_CONCURRENT_JOBS || DEFAULT_MAX_CONCURRENT);
    this.jobTtlMs = Number(options.jobTtlMs || DEFAULT_JOB_TTL_MS);
    this.tempRoot = options.tempRoot || path.join(os.tmpdir(), 'sonicvault-converter');

    fs.mkdirSync(this.tempRoot, { recursive: true });

    this.jobs = new Map();
    this.pendingIds = [];
    this.activeCount = 0;

    this.cleanupTimer = setInterval(() => this.pruneExpiredJobs(), 60_000);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  dispose() {
    clearInterval(this.cleanupTimer);
    for (const job of this.jobs.values()) {
      this.killProcess(job);
      this.removeJobDir(job);
    }
    this.jobs.clear();
  }

  createJob(rawUrl, rawBitrate) {
    const parsed = parseAllowedYouTubeUrl(rawUrl);
    if (!parsed) {
      const err = new Error('Enter a valid YouTube video URL or 11-character video ID.');
      err.statusCode = 400;
      throw err;
    }

    const id = randomUUID();
    const bitrate = normalizeBitrate(rawBitrate);
    const workDir = path.join(this.tempRoot, id);
    fs.mkdirSync(workDir, { recursive: true });

    const job = {
      id,
      videoId: parsed.videoId,
      watchUrl: parsed.watchUrl,
      bitrate,
      workDir,
      filePath: null,
      stage: 'queued',
      progress: 0,
      title: `YouTube Track (${parsed.videoId})`,
      artist: 'YouTube',
      durationSec: 0,
      artworkUrl: `https://i.ytimg.com/vi/${parsed.videoId}/hqdefault.jpg`,
      error: null,
      cancelled: false,
      childProcess: null,
      subscribers: new Set(),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    this.jobs.set(id, job);
    this.pendingIds.push(id);
    this.pumpQueue();

    return this.getSnapshot(id);
  }

  getSnapshot(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    return {
      id: job.id,
      videoId: job.videoId,
      bitrate: job.bitrate,
      stage: job.stage,
      progress: job.progress,
      title: job.title,
      artist: job.artist,
      durationSec: job.durationSec,
      artworkUrl: job.artworkUrl,
      error: job.error,
      ready: job.stage === 'ready' && Boolean(job.filePath),
    };
  }

  subscribe(jobId, res) {
    const job = this.jobs.get(jobId);
    if (!job) return false;
    job.subscribers.add(res);
    this.sendSse(res, this.getSnapshot(jobId));
    res.on('close', () => {
      job.subscribers.delete(res);
    });
    return true;
  }

  cancelJob(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) return false;
    job.cancelled = true;
    this.killProcess(job);
    this.updateJob(job, {
      stage: 'cancelled',
      error: 'Conversion cancelled.',
    });
    this.closeSubscribers(job);
    this.removeJobDir(job);
    return true;
  }

  streamJobFile(jobId, res) {
    const job = this.jobs.get(jobId);
    if (!job) return { ok: false, statusCode: 404, message: 'Job not found.' };
    if (job.stage !== 'ready' || !job.filePath || !fs.existsSync(job.filePath)) {
      return { ok: false, statusCode: 409, message: 'MP3 file is not ready yet.' };
    }

    const stat = fs.statSync(job.filePath);
    const safeFilename = `${job.title.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 64) || job.videoId}.mp3`;

    res.writeHead(200, {
      'Content-Type': 'audio/mpeg',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename="${safeFilename}"`,
      'X-Track-Title': encodeURIComponent(sanitizeHeaderValue(job.title, job.videoId)),
      'X-Track-Artist': encodeURIComponent(sanitizeHeaderValue(job.artist, 'YouTube')),
      'X-Track-Duration': String(job.durationSec || 0),
      'Access-Control-Expose-Headers': 'X-Track-Title, X-Track-Artist, X-Track-Duration',
      'Cache-Control': 'no-store',
    });

    const stream = fs.createReadStream(job.filePath);
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (!stream.destroyed) {
        stream.destroy();
      }
      this.removeJobDir(job);
      this.jobs.delete(job.id);
    };
    res.on('finish', cleanup);
    res.on('close', cleanup);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(500);
      }
      res.end();
      cleanup();
    });
    stream.pipe(res);
    return { ok: true };
  }

  pumpQueue() {
    while (this.activeCount < this.maxConcurrent && this.pendingIds.length > 0) {
      const nextId = this.pendingIds.shift();
      const job = this.jobs.get(nextId);
      if (!job || job.cancelled) continue;
      this.activeCount += 1;
      void this.runJob(job).finally(() => {
        this.activeCount = Math.max(0, this.activeCount - 1);
        this.pumpQueue();
      });
    }
  }

  async runJob(job) {
    try {
      this.updateJob(job, { stage: 'inspecting', progress: 5 });

      const { stdout: infoRaw } = await runCapture(
        this.ytdlpBin,
        ['--dump-single-json', '--no-playlist', '--socket-timeout', '15', job.watchUrl],
        90_000
      );

      if (job.cancelled) return;
      const info = JSON.parse(infoRaw);

      if (info.is_live) {
        throw new Error('Live streams cannot be converted to MP3.');
      }

      const durationSec = Number.isFinite(info.duration) ? Math.round(info.duration) : 0;
      if (durationSec > this.maxDurationSec) {
        throw new Error(
          `Video exceeds the ${Math.round(this.maxDurationSec / 60)}-minute limit.`
        );
      }

      this.updateJob(job, {
        stage: 'downloading',
        progress: 12,
        title: typeof info.title === 'string' && info.title.trim() ? info.title.trim() : job.title,
        artist:
          (typeof info.artist === 'string' && info.artist.trim()) ||
          (typeof info.uploader === 'string' && info.uploader.trim()) ||
          (typeof info.channel === 'string' && info.channel.trim()) ||
          job.artist,
        durationSec,
        artworkUrl:
          (typeof info.thumbnail === 'string' && info.thumbnail) || job.artworkUrl,
      });

      await this.downloadAndConvert(job);
      if (job.cancelled) return;

      const files = fs.readdirSync(job.workDir);
      const mp3File = files.find((f) => f.toLowerCase().endsWith('.mp3'));
      if (!mp3File) {
        throw new Error('Converted MP3 output file was not produced.');
      }

      job.filePath = path.join(job.workDir, mp3File);
      this.updateJob(job, { stage: 'ready', progress: 100 });
      this.closeSubscribers(job);
    } catch (err) {
      if (job.cancelled) return;
      const rawErr = err instanceof Error ? err.message : String(err);
      console.error(`[converter] job ${job.id} (${job.videoId}) failed:`, rawErr);
      this.updateJob(job, {
        stage: 'error',
        error: formatConverterError(rawErr),
      });
      this.closeSubscribers(job);
      this.removeJobDir(job);
    }
  }

  downloadAndConvert(job) {
    return new Promise((resolve, reject) => {
      const outputTemplate = path.join(job.workDir, '%(id)s.%(ext)s');
      const bitrateValue = job.bitrate.toUpperCase();
      const args = [
        '--no-playlist',
        '--no-warnings',
        '--newline',
        '--progress',
        '--extract-audio',
        '--audio-format',
        'mp3',
        '--audio-quality',
        bitrateValue,
        '--add-metadata',
        '--embed-thumbnail',
        '--convert-thumbnails',
        'jpg',
        ...(this.ffmpegBin && this.ffmpegBin !== 'ffmpeg'
          ? ['--ffmpeg-location', this.ffmpegBin]
          : []),
        '-o',
        outputTemplate,
        job.watchUrl,
      ];

      const child = spawn(this.ytdlpBin, args, {
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      job.childProcess = child;

      let stderrTail = '';
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Conversion timed out after 5 minutes.'));
      }, 5 * 60_000);

      const handleLine = (line) => {
        const dlMatch = line.match(/\[download\]\s+(\d+(?:\.\d+)?)%/);
        if (dlMatch) {
          const pct = Math.min(100, Math.max(0, Number(dlMatch[1])));
          const mapped = Math.round(12 + pct * 0.68);
          if (mapped > job.progress) {
            this.updateJob(job, { stage: 'downloading', progress: mapped });
          }
          return;
        }
        if (
          line.includes('[ExtractAudio]') ||
          line.includes('[Metadata]') ||
          line.includes('[EmbedThumbnail]')
        ) {
          this.updateJob(job, {
            stage: 'converting',
            progress: Math.max(job.progress, 86),
          });
        }
      };

      let outBuf = '';
      child.stdout.on('data', (chunk) => {
        outBuf += chunk.toString('utf8');
        const lines = outBuf.split(/\r?\n/);
        outBuf = lines.pop() ?? '';
        for (const line of lines) handleLine(line);
      });

      child.stderr.on('data', (chunk) => {
        stderrTail = (stderrTail + chunk.toString('utf8')).slice(-2000);
      });

      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        job.childProcess = null;
        reject(err);
      });

      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        job.childProcess = null;
        if (outBuf) handleLine(outBuf);
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(stderrTail || `yt-dlp exited with code ${code}`));
        }
      });
    });
  }

  updateJob(job, patch) {
    Object.assign(job, patch, { updatedAt: Date.now() });
    const snapshot = this.getSnapshot(job.id);
    for (const res of job.subscribers) {
      this.sendSse(res, snapshot);
    }
  }

  sendSse(res, payload) {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  }

  closeSubscribers(job) {
    for (const res of job.subscribers) {
      if (!res.writableEnded) {
        res.end();
      }
    }
    job.subscribers.clear();
  }

  killProcess(job) {
    if (job.childProcess && !job.childProcess.killed) {
      job.childProcess.kill('SIGTERM');
    }
  }

  removeJobDir(job) {
    try {
      fs.rmSync(job.workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }

  pruneExpiredJobs() {
    const cutoff = Date.now() - this.jobTtlMs;
    for (const [id, job] of this.jobs.entries()) {
      if (job.updatedAt < cutoff && job.stage !== 'downloading' && job.stage !== 'converting') {
        this.closeSubscribers(job);
        this.removeJobDir(job);
        this.jobs.delete(id);
      }
    }
  }
}
