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
    const message = data && typeof data === 'object'
      ? ('error' in data ? String(data.error) : 'message' in data ? String(data.message) : null)
      : null;
    throw new Error(message ?? `AI Reel request failed (${response.status}).`);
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

export const updateAiReelProject = async (
  projectId: string,
  version: number,
  state: Record<string, unknown>,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/projects/${encodeURIComponent(projectId)}`, {
    method: 'PUT',
    body: JSON.stringify({ version, state }),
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

export type AiReelExport = {
  reelJobId: string;
  previewUrl: string;
  downloadUrl: string;
  coverUrl?: string;
  durationSeconds?: number;
  videoSizeBytes?: number;
};

export const createAiReelJob = async (
  projectId: string,
  instagramAccountId?: string,
  brandKitId?: string,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/projects/${encodeURIComponent(projectId)}/jobs`, {
    method: 'POST',
    body: JSON.stringify({ ...(instagramAccountId ? { instagramAccountId } : {}), ...(brandKitId ? { brandKitId } : {}) }),
  }) as Promise<{ id: string }>;

export const composeAiReelJob = async (
  jobId: string,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/jobs/${encodeURIComponent(jobId)}/compose`, {
    method: 'POST',
  }) as Promise<AiReelExport>;

export const queueAiReelJob = async (
  jobId: string,
  instagramAccountId: string,
  brandKitId?: string,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/jobs/${encodeURIComponent(jobId)}/queue`, {
    method: 'POST',
    body: JSON.stringify({ instagramAccountId, ...(brandKitId ? { brandKitId } : {}) }),
  }) as Promise<{ reelJobId: string; instagramAccountId: string; queued: boolean }>;
