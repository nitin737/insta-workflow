import type { SlideBlock } from '../types/carousel.ts';

export type LintSeverity = 'warning' | 'info';

export type LintRuleId =
  | 'CAPTION_LENGTH'
  | 'HASHTAG_LIMIT'
  | 'MISSING_FINAL_CTA'
  | 'CODE_LINE_COUNT'
  | 'CODE_LINE_WIDTH'
  | 'SLIDE_OVERFLOW';

export interface LintWarning {
  ruleId: LintRuleId;
  severity: LintSeverity;
  slideNumber?: number;
  message: string;
}

export interface PublishLintInput {
  mediaFormat: 'CAROUSEL' | 'SINGLE_IMAGE' | 'STORY' | 'REEL';
  caption: string;
  hashtags: string[];
  slides: SlideBlock[];
  overflowBySlide: Record<number, boolean>;
}

export const CAPTION_MAX_CHARS = 2200;
export const HASHTAG_MAX_COUNT = 30;
export const CODE_MAX_LINES = 10;
export const CODE_MAX_LINE_WIDTH = 52;

const CTA_ACTION_RE =
  /\b(save|follow|share|comment|bookmark|dm|try|star|install|clone|download|subscribe|register|join|visit|check out|grab|learn more|read more|get started|link in bio|reply|tag|drop a)\b/i;

export const normalizeHashtags = (hashtags: readonly string[]): string[] => {
  if (!Array.isArray(hashtags)) return [];
  return hashtags
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter((tag) => tag.length > 0);
};

export const buildCombinedCaptionText = (
  caption: string,
  hashtags: readonly string[],
): string => {
  const safeCaption = typeof caption === 'string' ? caption.trim() : '';
  const formattedTags = normalizeHashtags(hashtags)
    .map((tag) => `#${tag}`)
    .join(' ');
  return [safeCaption, formattedTags].filter(Boolean).join('\n\n');
};

export const countCodeLines = (code: string): number => {
  if (typeof code !== 'string' || code.trim().length === 0) return 0;
  const normalized = code.replace(/\r\n/g, '\n');
  const withoutSingleTrailingNewline = normalized.endsWith('\n')
    ? normalized.slice(0, -1)
    : normalized;
  return withoutSingleTrailingNewline.split('\n').length;
};

export const getLongestLineLength = (code: string): number => {
  if (typeof code !== 'string' || code.length === 0) return 0;
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let maxLen = 0;
  for (const line of lines) {
    if (line.length > maxLen) maxLen = line.length;
  }
  return maxLen;
};

interface CodeSnippetEntry {
  label: string;
  code: string;
}

const extractCodeSnippets = (slide: SlideBlock): CodeSnippetEntry[] => {
  const snippets: CodeSnippetEntry[] = [];
  if (slide.type === 'CODE_DIFF') {
    if (typeof slide.beforeCode === 'string' && slide.beforeCode.trim().length > 0) {
      snippets.push({ label: 'before', code: slide.beforeCode });
    }
    if (typeof slide.afterCode === 'string' && slide.afterCode.trim().length > 0) {
      snippets.push({ label: 'after', code: slide.afterCode });
    }
  } else if (slide.type === 'QUICKSTART_CTA') {
    if (typeof slide.minimalSetup === 'string' && slide.minimalSetup.trim().length > 0) {
      snippets.push({ label: 'minimalSetup', code: slide.minimalSetup });
    }
  } else if (slide.type === 'STEP_CODE') {
    if (typeof slide.code === 'string' && slide.code.trim().length > 0) {
      snippets.push({ label: 'code', code: slide.code });
    }
  } else if (slide.type === 'BENTO_GRID' && Array.isArray(slide.cells)) {
    slide.cells.forEach((cell, idx) => {
      if (cell?.kind === 'snippet' && typeof cell.code === 'string' && cell.code.trim().length > 0) {
        snippets.push({ label: `cell ${idx + 1} snippet`, code: cell.code });
      }
    });
  }
  return snippets;
};

const slideHasFinalCta = (slide: SlideBlock): boolean => {
  const record = slide as unknown as Record<string, unknown>;
  const footerAction = typeof record.footerAction === 'string' ? record.footerAction : '';

  if (slide.type === 'QUICKSTART_CTA') {
    const hasCtaItem =
      Array.isArray(slide.ctas) &&
      slide.ctas.some((item) => typeof item?.text === 'string' && item.text.trim().length > 0);
    return hasCtaItem || CTA_ACTION_RE.test(footerAction);
  }

  const verdict = typeof record.verdict === 'string' ? record.verdict : '';
  const headline = typeof record.headline === 'string' ? record.headline : '';
  return (
    CTA_ACTION_RE.test(footerAction) ||
    CTA_ACTION_RE.test(verdict) ||
    CTA_ACTION_RE.test(headline)
  );
};

