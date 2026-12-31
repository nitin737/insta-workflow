import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCaptionVariants,
  createSlideRevision,
  InstaApiError,
} from '../src/services/instaApi.ts';
import {
  applyRevisedSlideBlock,
  extractSlideHeadline,
  formatVariantHashtagsInput,
  mergeRevisedSlideFields,
  resolveActiveSlideTarget,
  resolveNeighborContext,
  resolveSlideTopic,
} from '../src/utils/slideAiHelpers.ts';
import type { CarouselData, SlideBlock } from '../src/types/carousel.ts';

const sampleSlides: SlideBlock[] = [
  { type: 'HOOK_STAT', variant: 'stat', value: '10×', headline: 'Faster serialization' },
  { type: 'STEP_CODE', stepNumber: 1, headline: 'Add Timeout', instruction: 'Pass Timeout.', code: 'c := &http.Client{}', language: 'go' },
  { type: 'VS_TABLE', headline: 'REST vs gRPC', optionALabel: 'REST', optionBLabel: 'gRPC', rows: [{ criterion: 'Format', optionA: 'JSON', optionB: 'Protobuf', winner: 'B' }] },
];

test('extractSlideHeadline covers all 9 SlideBlock types', () => {
  const blocks: SlideBlock[] = [
    { type: 'REPO_HERO', owner: 'spf13', repo: 'cobra', bigTitle: 'Cobra' },
    { type: 'PAIN_CURE', headline: 'Pain headline' },
    { type: 'CODE_DIFF', headline: 'Diff headline' },
    { type: 'DEEP_DIVE_GRID', headline: 'Grid headline' },
    { type: 'DIAGRAM', headline: 'Diagram headline' },
    { type: 'QUICKSTART_CTA', headline: 'CTA headline' },
    { type: 'STEP_CODE', stepNumber: 2, headline: 'Step headline' },
    { type: 'VS_TABLE', headline: 'VS headline', rows: [{ criterion: 'C', optionA: 'A', optionB: 'B', winner: 'A' }] },
    { type: 'HOOK_STAT', variant: 'quote', value: 'Keep it simple', headline: '' },
  ];
  const titles = blocks.map(extractSlideHeadline);
  assert.deepEqual(titles, [
    'Cobra',
    'Pain headline',
    'Diff headline',
    'Grid headline',
    'Diagram headline',
    'CTA headline',
    'Step headline',
    'VS headline',
    'Keep it simple',
  ]);
});

test('resolveNeighborContext bounds headlines to 140 chars and omits missing sides', () => {
  const longHeadline = 'x'.repeat(200);
  const slides: SlideBlock[] = [
    { type: 'PAIN_CURE', headline: longHeadline },
    { type: 'STEP_CODE', stepNumber: 1, headline: 'Middle' },
    { type: 'QUICKSTART_CTA', headline: 'Next CTA' },
  ];
  assert.equal(resolveNeighborContext(slides, 0)?.prevHeadline, undefined);
  assert.equal(resolveNeighborContext(slides, 0)?.nextHeadline, 'Middle');
  const mid = resolveNeighborContext(slides, 1);
  assert.equal(mid?.prevHeadline?.length, 140);
  assert.equal(mid?.nextHeadline, 'Next CTA');
  assert.equal(resolveNeighborContext(slides, 2)?.nextHeadline, undefined);
});

test('applyRevisedSlideBlock replaces only the targeted slide on variable and legacy decks', () => {
  const variableDeck: CarouselData = { topic: 'Go Timeouts', slides: sampleSlides };
  const updated = applyRevisedSlideBlock(variableDeck, 1, {
    type: 'STEP_CODE',
    stepNumber: 1,
    headline: 'Revised Timeout',
    instruction: 'Short.',
    code: 'c := http.Client{}',
    language: 'go',
  });
  assert.equal(updated.slides?.[0], sampleSlides[0]);
  const revisedSlide = updated.slides?.[1];
  assert.ok(revisedSlide && revisedSlide.type === 'STEP_CODE');
  assert.equal(revisedSlide.headline, 'Revised Timeout');
  assert.equal(updated.slides?.[2], sampleSlides[2]);

  const legacyDeck: CarouselData = {
    slide1: { owner: 'spf13', repo: 'cobra', bigTitle: 'Cobra' },
    slide2: { headline: 'Old Pain' },
    slide3: { headline: 'Keep Diff' },
  };
  const target = resolveActiveSlideTarget(legacyDeck, 2);
  assert.equal(target?.isVariableDeck, false);
  assert.equal(target?.block.type, 'PAIN_CURE');
  const updatedLegacy = applyRevisedSlideBlock(legacyDeck, 1, {
    type: 'PAIN_CURE',
    headline: 'New Pain',
  });
  assert.equal(updatedLegacy.slide1?.bigTitle, 'Cobra');
  assert.equal(updatedLegacy.slide2?.headline, 'New Pain');
  assert.equal(updatedLegacy.slide3?.headline, 'Keep Diff');
  assert.equal(resolveSlideTopic(legacyDeck), 'spf13/cobra');
});

