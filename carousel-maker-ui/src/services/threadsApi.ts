import { getBrowserTimeZone } from '../utils/dateTime.ts';
import {
  InstaApiError,
  buildHttpError,
  getInstaApiBaseUrl,
  type QueueRequestOptions,
} from './instaApi.ts';
import type { CarouselJob } from '../utils/queueHelpers.ts';

export const THREADS_ACCOUNTS_QUERY_KEY = ['threads-accounts'] as const;
export const THREADS_AQ_SCHEDULES_QUERY_KEY = ['threads-auto-queue-schedules'] as const;
export const THREADS_AQ_SLOTS_QUERY_KEY = ['threads-auto-queue-slots'] as const;
export const THREADS_AQ_TOPICS_QUERY_KEY = ['threads-auto-queue-topics'] as const;

export type ThreadsAccountStatus = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'DISCONNECTED';

export type ThreadsPostStyle =
  | 'HOT_TAKE'
  | 'TIP'
  | 'MINI_STORY'
  | 'QUESTION'
  | 'LIST_SHORT'
  | 'REPO_NOTE';

export const THREADS_POST_STYLES: readonly ThreadsPostStyle[] = [
  'HOT_TAKE',
  'TIP',
  'MINI_STORY',
  'QUESTION',
  'LIST_SHORT',
  'REPO_NOTE',
];

