import {
  DEFAULT_QUEUE_TIMEOUT_MS,
  DEFAULT_REQUEST_TIMEOUT_MS,
  InstaApiError,
  buildHttpError,
  getInstaApiBaseUrl,
  type CarouselJob,
  type DeckFormat,
} from './instaApi.ts';
import type {
  AutoQueueSlotState,
  AutoQueueTopicSource,
  AutoQueueTopicStatus,
  RotationEntry,
} from '../utils/autoQueueHelpers.ts';

export interface AutoQueueSchedule {
  id: string;
  tenantId: number;
  instagramAccountId: string;
  accountHandle: string | null;
  brandKitId: string | null;
  enabled: boolean;
  timezone: string;
  slotTimes: string[];
  generateAtTime: string;
  rotation: RotationEntry[];
  rotationCursor: number;
  nextGenerateAt: string;
  nextSlotTimes: string[];
  autoCrossPostToThreads?: boolean;
  threadsAccountId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertAutoQueueSchedulePayload {
  brandKitId: string | null;
  enabled: boolean;
  timezone: string;
  slotTimes: string[];
  generateAtTime: string;
  rotation: RotationEntry[];
  rotationCursor?: number;
  autoCrossPostToThreads?: boolean;
  threadsAccountId?: string | null;
}

export interface AutoQueueTopic {
  id: string;
  tenantId: number;
  instagramAccountId: string | null;
  topic: string;
  pillar: string | null;
  tone: string | null;
  deckFormat: DeckFormat;
  slideCount: number | null;
  status: AutoQueueTopicStatus;
  usedJobId: string | null;
  sortOrder: number;
  source: AutoQueueTopicSource;
  createdAt: string;
  updatedAt: string;
}

export interface InventedTopicItem {
  topic: string;
  pillar: string;
  tone: string;
  deckFormat: DeckFormat;
  slideCount: number;
  savedTopicId: string | null;
}

export interface AutoQueueSlot {
  id: string;
  scheduleId: string;
  instagramAccountId: string;
  accountHandle: string | null;
  scheduledAt: string;
  slotLabel: string;
  slotState: AutoQueueSlotState;
  sourceKind: string | null;
  deckFormat: DeckFormat | null;
  pillar: string | null;
  tone: string | null;
  slideCount: number | null;
  rotationIndex: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  overdue: boolean;
  jobId: string | null;
  job: CarouselJob | null;
  createdAt: string;
  updatedAt: string;
}

export interface AutoQueueRequestOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const requestJson = async <T>(
  path: string,
  init: RequestInit,
  options: AutoQueueRequestOptions = {},
): Promise<T> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const timeoutMs = options.timeoutMs ?? DEFAULT_QUEUE_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const forwardAbort = () => controller.abort(options.signal?.reason);
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort(options.signal.reason);
    } else {
      options.signal.addEventListener('abort', forwardAbort, { once: true });
    }
  }

  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw await buildHttpError(response);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } catch (err: unknown) {
    if (err instanceof InstaApiError) {
      throw err;
    }
    if (timedOut) {
      throw new InstaApiError(`Request timed out after ${Math.round(timeoutMs / 1000)}s.`, 'TIMEOUT');
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new InstaApiError(
      err instanceof Error ? err.message : 'Unable to reach insta-api.',
      'NETWORK',
    );
  } finally {
    globalThis.clearTimeout(timer);
    options.signal?.removeEventListener('abort', forwardAbort);
  }
};

export const fetchAutoQueueSchedules = (options?: AutoQueueRequestOptions) =>
  requestJson<AutoQueueSchedule[]>('/api/v1/auto-queue/schedules', { method: 'GET' }, options);

export const upsertAutoQueueSchedule = (
  instagramAccountId: string,
  payload: UpsertAutoQueueSchedulePayload,
  options?: AutoQueueRequestOptions,
) =>
  requestJson<AutoQueueSchedule>(
    `/api/v1/auto-queue/schedules/${encodeURIComponent(instagramAccountId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    options,
  );

export const toggleAutoQueueSchedule = (
  instagramAccountId: string,
  enabled: boolean,
  options?: AutoQueueRequestOptions,
) =>
  requestJson<AutoQueueSchedule>(
    `/api/v1/auto-queue/schedules/${encodeURIComponent(instagramAccountId)}/enabled`,
    { method: 'PATCH', body: JSON.stringify({ enabled }) },
    options,
  );

export const triggerAutoQueueSchedule = (
  instagramAccountId: string,
  date?: string,
  options?: AutoQueueRequestOptions,
) => {
  const query = date ? `?date=${encodeURIComponent(date)}` : '';
  return requestJson<AutoQueueSlot[]>(
    `/api/v1/auto-queue/schedules/${encodeURIComponent(instagramAccountId)}/trigger-next${query}`,
    { method: 'POST' },
    options,
  );
};

export const fetchAutoQueueSlots = (
  params: { from?: string; to?: string; tz?: string; instagramAccountId?: string | null } = {},
  options?: AutoQueueRequestOptions,
) => {
  const search = new URLSearchParams();
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.tz) search.set('tz', params.tz);
  if (params.instagramAccountId) search.set('instagramAccountId', params.instagramAccountId);
  const qs = search.toString();
  return requestJson<AutoQueueSlot[]>(
    `/api/v1/auto-queue/slots${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    options,
  );
};

export const skipAutoQueueSlot = (slotId: string, options?: AutoQueueRequestOptions) =>
  requestJson<AutoQueueSlot>(
    `/api/v1/auto-queue/slots/${encodeURIComponent(slotId)}/skip`,
    { method: 'POST' },
    options,
  );

