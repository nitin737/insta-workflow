import { useCallback, useEffect, useState } from 'react';
import type { CarouselData } from '../types/carousel';
import {
  DEFAULT_BRAND_KIT_ID,
  getSafeLogoDataUrl,
  type BrandKit,
} from '../utils/brandKitStore';
import { hasVariableSlides, resolveDeckSlides } from '../utils/slideBlockAdapter';
import type { AspectRatio } from '../utils/slideHelpers';
import {
  createSsrPreview,
  InstaApiError,
  type SsrPreviewFormat,
  type SsrPreviewRequest,
  type SsrPreviewResponse,
} from '../services/instaApi';

interface SsrPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: CarouselData;
  topic: string;
  handle: string;
  aspectRatio: AspectRatio;
  activeSlideNumber: number;
  activeBrandKit: BrandKit;
}

export default function SsrPreviewModal({
  isOpen,
  onClose,
  data,
  topic,
  handle,
  aspectRatio,
  activeSlideNumber,
  activeBrandKit,
}: SsrPreviewModalProps) {
  const [format, setFormat] = useState<SsrPreviewFormat>('carousel');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<SsrPreviewResponse | null>(null);

  const runPreview = useCallback(
    async (selectedFormat: SsrPreviewFormat) => {
      setLoading(true);
      setError(null);
      try {
        const safeLogo = getSafeLogoDataUrl(activeBrandKit.logoDataUrl);
        const trimmedTopic = topic.trim().slice(0, 200);
        const isSingleFrame = selectedFormat === 'single' || selectedFormat === 'story';
        const resolvedAspectRatio: AspectRatio | undefined =
          selectedFormat === 'story'
            ? '9:16'
            : selectedFormat === 'single'
              ? aspectRatio === '9:16'
                ? '4:5'
                : aspectRatio
              : undefined;

        const request: SsrPreviewRequest = {
          ...(trimmedTopic ? { topic: trimmedTopic } : {}),
          format: selectedFormat,
          ...(resolvedAspectRatio ? { aspectRatio: resolvedAspectRatio } : {}),
          brandKitId: activeBrandKit.id,
          brandTokens: {
            name: activeBrandKit.name,
            handle: handle.trim() || activeBrandKit.handle,
            initials: activeBrandKit.initials.slice(0, 4),
            ...(safeLogo ? { logoDataUrl: safeLogo } : {}),
            accent: activeBrandKit.accent,
            secondaryAccent: activeBrandKit.secondaryAccent,
            bgHex: activeBrandKit.bgHex,
            surfaceHex: activeBrandKit.surfaceHex,
            bgStyle: activeBrandKit.bgStyle,
            fontPair: activeBrandKit.fontPair,
            ctaFooter: activeBrandKit.ctaFooter,
            isCustom: activeBrandKit.id !== DEFAULT_BRAND_KIT_ID,
          },
          ...(isSingleFrame ? { slideIndex: Math.max(0, activeSlideNumber - 1) } : {}),
        };

        if (hasVariableSlides(data)) {
          request.slides = resolveDeckSlides(data);
        } else {
          if (data.slide1) request.slide1 = data.slide1 as unknown as Record<string, unknown>;
          if (data.slide2) request.slide2 = data.slide2 as unknown as Record<string, unknown>;
          if (data.slide3) request.slide3 = data.slide3 as unknown as Record<string, unknown>;
          if (data.slide4) request.slide4 = data.slide4 as unknown as Record<string, unknown>;
          if (data.slide5) request.slide5 = data.slide5 as unknown as Record<string, unknown>;
        }

        const response = await createSsrPreview(request);
        setPreview(response);
      } catch (err: unknown) {
        setPreview(null);
        if (err instanceof InstaApiError) {
          setError(err.message);
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Unable to load SSR preview.');
        }
      } finally {
        setLoading(false);
      }
    },
    [activeBrandKit, activeSlideNumber, aspectRatio, data, handle, topic],
  );

  useEffect(() => {
    if (!isOpen) return;
    void runPreview(format);
  }, [format, isOpen, runPreview]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel ssr-preview-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ssr-preview-title"
        data-testid="ssr-preview-modal"
      >
        <div className="modal-header">
          <h2 id="ssr-preview-title">Actual SSR Render Preview</h2>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label="Close SSR preview"
          >
            Close
          </button>
        </div>

        <div className="ssr-preview-controls">
          <button
            type="button"
            className={`btn-toggle ${format === 'carousel' ? 'active' : ''}`}
            onClick={() => setFormat('carousel')}
            disabled={loading}
          >
            Carousel
          </button>
          <button
            type="button"
            className={`btn-toggle ${format === 'single' ? 'active' : ''}`}
            onClick={() => setFormat('single')}
            disabled={loading}
          >
            Single (Slide {activeSlideNumber})
          </button>
          <button
            type="button"
            className={`btn-toggle ${format === 'story' ? 'active' : ''}`}
            onClick={() => setFormat('story')}
            disabled={loading}
          >
            Story 9:16 (Slide {activeSlideNumber})
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void runPreview(format)}
            disabled={loading}
          >
            {loading ? 'Rendering…' : 'Refresh SSR'}
          </button>
          {preview && (
            <span className="ssr-preview-meta">
              {preview.slideCount} {preview.slideCount === 1 ? 'slide' : 'slides'} · {preview.format}
              {preview.aspectRatio ? ` · ${preview.aspectRatio}` : ''}
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="alert-banner" data-testid="ssr-preview-error">
            <span>{error}</span>
          </div>
        )}

        <div className="ssr-preview-frame-shell">
          {loading ? (
            <div className="ssr-preview-loading">Rendering HTML via insta-api SSR proxy…</div>
          ) : preview ? (
            <iframe
              sandbox=""
              srcDoc={preview.html}
              title="Actual SSR Render Preview"
              className="ssr-preview-iframe"
              data-testid="ssr-preview-iframe"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
