export const DEFAULT_SLIDE_WIDTH = 1080;
export const DEFAULT_SLIDE_HEIGHT = 1080;
export const DEFAULT_SLIDE_BACKGROUND = '#0B0F19';
export const TOTAL_SLIDES = 5;
export const DEFAULT_JPEG_QUALITY = 0.9;
export const MAX_JPEG_EXPORT_BYTES = 8 * 1024 * 1024;
export const JPEG_OVER_LIMIT_MESSAGE =
  "JPEG exceeds Instagram's 8 MB limit. Export stopped; your canvas and drafts are intact.";

const HEX_BG_RE = /^#[0-9A-Fa-f]{6}$/;
const normalizeExportBg = (bg?: string): string =>
  typeof bg === 'string' && HEX_BG_RE.test(bg.trim()) ? bg.trim().toUpperCase() : DEFAULT_SLIDE_BACKGROUND;

export type ExportBundleFormat = 'zip' | 'pdf';

export class SlideExportError extends Error {
  readonly slideIndex: number;
  readonly cause?: unknown;

  constructor(slideIndex: number, message: string, cause?: unknown) {
    super(`Failed to export slide ${slideIndex}: ${message}`);
    this.name = 'SlideExportError';
    this.slideIndex = slideIndex;
    this.cause = cause;
  }
}

export const getFormattedDate = (date: Date = new Date()): string => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${year}-${month}-${day}`;
};

export const sanitizeFilePart = (value: string): string =>
  value.replace(/[/\\?%*:|"<>\s]+/g, '_').toLowerCase();

export const resolveExportBaseName = (baseFileName: string): string => {
  const sanitized = sanitizeFilePart((baseFileName || 'carousel').trim()).replace(/^_+|_+$/g, '');
  return sanitized || 'carousel';
};

export const buildSlideFileName = (
  baseFileName: string,
  slideIndex: number,
  date: Date = new Date(),
): string => `${resolveExportBaseName(baseFileName)}_slide_${slideIndex}_${getFormattedDate(date)}.png`;

export const buildSlideJpegFileName = (
  baseFileName: string,
  slideIndex: number,
  date: Date = new Date(),
): string => `${resolveExportBaseName(baseFileName)}_slide_${slideIndex}_${getFormattedDate(date)}.jpg`;

export const buildBundleFileName = (
  baseFileName: string,
  format: ExportBundleFormat,
  date: Date = new Date(),
): string => `${resolveExportBaseName(baseFileName)}_${getFormattedDate(date)}.${format}`;

export const formatHashtags = (hashtags: unknown): string => {
  if (!Array.isArray(hashtags)) return '';
  return hashtags
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter((tag) => tag.length > 0)
    .map((tag) => `#${tag}`)
    .join(' ');
};

export const parseHashtagsInput = (raw: string): string[] =>
  raw
    .split(/[\s,]+/)
    .map((tag) => tag.trim().replace(/^#+/, ''))
    .filter((tag) => tag.length > 0);

export const buildCaptionText = (caption: unknown, hashtags: unknown): string => {
  const safeCaption = typeof caption === 'string' ? caption.trim() : '';
  const safeHashtags = formatHashtags(hashtags);
  return [safeCaption, safeHashtags].filter(Boolean).join('\n\n');
};

export const formatSlideExportError = (slideIndex: number, err: unknown): SlideExportError => {
  if (err instanceof SlideExportError) {
    return err;
  }
  const message = err instanceof Error ? err.message : 'Unknown export error.';
  return new SlideExportError(slideIndex, message, err);
};

export interface CaptureSlideOptions {
  slideIndex: number;
  width?: number;
  height?: number;
  backgroundColor?: string;
}

export interface ExportSlideOptions extends CaptureSlideOptions {
  baseFileName: string;
  date?: Date;
}

export type CaptureSlideFn = (options: {
  slideIndex: number;
  width: number;
  height: number;
  backgroundColor: string;
}) => Promise<HTMLCanvasElement>;

export type DownloadBlobFn = (blob: Blob, fileName: string) => void;

export interface BuildZipArchiveParams {
  slides: ReadonlyArray<{ slideIndex: number; pngData: Uint8Array | Blob | ArrayBuffer }>;
  baseFileName: string;
  caption?: unknown;
  hashtags?: unknown;
  date?: Date;
}

export interface BuildPdfParams {
  slides: ReadonlyArray<{ slideIndex: number; imageData: string | Uint8Array }>;
  width?: number;
  height?: number;
}

export interface ExportBundleOptions {
  baseFileName: string;
  totalSlides?: number;
  width?: number;
  height?: number;
  backgroundColor?: string;
  date?: Date;
  captureSlide?: CaptureSlideFn;
  downloadBlob?: DownloadBlobFn;
}

export interface ExportZipBundleOptions extends ExportBundleOptions {
  caption?: unknown;
  hashtags?: unknown;
}

const triggerBlobDownload: DownloadBlobFn = (blob, fileName) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Canvas failed to encode PNG data.'));
      }
    }, 'image/png');
  });

