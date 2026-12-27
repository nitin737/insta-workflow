import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import express from 'express';
import multer from 'multer';
import { loadAudioCatalog } from './audio.js';
import { binaryVersion, probeMp4 } from './media.js';
import { renderReel } from './render.js';

const DEFAULT_ROOT = path.join(os.tmpdir(), 'video-renderer');
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 52_428_800;
const RENDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function publicAddress(address) {
  try {
    return ipaddr.parse(address).range() === 'unicast';
  } catch {
    return false;
  }
}

async function getPublicAddress(hostname) {
  const literalFamily = isIP(hostname);
  const addresses = literalFamily
    ? [{ address: hostname, family: literalFamily }]
    : await dns.lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some(({ address }) => !publicAddress(address))) {
    throw new Error('URL host must resolve only to public IP addresses');
  }
  return addresses[0];
}

async function fetchProbeUrl(url, targetPath) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw Object.assign(new Error('url must be a valid HTTPS URL'), { status: 400 });
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw Object.assign(new Error('url must use HTTPS and cannot contain credentials'), { status: 400 });
  }
  let resolved;
  try {
    resolved = await getPublicAddress(parsed.hostname);
  } catch (error) {
    throw Object.assign(new Error(`Unsafe probe URL: ${error.message}`), { status: 400 });
  }

  await new Promise((resolve, reject) => {
    const request = https.get(parsed, {
      timeout: 20_000,
      lookup: (_hostname, options, callback) => {
        if (options?.all) return callback(null, [resolved]);
        return callback(null, resolved.address, resolved.family);
      },
    }, (response) => {
      if (response.statusCode < 200 || response.statusCode >= 300 ||
          response.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'video/mp4') {
        response.resume();
        reject(Object.assign(new Error('URL must return a successful video/mp4 response'), { status: 400 }));
        return;
      }
      const declaredLength = Number(response.headers['content-length']);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
        response.resume();
        reject(Object.assign(new Error('Probe URL exceeds the 100 MB input limit'), { status: 400 }));
        return;
      }
      let received = 0;
      const output = fs.open(targetPath, 'w');
      output.then(async (file) => {
        try {
          for await (const chunk of response) {
            received += chunk.length;
            if (received > MAX_UPLOAD_BYTES) throw new Error('Probe URL exceeds the 100 MB input limit');
            await file.write(chunk);
          }
          resolve();
        } catch (error) {
          reject(Object.assign(error, { status: 400 }));
        } finally {
          await file.close();
        }
      }).catch(reject);
    });
    request.on('timeout', () => request.destroy(new Error('Probe URL timed out')));
    request.on('error', reject);
  });
}

