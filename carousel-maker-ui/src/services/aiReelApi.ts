import { getInstaApiBaseUrl } from './instaApi';

export type AiReelCatalog = {
  version: string;
  creationModes: string[];
  durationSeconds: number[];
  aspectRatios: string[];
  resolutions: string[];
  fps: number[];
  visualStyles: string[];
  sceneCounts: number[];
  transitions: string[];
  cameraMotion: string[];
  narration: string[];
  subtitles: string[];
};

const json = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'message' in data
      ? String(data.message)
      : `AI Reel request failed (${response.status}).`;
    throw new Error(message);
  }
  return data;
};

export const fetchAiReelCatalog = async (baseUrl?: string): Promise<AiReelCatalog> =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/capabilities`) as Promise<AiReelCatalog>;

export const resolveAiReelStoryboard = async (
  configuration: Record<string, unknown>,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/fixtures/resolve`, {
    method: 'POST',
    body: JSON.stringify({ configuration }),
  }) as Promise<{ storyboard: unknown }>;

export const createAiReelProject = async (
  name: string,
  state: Record<string, unknown>,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/projects`, {
    method: 'POST',
    body: JSON.stringify({ name, state }),
  }) as Promise<{ id: string; version: number }>;

export const approveAiReelStoryboard = async (
  projectId: string,
  approval: Record<string, unknown>,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/projects/${encodeURIComponent(projectId)}/snapshots`, {
    method: 'POST',
    body: JSON.stringify({ approval }),
  });
