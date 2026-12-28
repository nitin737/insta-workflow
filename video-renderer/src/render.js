import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { encodeWithinLimit, extractCover } from './media.js';

const HTML_MAX_BYTES = 10 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 52_428_800;
const DEFAULT_DURATION_SECONDS = 20;
const OUTRO_DURATION_SECONDS = 2.5;

function makeError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeRequest(body) {
  if (!body || typeof body.html !== 'string' || Buffer.byteLength(body.html) > HTML_MAX_BYTES) {
    throw makeError(`html is required and must be at most ${HTML_MAX_BYTES} bytes`);
  }
  if (!Array.isArray(body.slideIds) || body.slideIds.length < 3 || body.slideIds.length > 8 ||
      body.slideIds.some((id) => typeof id !== 'string' || id.length === 0 || id.length > 200)) {
    throw makeError('slideIds must contain 3-8 non-empty strings');
  }
  const fps = body.fps === undefined ? 30 : body.fps;
  if (!Number.isInteger(fps) || fps < 23 || fps > 60) {
    throw makeError('fps must be an integer between 23 and 60');
  }
  const transition = body.transition ?? 'fade';
  if (!['fade', 'slideleft', 'none'].includes(transition)) {
    throw makeError('transition must be fade, slideleft, or none');
  }
  const hasOutro = body.outroHtml !== undefined && body.outroHtml !== null;
  if (hasOutro && (typeof body.outroHtml !== 'string' || Buffer.byteLength(body.outroHtml) > HTML_MAX_BYTES)) {
    throw makeError('outroHtml must be a string of at most 10 MB');
  }
  const requestedLimit = body.maxBytes === undefined ? MAX_OUTPUT_BYTES : body.maxBytes;
  if (!Number.isSafeInteger(requestedLimit) || requestedLimit <= 0) {
    throw makeError('maxBytes must be a positive integer');
  }
  const maxBytes = Math.min(requestedLimit, MAX_OUTPUT_BYTES);

  let durations;
  if (body.sceneDurationsSeconds === undefined) {
    const availableDuration = DEFAULT_DURATION_SECONDS - (hasOutro ? OUTRO_DURATION_SECONDS : 0);
    durations = body.slideIds.map(() => availableDuration / body.slideIds.length);
  } else {
    if (!Array.isArray(body.sceneDurationsSeconds) ||
        body.sceneDurationsSeconds.length !== body.slideIds.length ||
        body.sceneDurationsSeconds.some((value) => !Number.isFinite(value) || value < 2 || value > 8)) {
      throw makeError('sceneDurationsSeconds must have one duration between 2.0 and 8.0 seconds per slideId');
    }
    durations = [...body.sceneDurationsSeconds];
  }
  if (hasOutro) durations.push(OUTRO_DURATION_SECONDS);
  if (durations.some((value) => value < 2 || value > 8)) {
    throw makeError('Every scene duration must be between 2.0 and 8.0 seconds');
  }

  const duration = durations.reduce((sum, item) => sum + item, 0);
  if (duration < 3 || duration > 60) {
    throw makeError('Total render duration must be between 3.0 and 60.0 seconds');
  }
  const audioTrackId = body.audioTrackId ?? 'none';
  if (typeof audioTrackId !== 'string' || audioTrackId.length > 128) {
    throw makeError('audioTrackId must be a string');
  }
  const narrationMode = body.narrationMode ?? 'silent';
  if (!['silent', 'bundled'].includes(narrationMode)) {
    throw makeError('Narration TTS is unsupported; narrationMode must be silent or bundled');
  }
  const narrationTrackId = body.narrationTrackId ?? 'silent';
  if (typeof narrationTrackId !== 'string' || narrationTrackId.length > 128) {
    throw makeError('narrationTrackId must be a string');
  }
  if (narrationMode === 'bundled' && narrationTrackId === 'silent') {
    throw makeError('bundled narrationMode requires a narrationTrackId');
  }
  return {
    html: body.html,
    slideIds: [...body.slideIds],
    outroHtml: hasOutro ? body.outroHtml : null,
    durations,
    transition,
    fps,
    maxBytes,
    duration,
    audioTrackId,
    narrationMode,
    narrationTrackId: narrationMode === 'silent' ? 'silent' : narrationTrackId,
  };
}