export interface ThreadsAccount {
  id: string;
  tenantId: number;
  threadsUserId: string;
  handle: string;
  displayName: string | null;
  status: ThreadsAccountStatus;
  tokenExpiresAt: string | null;
  tokenUpdatedAt: string | null;
  tokenConfigured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateThreadsAccountPayload {
  threadsUserId: string;
  handle: string;
  displayName?: string;
  accessToken: string;
  tokenExpiresAt?: string;
}

export interface PatchThreadsAccountPayload {
  handle?: string;
  displayName?: string | null;
  accessToken?: string;
  tokenExpiresAt?: string | null;
  disconnected?: boolean;
}

export interface ThreadsPublishResult {
  jobId: string;
  instagramStatus: string | null;
  publishToThreads: boolean;
  threadsAccountId: string | null;
  threadsStatus: string | null;
  threadsContainerId: string | null;
  threadsMediaId: string | null;
  threadsText: string | null;
  threadsErrorMessage: string | null;
  threadsDryRun: boolean;
}

export interface ThreadsAutoQueueSchedule {
  id: string;
  tenantId: number;
  threadsAccountId: string;
  accountHandle: string | null;
  brandKitId: string | null;
  enabled: boolean;
  timezone: string;
  slotTimes: string[];
  generateAtTime: string;
  styleRotation: ThreadsPostStyle[];
  rotationCursor: number;
  nextGenerateAt: string | null;
  nextSlotTimes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ThreadsAutoQueueTopic {
  id: string;
  tenantId: number;
  threadsAccountId: string | null;
  topic: string;
  pillar: string | null;
  tone: string | null;
  postStyle: ThreadsPostStyle;
  status: 'PENDING' | 'USED' | 'SKIPPED';
  usedJobId: string | null;
  sortOrder: number;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadsAutoQueueSlot {
  id: string;
  scheduleId: string;
  threadsAccountId: string;
  accountHandle: string | null;
  scheduledAt: string;
  slotLabel: string;
  slotState: 'QUEUED' | 'GENERATING' | 'READY' | 'ERROR' | 'SKIPPED';
  sourceKind: string | null;
  postStyle: ThreadsPostStyle | null;
  pillar: string | null;
  tone: string | null;
  rotationIndex: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  overdue: boolean;
  jobId: string | null;
  job: CarouselJob | null;
  createdAt: string;
  updatedAt: string;
}

export interface InventedThreadsTopicItem {
  topic: string;
  pillar: string;
  tone: string;
  deckFormat: string;
  slideCount: number;
  savedId: string | null;
}

const requestJson = async <T>(
  path: string,
  init: RequestInit = {},
  options: QueueRequestOptions = {},
): Promise<T> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}${path}`, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers ?? {}),
        },
        signal: options.signal ?? controller.signal,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error';
      throw new InstaApiError(`Could not reach insta-api at ${baseUrl}. (${msg})`, 'NETWORK');
    }

    if (!response.ok) {
      throw await buildHttpError(response);
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
};

// Accounts
export const fetchThreadsAccounts = (options?: QueueRequestOptions) =>
  requestJson<ThreadsAccount[]>('/api/v1/threads-accounts', { method: 'GET' }, options);

export const createThreadsAccount = (
  payload: CreateThreadsAccountPayload,
  options?: QueueRequestOptions,
) => {
  if (!payload.threadsUserId.trim()) {
    throw new InstaApiError('Threads User ID is required.', 'VALIDATION');
  }
  if (!payload.handle.trim()) {
    throw new InstaApiError('Handle is required.', 'VALIDATION');
  }
  if (!payload.accessToken.trim()) {
    throw new InstaApiError('Access token is required.', 'VALIDATION');
  }
  return requestJson<ThreadsAccount>(
    '/api/v1/threads-accounts',
    {
      method: 'POST',
      body: JSON.stringify({
        threadsUserId: payload.threadsUserId.trim(),
        handle: payload.handle.trim(),
        displayName: payload.displayName?.trim() || undefined,
        accessToken: payload.accessToken,
        tokenExpiresAt: payload.tokenExpiresAt || undefined,
      }),
    },
    options,
  );
};

export const updateThreadsAccount = (
  id: string,
  payload: PatchThreadsAccountPayload,
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsAccount>(
    `/api/v1/threads-accounts/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    options,
  );

export interface ThreadsPublishingLimit {
  quotaUsage: number;
  quotaTotal: number;
  durationSeconds: number;
}

export const deleteThreadsAccount = (id: string, options?: QueueRequestOptions) =>
  requestJson<void>(
    `/api/v1/threads-accounts/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    options,
  );

export const fetchThreadsPublishingLimit = (id: string, options?: QueueRequestOptions) =>
  requestJson<ThreadsPublishingLimit>(
    `/api/v1/threads-accounts/${encodeURIComponent(id)}/publishing-limit`,
    { method: 'GET' },
    options,
  );

// Cross-post & Draft Text
export const publishJobToThreads = (
  jobId: string,
  payload: {
    threadsAccountId?: string | null;
    text?: string | null;
    queueOnly?: boolean;
    markPending?: boolean;
  } = {},
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsPublishResult>(
    `/api/v1/carousels/${encodeURIComponent(jobId)}/publish-threads`,
    { method: 'POST', body: JSON.stringify(payload) },
    options,
  );

export const retryJobThreads = (
  jobId: string,
  resetContainer = false,
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsPublishResult>(
    `/api/v1/carousels/${encodeURIComponent(jobId)}/retry-threads?resetContainer=${String(resetContainer)}`,
    { method: 'POST' },
    options,
  );

export const updateJobThreadsText = (
  jobId: string,
  text: string,
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsPublishResult>(
    `/api/v1/carousels/${encodeURIComponent(jobId)}/threads-text`,
    { method: 'PATCH', body: JSON.stringify({ text }) },
    options,
  );

// Auto-Queue
export const fetchThreadsSchedules = (options?: QueueRequestOptions) =>
  requestJson<ThreadsAutoQueueSchedule[]>(
    '/api/v1/threads-auto-queue/schedules',
    { method: 'GET' },
    options,
  );

export const upsertThreadsSchedule = (
  threadsAccountId: string,
  payload: {
    brandKitId?: string | null;
    enabled?: boolean;
    timezone: string;
    slotTimes: string[];
    generateAtTime: string;
    styleRotation: ThreadsPostStyle[];
  },
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsAutoQueueSchedule>(
    `/api/v1/threads-auto-queue/schedules/${encodeURIComponent(threadsAccountId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    options,
  );

export const toggleThreadsSchedule = (
  threadsAccountId: string,
  enabled: boolean,
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsAutoQueueSchedule>(
    `/api/v1/threads-auto-queue/schedules/${encodeURIComponent(threadsAccountId)}/enabled`,
    { method: 'PATCH', body: JSON.stringify({ enabled }) },
    options,
  );

export const triggerThreadsSchedule = (
  threadsAccountId: string,
  date?: string,
  options?: QueueRequestOptions,
) => {
  const qs = date ? `?date=${encodeURIComponent(date)}` : '';
  return requestJson<ThreadsAutoQueueSlot[]>(
    `/api/v1/threads-auto-queue/schedules/${encodeURIComponent(threadsAccountId)}/trigger-next${qs}`,
    { method: 'POST' },
    options,
  );
};

export const fetchThreadsSlots = (
  params: { from?: string; to?: string; tz?: string; threadsAccountId?: string } = {},
  options?: QueueRequestOptions,
) => {
  const search = new URLSearchParams();
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  search.set('tz', params.tz || getBrowserTimeZone() || 'Asia/Kolkata');
  if (params.threadsAccountId) search.set('threadsAccountId', params.threadsAccountId);
  return requestJson<ThreadsAutoQueueSlot[]>(
    `/api/v1/threads-auto-queue/slots?${search.toString()}`,
    { method: 'GET' },
    options,
  );
};

export const skipThreadsSlot = (slotId: string, options?: QueueRequestOptions) =>
  requestJson<ThreadsAutoQueueSlot>(
    `/api/v1/threads-auto-queue/slots/${encodeURIComponent(slotId)}/skip`,
    { method: 'POST' },
    options,
  );

export const regenerateThreadsSlot = (slotId: string, options?: QueueRequestOptions) =>
  requestJson<ThreadsAutoQueueSlot>(
    `/api/v1/threads-auto-queue/slots/${encodeURIComponent(slotId)}/regenerate`,
    { method: 'POST' },
    options,
  );

export const inventAndGenerateThreadsSlot = (slotId: string, options?: QueueRequestOptions) =>
  requestJson<ThreadsAutoQueueSlot>(
    `/api/v1/threads-auto-queue/slots/${encodeURIComponent(slotId)}/invent-and-generate`,
    { method: 'POST' },
    options,
  );

export const fetchThreadsTopics = (
  params: { status?: string; postStyle?: string; threadsAccountId?: string } = {},
  options?: QueueRequestOptions,
) => {
  const search = new URLSearchParams();
  if (params.status) search.set('status', params.status);
  if (params.postStyle) search.set('postStyle', params.postStyle);
  if (params.threadsAccountId) search.set('threadsAccountId', params.threadsAccountId);
  const qs = search.toString() ? `?${search.toString()}` : '';
  return requestJson<ThreadsAutoQueueTopic[]>(
    `/api/v1/threads-auto-queue/topics${qs}`,
    { method: 'GET' },
    options,
  );
};

export const createThreadsTopics = (
  payload: {
    threadsAccountId?: string | null;
    topics: Array<{
      topic: string;
      pillar?: string;
      tone?: string;
      postStyle: ThreadsPostStyle;
      source?: string;
    }>;
  },
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsAutoQueueTopic[]>(
    '/api/v1/threads-auto-queue/topics',
    { method: 'POST', body: JSON.stringify(payload) },
    options,
  );

export const inventThreadsTopics = (
  payload: {
    postStyle: ThreadsPostStyle;
    pillar?: string;
    tone?: string;
    count: number;
    persist?: boolean;
    threadsAccountId?: string | null;
  },
  options?: QueueRequestOptions,
) =>
  requestJson<InventedThreadsTopicItem[]>(
    '/api/v1/threads-auto-queue/topics/invent',
    { method: 'POST', body: JSON.stringify(payload) },
    { ...options, timeoutMs: 90_000 },
  );

export const patchThreadsTopic = (
  topicId: string,
  payload: {
    topic?: string;
    pillar?: string;
    tone?: string;
    postStyle?: ThreadsPostStyle;
    status?: 'PENDING' | 'USED' | 'SKIPPED';
    sortOrder?: number;
  },
  options?: QueueRequestOptions,
) =>
  requestJson<ThreadsAutoQueueTopic>(
    `/api/v1/threads-auto-queue/topics/${encodeURIComponent(topicId)}`,
    { method: 'PATCH', body: JSON.stringify(payload) },
    options,
  );

export const deleteThreadsTopic = (topicId: string, options?: QueueRequestOptions) =>
  requestJson<void>(
    `/api/v1/threads-auto-queue/topics/${encodeURIComponent(topicId)}`,
    { method: 'DELETE' },
    options,
  );

export const formatThreadsStatusTone = (status?: string | null): string => {
  switch ((status || '').toUpperCase()) {
    case 'PUBLISHED':
      return 'teal';
    case 'PENDING':
    case 'PUBLISHING':
      return 'cyan';
    case 'PUBLISH_FAILED':
    case 'EXPIRED':
      return 'red';
    case 'EXPIRING_SOON':
      return 'yellow';
    default:
      return 'gray';
  }
};
