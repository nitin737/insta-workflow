import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';

import {
  SlideExportError,
  buildBundleFileName,
  buildCaptionText,
  buildSlideFileName,
  createPdfDocument,
  exportCarouselAsPdf,
  exportCarouselAsZip,
  formatHashtags,
  parseHashtagsInput,
  resolveExportBaseName,
} from '../src/utils/exportCarousel.ts';

// Minimal valid 1x1 transparent PNG bytes
const TINY_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  ),
);
const TINY_PNG_DATA_URL = `data:image/png;base64,${Buffer.from(TINY_PNG_BYTES).toString('base64')}`;
const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const FIXED_DATE = new Date(2026, 11, 25); // 25-12-2026

const createMockCanvas = (opts?: {
  failToBlob?: boolean;
  failToDataUrl?: boolean;
}): HTMLCanvasElement =>
  ({
    toBlob(callback: BlobCallback) {
      if (opts?.failToBlob) {
        callback(null);
        return;
      }
      callback(new Blob([TINY_PNG_BYTES], { type: 'image/png' }));
    },
    toDataURL() {
      if (opts?.failToDataUrl) {
        throw new Error('Tainted canvas');
      }
      return TINY_PNG_DATA_URL;
    },
  }) as unknown as HTMLCanvasElement;

describe('export filenames and caption formatting', () => {
  it('preserves single-slide PNG naming contract and sanitizes filenames', () => {
    assert.equal(buildSlideFileName('cobra', 1, FIXED_DATE), 'cobra_slide_1_25-12-2026.png');
    assert.equal(buildSlideFileName('My / Cool Repo', 5, FIXED_DATE), 'my_cool_repo_slide_5_25-12-2026.png');
    assert.equal(buildBundleFileName('cobra', 'zip', FIXED_DATE), 'cobra_25-12-2026.zip');
    assert.equal(buildBundleFileName('cobra', 'pdf', FIXED_DATE), 'cobra_25-12-2026.pdf');
    assert.equal(resolveExportBaseName('   ///   '), 'carousel');
    assert.equal(resolveExportBaseName(''), 'carousel');
  });

  it('parses and formats hashtags without storing leading # characters', () => {
    assert.deepEqual(parseHashtagsInput('#golang, #cli  dev_tools  ##open-source, '), [
      'golang',
      'cli',
      'dev_tools',
      'open-source',
    ]);
    assert.equal(formatHashtags(['golang', '#cli', '  ##ai ', '', '   ', 42]), '#golang #cli #ai');
    assert.equal(formatHashtags(undefined), '');
    assert.equal(formatHashtags(['#', '   ']), '');
  });

  it('builds caption.txt content cleanly across all non-empty combinations', () => {
    assert.equal(
      buildCaptionText('  Hook line\nSecond line  ', ['golang', '#cli']),
      'Hook line\nSecond line\n\n#golang #cli',
    );
    assert.equal(buildCaptionText('Only caption', []), 'Only caption');
    assert.equal(buildCaptionText('   ', ['go', 'opensource']), '#go #opensource');
    assert.equal(buildCaptionText('', []), '');
    assert.equal(buildCaptionText('   ', ['  ', '#']), '');
  });
});

