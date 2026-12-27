import fs from 'node:fs/promises';
import path from 'node:path';
import { probeMp4, run } from './media.js';

const AUDIO_EXTENSIONS = new Set(['.aac', '.m4a', '.mp3', '.ogg', '.wav', '.flac']);

export async function loadAudioCatalog(audioDirectory, {
  readDuration = async (filePath) => {
    const { stdout } = await run('ffprobe', [
      '-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath,
    ]);
    return Number(stdout.trim());
  },
} = {}) {
  await fs.mkdir(audioDirectory, { recursive: true });
  const manifestPath = path.join(audioDirectory, 'tracks.json');
  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw new Error(`Could not read audio track manifest: ${error.message}`);
  }
  if (!Array.isArray(manifest)) throw new Error('Audio track manifest must be a JSON array');
  const entries = [];
  const ids = new Set();
  for (const item of manifest) {
    if (!item || typeof item.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(item.id) ||
        typeof item.file !== 'string' || path.basename(item.file) !== item.file ||
        typeof item.label !== 'string' || !item.label.trim() ||
        typeof item.mood !== 'string' || !item.mood.trim() ||
        typeof item.license !== 'string' || !item.license.trim()) {
      throw new Error('Each audio track needs safe id/file plus label, mood, and license strings');
    }
    const extension = path.extname(item.file).toLowerCase();
    if (!AUDIO_EXTENSIONS.has(extension) || ids.has(item.id)) {
      throw new Error(`Audio track "${item.id}" has an unsupported file or duplicate id`);
    }
    ids.add(item.id);
    const filePath = path.join(audioDirectory, item.file);
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error(`Audio track file "${item.file}" is not a file`);
    const durationSeconds = await readDuration(filePath);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error(`Audio track "${item.id}" has invalid metadata`);
    }
    entries.push({
      id: item.id,
      label: item.label,
      mood: item.mood,
      durationSeconds,
      license: item.license,
      filePath,
    });
  }
  return entries;
}
