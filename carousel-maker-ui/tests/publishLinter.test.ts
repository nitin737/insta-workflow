import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type { SlideBlock } from '../src/types/carousel.ts';
import {
  CAPTION_MAX_CHARS,
  CODE_MAX_LINES,
  CODE_MAX_LINE_WIDTH,
  HASHTAG_MAX_COUNT,
  buildCombinedCaptionText,
  countCodeLines,
  formatLintSummaryLabel,
  getLongestLineLength,
  getWarningsForSlide,
  lintCarouselBeforePublish,
  lintThreadsText,
  countUniqueThreadsUrls,
  THREADS_TEXT_MAX_CHARS,
  THREADS_TEXT_MAX_URLS,
  normalizeHashtags,
} from '../src/utils/publishLinter.ts';
import {
  OVERFLOW_BLOCK_SELECTOR,
  OVERFLOW_ROOT_SELECTOR,
  hasAnyElementOverflow,
} from '../src/utils/slideHelpers.ts';

const cleanBaselineSlides = (): SlideBlock[] => [
  {
    type: 'REPO_HERO',
    owner: 'golang',
    repo: 'go',
    bigTitle: 'Go',
  },
  {
    type: 'CODE_DIFF',
    headline: 'Simple diff',
    beforeCode: 'line1\nline2',
    afterCode: 'result, err := run(ctx)',
  },
  {
    type: 'QUICKSTART_CTA',
    headline: 'Get Started',
    minimalSetup: 'package main\nfunc main() {}',
    ctas: [{ icon: '💾', text: 'Save this post for later' }],
  },
];

describe('publishLinter helpers', () => {
  it('normalizes hashtags by trimming, stripping leading #, and dropping blanks', () => {
    assert.deepEqual(normalizeHashtags(['#golang', '  ##cli ', '', '   ', 'devtools']), [
      'golang',
      'cli',
      'devtools',
    ]);
  });

  it('builds combined caption + blank line + formatted hashtags text', () => {
    assert.equal(
      buildCombinedCaptionText('  Hello world  ', ['#go', 'cli']),
      'Hello world\n\n#go #cli',
    );
    assert.equal(buildCombinedCaptionText('Only caption', []), 'Only caption');
    assert.equal(buildCombinedCaptionText('', ['go', 'api']), '#go #api');
  });

  it('counts code lines without falsely counting a single trailing newline', () => {
    assert.equal(countCodeLines(''), 0);
    assert.equal(countCodeLines('   \n  '), 0);
    assert.equal(countCodeLines('a\nb\nc'), 3);
    assert.equal(countCodeLines('a\nb\nc\n'), 3);
    assert.equal(countCodeLines('a\nb\nc\r\n'), 3);
    assert.equal(countCodeLines('a\nb\n\n'), 3);
  });

  it('computes longest code line length across LF and CRLF', () => {
    assert.equal(getLongestLineLength(''), 0);
    assert.equal(getLongestLineLength('abc\r\n123456\nxy'), 6);
  });

  it('returns zero warnings for a clean baseline deck', () => {
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Short, punchy engineering breakdown.',
      hashtags: ['golang', 'backend', 'devtools'],
      slides: cleanBaselineSlides(),
      overflowBySlide: {},
    });
    assert.deepEqual(warnings, []);
    assert.equal(formatLintSummaryLabel(warnings), '');
  });
});