const canvasToJpegBlob = (
  canvas: HTMLCanvasElement,
  quality: number = DEFAULT_JPEG_QUALITY,
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Canvas failed to encode JPEG data.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });

export const captureSlideElementCanvas = async ({
  slideIndex,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor,
}: CaptureSlideOptions): Promise<HTMLCanvasElement> => {
  const id = `slide-${slideIndex}`;
  const el = document.getElementById(id);
  if (!el) {
    throw new SlideExportError(slideIndex, `Slide element #${id} was not found.`);
  }
  const resolvedBackgroundColor = normalizeExportBg(backgroundColor);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }

    const { default: html2canvas } = await import('html2canvas');
    return await html2canvas(el, {
      scale: 1,
      useCORS: true,
      backgroundColor: resolvedBackgroundColor,
      width,
      height,
      onclone: (clonedDoc) => {
        // Always strip safe-zone guides and editor-only chrome from exports (MVP INV-2)
        clonedDoc
          .querySelectorAll('.story-safe-zone-overlay, [data-export-exclude="true"]')
          .forEach((node) => node.remove());

        const clonedEl = clonedDoc.getElementById(id);
        const clonedPreview = clonedEl?.closest('.preview-area') as HTMLElement | null;
        if (clonedPreview) {
          clonedPreview.style.display = 'flex';
        }
        const clonedWrap = clonedEl?.parentElement;
        const clonedFrame = clonedWrap?.parentElement as HTMLElement | null;
        const clonedSlot = clonedWrap?.closest('.slide-slot') as HTMLElement | null;
        if (clonedSlot) {
          clonedSlot.classList.remove('hidden-slide');
          clonedSlot.style.position = 'static';
          clonedSlot.style.visibility = 'visible';
        }
        if (clonedFrame?.classList.contains('slide-scale-frame')) {
          clonedFrame.style.width = `${width}px`;
          clonedFrame.style.height = `${height}px`;
          clonedFrame.style.setProperty('--slide-width', `${width}px`);
          clonedFrame.style.setProperty('--slide-height', `${height}px`);
        }
        if (clonedWrap) {
          clonedWrap.classList.add('actual-size');
          clonedWrap.style.transform = 'scale(1)';
          clonedWrap.style.width = `${width}px`;
          clonedWrap.style.height = `${height}px`;
        }
        if (clonedEl) {
          clonedEl.style.width = `${width}px`;
          clonedEl.style.height = `${height}px`;
        }
      },
    });
  } catch (err: unknown) {
    throw formatSlideExportError(slideIndex, err);
  }
};

