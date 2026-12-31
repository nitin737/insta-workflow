import type { CarouselData, SlideBlock } from '../types/carousel.ts';
import {
  hasVariableSlides,
  resolveDeckSlides,
  updateSlideBlockAt,
} from './slideBlockAdapter.ts';

export const SLIDE_AI_MAX_TOPIC_CHARS = 200;
export const SLIDE_AI_MAX_INSTRUCTION_CHARS = 400;
export const SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS = 140;
export const SLIDE_AI_MAX_CAPTION_CHARS = 2200;
export const SLIDE_AI_MIN_SLIDES = 1;
export const SLIDE_AI_MAX_SLIDES = 10;
export const SLIDE_AI_VARIANT_COUNT = 3;
export const SLIDE_AI_MIN_HASHTAGS = 5;
export const SLIDE_AI_MAX_HASHTAGS = 8;

export interface SlideAiNeighborContext {
  prevHeadline?: string;
  nextHeadline?: string;
}

const truncate = (value: string, maxChars: number): string =>
  value.length <= maxChars ? value : value.slice(0, maxChars).trimEnd();

const cleanOneLine = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
};

/**
 * Extracts a concise single-line headline/title for any of the 9 SlideBlock types.
 */
export const extractSlideHeadline = (block: SlideBlock): string => {
  switch (block.type) {
    case 'REPO_HERO':
      return cleanOneLine(block.bigTitle) || cleanOneLine(block.repo) || cleanOneLine(block.description);
    case 'PAIN_CURE':
    case 'CODE_DIFF':
    case 'DEEP_DIVE_GRID':
    case 'BENTO_GRID':
    case 'DIAGRAM':
    case 'QUICKSTART_CTA':
    case 'STEP_CODE':
    case 'VS_TABLE':
      return cleanOneLine(block.headline);
    case 'HOOK_STAT':
      return cleanOneLine(block.headline) || cleanOneLine(block.value);
  }
};

/**
 * Builds bounded neighborContext headlines (<= 140 chars each) for adjacent slides.
 */
export const resolveNeighborContext = (
  slides: readonly SlideBlock[],
  index: number,
): SlideAiNeighborContext | undefined => {
  const prev = index > 0 && slides[index - 1] ? extractSlideHeadline(slides[index - 1]) : '';
  const next = index < slides.length - 1 && slides[index + 1] ? extractSlideHeadline(slides[index + 1]) : '';
  if (!prev && !next) return undefined;
  const ctx: SlideAiNeighborContext = {};
  if (prev) ctx.prevHeadline = truncate(prev, SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS);
  if (next) ctx.nextHeadline = truncate(next, SLIDE_AI_MAX_NEIGHBOR_HEADLINE_CHARS);
  return ctx;
};

/**
 * Derives a non-blank topic string (<= 200 chars) for per-slide AI requests.
 */
export const resolveSlideTopic = (
  data: CarouselData | null | undefined,
  fallbackTopic?: string,
): string => {
  const explicit = cleanOneLine(data?.topic);
  if (explicit) return truncate(explicit, SLIDE_AI_MAX_TOPIC_CHARS);

  const s1 = data?.slide1;
  if (s1 && typeof s1 === 'object') {
    const owner = cleanOneLine(s1.owner);
    const repo = cleanOneLine(s1.repo);
    if (owner && repo) return truncate(`${owner}/${repo}`, SLIDE_AI_MAX_TOPIC_CHARS);
    const bigTitle = cleanOneLine(s1.bigTitle);
    if (bigTitle) return truncate(bigTitle, SLIDE_AI_MAX_TOPIC_CHARS);
  }

  const slides = resolveDeckSlides(data);
  if (slides.length > 0) {
    const firstHeadline = extractSlideHeadline(slides[0]);
    if (firstHeadline) return truncate(firstHeadline, SLIDE_AI_MAX_TOPIC_CHARS);
  }

  const fallback = cleanOneLine(fallbackTopic);
  if (fallback) return truncate(fallback, SLIDE_AI_MAX_TOPIC_CHARS);
  return 'Technical Carousel';
};

export interface ActiveSlideTarget {
  block: SlideBlock;
  index: number;
  slides: SlideBlock[];
  isVariableDeck: boolean;
}

/**
 * Resolves the currently active SlideBlock and 0-based index for both variable and legacy decks.
 */
export const resolveActiveSlideTarget = (
  data: CarouselData | null | undefined,
  activeSlideTab: number,
): ActiveSlideTarget | null => {
  const isVariableDeck = hasVariableSlides(data);
  const slides = resolveDeckSlides(data);
  if (slides.length === 0) return null;
  const clampedIndex = Math.min(Math.max(0, activeSlideTab - 1), slides.length - 1);
  const block = slides[clampedIndex];
  if (!block) return null;
  return {
    block,
    index: clampedIndex,
    slides,
    isVariableDeck,
  };
};

/**
 * Preserves client-only SlideBlock fields (such as `id` and REPO_HERO `contributorAvatars`)
 * that the backend Java DTO does not round-trip.
 */
export const mergeRevisedSlideFields = (
  original: SlideBlock,
  revised: SlideBlock,
): SlideBlock => {
  const merged = { ...revised } as SlideBlock & Record<string, unknown>;
  if (typeof original.id === 'string' && original.id.length > 0 && !merged.id) {
    merged.id = original.id;
  }
  if (
    original.type === 'REPO_HERO' &&
    revised.type === 'REPO_HERO' &&
    Array.isArray(original.contributorAvatars) &&
    original.contributorAvatars.length > 0 &&
    !Array.isArray(revised.contributorAvatars)
  ) {
    merged.contributorAvatars = [...original.contributorAvatars];
  }
  return merged as SlideBlock;
};

/**
 * Replaces only the targeted slide while keeping every other slide untouched.
 */
export const applyRevisedSlideBlock = (
  data: CarouselData | null | undefined,
  index: number,
  revised: SlideBlock,
): CarouselData => updateSlideBlockAt(data, index, revised);

/**
 * Formats normalized hashtag tokens without leading `#` for the Studio hashtags input.
 */
export const formatVariantHashtagsInput = (hashtags: readonly string[]): string =>
  hashtags
    .map((tag) => tag.trim().replace(/^#+/, '').trim())
    .filter((tag) => tag.length > 0)
    .join(' ');
