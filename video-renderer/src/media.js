import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

const MP4_BRANDS = new Set([
  'avc1', 'isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42',
  'M4V ', 'MSNV', 'F4V ', 'dash',
]);

export function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      ...options,
    });
    let stdout = '';
    let stderr = '';
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk) => { stdout += chunk; });
    child.stderr?.on('data', (chunk) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${path.basename(command)} exited with code ${code}: ${stderr.trim()}`));
      }
    });
  });
}

export async function binaryVersion(command) {
  const { stdout, stderr } = await run(command, ['-version']);
  return (stdout || stderr).split(/\r?\n/, 1)[0].trim();
}

async function readTopLevelAtoms(filePath) {
  const file = await fs.open(filePath, 'r');
  try {
    const { size: fileSize } = await file.stat();
    const atoms = [];
    let offset = 0;
    while (offset + 8 <= fileSize) {
      const header = Buffer.alloc(16);
      const { bytesRead } = await file.read(header, 0, 8, offset);
      if (bytesRead !== 8) break;
      let atomSize = BigInt(header.readUInt32BE(0));
      const atomType = header.toString('ascii', 4, 8);
      let headerSize = 8;
      if (atomSize === 1n) {
        const extended = await file.read(header, 8, 8, offset + 8);
        if (extended.bytesRead !== 8) break;
        atomSize = header.readBigUInt64BE(8);
        headerSize = 16;
      } else if (atomSize === 0n) {
        atomSize = BigInt(fileSize) - BigInt(offset);
      }
      if (atomSize < BigInt(headerSize) || atomSize > BigInt(fileSize) - BigInt(offset)) break;
      atoms.push({ type: atomType, offset, size: atomSize });
      offset += Number(atomSize);
    }
    return atoms;
  } finally {
    await file.close();
  }
}

async function hasMp4FileType(filePath) {
  const file = await fs.open(filePath, 'r');
  try {
    const header = Buffer.alloc(32);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    if (bytesRead < 16 || header.toString('ascii', 4, 8) !== 'ftyp') return false;
    const brands = [header.toString('ascii', 8, 12)];
    for (let offset = 16; offset + 4 <= bytesRead; offset += 4) {
      brands.push(header.toString('ascii', offset, offset + 4));
    }
    return brands.some((brand) => MP4_BRANDS.has(brand));
  } finally {
    await file.close();
  }
}

function parseRate(value) {
  if (typeof value !== 'string') return 0;
  const [numerator, denominator] = value.split('/').map(Number);
  return denominator ? numerator / denominator : numerator;
}

export async function probeMp4(filePath) {
  if (!(await hasMp4FileType(filePath))) {
    throw new Error('Input is not an MP4 file');
  }
  const [{ stdout }, fileStat, atoms] = await Promise.all([
    run('ffprobe', [
      '-v', 'error', '-show_entries',
      'format=format_name,duration:stream=codec_type,codec_name,width,height,pix_fmt,avg_frame_rate,r_frame_rate',
      '-of', 'json', filePath,
    ]),
    fs.stat(filePath),
    readTopLevelAtoms(filePath),
  ]);
  const metadata = JSON.parse(stdout);
  const video = metadata.streams?.find((stream) => stream.codec_type === 'video');
  const audio = metadata.streams?.find((stream) => stream.codec_type === 'audio');
  if (!video || !Number.isFinite(Number(metadata.format?.duration))) {
    throw new Error('MP4 has no readable video stream or duration');
  }
  const moov = atoms.find((atom) => atom.type === 'moov');
  const mdat = atoms.find((atom) => atom.type === 'mdat');
  return {
    width: Number(video.width),
    height: Number(video.height),
    durationSeconds: Number(metadata.format.duration),
    videoCodec: video.codec_name ?? 'unknown',
    audioCodec: audio?.codec_name ?? 'none',
    pixFmt: video.pix_fmt ?? 'unknown',
    frameRate: parseRate(video.avg_frame_rate) || parseRate(video.r_frame_rate),
    fileSizeBytes: fileStat.size,
    hasFastStart: Boolean(moov && mdat && moov.offset < mdat.offset),
  };
}

export function assertCompliantProbe(probe, maxBytes) {
  const issues = [];
  if (probe.width !== 1080 || probe.height !== 1920) issues.push('dimensions must be 1080x1920');
  if (probe.videoCodec !== 'h264') issues.push('video codec must be h264');
  if (probe.audioCodec !== 'aac') issues.push('audio codec must be aac');
  if (probe.pixFmt !== 'yuv420p') issues.push('pixel format must be yuv420p');
  if (probe.frameRate < 23 || probe.frameRate > 60) issues.push('frame rate must be 23-60 fps');
  if (probe.durationSeconds < 3 || probe.durationSeconds > 60) issues.push('duration must be 3-60 seconds');
  if (probe.fileSizeBytes > maxBytes) issues.push(`file size exceeds ${maxBytes} bytes`);
  if (!probe.hasFastStart) issues.push('MP4 must have faststart metadata');
  if (issues.length) throw new Error(`Output failed ffprobe validation: ${issues.join('; ')}`);
}

function audioFilter(duration) {
  const fadeOutStart = Math.max(0, duration - 1);
  const fadeOutDuration = Math.min(1, duration);
  return [
    `atrim=duration=${duration}`,
    'asetpts=PTS-STARTPTS',
    'afade=t=in:st=0:d=0.4',
    `afade=t=out:st=${fadeOutStart}:d=${fadeOutDuration}`,
    'aresample=48000',
    'aformat=sample_fmts=fltp:channel_layouts=stereo',
  ].join(',');
}

export function buildFfmpegArgs({ frames, outputPath, fps, duration, audioPath, narrationPath, retry }) {
  const args = ['-hide_banner', '-loglevel', 'error', '-y'];
  const transitionMode = frames[0]?.transition ?? 'fade';
  const transitionDuration = frames.length > 1 && transitionMode !== 'none' ? 0.35 : 0;
  if (transitionDuration && frames.some((frame) =>
    !Number.isFinite(frame.duration) || frame.duration < transitionDuration)) {
    throw new Error(`Every scene must be at least ${transitionDuration} seconds for xfade transitions`);
  }
  for (let index = 0; index < frames.length; index += 1) {
    const sceneDuration = frames[index].duration;
    const inputDuration = sceneDuration +
      (index === frames.length - 1 ? transitionDuration * (frames.length - 1) : 0);
    args.push('-loop', '1', '-framerate', String(fps), '-t', String(inputDuration), '-i', frames[index].path);
  }

  const audioInputs = [];
  if (narrationPath) {
    args.push('-stream_loop', '-1', '-i', narrationPath);
    audioInputs.push({ index: frames.length + audioInputs.length, label: 'narration' });
  }
  if (audioPath) {
    args.push('-stream_loop', '-1', '-i', audioPath);
    audioInputs.push({ index: frames.length + audioInputs.length, label: 'music' });
  }
  if (audioInputs.length === 0) {
    args.push('-f', 'lavfi', '-t', String(duration), '-i', 'anullsrc=r=48000:cl=stereo');
  }

  const filters = [];
  for (let index = 0; index < frames.length; index += 1) {
    filters.push(
      `[${index}:v]scale=1080:1920:force_original_aspect_ratio=increase,` +
      `crop=1080:1920,setsar=1,fps=${fps},format=yuv420p,settb=AVTB,` +
      `setpts=PTS-STARTPTS[v${index}]`,
    );
  }
  if (frames.length === 1) {
    filters.push('[v0]null[vout]');
  } else if (transitionMode === 'none') {
    const inputs = frames.map((_frame, index) => `[v${index}]`).join('');
    filters.push(`${inputs}concat=n=${frames.length}:v=1:a=0[vout]`);
  } else {
    let previousLabel = 'v0';
    let accumulatedDuration = frames[0].duration;
    for (let index = 1; index < frames.length; index += 1) {
      const outputLabel = index === frames.length - 1 ? 'vout' : `x${index}`;
      const transitionName = transitionMode === 'slideleft' ? 'slideleft' : 'fade';
      const offset = accumulatedDuration - transitionDuration * index;
      if (offset < 0) {
        throw new Error('xfade offsets must be nonnegative');
      }
      filters.push(
        `[${previousLabel}][v${index}]xfade=transition=${transitionName}:` +
        `duration=${transitionDuration}:offset=${offset}[${outputLabel}]`,
      );
      previousLabel = outputLabel;
      accumulatedDuration += frames[index].duration;
    }
  }
  if (audioInputs.length === 0) {
    filters.push(`[${frames.length}:a]${audioFilter(duration)}[aout]`);
  } else if (audioInputs.length === 1) {
    filters.push(`[${audioInputs[0].index}:a]${audioFilter(duration)}[aout]`);
  } else {
    for (const input of audioInputs) {
      filters.push(`[${input.index}:a]${audioFilter(duration)}[a${input.label}]`);
    }
    filters.push('[anarration][amusic]amix=inputs=2:duration=first:dropout_transition=2,volume=2[aout]');
  }

  args.push(
    '-filter_complex', filters.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-t', String(duration),
    '-c:v', 'libx264', '-profile:v', 'main', '-level:v', '4.0',
    '-pix_fmt', 'yuv420p', '-r', String(fps),
    '-g', String(fps * 2), '-keyint_min', String(fps * 2),
    '-crf', retry ? '27' : '22',
    '-maxrate', retry ? '5M' : '8M',
    '-bufsize', retry ? '10M' : '16M',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    outputPath,
  );
  return args;
}

export async function encodeVideo(options) {
  await run('ffmpeg', buildFfmpegArgs(options));
}

export async function encodeWithinLimit(options, { encode = encodeVideo, probe = probeMp4 } = {}) {
  for (const retry of [false, true]) {
    await encode({ ...options, retry });
    const result = await probe(options.outputPath);
    if (result.fileSizeBytes > options.maxBytes) {
      if (!retry) continue;
      const error = new Error(`Rendered MP4 exceeds the ${options.maxBytes} byte size limit after one lower-bitrate retry`);
      error.status = 400;
      throw error;
    }
    assertCompliantProbe(result, options.maxBytes);
    return result;
  }
  throw new Error('MP4 encoding did not produce an output');
}

export async function extractCover(videoPath, coverPath) {
  await run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-ss', '0.5', '-i', videoPath, '-frames:v', '1', '-q:v', '2', coverPath,
  ]);
}
