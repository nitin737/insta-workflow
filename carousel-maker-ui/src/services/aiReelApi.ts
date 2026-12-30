import { getInstaApiBaseUrl } from './instaApi';
import type { AiReelPolicyCheck, AiReelPolicyResult, AiReelPolicyStatus } from '../utils/aiReelPolicy';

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

export class AiReelApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly policyResult?: AiReelPolicyResult;

  constructor(message: string, status: number, code?: string, policyResult?: AiReelPolicyResult) {
    super(message);
    this.name = 'AiReelApiError';
    this.status = status;
    this.code = code;
    this.policyResult = policyResult;
  }
}

const parsePolicyResult = (data: unknown): AiReelPolicyResult | undefined => {
  if (!data || typeof data !== 'object' || !('checks' in data) || !Array.isArray(data.checks)) {
    return undefined;
  }
  const record = data as Record<string, unknown>;
  return {
    phase: typeof record.phase === 'string' ? record.phase : null,
    policyVersion: typeof record.policyVersion === 'string' ? record.policyVersion : 'local-ai-reel-policy-1',
    status: (typeof record.status === 'string' ? record.status : 'FAIL') as AiReelPolicyStatus,
    code: typeof record.code === 'string' ? record.code : 'POLICY_BLOCKED',
    blocked: Boolean(record.blocked),
    error: typeof record.error === 'string' ? record.error : null,
    checks: record.checks as AiReelPolicyCheck[],
  };
};

const json = async (url: string, init?: RequestInit) => {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === 'object'
      ? ('error' in data && data.error ? String(data.error) : 'message' in data && data.message ? String(data.message) : null)
      : null;
    const code = data && typeof data === 'object' && 'code' in data && typeof data.code === 'string'
      ? data.code
      : undefined;
    throw new AiReelApiError(
      message ?? `AI Reel request failed (${response.status}).`,
      response.status,
      code,
      parsePolicyResult(data),
    );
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

export const fetchAiReelJobPolicy = async (
  jobId: string,
  baseUrl?: string,
) =>
  json(`${getInstaApiBaseUrl(baseUrl)}/api/v1/ai-reels/jobs/${encodeURIComponent(jobId)}/policy`) as Promise<AiReelPolicyResult>;

export const runAiReelPolicyCheck = async (
  jobId: string,
  phase: 'PRE_ASSET' | 'PRE_EXPORT' | 'QUEUE_HANDOFF' = 'PRE_EXPORT',
  options?: { instagramAccountId?: string; brandKitId?: string; baseUrl?: string },
) =>
  json(`${getInstaApiBaseUrl(options?.baseUrl)}/api/v1/ai-reels/jobs/${encodeURIComponent(jobId)}/policy/check`, {
    method: 'POST',
    body: JSON.stringify({
      phase,
      ...(options?.instagramAccountId ? { instagramAccountId: options.instagramAccountId } : {}),
      ...(options?.brandKitId ? { brandKitId: options.brandKitId } : {}),
    }),
  }) as Promise<AiReelPolicyResult>;
