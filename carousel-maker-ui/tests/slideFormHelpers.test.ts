import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_EDITOR_MODE,
  addSlideListItem,
  getNumberFieldInput,
  getObjectList,
  getSlideObject,
  getStringField,
  getStringList,
  parseEditorMode,
  parseOptionalNumber,
  parseStrictCarouselObject,
  removeSlideListItem,
  updateSlideField,
  updateSlideObjectListItem,
  updateSlideStringListItem,
  validateSwitchToFormMode,
} from '../src/utils/slideFormHelpers.ts';
import type { CarouselData, Slide4Point, Slide5Cta, Slide5Resource } from '../src/types/carousel.ts';

describe('editor mode parsing and switch guard', () => {
  it('defaults to form mode and only accepts exact "json" for raw JSON mode', () => {
    assert.equal(DEFAULT_EDITOR_MODE, 'form');
    assert.equal(parseEditorMode('form'), 'form');
    assert.equal(parseEditorMode('json'), 'json');

    const rejected = [' json ', 'JSON', 'raw', '', null, undefined, 1];
    for (const value of rejected) {
      assert.equal(parseEditorMode(value), 'form', `expected form for ${String(value)}`);
    }
  });

  it('rejects non-object JSON roots strictly', () => {
    assert.deepEqual(parseStrictCarouselObject('{"topic":"cobra"}'), { topic: 'cobra' });
    for (const raw of ['[]', '"hello"', '42', 'true', 'null', '{bad']) {
      assert.throws(() => parseStrictCarouselObject(raw));
    }
  });

  it('blocks switching to Form mode when jsonError is active or jsonInput is malformed', () => {
    assert.deepEqual(validateSwitchToFormMode('', null), { allowed: true, error: null });
    assert.deepEqual(validateSwitchToFormMode('{"slide1":{"bigTitle":"Cobra"}}', null), {
      allowed: true,
      error: null,
    });

    const blockedByError = validateSwitchToFormMode('{"slide1":{}}', 'Unexpected token');
    assert.equal(blockedByError.allowed, false);
    assert.equal(blockedByError.error, 'Unexpected token');

    const blockedByMalformed = validateSwitchToFormMode('{broken', null);
    assert.equal(blockedByMalformed.allowed, false);
    assert.ok(blockedByMalformed.error);

    const blockedByArray = validateSwitchToFormMode('[1,2,3]', null);
    assert.equal(blockedByArray.allowed, false);
    assert.equal(blockedByArray.error, 'Root JSON value must be an object.');
  });
});

describe('field reading and optional number parsing', () => {
  it('parses optional numeric fields strictly without accepting whitespace-only or non-finite values', () => {
    assert.equal(parseOptionalNumber(''), undefined);
    assert.equal(parseOptionalNumber('   '), undefined);
    assert.equal(parseOptionalNumber('0'), 0);
    assert.equal(parseOptionalNumber('42'), 42);
    assert.equal(parseOptionalNumber('98.7'), 98.7);
    assert.equal(parseOptionalNumber('Infinity'), undefined);
    assert.equal(parseOptionalNumber('NaN'), undefined);
    assert.equal(parseOptionalNumber('12px'), undefined);
  });

  it('reads slide strings, numbers, and lists defensively when data contains unexpected shapes', () => {
    const weird = {
      slide1: 'not-an-object',
      slide2: {
        headline: 'Hello',
        watchers: 120,
        tags: ['go', 42, null],
        points: [{ title: 'A', desc: 'B' }, 'bad-entry'],
      },
    } as unknown as CarouselData;

    assert.deepEqual(getSlideObject(weird, 'slide1'), {});
    const slide2 = getSlideObject(weird, 'slide2');
    assert.equal(getStringField(slide2, 'headline'), 'Hello');
    assert.equal(getStringField(slide2, 'watchers'), '');
    assert.equal(getNumberFieldInput(slide2, 'watchers'), '120');
    assert.equal(getNumberFieldInput(slide2, 'headline'), '');
    assert.deepEqual(getStringList(slide2, 'tags'), ['go', '42', '']);
    assert.deepEqual(getObjectList<Slide4Point>(slide2, 'points'), [
      { title: 'A', desc: 'B' },
      {},
    ]);
  });
});

