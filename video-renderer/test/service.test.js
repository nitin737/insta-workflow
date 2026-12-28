import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import test from 'node:test';
import { createServer } from 'node:http';
import { loadAudioCatalog } from '../src/audio.js';
import { createApp } from '../src/app.js';
import { buildFfmpegArgs, encodeWithinLimit } from '../src/media.js';
import { isolateSceneInDocument, normalizeRequest } from '../src/render.js';

const TEST_ROOT = path.join(process.cwd(), '.test-output');
const PROBE = {
  width: 1080,
  height: 1920,
  durationSeconds: 15,
  videoCodec: 'h264',
  audioCodec: 'aac',
  pixFmt: 'yuv420p',
  frameRate: 30,
  fileSizeBytes: 1024,
  hasFastStart: true,
};

async function startService(options = {}) {
  const rootDirectory = path.join(TEST_ROOT, `service-${Date.now()}-${Math.random()}`);
  const app = createApp({
    rootDirectory,
    audioDirectory: path.join(TEST_ROOT, 'no-audio'),
    startSweeper: false,
    getBinaryVersion: async (name) => `${name} version test`,
    getAudioCatalog: async () => [],
    ...options,
  });
  const server = createServer(app);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  return {
    app,
    rootDirectory,
    url: `http://127.0.0.1:${address.port}`,
    close: async () => {
      app.locals.close();
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await fs.rm(rootDirectory, { recursive: true, force: true });
    },
  };
}

test('requires a matching renderer token when configured, including health checks', async () => {
  const service = await startService({ token: 'secret-token' });
  try {
    assert.equal((await fetch(`${service.url}/health`)).status, 401);
    const renderResponse = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(renderResponse.status, 401);
    assert.ok((await renderResponse.json()).renderDurationMs > 0);
    const health = await fetch(`${service.url}/health`, {
      headers: { 'X-Renderer-Token': 'secret-token' },
    });
    assert.equal(health.status, 200);
    assert.equal((await health.json()).service, 'video-renderer');
  } finally {
    await service.close();
  }
});

