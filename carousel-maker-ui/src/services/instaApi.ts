import { getBrowserTimeZone } from '../utils/dateTime.ts';
import type { CarouselData, SlideBlock } from '../types/carousel';
import type { AspectRatio, MediaFormat } from '../utils/slideHelpers.ts';
import {
  isKnownInstagramAccountStatus,
  type CreateInstagramAccountPayload,
  type InstagramAccount,
  type PatchInstagramAccountPayload,
} from '../utils/instagramAccountHelpers.ts';
import {
  isKnownJobStatus,
  isTerminalSseStatus,
  normalizeScheduledAtInput,
  type CarouselJob,
  type JobStatus,
} from '../utils/queueHelpers.ts';
import { isValidSlideBlock, isValidSlideBlockArray } from '../utils/slideBlockAdapter.ts';
import {
  SLIDE_AI_MAX_CAPTION_CHARS,
  SLIDE_AI_MAX_HASHTAGS,
  SLIDE_AI_MAX_INSTRUCTION_CHARS,
  SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS,
  SLIDE_AI_MAX_SLIDES,
  SLIDE_AI_MAX_TOPIC_CHARS,
  SLIDE_AI_MIN_HASHTAGS,
  SLIDE_AI_MIN_SLIDES,
  SLIDE_AI_VARIANT_COUNT,
  type SlideAiNeighborContext,
} from '../utils/slideAiHelpers.ts';

export type {
  CarouselJob,
  CreateInstagramAccountPayload,
  InstagramAccount,
  JobStatus,
  PatchInstagramAccountPayload,
};

export const DEFAULT_INSTA_API_BASE_URL = 'http://localhost:8081';
export const DEFAULT_PILLAR = 'Go Bites';
export const DEFAULT_TONE = 'educational';
export const DEFAULT_REQUEST_TIMEOUT_MS = 90_000;
export const DEFAULT_QUEUE_TIMEOUT_MS = 30_000;
export const DEFAULT_PUBLISH_TIMEOUT_MS = 120_000;

export type DeckFormat =
  | 'REPO_CARD_LEGACY'
  | 'TUTORIAL'
  | 'COMPARISON'
  | 'DIAGRAM_EXPLAINER'
  | 'LISTICLE';

export const DECK_FORMATS: readonly DeckFormat[] = [
  'REPO_CARD_LEGACY',
  'TUTORIAL',
  'COMPARISON',
  'DIAGRAM_EXPLAINER',
  'LISTICLE',
];

export const DEFAULT_DECK_FORMAT: DeckFormat = 'REPO_CARD_LEGACY';
export const DEFAULT_NON_REPO_SLIDE_COUNT = 6;
export const MIN_DECK_SLIDE_COUNT = 3;
export const MAX_DECK_SLIDE_COUNT = 10;

export const isNonRepoDeckFormat = (format?: DeckFormat | null): boolean =>
  Boolean(format && format !== 'REPO_CARD_LEGACY');

export const parseDeckFormat = (raw?: string | null): DeckFormat => {
  if (!raw || !raw.trim()) return DEFAULT_DECK_FORMAT;
  const candidate = raw.trim().toUpperCase();
  return (DECK_FORMATS as readonly string[]).includes(candidate)
    ? (candidate as DeckFormat)
    : DEFAULT_DECK_FORMAT;
};

export const parseDeckSlideCount = (raw?: string | number | null): number => {
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isInteger(parsed)) return DEFAULT_NON_REPO_SLIDE_COUNT;
  return Math.min(MAX_DECK_SLIDE_COUNT, Math.max(MIN_DECK_SLIDE_COUNT, parsed));
};

const validateOptionalDeckParams = (deckFormat?: DeckFormat, slideCount?: number): void => {
  if (deckFormat !== undefined && !(DECK_FORMATS as readonly string[]).includes(deckFormat)) {
    throw new InstaApiError(
      `Invalid 'deckFormat' value '${String(deckFormat)}'. Supported values: ${DECK_FORMATS.join(', ')}.`,
      'VALIDATION',
    );
  }
  if (isNonRepoDeckFormat(deckFormat) && slideCount !== undefined) {
    if (
      typeof slideCount !== 'number' ||
      !Number.isInteger(slideCount) ||
      slideCount < MIN_DECK_SLIDE_COUNT ||
      slideCount > MAX_DECK_SLIDE_COUNT
    ) {
      throw new InstaApiError(
        `'slideCount' must be an integer between ${MIN_DECK_SLIDE_COUNT} and ${MAX_DECK_SLIDE_COUNT} for deckFormat ${deckFormat}.`,
        'VALIDATION',
      );
    }
  }
};

export interface GeneratedCarouselPayload extends CarouselData {
  caption?: string;
  hashtags?: string[];
  slides?: SlideBlock[];
}

export interface NormalizedGitHubRepo {
  owner: string;
  repo: string;
  topic: string;
  sourceUrl: string;
}

export interface GenerateCarouselJsonParams {
  repoInput: string;
  pillar?: string;
  tone?: string;
  targetDate?: string;
  deckFormat?: DeckFormat;
  slideCount?: number;
}

export interface GenerateCarouselJsonOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface QuotaErrorDetails {
  model?: string;
  limit?: number;
  retryIn?: string;
  retryAfterSeconds?: number;
}

export class InstaApiError extends Error {
  readonly code: 'VALIDATION' | 'HTTP' | 'NETWORK' | 'TIMEOUT' | 'INVALID_RESPONSE';
  readonly status?: number;
  readonly errorCode?: string;
  readonly quotaDetails?: QuotaErrorDetails;

  constructor(
    message: string,
    code: InstaApiError['code'],
    status?: number,
    extra?: { errorCode?: string; quotaDetails?: QuotaErrorDetails },
  ) {
    super(message);
    this.name = 'InstaApiError';
    this.code = code;
    this.status = status;
    this.errorCode = extra?.errorCode;
    this.quotaDetails = extra?.quotaDetails;
  }
}

const VALID_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;
const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

const isSafeRepoSegment = (segment: string): boolean =>
  segment.length > 0 &&
  segment !== '.' &&
  segment !== '..' &&
  VALID_SEGMENT_RE.test(segment);

const stripTrailingGit = (repo: string): string =>
  repo.toLowerCase().endsWith('.git') ? repo.slice(0, -4) : repo;

export const getInstaApiBaseUrl = (override?: string): string => {
  const envUrl =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_INSTA_API_URL === 'string'
      ? import.meta.env.VITE_INSTA_API_URL
      : '';

  const raw = (override ?? envUrl ?? '').trim() || DEFAULT_INSTA_API_BASE_URL;
  return raw.replace(/\/+$/, '');
};

/**
 * Validates and normalizes a GitHub repository URL or shorthand (`owner/repo`)
 * into canonical `owner/repo` matching `insta-api`'s `GitHubMetadataService`.
 */
export const normalizeGitHubTopic = (rawInput: string): NormalizedGitHubRepo => {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new InstaApiError(
      'Enter a GitHub repository URL (for example, https://github.com/spf13/cobra).',
      'VALIDATION',
    );
  }

  let owner = '';
  let repo = '';

  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
  const looksLikeHost = /^(www\.)?github\.com(\/|$)/i.test(trimmed);

  if (hasScheme || looksLikeHost) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(hasScheme ? trimmed : `https://${trimmed}`);
    } catch {
      throw new InstaApiError(
        'Enter a valid GitHub repository URL (for example, https://github.com/spf13/cobra).',
        'VALIDATION',
      );
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new InstaApiError(
        'Only http:// and https:// GitHub repository URLs are supported.',
        'VALIDATION',
      );
    }

    if (!GITHUB_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
      throw new InstaApiError(
        'URL must point to github.com (for example, https://github.com/spf13/cobra).',
        'VALIDATION',
      );
    }

    const segments = parsedUrl.pathname
      .split('/')
      .filter((segment) => segment.length > 0);

    if (segments.length < 2) {
      throw new InstaApiError(
        'GitHub URL must include both owner and repository (for example, https://github.com/spf13/cobra).',
        'VALIDATION',
      );
    }

    owner = segments[0];
    repo = stripTrailingGit(segments[1]);
  } else {
    if (/\s/.test(trimmed) || trimmed.includes('?') || trimmed.includes('#')) {
      throw new InstaApiError(
        'Enter a valid GitHub repository URL or owner/repo shorthand.',
        'VALIDATION',
      );
    }

    const segments = trimmed.split('/').filter((segment) => segment.length > 0);
    if (segments.length !== 2) {
      throw new InstaApiError(
        'Enter a GitHub URL (https://github.com/owner/repo) or owner/repo shorthand.',
        'VALIDATION',
      );
    }

    owner = segments[0];
    repo = stripTrailingGit(segments[1]);
  }

  if (!isSafeRepoSegment(owner) || !isSafeRepoSegment(repo)) {
    throw new InstaApiError(
      'Repository owner and name may only contain letters, numbers, dots, hyphens, and underscores.',
      'VALIDATION',
    );
  }

  const topic = `${owner}/${repo}`;
  return {
    owner,
    repo,
    topic,
    sourceUrl: `https://github.com/${topic}`,
  };
};

