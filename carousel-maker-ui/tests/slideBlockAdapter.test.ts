import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type { CarouselData, SlideBlock } from '../src/types/carousel.ts';
import {
  SAMPLE_VARIABLE_DECK_6_SLIDES,
  SLIDE_BLOCK_TYPES,
  createDefaultSlideBlock,
  hasVariableSlides,
  isValidSlideBlock,
  isValidSlideBlockArray,
  legacyCarouselToSlideBlocks,
  resolveDeckSlides,
  slideBlocksToLegacyCarousel,
  updateSlideBlockAt,
} from '../src/utils/slideBlockAdapter.ts';

const LEGACY_PRESET: CarouselData = {
  topic: 'spf13/cobra',
  caption: 'Build CLIs cleanly',
  hashtags: ['golang', 'cli'],
  slide1: {
    owner: 'spf13',
    repo: 'cobra',
    stars: '44k',
    bigTitle: 'Cobra',
    highlightedText: 'Go (golang)',
    description: 'Modern Go CLI apps',
    tags: ['go', 'cli'],
    contributorAvatars: ['https://avatars.githubusercontent.com/u/1?v=4'],
    extraLegacyField: 'preserved',
  } as CarouselData['slide1'],
  slide2: {
    headline: 'Stop parsing flags by hand',
    pain: 'Manual arg handling breaks.',
    cure: 'Cobra structures subcommands cleanly.',
    features: ['Nested commands', 'Auto help'],
  },
  slide3: {
    headline: 'Less boilerplate',
    beforeCode: 'os.Args[1]',
    afterCode: 'cobra.Command{Use: "app"}',
    takeaway: 'Clean CLI ergonomics.',
  },
  slide4: {
    headline: 'Highlights',
    points: [{ title: 'Flags', desc: 'Persistent flags' }],
  },
  slide5: {
    headline: 'Get Started',
    quickstart: 'go get github.com/spf13/cobra',
    minimalSetup: 'package main',
    resources: [{ label: 'Docs', url: 'cobra.dev' }],
    ctas: [{ icon: '💾', text: 'Save this post' }],
  },
};