test('serves an empty optional track catalog and rejects non-HTTPS probe URLs', async () => {
  const service = await startService();
  try {
    const tracks = await fetch(`${service.url}/audio-tracks`).then((response) => response.json());
    assert.deepEqual(tracks, { items: [] });
    const probe = await fetch(`${service.url}/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'http://example.com/video.mp4' }),
    });
    assert.equal(probe.status, 400);
    assert.match((await probe.json()).error, /HTTPS/);
  } finally {
    await service.close();
  }
});

test('passes multipart MP4 uploads to the probe and returns metadata', async () => {
  const service = await startService({
    probe: async (filePath) => {
      assert.equal((await fs.readFile(filePath)).toString(), 'fixture-mp4-bytes');
      return PROBE;
    },
  });
  try {
    const form = new FormData();
    form.append('file', new Blob(['fixture-mp4-bytes'], { type: 'video/mp4' }), 'fixture.mp4');
    const response = await fetch(`${service.url}/probe`, { method: 'POST', body: form });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), PROBE);
    let remainingFiles = ['upload'];
    for (let attempt = 0; attempt < 20 && remainingFiles.length; attempt += 1) {
      remainingFiles = await fs.readdir(service.rootDirectory);
      if (remainingFiles.length) await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.deepEqual(remainingFiles, []);
  } finally {
    await service.close();
  }
});

test('loads only manifest-listed bundled tracks with explicit license metadata', async () => {
  const audioDirectory = path.join(TEST_ROOT, `audio-${Date.now()}-${Math.random()}`);
  await fs.mkdir(audioDirectory, { recursive: true });
  try {
    await fs.writeFile(path.join(audioDirectory, 'bed.mp3'), 'audio bytes');
    await fs.writeFile(path.join(audioDirectory, 'unlisted.mp3'), 'not catalogued');
    await fs.writeFile(path.join(audioDirectory, 'tracks.json'), JSON.stringify([{
      id: 'calm-bed',
      label: 'Calm bed',
      mood: 'calm',
      file: 'bed.mp3',
      license: 'CC0 with required attribution',
    }]));
    const catalog = await loadAudioCatalog(audioDirectory, { readDuration: async () => 12.5 });
    assert.deepEqual(catalog.map(({ filePath: _filePath, ...item }) => item), [{
      id: 'calm-bed',
      label: 'Calm bed',
      mood: 'calm',
      durationSeconds: 12.5,
      license: 'CC0 with required attribution',
    }]);
  } finally {
    await fs.rm(audioDirectory, { recursive: true, force: true });
  }
});

test('removes artifacts older than thirty minutes during startup sweep', async () => {
  const rootDirectory = path.join(TEST_ROOT, `sweep-${Date.now()}-${Math.random()}`);
  const staleDirectory = path.join(rootDirectory, 'old-render');
  await fs.mkdir(staleDirectory, { recursive: true });
  await fs.writeFile(path.join(staleDirectory, 'render.mp4'), 'expired');
  const expiredAt = new Date(Date.now() - 31 * 60 * 1000);
  await fs.utimes(staleDirectory, expiredAt, expiredAt);
  const app = createApp({
    rootDirectory,
    audioDirectory: path.join(TEST_ROOT, 'no-audio'),
    startSweeper: true,
    getBinaryVersion: async (name) => `${name} version test`,
    getAudioCatalog: async () => [],
  });
  try {
    let remains = true;
    for (let attempt = 0; attempt < 20 && remains; attempt += 1) {
      remains = await fs.access(staleDirectory).then(() => true, () => false);
      if (remains) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(remains, false);
  } finally {
    app.locals.close();
    await fs.rm(rootDirectory, { recursive: true, force: true });
  }
});

test('periodically removes artifacts older than thirty minutes', async () => {
  const rootDirectory = path.join(TEST_ROOT, `periodic-sweep-${Date.now()}-${Math.random()}`);
  const app = createApp({
    rootDirectory,
    audioDirectory: path.join(TEST_ROOT, 'no-audio'),
    startSweeper: true,
    sweepIntervalMs: 20,
    getBinaryVersion: async (name) => `${name} version test`,
    getAudioCatalog: async () => [],
  });
  const staleDirectory = path.join(rootDirectory, 'old-render');
  try {
    await new Promise((resolve) => setTimeout(resolve, 10));
    await fs.mkdir(staleDirectory, { recursive: true });
    await fs.writeFile(path.join(staleDirectory, 'render.mp4'), 'expired');
    const expiredAt = new Date(Date.now() - 31 * 60 * 1000);
    await fs.utimes(staleDirectory, expiredAt, expiredAt);
    let remains = true;
    for (let attempt = 0; attempt < 50 && remains; attempt += 1) {
      remains = await fs.access(staleDirectory).then(() => true, () => false);
      if (remains) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    assert.equal(remains, false);
  } finally {
    app.locals.close();
    await fs.rm(rootDirectory, { recursive: true, force: true });
  }
});

test('returns 429 for a second render while the first render is active', async () => {
  let releaseRender;
  const renderStarted = new Promise((resolve) => {
    releaseRender = resolve;
  });
  let completeRender;
  const renderGate = new Promise((resolve) => {
    completeRender = resolve;
  });
  const service = await startService({
    render: async (_body, { directory }) => {
      await fs.mkdir(directory, { recursive: true });
      releaseRender();
      await renderGate;
      return { probe: PROBE, audioTrackUsed: 'silent' };
    },
  });
  try {
    const payload = {
      html: '<div id="slide-1"></div>',
      slideIds: ['slide-1'],
      sceneDurationsSeconds: [3],
      audioTrackId: 'none',
    };
    const firstRender = fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    await renderStarted;
    const health = await fetch(`${service.url}/health`).then((response) => response.json());
    assert.equal(health.busy, true);
    const secondRender = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    assert.equal(secondRender.status, 429);
    assert.ok((await secondRender.json()).renderDurationMs > 0);
    completeRender();
    const firstResponse = await firstRender;
    assert.equal(firstResponse.status, 200);
    const result = await firstResponse.json();
    assert.equal(result.audioTrackUsed, 'silent');
    assert.ok(result.renderDurationMs > 0);
  } finally {
    completeRender();
    await service.close();
  }
});

test('streams artifact bytes and deletes them idempotently', async () => {
  let renderId;
  const service = await startService({
    render: async (_body, { directory }) => {
      await fs.mkdir(directory, { recursive: true });
      renderId = path.basename(directory);
      await fs.writeFile(path.join(directory, 'render.mp4'), Buffer.from('mp4-bytes'));
      await fs.writeFile(path.join(directory, 'cover.jpg'), Buffer.from('jpeg-bytes'));
      return { probe: PROBE, audioTrackUsed: 'silent' };
    },
  });
  try {
    const response = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<div id="slide-1"></div>',
        slideIds: ['slide-1'],
        sceneDurationsSeconds: [3],
      }),
    });
    const result = await response.json();
    const artifact = await fetch(`${service.url}${result.artifactUrl}`);
    assert.equal(artifact.headers.get('content-type'), 'video/mp4');
    assert.equal(Buffer.from(await artifact.arrayBuffer()).toString(), 'mp4-bytes');
    const cover = await fetch(`${service.url}${result.coverUrl}`);
    assert.equal(cover.headers.get('content-type'), 'image/jpeg');
    assert.equal(Buffer.from(await cover.arrayBuffer()).toString(), 'jpeg-bytes');

    assert.equal((await fetch(`${service.url}/artifacts/${renderId}`, { method: 'DELETE' })).status, 204);
    assert.equal((await fetch(`${service.url}/artifacts/${renderId}`, { method: 'DELETE' })).status, 204);
    assert.equal((await fetch(`${service.url}${result.artifactUrl}`)).status, 404);
  } finally {
    await service.close();
  }
});

test('rejects invalid scene inputs and caps caller size limits at 50 MB', () => {
  assert.throws(() => normalizeRequest({
    html: '<main></main>',
    slideIds: ['one', 'two'],
    sceneDurationsSeconds: [2, 2],
  }), /slideIds must contain 3-8/);
  assert.throws(() => normalizeRequest({
    html: '<main></main>',
    slideIds: ['one', 'two'],
    sceneDurationsSeconds: [5, 5],
  }), /slideIds must contain 3-8/);
  assert.throws(() => normalizeRequest({
    html: '<main></main>',
    slideIds: Array.from({ length: 60 }, (_value, index) => `scene-${index}`),
    sceneDurationsSeconds: Array(60).fill(1),
  }), /slideIds must contain 3-8/);
  assert.throws(() => normalizeRequest({
    html: '<main></main>',
    slideIds: ['one', 'two', 'three'],
    sceneDurationsSeconds: [1, 2, 2],
  }), /between 2\.0 and 8\.0 seconds/);
  assert.throws(() => normalizeRequest({
    html: '<main></main>',
    slideIds: Array.from({ length: 8 }, (_value, index) => `scene-${index}`),
    sceneDurationsSeconds: Array(8).fill(8),
  }), /Total render duration must be between 3\.0 and 60\.0/);
  assert.deepEqual(normalizeRequest({
    html: '<main></main>',
    slideIds: ['one', 'two', 'three'],
    sceneDurationsSeconds: [2, 8, 8],
  }).durations, [2, 8, 8]);
  const normalized = normalizeRequest({
    html: '<main></main>',
    slideIds: ['one', 'two', 'three'],
    maxBytes: 100_000_000,
  });
  assert.equal(normalized.fps, 30);
  assert.equal(normalized.maxBytes, 52_428_800);
  assert.equal(normalized.duration, 20);
});

test('normalizes silent and bundled narration payloads and rejects unsupported TTS', () => {
  const base = {
    html: '<main></main>',
    slideIds: ['one', 'two', 'three'],
    sceneDurationsSeconds: [2, 2, 2],
  };
  assert.equal(normalizeRequest(base).narrationMode, 'silent');
  assert.equal(normalizeRequest({
    ...base,
    narrationMode: 'bundled',
    narrationTrackId: 'local-narration-1',
  }).narrationTrackId, 'local-narration-1');
  assert.throws(() => normalizeRequest({ ...base, narrationMode: 'tts' }), /TTS is unsupported/);
});

test('rejects scene counts and durations outside the contract at the HTTP boundary', async () => {
  const service = await startService();
  try {
    const tooManyScenes = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<main></main>',
        slideIds: Array.from({ length: 60 }, (_value, index) => `scene-${index}`),
        sceneDurationsSeconds: Array(60).fill(1),
      }),
    });
    assert.equal(tooManyScenes.status, 400);
    assert.match((await tooManyScenes.json()).error, /slideIds must contain 3-8/);

    const shortScenes = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<main></main>',
        slideIds: ['one', 'two', 'three'],
        sceneDurationsSeconds: [1, 2, 2],
      }),
    });
    assert.equal(shortScenes.status, 400);
    assert.match((await shortScenes.json()).error, /between 2\.0 and 8\.0 seconds/);
  } finally {
    await service.close();
  }
});

test('encodes once at the lower bitrate when the first output exceeds the size limit', async () => {
  const retries = [];
  const sizes = [52_428_801, 1000];
  const result = await encodeWithinLimit({
    outputPath: 'unused.mp4',
    maxBytes: 52_428_800,
  }, {
    encode: async ({ retry }) => retries.push(retry),
    probe: async () => ({ ...PROBE, fileSizeBytes: sizes.shift() }),
  });
  assert.deepEqual(retries, [false, true]);
  assert.equal(result.fileSizeBytes, 1000);
});

test('rejects an oversized retry and does not encode a third pass', async () => {
  const retries = [];
  await assert.rejects(encodeWithinLimit({
    outputPath: 'unused.mp4',
    maxBytes: 52_428_800,
  }, {
    encode: async ({ retry }) => retries.push(retry),
    probe: async () => ({ ...PROBE, fileSizeBytes: 52_428_801 }),
  }), /after one lower-bitrate retry/);
  assert.deepEqual(retries, [false, true]);
});

test('removes partial artifacts after a failed retry', async () => {
  const service = await startService({
    render: async (_body, { directory }) => {
      await fs.mkdir(directory, { recursive: true });
      await fs.writeFile(path.join(directory, 'render.mp4'), 'partial output');
      throw Object.assign(new Error('Rendered MP4 exceeds the 50 MB size limit after one lower-bitrate retry'), {
        status: 400,
      });
    },
  });
  try {
    const response = await fetch(`${service.url}/render-reel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<div id="slide-1"></div>',
        slideIds: ['slide-1'],
        sceneDurationsSeconds: [3],
      }),
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /50 MB size limit/);
    assert.deepEqual(await fs.readdir(service.rootDirectory), []);
  } finally {
    await service.close();
  }
});