describe('CAPTION_LENGTH rule', () => {
  it('passes at exactly 2200 combined chars and warns at 2201', () => {
    const tag = 'go'; // formatted as "#go" (3 chars); separator "\n\n" is 2 chars => 5 overhead
    const exactCaption = 'a'.repeat(CAPTION_MAX_CHARS - 5);
    assert.equal(buildCombinedCaptionText(exactCaption, [tag]).length, 2200);

    const exactWarnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: exactCaption,
      hashtags: [tag],
      slides: cleanBaselineSlides(),
      overflowBySlide: {},
    });
    assert.equal(exactWarnings.filter((w) => w.ruleId === 'CAPTION_LENGTH').length, 0);

    const overWarnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: exactCaption + 'x',
      hashtags: [tag],
      slides: cleanBaselineSlides(),
      overflowBySlide: {},
    });
    const capWarnings = overWarnings.filter((w) => w.ruleId === 'CAPTION_LENGTH');
    assert.equal(capWarnings.length, 1);
    assert.equal(capWarnings[0].severity, 'warning');
    assert.match(capWarnings[0].message, /2201/);
  });

  it('skips CAPTION_LENGTH for STORY format', () => {
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'STORY',
      caption: 'a'.repeat(CAPTION_MAX_CHARS + 50),
      hashtags: ['golang'],
      slides: [{ type: 'PAIN_CURE', headline: 'No CTA here' }],
      overflowBySlide: {},
    });
    assert.equal(warnings.filter((w) => w.ruleId === 'CAPTION_LENGTH').length, 0);
  });

  it('checks CAPTION_LENGTH for SINGLE_IMAGE and REEL formats', () => {
    for (const mediaFormat of ['SINGLE_IMAGE', 'REEL'] as const) {
      const warnings = lintCarouselBeforePublish({
        mediaFormat,
        caption: 'a'.repeat(CAPTION_MAX_CHARS + 1),
        hashtags: [],
        slides: cleanBaselineSlides(),
        overflowBySlide: {},
      });
      assert.equal(warnings.filter((w) => w.ruleId === 'CAPTION_LENGTH').length, 1);
    }
  });
});

describe('HASHTAG_LIMIT rule', () => {
  it('allows exactly 30 normalized hashtags and warns strictly at 31', () => {
    const thirtyTags = Array.from({ length: HASHTAG_MAX_COUNT }, (_, i) => `tag${i + 1}`);
    const withNoise = [...thirtyTags, '', '   ', '#'];

    const atLimit = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Valid caption',
      hashtags: withNoise,
      slides: cleanBaselineSlides(),
      overflowBySlide: {},
    });
    assert.equal(atLimit.filter((w) => w.ruleId === 'HASHTAG_LIMIT').length, 0);

    const overLimit = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Valid caption',
      hashtags: [...thirtyTags, '#tag31'],
      slides: cleanBaselineSlides(),
      overflowBySlide: {},
    });
    const hashWarnings = overLimit.filter((w) => w.ruleId === 'HASHTAG_LIMIT');
    assert.equal(hashWarnings.length, 1);
    assert.equal(hashWarnings[0].severity, 'warning');
    assert.match(hashWarnings[0].message, /31/);
  });

  it('skips HASHTAG_LIMIT for STORY format', () => {
    const thirtyFive = Array.from({ length: 35 }, (_, i) => `tag${i + 1}`);
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'STORY',
      caption: '',
      hashtags: thirtyFive,
      slides: [{ type: 'REPO_HERO', bigTitle: 'Story' }],
      overflowBySlide: {},
    });
    assert.equal(warnings.filter((w) => w.ruleId === 'HASHTAG_LIMIT').length, 0);
  });
});

describe('MISSING_FINAL_CTA rule', () => {
  it('warns when QUICKSTART_CTA has empty or whitespace-only ctas', () => {
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Caption',
      hashtags: ['go'],
      slides: [
        { type: 'REPO_HERO', bigTitle: 'Hero' },
        { type: 'QUICKSTART_CTA', headline: 'Summary', ctas: [{ icon: '⭐', text: '   ' }] },
      ],
      overflowBySlide: {},
    });
    const ctaWarnings = warnings.filter((w) => w.ruleId === 'MISSING_FINAL_CTA');
    assert.equal(ctaWarnings.length, 1);
    assert.equal(ctaWarnings[0].slideNumber, 2);
  });

  it('passes when final non-QUICKSTART slide contains an action verb in headline, verdict, or footerAction', () => {
    const withHeadline = lintCarouselBeforePublish({
      mediaFormat: 'SINGLE_IMAGE',
      caption: 'Caption',
      hashtags: [],
      slides: [{ type: 'PAIN_CURE', headline: 'Save this Go checklist' }],
      overflowBySlide: {},
    });
    assert.equal(withHeadline.filter((w) => w.ruleId === 'MISSING_FINAL_CTA').length, 0);

    const withVerdict = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Caption',
      hashtags: [],
      slides: [
        {
          type: 'DEEP_DIVE_GRID',
          headline: 'Final notes',
          verdict: 'Follow for more Go tips',
        } as unknown as SlideBlock,
      ],
      overflowBySlide: {},
    });
    assert.equal(withVerdict.filter((w) => w.ruleId === 'MISSING_FINAL_CTA').length, 0);

    const withFooter = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Caption',
      hashtags: [],
      slides: [
        {
          type: 'DEEP_DIVE_GRID',
          headline: 'Final notes',
          footerAction: 'Bookmark this',
        } as unknown as SlideBlock,
      ],
      overflowBySlide: {},
    });
    assert.equal(withFooter.filter((w) => w.ruleId === 'MISSING_FINAL_CTA').length, 0);
  });

  it('does not treat "Swipe →" alone as a valid final CTA', () => {
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: 'Caption',
      hashtags: [],
      slides: [
        {
          type: 'DEEP_DIVE_GRID',
          headline: 'Overview',
          footerAction: 'Swipe →',
        } as unknown as SlideBlock,
      ],
      overflowBySlide: {},
    });
    assert.equal(warnings.filter((w) => w.ruleId === 'MISSING_FINAL_CTA').length, 1);
  });

  it('skips MISSING_FINAL_CTA for STORY and REEL formats', () => {
    for (const mediaFormat of ['STORY', 'REEL'] as const) {
      const warnings = lintCarouselBeforePublish({
        mediaFormat,
        caption: '',
        hashtags: [],
        slides: [{ type: 'DEEP_DIVE_GRID', headline: 'No action verb here' }],
        overflowBySlide: {},
      });
      assert.equal(warnings.filter((w) => w.ruleId === 'MISSING_FINAL_CTA').length, 0);
    }
  });
});

