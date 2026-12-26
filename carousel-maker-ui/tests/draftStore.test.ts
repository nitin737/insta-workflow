import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DRAFT_HANDLE,
  DEFAULT_DRAFT_HEADER_THEME,
  DRAFT_SCHEMA_VERSION,
  DraftStoreError,
  computeDraftSignature,
  createInMemoryDraftRepository,
  createIndexedDbDraftRepository,
  deriveDefaultDraftName,
  filterDrafts,
  importCarouselDraft,
  mapDraftStorageError,
  normalizeDraftName,
  validateCarouselDraftRecord,
} from '../src/utils/draftStore.ts';
import type { CarouselData } from '../src/types/carousel.ts';

const sampleData = (overrides: Partial<CarouselData> = {}): CarouselData => ({
  topic: 'spf13/cobra',
  caption: 'Build clean CLIs in Go',
  hashtags: ['golang', 'cli'],
  slide1: {
    owner: 'spf13',
    repo: 'cobra',
    stars: '39k',
    bigTitle: 'Cobra',
    highlightedText: 'Go',
    description: 'CLI framework',
  },
  ...overrides,
});

describe('draftStore validation & signature helpers', () => {
  it('trims valid draft names and rejects empty or whitespace-only names', () => {
    assert.equal(normalizeDraftName('  Cobra Launch  '), 'Cobra Launch');
    for (const bad of ['', '   ', '\n\t', null, 42]) {
      assert.throws(
        () => normalizeDraftName(bad),
        (err: unknown) => err instanceof DraftStoreError && err.code === 'VALIDATION',
      );
    }
  });

  it('derives sensible default draft names from topic, owner/repo, bigTitle, or fallback', () => {
    assert.equal(deriveDefaultDraftName({ data: sampleData() }), 'spf13/cobra');
    assert.equal(
      deriveDefaultDraftName({ data: sampleData({ topic: undefined }) }),
      'spf13/cobra',
    );
    assert.equal(
      deriveDefaultDraftName({
        data: { slide1: { bigTitle: 'Async Patterns' } },
      }),
      'Async Patterns',
    );
    assert.equal(
      deriveDefaultDraftName({ data: {}, fallback: 'My Fallback' }),
      'My Fallback',
    );
  });

  it('detects workspace changes across content and metadata while ignoring key order', () => {
    const base = computeDraftSignature({
      data: { topic: 'a', slide1: { owner: 'o', repo: 'r' } },
      aspectRatio: '1:1',
      handle: '@dev',
      headerTheme: 'classic',
      customFileName: '',
    });

    const reorderedKeys = computeDraftSignature({
      handle: '@dev',
      headerTheme: 'classic',
      aspectRatio: '1:1',
      data: { slide1: { repo: 'r', owner: 'o' }, topic: 'a' },
      customFileName: '   ',
    });
    assert.equal(base, reorderedKeys);

    const changedRatio = computeDraftSignature({
      data: { topic: 'a', slide1: { owner: 'o', repo: 'r' } },
      aspectRatio: '4:5',
      handle: '@dev',
      headerTheme: 'classic',
      customFileName: '',
    });
    assert.notEqual(base, changedRatio);

    const changedHandle = computeDraftSignature({
      data: { topic: 'a', slide1: { owner: 'o', repo: 'r' } },
      aspectRatio: '1:1',
      handle: '@other',
      headerTheme: 'classic',
      customFileName: '',
    });
    assert.notEqual(base, changedHandle);
  });
});

