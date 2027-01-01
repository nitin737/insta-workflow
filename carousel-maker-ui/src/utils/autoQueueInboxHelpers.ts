import type { CarouselData } from '../types/carousel.ts';
import type { DeckFormat } from '../services/instaApi.ts';
import {
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  addDaysToDateKey,
  getDateKeyInZone,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
  isSlotActionBlockedByJobStatus,
  isSlotOverdueForApproval,
  type AutoQueueSlotState,
} from './autoQueueHelpers.ts';
import {
  lintCarouselBeforePublish,
  type LintWarning,
  type PublishLintInput,
} from './publishLinter.ts';
import { resolveDeckSlides } from './slideBlockAdapter.ts';

export type AutoQueueWindowSpan = '10d' | '14d';

export interface AutoQueueDateWindow {
  from: string;
  to: string;
  span: AutoQueueWindowSpan;
}

export type InboxStatusFilter =
  | 'ALL'
  | 'AWAITING'
  | 'OVERDUE'
  | 'ERROR'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'SKIPPED';

export const INBOX_STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: InboxStatusFilter;
  label: string;
}> = [
  { value: 'ALL', label: 'All' },
  { value: 'AWAITING', label: 'Awaiting' },
  { value: 'OVERDUE', label: 'Overdue' },
  { value: 'ERROR', label: 'Error' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'PUBLISHED', label: 'Published' },
  { value: 'SKIPPED', label: 'Skipped' },
];

export interface InboxFiltersState {
  status: InboxStatusFilter;
  deckFormat: 'ALL' | string;
  query: string;
}

export const DEFAULT_INBOX_FILTERS: InboxFiltersState = {
  status: 'ALL',
  deckFormat: 'ALL',
  query: '',
};

export interface InboxSlotLike {
  id: string;
  instagramAccountId: string;
  accountHandle?: string | null;
  scheduledAt: string;
  slotState: AutoQueueSlotState;
  deckFormat?: DeckFormat | string | null;
  pillar?: string | null;
  overdue?: boolean;
  errorCode?: string | null;
  errorMessage?: string | null;
  jobId?: string | null;
  job?: {
    jobId?: string;
    status?: string | null;
    topic?: string | null;
    caption?: string | null;
    hashtags?: string | null;
    mediaFormat?: string | null;
    carouselJson?: string | null;
    scheduledAt?: string | null;
    errorMessage?: string | null;
  } | null;
}

const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const isValidYmd = (value: string | undefined): value is string =>
  typeof value === 'string' && YMD_RE.test(value);

const formatYmdShort = (ymd: string): string => {
  const match = YMD_RE.exec(ymd);
  if (!match) return ymd;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0));
  if (Number.isNaN(date.getTime())) return ymd;
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return ymd;
  }
};

export const getTodayYmdInZone = (
  zone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
  now: number | Date = Date.now(),
): string => {
  const key = getDateKeyInZone(now, zone);
  if (isValidYmd(key)) return key;
  const date = now instanceof Date ? now : new Date(now);
  return Number.isNaN(date.getTime()) ? new Date().toISOString().slice(0, 10) : date.toISOString().slice(0, 10);
};

export const createDefaultDateWindow = (
  todayYmd?: string,
  span: AutoQueueWindowSpan = '10d',
): AutoQueueDateWindow => {
  const base = isValidYmd(todayYmd) ? todayYmd : getTodayYmdInZone(DEFAULT_AUTO_QUEUE_TIMEZONE);
  if (span === '14d') {
    return {
      from: base,
      to: addDaysToDateKey(base, 14),
      span: '14d',
    };
  }
  return {
    from: addDaysToDateKey(base, -3),
    to: addDaysToDateKey(base, 7),
    span: '10d',
  };
};

export const shiftDateWindow = (
  window: AutoQueueDateWindow,
  direction: -1 | 1,
): AutoQueueDateWindow => {
  const stepDays = window.span === '14d' ? 14 : 10;
  const delta = stepDays * direction;
  return {
    from: addDaysToDateKey(window.from, delta),
    to: addDaysToDateKey(window.to, delta),
    span: window.span,
  };
};

export const formatDateWindowLabel = (window: AutoQueueDateWindow): string =>
  `${formatYmdShort(window.from)} → ${formatYmdShort(window.to)} (${window.span})`;

export const isPastEmptyMatrixRow = (
  row: { dateKey: string; slotsByAccount: Readonly<Record<string, unknown>> },
  todayYmd: string,
): boolean => {
  if (!row.dateKey || !todayYmd || row.dateKey >= todayYmd) return false;
  return Object.values(row.slotsByAccount).every((value) => value === null || value === undefined);
};

