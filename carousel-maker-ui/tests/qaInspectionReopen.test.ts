import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  getQaScoreLabel,
  getQaScoreTone,
  getSafePdfUrl,
} from '../src/utils/queueHelpers.ts';
import { createInMemoryDraftRepository } from '../src/utils/draftStore.ts';
import { DEFAULT_BRAND_KIT_ID } from '../src/utils/brandKitStore.ts';
import {
  CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY,
  CLASSIC_ACTIVE_DRAFT_STORAGE_KEY,
  CLASSIC_ASPECT_RATIO_STORAGE_KEY,
  CLASSIC_CUSTOM_FILENAME_STORAGE_KEY,
  CLASSIC_HANDLE_STORAGE_KEY,
  CLASSIC_HEADER_THEME_STORAGE_KEY,
  CLASSIC_JSON_INPUT_STORAGE_KEY,
  inspectJobCarouselJson,
  reopenJobInStudio,
  type StorageLike,
} from '../src/utils/reopenJobInStudio.ts';

const makeStorage = (initial: Record<string, string> = {}) => {
  const map = new Map<string, string>(Object.entries(initial));
  const storage: StorageLike = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { storage, map };
};

const LEGACY_CAROUSEL = {
  topic: 'spf13/cobra',
  slide1: {
    owner: 'spf13',
    repo: 'cobra',
    bigTitle: 'Build Go CLIs',
    stars: 39000,
  },
  slide2: {
    title: 'Why Cobra?',
    pain: 'Manual flag parsing',
    cure: 'Typed subcommands',
  },
};

const VARIABLE_CAROUSEL = {
  topic: 'riverqueue/river',
  slides: [
    {
      type: 'REPO_HERO',
      owner: 'riverqueue',
      repo: 'river',
      bigTitle: 'Fast Go Jobs',
    },
    {
      type: 'DIAGRAM',
      title: 'Enqueue Flow',
      nodes: [
        { id: 'app', label: 'App' },
        { id: 'pg', label: 'Postgres' },
      ],
      edges: [{ from: 'app', to: 'pg', label: 'TX' }],
    },
  ],
};

describe('Story 4.2 — QA score & safe PDF URL helpers (E04-REQ-04)', () => {
  it('classifies QA score thresholds accurately at boundaries', () => {
    assert.equal(getQaScoreTone(100), 'success');
    assert.equal(getQaScoreLabel(100), 'Pass');
    assert.equal(getQaScoreTone(80), 'success');
    assert.equal(getQaScoreLabel(80), 'Pass');

    assert.equal(getQaScoreTone(79), 'warning');
    assert.equal(getQaScoreLabel(79), 'Warn');
    assert.equal(getQaScoreTone(60), 'warning');
    assert.equal(getQaScoreLabel(60), 'Warn');

    assert.equal(getQaScoreTone(59), 'danger');
    assert.equal(getQaScoreLabel(59), 'Low');
    assert.equal(getQaScoreTone(0), 'danger');
    assert.equal(getQaScoreLabel(0), 'Low');
  });

  it('allows only http:// and https:// PDF URLs and trims surrounding whitespace', () => {
    assert.equal(
      getSafePdfUrl('https://res.cloudinary.com/demo/raw/upload/deck.pdf'),
      'https://res.cloudinary.com/demo/raw/upload/deck.pdf',
    );
    assert.equal(
      getSafePdfUrl('  http://localhost:8081/output/deck.pdf  '),
      'http://localhost:8081/output/deck.pdf',
    );
  });

  it('rejects javascript:, data:, vbscript:, file:, relative, blank, and malformed PDF URLs', () => {
    for (const unsafe of [
      null,
      undefined,
      '',
      '   ',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:application/pdf;base64,JVBERi0=',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '/output/deck.pdf',
      'https://',
      'not a url',
    ]) {
      assert.equal(getSafePdfUrl(unsafe), null, `expected null for ${String(unsafe)}`);
    }
  });
});

