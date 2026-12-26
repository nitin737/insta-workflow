import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DECK_FORMAT,
  DEFAULT_NON_REPO_SLIDE_COUNT,
  InstaApiError,
  MAX_UPLOAD_SLIDES,
  buildCarouselJsonUrl,
  fetchGeneratedCarouselJson,
  isNonRepoDeckFormat,
  parseDeckFormat,
  parseDeckSlideCount,
  submitCarouselJob,
  validateGeneratedCarouselPayload,
  type DeckFormat,
} from '../src/services/instaApi.ts';
import {
  appendSlideBlock,
  deleteSlideBlockAt,
  duplicateSlideBlockAt,
  hasVariableSlides,
  isDirectUploadSlideCountAllowed,
  moveSlideBlock,
  resolveDeckSlides,
} from '../src/utils/slideBlockAdapter.ts';
import type { CarouselData, SlideBlock } from '../src/types/carousel.ts';

const NON_REPO_FORMATS: readonly DeckFormat[] = [
  'TUTORIAL',
  'COMPARISON',
  'DIAGRAM_EXPLAINER',
  'LISTICLE',
];

const buildNonRepoDeck = (format: DeckFormat, count: number): CarouselData => {
  const slides: SlideBlock[] = [];
  for (let i = 0; i < count; i++) {
    if (i === 0) {
      slides.push({
        id: `${format.toLowerCase()}-s${i + 1}`,
        type: 'PAIN_CURE',
        headline: `${format} Hook`,
        pain: 'Ad-hoc scripts break silently',
        cure: 'Structured workflow with checks',
        features: ['Fast: zero drift', 'Safe: validated', 'Clear: readable'],
      });
    } else if (i === count - 1) {
      slides.push({
        id: `${format.toLowerCase()}-s${i + 1}`,
        type: 'QUICKSTART_CTA',
        headline: 'Try It Now',
        quickstart: 'go test ./...',
        minimalSetup: 'package main',
        language: 'go',
        resources: [{ label: 'Docs', url: 'https://go.dev/doc' }],
        ctas: [{ icon: '💾', text: 'Save this post' }],
      });
    } else if (format === 'DIAGRAM_EXPLAINER' || i === 2) {
      slides.push({
        id: `${format.toLowerCase()}-s${i + 1}`,
        type: 'DIAGRAM',
        headline: `${format} Flow ${i + 1}`,
        nodes: [
          { id: 'a', label: 'Client', kind: 'client' },
          { id: 'b', label: 'Worker', kind: 'service' },
        ],
        edges: [{ from: 'a', to: 'b', label: 'event' }],
        caption: 'Async retry queue isolates failures.',
      });
    } else if (i % 2 === 1) {
      slides.push({
        id: `${format.toLowerCase()}-s${i + 1}`,
        type: 'CODE_DIFF',
        headline: `Step ${i + 1}`,
        beforeCode: 'retry()',
        afterCode: 'withBackoff(ctx, fn)',
        takeaway: 'Bounded exponential retries.',
        language: 'go',
      });
    } else {
      slides.push({
        id: `${format.toLowerCase()}-s${i + 1}`,
        type: 'DEEP_DIVE_GRID',
        headline: `Key Rules ${i + 1}`,
        points: [
          { title: 'Idempotent', desc: 'Safe under duplicate delivery.' },
          { title: 'Observable', desc: 'Structured logs per job.' },
        ],
      });
    }
  }
  return {
    topic: `${format} sample deck`,
    caption: `Explore ${format} patterns.`,
    hashtags: ['golang', 'backend', 'architecture', 'devtools', 'engineering'],
    slides,
  };
};

const LEGACY_5_SLIDE_PAYLOAD: CarouselData = {
  topic: 'spf13/cobra',
  caption: 'Build clean Go CLIs with Cobra.',
  hashtags: ['golang', 'cli', 'cobra', 'opensource', 'devtools'],
  slide1: { owner: 'spf13', repo: 'cobra', stars: '39k', bigTitle: 'Cobra' },
  slide2: { headline: 'Why Cobra?', pain: 'Raw flags', cure: 'Command tree', features: ['A', 'B', 'C'] },
  slide3: { headline: 'Code Diff', beforeCode: 'flag.Parse()', afterCode: 'cmd.Execute()', takeaway: 'Cleaner' },
  slide4: {
    headline: 'Highlights',
    points: [
      { title: 'P1', desc: 'D1' },
      { title: 'P2', desc: 'D2' },
      { title: 'P3', desc: 'D3' },
      { title: 'P4', desc: 'D4' },
    ],
  },
  slide5: { headline: 'Start', quickstart: 'go get github.com/spf13/cobra', minimalSetup: 'package main' },
};