function isolateSceneInDocument({ id, sceneIndex, totalScenes }) {
  const byId = document.getElementById(id) ??
    document.querySelector(`[data-slide-id="${CSS.escape(id)}"]`);
  const wrappers = [...document.querySelectorAll('.slide-wrapper')];
  let target = byId ?? wrappers[sceneIndex] ?? null;
  if (!target && totalScenes === 1) target = document.querySelector('.reel-stage, .story-stage, body');
  if (!target) return false;
  const targetWrapper = target.closest('.slide-wrapper') ?? target;
  for (const wrapper of wrappers) wrapper.style.setProperty('display', wrapper === targetWrapper ? 'flex' : 'none', 'important');
  targetWrapper.style.setProperty('width', '1080px', 'important');
  targetWrapper.style.setProperty('height', '1920px', 'important');
  targetWrapper.style.setProperty('min-width', '1080px', 'important');
  targetWrapper.style.setProperty('min-height', '1920px', 'important');
  targetWrapper.style.setProperty('max-width', '1080px', 'important');
  targetWrapper.style.setProperty('max-height', '1920px', 'important');
  targetWrapper.style.setProperty('overflow', 'hidden', 'important');
  targetWrapper.style.setProperty('margin', '0', 'important');
  if (target !== targetWrapper) {
    target.style.setProperty('width', '1080px', 'important');
    target.style.setProperty('height', '1920px', 'important');
    target.style.setProperty('min-width', '1080px', 'important');
    target.style.setProperty('min-height', '1920px', 'important');
    target.style.setProperty('overflow', 'hidden', 'important');
  }
  return true;
}

async function screenshotScenes(browser, request, directory) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.route('**/*', (route) => {
    const protocol = new URL(route.request().url()).protocol;
    if (['about:', 'data:', 'blob:'].includes(protocol)) return route.continue();
    return route.abort();
  });
  const frames = [];
  try {
    await page.setContent(request.html, { waitUntil: 'domcontentloaded' });
    await page.addStyleTag({ content: `
      html, body { width:1080px!important; height:1920px!important; min-width:1080px!important;
        min-height:1920px!important; margin:0!important; overflow:hidden!important; }
      *, *::before, *::after { animation:none!important; transition:none!important; }
    ` });

    for (let index = 0; index < request.slideIds.length; index += 1) {
      const framePath = path.join(directory, `frame-${index}.png`);
      const resolved = await page.evaluate(
        isolateSceneInDocument,
        { id: request.slideIds[index], sceneIndex: index, totalScenes: request.slideIds.length },
      );
      if (!resolved) throw makeError(`Unable to find HTML frame for slideId "${request.slideIds[index]}"`);
      await page.screenshot({ path: framePath, type: 'png' });
      frames.push({ path: framePath, duration: request.durations[index], transition: request.transition });
    }

    if (request.outroHtml !== null) {
      const outroPath = path.join(directory, 'outro.png');
      await page.setContent(request.outroHtml, { waitUntil: 'domcontentloaded' });
      await page.addStyleTag({ content: `
        html, body { width:1080px!important; height:1920px!important; margin:0!important; overflow:hidden!important; }
        *, *::before, *::after { animation:none!important; transition:none!important; }
      ` });
      await page.screenshot({ path: outroPath, type: 'png' });
      frames.push({ path: outroPath, duration: OUTRO_DURATION_SECONDS, transition: request.transition });
    }
    return frames;
  } finally {
    await page.close();
  }
}

export async function renderReel(body, { directory, audioCatalog }) {
  const request = normalizeRequest(body);
  await fs.mkdir(directory, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  let audioTrackUsed = 'silent';
  let audioPath = null;
  let narrationPath = null;
  try {
    if (request.audioTrackId !== 'none') {
      const track = audioCatalog.find((item) => item.id === request.audioTrackId);
      if (!track) throw makeError(`Unknown audioTrackId "${request.audioTrackId}"`);
      audioTrackUsed = track.id;
      audioPath = track.filePath;
    }
    if (request.narrationMode === 'bundled') {
      const track = audioCatalog.find((item) => item.id === request.narrationTrackId);
      if (!track) throw makeError(`Unknown narrationTrackId "${request.narrationTrackId}"`);
      narrationPath = track.filePath;
    }
    const frames = await screenshotScenes(browser, request, directory);
    const videoPath = path.join(directory, 'render.mp4');
    const coverPath = path.join(directory, 'cover.jpg');
    const probe = await encodeWithinLimit({
      frames,
      outputPath: videoPath,
      fps: request.fps,
      duration: request.duration,
      audioPath,
      narrationPath,
      maxBytes: request.maxBytes,
    });
    await extractCover(videoPath, coverPath);
    return { probe, videoPath, coverPath, audioTrackUsed };
  } finally {
    await browser.close();
  }
}

export { MAX_OUTPUT_BYTES, isolateSceneInDocument, normalizeRequest };
