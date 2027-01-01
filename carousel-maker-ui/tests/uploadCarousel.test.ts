import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  uploadCarouselSlides,
} from '../src/services/instaApi.ts';
import {
  SlideExportError,
  captureSlidePngBlobs,
} from '../src/utils/exportCarousel.ts';

// Minimal valid 1x1 transparent PNG bytes
const TINY_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
);

const pngBlob = (bytes: Uint8Array = TINY_PNG_BYTES): Blob =>
  new Blob([bytes], { type: 'image/png' });

const createMockCanvas = (failToBlob = false): HTMLCanvasElement =>
  ({
    toBlob(callback: BlobCallback) {
      if (failToBlob) {
        callback(null);
        return;
      }
      callback(pngBlob());
    },
  }) as unknown as HTMLCanvasElement;

const makeCreatedJobResponse = (overrides: Record<string, unknown> = {}) => ({
  jobId: '8f01e1a2-5c4d-4e9b-9a0b-1234567890ab',
  status: 'COMPLETED',
  imageUrls: Array.from(
    { length: 5 },
    (_, i) => `https://res.cloudinary.com/demo/image/upload/studio_slide_${i + 1}.png`,
  ),
  pdfUrl: null,
  tenantId: 1,
  topic: 'spf13/cobra',
  caption: 'Build clean Go CLIs',
  hashtags: 'golang,cli',
  carouselJson: null,
  qaScore: null,
  qaNotes: null,
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  ...overrides,
});