describe('SlideBlock schema & legacy 5-slide adapter (E03-REQ-01, E03-REQ-02)', () => {
  it('supports all 6 SlideBlock.java types with valid starter defaults', () => {
    assert.deepEqual(SLIDE_BLOCK_TYPES, [
      'REPO_HERO',
      'PAIN_CURE',
      'CODE_DIFF',
      'DEEP_DIVE_GRID',
      'DIAGRAM',
      'QUICKSTART_CTA',
    ]);
    for (const type of SLIDE_BLOCK_TYPES) {
      const block = createDefaultSlideBlock(type);
      assert.equal(block.type, type);
      assert.equal(isValidSlideBlock(block), true);
    }
    assert.equal(isValidSlideBlock({ type: 'UNKNOWN' }), false);
    assert.equal(isValidSlideBlock({ type: 'DIAGRAM', nodes: [{ id: '', label: 'Bad' }] }), false);
    assert.equal(isValidSlideBlockArray([]), false);
  });

  it('losslessly converts legacy slide1-slide5 presets into 5 typed SlideBlocks and round-trips cleanly', () => {
    assert.equal(hasVariableSlides(LEGACY_PRESET), false);
    const blocks = legacyCarouselToSlideBlocks(LEGACY_PRESET);
    assert.equal(blocks.length, 5);
    assert.deepEqual(
      blocks.map((b) => b.type),
      ['REPO_HERO', 'PAIN_CURE', 'CODE_DIFF', 'DEEP_DIVE_GRID', 'QUICKSTART_CTA'],
    );
    assert.equal((blocks[0] as unknown as Record<string, unknown>).extraLegacyField, 'preserved');
    assert.deepEqual(blocks[0].type === 'REPO_HERO' ? blocks[0].contributorAvatars : [], [
      'https://avatars.githubusercontent.com/u/1?v=4',
    ]);

    const roundTripped = slideBlocksToLegacyCarousel(blocks, LEGACY_PRESET);
    assert.equal(roundTripped.slides, undefined);
    assert.deepEqual(roundTripped, LEGACY_PRESET);
  });

  it('retains slides[] when deck is non-canonical (includes DIAGRAM or length != 5)', () => {
    assert.equal(hasVariableSlides(SAMPLE_VARIABLE_DECK_6_SLIDES), true);
    const resolved = resolveDeckSlides(SAMPLE_VARIABLE_DECK_6_SLIDES);
    assert.equal(resolved.length, 6);
    assert.equal(resolved.some((b) => b.type === 'DIAGRAM'), true);

    const serialized = slideBlocksToLegacyCarousel(resolved, SAMPLE_VARIABLE_DECK_6_SLIDES);
    assert.equal(Array.isArray(serialized.slides), true);
    assert.equal(serialized.slides?.length, 6);
    assert.equal(serialized.topic, SAMPLE_VARIABLE_DECK_6_SLIDES.topic);
  });

  it('updates legacy presets in-place without adding slides[] and updates variable decks immutably', () => {
    const legacyUpdated = updateSlideBlockAt(LEGACY_PRESET, 0, {
      ...(legacyCarouselToSlideBlocks(LEGACY_PRESET)[0] as Extract<SlideBlock, { type: 'REPO_HERO' }>),
      bigTitle: 'Cobra Pro',
    });
    assert.equal(legacyUpdated.slides, undefined);
    assert.equal(legacyUpdated.slide1?.bigTitle, 'Cobra Pro');
    assert.equal(LEGACY_PRESET.slide1?.bigTitle, 'Cobra');

    const diagramBlock = SAMPLE_VARIABLE_DECK_6_SLIDES.slides?.[4] as Extract<
      SlideBlock,
      { type: 'DIAGRAM' }
    >;
    const varUpdated = updateSlideBlockAt(SAMPLE_VARIABLE_DECK_6_SLIDES, 4, {
      ...diagramBlock,
      caption: 'Updated pipeline caption',
    });
    const updatedDiagram = varUpdated.slides?.[4];
    const originalDiagram = SAMPLE_VARIABLE_DECK_6_SLIDES.slides?.[4];
    assert.ok(updatedDiagram && updatedDiagram.type === 'DIAGRAM');
    assert.ok(originalDiagram && originalDiagram.type === 'DIAGRAM');
    assert.equal(updatedDiagram.caption, 'Updated pipeline caption');
    assert.notEqual(originalDiagram.caption, 'Updated pipeline caption');
  });

  it('accepts Jackson null optional fields and rejects invalid scalar fields or mixed invalid slides[]', () => {
    assert.equal(
      isValidSlideBlock({
        type: 'DIAGRAM',
        headline: 'Nullable Java record',
        nodes: [{ id: 'n1', label: 'API', sublabel: null, kind: null }],
        edges: [{ from: 'n1', to: 'n1', label: null }],
        caption: null,
        backgroundImage: null,
      }),
      true,
    );
    assert.equal(
      isValidSlideBlock({
        type: 'CODE_DIFF',
        headline: 'Diff',
        beforeCode: null,
        afterCode: 'ok',
        language: null,
      }),
      true,
    );
    assert.equal(isValidSlideBlock({ type: 'DIAGRAM', headline: {} }), false);
    assert.equal(isValidSlideBlock({ type: 'REPO_HERO', watchers: 'not-a-number' }), false);

    const mixed: CarouselData = {
      ...LEGACY_PRESET,
      slides: [
        { type: 'INVALID' } as unknown as SlideBlock,
        createDefaultSlideBlock('DIAGRAM'),
      ],
    };
    assert.equal(hasVariableSlides(mixed), false);
    assert.equal(resolveDeckSlides(mixed).length, 5);
  });
});
