import {
  datetimeLocalToUtcIso,
  formatLocalDateTime,
  isoToDatetimeLocal,
  parseDateTimeInput,
  toIsoDateKey,
} from './dateTime.ts';

export type JobStatus =
  | 'PENDING'
  | 'GENERATING'
  | 'RENDERING'
  | 'COMPLETED'
  | 'APPROVED'
  | 'FAILED'
  | 'PUBLISHING'
  | 'PUBLISHED'
  | 'PUBLISH_FAILED';

export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger';
export type QaScoreTone = 'success' | 'warning' | 'danger';

const STATUS_TONE_COLOR: Record<StatusTone | QaScoreTone, string> = {
  neutral: 'gray',
  info: 'cyan',
  warning: 'yellow',
  success: 'teal',
  danger: 'red',
};

export function statusToneToMantineColor(tone: StatusTone | QaScoreTone): string {
  return STATUS_TONE_COLOR[tone] ?? 'gray';
}

export interface CarouselJob {
  status: JobStatus;
  imageUrls: string[];
  pdfUrl: string | null;
  jobId: string;
  tenantId: number | null;
  brandKitId?: string | null;
  instagramAccountId?: string | null;
  mediaFormat?: string | null;
  sourceJobId?: string | null;
  aspectRatio?: string | null;
  topic: string;
  caption: string | null;
  hashtags: string | null;
  carouselJson: string | null;
  qaScore: number | null;
  qaNotes: string | null;
  scheduledAt: string | null;
  errorMessage: string | null;
  instagramContainerId: string | null;
  instagramMediaId: string | null;
  dryRun: boolean;
  createdAt?: string | null;
  videoUrl?: string | null;
  coverUrl?: string | null;
  durationSeconds?: number | null;
  videoSizeBytes?: number | null;
  audioTrackId?: string | null;
  reelSpecJson?: string | null;
  publishToThreads?: boolean;
  threadsAccountId?: string | null;
  threadsStatus?: string | null;
  threadsText?: string | null;
  threadsMediaId?: string | null;
  threadsErrorMessage?: string | null;
}

export type QueueFilterKey =
  | 'ALL'
  | 'AWAITING'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'FAILED';

export type QueueViewMode = 'month' | 'week' | 'timeline' | 'list';

export type DerivedQueueCategory =
  | 'scheduled'
  | 'awaiting'
  | 'approved'
  | 'published'
  | 'failed'
  | 'processing'
  | 'pending';

export interface QueueDateRange {
  from: string;
  to: string;
  label: string;
}

export interface MonthGridCell {
  dateKey: string;
  day: number;
  isOutside: boolean;
  isToday: boolean;
}

export interface WeekDayMeta {
  dateKey: string;
  weekday: string;
  dayNum: number;
  monthShort: string;
  isToday: boolean;
}

export interface WeekDateRange extends QueueDateRange {
  days: WeekDayMeta[];
}

const KNOWN_JOB_STATUSES = new Set<JobStatus>([
  'PENDING',
  'GENERATING',
  'RENDERING',
  'COMPLETED',
  'APPROVED',
  'FAILED',
  'PUBLISHING',
  'PUBLISHED',
  'PUBLISH_FAILED',
]);

const HASH_ROUTE_MAP: Readonly<Record<string, string>> = {
  '/auto': '/#/auto',
  '/auto/': '/#/auto',
  '/auto-queue': '/#/auto-queue',
  '/auto-queue/': '/#/auto-queue',
  '/queue': '/#/queue',
  '/queue/': '/#/queue',
  '/insights': '/#/insights',
  '/insights/': '/#/insights',
};

/**
 * Normalizes direct SPA paths (`/auto`, `/auto-queue`, `/queue`, `/insights` with optional
 * trailing slash) into their `HashRouter` URLs when no hash fragment is already present.
 * Preserves optional `search` query strings (e.g. `?tab=schedule&account=123`).
 */
