import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRAND_KIT_SCHEMA_VERSION,
  BrandKitStoreError,
  DEFAULT_BRAND_KIT,
  DEFAULT_BRAND_KIT_ID,
  MAX_BRAND_LOGO_DATA_URL_BYTES,
  MAX_CTA_FOOTER_LENGTH,
  buildBrandKitSlideCssVars,
  computeContrastRatio,
  createInMemoryBrandKitRepository,
  createIndexedDbBrandKitRepository,
  evaluateContrastAa,
  extractBrandKitTokens,
  getSafeLogoDataUrl,
  resolveActiveBrandKit,
  resolveSafeBackgroundHex,
  validateBrandKitRecord,
  validateLogoDataUrl,
} from '../src/utils/brandKitStore.ts';
import {
  captureSlidePngBlobs,
  exportCarouselAsPdf,
  exportCarouselAsZip,
} from '../src/utils/exportCarousel.ts';
import { probeInstaApiReachable } from '../src/hooks/useInstaApiStatus.ts';

describe('brandKitStore helpers & token contract (E02-REQ-01..03)', () => {
  it('validates logo data URLs strictly (allows png/jpeg/jpg/webp within UTF-8 512 KB, rejects gif/svg/urls/oversized)', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgo=';
    const validJpg = 'data:image/jpg;base64,/9j/4AAQSkZJRg==';
    const validWebp = 'data:image/webp;base64,UklGRg==';
    assert.equal(validateLogoDataUrl(validPng), validPng);
    assert.equal(validateLogoDataUrl(validJpg), validJpg);
    assert.equal(validateLogoDataUrl(validWebp), validWebp);
    assert.equal(validateLogoDataUrl(''), undefined);
    assert.equal(getSafeLogoDataUrl(validPng), validPng);
    assert.equal(getSafeLogoDataUrl('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), undefined);

    for (const bad of [
      'https://evil.example/logo.png',
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
      'data:image/png;base64,abc"><script>alert(1)</script>',
      `data:image/png;base64,${'A'.repeat(MAX_BRAND_LOGO_DATA_URL_BYTES)}`,
    ]) {
      assert.throws(
        () => validateLogoDataUrl(bad),
        (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
      );
    }
  });

  it('caps initials at 4 chars and includes initials and logoDataUrl in BrandKitTokens (REQ-05)', async () => {
    const validLogo = 'data:image/png;base64,iVBORw0KGgo=';
    const repo = createInMemoryBrandKitRepository({ idFactory: () => 'kit-4char' });
    const created = await repo.create({
      name: 'Four Char Lab',
      handle: '@fourchar',
      initials: 'abcdef',
      logoDataUrl: validLogo,
    });
    assert.equal(created.initials, 'ABCD');
    const tokens = extractBrandKitTokens(created);
    assert.equal(tokens.initials, 'ABCD');
    assert.equal(tokens.logoDataUrl, validLogo);

    const updated = await repo.update('kit-4char', { initials: 'wxyz99' });
    assert.equal(updated.initials, 'WXYZ');
  });

  it('falls back to built-in Go-AI Tech Neon when no kit matches or brandKitId is null', () => {
    assert.equal(resolveActiveBrandKit([], null).id, DEFAULT_BRAND_KIT_ID);
    assert.equal(resolveActiveBrandKit([], 'missing').bgHex, '#0B0F19');
    assert.equal(resolveActiveBrandKit([], DEFAULT_BRAND_KIT_ID).accent, '#00ADD8');
  });

  it('builds scoped rgba-based CSS variables (no color-mix) for html2canvas compatibility', () => {
    const tokens = extractBrandKitTokens({
      ...DEFAULT_BRAND_KIT,
      bgHex: '#0D0B18',
      surfaceHex: '#18142B',
      accent: '#8B5CF6',
      secondaryAccent: '#00ADD8',
      fontPair: 'editorial-mono',
    });

    assert.equal(tokens.bgHex, '#0D0B18');
    assert.equal(tokens.surfaceHex, '#18142B');
    const vars = buildBrandKitSlideCssVars(tokens);
    assert.equal(vars['--color-primary'], '#0D0B18');
    assert.equal(vars['--color-tertiary'], '#8B5CF6');
    assert.equal(vars['--brand-radial-primary'], 'rgba(139, 92, 246, 0.24)');
    assert.equal(vars['--brand-radial-secondary'], 'rgba(0, 173, 216, 0.22)');
    assert.equal(Object.values(vars).some((v) => v.includes('color-mix')), false);
    assert.equal(vars['--font-headings'].includes('Georgia'), true);
  });

  it('normalizes safe background hex strictly for exports', () => {
    assert.equal(resolveSafeBackgroundHex('#0d0b18'), '#0D0B18');
    assert.equal(resolveSafeBackgroundHex('url(bad)'), '#0B0F19');
    assert.equal(resolveSafeBackgroundHex('#abc'), '#0B0F19');
  });
});

describe('BrandKitRepository persistence & reload (E02-REQ-01, 09)', () => {
  it('creates, trims, updates, and reloads custom Brand Kits identically across instances', async () => {
    const backingStore = new Map<string, unknown>();
    const times = ['2026-12-26T10:00:00.000Z', '2026-12-26T11:00:00.000Z'];
    let t = 0;

    const repo = createInMemoryBrandKitRepository({
      backingStore,
      idFactory: () => 'kit-neural',
      nowFactory: () => times[t++] ?? '2026-12-26T12:00:00.000Z',
    });

    const created = await repo.create({
      name: '  Neural Lab  ',
      handle: '@neural.lab',
      accent: '#8b5cf6',
      secondaryAccent: '#22d3ee',
      bgHex: '#0d0b18',
      surfaceHex: '#18142b',
      bgStyle: 'grid',
      fontPair: 'system-mono',
      ctaFooter: 'Save → @neural.lab',
      isDefault: true,
    });

    assert.equal(created.version, BRAND_KIT_SCHEMA_VERSION);
    assert.equal(created.name, 'Neural Lab');
    assert.equal(created.initials, 'NL');
    assert.equal(created.accent, '#8B5CF6');
    assert.equal(created.bgHex, '#0D0B18');
    assert.equal(created.isDefault, true);

    const updated = await repo.update('kit-neural', {
      name: 'Neural Lab Pro',
      accent: '#34d399',
    });
    assert.equal(updated.name, 'Neural Lab Pro');
    assert.equal(updated.accent, '#34D399');
    assert.equal(updated.updatedAt, '2026-12-26T11:00:00.000Z');

    const reloadedRepo = createInMemoryBrandKitRepository({ backingStore });
    const list = await reloadedRepo.list();
    assert.equal(list.length, 1);
    assert.equal(list[0].name, 'Neural Lab Pro');
    assert.equal(resolveActiveBrandKit(list, null).id, 'kit-neural');
  });

  it('rejects invalid hex colors and malformed records cleanly', async () => {
    const repo = createInMemoryBrandKitRepository();
    await assert.rejects(
      () =>
        repo.create({
          name: 'Bad Colors',
          handle: '@bad',
          accent: 'not-a-hex',
        }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
    assert.throws(
      () => validateBrandKitRecord({ version: 1, id: '1', name: 'Bad' }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'CORRUPT',
    );
    assert.equal(
      validateBrandKitRecord({
        ...DEFAULT_BRAND_KIT,
        id: 'ok-1',
        logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      }).logoDataUrl,
      'data:image/png;base64,iVBORw0KGgo=',
    );
    assert.throws(
      () =>
        validateBrandKitRecord({
          ...DEFAULT_BRAND_KIT,
          id: 'bad-logo',
          logoDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
        }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'CORRUPT',
    );
    assert.throws(
      () =>
        validateBrandKitRecord({
          ...DEFAULT_BRAND_KIT,
          id: 'bad-js-logo',
          logoDataUrl: 'javascript:alert(1)',
        }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'CORRUPT',
    );
    assert.throws(
      () =>
        validateBrandKitRecord({
          ...DEFAULT_BRAND_KIT,
          id: 'bad-num-logo',
          logoDataUrl: 42,
        }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'CORRUPT',
    );
  });

  it('strips legacy GIF logoDataUrl on IndexedDB read without throwing CORRUPT while keeping write rejection', async () => {
    const legacyGif = 'data:IMAGE/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const record = validateBrandKitRecord({
      ...DEFAULT_BRAND_KIT,
      id: 'legacy-gif',
      logoDataUrl: legacyGif,
    });
    assert.equal(record.id, 'legacy-gif');
    assert.equal(record.logoDataUrl, undefined);

    const backingStore = new Map<string, unknown>([
      [
        'legacy-gif',
        {
          ...DEFAULT_BRAND_KIT,
          id: 'legacy-gif',
          name: 'Legacy GIF Kit',
          logoDataUrl: legacyGif,
        },
      ],
    ]);
    const repo = createInMemoryBrandKitRepository({ backingStore });
    const list = await repo.list();
    assert.equal(list.length, 1);
    assert.equal(list[0].logoDataUrl, undefined);
    await assert.rejects(
      () => repo.update('legacy-gif', { logoDataUrl: legacyGif }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
  });

  it('enforces MAX_CTA_FOOTER_LENGTH on writes while allowing legacy >80-char reads', async () => {
    const exact80 = 'A'.repeat(MAX_CTA_FOOTER_LENGTH);
    const over80 = 'B'.repeat(MAX_CTA_FOOTER_LENGTH + 1);
    const repo = createInMemoryBrandKitRepository({ idFactory: () => 'cta-kit' });

    const created = await repo.create({
      name: 'CTA Kit',
      handle: '@cta',
      ctaFooter: `  ${exact80}  `,
    });
    assert.equal(created.ctaFooter, exact80);

    await assert.rejects(
      () => repo.create({ name: 'Long CTA', handle: '@cta', ctaFooter: over80 }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
    await assert.rejects(
      () => repo.update('cta-kit', { ctaFooter: over80 }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );

    const legacy = validateBrandKitRecord({
      ...DEFAULT_BRAND_KIT,
      id: 'legacy-cta',
      ctaFooter: `  ${over80}  `,
    });
    assert.equal(legacy.ctaFooter, over80);
  });

  it('clears an existing logoDataUrl when update receives an empty string', async () => {
    const repo = createInMemoryBrandKitRepository({ idFactory: () => 'logo-kit' });
    const created = await repo.create({
      name: 'Logo Kit',
      handle: '@logo',
      logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    assert.equal(created.logoDataUrl, 'data:image/png;base64,iVBORw0KGgo=');

    const cleared = await repo.update('logo-kit', { logoDataUrl: '' });
    assert.equal(cleared.logoDataUrl, undefined);
    assert.equal((await repo.get('logo-kit'))?.logoDataUrl, undefined);
  });

  it('runs IndexedDB update atomically in one readwrite transaction and reports quota errors', async () => {
    const backing = new Map<string, unknown>();
    let txModes: string[] = [];
    let failNext: unknown = null;

    const mockFactory = {
      open() {
        const stores = new Set<string>();
        const req: Record<string, unknown> = { result: null, error: null };
        const db = {
          objectStoreNames: { contains: (n: string) => stores.has(n) },
          createObjectStore: (n: string) => {
            stores.add(n);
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
                  clear() {
                    ops.push(() => backing.clear());
                  },
                };
              },
            };
            queueMicrotask(() =>
              queueMicrotask(() => {
                if (aborted) return;
                if (mode === 'readwrite' && failNext) {
                  tx.error = failNext;
                  failNext = null;
                  (tx.onerror as (() => void) | null)?.();
                  return;
                }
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

    const repo = createIndexedDbBrandKitRepository({
      idbFactory: mockFactory,
      idFactory: () => 'idb-kit-1',
      nowFactory: () => '2026-12-26T10:00:00.000Z',
    });

    await repo.create({ name: 'IDB Kit', handle: '@idb', bgHex: '#0D0B18' });
    txModes = [];
    const updated = await repo.update('idb-kit-1', { accent: '#22D3EE' });
    assert.equal(updated.accent, '#22D3EE');
    assert.deepEqual(txModes, ['readwrite']);

    failNext = Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
    await assert.rejects(
      () => repo.update('idb-kit-1', { name: 'Fail Save' }),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'QUOTA',
    );
    assert.equal((await repo.get('idb-kit-1'))?.name, 'IDB Kit');
  });

  it('forwards Brand Kit bgHex through ZIP, PDF, and upload blob capture (E02-REQ-04)', async () => {
    const seenBackgrounds: string[] = [];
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

    const captureSlide = async ({ backgroundColor }: { backgroundColor: string }) => {
      seenBackgrounds.push(backgroundColor);
      return fakeCanvas;
    };

    await exportCarouselAsZip({
      baseFileName: 'brand_test',
      totalSlides: 2,
      backgroundColor: '#0d0b18',
      captureSlide,
      downloadBlob: () => {},
    });
    await exportCarouselAsPdf({
      baseFileName: 'brand_test',
      totalSlides: 2,
      backgroundColor: '#0d0b18',
      captureSlide,
      downloadBlob: () => {},
    });
    await captureSlidePngBlobs({
      baseFileName: 'brand_test',
      totalSlides: 2,
      backgroundColor: '#0d0b18',
      captureSlide,
    });

    assert.equal(seenBackgrounds.length, 6);
    assert.equal(seenBackgrounds.every((bg) => bg === '#0D0B18'), true);
  });
});

describe('BrandKit lifecycle: duplicate, guarded delete, contrast & offline resilience (E02-REQ-05..09)', () => {
  it('duplicates Go-AI Tech Neon and custom kits with (Copy), unique id, and isDefault: false without mutating source', async () => {
    const ids = ['copy-default', 'custom-1', 'copy-custom'];
    let i = 0;
    const repo = createInMemoryBrandKitRepository({
      idFactory: () => ids[i++] ?? `extra-${i}`,
      nowFactory: () => '2026-12-26T12:00:00.000Z',
    });

    const builtInCopy = await repo.duplicate(DEFAULT_BRAND_KIT_ID);
    assert.equal(builtInCopy.id, 'copy-default');
    assert.equal(builtInCopy.name, 'Go-AI Tech Neon (Copy)');
    assert.equal(builtInCopy.isDefault, false);
    assert.equal(builtInCopy.accent, DEFAULT_BRAND_KIT.accent);
    assert.equal(builtInCopy.bgHex, DEFAULT_BRAND_KIT.bgHex);

    const custom = await repo.create({
      name: 'Neural Lab',
      handle: '@neural.lab',
      accent: '#8B5CF6',
      bgHex: '#0D0B18',
      logoDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      isDefault: true,
    });
    const customCopy = await repo.duplicate(custom.id);
    assert.equal(customCopy.id, 'copy-custom');
    assert.equal(customCopy.name, 'Neural Lab (Copy)');
    assert.equal(customCopy.isDefault, false);
    assert.equal(customCopy.logoDataUrl, custom.logoDataUrl);
    assert.equal((await repo.get(custom.id))?.name, 'Neural Lab');
    assert.equal((await repo.get(custom.id))?.isDefault, true);
  });

  it('guards deleting the built-in kit and the last remaining saved kit, while allowing delete when >= 2 exist', async () => {
    const ids = ['kit-a', 'kit-b'];
    let i = 0;
    const backingStore = new Map<string, unknown>();
    const repo = createInMemoryBrandKitRepository({
      backingStore,
      idFactory: () => ids[i++] ?? `extra-${i}`,
    });

    await assert.rejects(
      () => repo.delete(DEFAULT_BRAND_KIT_ID),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );

    const a = await repo.create({ name: 'Kit A', handle: '@a' });
    await assert.rejects(
      () => repo.delete(a.id),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
    assert.equal((await repo.list()).length, 1);

    const b = await repo.create({ name: 'Kit B', handle: '@b' });
    await repo.delete(a.id);

    const reloaded = createInMemoryBrandKitRepository({ backingStore });
    const surviving = await reloaded.list();
    assert.equal(surviving.length, 1);
    assert.equal(surviving[0].id, b.id);

    await assert.rejects(
      () => reloaded.delete(b.id),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
    assert.equal((await reloaded.list()).length, 1);
  });

  it('runs IndexedDB duplicate and delete atomically in single readwrite transactions and rejects deleting final kit', async () => {
    const backing = new Map<string, unknown>();
    let txModes: string[] = [];
    let nextId = 0;
    const ids = ['idb-a', 'idb-a-copy'];

    const mockFactory = {
      open() {
        const stores = new Set<string>();
        const req: Record<string, unknown> = { result: null, error: null };
        const db = {
          objectStoreNames: { contains: (n: string) => stores.has(n) },
          createObjectStore: (n: string) => {
            stores.add(n);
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

    const repo = createIndexedDbBrandKitRepository({
      idbFactory: mockFactory,
      idFactory: () => ids[nextId++] ?? `idb-${nextId}`,
      nowFactory: () => '2026-12-26T12:00:00.000Z',
    });

    const a = await repo.create({ name: 'Alpha', handle: '@alpha', isDefault: true });
    txModes = [];
    const copy = await repo.duplicate(a.id);
    assert.deepEqual(txModes, ['readwrite']);
    assert.equal(copy.name, 'Alpha (Copy)');
    assert.equal(copy.isDefault, false);

    txModes = [];
    await repo.delete(copy.id);
    assert.deepEqual(txModes, ['readwrite']);
    assert.equal((await repo.list()).length, 1);

    await assert.rejects(
      () => repo.delete(a.id),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
    );
    assert.equal((await repo.list()).length, 1);
  });

  it('computes WCAG AA contrast ratios accurately for passing and failing pairs (E02-REQ-07)', () => {
    const low = evaluateContrastAa('#1E293B', '#0B0F19');
    assert.ok(low);
    assert.equal(low.passesAa, false);
    assert.ok(low.ratio < 4.5);
    assert.equal(low.label, 'Low (< 4.5:1)');

    const passing = evaluateContrastAa('#00ADD8', '#0B0F19');
    assert.ok(passing);
    assert.equal(passing.passesAa, true);
    assert.ok(passing.ratio >= 4.5);
    assert.equal(passing.label, 'AA ✓');

    assert.equal(computeContrastRatio('#FFFFFF', '#000000')?.toFixed(2), '21.00');
    assert.equal(evaluateContrastAa('#xyz', '#0B0F19'), null);
  });

  it('preserves prior saved kits when duplicate or delete hits a quota/write error (E02-REQ-08)', async () => {
    const backingStore = new Map<string, unknown>();
    const repoOk = createInMemoryBrandKitRepository({ backingStore, idFactory: (() => {
      const ids = ['k1', 'k2'];
      let i = 0;
      return () => ids[i++] ?? `k${i}`;
    })() });
    await repoOk.create({ name: 'One', handle: '@one' });
    await repoOk.create({ name: 'Two', handle: '@two' });

    const repoFail = createInMemoryBrandKitRepository({
      backingStore,
      throwOnWrite: Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' }),
    });

    await assert.rejects(
      () => repoFail.duplicate('k1'),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'QUOTA',
    );
    await assert.rejects(
      () => repoFail.delete('k1'),
      (err: unknown) => err instanceof BrandKitStoreError && err.code === 'QUOTA',
    );

    const intact = await repoOk.list();
    assert.equal(intact.length, 2);
  });

  it('handles probeInstaApiReachable pre-aborted signals, network failures, HTTP responses, and timeouts (INV-5)', async () => {
    let fetchCalled = false;
    const preAborted = new AbortController();
    preAborted.abort();
    const abortedResult = await probeInstaApiReachable({
      signal: preAborted.signal,
      fetchImpl: async () => {
        fetchCalled = true;
        return new Response('[]', { status: 200 });
      },
    });
    assert.equal(abortedResult, false);
    assert.equal(fetchCalled, false);

    assert.equal(
      await probeInstaApiReachable({
        baseUrl: 'http://example.invalid',
        fetchImpl: async () => {
          throw new TypeError('Failed to fetch');
        },
      }),
      false,
    );

    assert.equal(
      await probeInstaApiReachable({
        baseUrl: 'http://example.invalid',
        fetchImpl: async () => new Response('Not found', { status: 404 }),
      }),
      true,
    );

    assert.equal(
      await probeInstaApiReachable({
        baseUrl: 'http://example.invalid',
        timeoutMs: 25,
        fetchImpl: (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      }),
      false,
    );
  });
});
