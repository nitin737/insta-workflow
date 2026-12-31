import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MEDIA_FORMAT,
  STORY_SAFE_ZONE_PX,
  formatSlideDimensions,
  getSlideDimensions,
  parseAspectRatio,
  parseMediaFormat,
  resolveMediaFormatAspect,
} from '../src/utils/slideHelpers.ts';
import {
  DEFAULT_JPEG_QUALITY,
  JPEG_OVER_LIMIT_MESSAGE,
  MAX_JPEG_EXPORT_BYTES,
  buildSlideFileName,
  buildSlideJpegFileName,
  captureSlideJpegBlob,
  exportSlideElementAsJpeg,
} from '../src/utils/exportCarousel.ts';
import {
  InstaApiError,
  repurposeCarouselJob,
  submitCarouselJob,
  uploadCarouselSlides,
  validateCarouselJob,
} from '../src/services/instaApi.ts';
import {
  canRepurposeJob,
  extractRepurposeSlideTiles,
  formatShortSourceJobId,
  getFormatChipVariant,
} from '../src/utils/queueHelpers.ts';

const TINY_JPEG_BYTES = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const TINY_PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FIXED_DATE = new Date(2026, 11, 27); // 27-12-2026

const makeJobJson = (overrides: Record<string, unknown> = {}) => ({
  jobId: 'job-1111-2222-3333',
  status: 'COMPLETED',
  imageUrls: ['https://res.cloudinary.com/demo/frame.jpg'],
  pdfUrl: null,
  tenantId: 1,
  topic: 'Go Channels',
  caption: null,
  hashtags: null,
  carouselJson: null,
  qaScore: 95,
  qaNotes: 'ok',
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  mediaFormat: 'STORY',
  aspectRatio: '9:16',
  sourceJobId: 'source-aaaa-bbbb-cccc',
  ...overrides,
});

const createMockCanvas = (opts?: {
  bytes?: Uint8Array;
  sizeOverride?: number;
  failToBlob?: boolean;
  onToBlob?: (type?: string, quality?: number) => void;
}): HTMLCanvasElement =>
  ({
    toBlob(callback: BlobCallback, type?: string, quality?: number) {
      opts?.onToBlob?.(type, quality);
      if (opts?.failToBlob) {
        callback(null);
        return;
      }
      const payload =
        opts?.sizeOverride !== undefined
          ? new Uint8Array(opts.sizeOverride)
          : (opts?.bytes ?? TINY_JPEG_BYTES);
      callback(new Blob([payload], { type: type || 'image/jpeg' }));
    },
  }) as unknown as HTMLCanvasElement;

describe('E03-REQ-09: 9:16 aspect ratio, safe-zone constants, and JPEG export', () => {
  it('supports 9:16 (1080x1920) while keeping 1:1 default and safe-zone 250px', () => {
    assert.equal(STORY_SAFE_ZONE_PX, 250);
    assert.equal(parseAspectRatio('9:16'), '9:16');
    assert.equal(parseAspectRatio(' 9:16 '), '1:1');
    assert.deepEqual(getSlideDimensions('9:16'), { width: 1080, height: 1920 });
    assert.equal(formatSlideDimensions('9:16'), '1080×1920');

    assert.equal(DEFAULT_MEDIA_FORMAT, 'CAROUSEL');
    assert.equal(parseMediaFormat('STORY'), 'STORY');
    assert.equal(parseMediaFormat('SINGLE_IMAGE'), 'SINGLE_IMAGE');
    assert.equal(parseMediaFormat('REEL'), 'REEL');
    assert.equal(parseMediaFormat('VIDEO'), 'CAROUSEL');

    assert.equal(resolveMediaFormatAspect('STORY', '1:1'), '9:16');
    assert.equal(resolveMediaFormatAspect('SINGLE_IMAGE', '9:16'), '4:5');
    assert.equal(resolveMediaFormatAspect('SINGLE_IMAGE', '1:1'), '1:1');
    assert.equal(resolveMediaFormatAspect('CAROUSEL', '9:16'), '1:1');
  });

  it('exports single-frame JPEG at quality 0.9 with .jpg filename without changing PNG naming', async () => {
    assert.equal(DEFAULT_JPEG_QUALITY, 0.9);
    assert.equal(buildSlideFileName('cobra', 1, FIXED_DATE), 'cobra_slide_1_2026-12-27.png');
    assert.equal(buildSlideJpegFileName('cobra', 1, FIXED_DATE), 'cobra_slide_1_2026-12-27.jpg');

    let capturedMime: string | undefined;
    let capturedQuality: number | undefined;
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    const blob = await exportSlideElementAsJpeg({
      slideIndex: 1,
      baseFileName: 'Go / Story',
      width: 1080,
      height: 1920,
      date: FIXED_DATE,
      captureSlide: async () =>
        createMockCanvas({
          onToBlob: (type, quality) => {
            capturedMime = type;
            capturedQuality = quality;
          },
        }),
      downloadBlob: (b, fileName) => downloads.push({ blob: b, fileName }),
    });

    assert.equal(capturedMime, 'image/jpeg');
    assert.equal(capturedQuality, 0.9);
    assert.equal(blob.type, 'image/jpeg');
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].fileName, 'go_story_slide_1_2026-12-27.jpg');
  });

  it('blocks JPEG export cleanly when encoded blob exceeds 8 MB or toBlob fails', async () => {
    await assert.rejects(
      () =>
        captureSlideJpegBlob({
          slideIndex: 1,
          width: 1080,
          height: 1920,
          captureSlide: async () =>
            createMockCanvas({ sizeOverride: MAX_JPEG_EXPORT_BYTES + 1 }),
        }),
      new RegExp(JPEG_OVER_LIMIT_MESSAGE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
    );

    await assert.rejects(
      () =>
        captureSlideJpegBlob({
          slideIndex: 2,
          captureSlide: async () => createMockCanvas({ failToBlob: true }),
        }),
      /slide 2.*JPEG/i,
    );
  });
});