export const normalizeHashRoutePath = (
  pathname: string,
  hash: string,
  search: string = '',
): string | null => {
  if (hash && hash.trim().length > 0) {
    return null;
  }
  const normalized = pathname.trim().toLowerCase();
  const target = HASH_ROUTE_MAP[normalized];
  if (!target) {
    return null;
  }
  const trimmedSearch = search.trim();
  if (!trimmedSearch) {
    return target;
  }
  const qs = trimmedSearch.startsWith('?') ? trimmedSearch : `?${trimmedSearch}`;
  return `${target}${qs}`;
};

export const isKnownJobStatus = (value: string): value is JobStatus =>
  KNOWN_JOB_STATUSES.has(value as JobStatus);

export const getStatusTone = (status: JobStatus): StatusTone => {
  switch (status) {
    case 'PUBLISHED':
      return 'success';
    case 'APPROVED':
      return 'info';
    case 'COMPLETED':
      return 'warning';
    case 'GENERATING':
    case 'RENDERING':
    case 'PUBLISHING':
      return 'info';
    case 'FAILED':
    case 'PUBLISH_FAILED':
      return 'danger';
    case 'PENDING':
    default:
      return 'neutral';
  }
};

/**
 * Returns the first valid public HTTPS image URL from a job's `imageUrls`,
 * rejecting blank strings, local paths, `http://`, `data:`, and malformed URLs.
 */
export const getHttpsThumbnailUrl = (
  imageUrls: readonly string[] | null | undefined,
): string | null => {
  if (!Array.isArray(imageUrls)) {
    return null;
  }
  for (const candidate of imageUrls) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && parsed.hostname.length > 0) {
        return trimmed;
      }
    } catch {
      // Ignore malformed URLs and keep checking remaining candidates
    }
  }
  return null;
};

/**
 * Validates an HTML `datetime-local` value (browser-local time) or explicit-offset
 * ISO-8601 string and formats it as UTC ISO-8601 (`...Z`) matching `insta-api`'s
 * `Instant` contract. Returns `null` for blank input.
 */
export const normalizeScheduledAtInput = (raw: string): string | null =>
  datetimeLocalToUtcIso(raw, 'Schedule time');

export const formatScheduledAt = (scheduledAt: string | null | undefined): string => {
  if (!scheduledAt || !scheduledAt.trim()) {
    return 'Immediate (unscheduled)';
  }
  return formatLocalDateTime(scheduledAt, { includeTimeZone: true });
};

export const toDatetimeLocalValue = (scheduledAt: string | null | undefined): string =>
  isoToDatetimeLocal(scheduledAt);

export interface QueueActionFeedback {
  kind: 'notice' | 'error';
  text: string;
}

/**
 * Maps a completed `POST /publish-now` HTTP 200 response to inline notice vs
 * error feedback (`PublisherScheduler.publishJob` persists `PUBLISH_FAILED`
 * and returns HTTP 200 when Meta publishing throws).
 */
export const classifyPublishOutcome = (updated: CarouselJob): QueueActionFeedback => {
  if (updated.status === 'PUBLISH_FAILED' || updated.status === 'FAILED') {
    const detail = updated.errorMessage?.trim();
    return {
      kind: 'error',
      text: detail ? `Publish failed: ${detail}` : `Publish finished with status ${updated.status}.`,
    };
  }
  if (updated.dryRun && updated.status === 'APPROVED') {
    return {
      kind: 'notice',
      text: 'Dry-run validated URLs and caption — media_publish was skipped.',
    };
  }
  if (updated.status === 'PUBLISHED') {
    return {
      kind: 'notice',
      text: updated.instagramMediaId
        ? `Published live (Media ID: ${updated.instagramMediaId}).`
        : 'Published live to Instagram.',
    };
  }
  return {
    kind: 'notice',
    text: `Publish finished with status ${updated.status}.`,
  };
};

export const getStatusLabel = (status: JobStatus): string => status.replace(/_/g, ' ');

export const isInFlightJobStatus = (status: JobStatus): boolean =>
  status === 'PENDING' ||
  status === 'GENERATING' ||
  status === 'RENDERING' ||
  status === 'PUBLISHING';

export const isTerminalSseStatus = (status: JobStatus): boolean =>
  !isInFlightJobStatus(status);

export const getQaScoreTone = (score: number): QaScoreTone => {
  if (score >= 80) return 'success';
  if (score >= 60) return 'warning';
  return 'danger';
};