describe('immutable slide update helpers and unknown field preservation (REQ-08, REQ-09)', () => {
  it('updates scalar fields immutably and preserves unknown root, slide, and sibling fields', () => {
    const initial = {
      topic: 'cobra',
      caption: 'Keep me',
      hashtags: ['go'],
      customRootMeta: { source: 'gemini', version: 2 },
      slide1: {
        bigTitle: 'Cobra',
        watchers: 100,
        unknownSlide1Field: 'preserve-me',
      },
      slide5: {
        quickstart: 'go get example.com/pkg',
      },
    } as CarouselData & Record<string, unknown>;

    const updated = updateSlideField(initial, 'slide1', 'bigTitle', 'Cobra v2') as CarouselData &
      Record<string, unknown>;

    assert.notEqual(updated, initial);
    assert.equal(initial.slide1?.bigTitle, 'Cobra');
    assert.equal(updated.slide1?.bigTitle, 'Cobra v2');
    assert.deepEqual(updated.customRootMeta, { source: 'gemini', version: 2 });
    assert.equal((updated.slide1 as Record<string, unknown>).unknownSlide1Field, 'preserve-me');
    assert.equal(updated.slide5?.quickstart, 'go get example.com/pkg');

    const clearedWatchers = updateSlideField(updated, 'slide1', 'watchers', undefined);
    assert.equal('watchers' in (clearedWatchers.slide1 ?? {}), false);
    assert.equal(updated.slide1?.watchers, 100);
  });

  it('adds, edits, and removes string list items (tags, contributorAvatars, features) immutably', () => {
    let state: CarouselData = {
      slide1: {
        tags: ['go', 'cli'],
        contributorAvatars: ['https://example.com/a.png'],
      },
      slide2: {
        features: ['Fast'],
      },
    };

    state = addSlideListItem(state, 'slide1', 'tags', 'posix');
    assert.deepEqual(state.slide1?.tags, ['go', 'cli', 'posix']);

    state = updateSlideStringListItem(state, 'slide1', 'tags', 1, 'terminal');
    assert.deepEqual(state.slide1?.tags, ['go', 'terminal', 'posix']);

    state = removeSlideListItem(state, 'slide1', 'tags', 0);
    assert.deepEqual(state.slide1?.tags, ['terminal', 'posix']);

    state = addSlideListItem(state, 'slide1', 'contributorAvatars', 'https://example.com/b.png');
    assert.deepEqual(state.slide1?.contributorAvatars, [
      'https://example.com/a.png',
      'https://example.com/b.png',
    ]);

    state = updateSlideStringListItem(state, 'slide2', 'features', 0, 'Zero alloc');
    assert.deepEqual(state.slide2?.features, ['Zero alloc']);

    // Out-of-bounds operations leave data unchanged
    const unchanged = removeSlideListItem(state, 'slide1', 'tags', 99);
    assert.equal(unchanged, state);
  });

  it('adds, edits, and removes object list rows while preserving unknown row fields', () => {
    const initial = {
      slide4: {
        points: [{ title: 'Fast', desc: 'Low overhead', extraPointTag: 'perf' }],
      },
      slide5: {
        resources: [{ label: 'Docs', url: 'cobra.dev' }],
        ctas: [{ icon: '⭐', text: 'Star it' }],
      },
    } as unknown as CarouselData;

    const patched = updateSlideObjectListItem<'slide4', Slide4Point>(
      initial,
      'slide4',
      'points',
      0,
      { title: 'Ultra Fast' },
    );
    assert.deepEqual(patched.slide4?.points?.[0], {
      title: 'Ultra Fast',
      desc: 'Low overhead',
      extraPointTag: 'perf',
    });

    const withResource = addSlideListItem<'slide5', Slide5Resource>(
      patched,
      'slide5',
      'resources',
      { label: 'Repo', url: 'github.com/spf13/cobra' },
    );
    assert.equal(withResource.slide5?.resources?.length, 2);

    const withCta = updateSlideObjectListItem<'slide5', Slide5Cta>(
      withResource,
      'slide5',
      'ctas',
      0,
      { text: 'Star us on GitHub' },
    );
    assert.deepEqual(withCta.slide5?.ctas?.[0], { icon: '⭐', text: 'Star us on GitHub' });

    const removed = removeSlideListItem(withCta, 'slide5', 'resources', 0);
    assert.deepEqual(removed.slide5?.resources, [
      { label: 'Repo', url: 'github.com/spf13/cobra' },
    ]);
  });

  it('initializes slide structure cleanly when editing from null data', () => {
    const next = updateSlideField(null, 'slide5', 'quickstart', 'go get example.com/lib');
    assert.deepEqual(next, {
      slide5: { quickstart: 'go get example.com/lib' },
    });
  });

  it('round-trips arbitrary extra fields through JSON serialization with zero dropped keys', () => {
    const raw = JSON.stringify({
      topic: 'cobra',
      extraTop: { nested: [1, 2, 3] },
      slide1: {
        bigTitle: 'Cobra',
        extraS1: true,
        tags: ['go'],
      },
      slide3: {
        beforeCode: 'old()',
        afterCode: 'new()',
        extraS3: 'kept',
      },
    });

    const parsed = parseStrictCarouselObject(raw);
    const edited = updateSlideField(parsed, 'slide1', 'bigTitle', 'Cobra CLI');
    const serialized = JSON.stringify(edited, null, 2);
    const reparsed = parseStrictCarouselObject(serialized) as Record<string, unknown>;

    assert.deepEqual(reparsed.extraTop, { nested: [1, 2, 3] });
    assert.equal((reparsed.slide1 as Record<string, unknown>).extraS1, true);
    assert.equal((reparsed.slide1 as Record<string, unknown>).bigTitle, 'Cobra CLI');
    assert.equal((reparsed.slide3 as Record<string, unknown>).extraS3, 'kept');
  });
});