export const lintCarouselBeforePublish = (input: PublishLintInput): LintWarning[] => {
  const warnings: LintWarning[] = [];
  const { mediaFormat, caption, hashtags, slides, overflowBySlide } = input;
  const safeSlides = Array.isArray(slides) ? slides : [];
  const isStory = mediaFormat === 'STORY';
  const isReel = mediaFormat === 'REEL';

  if (!isStory) {
    const combined = buildCombinedCaptionText(caption, hashtags);
    if (combined.length > CAPTION_MAX_CHARS) {
      warnings.push({
        ruleId: 'CAPTION_LENGTH',
        severity: 'warning',
        message: `Caption + hashtags is ${combined.length} chars (Instagram limit is ${CAPTION_MAX_CHARS}).`,
      });
    }

    const hashtagCount = normalizeHashtags(hashtags).length;
    if (hashtagCount > HASHTAG_MAX_COUNT) {
      warnings.push({
        ruleId: 'HASHTAG_LIMIT',
        severity: 'warning',
        message: `${hashtagCount} hashtags exceeds Instagram limit of ${HASHTAG_MAX_COUNT}.`,
      });
    }
  }

  if (!isStory && !isReel && safeSlides.length > 0) {
    const finalSlide = safeSlides[safeSlides.length - 1];
    if (finalSlide && !slideHasFinalCta(finalSlide)) {
      warnings.push({
        ruleId: 'MISSING_FINAL_CTA',
        severity: 'warning',
        slideNumber: safeSlides.length,
        message: `Slide ${safeSlides.length} is missing a clear call-to-action (e.g. save, follow, share, or comment).`,
      });
    }
  }

  for (let i = 0; i < safeSlides.length; i++) {
    const slide = safeSlides[i];
    if (!slide) continue;
    const slideNumber = i + 1;
    const snippets = extractCodeSnippets(slide);

    for (const snippet of snippets) {
      const lineCount = countCodeLines(snippet.code);
      if (lineCount > CODE_MAX_LINES) {
        warnings.push({
          ruleId: 'CODE_LINE_COUNT',
          severity: 'warning',
          slideNumber,
          message: `Slide ${slideNumber} ${snippet.label} code has ${lineCount} lines (recommended max ${CODE_MAX_LINES}).`,
        });
      }

      const maxLineWidth = getLongestLineLength(snippet.code);
      if (maxLineWidth > CODE_MAX_LINE_WIDTH) {
        warnings.push({
          ruleId: 'CODE_LINE_WIDTH',
          severity: 'warning',
          slideNumber,
          message: `Slide ${slideNumber} ${snippet.label} code has a ${maxLineWidth}-char line (recommended max ${CODE_MAX_LINE_WIDTH}).`,
        });
      }
    }
  }

  if (overflowBySlide && typeof overflowBySlide === 'object') {
    const overflowSlides = Object.entries(overflowBySlide)
      .filter(([, isOverflowing]) => isOverflowing === true)
      .map(([key]) => Number(key))
      .filter((num) => Number.isInteger(num) && num >= 1)
      .sort((a, b) => a - b);

    for (const slideNumber of overflowSlides) {
      warnings.push({
        ruleId: 'SLIDE_OVERFLOW',
        severity: 'warning',
        slideNumber,
        message: `Slide ${slideNumber} overflows the frame bounds — trim text or code.`,
      });
    }
  }

  return warnings;
};

export const getWarningsForSlide = (
  warnings: readonly LintWarning[] | undefined,
  slideNumber: number,
): LintWarning[] => {
  if (!Array.isArray(warnings)) return [];
  return warnings.filter((w) => w.slideNumber === slideNumber);
};

export const formatLintSummaryLabel = (warnings: readonly LintWarning[] | undefined): string => {
  const count = Array.isArray(warnings) ? warnings.length : 0;
  if (count === 0) return '';
  return count === 1 ? '1 warning' : `${count} warnings`;
};

export const THREADS_TEXT_MAX_CHARS = 500;
export const THREADS_TEXT_MAX_URLS = 5;

export type ThreadsLintIssueCode = 'EMPTY' | 'TOO_LONG' | 'TOO_MANY_URLS';

export interface ThreadsLintIssue {
  code: ThreadsLintIssueCode;
  severity: 'error' | 'warning';
  message: string;
}

export interface ThreadsTextLintResult {
  charCount: number;
  maxChars: number;
  uniqueUrlCount: number;
  maxUrls: number;
  isValid: boolean;
  issues: ThreadsLintIssue[];
}

const THREADS_URL_RE = /https?:\/\/[^\s<>"')]+/gi;

export const countUniqueThreadsUrls = (text: string): number => {
  if (typeof text !== 'string' || !text.trim()) return 0;
  const seen = new Set<string>();
  const matches = text.match(THREADS_URL_RE);
  if (!matches) return 0;
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '').toLowerCase();
    if (cleaned) seen.add(cleaned);
  }
  return seen.size;
};

/**
 * Validates Threads post text against Meta's 500-char and 5 unique URL limits.
 * Set `requireNonBlank = true` for standalone `THREADS_TEXT` posts.
 */
export const lintThreadsText = (
  text: string,
  options: { requireNonBlank?: boolean } = {},
): ThreadsTextLintResult => {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  const charCount = trimmed.length;
  const uniqueUrlCount = countUniqueThreadsUrls(trimmed);
  const issues: ThreadsLintIssue[] = [];

  if (charCount === 0) {
    if (options.requireNonBlank) {
      issues.push({
        code: 'EMPTY',
        severity: 'error',
        message: 'Threads post text cannot be empty.',
      });
    }
  } else if (charCount > THREADS_TEXT_MAX_CHARS) {
    issues.push({
      code: 'TOO_LONG',
      severity: 'error',
      message: `Threads text is ${charCount} / ${THREADS_TEXT_MAX_CHARS} chars (Meta rejects > ${THREADS_TEXT_MAX_CHARS}).`,
    });
  }

  if (uniqueUrlCount > THREADS_TEXT_MAX_URLS) {
    issues.push({
      code: 'TOO_MANY_URLS',
      severity: 'error',
      message: `${uniqueUrlCount} unique URLs exceeds Threads limit of ${THREADS_TEXT_MAX_URLS}.`,
    });
  }

  return {
    charCount,
    maxChars: THREADS_TEXT_MAX_CHARS,
    uniqueUrlCount,
    maxUrls: THREADS_TEXT_MAX_URLS,
    isValid: issues.every((i) => i.severity !== 'error'),
    issues,
  };
};