export const regenerateAutoQueueSlot = (slotId: string, options?: AutoQueueRequestOptions) =>
  requestJson<AutoQueueSlot>(
    `/api/v1/auto-queue/slots/${encodeURIComponent(slotId)}/regenerate`,
    { method: 'POST' },
    options,
  );

export const inventAndGenerateAutoQueueSlot = (
  slotId: string,
  options?: AutoQueueRequestOptions,
) =>
  requestJson<AutoQueueSlot>(
    `/api/v1/auto-queue/slots/${encodeURIComponent(slotId)}/invent-and-generate`,
    { method: 'POST' },
    { timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS, ...options },
  );

export const fetchAutoQueueTopics = (
  params: {
    status?: AutoQueueTopicStatus | '';
    deckFormat?: DeckFormat | '';
    instagramAccountId?: string | null;
  } = {},
  options?: AutoQueueRequestOptions,
) => {
  const search = new URLSearchParams();
  if (params.status) search.set('status', params.status);
  if (params.deckFormat) search.set('deckFormat', params.deckFormat);
  if (params.instagramAccountId) search.set('instagramAccountId', params.instagramAccountId);
  const qs = search.toString();
  return requestJson<AutoQueueTopic[]>(
    `/api/v1/auto-queue/topics${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
    options,
  );
};

export const createAutoQueueTopics = (
  payload: {
    items: Array<{
      topic: string;
      pillar?: string | null;
      tone?: string | null;
      deckFormat?: DeckFormat;
      slideCount?: number | null;
      instagramAccountId?: string | null;
    }>;
    instagramAccountId?: string | null;
    pillar?: string | null;
    tone?: string | null;
    deckFormat?: DeckFormat;
    slideCount?: number | null;
  },
  options?: AutoQueueRequestOptions,
) =>
  requestJson<AutoQueueTopic[]>(
    '/api/v1/auto-queue/topics',
    { method: 'POST', body: JSON.stringify(payload) },
    options,
  );

export const inventAutoQueueTopics = (
  payload: {
    deckFormat: DeckFormat;
    pillar: string;
    tone: string;
    count: number;
    slideCount?: number;
    instagramAccountId?: string | null;
    persist?: boolean;
  },
  options?: AutoQueueRequestOptions,
) =>
  requestJson<InventedTopicItem[]>(
    '/api/v1/auto-queue/topics/invent',
    { method: 'POST', body: JSON.stringify(payload) },
    { timeoutMs: DEFAULT_REQUEST_TIMEOUT_MS, ...options },
  );

export const deleteAutoQueueTopic = (topicId: string, options?: AutoQueueRequestOptions) =>
  requestJson<void>(
    `/api/v1/auto-queue/topics/${encodeURIComponent(topicId)}`,
    { method: 'DELETE' },
    options,
  );

export interface PatchAutoQueueTopicPayload {
  topic?: string;
  pillar?: string | null;
  tone?: string | null;
  deckFormat?: DeckFormat;
  slideCount?: number | null;
  status?: AutoQueueTopicStatus;
  sortOrder?: number;
}

export interface TopicOrderSwapPatch {
  topicId: string;
  sortOrder: number;
}

/**
 * Computes PATCH payloads to move a pending topic up (`-1`) or down (`1`).
 * Swaps `sortOrder` directly when distinct; re-normalizes colliding values
 * monotonically so persisted ordering always reflects the swap.
 */
export const computeTopicOrderSwapPatches = <
  T extends { id: string; sortOrder: number },
>(
  orderedPendingTopics: readonly T[],
  index: number,
  direction: -1 | 1,
): TopicOrderSwapPatch[] | null => {
  const targetIndex = index + direction;
  if (
    index < 0 ||
    index >= orderedPendingTopics.length ||
    targetIndex < 0 ||
    targetIndex >= orderedPendingTopics.length
  ) {
    return null;
  }

  const current = orderedPendingTopics[index];
  const target = orderedPendingTopics[targetIndex];

  if (current.sortOrder !== target.sortOrder) {
    return [
      { topicId: current.id, sortOrder: target.sortOrder },
      { topicId: target.id, sortOrder: current.sortOrder },
    ];
  }

  const swapped = [...orderedPendingTopics];
  swapped[index] = target;
  swapped[targetIndex] = current;

  const baseOrder = Math.min(...orderedPendingTopics.map((item) => item.sortOrder));
  const patches: TopicOrderSwapPatch[] = [];
  let prevOrder = baseOrder - 1;

  for (let i = 0; i < swapped.length; i += 1) {
    const item = swapped[i];
    const desired = i === 0 ? baseOrder : Math.max(prevOrder + 1, item.sortOrder);
    prevOrder = desired;
    if (desired !== item.sortOrder) {
      patches.push({ topicId: item.id, sortOrder: desired });
    }
  }

  return patches;
};

export const patchAutoQueueTopic = (
  topicId: string,
  patch: PatchAutoQueueTopicPayload,
  options?: AutoQueueRequestOptions,
) =>
  requestJson<AutoQueueTopic>(
    `/api/v1/auto-queue/topics/${encodeURIComponent(topicId)}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
    options,
  );

export const patchAutoQueueTopicStatus = (
  topicId: string,
  status: AutoQueueTopicStatus,
  options?: AutoQueueRequestOptions,
) => patchAutoQueueTopic(topicId, { status }, options);