function safeEqual(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function sendError(response, error) {
  if (response.headersSent) return response.destroy();
  return response.status(error.status || 500).json({ error: error.message || 'Internal server error' });
}

export function createApp({
  token = process.env.VIDEO_RENDERER_TOKEN ?? '',
  rootDirectory = process.env.VIDEO_RENDERER_ARTIFACTS_DIR || DEFAULT_ROOT,
  audioDirectory = process.env.VIDEO_RENDERER_AUDIO_DIR || path.join(process.cwd(), 'assets', 'audio'),
  render = renderReel,
  getAudioCatalog = loadAudioCatalog,
  getBinaryVersion = binaryVersion,
  probe = probeMp4,
  startSweeper = true,
  sweepIntervalMs = 5 * 60 * 1000,
} = {}) {
  const app = express();
  const root = path.resolve(rootDirectory);
  const audioDir = path.resolve(audioDirectory);
  let busy = false;
  let audioCatalogPromise;

  app.disable('x-powered-by');
  app.use((request, _response, next) => {
    if (request.method === 'POST' && request.path === '/render-reel') {
      request.renderStartedAt = performance.now();
    }
    next();
  });
  app.use(express.json({ limit: '12mb' }));
  app.use((request, response, next) => {
    if (token && !safeEqual(request.get('X-Renderer-Token') ?? '', token)) {
      const body = { error: 'Invalid or missing X-Renderer-Token' };
      if (request.renderStartedAt !== undefined) {
        body.renderDurationMs = Math.max(1, Math.round(performance.now() - request.renderStartedAt));
      }
      return response.status(401).json(body);
    }
    return next();
  });

  const ensureRoot = () => fs.mkdir(root, { recursive: true });
  const getCatalog = () => {
    audioCatalogPromise ??= getAudioCatalog(audioDir);
    return audioCatalogPromise;
  };

  app.get('/health', async (_request, response) => {
    try {
      const [ffmpegVersion, ffprobeVersion] = await Promise.all([
        getBinaryVersion('ffmpeg'),
        getBinaryVersion('ffprobe'),
      ]);
      response.json({
        status: 'ok',
        service: 'video-renderer',
        ffmpegVersion,
        ffprobeVersion,
        busy,
        maxDurationSeconds: 60,
        maxOutputBytes: MAX_OUTPUT_BYTES,
      });
    } catch (error) {
      response.status(503).json({ error: `FFmpeg/ffprobe unavailable: ${error.message}` });
    }
  });

  app.get('/audio-tracks', async (_request, response) => {
    try {
      const items = (await getCatalog()).map(({ filePath: _filePath, ...item }) => item);
      response.json({ items });
    } catch (error) {
      sendError(response, error);
    }
  });

  app.post('/render-reel', async (request, response) => {
    const renderDurationMs = () => Math.max(1, Math.round(performance.now() - request.renderStartedAt));
    if (busy) {
      return response.status(429).json({
        error: 'video-renderer is busy; concurrency is limited to 1',
        renderDurationMs: renderDurationMs(),
      });
    }
    busy = true;
    const renderId = crypto.randomUUID();
    const directory = path.join(root, renderId);
    try {
      await ensureRoot();
      const audioCatalog = await getCatalog();
      const result = await render(request.body, { directory, audioCatalog });
      response.status(200).json({
        renderId,
        artifactUrl: `/artifacts/${renderId}`,
        coverUrl: `/artifacts/${renderId}/cover`,
        probe: result.probe,
        renderDurationMs: renderDurationMs(),
        audioTrackUsed: result.audioTrackUsed,
      });
    } catch (error) {
      await fs.rm(directory, { recursive: true, force: true }).catch(() => {});
      if (response.headersSent) return response.destroy();
      response.status(error.status || 500).json({
        error: error.message || 'Internal server error',
        renderDurationMs: renderDurationMs(),
      });
    } finally {
      busy = false;
    }
  });

  app.get('/artifacts/:renderId', async (request, response) => {
    if (!RENDER_ID_PATTERN.test(request.params.renderId)) return response.status(404).end();
    const filePath = path.join(root, request.params.renderId, 'render.mp4');
    try {
      const stat = await fs.stat(filePath);
      response.set({
        'Content-Type': 'video/mp4',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
      });
      const stream = createReadStream(filePath);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch {
      response.status(404).json({ error: 'Artifact not found or expired' });
    }
  });

  app.get('/artifacts/:renderId/cover', async (request, response) => {
    if (!RENDER_ID_PATTERN.test(request.params.renderId)) return response.status(404).end();
    const filePath = path.join(root, request.params.renderId, 'cover.jpg');
    try {
      const stat = await fs.stat(filePath);
      response.set({
        'Content-Type': 'image/jpeg',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
      });
      const stream = createReadStream(filePath);
      stream.on('error', () => response.destroy());
      stream.pipe(response);
    } catch {
      response.status(404).json({ error: 'Cover not found or expired' });
    }
  });

  app.delete('/artifacts/:renderId', async (request, response) => {
    if (!RENDER_ID_PATTERN.test(request.params.renderId)) return response.status(404).end();
    await fs.rm(path.join(root, request.params.renderId), { recursive: true, force: true });
    response.status(204).end();
  });

  const upload = multer({
    dest: root,
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 0 },
  }).single('file');
  app.post('/probe', async (request, response) => {
    await ensureRoot();
    upload(request, response, async (uploadError) => {
      let filePath = request.file?.path;
      try {
        if (uploadError) {
          throw Object.assign(new Error(uploadError.message), { status: 400 });
        }
        if (request.file) {
          if (request.file.mimetype !== 'video/mp4') {
            throw Object.assign(new Error('Multipart file must have content type video/mp4'), { status: 400 });
          }
        } else if (typeof request.body?.url === 'string') {
          filePath = path.join(root, `probe-${crypto.randomUUID()}.mp4`);
          await fetchProbeUrl(request.body.url, filePath);
        } else {
          throw Object.assign(new Error('Provide multipart field "file" or JSON { "url": "https://..." }'), { status: 400 });
        }
        response.json(await probe(filePath));
      } catch (error) {
        sendError(response, error.status ? error : Object.assign(error, { status: 400 }));
      } finally {
        if (filePath) await fs.rm(filePath, { force: true }).catch(() => {});
      }
    });
  });

  app.use((error, request, response, _next) => {
    if (request.renderStartedAt !== undefined && !response.headersSent) {
      return response.status(error.status || 500).json({
        error: error.message || 'Internal server error',
        renderDurationMs: Math.max(1, Math.round(performance.now() - request.renderStartedAt)),
      });
    }
    return sendError(response, error);
  });

  let sweepTimer;
  const sweepOldArtifacts = async () => {
    await ensureRoot();
    const expiry = Date.now() - 30 * 60 * 1000;
    const entries = await fs.readdir(root, { withFileTypes: true });
    await Promise.all(entries.map(async (entry) => {
      const entryPath = path.join(root, entry.name);
      const stat = await fs.stat(entryPath).catch(() => null);
      if (stat && stat.mtimeMs < expiry) await fs.rm(entryPath, { recursive: true, force: true });
    }));
  };
  if (startSweeper) {
    sweepOldArtifacts().catch(() => {});
    sweepTimer = setInterval(() => sweepOldArtifacts().catch(() => {}), sweepIntervalMs);
    sweepTimer.unref();
  }
  app.locals.close = () => clearInterval(sweepTimer);
  return app;
}

export { fetchProbeUrl, publicAddress };