const captureAllSlideCanvases = async (
  totalSlides: number,
  width: number,
  height: number,
  backgroundColor: string,
  captureSlide: CaptureSlideFn,
): Promise<Array<{ slideIndex: number; canvas: HTMLCanvasElement }>> => {
  const captured: Array<{ slideIndex: number; canvas: HTMLCanvasElement }> = [];
  const resolvedBackgroundColor = normalizeExportBg(backgroundColor);

  for (let slideIndex = 1; slideIndex <= totalSlides; slideIndex++) {
    try {
      const canvas = await captureSlide({
        slideIndex,
        width,
        height,
        backgroundColor: resolvedBackgroundColor,
      });
      captured.push({ slideIndex, canvas });
    } catch (err: unknown) {
      throw formatSlideExportError(slideIndex, err);
    }
  }

  return captured;
};

export const buildZipArchiveBlob = async ({
  slides,
  baseFileName,
  caption,
  hashtags,
  date = new Date(),
}: BuildZipArchiveParams): Promise<Blob> => {
  if (slides.length === 0) {
    throw new Error('No slides provided for ZIP export.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  for (const slide of slides) {
    const fileName = buildSlideFileName(baseFileName, slide.slideIndex, date);
    zip.file(fileName, slide.pngData);
  }

  const captionText = buildCaptionText(caption, hashtags);
  if (captionText) {
    zip.file('caption.txt', captionText);
  }

  return zip.generateAsync({ type: 'blob' });
};

export const createPdfDocument = async ({
  slides,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
}: BuildPdfParams) => {
  if (slides.length === 0) {
    throw new Error('No slides provided for PDF export.');
  }

  const { jsPDF } = await import('jspdf');
  const orientation = width > height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [width, height],
    hotfixes: ['px_scaling'],
    compress: true,
  });

  slides.forEach((slide, idx) => {
    if (idx > 0) {
      pdf.addPage([width, height], orientation);
    }
    pdf.addImage(slide.imageData, 'PNG', 0, 0, width, height, undefined, 'FAST');
  });

  return pdf;
};

export const buildPdfBlob = async (params: BuildPdfParams): Promise<Blob> => {
  const pdf = await createPdfDocument(params);
  return pdf.output('blob');
};

export const exportSlideElementAsPng = async ({
  slideIndex,
  baseFileName,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor,
  date = new Date(),
}: ExportSlideOptions): Promise<boolean> => {
  const el = document.getElementById(`slide-${slideIndex}`);
  if (!el) return false;

  const canvas = await captureSlideElementCanvas({
    slideIndex,
    width,
    height,
    backgroundColor,
  });
  let blob: Blob;
  try {
    blob = await canvasToPngBlob(canvas);
  } catch (err: unknown) {
    throw formatSlideExportError(slideIndex, err);
  }
  triggerBlobDownload(blob, buildSlideFileName(baseFileName, slideIndex, date));
  return true;
};

export interface CaptureSlideJpegOptions extends CaptureSlideOptions {
  quality?: number;
  maxBytes?: number;
  captureSlide?: CaptureSlideFn;
}

export interface ExportSlideJpegOptions extends CaptureSlideJpegOptions {
  baseFileName: string;
  date?: Date;
  downloadBlob?: DownloadBlobFn;
}

export const captureSlideJpegBlob = async ({
  slideIndex,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor = DEFAULT_SLIDE_BACKGROUND,
  quality = DEFAULT_JPEG_QUALITY,
  maxBytes = MAX_JPEG_EXPORT_BYTES,
  captureSlide = captureSlideElementCanvas,
}: CaptureSlideJpegOptions): Promise<Blob> => {
  const canvas = await captureSlide({
    slideIndex,
    width,
    height,
    backgroundColor: normalizeExportBg(backgroundColor),
  });
  let blob: Blob;
  try {
    blob = await canvasToJpegBlob(canvas, quality);
  } catch (err: unknown) {
    throw formatSlideExportError(slideIndex, err);
  }
  if (blob.size > maxBytes) {
    throw new Error(JPEG_OVER_LIMIT_MESSAGE);
  }
  return blob;
};