describe('E01-REQ-07 — DeckFormat & slideCount helpers and validation', () => {
  it('defaults unknown/blank formats to REPO_CARD_LEGACY and slideCount to 6 clamped 3..10', () => {
    assert.equal(parseDeckFormat(undefined), DEFAULT_DECK_FORMAT);
    assert.equal(parseDeckFormat('   '), DEFAULT_DECK_FORMAT);
    assert.equal(parseDeckFormat('UNKNOWN'), DEFAULT_DECK_FORMAT);
    assert.equal(parseDeckFormat('tutorial'), 'TUTORIAL');
    assert.equal(isNonRepoDeckFormat('REPO_CARD_LEGACY'), false);
    assert.equal(isNonRepoDeckFormat('DIAGRAM_EXPLAINER'), true);

    assert.equal(parseDeckSlideCount(undefined), DEFAULT_NON_REPO_SLIDE_COUNT);
    assert.equal(parseDeckSlideCount('abc'), DEFAULT_NON_REPO_SLIDE_COUNT);
    assert.equal(parseDeckSlideCount('1'), 3);
    assert.equal(parseDeckSlideCount('15'), 10);
    assert.equal(parseDeckSlideCount('7'), 7);
  });

  it('allows free-text non-URL topic brief for DIAGRAM_EXPLAINER and sends deckFormat & slideCount', async () => {
    const mockDeck = buildNonRepoDeck('DIAGRAM_EXPLAINER', 6);
    let capturedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(mockDeck), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const res = await fetchGeneratedCarouselJson(
      {
        repoInput: 'Event-driven retries',
        pillar: 'System Design',
        tone: 'educational',
        deckFormat: 'DIAGRAM_EXPLAINER',
        slideCount: 6,
      },
      { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch },
    );

    const parsedUrl = new URL(capturedUrl);
    assert.equal(parsedUrl.searchParams.get('topic'), 'Event-driven retries');
    assert.equal(parsedUrl.searchParams.get('deckFormat'), 'DIAGRAM_EXPLAINER');
    assert.equal(parsedUrl.searchParams.get('slideCount'), '6');
    assert.equal(res.repo.topic, 'Event-driven retries');
    assert.equal(res.payload.slides?.length, 6);
  });

  it('keeps GitHub URL/shorthand validation for REPO_CARD_LEGACY', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response('{}');
    };

    await assert.rejects(
      () =>
        fetchGeneratedCarouselJson(
          { repoInput: 'not-a-repo', deckFormat: 'REPO_CARD_LEGACY' },
          { fetchImpl: mockFetch },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    assert.equal(called, false);
  });

  it('rejects invalid deckFormat or out-of-range slideCount before calling fetch', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response('{}');
    };

    for (const bad of [
      { repoInput: 'Retries', deckFormat: 'INVALID_FMT' as DeckFormat },
      { repoInput: 'Retries', deckFormat: 'TUTORIAL' as DeckFormat, slideCount: 2 },
      { repoInput: 'Retries', deckFormat: 'LISTICLE' as DeckFormat, slideCount: 11 },
    ]) {
      await assert.rejects(
        () => fetchGeneratedCarouselJson(bad, { fetchImpl: mockFetch }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
    }
    assert.equal(called, false);
  });
});