describe('exportCarouselAsZip', () => {
  it('REQ-01: downloads one ZIP containing 5 PNGs and caption.txt when caption or hashtags exist', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];
    const capturedSizes: Array<{ slideIndex: number; width: number; height: number }> = [];

    await exportCarouselAsZip({
      baseFileName: 'spf13/cobra',
      caption: 'Build powerful Go CLIs fast.',
      hashtags: ['golang', '#cli'],
      date: FIXED_DATE,
      captureSlide: async (opts) => {
        capturedSizes.push(opts);
        return createMockCanvas();
      },
      downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
    });

    assert.equal(capturedSizes.length, 5);
    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].fileName, 'spf13_cobra_25-12-2026.zip');

    const zipBytes = await downloads[0].blob.arrayBuffer();
    const archive = await JSZip.loadAsync(zipBytes);
    const entryNames = Object.keys(archive.files).sort();

    assert.deepEqual(entryNames, [
      'caption.txt',
      'spf13_cobra_slide_1_25-12-2026.png',
      'spf13_cobra_slide_2_25-12-2026.png',
      'spf13_cobra_slide_3_25-12-2026.png',
      'spf13_cobra_slide_4_25-12-2026.png',
      'spf13_cobra_slide_5_25-12-2026.png',
    ]);

    const firstPng = await archive.file('spf13_cobra_slide_1_25-12-2026.png')!.async('uint8array');
    assert.deepEqual(firstPng.slice(0, PNG_SIGNATURE.length), PNG_SIGNATURE);

    const captionContent = await archive.file('caption.txt')!.async('string');
    assert.equal(captionContent, 'Build powerful Go CLIs fast.\n\n#golang #cli');
  });

  it('REQ-01 (no caption): omits caption.txt when caption and hashtags are empty', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    await exportCarouselAsZip({
      baseFileName: 'cobra',
      caption: '   ',
      hashtags: ['', '#'],
      date: FIXED_DATE,
      captureSlide: async () => createMockCanvas(),
      downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
    });

    assert.equal(downloads.length, 1);
    const archive = await JSZip.loadAsync(await downloads[0].blob.arrayBuffer());
    const entryNames = Object.keys(archive.files).sort();

    assert.equal(entryNames.includes('caption.txt'), false);
    assert.equal(entryNames.length, 5);
  });

  it('REQ-06: forwards exact 4:5 (1080x1350) dimensions to ZIP capture', async () => {
    const capturedSizes: Array<{ slideIndex: number; width: number; height: number }> = [];

    await exportCarouselAsZip({
      baseFileName: 'cobra',
      width: 1080,
      height: 1350,
      date: FIXED_DATE,
      captureSlide: async (opts) => {
        capturedSizes.push(opts);
        return createMockCanvas();
      },
      downloadBlob: () => {},
    });

    assert.deepEqual(
      capturedSizes,
      [1, 2, 3, 4, 5].map((slideIndex) => ({
        slideIndex,
        width: 1080,
        height: 1350,
        backgroundColor: '#0B0F19',
      })),
    );
  });

  it('REQ-03: aborts ZIP export on Slide 3 capture failure without downloading', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];
    const visitedSlides: number[] = [];

    await assert.rejects(
      () =>
        exportCarouselAsZip({
          baseFileName: 'cobra',
          caption: 'Should not download',
          hashtags: ['golang'],
          date: FIXED_DATE,
          captureSlide: async ({ slideIndex }) => {
            visitedSlides.push(slideIndex);
            if (slideIndex === 3) {
              throw new Error('CORS blocked image');
            }
            return createMockCanvas();
          },
          downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 3);
        assert.equal(err.message, 'Failed to export slide 3: CORS blocked image');
        return true;
      },
    );

    assert.deepEqual(visitedSlides, [1, 2, 3]);
    assert.equal(downloads.length, 0);
  });

  it('REQ-03: aborts ZIP export when PNG blob encoding fails on Slide 2', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    await assert.rejects(
      () =>
        exportCarouselAsZip({
          baseFileName: 'cobra',
          date: FIXED_DATE,
          captureSlide: async ({ slideIndex }) =>
            createMockCanvas({ failToBlob: slideIndex === 2 }),
          downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 2);
        assert.match(err.message, /slide 2/i);
        return true;
      },
    );

    assert.equal(downloads.length, 0);
  });
});

