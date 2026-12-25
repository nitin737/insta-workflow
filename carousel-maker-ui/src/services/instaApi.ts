import type { CarouselData } from '../types/carousel';

export const DEFAULT_INSTA_API_BASE_URL = 'http://localhost:8081';
export const DEFAULT_PILLAR = 'Go Bites';
export const DEFAULT_TONE = 'educational';
export const DEFAULT_REQUEST_TIMEOUT_MS = 90_000;

export interface GeneratedCarouselPayload extends CarouselData {
  caption?: string;
  hashtags?: string[];
  slides?: unknown[];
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
}

export interface GenerateCarouselJsonOptions {
  baseUrl?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export class InstaApiError extends Error {
  readonly code: 'VALIDATION' | 'HTTP' | 'NETWORK' | 'TIMEOUT' | 'INVALID_RESPONSE';
  readonly status?: number;

  constructor(
    message: string,
    code: InstaApiError['code'],
    status?: number,
  ) {
    super(message);
    this.name = 'InstaApiError';
    this.code = code;
    this.status = status;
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
): string => {
  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/api/v1/carousels/json`);
  url.searchParams.set('topic', topic);
  url.searchParams.set('pillar', pillar.trim() || DEFAULT_PILLAR);
  url.searchParams.set('tone', tone.trim() || DEFAULT_TONE);
  if (targetDate && targetDate.trim()) {
    url.searchParams.set('targetDate', targetDate.trim());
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

  if (!hasSupportedSlide) {
    throw new InstaApiError(
      'API response did not contain any supported 5-slide objects (slide1–slide5).',
      'INVALID_RESPONSE',
    );
  }

  return raw as GeneratedCarouselPayload;
};

const extractErrorMessage = async (response: Response): Promise<string> => {
  const fallback = `Request failed with status ${response.status}${response.statusText ? ` ${response.statusText}` : ''}.`;
  let text = '';
  try {
    text = await response.text();
  } catch {
    return fallback;
  }

  if (!text.trim()) {
    return fallback;
  }

  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const detail =
        (typeof record.message === 'string' && record.message.trim()) ||
        (typeof record.error === 'string' && record.error.trim()) ||
        (typeof record.detail === 'string' && record.detail.trim());
      if (detail) {
        return `${detail} (HTTP ${response.status})`;
      }
    }
  } catch {
    // Plain-text response body
  }

  const snippet = text.trim().slice(0, 200);
  return `${snippet} (HTTP ${response.status})`;
};

export const isAbortError = (err: unknown): boolean =>
  err instanceof Error && err.name === 'AbortError';

export const fetchGeneratedCarouselJson = async (
  params: GenerateCarouselJsonParams,
  options: GenerateCarouselJsonOptions = {},
): Promise<{ payload: GeneratedCarouselPayload; repo: NormalizedGitHubRepo; requestUrl: string }> => {
  const repo = normalizeGitHubTopic(params.repoInput);
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const requestUrl = buildCarouselJsonUrl(
    baseUrl,
    repo.topic,
    params.pillar ?? DEFAULT_PILLAR,
    params.tone ?? DEFAULT_TONE,
    params.targetDate,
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
      const errorMessage = await extractErrorMessage(response);
      throw new InstaApiError(errorMessage, 'HTTP', response.status);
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
