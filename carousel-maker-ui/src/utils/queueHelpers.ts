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

export interface CarouselJob {
  status: JobStatus;
  imageUrls: string[];
  pdfUrl: string | null;
  jobId: string;
  tenantId: number | null;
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
  '/queue': '/#/queue',
  '/queue/': '/#/queue',
};

const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const DISPLAY_LOCAL_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?$/;

/**
 * Normalizes direct SPA paths (`/auto`, `/queue` with optional trailing slash)
 * into their `HashRouter` URLs when no hash fragment is already present.
 */
export const normalizeHashRoutePath = (pathname: string, hash: string): string | null => {
  if (hash && hash.trim().length > 0) {
    return null;
  }
  const normalized = pathname.trim().toLowerCase();
  return HASH_ROUTE_MAP[normalized] ?? null;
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
 * Validates an HTML `datetime-local` value and formats it as an ISO local
 * datetime string (`YYYY-MM-DDTHH:mm:ss`, no timezone suffix) matching
 * `insta-api`'s `LocalDateTime` contract. Returns `null` for blank input.
 */
export const normalizeScheduledAtInput = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const match = LOCAL_DATETIME_RE.exec(trimmed);
  if (!match) {
    throw new Error('Schedule time must be a valid date and time (YYYY-MM-DDTHH:mm).');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
    throw new Error('Schedule time contains an out-of-range date or time value.');
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    throw new Error('Schedule time refers to a calendar date that does not exist.');
  }

  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${String(second).padStart(2, '0')}`;
};

export const formatScheduledAt = (scheduledAt: string | null | undefined): string => {
  if (!scheduledAt || !scheduledAt.trim()) {
    return 'Immediate (unscheduled)';
  }
  const trimmed = scheduledAt.trim();
  const match = DISPLAY_LOCAL_DATETIME_RE.exec(trimmed);
  if (match) {
    return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`;
  }
  return trimmed;
};

export const toDatetimeLocalValue = (scheduledAt: string | null | undefined): string => {
  if (!scheduledAt || !scheduledAt.trim()) {
    return '';
  }
  const match = DISPLAY_LOCAL_DATETIME_RE.exec(scheduledAt.trim());
  if (!match) {
    return '';
  }
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}`;
};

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
