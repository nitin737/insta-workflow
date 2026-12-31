export type CodeLanguage = 'bash' | 'python' | 'go';

export type AspectRatio = '1:1' | '4:5' | '9:16';

export type MediaFormat = 'CAROUSEL' | 'SINGLE_IMAGE' | 'STORY' | 'REEL';

export const DEFAULT_MEDIA_FORMAT: MediaFormat = 'CAROUSEL';
export const STORY_SAFE_ZONE_PX = 250;
export const MIN_REEL_DURATION_SECONDS = 3;
export const MAX_REEL_DURATION_SECONDS = 60;
export const DEFAULT_REEL_DURATION_SECONDS = 20;

export const MEDIA_FORMAT_OPTIONS: ReadonlyArray<{
  value: MediaFormat;
  label: string;
  description: string;
}> = [
  { value: 'CAROUSEL', label: 'Carousel', description: 'Multi-slide PNG deck' },
  { value: 'SINGLE_IMAGE', label: 'Single Image', description: '1:1 or 4:5 JPEG' },
  { value: 'STORY', label: 'Story (9:16)', description: '1080×1920 JPEG' },
  { value: 'REEL', label: 'Reel (9:16)', description: '1080×1920 MP4' },
];

export interface SlideDimensions {
  width: number;
  height: number;
}

export const DEFAULT_ASPECT_RATIO: AspectRatio = '4:5';

export const SLIDE_DIMENSIONS: Record<AspectRatio, SlideDimensions> = {
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '9:16': { width: 1080, height: 1920 },
};

export const ASPECT_RATIO_OPTIONS: ReadonlyArray<{
  value: AspectRatio;
  label: string;
  dimensionsLabel: string;
}> = [
  { value: '1:1', label: '1:1', dimensionsLabel: '1080×1080' },
  { value: '4:5', label: '4:5', dimensionsLabel: '1080×1350' },
  { value: '9:16', label: '9:16', dimensionsLabel: '1080×1920' },
];

export const parseAspectRatio = (value: unknown): AspectRatio =>
  value === '1:1' || value === '9:16' ? value : DEFAULT_ASPECT_RATIO;

export const parseMediaFormat = (value: unknown): MediaFormat =>
  value === 'SINGLE_IMAGE' || value === 'STORY' || value === 'REEL'
    ? value
    : DEFAULT_MEDIA_FORMAT;

export const clampReelDurationSeconds = (value: unknown): number => {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) {
    return DEFAULT_REEL_DURATION_SECONDS;
  }
  return Math.min(MAX_REEL_DURATION_SECONDS, Math.max(MIN_REEL_DURATION_SECONDS, Math.round(num)));
};

export const resolveMediaFormatAspect = (
  format: MediaFormat,
  currentAspect: AspectRatio,
): AspectRatio => {
  if (format === 'STORY' || format === 'REEL') {
    return '9:16';
  }
  if (format === 'SINGLE_IMAGE') {
    return currentAspect === '1:1' || currentAspect === '4:5' ? currentAspect : '4:5';
  }
  return currentAspect === '1:1' ? '1:1' : '4:5';
};

export const getSlideDimensions = (ratio: AspectRatio): SlideDimensions =>
  SLIDE_DIMENSIONS[parseAspectRatio(ratio)];

export const formatSlideDimensions = (ratio: AspectRatio): string => {
  const { width, height } = getSlideDimensions(ratio);
  return `${width}×${height}`;
};

export interface SnippetMetadata {
  language: CodeLanguage;
  label: string;
}

export interface OverflowMetrics {
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
}

const KNOWN_LANGUAGES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /\btypescript\b/i, label: 'TypeScript' },
  { pattern: /\bjavascript\b/i, label: 'JavaScript' },
  { pattern: /\bpython\b/i, label: 'Python' },
  { pattern: /\brust\b/i, label: 'Rust' },
  { pattern: /\b(?:go|golang)\b/i, label: 'Go' },
  { pattern: /\bjava\b/i, label: 'Java' },
  { pattern: /(?:^|[^\w])c\+\+/i, label: 'C++' },
];

const SNIPPET_LABELS: Record<CodeLanguage, string> = {
  bash: 'setup.sh',
  python: 'main.py',
  go: 'main.go',
};

export const detectCodeLanguage = (code: string): CodeLanguage => {
  if (/^\s*(pip|npm|go get|docker|curl|git)\b/m.test(code)) {
    return 'bash';
  }
  if (/^\s*(?:async\s+def |def |from [\w.]+ import )/m.test(code)) {
    return 'python';
  }
  if (/^\s*#\s*(Heavy|Setup|Install)/m.test(code)) {
    return 'bash';
  }
  return 'go';
};

export const resolveSnippetMetadata = (code: string): SnippetMetadata => {
  const language = detectCodeLanguage(code);
  return {
    language,
    label: SNIPPET_LABELS[language],
  };
};

export const resolvePrimaryLanguageLabel = (highlightedText: unknown): string => {
  if (typeof highlightedText !== 'string') return 'Primary';
  const trimmed = highlightedText.trim();
  if (!trimmed) return 'Primary';

  for (const entry of KNOWN_LANGUAGES) {
    if (entry.pattern.test(trimmed)) {
      return entry.label;
    }
  }

  return 'Primary';
};

export const sanitizeAvatarUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
};

export const resolveAvatarSlots = (values: unknown, slotCount: number): Array<string | null> => {
  const safeCount = Math.max(0, Math.floor(slotCount));
  const list = Array.isArray(values) ? values : [];
  const slots: Array<string | null> = [];

  for (let i = 0; i < safeCount; i++) {
    slots.push(sanitizeAvatarUrl(list[i]));
  }

  return slots;
};

export const OVERFLOW_ROOT_SELECTOR = '.slide-content, .github-hero-center';

export const OVERFLOW_BLOCK_SELECTOR = '.code-block, pre, .slide2-content-split, .s3-content';

export const hasElementOverflow = (metrics: OverflowMetrics, tolerance = 2): boolean =>
  metrics.scrollHeight > metrics.clientHeight + tolerance ||
  metrics.scrollWidth > metrics.clientWidth + tolerance;

export const hasAnyElementOverflow = (
  metricsList: readonly OverflowMetrics[],
  tolerance = 2,
): boolean => metricsList.some((metrics) => hasElementOverflow(metrics, tolerance));