describe('createInMemoryDraftRepository (E01-REQ-01, 02, 08, 09, 11, 12)', () => {
  it('saves named drafts with full schema including nullable brandKitId and slides pass-through', async () => {
    let seq = 0;
    const repo = createInMemoryDraftRepository({
      idFactory: () => `draft-${++seq}`,
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });

    const slides = [{ type: 'DIAGRAM', headline: 'Flow', nodes: [], edges: [] }];
    const saved = await repo.create({
      name: '  Cobra Launch  ',
      source: 'auto',
      pillar: 'Go Bites',
      tone: 'educational',
      aspectRatio: '4:5',
      handle: '@golang_verse',
      headerTheme: 'terminal',
      customFileName: 'cobra_v1',
      data: sampleData({ slides }),
    });

    assert.equal(saved.version, DRAFT_SCHEMA_VERSION);
    assert.equal(saved.id, 'draft-1');
    assert.equal(saved.name, 'Cobra Launch');
    assert.equal(saved.source, 'auto');
    assert.equal(saved.topic, 'spf13/cobra');
    assert.equal(saved.pillar, 'Go Bites');
    assert.equal(saved.tone, 'educational');
    assert.equal(saved.aspectRatio, '4:5');
    assert.equal(saved.customFileName, 'cobra_v1');
    assert.equal(saved.brandKitId, null);
    assert.deepEqual(saved.data.slides, slides);

    // Mutating returned object must not mutate persisted draft
    saved.name = 'MUTATED';
    saved.data.topic = 'MUTATED';
    const reloaded = await repo.get('draft-1');
    assert.equal(reloaded?.name, 'Cobra Launch');
    assert.equal(reloaded?.data.topic, 'spf13/cobra');
  });

  it('updates active draft in place preserving pillar/tone when saved from Classic Studio', async () => {
    const timestamps = [
      '2026-12-25T10:00:00.000Z',
      '2026-12-25T11:30:00.000Z',
    ];
    let tIdx = 0;
    let idSeq = 0;

    const repo = createInMemoryDraftRepository({
      idFactory: () => `draft-${++idSeq}`,
      nowFactory: () => timestamps[tIdx++] ?? '2026-12-25T12:00:00.000Z',
    });

    const created = await repo.create({
      name: 'Auto Cobra',
      source: 'auto',
      pillar: 'Go Bites',
      tone: 'deep-dive',
      aspectRatio: '1:1',
      handle: '@golang_verse',
      headerTheme: 'classic',
      data: sampleData(),
    });

    const updated = await repo.update(created.id, {
      data: sampleData({ caption: 'Updated from Classic Studio' }),
      aspectRatio: '4:5',
      handle: '@updated',
      headerTheme: 'cyber-glass',
      preserveTaxonomyIfOmitted: true,
    });

    assert.equal(updated.id, created.id);
    assert.equal(updated.updatedAt, '2026-12-25T11:30:00.000Z');
    assert.equal(updated.createdAt, '2026-12-25T10:00:00.000Z');
    assert.equal(updated.pillar, 'Go Bites');
    assert.equal(updated.tone, 'deep-dive');
    assert.equal(updated.aspectRatio, '4:5');
    assert.equal(updated.data.caption, 'Updated from Classic Studio');

    const forked = await repo.create({
      name: 'Auto Cobra Fork',
      source: 'classic',
      data: updated.data,
      aspectRatio: updated.aspectRatio,
    });
    assert.notEqual(forked.id, created.id);
    const list = await repo.list();
    assert.equal(list.length, 2);
  });

  it('persists identically across simulated reload (shared backing store) sorted by updatedAt desc', async () => {
    const backingStore = new Map<string, unknown>();
    let seq = 0;
    const times = ['2026-12-25T09:00:00.000Z', '2026-12-25T15:00:00.000Z'];
    let t = 0;

    const repoBeforeReload = createInMemoryDraftRepository({
      backingStore,
      idFactory: () => `id-${++seq}`,
      nowFactory: () => times[t++],
    });
    await repoBeforeReload.create({ name: 'Older', source: 'classic', data: sampleData() });
    await repoBeforeReload.create({ name: 'Newer', source: 'auto', data: sampleData({ topic: 'tokio-rs/tokio' }) });

    const repoAfterReload = createInMemoryDraftRepository({ backingStore });
    const list = await repoAfterReload.list();
    assert.equal(list.length, 2);
    assert.equal(list[0].name, 'Newer');
    assert.equal(list[1].name, 'Older');
  });

  it('surfaces corrupt records without wiping data until explicit clearAll()', async () => {
    const backingStore = new Map<string, unknown>([
      ['bad-record', { version: 99, id: 'bad-record', broken: true }],
    ]);
    const repo = createInMemoryDraftRepository({ backingStore });

    await assert.rejects(
      () => repo.list(),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'CORRUPT',
    );
    // Data must remain untouched until user explicitly resets
    assert.equal(backingStore.size, 1);

    await repo.clearAll();
    assert.equal(backingStore.size, 0);
    assert.deepEqual(await repo.list(), []);
  });

  it('aborts quota/write failures preserving prior drafts', async () => {
    const backingStore = new Map<string, unknown>();
    const healthyRepo = createInMemoryDraftRepository({
      backingStore,
      idFactory: () => 'keep-me',
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });
    await healthyRepo.create({ name: 'Safe Draft', source: 'classic', data: sampleData() });

    const quotaErr = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    const failingRepo = createInMemoryDraftRepository({
      backingStore,
      throwOnWrite: quotaErr,
    });

    await assert.rejects(
      () => failingRepo.create({ name: 'Too Big', source: 'classic', data: sampleData() }),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'QUOTA',
    );
    assert.equal(backingStore.size, 1);
    const remaining = await healthyRepo.list();
    assert.equal(remaining[0].name, 'Safe Draft');
  });

  it('supports importCarouselDraft (E04 contract) with defaults and slides preservation', async () => {
    const repo = createInMemoryDraftRepository({
      idFactory: () => 'imported-1',
      nowFactory: () => '2026-12-25T14:00:00.000Z',
    });

    const slides = [{ type: 'CODE_DIFF', headline: 'Clean', beforeCode: 'a', afterCode: 'b' }];
    const imported = await importCarouselDraft(repo, {
      data: sampleData({ topic: 'rs/tokio' }),
      pillar: 'Rust Systems',
      tone: 'punchy',
      slides,
    });

    assert.equal(imported.id, 'imported-1');
    assert.equal(imported.source, 'imported');
    assert.equal(imported.name, 'rs/tokio');
    assert.equal(imported.aspectRatio, '1:1');
    assert.equal(imported.handle, DEFAULT_DRAFT_HANDLE);
    assert.equal(imported.headerTheme, DEFAULT_DRAFT_HEADER_THEME);
    assert.equal(imported.brandKitId, null);
    assert.deepEqual(imported.data.slides, slides);

    await assert.rejects(
      () =>
        importCarouselDraft(repo, {
          data: [] as unknown as CarouselData,
        }),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'VALIDATION',
    );
  });

  it('rejects malformed stored records via validateCarouselDraftRecord and maps storage errors', () => {
    for (const bad of [
      null,
      'string',
      { version: 1 },
      {
        version: 1,
        id: '1',
        name: 'Test',
        source: 'unknown',
        aspectRatio: '1:1',
        handle: '@a',
        headerTheme: 'classic',
        brandKitId: null,
        data: {},
        createdAt: 'x',
        updatedAt: 'x',
      },
      {
        version: 1,
        id: '1',
        name: 'Test',
        source: 'classic',
        aspectRatio: '16:9',
        handle: '@a',
        headerTheme: 'classic',
        brandKitId: null,
        data: {},
        createdAt: 'x',
        updatedAt: 'x',
      },
    ]) {
      assert.throws(
        () => validateCarouselDraftRecord(bad),
        (err: unknown) => err instanceof DraftStoreError && err.code === 'CORRUPT',
      );
    }

    assert.equal(
      mapDraftStorageError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' }, 'write').code,
      'QUOTA',
    );
    assert.equal(
      mapDraftStorageError({ code: 22 }, 'write').code,
      'QUOTA',
    );
    assert.equal(
      mapDraftStorageError(new Error('disk full'), 'write').code,
      'WRITE_FAILED',
    );
    assert.equal(
      mapDraftStorageError({ name: 'SecurityError', message: 'blocked' }, 'open').code,
      'UNAVAILABLE',
    );
  });

  it('reports UNAVAILABLE cleanly when IndexedDB factory is missing', async () => {
    const repo = createIndexedDbDraftRepository({ idbFactory: null });
    await assert.rejects(
      () => repo.list(),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'UNAVAILABLE',
    );
  });

  it('treats empty/whitespace pillar and tone as omitted in computeDraftSignature', () => {
    const omitted = computeDraftSignature({
      data: sampleData(),
      aspectRatio: '1:1',
      handle: '@dev',
      headerTheme: 'classic',
    });
    const blank = computeDraftSignature({
      data: sampleData(),
      aspectRatio: '1:1',
      handle: '@dev',
      headerTheme: 'classic',
      pillar: '   ',
      tone: '',
    });
    assert.equal(omitted, blank);
  });

  it('updates draft topic when data.topic or slide1.owner/repo changes on update without explicit topic', async () => {
    const repo = createInMemoryDraftRepository({
      idFactory: () => 'topic-update-1',
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });
    await repo.create({
      name: 'Original',
      source: 'classic',
      data: sampleData({ topic: 'spf13/cobra' }),
    });
    const updated = await repo.update('topic-update-1', {
      data: sampleData({
        topic: 'charmbracelet/bubbletea',
        slide1: { owner: 'charmbracelet', repo: 'bubbletea' },
      }),
    });
    assert.equal(updated.topic, 'charmbracelet/bubbletea');

    const fallback = await repo.update('topic-update-1', {
      data: { slide2: { headline: 'No topic fields' } },
    });
    assert.equal(fallback.topic, 'charmbracelet/bubbletea');
  });

  it('runs IndexedDB update atomically in one readwrite transaction and clears cache on versionchange', async () => {
    const backing = new Map<string, unknown>();
    let openCount = 0;
    let updateTxModes: string[] = [];
    let lastDb: { onversionchange?: (() => void) | null; onclose?: (() => void) | null; close?: () => void } | null = null;
    let shouldFailNextWrite: unknown = null;

    const makeMockIdbFactory = () => {
      const storeNames = new Set<string>();
      return {
        open() {
          openCount += 1;
          const req: Record<string, unknown> = { result: null, error: null };
          const db = {
            objectStoreNames: { contains: (n: string) => storeNames.has(n) },
            createObjectStore: (n: string) => {
              storeNames.add(n);
            },
            onversionchange: null as (() => void) | null,
            onclose: null as (() => void) | null,
            close() {
              db.onclose?.();
            },
            transaction(_store: string, mode: string) {
              updateTxModes.push(mode);
              const pendingOps: Array<() => void> = [];
              let aborted = false;
              const tx: Record<string, unknown> = {
                error: null,
                oncomplete: null,
                onerror: null,
                onabort: null,
                abort() {
                  aborted = true;
                  queueMicrotask(() => {
                    (tx.onabort as (() => void) | null)?.();
                  });
                },
                objectStore() {
                  return {
                    getAll() {
                      const r: Record<string, unknown> = { result: null, error: null };
                      queueMicrotask(() => {
                        r.result = Array.from(backing.values());
                        (r.onsuccess as (() => void) | null)?.();
                      });
                      return r;
                    },
                    get(id: string) {
                      const r: Record<string, unknown> = { result: null, error: null };
                      queueMicrotask(() => {
                        r.result = backing.has(id) ? backing.get(id) : undefined;
                        (r.onsuccess as (() => void) | null)?.();
                      });
                      return r;
                    },
                    add(val: { id: string }) {
                      pendingOps.push(() => backing.set(val.id, val));
                    },
                    put(val: { id: string }) {
                      pendingOps.push(() => backing.set(val.id, val));
                    },
                    clear() {
                      pendingOps.push(() => backing.clear());
                    },
                  };
                },
              };
              const flush = () => {
                if (aborted) return;
                if (mode === 'readwrite' && shouldFailNextWrite) {
                  tx.error = shouldFailNextWrite;
                  shouldFailNextWrite = null;
                  (tx.onerror as (() => void) | null)?.();
                  return;
                }
                for (const op of pendingOps) op();
                (tx.oncomplete as (() => void) | null)?.();
              };
              queueMicrotask(() => queueMicrotask(flush));
              return tx;
            },
          };
          lastDb = db;
          req.result = db;
          queueMicrotask(() => {
            (req.onupgradeneeded as (() => void) | null)?.();
            (req.onsuccess as (() => void) | null)?.();
          });
          return req;
        },
      } as unknown as IDBFactory;
    };

    const repo = createIndexedDbDraftRepository({
      idbFactory: makeMockIdbFactory(),
      idFactory: () => 'idb-1',
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });

    await repo.create({ name: 'IDB Draft', source: 'classic', data: sampleData() });
    updateTxModes = [];
    const updated = await repo.update('idb-1', {
      data: sampleData({ topic: 'new/topic', caption: 'Updated' }),
    });
    assert.equal(updated.topic, 'new/topic');
    assert.deepEqual(updateTxModes, ['readwrite']);

    // Simulate quota error inside transaction: prior data must survive
    shouldFailNextWrite = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    await assert.rejects(
      () => repo.update('idb-1', { name: 'Will Fail' }),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'QUOTA',
    );
    assert.equal((await repo.get('idb-1'))?.name, 'IDB Draft');

    // Simulate versionchange closing connection -> next call reopens cleanly
    assert.equal(openCount, 1);
    lastDb?.onversionchange?.();
    await repo.list();
    assert.equal(openCount, 2);
  });
});