export const getQaScoreLabel = (score: number): string => {
  if (score >= 80) return 'Pass';
  if (score >= 60) return 'Warn';
  return 'Low';
};

/**
 * Accepts only `http://` and `https://` PDF URLs with a non-empty hostname.
 * Rejects `javascript:`, `data:`, `vbscript:`, `file:`, relative paths, and malformed URLs.
 */
export const getSafePdfUrl = (raw: string | null | undefined): string | null => {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.length > 0
    ) {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }
  return null;
};

const pad2 = (value: number): string => String(value).padStart(2, '0');

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_SHORT_MON_SUN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const WEEKDAY_SHORT_SUN_SAT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Derived client-side Scheduled rule (no backend SCHEDULED enum in JobStatus.java):
 * `status === 'APPROVED'` AND non-empty `scheduledAt`.
 */
export const isDerivedScheduled = (job: Pick<CarouselJob, 'status' | 'scheduledAt'>): boolean =>
  job.status === 'APPROVED' && typeof job.scheduledAt === 'string' && job.scheduledAt.trim().length > 0;

export const getDerivedQueueCategory = (
  job: Pick<CarouselJob, 'status' | 'scheduledAt'>,
): DerivedQueueCategory => {
  if (job.status === 'PUBLISHED') return 'published';
  if (job.status === 'FAILED' || job.status === 'PUBLISH_FAILED') return 'failed';
  if (isDerivedScheduled(job)) return 'scheduled';
  if (job.status === 'APPROVED') return 'approved';
  if (job.status === 'COMPLETED') return 'awaiting';
  if (job.status === 'PENDING') return 'pending';
  return 'processing';
};

export const getDerivedQueueCategoryLabel = (category: DerivedQueueCategory): string => {
  switch (category) {
    case 'scheduled':
      return 'Scheduled';
    case 'awaiting':
      return 'Awaiting';
    case 'approved':
      return 'Approved';
    case 'published':
      return 'Published';
    case 'failed':
      return 'Failed';
    case 'processing':
      return 'Processing';
    case 'pending':
    default:
      return 'Pending';
  }
};

export const matchesQueueFilter = (
  job: Pick<CarouselJob, 'status' | 'scheduledAt'>,
  filter: QueueFilterKey,
): boolean => {
  switch (filter) {
    case 'ALL':
      return true;
    case 'SCHEDULED':
      return isDerivedScheduled(job);
    case 'APPROVED':
      return job.status === 'APPROVED' && !isDerivedScheduled(job);
    case 'AWAITING':
      return (
        job.status === 'COMPLETED' ||
        job.status === 'PENDING' ||
        job.status === 'GENERATING' ||
        job.status === 'RENDERING' ||
        job.status === 'PUBLISHING'
      );
    case 'PUBLISHED':
      return job.status === 'PUBLISHED';
    case 'FAILED':
      return job.status === 'FAILED' || job.status === 'PUBLISH_FAILED';
    default:
      return true;
  }
};

export const computeQueueFilterCounts = (
  jobs: readonly Pick<CarouselJob, 'status' | 'scheduledAt'>[],
): Record<QueueFilterKey, number> => {
  const counts: Record<QueueFilterKey, number> = {
    ALL: jobs.length,
    AWAITING: 0,
    APPROVED: 0,
    SCHEDULED: 0,
    PUBLISHED: 0,
    FAILED: 0,
  };

  for (const job of jobs) {
    if (matchesQueueFilter(job, 'PUBLISHED')) counts.PUBLISHED += 1;
    else if (matchesQueueFilter(job, 'FAILED')) counts.FAILED += 1;
    else if (matchesQueueFilter(job, 'SCHEDULED')) counts.SCHEDULED += 1;
    else if (matchesQueueFilter(job, 'APPROVED')) counts.APPROVED += 1;
    else if (matchesQueueFilter(job, 'AWAITING')) counts.AWAITING += 1;
  }

  return counts;
};

export const toLocalDateKey = toIsoDateKey;