test('supports the silent AAC input and transition-free FFmpeg assembly recipe', () => {
  const args = buildFfmpegArgs({
    frames: [
      { path: 'one.png', duration: 2, transition: 'none' },
      { path: 'two.png', duration: 2, transition: 'none' },
    ],
    outputPath: 'out.mp4',
    fps: 30,
    duration: 4,
    audioPath: null,
    retry: true,
  });
  assert.ok(args.includes('anullsrc=r=48000:cl=stereo'));
  const filterComplex = args[args.indexOf('-filter_complex') + 1];
  assert.match(filterComplex, /concat=n=2:v=1:a=0\[vout\]/);
  assert.ok(args.includes('-crf'));
  assert.equal(args[args.indexOf('-crf') + 1], '27');
  assert.equal(args[args.indexOf('-maxrate') + 1], '5M');
  assert.equal(args[args.indexOf('-bufsize') + 1], '10M');
  assert.ok(args.includes('+faststart'));
});

test('builds slideleft transitions and bundled AAC track assembly', () => {
  const args = buildFfmpegArgs({
    frames: [
      { path: 'one.png', duration: 1.5, transition: 'slideleft' },
      { path: 'two.png', duration: 2, transition: 'slideleft' },
    ],
    outputPath: 'out.mp4',
    fps: 30,
    duration: 3.5,
    audioPath: 'licensed-track.mp3',
    retry: false,
  });
  const filterComplex = args[args.indexOf('-filter_complex') + 1];
  assert.match(filterComplex, /xfade=transition=slideleft:duration=0\.35:offset=1\.15\[vout\]/);
  assert.ok(args.includes('-stream_loop'));
  assert.equal(args[args.indexOf('-stream_loop') + 1], '-1');
  assert.ok(args.includes('licensed-track.mp3'));
  assert.equal(args[args.indexOf('-c:a') + 1], 'aac');
  assert.equal(args[args.indexOf('-ar') + 1], '48000');
  assert.equal(args[args.indexOf('-ac') + 1], '2');
});