export const isOverdueAwaitingSlot = (
  slot: InboxSlotLike,
  nowMs: number = Date.now(),
): boolean => {
  if (slot.slotState === 'SKIPPED' || isErrorAutoQueueSlot(slot)) return false;
  const jobStatus = slot.job?.status;
  if (jobStatus === 'APPROVED' || jobStatus === 'PUBLISHING' || jobStatus === 'PUBLISHED') {
    return false;
  }
  return (
    Boolean(slot.overdue) ||
    isSlotOverdueForApproval(
      {
        scheduledAt: slot.scheduledAt,
        job: slot.job ? { status: jobStatus ?? undefined } : null,
      },
      nowMs,
    )
  );
};

export const matchesInboxStatus = (
  slot: InboxSlotLike,
  status: InboxStatusFilter,
  nowMs: number = Date.now(),
): boolean => {
  if (status === 'ALL') return true;
  const isErr = isErrorAutoQueueSlot(slot);
  if (status === 'ERROR') return isErr;
  if (isErr) return false;
  if (status === 'SKIPPED') return slot.slotState === 'SKIPPED';
  if (slot.slotState === 'SKIPPED') return false;

  const jobStatus = slot.job?.status;
  if (status === 'PUBLISHED') return jobStatus === 'PUBLISHED';
  if (status === 'APPROVED') return jobStatus === 'APPROVED' || jobStatus === 'PUBLISHING';
  if (status === 'OVERDUE') return isOverdueAwaitingSlot(slot, nowMs);
  if (status === 'AWAITING') return jobStatus === 'COMPLETED' && !isOverdueAwaitingSlot(slot, nowMs);
  return false;
};

export const computeInboxStatusCounts = (
  slots: readonly InboxSlotLike[],
  nowMs: number = Date.now(),
): Record<InboxStatusFilter, number> => {
  const counts: Record<InboxStatusFilter, number> = {
    ALL: 0,
    AWAITING: 0,
    OVERDUE: 0,
    ERROR: 0,
    APPROVED: 0,
    PUBLISHED: 0,
    SKIPPED: 0,
  };

  for (const slot of slots) {
    counts.ALL += 1;
    if (matchesInboxStatus(slot, 'ERROR', nowMs)) {
      counts.ERROR += 1;
    } else if (matchesInboxStatus(slot, 'SKIPPED', nowMs)) {
      counts.SKIPPED += 1;
    } else if (matchesInboxStatus(slot, 'PUBLISHED', nowMs)) {
      counts.PUBLISHED += 1;
    } else if (matchesInboxStatus(slot, 'APPROVED', nowMs)) {
      counts.APPROVED += 1;
    } else if (matchesInboxStatus(slot, 'OVERDUE', nowMs)) {
      counts.OVERDUE += 1;
    } else if (matchesInboxStatus(slot, 'AWAITING', nowMs)) {
      counts.AWAITING += 1;
    }
  }

  return counts;
};

export const hasActiveInboxFilters = (filters: InboxFiltersState): boolean =>
  filters.status !== 'ALL' ||
  filters.deckFormat !== 'ALL' ||
  filters.query.trim().length > 0;

export const filterInboxSlots = <TSlot extends InboxSlotLike>(
  slots: readonly TSlot[],
  filters: InboxFiltersState,
  accountById?: ReadonlyMap<string, { handle?: string | null }>,
  nowMs: number = Date.now(),
): TSlot[] => {
  const needle = filters.query.trim().toLowerCase();
  const formatFilter = filters.deckFormat;

  return slots.filter((slot) => {
    if (!matchesInboxStatus(slot, filters.status, nowMs)) return false;
    if (formatFilter !== 'ALL' && (slot.deckFormat ?? '') !== formatFilter) return false;
    if (!needle) return true;

    const topic = (slot.job?.topic ?? '').toLowerCase();
    const slotHandle = (slot.accountHandle ?? '').toLowerCase();
    const accountHandle = (accountById?.get(slot.instagramAccountId)?.handle ?? '').toLowerCase();
    const pillar = (slot.pillar ?? '').toLowerCase();

    return (
      topic.includes(needle) ||
      slotHandle.includes(needle) ||
      accountHandle.includes(needle) ||
      pillar.includes(needle)
    );
  });
};

const VALID_LINT_MEDIA_FORMATS = new Set<PublishLintInput['mediaFormat']>([
  'CAROUSEL',
  'SINGLE_IMAGE',
  'STORY',
  'REEL',
]);

const splitHashtagsString = (raw: string): string[] =>
  raw
    .split(/[\s,]+/)
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter((tag) => tag.length > 0);

