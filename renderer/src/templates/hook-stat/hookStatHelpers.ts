export type HookStatValueTier = 'short' | 'medium' | 'long' | 'extreme';

export interface HookStatView {
  variant: 'stat' | 'quote';
  watermark: string | null;
  metricToken: string | null;
  statement: string;
  supportingLine: string | null;
  wafflePercent: number | null;
  waffleLitBlocks: number;
  valueTier: HookStatValueTier;
}

const SHORT_METRIC_RE =
  /^\s*([~≈<>]?\s*\d+(?:[.,]\d+)?\s*(?:%|×|x|ms|s|min|hr|h|kb|mb|gb|tb|k|m|b|\+)?)\s*$/i;

const LEADING_METRIC_RE =
  /^\s*([~≈<>]?\s*\d+(?:[.,]\d+)?\s*(?:%|×|x\b|ms\b|s\b|kb\b|mb\b|gb\b|tb\b|\+))\s+(.+)$/i;

const PERCENT_RE = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/;

export function parseWafflePercent(token: string | null | undefined): {
  percent: number;
  litBlocks: number;
} | null {
  if (typeof token !== 'string') return null;
  const match = token.match(PERCENT_RE);
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  const litBlocks = Math.min(10, Math.max(0, Math.round(num / 10)));
  return { percent: num, litBlocks };
}

export function getHookStatValueTier(text: string): HookStatValueTier {
  const len = text.trim().length;
  if (len <= 8) return 'short';
  if (len <= 32) return 'medium';
  if (len <= 100) return 'long';
  return 'extreme';
}

function toWatermarkText(metricToken: string): string {
  const trimmed = metricToken.trim();
  const pct = trimmed.match(PERCENT_RE);
  if (pct) {
    return pct[1];
  }
  return trimmed.slice(0, 6);
}

/**
 * Normalizes HOOK_STAT content into poster-safe visual slots:
 * - Concept 2 bleed-off watermark (`watermark`)
 * - Concept 1 10-block waffle gauge (`wafflePercent` / `waffleLitBlocks`) when value is 0–100%
 * - Auto-splits legacy/LLM prose that placed a leading metric + sentence inside `value`
 */
export function resolveHookStatView(
  variant: string | undefined | null,
  rawValue: string | undefined | null,
  rawHeadline: string | undefined | null,
): HookStatView {
  const safeVariant: 'stat' | 'quote' =
    typeof variant === 'string' && variant.trim().toLowerCase() === 'quote' ? 'quote' : 'stat';
  const value = typeof rawValue === 'string' ? rawValue.trim() : '';
  const headline = typeof rawHeadline === 'string' ? rawHeadline.trim() : '';

  if (safeVariant === 'quote') {
    return {
      variant: 'quote',
      watermark: value ? '“' : null,
      metricToken: null,
      statement: headline,
      supportingLine: null,
      wafflePercent: null,
      waffleLitBlocks: 0,
      valueTier: getHookStatValueTier(value),
    };
  }

  // Case 1: value is already a crisp short metric token (e.g. "90%", "10×", "3.4ms")
  if (value && SHORT_METRIC_RE.test(value)) {
    const waffle = parseWafflePercent(value);
    return {
      variant: 'stat',
      watermark: toWatermarkText(value),
      metricToken: value,
      statement: headline,
      supportingLine: null,
      wafflePercent: waffle ? waffle.percent : null,
      waffleLitBlocks: waffle ? waffle.litBlocks : 0,
      valueTier: getHookStatValueTier(value),
    };
  }

  // Case 2: value starts with a metric followed by prose (e.g. "90% of goroutine leaks...")
  if (value) {
    const leadingMatch = value.match(LEADING_METRIC_RE);
    if (leadingMatch) {
      const token = leadingMatch[1].replace(/\s+/g, '');
      const rest = leadingMatch[2].trim();
      const waffle = parseWafflePercent(token);
      return {
        variant: 'stat',
        watermark: toWatermarkText(token),
        metricToken: token,
        statement: rest,
        supportingLine: headline || null,
        wafflePercent: waffle ? waffle.percent : null,
        waffleLitBlocks: waffle ? waffle.litBlocks : 0,
        valueTier: getHookStatValueTier(token),
      };
    }
  }

  // Case 3: prose-only stat with no leading metric — auto-scale safely via valueTier
  return {
    variant: 'stat',
    watermark: null,
    metricToken: null,
    statement: headline,
    supportingLine: null,
    wafflePercent: null,
    waffleLitBlocks: 0,
    valueTier: getHookStatValueTier(value),
  };
}