test('accounts for elapsed xfade transitions across unequal scenes', () => {
  const args = buildFfmpegArgs({
    frames: [
      { path: 'one.png', duration: 1.5, transition: 'fade' },
      { path: 'two.png', duration: 2.25, transition: 'fade' },
      { path: 'three.png', duration: 3, transition: 'fade' },
    ],
    outputPath: 'out.mp4',
    fps: 30,
    duration: 6.75,
    audioPath: null,
    retry: false,
  });
  const filterComplex = args[args.indexOf('-filter_complex') + 1];
  assert.match(filterComplex, /xfade=transition=fade:duration=0\.35:offset=1\.15\[x1\]/);
  assert.match(filterComplex, /xfade=transition=fade:duration=0\.35:offset=3\.05\[vout\]/);
  const inputDurations = args.flatMap((argument, index) =>
    argument === '-t' && args[index + 1] !== '6.75' ? [args[index + 1]] : []);
  assert.deepEqual(inputDurations, ['1.5', '2.25', '3.7']);
  assert.equal(args[args.indexOf('-t', args.indexOf('-filter_complex')) + 1], '6.75');
});

test('keeps xfade offsets nonnegative and rejects scenes shorter than the transition', () => {
  const args = buildFfmpegArgs({
    frames: [
      { path: 'one.png', duration: 0.35, transition: 'fade' },
      { path: 'two.png', duration: 0.35, transition: 'fade' },
    ],
    outputPath: 'out.mp4',
    fps: 30,
    duration: 0.7,
    audioPath: null,
    retry: false,
  });
  const filterComplex = args[args.indexOf('-filter_complex') + 1];
  assert.match(filterComplex, /xfade=transition=fade:duration=0\.35:offset=0\[vout\]/);
  assert.throws(() => buildFfmpegArgs({
    frames: [
      { path: 'one.png', duration: 0.34, transition: 'fade' },
      { path: 'two.png', duration: 0.35, transition: 'fade' },
    ],
    outputPath: 'out.mp4',
    fps: 30,
    duration: 0.69,
    audioPath: null,
    retry: false,
  }), /at least 0\.35 seconds for xfade transitions/);
});