describe('Story 4.2 — inspectJobCarouselJson & reopenJobInStudio (E04-REQ-05, E04-REQ-06)', () => {
  it('classifies missing, malformed, schema-invalid, legacy, and variable carouselJson', () => {
    assert.equal(inspectJobCarouselJson(null).state, 'missing');
    assert.equal(inspectJobCarouselJson('').state, 'missing');
    assert.equal(inspectJobCarouselJson('   ').state, 'missing');

    assert.equal(inspectJobCarouselJson('{ broken').state, 'invalid');
    assert.equal(inspectJobCarouselJson('[]').state, 'invalid');
    assert.equal(inspectJobCarouselJson('123').state, 'invalid');
    assert.equal(inspectJobCarouselJson('"hello"').state, 'invalid');
    assert.equal(inspectJobCarouselJson('{}').state, 'invalid');
    assert.equal(inspectJobCarouselJson(JSON.stringify({ slides: [] })).state, 'invalid');
    assert.equal(
      inspectJobCarouselJson(JSON.stringify({ slides: [{ type: 'UNKNOWN' }] })).state,
      'invalid',
    );

    const legacy = inspectJobCarouselJson(JSON.stringify(LEGACY_CAROUSEL));
    assert.equal(legacy.state, 'valid');

    const variable = inspectJobCarouselJson(JSON.stringify(VARIABLE_CAROUSEL));
    assert.equal(variable.state, 'valid');
  });

  it('imports a valid legacy 5-slide job, updates active draft pointer & JSON, and navigates to /', async () => {
    const repository = createInMemoryDraftRepository({
      idFactory: () => 'draft-legacy-1',
      nowFactory: () => '2026-12-26T12:00:00.000Z',
    });
    const { storage, map } = makeStorage({
      [CLASSIC_ASPECT_RATIO_STORAGE_KEY]: '4:5',
      [CLASSIC_HANDLE_STORAGE_KEY]: '@my_go_page',
      [CLASSIC_HEADER_THEME_STORAGE_KEY]: 'neon',
      [CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY]: 'kit-custom-1',
      [CLASSIC_CUSTOM_FILENAME_STORAGE_KEY]: 'previous-unrelated-carousel',
    });
    const navigated: string[] = [];

    const result = await reopenJobInStudio(
      {
        jobId: 'job-legacy-1',
        topic: 'spf13/cobra',
        carouselJson: JSON.stringify(LEGACY_CAROUSEL),
      },
      {
        repository,
        storage,
        navigate: (path) => navigated.push(path),
      },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.draft.id, 'draft-legacy-1');
    assert.equal(result.draft.source, 'imported');
    assert.equal(result.draft.topic, 'spf13/cobra');
    assert.equal(result.draft.aspectRatio, '4:5');
    assert.equal(result.draft.handle, '@my_go_page');
    assert.equal(result.draft.headerTheme, 'neon');
    assert.equal(result.draft.brandKitId, 'kit-custom-1');
    assert.equal(result.draft.customFileName, undefined);
    assert.equal(map.get(CLASSIC_CUSTOM_FILENAME_STORAGE_KEY), '');
    assert.deepEqual(result.draft.data, LEGACY_CAROUSEL);

    assert.equal(map.get(CLASSIC_ACTIVE_DRAFT_STORAGE_KEY), 'draft-legacy-1');
    assert.deepEqual(JSON.parse(map.get(CLASSIC_JSON_INPUT_STORAGE_KEY) ?? ''), LEGACY_CAROUSEL);
    assert.deepEqual(navigated, ['/']);

    const persisted = await repository.get('draft-legacy-1');
    assert.ok(persisted);
    assert.equal(persisted.source, 'imported');
  });

  it('imports a valid variable slides[] job cleanly with source=imported', async () => {
    const repository = createInMemoryDraftRepository({
      idFactory: () => 'draft-var-1',
      nowFactory: () => '2026-12-26T12:05:00.000Z',
    });
    const { storage, map } = makeStorage();
    const navigated: string[] = [];

    const result = await reopenJobInStudio(
      {
        jobId: 'job-var-1',
        topic: 'riverqueue/river',
        carouselJson: JSON.stringify(VARIABLE_CAROUSEL),
      },
      {
        repository,
        storage,
        navigate: (path) => navigated.push(path),
      },
    );

    assert.equal(result.ok, true);
    if (!result.ok) return;

    assert.equal(result.draft.source, 'imported');
    assert.deepEqual(result.draft.data.slides, VARIABLE_CAROUSEL.slides);
    assert.equal(map.get(CLASSIC_ACTIVE_DRAFT_STORAGE_KEY), 'draft-var-1');
    assert.deepEqual(JSON.parse(map.get(CLASSIC_JSON_INPUT_STORAGE_KEY) ?? ''), VARIABLE_CAROUSEL);
    assert.deepEqual(navigated, ['/']);
  });

  it('guards missing and invalid carouselJson without creating drafts or overwriting active workspace', async () => {
    const repository = createInMemoryDraftRepository();
    const existingJson = JSON.stringify(LEGACY_CAROUSEL, null, 2);
    const { storage, map } = makeStorage({
      [CLASSIC_ACTIVE_DRAFT_STORAGE_KEY]: 'existing-draft-id',
      [CLASSIC_JSON_INPUT_STORAGE_KEY]: existingJson,
    });
    const navigated: string[] = [];

    const missingResult = await reopenJobInStudio(
      { jobId: 'job-missing', topic: 'Empty', carouselJson: null },
      { repository, storage, navigate: (path) => navigated.push(path) },
    );
    assert.equal(missingResult.ok, false);
    if (!missingResult.ok) {
      assert.equal(missingResult.code, 'MISSING_JSON');
    }

    const malformedResult = await reopenJobInStudio(
      { jobId: 'job-bad', topic: 'Broken', carouselJson: '{ broken' },
      { repository, storage, navigate: (path) => navigated.push(path) },
    );
    assert.equal(malformedResult.ok, false);
    if (!malformedResult.ok) {
      assert.equal(malformedResult.code, 'INVALID_JSON');
    }

    const emptySlidesResult = await reopenJobInStudio(
      { jobId: 'job-empty-slides', topic: 'Empty Slides', carouselJson: '{"slides":[]}' },
      { repository, storage, navigate: (path) => navigated.push(path) },
    );
    assert.equal(emptySlidesResult.ok, false);
    if (!emptySlidesResult.ok) {
      assert.equal(emptySlidesResult.code, 'INVALID_JSON');
    }

    assert.equal((await repository.list()).length, 0);
    assert.equal(map.get(CLASSIC_ACTIVE_DRAFT_STORAGE_KEY), 'existing-draft-id');
    assert.equal(map.get(CLASSIC_JSON_INPUT_STORAGE_KEY), existingJson);
    assert.deepEqual(navigated, []);
  });

  it('returns IMPORT_FAILED without mutating localStorage or navigating when IndexedDB write fails', async () => {
    const repository = createInMemoryDraftRepository({
      throwOnWrite: new Error('Disk full'),
    });
    const { storage, map } = makeStorage({
      [CLASSIC_ACTIVE_DRAFT_STORAGE_KEY]: 'keep-me',
      [CLASSIC_JSON_INPUT_STORAGE_KEY]: '{"slide1":{"bigTitle":"Keep"}}',
    });
    const navigated: string[] = [];

    const result = await reopenJobInStudio(
      {
        jobId: 'job-write-fail',
        topic: 'spf13/cobra',
        carouselJson: JSON.stringify(LEGACY_CAROUSEL),
      },
      { repository, storage, navigate: (path) => navigated.push(path) },
    );

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'IMPORT_FAILED');
    }
    assert.equal(map.get(CLASSIC_ACTIVE_DRAFT_STORAGE_KEY), 'keep-me');
    assert.equal(map.get(CLASSIC_JSON_INPUT_STORAGE_KEY), '{"slide1":{"bigTitle":"Keep"}}');
    assert.deepEqual(navigated, []);
  });

  it('returns IMPORT_FAILED and skips navigation when storage.setItem throws', async () => {
    const repository = createInMemoryDraftRepository({
      idFactory: () => 'draft-saved-1',
    });
    const throwingStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const navigated: string[] = [];

    const result = await reopenJobInStudio(
      {
        jobId: 'job-storage-fail',
        topic: 'spf13/cobra',
        carouselJson: JSON.stringify(LEGACY_CAROUSEL),
      },
      {
        repository,
        storage: throwingStorage,
        navigate: (path) => navigated.push(path),
      },
    );

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'IMPORT_FAILED');
      assert.match(result.error, /saved/i);
    }
    assert.deepEqual(navigated, []);
  });

  it('maps built-in DEFAULT_BRAND_KIT_ID to null and rolls back partial localStorage writes on failure', async () => {
    const repository = createInMemoryDraftRepository({
      idFactory: () => 'draft-rollback-1',
    });
    const map = new Map<string, string>([
      [CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY, DEFAULT_BRAND_KIT_ID],
      [CLASSIC_JSON_INPUT_STORAGE_KEY, '{"slide1":{"bigTitle":"Original"}}'],
      [CLASSIC_CUSTOM_FILENAME_STORAGE_KEY, 'orig-file'],
    ]);
    // activeDraftId is intentionally absent so rollback must removeItem it
    const partialFailStorage: StorageLike = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => {
        if (key === CLASSIC_CUSTOM_FILENAME_STORAGE_KEY) {
          throw new Error('QuotaExceededError');
        }
        map.set(key, value);
      },
      removeItem: (key) => {
        map.delete(key);
      },
    };
    const navigated: string[] = [];

    const result = await reopenJobInStudio(
      {
        jobId: 'job-partial-fail',
        topic: 'spf13/cobra',
        carouselJson: JSON.stringify(LEGACY_CAROUSEL),
      },
      {
        repository,
        storage: partialFailStorage,
        navigate: (path) => navigated.push(path),
      },
    );

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'IMPORT_FAILED');
    }
    assert.equal(map.get(CLASSIC_ACTIVE_DRAFT_STORAGE_KEY), undefined);
    assert.equal(map.get(CLASSIC_JSON_INPUT_STORAGE_KEY), '{"slide1":{"bigTitle":"Original"}}');
    assert.equal(map.get(CLASSIC_CUSTOM_FILENAME_STORAGE_KEY), 'orig-file');
    assert.deepEqual(navigated, []);

    const saved = await repository.get('draft-rollback-1');
    assert.ok(saved);
    assert.equal(saved.brandKitId, null);
  });
});