describe('Story 1.2 — search, sort, rename, duplicate, and delete (E01-REQ-04..07, 12)', () => {
  it('filters drafts case-insensitively across name, topic, pillar, and tone sorted newest-first (E01-REQ-07)', async () => {
    const times = [
      '2026-12-25T09:00:00.000Z',
      '2026-12-25T11:00:00.000Z',
      '2026-12-25T10:00:00.000Z',
    ];
    let t = 0;
    let id = 0;
    const repo = createInMemoryDraftRepository({
      idFactory: () => `d-${++id}`,
      nowFactory: () => times[t++],
    });

    await repo.create({
      name: 'Cobra CLI Guide',
      source: 'classic',
      topic: 'spf13/cobra',
      pillar: 'Go Bites',
      tone: 'educational',
      data: sampleData({ topic: 'spf13/cobra' }),
    });
    await repo.create({
      name: 'Tokio Runtime',
      source: 'auto',
      topic: 'tokio-rs/tokio',
      pillar: 'Rust Systems',
      tone: 'deep-dive',
      data: sampleData({ topic: 'tokio-rs/tokio' }),
    });
    await repo.create({
      name: 'Docker Slimming',
      source: 'auto',
      topic: 'slimtoolkit/slim',
      pillar: 'DevOps',
      tone: 'punchy',
      data: sampleData({ topic: 'slimtoolkit/slim' }),
    });

    const all = await repo.list();
    assert.deepEqual(
      filterDrafts(all, '').map((d) => d.name),
      ['Tokio Runtime', 'Docker Slimming', 'Cobra CLI Guide'],
    );
    assert.deepEqual(
      filterDrafts(all, 'RUST').map((d) => d.name),
      ['Tokio Runtime'],
    );
    assert.deepEqual(
      filterDrafts(all, 'punchy').map((d) => d.name),
      ['Docker Slimming'],
    );
    assert.deepEqual(
      filterDrafts(all, 'spf13').map((d) => d.name),
      ['Cobra CLI Guide'],
    );
    assert.deepEqual(filterDrafts(all, 'zzz-none'), []);
  });

  it('duplicates a draft with (Copy) suffix, cloned slides/brandKitId, and fresh timestamps leaving source untouched (E01-REQ-04)', async () => {
    const times = ['2026-12-25T10:00:00.000Z', '2026-12-25T14:00:00.000Z'];
    let t = 0;
    let id = 0;
    const backingStore = new Map<string, unknown>();
    const repo = createInMemoryDraftRepository({
      backingStore,
      idFactory: () => `dup-${++id}`,
      nowFactory: () => times[t++],
    });

    const slides = [{ type: 'DIAGRAM', headline: 'Original' }];
    const source = await repo.create({
      name: 'Cobra',
      source: 'auto',
      pillar: 'Go Bites',
      tone: 'educational',
      aspectRatio: '4:5',
      brandKitId: 'kit-1',
      data: sampleData({ slides }),
    });

    const copy = await repo.duplicate(source.id);
    assert.notEqual(copy.id, source.id);
    assert.equal(copy.name, 'Cobra (Copy)');
    assert.equal(copy.source, 'auto');
    assert.equal(copy.pillar, 'Go Bites');
    assert.equal(copy.tone, 'educational');
    assert.equal(copy.aspectRatio, '4:5');
    assert.equal(copy.brandKitId, 'kit-1');
    assert.deepEqual(copy.data.slides, slides);
    assert.equal(copy.createdAt, '2026-12-25T14:00:00.000Z');
    assert.equal(copy.updatedAt, '2026-12-25T14:00:00.000Z');

    // Source remains untouched across simulated reload
    const reloaded = createInMemoryDraftRepository({ backingStore });
    const list = await reloaded.list();
    assert.equal(list.length, 2);
    assert.equal(list[0].id, copy.id);
    assert.equal(list[1].name, 'Cobra');
    assert.equal(list[1].createdAt, '2026-12-25T10:00:00.000Z');

    await assert.rejects(
      () => repo.duplicate('missing-id'),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'NOT_FOUND',
    );
  });

  it('renames a draft trimmed, advances updatedAt to top, and rejects blank names (E01-REQ-05)', async () => {
    const times = [
      '2026-12-25T09:00:00.000Z',
      '2026-12-25T10:00:00.000Z',
      '2026-12-25T12:00:00.000Z',
    ];
    let t = 0;
    let id = 0;
    const repo = createInMemoryDraftRepository({
      idFactory: () => `r-${++id}`,
      nowFactory: () => times[t++],
    });

    const older = await repo.create({ name: 'Cobra', source: 'classic', data: sampleData() });
    await repo.create({ name: 'Other', source: 'classic', data: sampleData({ topic: 'other' }) });

    await assert.rejects(
      () => repo.update(older.id, { name: '   ' }),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'VALIDATION',
    );
    assert.equal((await repo.get(older.id))?.name, 'Cobra');

    const renamed = await repo.update(older.id, { name: '  Cobra CLI  ' });
    assert.equal(renamed.name, 'Cobra CLI');
    assert.equal(renamed.updatedAt, '2026-12-25T12:00:00.000Z');

    const list = await repo.list();
    assert.equal(list[0].id, older.id);
    assert.equal(list[0].name, 'Cobra CLI');
  });

  it('deletes only target draft and persists deletions across simulated reload (E01-REQ-06, E01-REQ-12)', async () => {
    const backingStore = new Map<string, unknown>();
    let id = 0;
    const repo = createInMemoryDraftRepository({
      backingStore,
      idFactory: () => `del-${++id}`,
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });

    const first = await repo.create({ name: 'First', source: 'classic', data: sampleData() });
    const second = await repo.create({ name: 'Second', source: 'auto', data: sampleData() });

    await repo.delete(first.id);
    await assert.rejects(
      () => repo.delete(first.id),
      (err: unknown) => err instanceof DraftStoreError && err.code === 'NOT_FOUND',
    );

    const reloaded = createInMemoryDraftRepository({ backingStore });
    const remaining = await reloaded.list();
    assert.deepEqual(
      remaining.map((d) => d.id),
      [second.id],
    );
  });

  it('runs IndexedDB duplicate and delete atomically inside single readwrite transactions', async () => {
    const backing = new Map<string, unknown>();
    let txModes: string[] = [];
    let seq = 0;

    const mockFactory = {
      open() {
        const storeNames = new Set<string>();
        const req: Record<string, unknown> = { result: null, error: null };
        const db = {
          objectStoreNames: { contains: (n: string) => storeNames.has(n) },
          createObjectStore: (n: string) => {
            storeNames.add(n);
          },
          onversionchange: null,
          onclose: null,
          close() {},
          transaction(_store: string, mode: string) {
            txModes.push(mode);
            const ops: Array<() => void> = [];
            let aborted = false;
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              abort() {
                aborted = true;
                queueMicrotask(() => (tx.onabort as (() => void) | null)?.());
              },
              objectStore() {
                return {
                  getAll() {
                    const r: Record<string, unknown> = { result: null, error: null };
                    queueMicrotask(() => {
                      r.result = Array.from(backing.values());
                      (r.onsuccess as (() => void) | null)?.();
                    });
                    return r;
                  },
                  get(id: string) {
                    const r: Record<string, unknown> = { result: null, error: null };
                    queueMicrotask(() => {
                      r.result = backing.has(id) ? backing.get(id) : undefined;
                      (r.onsuccess as (() => void) | null)?.();
                    });
                    return r;
                  },
                  add(val: { id: string }) {
                    ops.push(() => backing.set(val.id, val));
                  },
                  put(val: { id: string }) {
                    ops.push(() => backing.set(val.id, val));
                  },
                  delete(id: string) {
                    ops.push(() => backing.delete(id));
                  },
                  clear() {
                    ops.push(() => backing.clear());
                  },
                };
              },
            };
            queueMicrotask(() =>
              queueMicrotask(() => {
                if (aborted) return;
                for (const op of ops) op();
                (tx.oncomplete as (() => void) | null)?.();
              }),
            );
            return tx;
          },
        };
        req.result = db;
        queueMicrotask(() => {
          (req.onupgradeneeded as (() => void) | null)?.();
          (req.onsuccess as (() => void) | null)?.();
        });
        return req;
      },
    } as unknown as IDBFactory;

    const repo = createIndexedDbDraftRepository({
      idbFactory: mockFactory,
      idFactory: () => `idb-${++seq}`,
      nowFactory: () => '2026-12-25T10:00:00.000Z',
    });

    const created = await repo.create({ name: 'Alpha', source: 'classic', data: sampleData() });
    txModes = [];
    const copy = await repo.duplicate(created.id);
    assert.equal(copy.name, 'Alpha (Copy)');
    assert.deepEqual(txModes, ['readwrite']);

    txModes = [];
    await repo.delete(created.id);
    assert.deepEqual(txModes, ['readwrite']);
    assert.equal(await repo.get(created.id), null);
    assert.equal((await repo.get(copy.id))?.name, 'Alpha (Copy)');
  });
});
