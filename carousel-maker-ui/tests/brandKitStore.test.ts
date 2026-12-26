import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  BRAND_KIT_SCHEMA_VERSION,
  BrandKitStoreError,
  DEFAULT_BRAND_KIT,
  DEFAULT_BRAND_KIT_ID,
  MAX_BRAND_LOGO_DATA_URL_BYTES,
  buildBrandKitSlideCssVars,
  createInMemoryBrandKitRepository,
  createIndexedDbBrandKitRepository,
  extractBrandKitTokens,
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

describe('brandKitStore helpers & token contract (E02-REQ-01..03)', () => {
  it('validates logo data URLs strictly (allows safe raster images within cap, rejects svg/urls/oversized)', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(validateLogoDataUrl(validPng), validPng);
    assert.equal(validateLogoDataUrl(''), undefined);

    for (const bad of [
      'https://evil.example/logo.png',
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      `data:image/png;base64,${'A'.repeat(MAX_BRAND_LOGO_DATA_URL_BYTES)}`,
    ]) {
      assert.throws(
        () => validateLogoDataUrl(bad),
        (err: unknown) => err instanceof BrandKitStoreError && err.code === 'VALIDATION',
      );
    }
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