export const exportSlideElementAsJpeg = async ({
  slideIndex,
  baseFileName,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor = DEFAULT_SLIDE_BACKGROUND,
  quality = DEFAULT_JPEG_QUALITY,
  maxBytes = MAX_JPEG_EXPORT_BYTES,
  date = new Date(),
  captureSlide = captureSlideElementCanvas,
  downloadBlob = triggerBlobDownload,
}: ExportSlideJpegOptions): Promise<Blob> => {
  const blob = await captureSlideJpegBlob({
    slideIndex,
    width,
    height,
    backgroundColor,
    quality,
    maxBytes,
    captureSlide,
  });
  downloadBlob(blob, buildSlideJpegFileName(baseFileName, slideIndex, date));
  return blob;
};

export interface CapturedSlidePng {
  slideIndex: number;
  blob: Blob;
  fileName: string;
}

export interface CaptureSlidePngBlobsOptions {
  baseFileName: string;
  totalSlides?: number;
  width?: number;
  height?: number;
  backgroundColor?: string;
  date?: Date;
  captureSlide?: CaptureSlideFn;
}

export const captureSlidePngBlobs = async ({
  baseFileName,
  totalSlides = TOTAL_SLIDES,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor = DEFAULT_SLIDE_BACKGROUND,
  date = new Date(),
  captureSlide = captureSlideElementCanvas,
}: CaptureSlidePngBlobsOptions): Promise<CapturedSlidePng[]> => {
  const captured = await captureAllSlideCanvases(
    totalSlides,
    width,
    height,
    backgroundColor,
    captureSlide,
  );
  const slides: CapturedSlidePng[] = [];

  for (const item of captured) {
    try {
      const blob = await canvasToPngBlob(item.canvas);
      slides.push({
        slideIndex: item.slideIndex,
        blob,
        fileName: buildSlideFileName(baseFileName, item.slideIndex, date),
      });
    } catch (err: unknown) {
      throw formatSlideExportError(item.slideIndex, err);
    }
  }

  return slides;
};

export const exportCarouselAsZip = async ({
  baseFileName,
  caption,
  hashtags,
  totalSlides = TOTAL_SLIDES,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor = DEFAULT_SLIDE_BACKGROUND,
  date = new Date(),
  captureSlide = captureSlideElementCanvas,
  downloadBlob = triggerBlobDownload,
}: ExportZipBundleOptions): Promise<void> => {
  const captured = await captureAllSlideCanvases(
    totalSlides,
    width,
    height,
    backgroundColor,
    captureSlide,
  );
  const slides: Array<{ slideIndex: number; pngData: Blob }> = [];

  for (const item of captured) {
    try {
      const pngData = await canvasToPngBlob(item.canvas);
      slides.push({ slideIndex: item.slideIndex, pngData });
    } catch (err: unknown) {
      throw formatSlideExportError(item.slideIndex, err);
    }
  }

  const zipBlob = await buildZipArchiveBlob({
    slides,
    baseFileName,
    caption,
    hashtags,
    date,
  });

  downloadBlob(zipBlob, buildBundleFileName(baseFileName, 'zip', date));
};

export const exportCarouselAsPdf = async ({
  baseFileName,
  totalSlides = TOTAL_SLIDES,
  width = DEFAULT_SLIDE_WIDTH,
  height = DEFAULT_SLIDE_HEIGHT,
  backgroundColor = DEFAULT_SLIDE_BACKGROUND,
  date = new Date(),
  captureSlide = captureSlideElementCanvas,
  downloadBlob = triggerBlobDownload,
}: ExportBundleOptions): Promise<void> => {
  const captured = await captureAllSlideCanvases(
    totalSlides,
    width,
    height,
    backgroundColor,
    captureSlide,
  );
  const slides: Array<{ slideIndex: number; imageData: string }> = [];

  for (const item of captured) {
    try {
      const imageData = item.canvas.toDataURL('image/png');
      slides.push({ slideIndex: item.slideIndex, imageData });
    } catch (err: unknown) {
      throw formatSlideExportError(item.slideIndex, err);
    }
  }

  const pdfBlob = await buildPdfBlob({ slides, width, height });
  downloadBlob(pdfBlob, buildBundleFileName(baseFileName, 'pdf', date));
};