describe('E01-REQ-09 — Optional deckFormat & slideCount on JSON and job endpoints (INV-6)', () => {
  it('omits deckFormat and slideCount from GET /api/v1/carousels/json when unset', async () => {
    const legacyUrl = new URL(
      buildCarouselJsonUrl('http://localhost:8081', 'spf13/cobra', 'Go Bites', 'educational'),
    );
    assert.equal(legacyUrl.searchParams.has('deckFormat'), false);
    assert.equal(legacyUrl.searchParams.has('slideCount'), false);

    let capturedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(LEGACY_5_SLIDE_PAYLOAD), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchGeneratedCarouselJson(
      { repoInput: 'spf13/cobra', pillar: 'Go Bites', tone: 'educational' },
      { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch },
    );

    const parsed = new URL(capturedUrl);
    assert.equal(parsed.searchParams.has('deckFormat'), false);
    assert.equal(parsed.searchParams.has('slideCount'), false);
  });

  it('includes deckFormat & slideCount on POST /api/v1/carousels when set and omits them when unset', async () => {
    const sentBodies: Array<Record<string, unknown>> = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      sentBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(
        JSON.stringify({
          jobId: 'job-123',
          status: 'PENDING',
          imageUrls: [],
          topic: 'HTTP/2 vs HTTP/3',
          dryRun: true,
        }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    };

    await submitCarouselJob(
      {
        topic: 'HTTP/2 vs HTTP/3',
        pillar: 'Backend',
        tone: 'educational',
        deckFormat: 'COMPARISON',
        slideCount: 5,
      },
      { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch },
    );

    await submitCarouselJob(
      { topic: 'spf13/cobra', pillar: 'Go Bites', tone: 'educational' },
      { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch },
    );

    await submitCarouselJob(
      {
        topic: 'spf13/cobra',
        pillar: 'Go Bites',
        tone: 'educational',
        deckFormat: 'REPO_CARD_LEGACY',
        slideCount: 6,
      },
      { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch },
    );

    assert.equal(sentBodies[0].deckFormat, 'COMPARISON');
    assert.equal(sentBodies[0].slideCount, 5);
    assert.equal('deckFormat' in sentBodies[1], false);
    assert.equal('slideCount' in sentBodies[1], false);
    assert.equal(sentBodies[2].deckFormat, 'REPO_CARD_LEGACY');
    assert.equal('slideCount' in sentBodies[2], false);
  });
});

describe('E01-REQ-08 & E01-REQ-10 (OKR-1) — All 4 non-repo formats, SlideStripBar mutations, and legacy regression', () => {
  for (const format of NON_REPO_FORMATS) {
    it(`validates and edits a 6-slide ${format} deck cleanly via SlideStripBar adapters`, () => {
      const generated = buildNonRepoDeck(format, 6);
      const validated = validateGeneratedCarouselPayload(generated);
      assert.equal(hasVariableSlides(validated), true);
      assert.equal(resolveDeckSlides(validated).length, 6);

      // Add, duplicate, reorder, delete
      const added = appendSlideBlock(validated, 'DEEP_DIVE_GRID');
      assert.equal(resolveDeckSlides(added.data).length, 7);
      assert.equal(added.nextIndex, 6);

      const duped = duplicateSlideBlockAt(added.data, 1);
      assert.equal(resolveDeckSlides(duped.data).length, 8);
      assert.ok(resolveDeckSlides(duped.data)[2].id);

      const moved = moveSlideBlock(duped.data, 0, 3);
      assert.equal(resolveDeckSlides(moved.data)[3].type, 'PAIN_CURE');

      const trimmed = deleteSlideBlockAt(moved.data, 2);
      assert.equal(resolveDeckSlides(trimmed.data).length, 7);
    });
  }

  it('allows extending past 10 slides without hard cap while flagging upload cap warning', () => {
    let deck: CarouselData = buildNonRepoDeck('LISTICLE', 10);
    assert.equal(isDirectUploadSlideCountAllowed(resolveDeckSlides(deck).length, MAX_UPLOAD_SLIDES), true);
    deck = appendSlideBlock(deck, 'DEEP_DIVE_GRID').data;
    assert.equal(resolveDeckSlides(deck).length, 11);
    assert.equal(isDirectUploadSlideCountAllowed(resolveDeckSlides(deck).length, MAX_UPLOAD_SLIDES), false);
  });

  it('preserves legacy 5-slide JSON with zero regressions (INV-6)', () => {
    const validated = validateGeneratedCarouselPayload(LEGACY_5_SLIDE_PAYLOAD);
    assert.equal(hasVariableSlides(validated), false);
    assert.equal(resolveDeckSlides(validated).length, 5);
    assert.equal(validated.slide1?.repo, 'cobra');
    assert.equal(validated.slide5?.headline, 'Start');
  });
});
