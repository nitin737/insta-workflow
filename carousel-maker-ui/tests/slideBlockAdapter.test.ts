import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type { CarouselData, SlideBlock } from '../src/types/carousel.ts';
import {
  SAMPLE_VARIABLE_DECK_6_SLIDES,
  SLIDE_BLOCK_TYPES,
  appendSlideBlock,
  createDefaultSlideBlock,
  deleteSlideBlockAt,
  duplicateSlideBlockAt,
  hasVariableSlides,
  isDirectUploadSlideCountAllowed,
  isValidSlideBlock,
  isValidSlideBlockArray,
  legacyCarouselToSlideBlocks,
  moveSlideBlock,
  resolveDeckSlides,
  slideBlocksToLegacyCarousel,
  updateSlideBlockAt,
} from '../src/utils/slideBlockAdapter.ts';
import {
  exportCarouselAsPdf,
  exportCarouselAsZip,
} from '../src/utils/exportCarousel.ts';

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

describe('SlideBlock schema & legacy 5-slide adapter (E03-REQ-01, E03-REQ-02, REQ-11)', () => {
  it('supports all 10 SlideBlock.java types with valid starter defaults', () => {
    assert.deepEqual(SLIDE_BLOCK_TYPES, [
      'REPO_HERO',
      'PAIN_CURE',
      'CODE_DIFF',
      'DEEP_DIVE_GRID',
      'BENTO_GRID',
      'DIAGRAM',
      'QUICKSTART_CTA',
      'STEP_CODE',
      'VS_TABLE',
      'HOOK_STAT',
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

  it('enforces SlideBlock v2 bounds for STEP_CODE, VS_TABLE, and HOOK_STAT', () => {
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: 1, headline: 'Step 1' }), true);
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: 10, headline: 'Step 10' }), true);
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: 0 }), false);
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: 11 }), false);
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: 1.5 }), false);

    const row = { criterion: 'Speed', optionA: 'Fast', optionB: 'Faster', winner: 'B' };
    assert.equal(
      isValidSlideBlock({
        type: 'VS_TABLE',
        rows: [row],
      }),
      true,
    );
    assert.equal(
      isValidSlideBlock({
        type: 'VS_TABLE',
        rows: Array.from({ length: 6 }, () => ({ ...row, winner: 'TIE' })),
      }),
      true,
    );
    assert.equal(isValidSlideBlock({ type: 'VS_TABLE', rows: [] }), false);
    assert.equal(
      isValidSlideBlock({
        type: 'VS_TABLE',
        rows: Array.from({ length: 7 }, () => row),
      }),
      false,
    );
    assert.equal(
      isValidSlideBlock({
        type: 'VS_TABLE',
        rows: [{ criterion: 'X', optionA: '1', optionB: '2', winner: 'C' }],
      }),
      false,
    );

    assert.equal(
      isValidSlideBlock({ type: 'HOOK_STAT', variant: 'stat', value: 'x'.repeat(140) }),
      true,
    );
    assert.equal(
      isValidSlideBlock({ type: 'HOOK_STAT', variant: 'quote', value: 'Simple is better.' }),
      true,
    );
    assert.equal(
      isValidSlideBlock({ type: 'HOOK_STAT', variant: 'stat', value: 'x'.repeat(141) }),
      false,
    );
    assert.equal(
      isValidSlideBlock({ type: 'HOOK_STAT', variant: 'banner', value: '10x' }),
      false,
    );
    // Missing/null optional stepNumber and non-string scalar rejections
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', stepNumber: null, headline: 'Step' }), true);
    assert.equal(isValidSlideBlock({ type: 'STEP_CODE', code: 123 }), false);
    assert.equal(isValidSlideBlock({ type: 'VS_TABLE', optionALabel: 42, rows: [row] }), false);
    assert.equal(isValidSlideBlock({ type: 'HOOK_STAT', attribution: ['bad'] }), false);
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