export const parseLocalDateKey = (dateKey: string): Date => {
  const match = DATE_KEY_RE.exec(dateKey.trim());
  if (!match) {
    throw new Error(`Invalid date key: ${dateKey}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day, 12, 0, 0, 0);
};

export const shiftMonth = (
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } => {
  const shifted = new Date(year, month + delta, 1, 12, 0, 0, 0);
  return { year: shifted.getFullYear(), month: shifted.getMonth() };
};

export const shiftDateKey = (dateKey: string, deltaDays: number): string => {
  const date = parseLocalDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return toLocalDateKey(date);
};

/**
 * Returns the Monday date key (`YYYY-MM-DD`) for the week containing `dateKey`.
 */
export const getWeekStartKey = (dateKey: string): string => {
  const date = parseLocalDateKey(dateKey);
  const dow = date.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const offset = dow === 0 ? -6 : 1 - dow;
  date.setDate(date.getDate() + offset);
  return toLocalDateKey(date);
};

export const getMonthRange = (year: number, month: number): QueueDateRange => {
  const from = `${year}-${pad2(month + 1)}-01`;
  const next = shiftMonth(year, month, 1);
  const to = `${next.year}-${pad2(next.month + 1)}-01`;
  const label = `${MONTH_NAMES[month]} ${year}`;
  return { from, to, label };
};

/**
 * Returns the exclusive `[from, to)` ISO date range covering every cell
 * rendered in the Mon–Sun month grid (including leading/trailing outside-month
 * days), while keeping the display label centered on the active month.
 */
export const getMonthGridRange = (year: number, month: number): QueueDateRange => {
  const cells = getMonthGridDays(year, month);
  const from = cells[0].dateKey;
  const to = shiftDateKey(cells[cells.length - 1].dateKey, 1);
  const label = `${MONTH_NAMES[month]} ${year}`;
  return { from, to, label };
};

export const getWeekRange = (
  weekStartKey: string,
  todayKey: string = toLocalDateKey(new Date()),
): WeekDateRange => {
  const normalizedStart = getWeekStartKey(weekStartKey);
  const days: WeekDayMeta[] = [];

  for (let i = 0; i < 7; i++) {
    const key = shiftDateKey(normalizedStart, i);
    const d = parseLocalDateKey(key);
    days.push({
      dateKey: key,
      weekday: WEEKDAY_SHORT_MON_SUN[i],
      dayNum: d.getDate(),
      monthShort: MONTH_SHORT_NAMES[d.getMonth()],
      isToday: key === todayKey,
    });
  }

  const first = days[0];
  const last = days[6];
  const firstYear = parseLocalDateKey(first.dateKey).getFullYear();
  const lastYear = parseLocalDateKey(last.dateKey).getFullYear();
  const label =
    firstYear === lastYear
      ? `${first.monthShort} ${first.dayNum} – ${last.monthShort} ${last.dayNum}, ${lastYear}`
      : `${first.monthShort} ${first.dayNum}, ${firstYear} – ${last.monthShort} ${last.dayNum}, ${lastYear}`;

  return {
    from: normalizedStart,
    to: shiftDateKey(normalizedStart, 7),
    label,
    days,
  };
};

/**
 * Generates Mon–Sun calendar grid cells covering the target month (35 or 42 cells).
 */
export const getMonthGridDays = (
  year: number,
  month: number,
  todayKey: string = toLocalDateKey(new Date()),
): MonthGridCell[] => {
  const firstOfMonth = new Date(year, month, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, month + 1, 0, 12, 0, 0, 0).getDate();
  const firstDow = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const leadingEmpty = firstDow === 0 ? 6 : firstDow - 1;
  const totalCells = Math.ceil((leadingEmpty + daysInMonth) / 7) * 7;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const cellDate = new Date(year, month, 1 - leadingEmpty + i, 12, 0, 0, 0);
    const dateKey = toLocalDateKey(cellDate);
    cells.push({
      dateKey,
      day: cellDate.getDate(),
      isOutside: cellDate.getMonth() !== month || cellDate.getFullYear() !== year,
      isToday: dateKey === todayKey,
    });
  }
  return cells;
};

export const extractJobEffectiveTimestamp = (
  job: Pick<CarouselJob, 'scheduledAt' | 'createdAt'>,
): { value: string | null; isScheduled: boolean } => {
  if (typeof job.scheduledAt === 'string' && job.scheduledAt.trim().length > 0) {
    return { value: job.scheduledAt.trim(), isScheduled: true };
  }
  if (typeof job.createdAt === 'string' && job.createdAt.trim().length > 0) {
    return { value: job.createdAt.trim(), isScheduled: false };
  }
  return { value: null, isScheduled: false };
};

export const extractJobDateKey = (
  job: Pick<CarouselJob, 'scheduledAt' | 'createdAt'>,
): string | null => {
  const { value } = extractJobEffectiveTimestamp(job);
  if (!value) return null;
  const parsed = parseDateTimeInput(value);
  if (parsed) return toLocalDateKey(parsed);
  const match = DATE_PREFIX_RE.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
};

export interface CalendarAnchor {
  year: number;
  month: number;
  weekStartKey: string;
  dateKey: string;
}

/**
 * Resolves the calendar anchor (year, month, Monday weekStartKey) for a job
 * using its effective placement date (`scheduledAt ?? createdAt`).
 * Returns `null` when neither timestamp contains a valid `YYYY-MM-DD` date.
 */
export const resolveJobCalendarAnchor = (
  job: Pick<CarouselJob, 'scheduledAt' | 'createdAt'>,
): CalendarAnchor | null => {
  const dateKey = extractJobDateKey(job);
  if (!dateKey) return null;
  try {
    const parsed = parseLocalDateKey(dateKey);
    const expectedYear = Number(dateKey.slice(0, 4));
    const expectedMonth = Number(dateKey.slice(5, 7)) - 1;
    const expectedDay = Number(dateKey.slice(8, 10));
    if (
      parsed.getFullYear() !== expectedYear ||
      parsed.getMonth() !== expectedMonth ||
      parsed.getDate() !== expectedDay
    ) {
      return null;
    }
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth(),
      weekStartKey: getWeekStartKey(dateKey),
      dateKey,
    };
  } catch {
    return null;
  }
};

export const extractJobTimeLabel = (
  job: Pick<CarouselJob, 'scheduledAt' | 'createdAt'>,
): { label: string; isScheduledTime: boolean } => {
  const { value, isScheduled } = extractJobEffectiveTimestamp(job);
  if (!value) return { label: '—', isScheduledTime: false };
  const parsed = parseDateTimeInput(value);
  if (!parsed) return { label: isScheduled ? 'Scheduled' : 'Created', isScheduledTime: isScheduled };
  const hhmm = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  return { label: isScheduled ? hhmm : `${hhmm} · created`, isScheduledTime: isScheduled };
};

export const sortJobsByEffectiveTime = <T extends Pick<CarouselJob, 'scheduledAt' | 'createdAt'>>(
  jobs: readonly T[],
  direction: 'asc' | 'desc' = 'asc',
): T[] => {
  const copy = [...jobs];
  const factor = direction === 'asc' ? 1 : -1;
  copy.sort((a, b) => {
    const ta = extractJobEffectiveTimestamp(a).value ?? '';
    const tb = extractJobEffectiveTimestamp(b).value ?? '';
    return ta.localeCompare(tb) * factor;
  });
  return copy;
};

export const groupJobsByDateKey = <T extends Pick<CarouselJob, 'scheduledAt' | 'createdAt'>>(
  jobs: readonly T[],
): Map<string, T[]> => {
  const map = new Map<string, T[]>();
  const sorted = sortJobsByEffectiveTime(jobs, 'asc');
  for (const job of sorted) {
    const key = extractJobDateKey(job);
    if (!key) continue;
    const bucket = map.get(key);
    if (bucket) {
      bucket.push(job);
    } else {
      map.set(key, [job]);
    }
  }
  return map;
};

export const formatDayHeading = (dateKey: string): string => {
  try {
    const d = parseLocalDateKey(dateKey);
    return `${WEEKDAY_SHORT_SUN_SAT[d.getDay()]}, ${MONTH_SHORT_NAMES[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  } catch {
    return dateKey;
  }
};

export interface SchedulePresetOption {
  id: string;
  label: string;
  value: string;
}

/**
 * Matches GenerationService.approveJob(): only COMPLETED and APPROVED jobs
 * can be approved or rescheduled via POST /api/v1/carousels/{jobId}/approve.
 */
export const canRescheduleJob = (job: Pick<CarouselJob, 'status'>): boolean =>
  job.status === 'COMPLETED' || job.status === 'APPROVED';

/**
 * Builds a `datetime-local` value (`YYYY-MM-DDTHH:mm`) for a job dropped onto
 * `targetDateKey`, preserving the job's existing time component or defaulting
 * to `09:00` when unscheduled.
 */
export const buildDroppedScheduleValue = (
  targetDateKey: string,
  existingScheduledAt: string | null | undefined,
  defaultTime = '09:00',
): string => {
  const cleanDate = targetDateKey.trim();
  if (!DATE_KEY_RE.test(cleanDate)) {
    throw new Error(`Invalid target date key: ${targetDateKey}`);
  }
  const existingLocal = toDatetimeLocalValue(existingScheduledAt);
  const timePart = existingLocal ? existingLocal.slice(11, 16) : defaultTime;
  return `${cleanDate}T${timePart}`;
};

/**
 * Returns quick schedule preset chips (`YYYY-MM-DDTHH:mm`) relative to `baseDate`.
 */
export const buildSchedulePresets = (baseDate: Date = new Date()): SchedulePresetOption[] => {
  const baseKey = toLocalDateKey(baseDate);
  const tomorrowKey = shiftDateKey(baseKey, 1);
  const plus3Key = shiftDateKey(baseKey, 3);
  const currentWeekMon = getWeekStartKey(baseKey);
  const nextMondayKey = shiftDateKey(currentWeekMon, 7);

  return [
    { id: 'tomorrow-morning', label: 'Tomorrow 09:00', value: `${tomorrowKey}T09:00` },
    { id: 'tomorrow-evening', label: 'Tomorrow 18:00', value: `${tomorrowKey}T18:00` },
    { id: 'plus-3-days', label: '+3 Days 09:00', value: `${plus3Key}T09:00` },
    { id: 'next-monday', label: 'Next Mon 09:00', value: `${nextMondayKey}T09:00` },
  ];
};

export interface RescheduleOutcome<T> {
  ok: true;
  job: T;
  jobs: T[];
}

export interface RescheduleFailure<T> {
  ok: false;
  error: string;
  jobs: T[];
}

/**
 * Executes a reschedule call without optimistically mutating `currentJobs`.
 * On failure, returns the original `currentJobs` reference untouched alongside
 * an actionable error message so the job remains in its previous calendar slot.
 */
export const executeRescheduleWithRollback = async <T extends Pick<CarouselJob, 'jobId'>>(
  currentJobs: readonly T[],
  jobId: string,
  persist: () => Promise<T>,
): Promise<RescheduleOutcome<T> | RescheduleFailure<T>> => {
  try {
    const updated = await persist();
    const exists = currentJobs.some((item) => item.jobId === updated.jobId);
    const nextJobs = exists
      ? currentJobs.map((item) => (item.jobId === updated.jobId ? updated : item))
      : [updated, ...currentJobs];
    return { ok: true, job: updated, jobs: nextJobs };
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.message.trim().length > 0
        ? err.message
        : `Failed to reschedule job ${jobId}.`;
    return { ok: false, error: message, jobs: currentJobs as T[] };
  }
};

export const canRepurposeJob = (job: Pick<CarouselJob, 'status' | 'mediaFormat'>): boolean => {
  const format = (job.mediaFormat || 'CAROUSEL').trim().toUpperCase();
  if (format !== 'CAROUSEL') return false;
  return job.status === 'COMPLETED' || job.status === 'APPROVED' || job.status === 'PUBLISHED';
};

/**
 * Matches GenerationService.DELETABLE_JOB_STATUSES (epic-job-management Stories 1 & 3).
 * In-flight generation jobs (PENDING/GENERATING/RENDERING) use cooperative cancellation.
 * PUBLISHING and PUBLISHED are always forbidden.
 */
export const isInFlightGenerationStatus = (status: JobStatus): boolean =>
  status === 'PENDING' || status === 'GENERATING' || status === 'RENDERING';

export const canDeleteJob = (job: Pick<CarouselJob, 'status'>): boolean =>
  job.status !== 'PUBLISHING' && job.status !== 'PUBLISHED';

/**
 * Only APPROVED jobs can be pulled back to COMPLETED via POST /unapprove.
 */
export const canUnscheduleJob = (job: Pick<CarouselJob, 'status'>): boolean =>
  job.status === 'APPROVED';

/**
 * Per OQ-4: deleting a PUBLISH_FAILED job with a persisted Instagram container ID
 * requires explicit user confirmation that the post is not live on Instagram.
 */
export const requiresDeleteContainerAck = (
  job: Pick<CarouselJob, 'status' | 'instagramContainerId'>,
): boolean =>
  job.status === 'PUBLISH_FAILED' &&
  typeof job.instagramContainerId === 'string' &&
  job.instagramContainerId.trim().length > 0;

export const getDeleteDisabledReason = (job: Pick<CarouselJob, 'status'>): string | null => {
  if (canDeleteJob(job)) return null;
  switch (job.status) {
    case 'PUBLISHED':
      return 'Published posts are kept for Analytics.';
    case 'PUBLISHING':
      return 'Cannot delete while publishing to Instagram.';
    default:
      return `Cannot delete job in status ${job.status}.`;
  }
};

export const getFormatChipVariant = (mediaFormat?: string | null): 'story' | 'reel' | 'default' => {
  const normalized = (mediaFormat || '').trim().toUpperCase();
  if (normalized === 'STORY') return 'story';
  if (normalized === 'REEL') return 'reel';
  return 'default';
};

export const isReelJob = (job: Pick<CarouselJob, 'mediaFormat'>): boolean =>
  (job.mediaFormat || '').trim().toUpperCase() === 'REEL';

/**
 * Accepts only valid public `https://` video or poster URLs.
 * Rejects `http://`, `data:`, `javascript:`, relative paths, and malformed URLs.
 */
export const getHttpsVideoUrl = (raw: string | null | undefined): string | null => {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname.length > 0) {
      return trimmed;
    }
  } catch {
    // Reject malformed URLs
  }
  return null;
};

export const formatReelDuration = (seconds: number | null | undefined): string | null => {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  return `${seconds.toFixed(1)}s`;
};

export const formatVideoSize = (bytes: number | null | undefined): string | null => {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${Math.round(bytes)} B`;
};

export const formatShortSourceJobId = (sourceJobId: string): string =>
  sourceJobId.length > 8 ? `#${sourceJobId.slice(0, 8)}` : `#${sourceJobId}`;

export interface RepurposeSlideTile {
  index: number;
  label: string;
  subtitle: string;
}

export const extractRepurposeSlideTiles = (
  carouselJson: string | null | undefined,
): RepurposeSlideTile[] => {
  if (!carouselJson || !carouselJson.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(carouselJson);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return [];
  const obj = parsed as Record<string, unknown>;

  if (Array.isArray(obj.slides) && obj.slides.length > 0) {
    return obj.slides.map((entry, idx) => {
      const type =
        entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).type === 'string'
          ? String((entry as Record<string, unknown>).type)
          : 'SLIDE';
      return { index: idx + 1, label: `S${idx + 1}`, subtitle: type };
    });
  }

  const legacySlots: ReadonlyArray<{ key: string; subtitle: string }> = [
    { key: 'slide1', subtitle: 'REPO_HERO' },
    { key: 'slide2', subtitle: 'PAIN_CURE' },
    { key: 'slide3', subtitle: 'CODE_DIFF' },
    { key: 'slide4', subtitle: 'DEEP_DIVE' },
    { key: 'slide5', subtitle: 'CTA' },
  ];
  const tiles: RepurposeSlideTile[] = [];
  for (const slot of legacySlots) {
    if (obj[slot.key] && typeof obj[slot.key] === 'object') {
      tiles.push({
        index: tiles.length + 1,
        label: `S${tiles.length + 1}`,
        subtitle: slot.subtitle,
      });
    }
  }
  return tiles;
};