describe('captureSlidePngBlobs', () => {
  it('captures 5 PNG blobs at exact 4:5 (1080x1350) dimensions with deterministic filenames', async () => {
    const calls: Array<{ slideIndex: number; width: number; height: number }> = [];
    const slides = await captureSlidePngBlobs({
      baseFileName: 'spf13/cobra',
      totalSlides: 5,
      width: 1080,
      height: 1350,
      date: new Date(2026, 11, 25),
      captureSlide: async (opts) => {
        calls.push(opts);
        return createMockCanvas(false);
      },
    });

    assert.equal(slides.length, 5);
    assert.deepEqual(
      calls.map((c) => [c.slideIndex, c.width, c.height]),
      [
        [1, 1080, 1350],
        [2, 1080, 1350],
        [3, 1080, 1350],
        [4, 1080, 1350],
        [5, 1080, 1350],
      ],
    );
    assert.equal(slides[0].fileName, 'spf13_cobra_slide_1_2026-12-25.png');
    assert.equal(slides[4].fileName, 'spf13_cobra_slide_5_2026-12-25.png');
    for (const slide of slides) {
      assert.equal(slide.blob.type, 'image/png');
      assert.ok(slide.blob.size > 0);
    }
  });

  it('aborts with SlideExportError identifying the failing slide number on capture failure', async () => {
    const attempted: number[] = [];
    await assert.rejects(
      () =>
        captureSlidePngBlobs({
          baseFileName: 'cobra',
          totalSlides: 5,
          width: 1080,
          height: 1080,
          captureSlide: async ({ slideIndex }) => {
            attempted.push(slideIndex);
            if (slideIndex === 3) {
              throw new Error('DOM element missing');
            }
            return createMockCanvas(false);
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 3);
        assert.match(err.message, /slide 3/i);
        assert.match(err.message, /DOM element missing/);
        return true;
      },
    );
    assert.deepEqual(attempted, [1, 2, 3]);
  });

  it('aborts with SlideExportError identifying the failing slide when toBlob returns null', async () => {
    await assert.rejects(
      () =>
        captureSlidePngBlobs({
          baseFileName: 'cobra',
          totalSlides: 5,
          width: 1080,
          height: 1080,
          captureSlide: async ({ slideIndex }) => createMockCanvas(slideIndex === 2),
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 2);
        assert.match(err.message, /slide 2/i);
        return true;
      },
    );
  });
});

describe('uploadCarouselSlides', () => {
  it('posts multipart FormData without manual Content-Type header and parses CarouselJob', async () => {
    let capturedUrl = '';
    let capturedInit: RequestInit | undefined;

    const files = Array.from({ length: 5 }, (_, i) => ({
      blob: pngBlob(),
      fileName: `cobra_slide_${i + 1}.png`,
    }));

    const result = await uploadCarouselSlides(
      {
        files,
        topic: '  spf13/cobra  ',
        pillar: '  Go CLI  ',
        tone: '  educational  ',
        caption: '  Build clean Go CLIs  ',
        hashtags: ' #golang #cli ',
        scheduledAt: '2026-12-28T09:30',
        approveImmediately: true,
      },
      {
        baseUrl: 'http://localhost:8081/',
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedInit = init;
          return new Response(
            JSON.stringify(
              makeCreatedJobResponse({
                status: 'APPROVED',
                scheduledAt: '2026-12-28T09:30:00',
              }),
            ),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.equal(capturedUrl, 'http://localhost:8081/api/v1/carousels/upload');
    assert.equal(capturedInit?.method, 'POST');
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers?.['Content-Type'], undefined);
    assert.ok(capturedInit?.body instanceof FormData);

    const form = capturedInit.body as FormData;
    assert.equal(form.getAll('files').length, 5);
    assert.equal(form.get('topic'), 'spf13/cobra');
    assert.equal(form.get('pillar'), 'Go CLI');
    assert.equal(form.get('tone'), 'educational');
    assert.equal(form.get('caption'), 'Build clean Go CLIs');
    assert.equal(form.get('hashtags'), '#golang #cli');
    assert.equal(form.get('scheduledAt'), new Date(2026, 11, 28, 9, 30, 0, 0).toISOString());
    assert.equal(form.get('approveImmediately'), 'true');

    assert.equal(result.status, 'APPROVED');
    assert.equal(result.imageUrls.length, 5);
    assert.equal(result.dryRun, true);
  });

  it('rejects invalid inputs before calling fetch', async () => {
    let fetchCalled = false;
    const guardFetch: typeof fetch = async () => {
      fetchCalled = true;
      throw new Error('fetch must not be called');
    };

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          { files: [{ blob: pngBlob() }], topic: '   ' },
          { fetchImpl: guardFetch },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          { files: [], topic: 'cobra' },
          { fetchImpl: guardFetch },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          {
            files: Array.from({ length: 11 }, () => ({ blob: pngBlob() })),
            topic: 'cobra',
          },
          { fetchImpl: guardFetch },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          {
            files: [{ blob: new Blob(['hello'], { type: 'image/jpeg' }) }],
            topic: 'cobra',
          },
          { fetchImpl: guardFetch },
        ),
      (err: unknown) =>
        err instanceof InstaApiError && err.code === 'VALIDATION' && /image\/jpeg/.test(err.message),
    );

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          {
            files: [{ blob: pngBlob() }],
            topic: 'cobra',
            scheduledAt: '2026-12-28 09:30',
          },
          { fetchImpl: guardFetch },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );

    assert.equal(fetchCalled, false);
  });

  it('surfaces HTTP 400 and 500 server error messages as InstaApiError', async () => {
    await assert.rejects(
      () =>
        uploadCarouselSlides(
          { files: [{ blob: pngBlob() }], topic: 'cobra' },
          {
            fetchImpl: async () =>
              new Response(JSON.stringify({ error: 'Slide 1 is not a valid PNG file.' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 400 &&
        /Slide 1 is not a valid PNG file\./.test(err.message),
    );

    await assert.rejects(
      () =>
        uploadCarouselSlides(
          { files: [{ blob: pngBlob() }], topic: 'cobra' },
          {
            fetchImpl: async () =>
              new Response(JSON.stringify({ error: 'Failed to upload slide 2: Cloudinary 503' }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 500 &&
        /Failed to upload slide 2/.test(err.message),
    );
  });
});