test('formatVariantHashtagsInput strips # and joins with spaces', () => {
  assert.equal(formatVariantHashtagsInput(['#golang', ' backend ', 'api']), 'golang backend api');
});

test('mergeRevisedSlideFields preserves client-only id and contributorAvatars', () => {
  const original: SlideBlock = {
    type: 'REPO_HERO',
    id: 'slide_abc',
    owner: 'spf13',
    repo: 'cobra',
    contributorAvatars: ['https://avatars.githubusercontent.com/u/1'],
  };
  const revised: SlideBlock = {
    type: 'REPO_HERO',
    owner: 'spf13',
    repo: 'cobra',
    bigTitle: 'Cobra CLI',
  };
  const merged = mergeRevisedSlideFields(original, revised);
  assert.equal(merged.id, 'slide_abc');
  assert.equal(merged.type, 'REPO_HERO');
  if (merged.type === 'REPO_HERO') {
    assert.deepEqual(merged.contributorAvatars, ['https://avatars.githubusercontent.com/u/1']);
    assert.equal(merged.bigTitle, 'Cobra CLI');
  }
});

test('createSlideRevision enforces client validation and type-lock on response', async () => {
  let called = 0;
  const mockFetch = (async () => {
    called += 1;
    return new Response(
      JSON.stringify({
        slide: { type: 'HOOK_STAT', variant: 'stat', value: '5x', headline: 'Wrong type' },
        warnings: [],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  await assert.rejects(
    () =>
      createSlideRevision(
        {
          mode: 'SHORTEN',
          topic: 'a'.repeat(201),
          slide: sampleSlides[1],
        },
        { fetchImpl: mockFetch },
      ),
    (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
  );
  assert.equal(called, 0);

  await assert.rejects(
    () =>
      createSlideRevision(
        {
          mode: 'REGENERATE',
          topic: 'Go Timeouts',
          slide: sampleSlides[1],
        },
        { fetchImpl: mockFetch, baseUrl: 'http://localhost:8081' },
      ),
    (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
  );
  assert.equal(called, 1);

  const okFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    assert.equal(init?.method, 'POST');
    return new Response(
      JSON.stringify({
        slide: {
          type: 'STEP_CODE',
          stepNumber: 1,
          headline: 'Trimmed Timeout',
          instruction: 'Use Timeout.',
          code: 'c := &http.Client{Timeout: 5 * time.Second}',
          language: 'go',
        },
        warnings: ['sanitized fence'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const result = await createSlideRevision(
    {
      mode: 'SHORTEN',
      topic: 'Go Timeouts',
      slide: sampleSlides[1],
    },
    { fetchImpl: okFetch, baseUrl: 'http://localhost:8081' },
  );
  assert.equal(result.slide.type, 'STEP_CODE');
  assert.deepEqual(result.warnings, ['sanitized fence']);
});

test('createCaptionVariants requires exact 3 valid variants and surfaces HTTP 502 error', async () => {
  const errorFetch = (async () =>
    new Response(JSON.stringify({ error: 'Upstream LLM failed' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    })) as typeof fetch;

  await assert.rejects(
    () =>
      createCaptionVariants(
        { topic: 'Go Timeouts', slides: sampleSlides },
        { fetchImpl: errorFetch, baseUrl: 'http://localhost:8081' },
      ),
    (err: unknown) =>
      err instanceof InstaApiError &&
      err.code === 'HTTP' &&
      err.status === 502 &&
      err.message.includes('Upstream LLM failed'),
  );

  const okFetch = (async () =>
    new Response(
      JSON.stringify({
        variants: [
          { angle: 'Bold Claim', hook: 'H1', caption: 'C1', hashtags: ['a', 'b', 'c', 'd', 'e'] },
          { angle: 'Practical', hook: 'H2', caption: 'C2', hashtags: ['a', 'b', 'c', 'd', 'e'] },
          { angle: 'Story', hook: 'H3', caption: 'C3', hashtags: ['a', 'b', 'c', 'd', 'e'] },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )) as typeof fetch;

  const res = await createCaptionVariants(
    { topic: 'Go Timeouts', slides: sampleSlides, currentCaption: 'Draft' },
    { fetchImpl: okFetch, baseUrl: 'http://localhost:8081' },
  );
  assert.equal(res.variants.length, 3);
  assert.equal(res.variants[0].angle, 'Bold Claim');
});