describe('createPdfDocument and exportCarouselAsPdf', () => {
  it('REQ-02: creates a 5-page PDF sized to square (1080x1080) and portrait (1080x1350) dimensions', async () => {
    const slides = Array.from({ length: 5 }, (_, idx) => ({
      slideIndex: idx + 1,
      imageData: TINY_PNG_DATA_URL,
    }));

    const squarePdf = await createPdfDocument({ slides, width: 1080, height: 1080 });
    assert.equal(squarePdf.getNumberOfPages(), 5);
    assert.equal(Math.round(squarePdf.internal.pageSize.getWidth()), 1080);
    assert.equal(Math.round(squarePdf.internal.pageSize.getHeight()), 1080);

    const portraitPdf = await createPdfDocument({ slides, width: 1080, height: 1350 });
    assert.equal(portraitPdf.getNumberOfPages(), 5);
    assert.equal(Math.round(portraitPdf.internal.pageSize.getWidth()), 1080);
    assert.equal(Math.round(portraitPdf.internal.pageSize.getHeight()), 1350);
  });

  it('REQ-02: downloads one valid PDF blob containing 5 pages', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    await exportCarouselAsPdf({
      baseFileName: 'cobra',
      date: FIXED_DATE,
      captureSlide: async () => createMockCanvas(),
      downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
    });

    assert.equal(downloads.length, 1);
    assert.equal(downloads[0].fileName, 'cobra_25-12-2026.pdf');

    const pdfBytes = await downloads[0].blob.text();
    assert.ok(pdfBytes.startsWith('%PDF-'));
    assert.equal((pdfBytes.match(/\/Type \/Page\b/g) ?? []).length, 5);
  });

  it('REQ-06: forwards exact 4:5 (1080x1350) dimensions to PDF capture and page sizing', async () => {
    const capturedSizes: Array<{ slideIndex: number; width: number; height: number }> = [];
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    await exportCarouselAsPdf({
      baseFileName: 'cobra',
      width: 1080,
      height: 1350,
      date: FIXED_DATE,
      captureSlide: async (opts) => {
        capturedSizes.push(opts);
        return createMockCanvas();
      },
      downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
    });

    assert.deepEqual(
      capturedSizes,
      [1, 2, 3, 4, 5].map((slideIndex) => ({
        slideIndex,
        width: 1080,
        height: 1350,
        backgroundColor: '#0B0F19',
      })),
    );
    assert.equal(downloads.length, 1);
    const pdfBytes = await downloads[0].blob.text();
    assert.ok(pdfBytes.startsWith('%PDF-'));
    assert.equal((pdfBytes.match(/\/Type \/Page\b/g) ?? []).length, 5);
    // jsPDF writes MediaBox in points (1080px * 0.75 = 810pt, 1350px * 0.75 = 1012.5pt)
    assert.equal((pdfBytes.match(/\/MediaBox \[0 0 810(?:\.0*)? 1012\.50*\]/g) ?? []).length, 5);
  });

  it('REQ-03: aborts PDF export on Slide 3 capture failure without downloading', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];
    const visitedSlides: number[] = [];

    await assert.rejects(
      () =>
        exportCarouselAsPdf({
          baseFileName: 'cobra',
          date: FIXED_DATE,
          captureSlide: async ({ slideIndex }) => {
            visitedSlides.push(slideIndex);
            if (slideIndex === 3) {
              throw new Error('Render timeout');
            }
            return createMockCanvas();
          },
          downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 3);
        assert.equal(err.message, 'Failed to export slide 3: Render timeout');
        return true;
      },
    );

    assert.deepEqual(visitedSlides, [1, 2, 3]);
    assert.equal(downloads.length, 0);
  });

  it('REQ-03: aborts PDF export when canvas.toDataURL throws on Slide 4', async () => {
    const downloads: Array<{ blob: Blob; fileName: string }> = [];

    await assert.rejects(
      () =>
        exportCarouselAsPdf({
          baseFileName: 'cobra',
          date: FIXED_DATE,
          captureSlide: async ({ slideIndex }) =>
            createMockCanvas({ failToDataUrl: slideIndex === 4 }),
          downloadBlob: (blob, fileName) => downloads.push({ blob, fileName }),
        }),
      (err: unknown) => {
        assert.ok(err instanceof SlideExportError);
        assert.equal(err.slideIndex, 4);
        assert.equal(err.message, 'Failed to export slide 4: Tainted canvas');
        return true;
      },
    );

    assert.equal(downloads.length, 0);
  });
});