describe('E03-REQ-10: legacy payload omission and Story OQ-3 upload rules', () => {
  it('omits mediaFormat and aspectRatio on submitCarouselJob for legacy callers', async () => {
    let sentBody: Record<string, unknown> | null = null;
    await submitCarouselJob(
      { topic: 'spf13/cobra', pillar: 'Go Bites', tone: 'educational' },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (_url, init) => {
          sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(
            JSON.stringify(makeJobJson({ mediaFormat: 'CAROUSEL', aspectRatio: null, sourceJobId: null })),
            { status: 202, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.ok(sentBody);
    assert.equal('mediaFormat' in sentBody, false);
    assert.equal('aspectRatio' in sentBody, false);
  });

  it('uploadCarouselSlides omits caption/hashtags for STORY, enforces 1 JPEG <= 8 MB, and preserves legacy PNG flow', async () => {
    let storyForm: FormData | null = null;
    await uploadCarouselSlides(
      {
        files: [{ blob: new Blob([TINY_JPEG_BYTES], { type: 'image/jpeg' }), fileName: 'story.jpg' }],
        topic: 'Go Story',
        caption: 'Must be omitted for STORY',
        hashtags: '#golang #story',
        mediaFormat: 'STORY',
        aspectRatio: '9:16',
      },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (_url, init) => {
          storyForm = init?.body as FormData;
          return new Response(JSON.stringify(makeJobJson()), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      },
    );

    assert.ok(storyForm);
    assert.equal((storyForm as FormData).get('mediaFormat'), 'STORY');
    assert.equal((storyForm as FormData).get('aspectRatio'), '9:16');
    assert.equal((storyForm as FormData).get('caption'), null);
    assert.equal((storyForm as FormData).get('hashtags'), null);

    // Reject 2 JPEGs for STORY
    await assert.rejects(
      () =>
        uploadCarouselSlides({
          files: [
            { blob: new Blob([TINY_JPEG_BYTES], { type: 'image/jpeg' }) },
            { blob: new Blob([TINY_JPEG_BYTES], { type: 'image/jpeg' }) },
          ],
          topic: 'Bad Story',
          mediaFormat: 'STORY',
        }),
      /Exactly 1 JPEG/i,
    );

    // Reject PNG for SINGLE_IMAGE
    await assert.rejects(
      () =>
        uploadCarouselSlides({
          files: [{ blob: new Blob([TINY_PNG_BYTES], { type: 'image/png' }) }],
          topic: 'Bad Single',
          mediaFormat: 'SINGLE_IMAGE',
        }),
      /must be a JPEG/i,
    );

    // Reject > 8 MB JPEG
    await assert.rejects(
      () =>
        uploadCarouselSlides({
          files: [
            {
              blob: new Blob([new Uint8Array(MAX_JPEG_EXPORT_BYTES + 1)], {
                type: 'image/jpeg',
              }),
            },
          ],
          topic: 'Too Big',
          mediaFormat: 'SINGLE_IMAGE',
        }),
      /8 MB/,
    );

    // Legacy CAROUSEL upload without mediaFormat omits mediaFormat & aspectRatio
    let legacyForm: FormData | null = null;
    await uploadCarouselSlides(
      {
        files: [{ blob: new Blob([TINY_PNG_BYTES], { type: 'image/png' }), fileName: 'slide_1.png' }],
        topic: 'Legacy Carousel',
        caption: 'Kept',
      },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (_url, init) => {
          legacyForm = init?.body as FormData;
          return new Response(
            JSON.stringify(makeJobJson({ mediaFormat: 'CAROUSEL', aspectRatio: null, sourceJobId: null })),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );
    assert.ok(legacyForm);
    assert.equal((legacyForm as FormData).get('mediaFormat'), null);
    assert.equal((legacyForm as FormData).get('aspectRatio'), null);
    assert.equal((legacyForm as FormData).get('caption'), 'Kept');
  });
});

describe('E03-REQ-11: lineage, format badges, slide tiles, and repurpose API', () => {
  it('validates sourceJobId/aspectRatio, format chip variants, and repurpose eligibility', () => {
    const job = validateCarouselJob(makeJobJson());
    assert.equal(job.sourceJobId, 'source-aaaa-bbbb-cccc');
    assert.equal(job.aspectRatio, '9:16');
    assert.equal(job.mediaFormat, 'STORY');

    assert.equal(getFormatChipVariant('STORY'), 'story');
    assert.equal(getFormatChipVariant('SINGLE_IMAGE'), 'default');
    assert.equal(getFormatChipVariant('CAROUSEL'), 'default');
    assert.equal(formatShortSourceJobId('abcdef12-3456-7890'), '#abcdef12');

    assert.equal(canRepurposeJob({ status: 'COMPLETED', mediaFormat: 'CAROUSEL' }), true);
    assert.equal(canRepurposeJob({ status: 'APPROVED', mediaFormat: null }), true);
    assert.equal(canRepurposeJob({ status: 'PUBLISHED', mediaFormat: 'CAROUSEL' }), true);
    assert.equal(canRepurposeJob({ status: 'COMPLETED', mediaFormat: 'STORY' }), false);
    assert.equal(canRepurposeJob({ status: 'COMPLETED', mediaFormat: 'SINGLE_IMAGE' }), false);
    assert.equal(canRepurposeJob({ status: 'FAILED', mediaFormat: 'CAROUSEL' }), false);
    assert.equal(canRepurposeJob({ status: 'PUBLISH_FAILED', mediaFormat: 'CAROUSEL' }), false);
  });

  it('extracts slide tiles from legacy 5-slide and dynamic slides[] JSON payloads', () => {
    const legacyTiles = extractRepurposeSlideTiles(
      JSON.stringify({ slide1: {}, slide3: {}, slide5: {} }),
    );
    assert.deepEqual(
      legacyTiles.map((t) => [t.index, t.label, t.subtitle]),
      [
        [1, 'S1', 'REPO_HERO'],
        [2, 'S2', 'CODE_DIFF'],
        [3, 'S3', 'CTA'],
      ],
    );

    const dynamicTiles = extractRepurposeSlideTiles(
      JSON.stringify({
        slides: [{ type: 'PAIN_CURE' }, { type: 'DIAGRAM' }],
      }),
    );
    assert.deepEqual(
      dynamicTiles.map((t) => [t.index, t.label, t.subtitle]),
      [
        [1, 'S1', 'PAIN_CURE'],
        [2, 'S2', 'DIAGRAM'],
      ],
    );

    assert.deepEqual(extractRepurposeSlideTiles(null), []);
    assert.deepEqual(extractRepurposeSlideTiles('{bad json'), []);
  });

  it('calls POST /api/v1/carousels/{jobId}/repurpose and propagates HTTP errors cleanly', async () => {
    let calledUrl = '';
    let calledBody: Record<string, unknown> | null = null;
    const created = await repurposeCarouselJob(
      'source-aaaa-bbbb-cccc',
      {
        targetFormat: 'SINGLE_IMAGE',
        aspectRatio: '1:1',
        slideIndex: 2,
        instagramAccountId: 'acct-999',
      },
      {
        baseUrl: 'http://127.0.0.1:8081',
        fetchImpl: async (url, init) => {
          calledUrl = String(url);
          calledBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
          return new Response(
            JSON.stringify(makeJobJson({ mediaFormat: 'SINGLE_IMAGE', aspectRatio: '1:1' })),
            { status: 201, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.equal(
      calledUrl,
      'http://127.0.0.1:8081/api/v1/carousels/source-aaaa-bbbb-cccc/repurpose',
    );
    assert.deepEqual(calledBody, {
      targetFormat: 'SINGLE_IMAGE',
      aspectRatio: '1:1',
      slideIndex: 2,
      instagramAccountId: 'acct-999',
    });
    assert.equal(created.sourceJobId, 'source-aaaa-bbbb-cccc');
    assert.equal(created.mediaFormat, 'SINGLE_IMAGE');

    await assert.rejects(
      () =>
        repurposeCarouselJob(
          'missing-job',
          { targetFormat: 'STORY' },
          {
            baseUrl: 'http://127.0.0.1:8081',
            fetchImpl: async () =>
              new Response(JSON.stringify({ error: 'Job not found' }), {
                status: 404,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.status === 404,
    );
  });
});