test('keeps parent .slide-wrapper visible when isolating nested .slide-inner#slide-N', () => {
  const makeStyle = () => {
    const map = new Map();
    return {
      map,
      setProperty(prop, value, priority) {
        map.set(prop, priority ? `${value} !${priority}` : value);
      },
    };
  };
  const makeScene = (num) => {
    const wrapper = { id: `slide-${num}-wrap`, style: makeStyle() };
    const inner = {
      id: `slide-${num}`,
      style: makeStyle(),
      closest: (selector) => (selector === '.slide-wrapper' ? wrapper : null),
    };
    return { wrapper, inner };
  };
  const scenes = [makeScene(1), makeScene(2), makeScene(3)];
  const prevDocument = globalThis.document;
  const prevCss = globalThis.CSS;
  globalThis.CSS = { escape: (value) => value };
  globalThis.document = {
    getElementById: (id) => scenes.find((s) => s.inner.id === id)?.inner ?? null,
    querySelector: () => null,
    querySelectorAll: (selector) => (selector === '.slide-wrapper' ? scenes.map((s) => s.wrapper) : []),
  };
  try {
    const found = isolateSceneInDocument({ id: 'slide-2', sceneIndex: 1, totalScenes: 3 });
    assert.equal(found, true);
    assert.equal(scenes[0].wrapper.style.map.get('display'), 'none !important');
    assert.equal(scenes[1].wrapper.style.map.get('display'), 'flex !important');
    assert.equal(scenes[2].wrapper.style.map.get('display'), 'none !important');
    assert.equal(scenes[1].wrapper.style.map.get('width'), '1080px !important');
    assert.equal(scenes[1].wrapper.style.map.get('height'), '1920px !important');
    assert.equal(scenes[1].inner.style.map.get('width'), '1080px !important');
    assert.equal(scenes[1].inner.style.map.get('height'), '1920px !important');
  } finally {
    globalThis.document = prevDocument;
    globalThis.CSS = prevCss;
  }
});