export const buildCarouselJsonUrl = (
  baseUrl: string,
  topic: string,
  pillar: string,
  tone: string,
  targetDate?: string,
  deckFormat?: DeckFormat,
  slideCount?: number,
): string => {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/api/v1/carousels/json`);
  url.searchParams.set('topic', topic);
  url.searchParams.set('pillar', pillar.trim() || DEFAULT_PILLAR);
  url.searchParams.set('tone', tone.trim() || DEFAULT_TONE);
  if (targetDate && targetDate.trim()) {
    url.searchParams.set('targetDate', targetDate.trim());
  }
  if (deckFormat) {
    url.searchParams.set('deckFormat', deckFormat);
  }
  if (typeof slideCount === 'number' && Number.isInteger(slideCount)) {
    url.searchParams.set('slideCount', String(slideCount));
  }
  return url.toString();
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const validateGeneratedCarouselPayload = (
  raw: unknown,
): GeneratedCarouselPayload => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected payload: root JSON value must be an object.',
      'INVALID_RESPONSE',
    );
  }

  const candidate = raw;
  const hasSupportedSlide =
    isPlainObject(candidate.slide1) ||
    isPlainObject(candidate.slide2) ||
    isPlainObject(candidate.slide3) ||
    isPlainObject(candidate.slide4) ||
    isPlainObject(candidate.slide5);
  const hasValidVariableSlides = isValidSlideBlockArray(candidate.slides);

  if (!hasSupportedSlide && !hasValidVariableSlides) {
    throw new InstaApiError(
      'API response did not contain supported slide1–slide5 objects or a non-empty valid slides[] array.',
      'INVALID_RESPONSE',
    );
  }

  return raw as GeneratedCarouselPayload;
};

export const formatRetryDuration = (totalSeconds: number): string => {
  const safeSeconds = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
};

const parseRetryAfterHeader = (response: Response): number | undefined => {
  const rawHeader = response.headers?.get?.('Retry-After');
  if (!rawHeader) return undefined;
  const parsed = Number.parseInt(rawHeader.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

export const buildHttpError = async (response: Response): Promise<InstaApiError> => {
  const fallback = `Request failed with status ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.`;
  let text = '';
  try {
    text = await response.text();
  } catch {
    return new InstaApiError(fallback, 'HTTP', response.status);
  }

  if (!text.trim()) {
    const headerRetryAfter = response.status === 429 ? parseRetryAfterHeader(response) : undefined;
    const quotaDetails =
      headerRetryAfter !== undefined
        ? { retryAfterSeconds: headerRetryAfter, retryIn: formatRetryDuration(headerRetryAfter) }
        : undefined;
    return new InstaApiError(fallback, 'HTTP', response.status, {
      errorCode: response.status === 429 ? 'AI_QUOTA_EXCEEDED' : undefined,
      quotaDetails,
    });
  }

  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const detail =
        (typeof record.message === 'string' && record.message.trim()) ||
        (typeof record.error === 'string' && record.error.trim()) ||
        (typeof record.detail === 'string' && record.detail.trim());

      const errorCode =
        typeof record.code === 'string' && record.code.trim()
          ? record.code.trim()
          : response.status === 429
            ? 'AI_QUOTA_EXCEEDED'
            : undefined;

      const model = typeof record.model === 'string' && record.model.trim() ? record.model.trim() : undefined;
      const limit = typeof record.limit === 'number' && Number.isFinite(record.limit) ? record.limit : undefined;
      const retryAfterSeconds =
        typeof record.retryAfterSeconds === 'number' && Number.isFinite(record.retryAfterSeconds)
          ? record.retryAfterSeconds
          : response.status === 429
            ? parseRetryAfterHeader(response)
            : undefined;
      const retryIn =
        typeof record.retryIn === 'string' && record.retryIn.trim()
          ? record.retryIn.trim()
          : retryAfterSeconds !== undefined
            ? formatRetryDuration(retryAfterSeconds)
            : undefined;

      const hasQuotaDetails =
        model !== undefined || limit !== undefined || retryIn !== undefined || retryAfterSeconds !== undefined;
      const quotaDetails: QuotaErrorDetails | undefined = hasQuotaDetails
        ? { model, limit, retryIn, retryAfterSeconds }
        : undefined;

      if (detail) {
        return new InstaApiError(`${detail} (HTTP ${response.status})`, 'HTTP', response.status, {
          errorCode,
          quotaDetails,
        });
      }
    }
  } catch {
    // Plain-text response body
  }

  const snippet = text.trim().slice(0, 200);
  return new InstaApiError(`${snippet} (HTTP ${response.status})`, 'HTTP', response.status);
};

export const isAbortError = (err: unknown): boolean =>
  err instanceof Error && err.name === 'AbortError';

export const fetchGeneratedCarouselJson = async (
  params: GenerateCarouselJsonParams,
  options: GenerateCarouselJsonOptions = {},
): Promise<{ payload: GeneratedCarouselPayload; repo: NormalizedGitHubRepo; requestUrl: string }> => {
  validateOptionalDeckParams(params.deckFormat, params.slideCount);
  const nonRepo = isNonRepoDeckFormat(params.deckFormat);
  let repo: NormalizedGitHubRepo;
  if (nonRepo) {
    const topic = typeof params.repoInput === 'string' ? params.repoInput.trim() : '';
    if (!topic) {
      throw new InstaApiError(
        'Enter a topic brief for your deck (for example, "Event-driven retries").',
        'VALIDATION',
      );
    }
    repo = { owner: '', repo: '', topic, sourceUrl: '' };
  } else {
    repo = normalizeGitHubTopic(params.repoInput);
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  let normalizedTargetDate: string | undefined;
  if (typeof params.targetDate === 'string' && params.targetDate.trim()) {
    try {
      normalizedTargetDate = normalizeScheduledAtInput(params.targetDate) ?? undefined;
    } catch (err: unknown) {
      throw new InstaApiError(
        err instanceof Error ? err.message : 'Invalid targetDate value.',
        'VALIDATION',
      );
    }
  }
  const requestUrl = buildCarouselJsonUrl(
    baseUrl,
    repo.topic,
    params.pillar ?? DEFAULT_PILLAR,
    params.tone ?? DEFAULT_TONE,
    normalizedTargetDate,
    params.deckFormat,
    nonRepo ? params.slideCount : undefined,
  );
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;

  const handleCallerAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', handleCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetchFn(requestUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
    } catch (err: unknown) {
      if (timedOut) {
        throw new InstaApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s while waiting for insta-api.`,
          'TIMEOUT',
        );
      }
      if (options.signal?.aborted || isAbortError(err)) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Network failure';
      throw new InstaApiError(
        `Could not reach insta-api at ${baseUrl}. Make sure the backend is running. (${message})`,
        'NETWORK',
      );
    }

    if (!response.ok) {
      throw await buildHttpError(response);
    }

    let rawJson: unknown;
    try {
      rawJson = await response.json();
    } catch (err: unknown) {
      if (timedOut) {
        throw new InstaApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s while reading response from insta-api.`,
          'TIMEOUT',
        );
      }
      if (options.signal?.aborted || isAbortError(err)) {
        throw err;
      }
      throw new InstaApiError(
        'API returned invalid JSON that could not be parsed.',
        'INVALID_RESPONSE',
        response.status,
      );
    }

    const payload = validateGeneratedCarouselPayload(rawJson);
    return { payload, repo, requestUrl };
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', handleCallerAbort);
    }
  }
};

export interface QueueRequestOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const requestInstaApiJson = async (
  url: string,
  init: RequestInit,
  options: QueueRequestOptions = {},
  defaultTimeoutMs = DEFAULT_QUEUE_TIMEOUT_MS,
): Promise<{ data: unknown; status: number }> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;

  const controller = new AbortController();
  let timedOut = false;

  const handleCallerAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener('abort', handleCallerAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetchFn(url, {
        ...init,
        headers: {
          Accept: 'application/json',
          ...(init.headers ?? {}),
        },
        signal: controller.signal,
      });
    } catch (err: unknown) {
      if (timedOut) {
        throw new InstaApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s while waiting for insta-api.`,
          'TIMEOUT',
        );
      }
      if (options.signal?.aborted || isAbortError(err)) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Network failure';
      throw new InstaApiError(
        `Could not reach insta-api at ${baseUrl}. Make sure the backend is running. (${message})`,
        'NETWORK',
      );
    }

    if (!response.ok) {
      throw await buildHttpError(response);
    }

    if (response.status === 204) {
      return { data: undefined, status: response.status };
    }

    try {
      const data: unknown = await response.json();
      return { data, status: response.status };
    } catch (err: unknown) {
      if (timedOut) {
        throw new InstaApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s while reading response from insta-api.`,
          'TIMEOUT',
        );
      }
      if (options.signal?.aborted || isAbortError(err)) {
        throw err;
      }
      throw new InstaApiError(
        'API returned invalid JSON that could not be parsed.',
        'INVALID_RESPONSE',
        response.status,
      );
    }
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', handleCallerAbort);
    }
  }
};

const asOptionalString = (value: unknown): string | null =>
  typeof value === 'string' ? value : null;

const asOptionalNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const validateCarouselJob = (raw: unknown): CarouselJob => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected job entry: expected an object.',
      'INVALID_RESPONSE',
    );
  }

  const jobId = typeof raw.jobId === 'string' ? raw.jobId.trim() : '';
  if (!jobId) {
    throw new InstaApiError(
      'API returned a job without a valid jobId.',
      'INVALID_RESPONSE',
    );
  }

  const rawStatus = typeof raw.status === 'string' ? raw.status.trim() : '';
  if (!rawStatus || !isKnownJobStatus(rawStatus)) {
    throw new InstaApiError(
      `API returned an unrecognized job status: ${JSON.stringify(raw.status)}.`,
      'INVALID_RESPONSE',
    );
  }

  if (typeof raw.dryRun !== 'boolean') {
    throw new InstaApiError(
      'API returned a job without a boolean dryRun flag.',
      'INVALID_RESPONSE',
    );
  }

  let imageUrls: string[] = [];
  if (raw.imageUrls !== undefined && raw.imageUrls !== null) {
    if (!Array.isArray(raw.imageUrls) || raw.imageUrls.some((item) => typeof item !== 'string')) {
      throw new InstaApiError(
        'API returned a job with an invalid imageUrls list.',
        'INVALID_RESPONSE',
      );
    }
    imageUrls = raw.imageUrls;
  }

  const job: CarouselJob = {
    jobId,
    status: rawStatus,
    imageUrls,
    pdfUrl: asOptionalString(raw.pdfUrl),
    tenantId: asOptionalNumber(raw.tenantId),
    topic: typeof raw.topic === 'string' ? raw.topic : '',
    caption: asOptionalString(raw.caption),
    hashtags: asOptionalString(raw.hashtags),
    carouselJson: asOptionalString(raw.carouselJson),
    qaScore: asOptionalNumber(raw.qaScore),
    qaNotes: asOptionalString(raw.qaNotes),
    scheduledAt: asOptionalString(raw.scheduledAt),
    errorMessage: asOptionalString(raw.errorMessage),
    instagramContainerId: asOptionalString(raw.instagramContainerId),
    instagramMediaId: asOptionalString(raw.instagramMediaId),
    dryRun: raw.dryRun,
  };
  if (raw.brandKitId !== undefined) {
    job.brandKitId = asOptionalString(raw.brandKitId);
  }
  if (raw.instagramAccountId !== undefined) {
    job.instagramAccountId = asOptionalString(raw.instagramAccountId);
  }
  if (raw.mediaFormat !== undefined) {
    job.mediaFormat = asOptionalString(raw.mediaFormat) ?? 'CAROUSEL';
  }
  if (raw.sourceJobId !== undefined) {
    job.sourceJobId = asOptionalString(raw.sourceJobId);
  }
  if (raw.aspectRatio !== undefined) {
    job.aspectRatio = asOptionalString(raw.aspectRatio);
  }
  if (raw.createdAt !== undefined) {
    job.createdAt = asOptionalString(raw.createdAt);
  }
  if (raw.videoUrl !== undefined) {
    job.videoUrl = asOptionalString(raw.videoUrl);
  }
  if (raw.coverUrl !== undefined) {
    job.coverUrl = asOptionalString(raw.coverUrl);
  }
  if (raw.durationSeconds !== undefined) {
    job.durationSeconds = asOptionalNumber(raw.durationSeconds);
  }
  if (raw.videoSizeBytes !== undefined) {
    job.videoSizeBytes = asOptionalNumber(raw.videoSizeBytes);
  }
  if (raw.audioTrackId !== undefined) {
    job.audioTrackId = asOptionalString(raw.audioTrackId);
  }
  if (raw.reelSpecJson !== undefined) {
    job.reelSpecJson = asOptionalString(raw.reelSpecJson);
  }
  if (typeof raw.publishToThreads === 'boolean') {
    job.publishToThreads = raw.publishToThreads;
  }
  if (raw.threadsAccountId !== undefined) {
    job.threadsAccountId = asOptionalString(raw.threadsAccountId);
  }
  if (raw.threadsStatus !== undefined) {
    job.threadsStatus = asOptionalString(raw.threadsStatus);
  }
  if (raw.threadsText !== undefined) {
    job.threadsText = asOptionalString(raw.threadsText);
  }
  if (raw.threadsMediaId !== undefined) {
    job.threadsMediaId = asOptionalString(raw.threadsMediaId);
  }
  if (raw.threadsErrorMessage !== undefined) {
    job.threadsErrorMessage = asOptionalString(raw.threadsErrorMessage);
  }
  return job;
};

export const validateCarouselJobList = (raw: unknown): CarouselJob[] => {
  if (!Array.isArray(raw)) {
    throw new InstaApiError(
      'API returned an unexpected queue response: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  return raw.map((item) => validateCarouselJob(item));
};

const requireJobId = (jobId: string): string => {
  const trimmed = jobId.trim();
  if (!trimmed) {
    throw new InstaApiError('Job ID is required.', 'VALIDATION');
  }
  return encodeURIComponent(trimmed);
};

export interface FetchCarouselJobsOptions extends QueueRequestOptions {
  from?: string | null;
  to?: string | null;
  tz?: string | null;
  instagramAccountId?: string | null;
}

export const fetchCarouselJobs = async (
  options: FetchCarouselJobsOptions = {},
): Promise<CarouselJob[]> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const from = typeof options.from === 'string' ? options.from.trim() : '';
  const to = typeof options.to === 'string' ? options.to.trim() : '';
  const instagramAccountId =
    typeof options.instagramAccountId === 'string' ? options.instagramAccountId.trim() : '';

  if ((from && !to) || (!from && to)) {
    throw new InstaApiError(
      "Both 'from' and 'to' query parameters are required when filtering by date range.",
      'VALIDATION',
    );
  }

  const params = new URLSearchParams();
  if (from && to) {
    params.set('from', from);
    params.set('to', to);
    const tz = options.tz?.trim() || getBrowserTimeZone();
    if (tz) {
      params.set('tz', tz);
    }
  }
  if (instagramAccountId) {
    params.set('instagramAccountId', instagramAccountId);
  }
  const query = params.toString();
  const url = query ? `${baseUrl}/api/v1/carousels?${query}` : `${baseUrl}/api/v1/carousels`;

  const { data } = await requestInstaApiJson(
    url,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateCarouselJobList(data);
};

export interface SubmitCarouselJobParams {
  topic: string;
  pillar: string;
  tone: string;
  targetDate?: string | null;
  templateName?: string | null;
  deckFormat?: DeckFormat;
  slideCount?: number;
  brandKitId?: string | null;
  instagramAccountId?: string | null;
  mediaFormat?: MediaFormat;
  aspectRatio?: AspectRatio;
  audioTrackId?: string | null;
  targetDurationSeconds?: number | null;
}

export interface AudioTrack {
  id: string;
  label: string;
  mood: string;
  durationSeconds: number;
  license: string;
}

export const validateAudioTrackList = (raw: unknown): AudioTrack[] => {
  const list = Array.isArray(raw)
    ? raw
    : isPlainObject(raw) && Array.isArray(raw.items)
      ? raw.items
      : null;
  if (!list) {
    throw new InstaApiError(
      'API returned an unexpected audio track catalog: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  const tracks: AudioTrack[] = [];
  for (const item of list) {
    if (!isPlainObject(item)) continue;
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    if (!id) continue;
    tracks.push({
      id,
      label: typeof item.label === 'string' && item.label.trim() ? item.label.trim() : id,
      mood: typeof item.mood === 'string' ? item.mood.trim() : '',
      durationSeconds:
        typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds)
          ? item.durationSeconds
          : 0,
      license: typeof item.license === 'string' ? item.license.trim() : '',
    });
  }
  return tracks;
};

export const fetchReelAudioTracks = async (
  options: QueueRequestOptions = {},
): Promise<AudioTrack[]> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/reels/audio-tracks`,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateAudioTrackList(data);
};

export interface JobStatusEvent {
  jobId: string;
  status: JobStatus;
  message: string;
  timestamp: string;
}

export interface JobEventSourceLike {
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  removeEventListener?(type: string, listener: (event: MessageEvent<string>) => void): void;
  onerror: ((event: Event) => void) | null;
  close(): void;
}

export const submitCarouselJob = async (
  params: SubmitCarouselJobParams,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const topic = typeof params.topic === 'string' ? params.topic.trim() : '';
  const pillar = typeof params.pillar === 'string' ? params.pillar.trim() : '';
  const tone = typeof params.tone === 'string' ? params.tone.trim() : '';

  if (!topic) {
    throw new InstaApiError('Topic is required to queue a generation job.', 'VALIDATION');
  }
  if (!pillar) {
    throw new InstaApiError('Pillar is required to queue a generation job.', 'VALIDATION');
  }
  if (!tone) {
    throw new InstaApiError('Tone is required to queue a generation job.', 'VALIDATION');
  }

  let normalizedTargetDate: string | null = null;
  if (typeof params.targetDate === 'string' && params.targetDate.trim()) {
    try {
      normalizedTargetDate = normalizeScheduledAtInput(params.targetDate);
    } catch (err: unknown) {
      throw new InstaApiError(
        err instanceof Error ? err.message : 'Invalid target date timestamp.',
        'VALIDATION',
      );
    }
  }

  validateOptionalDeckParams(params.deckFormat, params.slideCount);

  const templateName =
    typeof params.templateName === 'string' && params.templateName.trim()
      ? params.templateName.trim()
      : undefined;

  const body: Record<string, string | number> = { topic, pillar, tone };
  if (normalizedTargetDate) body.targetDate = normalizedTargetDate;
  if (templateName) body.templateName = templateName;
  if (params.deckFormat) body.deckFormat = params.deckFormat;
  if (
    isNonRepoDeckFormat(params.deckFormat) &&
    typeof params.slideCount === 'number' &&
    Number.isInteger(params.slideCount)
  ) {
    body.slideCount = params.slideCount;
  }
  if (typeof params.brandKitId === 'string' && params.brandKitId.trim()) {
    body.brandKitId = params.brandKitId.trim();
  }
  if (typeof params.instagramAccountId === 'string' && params.instagramAccountId.trim()) {
    body.instagramAccountId = params.instagramAccountId.trim();
  }
  if (params.mediaFormat) {
    body.mediaFormat = params.mediaFormat;
  }
  if (params.mediaFormat === 'REEL') {
    body.aspectRatio = '9:16';
    if (params.targetDurationSeconds !== undefined && params.targetDurationSeconds !== null) {
      if (
        typeof params.targetDurationSeconds !== 'number' ||
        !Number.isFinite(params.targetDurationSeconds) ||
        params.targetDurationSeconds < 3 ||
        params.targetDurationSeconds > 60
      ) {
        throw new InstaApiError(
          'targetDurationSeconds must be between 3 and 60 seconds.',
          'VALIDATION',
        );
      }
      body.targetDurationSeconds = params.targetDurationSeconds;
    }
    body.audioTrackId =
      typeof params.audioTrackId === 'string' && params.audioTrackId.trim()
        ? params.audioTrackId.trim()
        : 'none';
  } else if (
    params.aspectRatio &&
    (params.mediaFormat === 'SINGLE_IMAGE' || params.mediaFormat === 'STORY')
  ) {
    body.aspectRatio = params.aspectRatio;
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data, status } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  if (status !== 202) {
    throw new InstaApiError(
      `Expected HTTP 202 Accepted when queueing a generation job, got ${status}.`,
      'INVALID_RESPONSE',
      status,
    );
  }
  return validateCarouselJob(data);
};

export const fetchCarouselJobById = async (
  jobId: string,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(jobId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/${encodedId}`,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export const buildJobEventsUrl = (jobId: string, baseUrl?: string): string =>
  `${getInstaApiBaseUrl(baseUrl)}/api/v1/carousels/${requireJobId(jobId)}/events`;

export const parseJobStatusEvent = (raw: string): JobStatusEvent | null => {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(parsed)) return null;
  const jobId = typeof parsed.jobId === 'string' ? parsed.jobId.trim() : '';
  const status = typeof parsed.status === 'string' ? parsed.status.trim() : '';
  if (!jobId || !status || !isKnownJobStatus(status)) return null;
  return {
    jobId,
    status,
    message: typeof parsed.message === 'string' ? parsed.message : '',
    timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : '',
  };
};

export interface SubscribeToJobEventsCallbacks {
  onStatus: (event: JobStatusEvent) => void;
  onDeleted?: (jobId: string) => void;
  onError?: (err: Event) => void;
  onClose?: () => void;
}

export interface SubscribeToJobEventsOptions {
  baseUrl?: string;
  eventSourceFactory?: (url: string) => JobEventSourceLike;
}

export const subscribeToJobEvents = (
  jobId: string,
  callbacks: SubscribeToJobEventsCallbacks,
  options: SubscribeToJobEventsOptions = {},
): (() => void) => {
  const expectedJobId = jobId.trim();
  const url = buildJobEventsUrl(jobId, options.baseUrl);
  const factory =
    options.eventSourceFactory ??
    (typeof EventSource !== 'undefined'
      ? (targetUrl: string) => new EventSource(targetUrl) as unknown as JobEventSourceLike
      : undefined);

  if (!factory) {
    callbacks.onError?.(new Event('error'));
    return () => {};
  }

  let source: JobEventSourceLike;
  try {
    source = factory(url);
  } catch {
    callbacks.onError?.(new Event('error'));
    return () => {};
  }

  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    source.removeEventListener?.('status', handleStatus);
    source.removeEventListener?.('deleted', handleDeleted);
    source.onerror = null;
    try {
      source.close();
    } catch {
      // Ignore close errors
    }
    callbacks.onClose?.();
  };

  const handleStatus = (event: MessageEvent<string>) => {
    if (closed) return;
    const parsed = parseJobStatusEvent(event.data);
    if (!parsed || parsed.jobId !== expectedJobId) return;
    callbacks.onStatus(parsed);
    if (isTerminalSseStatus(parsed.status)) {
      cleanup();
    }
  };

  const handleDeleted = (event: MessageEvent<string>) => {
    if (closed) return;
    let deletedJobId = expectedJobId;
    if (typeof event.data === 'string' && event.data.trim()) {
      try {
        const parsed = JSON.parse(event.data) as { jobId?: unknown };
        if (typeof parsed.jobId === 'string' && parsed.jobId.trim()) {
          deletedJobId = parsed.jobId.trim();
        }
      } catch {
        // Fall back to expectedJobId
      }
    }
    if (deletedJobId !== expectedJobId) return;
    callbacks.onDeleted?.(deletedJobId);
    cleanup();
  };

  source.addEventListener('status', handleStatus);
  source.addEventListener('deleted', handleDeleted);
  source.onerror = (err: Event) => {
    if (closed) return;
    cleanup();
    callbacks.onError?.(err);
  };

  return cleanup;
};

export const approveCarouselJob = async (
  jobId: string,
  scheduledAt?: string | null,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(jobId);
  let normalizedSchedule: string | null = null;
  if (typeof scheduledAt === 'string') {
    try {
      normalizedSchedule = normalizeScheduledAtInput(scheduledAt);
    } catch (err: unknown) {
      throw new InstaApiError(
        err instanceof Error ? err.message : 'Invalid schedule timestamp.',
        'VALIDATION',
      );
    }
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/${encodedId}/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(normalizedSchedule ? { scheduledAt: normalizedSchedule } : {}),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export const publishCarouselJobNow = async (
  jobId: string,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(jobId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/${encodedId}/publish-now`,
    { method: 'POST' },
    options,
    DEFAULT_PUBLISH_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export const retryCarouselJob = async (
  jobId: string,
  retryOptions: { resetContainer?: boolean } = {},
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(jobId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const url = new URL(`${baseUrl}/api/v1/carousels/${encodedId}/retry`);
  if (retryOptions.resetContainer) {
    url.searchParams.set('resetContainer', 'true');
  }
  const { data } = await requestInstaApiJson(
    url.toString(),
    { method: 'POST' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export const unapproveCarouselJob = async (
  jobId: string,
  unapproveOptions: { clearSchedule?: boolean } = {},
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(jobId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const clearSchedule = unapproveOptions.clearSchedule ?? true;
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/${encodedId}/unapprove`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clearSchedule }),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export const deleteCarouselJob = async (
  jobId: string,
  options: QueueRequestOptions & { cleanupAssets?: boolean } = {},
): Promise<void> => {
  const encodedId = requireJobId(jobId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const url = new URL(`${baseUrl}/api/v1/carousels/${encodedId}`);
  if (options.cleanupAssets === false) {
    url.searchParams.set('cleanupAssets', 'false');
  }
  await requestInstaApiJson(
    url.toString(),
    { method: 'DELETE' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
};

export interface BulkDeleteSkippedJob {
  jobId: string;
  reason: string;
  status: string | null;
}

export interface BulkDeleteJobsResponse {
  deletedIds: string[];
  skipped: BulkDeleteSkippedJob[];
}

export const bulkDeleteCarouselJobs = async (
  jobIds: readonly string[],
  options: QueueRequestOptions & { cleanupAssets?: boolean } = {},
): Promise<BulkDeleteJobsResponse> => {
  const uniqueIds = Array.from(new Set(jobIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new InstaApiError('Select at least 1 job to delete.', 'VALIDATION');
  }
  if (uniqueIds.length > 50) {
    throw new InstaApiError('Cannot bulk delete more than 50 jobs at once.', 'VALIDATION');
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/bulk-delete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobIds: uniqueIds,
        cleanupAssets: options.cleanupAssets ?? true,
      }),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  if (!isPlainObject(data)) {
    throw new InstaApiError('Invalid bulk-delete response payload.', 'INVALID_RESPONSE');
  }
  const deletedIds = Array.isArray(data.deletedIds)
    ? data.deletedIds.filter((id): id is string => typeof id === 'string')
    : [];
  const skipped = Array.isArray(data.skipped)
    ? data.skipped
        .filter((entry): entry is Record<string, unknown> => isPlainObject(entry))
        .map((entry) => ({
          jobId: typeof entry.jobId === 'string' ? entry.jobId : '',
          reason: typeof entry.reason === 'string' ? entry.reason : 'Skipped',
          status: typeof entry.status === 'string' ? entry.status : null,
        }))
    : [];
  return { deletedIds, skipped };
};

export const MAX_UPLOAD_SLIDES = 10;
export const MAX_STATIC_JPEG_BYTES = 8 * 1024 * 1024;

export interface UploadCarouselParams {
  files: ReadonlyArray<{ blob: Blob; fileName?: string }>;
  topic: string;
  pillar?: string;
  tone?: string;
  caption?: string;
  hashtags?: string;
  scheduledAt?: string | null;
  approveImmediately?: boolean;
  brandKitId?: string | null;
  instagramAccountId?: string | null;
  mediaFormat?: MediaFormat;
  aspectRatio?: AspectRatio;
}

export const uploadCarouselSlides = async (
  params: UploadCarouselParams,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const cleanTopic = params.topic.trim();
  if (!cleanTopic) {
    throw new InstaApiError('Topic is required before uploading to Instagram.', 'VALIDATION');
  }

  const isStaticSingleFrame = params.mediaFormat === 'SINGLE_IMAGE' || params.mediaFormat === 'STORY';
  const isStory = params.mediaFormat === 'STORY';

  if (!Array.isArray(params.files) || params.files.length === 0) {
    throw new InstaApiError(
      isStaticSingleFrame
        ? `Exactly 1 JPEG file is required for ${params.mediaFormat} uploads.`
        : 'At least 1 PNG slide is required for upload.',
      'VALIDATION',
    );
  }

  if (isStaticSingleFrame) {
    if (params.files.length !== 1) {
      throw new InstaApiError(
        `Exactly 1 JPEG file is required for ${params.mediaFormat} uploads.`,
        'VALIDATION',
      );
    }
    const file = params.files[0];
    if (!file || !(file.blob instanceof Blob) || file.blob.size === 0) {
      throw new InstaApiError('JPEG image data is empty.', 'VALIDATION');
    }
    const mime = file.blob.type ? file.blob.type.toLowerCase() : '';
    if (mime && mime !== 'image/jpeg' && mime !== 'image/jpg') {
      throw new InstaApiError(
        `${params.mediaFormat} upload must be a JPEG image (got ${file.blob.type}).`,
        'VALIDATION',
      );
    }
    if (file.blob.size > MAX_STATIC_JPEG_BYTES) {
      throw new InstaApiError(
        "JPEG exceeds Instagram's 8 MB limit. Export stopped; your canvas and drafts are intact.",
        'VALIDATION',
      );
    }
  } else {
    if (params.files.length > MAX_UPLOAD_SLIDES) {
      throw new InstaApiError(
        `At most ${MAX_UPLOAD_SLIDES} PNG slides can be uploaded at once.`,
        'VALIDATION',
      );
    }

    for (let i = 0; i < params.files.length; i++) {
      const file = params.files[i];
      if (!file || !(file.blob instanceof Blob) || file.blob.size === 0) {
        throw new InstaApiError(`Slide ${i + 1} PNG data is empty.`, 'VALIDATION');
      }
      if (file.blob.type && file.blob.type.toLowerCase() !== 'image/png') {
        throw new InstaApiError(
          `Slide ${i + 1} must be a PNG image (got ${file.blob.type}).`,
          'VALIDATION',
        );
      }
    }
  }

  let normalizedSchedule: string | null = null;
  if (typeof params.scheduledAt === 'string') {
    try {
      normalizedSchedule = normalizeScheduledAtInput(params.scheduledAt);
    } catch (err: unknown) {
      throw new InstaApiError(
        err instanceof Error ? err.message : 'Invalid schedule timestamp.',
        'VALIDATION',
      );
    }
  }

  const formData = new FormData();
  params.files.forEach((file, idx) => {
    const defaultName = isStaticSingleFrame ? `frame_${idx + 1}.jpg` : `slide_${idx + 1}.png`;
    const name = file.fileName?.trim() || defaultName;
    formData.append('files', file.blob, name);
  });
  formData.append('topic', cleanTopic);

  if (params.pillar && params.pillar.trim()) {
    formData.append('pillar', params.pillar.trim());
  }
  if (params.tone && params.tone.trim()) {
    formData.append('tone', params.tone.trim());
  }
  if (!isStory && params.caption && params.caption.trim()) {
    formData.append('caption', params.caption.trim());
  }
  if (!isStory && params.hashtags && params.hashtags.trim()) {
    formData.append('hashtags', params.hashtags.trim());
  }
  if (normalizedSchedule) {
    formData.append('scheduledAt', normalizedSchedule);
  }
  if (typeof params.brandKitId === 'string' && params.brandKitId.trim()) {
    formData.append('brandKitId', params.brandKitId.trim());
  }
  if (typeof params.instagramAccountId === 'string' && params.instagramAccountId.trim()) {
    formData.append('instagramAccountId', params.instagramAccountId.trim());
  }
  if (params.mediaFormat) {
    formData.append('mediaFormat', params.mediaFormat);
  }
  if (isStaticSingleFrame && params.aspectRatio) {
    formData.append('aspectRatio', params.aspectRatio);
  }
  formData.append('approveImmediately', String(Boolean(params.approveImmediately)));

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/upload`,
    {
      method: 'POST',
      body: formData,
    },
    options,
    DEFAULT_PUBLISH_TIMEOUT_MS,
  );
  return validateCarouselJob(data);
};

export interface RepurposeCarouselJobParams {
  targetFormat: 'SINGLE_IMAGE' | 'STORY' | 'REEL';
  aspectRatio?: AspectRatio;
  slideIndex?: number;
  instagramAccountId?: string | null;
  brandKitId?: string | null;
  scheduledAt?: string | null;
  audioTrackId?: string | null;
  targetDurationSeconds?: number | null;
  includeOutro?: boolean;
}

export const repurposeCarouselJob = async (
  sourceJobId: string,
  params: RepurposeCarouselJobParams,
  options: QueueRequestOptions = {},
): Promise<CarouselJob> => {
  const encodedId = requireJobId(sourceJobId);
  if (
    params.targetFormat !== 'SINGLE_IMAGE' &&
    params.targetFormat !== 'STORY' &&
    params.targetFormat !== 'REEL'
  ) {
    throw new InstaApiError(
      `Invalid targetFormat '${String(params.targetFormat)}'. Supported values: SINGLE_IMAGE, STORY, REEL.`,
      'VALIDATION',
    );
  }
  const isReel = params.targetFormat === 'REEL';
  const slideIndex = params.slideIndex ?? 1;
  if (!isReel && (!Number.isInteger(slideIndex) || slideIndex < 1)) {
    throw new InstaApiError('slideIndex must be a positive integer (1-based).', 'VALIDATION');
  }
  if (
    isReel &&
    params.targetDurationSeconds !== undefined &&
    params.targetDurationSeconds !== null &&
    (typeof params.targetDurationSeconds !== 'number' ||
      !Number.isFinite(params.targetDurationSeconds) ||
      params.targetDurationSeconds < 3 ||
      params.targetDurationSeconds > 60)
  ) {
    throw new InstaApiError(
      'targetDurationSeconds must be between 3 and 60 seconds.',
      'VALIDATION',
    );
  }
  let normalizedSchedule: string | null = null;
  if (typeof params.scheduledAt === 'string' && params.scheduledAt.trim()) {
    try {
      normalizedSchedule = normalizeScheduledAtInput(params.scheduledAt);
    } catch (err: unknown) {
      throw new InstaApiError(
        err instanceof Error ? err.message : 'Invalid schedule timestamp.',
        'VALIDATION',
      );
    }
  }

  const body: Record<string, string | number | boolean> = {
    targetFormat: params.targetFormat,
  };
  if (isReel) {
    body.aspectRatio = '9:16';
    if (typeof params.audioTrackId === 'string' && params.audioTrackId.trim()) {
      body.audioTrackId = params.audioTrackId.trim();
    } else {
      body.audioTrackId = 'none';
    }
    if (params.targetDurationSeconds !== undefined && params.targetDurationSeconds !== null) {
      body.targetDurationSeconds = params.targetDurationSeconds;
    }
    if (params.includeOutro !== undefined) {
      body.includeOutro = Boolean(params.includeOutro);
    }
  } else {
    body.slideIndex = slideIndex;
    if (params.aspectRatio) {
      body.aspectRatio = params.aspectRatio;
    }
  }
  if (typeof params.instagramAccountId === 'string' && params.instagramAccountId.trim()) {
    body.instagramAccountId = params.instagramAccountId.trim();
  }
  if (typeof params.brandKitId === 'string' && params.brandKitId.trim()) {
    body.brandKitId = params.brandKitId.trim();
  }
  if (normalizedSchedule) {
    body.scheduledAt = normalizedSchedule;
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data, status } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/${encodedId}/repurpose`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    options,
    DEFAULT_PUBLISH_TIMEOUT_MS,
  );
  if (isReel && status !== 202) {
    throw new InstaApiError(
      `Expected HTTP 202 Accepted when queueing a REEL repurpose job, got ${status}.`,
      'INVALID_RESPONSE',
      status,
    );
  }
  return validateCarouselJob(data);
};

export interface MetricTotals {
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  engagementScore: number;
}

export interface MetricAverages {
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  engagementScore: number;
}

export interface GroupMetrics {
  postCount: number;
  avgViews: number;
  avgReach: number;
  avgLikes: number;
  avgComments: number;
  avgSaved: number;
  avgShares: number;
  avgEngagementScore: number;
}

export interface CollectionResult {
  collected: number;
  skipped: number;
  failed: number;
}

export interface AnalyticsSummary {
  totalSamples: number;
  avgEngagementByPillar: Record<string, number>;
  avgEngagementByTone: Record<string, number>;
  recommendedPillar: string;
  totalPosts?: number;
  lastCollectedAt?: string | null;
  totals?: MetricTotals;
  averages?: MetricAverages;
  pillarMetrics?: Record<string, GroupMetrics>;
  toneMetrics?: Record<string, GroupMetrics>;
  formatMetrics?: Record<string, GroupMetrics>;
}

const requireFiniteMetric = (
  record: Record<string, unknown>,
  key: string,
  context: string,
): number => {
  const value = record[key];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new InstaApiError(
      `API returned an unexpected analytics summary: '${context}.${key}' must be a non-negative finite number.`,
      'INVALID_RESPONSE',
    );
  }
  return value;
};

const validateMetricAggregate = (
  raw: unknown,
  fieldName: string,
): MetricTotals => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      `API returned an unexpected analytics summary: '${fieldName}' must be an object.`,
      'INVALID_RESPONSE',
    );
  }
  return {
    views: requireFiniteMetric(raw, 'views', fieldName),
    reach: requireFiniteMetric(raw, 'reach', fieldName),
    likes: requireFiniteMetric(raw, 'likes', fieldName),
    comments: requireFiniteMetric(raw, 'comments', fieldName),
    saved: requireFiniteMetric(raw, 'saved', fieldName),
    shares: requireFiniteMetric(raw, 'shares', fieldName),
    engagementScore: requireFiniteMetric(raw, 'engagementScore', fieldName),
  };
};

const validateGroupMetricsMap = (
  raw: unknown,
  fieldName: string,
): Record<string, GroupMetrics> => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      `API returned an unexpected analytics summary: '${fieldName}' must be an object.`,
      'INVALID_RESPONSE',
    );
  }
  const normalized: Record<string, GroupMetrics> = {};
  for (const [key, entry] of Object.entries(raw)) {
    if (!isPlainObject(entry)) {
      throw new InstaApiError(
        `API returned an unexpected analytics summary: '${fieldName}.${key}' must be an object.`,
        'INVALID_RESPONSE',
      );
    }
    const postCount = entry.postCount;
    if (typeof postCount !== 'number' || !Number.isInteger(postCount) || postCount < 0) {
      throw new InstaApiError(
        `API returned an unexpected analytics summary: '${fieldName}.${key}.postCount' must be a non-negative integer.`,
        'INVALID_RESPONSE',
      );
    }
    normalized[key] = {
      postCount,
      avgViews: requireFiniteMetric(entry, 'avgViews', `${fieldName}.${key}`),
      avgReach: requireFiniteMetric(entry, 'avgReach', `${fieldName}.${key}`),
      avgLikes: requireFiniteMetric(entry, 'avgLikes', `${fieldName}.${key}`),
      avgComments: requireFiniteMetric(entry, 'avgComments', `${fieldName}.${key}`),
      avgSaved: requireFiniteMetric(entry, 'avgSaved', `${fieldName}.${key}`),
      avgShares: requireFiniteMetric(entry, 'avgShares', `${fieldName}.${key}`),
      avgEngagementScore: requireFiniteMetric(entry, 'avgEngagementScore', `${fieldName}.${key}`),
    };
  }
  return normalized;
};

const validateEngagementMap = (raw: unknown, fieldName: string): Record<string, number> => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      `API returned an unexpected analytics summary: '${fieldName}' must be an object.`,
      'INVALID_RESPONSE',
    );
  }

  const normalized: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new InstaApiError(
        `API returned an unexpected analytics summary: '${fieldName}.${key}' must be a finite number.`,
        'INVALID_RESPONSE',
      );
    }
    normalized[key] = value;
  }
  return normalized;
};

export const validateAnalyticsSummary = (raw: unknown): AnalyticsSummary => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected analytics summary: root JSON value must be an object.',
      'INVALID_RESPONSE',
    );
  }

  if (
    typeof raw.totalSamples !== 'number' ||
    !Number.isInteger(raw.totalSamples) ||
    raw.totalSamples < 0
  ) {
    throw new InstaApiError(
      "API returned an unexpected analytics summary: 'totalSamples' must be a non-negative integer.",
      'INVALID_RESPONSE',
    );
  }

  const avgEngagementByPillar = validateEngagementMap(
    raw.avgEngagementByPillar,
    'avgEngagementByPillar',
  );
  const avgEngagementByTone = validateEngagementMap(
    raw.avgEngagementByTone,
    'avgEngagementByTone',
  );

  if (typeof raw.recommendedPillar !== 'string' || raw.recommendedPillar.trim().length === 0) {
    throw new InstaApiError(
      "API returned an unexpected analytics summary: 'recommendedPillar' must be a non-blank string.",
      'INVALID_RESPONSE',
    );
  }

  const summary: AnalyticsSummary = {
    totalSamples: raw.totalSamples,
    avgEngagementByPillar,
    avgEngagementByTone,
    recommendedPillar: raw.recommendedPillar,
  };

  if (raw.totalPosts !== undefined) {
    if (
      typeof raw.totalPosts !== 'number' ||
      !Number.isInteger(raw.totalPosts) ||
      raw.totalPosts < 0
    ) {
      throw new InstaApiError(
        "API returned an unexpected analytics summary: 'totalPosts' must be a non-negative integer.",
        'INVALID_RESPONSE',
      );
    }
    summary.totalPosts = raw.totalPosts;
  }

  if (raw.lastCollectedAt !== undefined) {
    if (raw.lastCollectedAt === null) {
      summary.lastCollectedAt = null;
    } else if (
      typeof raw.lastCollectedAt === 'string' &&
      raw.lastCollectedAt.trim().length > 0 &&
      !Number.isNaN(Date.parse(raw.lastCollectedAt))
    ) {
      summary.lastCollectedAt = raw.lastCollectedAt;
    } else {
      throw new InstaApiError(
        "API returned an unexpected analytics summary: 'lastCollectedAt' must be an ISO-8601 timestamp string or null.",
        'INVALID_RESPONSE',
      );
    }
  }

  if (raw.totals !== undefined) {
    summary.totals = validateMetricAggregate(raw.totals, 'totals');
  }
  if (raw.averages !== undefined) {
    summary.averages = validateMetricAggregate(raw.averages, 'averages');
  }
  if (raw.pillarMetrics !== undefined) {
    summary.pillarMetrics = validateGroupMetricsMap(raw.pillarMetrics, 'pillarMetrics');
  }
  if (raw.toneMetrics !== undefined) {
    summary.toneMetrics = validateGroupMetricsMap(raw.toneMetrics, 'toneMetrics');
  }
  if (raw.formatMetrics !== undefined) {
    summary.formatMetrics = validateGroupMetricsMap(raw.formatMetrics, 'formatMetrics');
  }

  return summary;
};

export const validateCollectionResult = (raw: unknown): CollectionResult => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected collection result: root JSON value must be an object.',
      'INVALID_RESPONSE',
    );
  }
  const fields = ['collected', 'skipped', 'failed'] as const;
  for (const field of fields) {
    const val = raw[field];
    if (typeof val !== 'number' || !Number.isInteger(val) || val < 0) {
      throw new InstaApiError(
        `API returned an unexpected collection result: '${field}' must be a non-negative integer.`,
        'INVALID_RESPONSE',
      );
    }
  }
  return {
    collected: raw.collected as number,
    skipped: raw.skipped as number,
    failed: raw.failed as number,
  };
};

export type AnalyticsPlatform = 'INSTAGRAM' | 'THREADS' | 'ALL';

const normalizeAnalyticsPlatform = (raw: string | null | undefined): AnalyticsPlatform | null => {
  if (raw === undefined || raw === null) {
    return null;
  }
  const normalized = raw.trim().toUpperCase();
  if (!normalized) {
    return null;
  }
  if (normalized === 'INSTAGRAM' || normalized === 'THREADS' || normalized === 'ALL') {
    return normalized;
  }
  throw new InstaApiError(
    `Invalid 'platform' value '${raw.trim()}'. Supported values: INSTAGRAM, THREADS, ALL.`,
    'VALIDATION',
  );
};

const appendAnalyticsScopeParams = (
  params: URLSearchParams,
  options: {
    instagramAccountId?: string | null;
    threadsAccountId?: string | null;
    platform?: AnalyticsPlatform | string | null;
  },
): void => {
  const instagramAccountId =
    typeof options.instagramAccountId === 'string' ? options.instagramAccountId.trim() : '';
  const threadsAccountId =
    typeof options.threadsAccountId === 'string' ? options.threadsAccountId.trim() : '';
  if (instagramAccountId && threadsAccountId) {
    throw new InstaApiError(
      "Cannot combine 'instagramAccountId' and 'threadsAccountId' in the same query.",
      'VALIDATION',
    );
  }
  const platform = normalizeAnalyticsPlatform(options.platform);
  if (instagramAccountId && platform === 'THREADS') {
    throw new InstaApiError(
      "Cannot combine 'instagramAccountId' with platform=THREADS. Use 'threadsAccountId' instead.",
      'VALIDATION',
    );
  }
  if (threadsAccountId && platform === 'INSTAGRAM') {
    throw new InstaApiError(
      "Cannot combine 'threadsAccountId' with platform=INSTAGRAM. Use 'instagramAccountId' instead.",
      'VALIDATION',
    );
  }
  if (platform) {
    params.set('platform', platform);
  }
  if (instagramAccountId) {
    params.set('instagramAccountId', instagramAccountId);
  }
  if (threadsAccountId) {
    params.set('threadsAccountId', threadsAccountId);
  }
};

export interface FetchAnalyticsSummaryOptions extends QueueRequestOptions {
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  platform?: AnalyticsPlatform | null;
  from?: string | null;
  to?: string | null;
  tz?: string | null;
}

export const fetchAnalyticsSummary = async (
  options: FetchAnalyticsSummaryOptions = {},
): Promise<AnalyticsSummary> => {
  const from = typeof options.from === 'string' ? options.from.trim() : '';
  const to = typeof options.to === 'string' ? options.to.trim() : '';
  if ((from && !to) || (!from && to)) {
    throw new InstaApiError(
      "Both 'from' and 'to' query parameters are required when filtering analytics summary by date range.",
      'VALIDATION',
    );
  }
  const params = new URLSearchParams();
  appendAnalyticsScopeParams(params, options);
  if (from && to) {
    params.set('from', from);
    params.set('to', to);
    const tz = options.tz?.trim() || getBrowserTimeZone();
    if (tz) {
      params.set('tz', tz);
    }
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const query = params.toString();
  const url = query ? `${baseUrl}/api/v1/analytics/summary?${query}` : `${baseUrl}/api/v1/analytics/summary`;
  const { data } = await requestInstaApiJson(
    url,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateAnalyticsSummary(data);
};

export const collectAnalyticsInsights = async (
  options: QueueRequestOptions = {},
): Promise<CollectionResult> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/analytics/collect`,
    { method: 'POST' },
    options,
    DEFAULT_PUBLISH_TIMEOUT_MS,
  );
  return validateCollectionResult(data);
};

export interface AnalyticsPostRow {
  id: string;
  jobId: string | null;
  instagramAccountId: string | null;
  instagramMediaId: string | null;
  topic: string | null;
  mediaFormat: string | null;
  thumbnailUrl: string | null;
  pillar: string | null;
  tone: string | null;
  publishedAt: string | null;
  capturedAt: string | null;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  engagementScore: number;
  platform?: 'INSTAGRAM' | 'THREADS';
  threadsAccountId?: string | null;
  threadsMediaId?: string | null;
}

export type AnalyticsPostSortField =
  | 'capturedAt'
  | 'views'
  | 'reach'
  | 'likes'
  | 'comments'
  | 'saved'
  | 'shares'
  | 'engagementScore';

export interface FetchAnalyticsPostsOptions extends QueueRequestOptions {
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  platform?: AnalyticsPlatform | null;
  pillar?: string | null;
  tone?: string | null;
  mediaFormat?: string | null;
  sort?: AnalyticsPostSortField;
  dir?: 'asc' | 'desc';
  from?: string | null;
  to?: string | null;
  tz?: string | null;
}

const requireNonNegativeNumber = (
  record: Record<string, unknown>,
  field: string,
): number => {
  const value = record[field];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new InstaApiError(
      `API returned an unexpected analytics post row: '${field}' must be a non-negative finite number.`,
      'INVALID_RESPONSE',
    );
  }
  return value;
};

export const validateAnalyticsPostRow = (raw: unknown): AnalyticsPostRow => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected analytics post row: expected an object.',
      'INVALID_RESPONSE',
    );
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) {
    throw new InstaApiError(
      "API returned an unexpected analytics post row: 'id' must be a non-blank string.",
      'INVALID_RESPONSE',
    );
  }
  let platform: 'INSTAGRAM' | 'THREADS' | undefined;
  if (raw.platform !== undefined && raw.platform !== null) {
    if (typeof raw.platform !== 'string') {
      throw new InstaApiError(
        "API returned an unexpected analytics post row: 'platform' must be a string.",
        'INVALID_RESPONSE',
      );
    }
    const normalized = raw.platform.trim().toUpperCase();
    if (normalized === 'INSTAGRAM' || normalized === 'THREADS') {
      platform = normalized;
    } else if (normalized) {
      throw new InstaApiError(
        `API returned an unexpected analytics post row: invalid 'platform' value '${raw.platform}'.`,
        'INVALID_RESPONSE',
      );
    }
  }
  return {
    id,
    jobId: asOptionalString(raw.jobId),
    instagramAccountId: asOptionalString(raw.instagramAccountId),
    instagramMediaId: asOptionalString(raw.instagramMediaId),
    topic: asOptionalString(raw.topic),
    mediaFormat: asOptionalString(raw.mediaFormat),
    thumbnailUrl: asOptionalString(raw.thumbnailUrl),
    pillar: asOptionalString(raw.pillar),
    tone: asOptionalString(raw.tone),
    publishedAt: asOptionalString(raw.publishedAt),
    capturedAt: asOptionalString(raw.capturedAt),
    views: requireNonNegativeNumber(raw, 'views'),
    reach: requireNonNegativeNumber(raw, 'reach'),
    likes: requireNonNegativeNumber(raw, 'likes'),
    comments: requireNonNegativeNumber(raw, 'comments'),
    saved: requireNonNegativeNumber(raw, 'saved'),
    shares: requireNonNegativeNumber(raw, 'shares'),
    engagementScore: requireNonNegativeNumber(raw, 'engagementScore'),
    ...(platform !== undefined ? { platform } : {}),
    ...(raw.threadsAccountId !== undefined
      ? { threadsAccountId: asOptionalString(raw.threadsAccountId) }
      : {}),
    ...(raw.threadsMediaId !== undefined
      ? { threadsMediaId: asOptionalString(raw.threadsMediaId) }
      : {}),
  };
};

export const validateAnalyticsPostList = (raw: unknown): AnalyticsPostRow[] => {
  if (!Array.isArray(raw)) {
    throw new InstaApiError(
      'API returned an unexpected analytics posts response: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  return raw.map((item) => validateAnalyticsPostRow(item));
};

export const fetchAnalyticsPosts = async (
  options: FetchAnalyticsPostsOptions = {},
): Promise<AnalyticsPostRow[]> => {
  const from = typeof options.from === 'string' ? options.from.trim() : '';
  const to = typeof options.to === 'string' ? options.to.trim() : '';
  if ((from && !to) || (!from && to)) {
    throw new InstaApiError(
      "Both 'from' and 'to' query parameters are required when filtering analytics posts by date range.",
      'VALIDATION',
    );
  }

  const params = new URLSearchParams();
  appendAnalyticsScopeParams(params, options);
  if (typeof options.pillar === 'string' && options.pillar.trim()) {
    params.set('pillar', options.pillar.trim());
  }
  if (typeof options.tone === 'string' && options.tone.trim()) {
    params.set('tone', options.tone.trim());
  }
  if (typeof options.mediaFormat === 'string' && options.mediaFormat.trim()) {
    params.set('mediaFormat', options.mediaFormat.trim());
  }
  if (options.sort) {
    params.set('sort', options.sort);
  }
  if (options.dir) {
    params.set('dir', options.dir);
  }
  if (from && to) {
    params.set('from', from);
    params.set('to', to);
    const tz = options.tz?.trim() || getBrowserTimeZone();
    if (tz) {
      params.set('tz', tz);
    }
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const query = params.toString();
  const url = query ? `${baseUrl}/api/v1/analytics/posts?${query}` : `${baseUrl}/api/v1/analytics/posts`;
  const { data } = await requestInstaApiJson(
    url,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateAnalyticsPostList(data);
};

export interface TrendBucket {
  date: string;
  postCount: number;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  avgEngagementScore: number;
}

export interface FetchAnalyticsTrendsOptions extends QueueRequestOptions {
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  platform?: AnalyticsPlatform | null;
  from?: string | null;
  to?: string | null;
  tz?: string | null;
}

export const validateTrendBucket = (raw: unknown): TrendBucket => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected trend bucket: expected an object.',
      'INVALID_RESPONSE',
    );
  }
  const date = typeof raw.date === 'string' ? raw.date.trim() : '';
  if (!date) {
    throw new InstaApiError(
      "API returned an unexpected trend bucket: 'date' must be a non-blank string.",
      'INVALID_RESPONSE',
    );
  }
  const postCount = raw.postCount;
  if (typeof postCount !== 'number' || !Number.isInteger(postCount) || postCount < 0) {
    throw new InstaApiError(
      "API returned an unexpected trend bucket: 'postCount' must be a non-negative integer.",
      'INVALID_RESPONSE',
    );
  }
  return {
    date,
    postCount,
    views: requireNonNegativeNumber(raw, 'views'),
    reach: requireNonNegativeNumber(raw, 'reach'),
    likes: requireNonNegativeNumber(raw, 'likes'),
    comments: requireNonNegativeNumber(raw, 'comments'),
    saved: requireNonNegativeNumber(raw, 'saved'),
    shares: requireNonNegativeNumber(raw, 'shares'),
    avgEngagementScore: requireNonNegativeNumber(raw, 'avgEngagementScore'),
  };
};

export const validateTrendBucketList = (raw: unknown): TrendBucket[] => {
  if (!Array.isArray(raw)) {
    throw new InstaApiError(
      'API returned an unexpected analytics trends response: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  return raw.map((item) => validateTrendBucket(item));
};

export const fetchAnalyticsTrends = async (
  options: FetchAnalyticsTrendsOptions = {},
): Promise<TrendBucket[]> => {
  const from = typeof options.from === 'string' ? options.from.trim() : '';
  const to = typeof options.to === 'string' ? options.to.trim() : '';
  if ((from && !to) || (!from && to)) {
    throw new InstaApiError(
      "Both 'from' and 'to' query parameters are required when filtering trends by date range.",
      'VALIDATION',
    );
  }
  const params = new URLSearchParams();
  appendAnalyticsScopeParams(params, options);
  if (from && to) {
    params.set('from', from);
    params.set('to', to);
  }
  const tz = options.tz?.trim() || getBrowserTimeZone();
  if (tz) {
    params.set('tz', tz);
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const query = params.toString();
  const url = query ? `${baseUrl}/api/v1/analytics/trends?${query}` : `${baseUrl}/api/v1/analytics/trends`;
  const { data } = await requestInstaApiJson(
    url,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateTrendBucketList(data);
};

export interface CreatePostInsightPayload {
  jobId?: string | null;
  instagramAccountId?: string | null;
  instagramMediaId?: string | null;
  pillar?: string | null;
  tone?: string | null;
  impressions: number;
  reach: number;
  saved: number;
  shares: number;
  likes: number;
  comments: number;
}

export const recordManualPostInsight = async (
  payload: CreatePostInsightPayload,
  options: QueueRequestOptions = {},
): Promise<Record<string, unknown>> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/analytics/insights`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return isPlainObject(data) ? data : {};
};

export const DEFAULT_DISCOVERY_LIMIT = 5;
export const MIN_DISCOVERY_LIMIT = 1;
export const MAX_DISCOVERY_LIMIT = 10;

export interface DiscoveryCandidate {
  fullName: string;
  sourceUrl: string;
  language: string;
  alreadyCovered: boolean;
}

export interface DiscoveryQueryParams {
  pillar?: string;
  tone?: string;
  limit?: number;
}

export const validateDiscoveryLimit = (limit?: number): number => {
  if (limit === undefined) {
    return DEFAULT_DISCOVERY_LIMIT;
  }
  if (
    typeof limit !== 'number' ||
    !Number.isInteger(limit) ||
    limit < MIN_DISCOVERY_LIMIT ||
    limit > MAX_DISCOVERY_LIMIT
  ) {
    throw new InstaApiError("'limit' must be between 1 and 10.", 'VALIDATION');
  }
  return limit;
};

export const validateDiscoveryCandidate = (raw: unknown): DiscoveryCandidate => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected discovery candidate: expected an object.',
      'INVALID_RESPONSE',
    );
  }

  const fullName = typeof raw.fullName === 'string' ? raw.fullName.trim() : '';
  if (!fullName) {
    throw new InstaApiError(
      "API returned a discovery candidate without a non-blank 'fullName'.",
      'INVALID_RESPONSE',
    );
  }

  const sourceUrl = typeof raw.sourceUrl === 'string' ? raw.sourceUrl.trim() : '';
  if (!sourceUrl) {
    throw new InstaApiError(
      "API returned a discovery candidate without a non-blank 'sourceUrl'.",
      'INVALID_RESPONSE',
    );
  }

  const language = typeof raw.language === 'string' ? raw.language.trim() : '';
  if (!language) {
    throw new InstaApiError(
      "API returned a discovery candidate without a non-blank 'language'.",
      'INVALID_RESPONSE',
    );
  }

  if (typeof raw.alreadyCovered !== 'boolean') {
    throw new InstaApiError(
      "API returned a discovery candidate without a boolean 'alreadyCovered' flag.",
      'INVALID_RESPONSE',
    );
  }

  return {
    fullName,
    sourceUrl,
    language,
    alreadyCovered: raw.alreadyCovered,
  };
};

export const validateDiscoveryCandidateList = (raw: unknown): DiscoveryCandidate[] => {
  if (!Array.isArray(raw)) {
    throw new InstaApiError(
      'API returned an unexpected discovery preview response: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  return raw.map((item) => validateDiscoveryCandidate(item));
};

const buildDiscoveryUrl = (
  baseUrl: string,
  path: '/api/v1/discovery/preview' | '/api/v1/discovery/trigger',
  params: DiscoveryQueryParams,
): string => {
  const limit = validateDiscoveryLimit(params.limit);
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}${path}`);
  url.searchParams.set('pillar', (params.pillar ?? '').trim() || DEFAULT_PILLAR);
  url.searchParams.set('tone', (params.tone ?? '').trim() || DEFAULT_TONE);
  url.searchParams.set('limit', String(limit));
  return url.toString();
};

export const buildDiscoveryPreviewUrl = (
  params: DiscoveryQueryParams = {},
  baseUrl?: string,
): string =>
  buildDiscoveryUrl(
    getInstaApiBaseUrl(baseUrl),
    '/api/v1/discovery/preview',
    params,
  );

export const fetchDiscoveryPreview = async (
  params: DiscoveryQueryParams = {},
  options: QueueRequestOptions = {},
): Promise<DiscoveryCandidate[]> => {
  const url = buildDiscoveryPreviewUrl(params, options.baseUrl);
  const { data } = await requestInstaApiJson(
    url,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateDiscoveryCandidateList(data);
};

export const triggerDiscovery = async (
  params: DiscoveryQueryParams = {},
  options: QueueRequestOptions = {},
): Promise<CarouselJob[]> => {
  const url = buildDiscoveryUrl(
    getInstaApiBaseUrl(options.baseUrl),
    '/api/v1/discovery/trigger',
    params,
  );
  const { data, status } = await requestInstaApiJson(
    url,
    { method: 'POST' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  if (status !== 202) {
    throw new InstaApiError(
      `Expected HTTP 202 Accepted when triggering discovery, got ${status}.`,
      'INVALID_RESPONSE',
      status,
    );
  }
  return validateCarouselJobList(data);
};

export const validateInstagramAccount = (raw: unknown): InstagramAccount => {
  if (!isPlainObject(raw)) {
    throw new InstaApiError(
      'API returned an unexpected Instagram account entry: expected an object.',
      'INVALID_RESPONSE',
    );
  }
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) {
    throw new InstaApiError('Instagram account entry is missing a valid id.', 'INVALID_RESPONSE');
  }
  const igUserId = typeof raw.igUserId === 'string' ? raw.igUserId.trim() : '';
  const handle = typeof raw.handle === 'string' ? raw.handle.trim() : '';
  if (!igUserId || !handle) {
    throw new InstaApiError(
      'Instagram account entry is missing igUserId or handle.',
      'INVALID_RESPONSE',
    );
  }
  if (!isKnownInstagramAccountStatus(raw.status)) {
    throw new InstaApiError(
      `API returned an unrecognized Instagram account status: ${JSON.stringify(raw.status)}.`,
      'INVALID_RESPONSE',
    );
  }
  if (typeof raw.tokenConfigured !== 'boolean') {
    throw new InstaApiError(
      'Instagram account entry is missing boolean tokenConfigured.',
      'INVALID_RESPONSE',
    );
  }
  return {
    id,
    tenantId: typeof raw.tenantId === 'number' && Number.isFinite(raw.tenantId) ? raw.tenantId : 1,
    igUserId,
    handle,
    displayName: asOptionalString(raw.displayName),
    status: raw.status,
    tokenExpiresAt: asOptionalString(raw.tokenExpiresAt),
    tokenUpdatedAt: asOptionalString(raw.tokenUpdatedAt),
    tokenConfigured: raw.tokenConfigured,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
  };
};

export const validateInstagramAccountList = (raw: unknown): InstagramAccount[] => {
  if (!Array.isArray(raw)) {
    throw new InstaApiError(
      'API returned an unexpected Instagram accounts response: expected a JSON array.',
      'INVALID_RESPONSE',
    );
  }
  return raw.map((item) => validateInstagramAccount(item));
};

const requireAccountId = (accountId: string): string => {
  const trimmed = accountId.trim();
  if (!trimmed) {
    throw new InstaApiError('Instagram account ID is required.', 'VALIDATION');
  }
  return encodeURIComponent(trimmed);
};

export const fetchInstagramAccounts = async (
  options: QueueRequestOptions = {},
): Promise<InstagramAccount[]> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/instagram-accounts`,
    { method: 'GET' },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateInstagramAccountList(data);
};

export const createInstagramAccount = async (
  payload: CreateInstagramAccountPayload,
  options: QueueRequestOptions = {},
): Promise<InstagramAccount> => {
  const igUserId = payload.igUserId.trim();
  const handle = payload.handle.trim();
  const accessToken = payload.accessToken.trim();
  if (!igUserId) {
    throw new InstaApiError('Instagram User ID is required.', 'VALIDATION');
  }
  if (!handle) {
    throw new InstaApiError('Instagram handle is required.', 'VALIDATION');
  }
  if (!accessToken) {
    throw new InstaApiError('Access token is required.', 'VALIDATION');
  }

  const body: Record<string, string> = { igUserId, handle, accessToken };
  if (payload.displayName && payload.displayName.trim()) {
    body.displayName = payload.displayName.trim();
  }
  if (payload.tokenExpiresAt && payload.tokenExpiresAt.trim()) {
    body.tokenExpiresAt = payload.tokenExpiresAt.trim();
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/instagram-accounts`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateInstagramAccount(data);
};

export const updateInstagramAccount = async (
  accountId: string,
  payload: PatchInstagramAccountPayload,
  options: QueueRequestOptions = {},
): Promise<InstagramAccount> => {
  const encodedId = requireAccountId(accountId);
  if (payload.disconnected === true && payload.accessToken !== undefined) {
    throw new InstaApiError(
      'Cannot disconnect and provide a new access token in the same request.',
      'VALIDATION',
    );
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/instagram-accounts/${encodedId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  return validateInstagramAccount(data);
};

export const deleteInstagramAccount = async (
  accountId: string,
  options: QueueRequestOptions = {},
): Promise<void> => {
  const encodedId = requireAccountId(accountId);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_QUEUE_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const handleCallerAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', handleCallerAbort, { once: true });
  }
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetchFn(`${baseUrl}/api/v1/instagram-accounts/${encodedId}`, {
        method: 'DELETE',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
    } catch (err: unknown) {
      if (timedOut) {
        throw new InstaApiError(
          `Request timed out after ${Math.round(timeoutMs / 1000)}s while waiting for insta-api.`,
          'TIMEOUT',
        );
      }
      if (options.signal?.aborted || isAbortError(err)) {
        throw err;
      }
      const message = err instanceof Error ? err.message : 'Network failure';
      throw new InstaApiError(
        `Could not reach insta-api at ${baseUrl}. Make sure the backend is running. (${message})`,
        'NETWORK',
      );
    }

    if (!response.ok) {
      throw await buildHttpError(response);
    }
  } finally {
    clearTimeout(timer);
    if (options.signal) {
      options.signal.removeEventListener('abort', handleCallerAbort);
    }
  }
};

export type SsrPreviewFormat = 'carousel' | 'single' | 'story';

export interface SsrPreviewBrandTokens {
  name?: string;
  handle?: string;
  initials?: string;
  logoDataUrl?: string | null;
  accent?: string;
  secondaryAccent?: string;
  bgHex?: string;
  surfaceHex?: string;
  bgStyle?: 'solid' | 'grid' | 'radial';
  fontPair?: 'space-jetbrains' | 'system-mono' | 'editorial-mono';
  ctaFooter?: string;
  isCustom?: boolean;
}

export interface SsrPreviewRequest {
  topic?: string;
  pillar?: string;
  tone?: string;
  templateName?: string;
  format?: SsrPreviewFormat;
  aspectRatio?: AspectRatio;
  brandKitId?: string;
  brandTokens?: SsrPreviewBrandTokens;
  slideIndex?: number;
  slides?: SlideBlock[];
  slide1?: Record<string, unknown>;
  slide2?: Record<string, unknown>;
  slide3?: Record<string, unknown>;
  slide4?: Record<string, unknown>;
  slide5?: Record<string, unknown>;
}

export interface SsrPreviewResponse {
  html: string;
  slideCount: number;
  slideIds: string[];
  theme: Record<string, unknown>;
  format: string;
  aspectRatio?: string;
  width?: number;
  height?: number;
}

export const createSsrPreview = async (
  payload: SsrPreviewRequest,
  options: QueueRequestOptions = {},
): Promise<SsrPreviewResponse> => {
  const format = payload.format ?? 'carousel';
  if (format !== 'carousel' && format !== 'single' && format !== 'story') {
    throw new InstaApiError(
      `Invalid SSR preview format '${String(format)}'. Supported values: carousel, single, story.`,
      'VALIDATION',
    );
  }
  const hasSlides = Array.isArray(payload.slides) && payload.slides.length > 0;
  const hasLegacy = Boolean(
    payload.slide1 || payload.slide2 || payload.slide3 || payload.slide4 || payload.slide5,
  );
  if (!hasSlides && !hasLegacy) {
    throw new InstaApiError('SSR preview requires slides or legacy slide1..slide5.', 'VALIDATION');
  }
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/ssr-previews`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    options,
    DEFAULT_QUEUE_TIMEOUT_MS,
  );
  if (!data || typeof data !== 'object' || typeof (data as { html?: unknown }).html !== 'string') {
    throw new InstaApiError('Invalid SSR preview response payload.', 'INVALID_RESPONSE');
  }
  return data as SsrPreviewResponse;
};

export type SlideRevisionMode = 'REGENERATE' | 'SHORTEN';

export interface SlideRevisionRequest {
  mode: SlideRevisionMode;
  slide: SlideBlock;
  topic: string;
  pillar?: string;
  tone?: string;
  instruction?: string;
  neighborContext?: SlideAiNeighborContext;
}

export interface SlideRevisionResponse {
  slide: SlideBlock;
  warnings: string[];
}

export interface CaptionVariant {
  angle: string;
  hook: string;
  caption: string;
  hashtags: string[];
}

export interface CaptionVariantsRequest {
  topic: string;
  pillar?: string;
  tone?: string;
  slides: SlideBlock[];
  currentCaption?: string;
}

export interface CaptionVariantsResponse {
  variants: CaptionVariant[];
}

export const createSlideRevision = async (
  payload: SlideRevisionRequest,
  options: QueueRequestOptions = {},
): Promise<SlideRevisionResponse> => {
  if (payload.mode !== 'REGENERATE' && payload.mode !== 'SHORTEN') {
    throw new InstaApiError(
      `Invalid revision mode '${String(payload.mode)}'. Supported values: REGENERATE, SHORTEN.`,
      'VALIDATION',
    );
  }
  if (!isValidSlideBlock(payload.slide)) {
    throw new InstaApiError('Slide payload must be a valid SlideBlock object.', 'VALIDATION');
  }
  const topic = typeof payload.topic === 'string' ? payload.topic.trim() : '';
  if (!topic || topic.length > SLIDE_AI_MAX_TOPIC_CHARS) {
    throw new InstaApiError(
      `'topic' must be between 1 and ${SLIDE_AI_MAX_TOPIC_CHARS} characters.`,
      'VALIDATION',
    );
  }
  if (
    payload.instruction !== undefined &&
    payload.instruction.length > SLIDE_AI_MAX_INSTRUCTION_CHARS
  ) {
    throw new InstaApiError(
      `'instruction' must be at most ${SLIDE_AI_MAX_INSTRUCTION_CHARS} characters.`,
      'VALIDATION',
    );
  }
  if (payload.neighborContext) {
    const { prevHeadline, nextHeadline } = payload.neighborContext;
    if (
      prevHeadline !== undefined &&
      prevHeadline.length > SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS
    ) {
      throw new InstaApiError(
        `'neighborContext.prevHeadline' must be at most ${SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS} characters.`,
        'VALIDATION',
      );
    }
    if (
      nextHeadline !== undefined &&
      nextHeadline.length > SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS
    ) {
      throw new InstaApiError(
        `'neighborContext.nextHeadline' must be at most ${SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS} characters.`,
        'VALIDATION',
      );
    }
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/slide-revisions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, topic }),
    },
    options,
    DEFAULT_REQUEST_TIMEOUT_MS,
  );

  if (!isPlainObject(data) || !isValidSlideBlock(data.slide)) {
    throw new InstaApiError('Invalid slide revision response payload.', 'INVALID_RESPONSE');
  }
  if (data.slide.type !== payload.slide.type) {
    throw new InstaApiError(
      `Slide revision returned unexpected type '${data.slide.type}' (expected '${payload.slide.type}').`,
      'INVALID_RESPONSE',
    );
  }
  const warnings = Array.isArray(data.warnings)
    ? data.warnings.filter((w): w is string => typeof w === 'string')
    : [];
  return { slide: data.slide, warnings };
};

export const createCaptionVariants = async (
  payload: CaptionVariantsRequest,
  options: QueueRequestOptions = {},
): Promise<CaptionVariantsResponse> => {
  const topic = typeof payload.topic === 'string' ? payload.topic.trim() : '';
  if (!topic || topic.length > SLIDE_AI_MAX_TOPIC_CHARS) {
    throw new InstaApiError(
      `'topic' must be between 1 and ${SLIDE_AI_MAX_TOPIC_CHARS} characters.`,
      'VALIDATION',
    );
  }
  if (
    !Array.isArray(payload.slides) ||
    payload.slides.length < SLIDE_AI_MIN_SLIDES ||
    payload.slides.length > SLIDE_AI_MAX_SLIDES ||
    !isValidSlideBlockArray(payload.slides)
  ) {
    throw new InstaApiError(
      `'slides' must contain between ${SLIDE_AI_MIN_SLIDES} and ${SLIDE_AI_MAX_SLIDES} valid SlideBlock items.`,
      'VALIDATION',
    );
  }
  if (
    payload.currentCaption !== undefined &&
    payload.currentCaption.length > SLIDE_AI_MAX_CAPTION_CHARS
  ) {
    throw new InstaApiError(
      `'currentCaption' must be at most ${SLIDE_AI_MAX_CAPTION_CHARS} characters.`,
      'VALIDATION',
    );
  }

  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const { data } = await requestInstaApiJson(
    `${baseUrl}/api/v1/carousels/caption-variants`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, topic }),
    },
    options,
    DEFAULT_REQUEST_TIMEOUT_MS,
  );

  if (!isPlainObject(data) || !Array.isArray(data.variants)) {
    throw new InstaApiError('Invalid caption variants response payload.', 'INVALID_RESPONSE');
  }
  if (data.variants.length !== SLIDE_AI_VARIANT_COUNT) {
    throw new InstaApiError(
      `Expected exactly ${SLIDE_AI_VARIANT_COUNT} caption variants, received ${data.variants.length}.`,
      'INVALID_RESPONSE',
    );
  }

  const variants: CaptionVariant[] = [];
  for (const item of data.variants) {
    if (!isPlainObject(item)) {
      throw new InstaApiError('Invalid caption variant entry.', 'INVALID_RESPONSE');
    }
    const angle = typeof item.angle === 'string' ? item.angle.trim() : '';
    const hook = typeof item.hook === 'string' ? item.hook.trim() : '';
    const caption = typeof item.caption === 'string' ? item.caption.trim() : '';
    const hashtags = Array.isArray(item.hashtags)
      ? item.hashtags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
      : [];
    if (
      !angle ||
      !hook ||
      !caption ||
      caption.length > SLIDE_AI_MAX_CAPTION_CHARS ||
      hashtags.length < SLIDE_AI_MIN_HASHTAGS ||
      hashtags.length > SLIDE_AI_MAX_HASHTAGS
    ) {
      throw new InstaApiError('Caption variant violated response contract.', 'INVALID_RESPONSE');
    }
    variants.push({ angle, hook, caption, hashtags });
  }

  return { variants };
};