describe('Story 3.2 — add, duplicate, guarded delete, reorder, and 6-slide export/upload guards (E03-REQ-06..08)', () => {
  it('appends any SlideBlock type, duplicates with unique copy id & deep clone, and guards deleting the last slide', () => {
    const added = appendSlideBlock(LEGACY_PRESET, 'DIAGRAM');
    assert.equal(added.data.slides?.length, 6);
    assert.equal(added.nextIndex, 5);
    assert.equal(added.data.slides?.[5]?.type, 'DIAGRAM');
    assert.equal(added.data.slide1, undefined);

    const dup = duplicateSlideBlockAt(added.data, 1);
    assert.equal(dup.data.slides?.length, 7);
    assert.equal(dup.nextIndex, 2);
    assert.equal(dup.data.slides?.[2]?.type, 'PAIN_CURE');
    assert.equal(typeof dup.data.slides?.[2]?.id, 'string');
    assert.ok((dup.data.slides?.[2]?.id?.length ?? 0) > 0);
    assert.notEqual(dup.data.slides?.[2]?.id, dup.data.slides?.[1]?.id);

    const dupWithFactory = duplicateSlideBlockAt(dup.data, 2, { idFactory: () => 'copy-id-1' });
    assert.equal(dupWithFactory.data.slides?.[3]?.id, 'copy-id-1');

    // Deep clone check: mutating nested features array on copy does not mutate source
    const srcSlide = dup.data.slides?.[1];
    const copySlide = dup.data.slides?.[2];
    assert.ok(srcSlide && srcSlide.type === 'PAIN_CURE');
    assert.ok(copySlide && copySlide.type === 'PAIN_CURE');
    copySlide.features?.push('Isolated mutation');
    assert.equal(srcSlide.features?.includes('Isolated mutation'), false);

    // Delete down to 1 slide, then verify final delete throws
    let state: CarouselData = dup.data;
    while ((state.slides?.length ?? 0) > 1) {
      state = deleteSlideBlockAt(state, 0).data;
    }
    assert.equal(state.slides?.length, 1);
    assert.throws(() => deleteSlideBlockAt(state, 0), /At least one slide/);
  });

  it('reorders slides cleanly in both directions and tracks moved slide index', () => {
    const movedLeft = moveSlideBlock(SAMPLE_VARIABLE_DECK_6_SLIDES, 3, 0);
    assert.equal(movedLeft.nextIndex, 0);
    assert.equal(movedLeft.data.slides?.[0]?.type, 'DEEP_DIVE_GRID');
    assert.equal(movedLeft.data.slides?.[1]?.type, 'REPO_HERO');

    const movedRight = moveSlideBlock(movedLeft.data, 0, 5);
    assert.equal(movedRight.nextIndex, 5);
    assert.equal(movedRight.data.slides?.[5]?.type, 'DEEP_DIVE_GRID');
  });

  it('exports exactly 6 slides for ZIP and PDF at 1080x1080 and 1080x1350, and caps direct upload at 10', async () => {
    const validPngDataUrl =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const fakeCanvas = {
      toBlob(cb: (blob: Blob | null) => void) {
        cb(new Blob([Buffer.from(validPngDataUrl.split(',')[1], 'base64')], { type: 'image/png' }));
      },
      toDataURL() {
        return validPngDataUrl;
      },
    } as unknown as HTMLCanvasElement;

    const zipCalls: Array<{ slideIndex: number; width: number; height: number }> = [];
    await exportCarouselAsZip({
      baseFileName: 'six_slide_deck',
      totalSlides: 6,
      width: 1080,
      height: 1080,
      captureSlide: async ({ slideIndex, width, height }) => {
        zipCalls.push({ slideIndex, width, height });
        return fakeCanvas;
      },
      downloadBlob: () => {},
    });
    assert.deepEqual(
      zipCalls.map((c) => c.slideIndex),
      [1, 2, 3, 4, 5, 6],
    );
    assert.equal(zipCalls.every((c) => c.width === 1080 && c.height === 1080), true);

    const pdfCalls: Array<{ slideIndex: number; width: number; height: number }> = [];
    await exportCarouselAsPdf({
      baseFileName: 'six_slide_deck',
      totalSlides: 6,
      width: 1080,
      height: 1350,
      captureSlide: async ({ slideIndex, width, height }) => {
        pdfCalls.push({ slideIndex, width, height });
        return fakeCanvas;
      },
      downloadBlob: () => {},
    });
    assert.deepEqual(
      pdfCalls.map((c) => c.slideIndex),
      [1, 2, 3, 4, 5, 6],
    );
    assert.equal(pdfCalls.every((c) => c.width === 1080 && c.height === 1350), true);

    assert.equal(isDirectUploadSlideCountAllowed(6), true);
    assert.equal(isDirectUploadSlideCountAllowed(10), true);
    assert.equal(isDirectUploadSlideCountAllowed(11), false);
    assert.equal(isDirectUploadSlideCountAllowed(0), false);
  });
});