describe('CODE_LINE_COUNT and CODE_LINE_WIDTH rules', () => {
  it('passes at CODE_MAX_LINES and warns at CODE_MAX_LINES + 1 across CODE_DIFF and QUICKSTART_CTA', () => {
    const fourteenLines = Array.from({ length: CODE_MAX_LINES }, (_, i) => `l${i + 1}`).join('\n');
    const fifteenLines = Array.from({ length: CODE_MAX_LINES + 1 }, (_, i) => `l${i + 1}`).join('\n');

    const pass = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: [
        { type: 'CODE_DIFF', beforeCode: fourteenLines, afterCode: `${fourteenLines}\n` },
        {
          type: 'QUICKSTART_CTA',
          minimalSetup: fourteenLines,
          ctas: [{ icon: '💾', text: 'Save' }],
        },
      ],
      overflowBySlide: {},
    });
    assert.equal(pass.filter((w) => w.ruleId === 'CODE_LINE_COUNT').length, 0);

    const fail = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: [
        { type: 'CODE_DIFF', beforeCode: fifteenLines, afterCode: 'ok()' },
        {
          type: 'QUICKSTART_CTA',
          minimalSetup: fifteenLines,
          ctas: [{ icon: '💾', text: 'Save' }],
        },
      ],
      overflowBySlide: {},
    });
    const lineWarnings = fail.filter((w) => w.ruleId === 'CODE_LINE_COUNT');
    assert.equal(lineWarnings.length, 2);
    assert.deepEqual(
      lineWarnings.map((w) => w.slideNumber),
      [1, 2],
    );
  });

  it('passes at 52 chars per line and warns at 53 chars', () => {
    const exactWidth = 'x'.repeat(CODE_MAX_LINE_WIDTH);
    const overWidth = 'x'.repeat(CODE_MAX_LINE_WIDTH + 1);

    const pass = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: [
        { type: 'CODE_DIFF', beforeCode: exactWidth, afterCode: exactWidth },
        {
          type: 'QUICKSTART_CTA',
          minimalSetup: exactWidth,
          ctas: [{ icon: '💾', text: 'Save' }],
        },
      ],
      overflowBySlide: {},
    });
    assert.equal(pass.filter((w) => w.ruleId === 'CODE_LINE_WIDTH').length, 0);

    const fail = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: [
        { type: 'CODE_DIFF', beforeCode: 'short', afterCode: overWidth },
        {
          type: 'QUICKSTART_CTA',
          minimalSetup: `ok\n${overWidth}`,
          ctas: [{ icon: '💾', text: 'Save' }],
        },
      ],
      overflowBySlide: {},
    });
    const widthWarnings = fail.filter((w) => w.ruleId === 'CODE_LINE_WIDTH');
    assert.equal(widthWarnings.length, 2);
    assert.deepEqual(
      widthWarnings.map((w) => w.slideNumber),
      [1, 2],
    );
  });

  it('also lints future-safe top-level code field (e.g. STEP_CODE)', () => {
    const fifteenWideLines = Array.from(
      { length: 15 },
      () => 'x'.repeat(53),
    ).join('\n');
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: [
        {
          type: 'STEP_CODE',
          code: fifteenWideLines,
        } as unknown as SlideBlock,
        {
          type: 'QUICKSTART_CTA',
          ctas: [{ icon: '💾', text: 'Save' }],
        },
      ],
      overflowBySlide: {},
    });
    assert.equal(
      warnings.filter((w) => w.ruleId === 'CODE_LINE_COUNT' && w.slideNumber === 1).length,
      1,
    );
    assert.equal(
      warnings.filter((w) => w.ruleId === 'CODE_LINE_WIDTH' && w.slideNumber === 1).length,
      1,
    );
  });
});