const parseHashtagsValue = (value: unknown, fallback?: string | null): string[] => {
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim().replace(/^#+/, ''))
      .filter((item) => item.length > 0);
  }
  if (typeof value === 'string') return splitHashtagsString(value);
  if (typeof fallback === 'string') return splitHashtagsString(fallback);
  return [];
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const getSlotPublishLintWarnings = (
  slot: InboxSlotLike | null | undefined,
): LintWarning[] => {
  const rawJson = slot?.job?.carouselJson;
  if (!slot?.job || typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return [];
  }

  if (!isPlainRecord(parsed)) {
    return [];
  }

  const rawFormat = slot.job.mediaFormat ?? parsed.mediaFormat;
  const mediaFormat: PublishLintInput['mediaFormat'] =
    typeof rawFormat === 'string' &&
    VALID_LINT_MEDIA_FORMATS.has(rawFormat as PublishLintInput['mediaFormat'])
      ? (rawFormat as PublishLintInput['mediaFormat'])
      : 'CAROUSEL';

  const caption =
    typeof parsed.caption === 'string'
      ? parsed.caption
      : typeof slot.job.caption === 'string'
        ? slot.job.caption
        : '';

  const hashtags = parseHashtagsValue(parsed.hashtags, slot.job.hashtags);
  const slides = resolveDeckSlides(parsed as CarouselData);

  return lintCarouselBeforePublish({
    mediaFormat,
    caption,
    hashtags,
    slides,
    overflowBySlide: {},
  });
};

export const selectBatchApprovableSlots = <TSlot extends InboxSlotLike>(
  slots: readonly TSlot[],
  nowMs: number = Date.now(),
): TSlot[] =>
  slots.filter((slot) => {
    if (slot.slotState === 'SKIPPED') return false;
    if (isErrorAutoQueueSlot(slot)) return false;
    if (isInFlightAutoQueueSlot(slot)) return false;
    const jobId = slot.jobId ?? slot.job?.jobId;
    if (!jobId) return false;
    if (slot.job?.status !== 'COMPLETED') return false;
    if (isOverdueAwaitingSlot(slot, nowMs)) return false;
    return true;
  });

export const selectBatchRetryableSlots = <TSlot extends InboxSlotLike>(
  slots: readonly TSlot[],
): TSlot[] =>
  slots.filter(
    (slot) =>
      isErrorAutoQueueSlot(slot) &&
      slot.errorCode !== 'NO_TOPIC' &&
      !isSlotActionBlockedByJobStatus(slot),
  );

export interface BatchSlotFailure {
  slotId: string;
  label: string;
  error: string;
}

export interface BatchSlotOperationResult {
  succeededIds: string[];
  failed: BatchSlotFailure[];
}

export interface BatchSlotProgress {
  completed: number;
  total: number;
  slotId: string;
}

export interface RunBatchSlotOperationOptions<TSlot extends InboxSlotLike> {
  onProgress?: (progress: BatchSlotProgress) => void;
  formatLabel?: (slot: TSlot) => string;
}

export const runBatchSlotOperation = async <TSlot extends InboxSlotLike>(
  slots: readonly TSlot[],
  worker: (slot: TSlot) => Promise<unknown>,
  options: RunBatchSlotOperationOptions<TSlot> = {},
): Promise<BatchSlotOperationResult> => {
  const succeededIds: string[] = [];
  const failed: BatchSlotFailure[] = [];
  const total = slots.length;

  for (let i = 0; i < total; i += 1) {
    const slot = slots[i];
    const label = options.formatLabel
      ? options.formatLabel(slot)
      : `${slot.accountHandle || slot.instagramAccountId.slice(0, 8)} · ${slot.scheduledAt}`;
    try {
      await worker(slot);
      succeededIds.push(slot.id);
    } catch (err: unknown) {
      failed.push({
        slotId: slot.id,
        label,
        error: err instanceof Error ? err.message : String(err),
      });
    }
    options.onProgress?.({ completed: i + 1, total, slotId: slot.id });
  }

  return { succeededIds, failed };
};

export const computeNextGridFocusIndex = (
  currentIndex: number,
  total: number,
  key: string,
): number => {
  if (total <= 0) return -1;
  const normalized = key.toLowerCase();
  if (normalized === 'j' || key === 'ArrowDown') {
    if (currentIndex < 0) return 0;
    return Math.min(total - 1, currentIndex + 1);
  }
  if (normalized === 'k' || key === 'ArrowUp') {
    if (currentIndex < 0) return 0;
    return Math.max(0, currentIndex - 1);
  }
  return currentIndex;
};