describe('SLIDE_OVERFLOW rule and parity overflow helpers', () => {
  it('emits sorted SLIDE_OVERFLOW warnings only for slides marked true', () => {
    const warnings = lintCarouselBeforePublish({
      mediaFormat: 'CAROUSEL',
      caption: '',
      hashtags: [],
      slides: cleanBaselineSlides(),
      overflowBySlide: { 3: true, 1: false, 2: true },
    });
    const overflowWarnings = warnings.filter((w) => w.ruleId === 'SLIDE_OVERFLOW');
    assert.deepEqual(
      overflowWarnings.map((w) => w.slideNumber),
      [2, 3],
    );
    assert.equal(getWarningsForSlide(warnings, 2).length, 1);
    assert.equal(getWarningsForSlide(warnings, 1).length, 0);
    assert.equal(formatLintSummaryLabel(warnings), '2 warnings');
    assert.equal(formatLintSummaryLabel([overflowWarnings[0]]), '1 warning');
  });

  it('checks root and inner constrained block selectors with 2px tolerance', () => {
    assert.equal(OVERFLOW_ROOT_SELECTOR, '.slide-content, .github-hero-center');
    assert.equal(
      OVERFLOW_BLOCK_SELECTOR,
      '.code-block, pre, .slide2-content-split, .s3-content',
    );
    assert.equal(
      hasAnyElementOverflow(
        [
          { scrollHeight: 800, clientHeight: 800, scrollWidth: 952, clientWidth: 952 },
          { scrollHeight: 202, clientHeight: 200, scrollWidth: 900, clientWidth: 900 },
        ],
        2,
      ),
      false,
    );
    assert.equal(
      hasAnyElementOverflow(
        [
          { scrollHeight: 800, clientHeight: 800, scrollWidth: 952, clientWidth: 952 },
          { scrollHeight: 203, clientHeight: 200, scrollWidth: 900, clientWidth: 900 },
        ],
        2,
      ),
      true,
    );
  });
});

describe('lintThreadsText', () => {
  it('accepts blank text when optional and rejects blank when required', () => {
    const optional = lintThreadsText('   ', { requireNonBlank: false });
    assert.equal(optional.isValid, true);
    assert.equal(optional.charCount, 0);

    const required = lintThreadsText('   ', { requireNonBlank: true });
    assert.equal(required.isValid, false);
    assert.equal(required.issues[0]?.code, 'EMPTY');
  });

  it('passes at exactly 500 chars and blocks at 501 chars', () => {
    const exact = 'a'.repeat(THREADS_TEXT_MAX_CHARS);
    assert.equal(lintThreadsText(exact).isValid, true);

    const over = 'a'.repeat(THREADS_TEXT_MAX_CHARS + 1);
    const res = lintThreadsText(over);
    assert.equal(res.isValid, false);
    assert.equal(res.charCount, 501);
    assert.equal(res.issues[0]?.code, 'TOO_LONG');
  });

  it('deduplicates URLs case-insensitively and blocks > 5 unique URLs', () => {
    assert.equal(
      countUniqueThreadsUrls('https://A.dev/x. https://a.dev/x https://b.dev'),
      2,
    );
    const five = Array.from({ length: THREADS_TEXT_MAX_URLS }, (_, i) => `https://ex${i}.dev`).join(' ');
    assert.equal(lintThreadsText(five).isValid, true);

    const six = `${five} https://ex5.dev`;
    const res = lintThreadsText(six);
    assert.equal(res.isValid, false);
    assert.equal(res.uniqueUrlCount, 6);
    assert.equal(res.issues[0]?.code, 'TOO_MANY_URLS');
  });
});
