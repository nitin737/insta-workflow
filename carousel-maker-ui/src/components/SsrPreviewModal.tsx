import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Group, Modal } from '@mantine/core';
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
  isAbortError,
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

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const runPreview = useCallback(
    async (selectedFormat: SsrPreviewFormat) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestId = ++requestIdRef.current;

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

        const response = await createSsrPreview(request, { signal: controller.signal });
        if (requestId !== requestIdRef.current || controller.signal.aborted) {
          return;
        }
        setPreview(response);
      } catch (err: unknown) {
        if (requestId !== requestIdRef.current || controller.signal.aborted || isAbortError(err)) {
          return;
        }
        setPreview(null);
        if (err instanceof InstaApiError) {
          setError(err.message);
        } else if (err instanceof Error) {
          setError(err.message);
        } else {
          setError('Unable to load SSR preview.');
        }
      } finally {
        if (requestId === requestIdRef.current) {
          abortControllerRef.current = null;
          setLoading(false);
        }
      }
    },
    [activeBrandKit, activeSlideNumber, aspectRatio, data, handle, topic],
  );

  useEffect(() => {
    if (!isOpen) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      requestIdRef.current += 1;
      setLoading(false);
      return;
    }
    void runPreview(format);
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      requestIdRef.current += 1;
    };
  }, [format, isOpen, runPreview]);

  return (
    <Modal
      opened={isOpen}
      onClose={onClose}
      centered
      size="xl"
      zIndex={1100}
      title="Actual SSR Render Preview"
      closeButtonProps={{ 'aria-label': 'Close SSR preview' }}
      classNames={{
        content: 'publish-modal ssr-preview-modal',
        header: 'publish-modal-header',
        title: 'publish-modal-title',
      }}
      data-testid="ssr-preview-modal"
    >

        <div className="ssr-preview-controls">
          <Group gap="xs" wrap="wrap">
            <Button
              size="xs"
              variant={format === 'carousel' ? 'filled' : 'default'}
              aria-pressed={format === 'carousel'}
              onClick={() => setFormat('carousel')}
              disabled={loading}
            >
              Carousel
            </Button>
            <Button
              size="xs"
              variant={format === 'single' ? 'filled' : 'default'}
              aria-pressed={format === 'single'}
              onClick={() => setFormat('single')}
              disabled={loading}
            >
              Single (Slide {activeSlideNumber})
            </Button>
            <Button
              size="xs"
              variant={format === 'story' ? 'filled' : 'default'}
              aria-pressed={format === 'story'}
              onClick={() => setFormat('story')}
              disabled={loading}
            >
              Story 9:16 (Slide {activeSlideNumber})
            </Button>
            <Button
              size="xs"
              variant="default"
              onClick={() => void runPreview(format)}
              disabled={loading}
            >
              {loading ? 'Rendering…' : 'Refresh SSR'}
            </Button>
          </Group>
          {preview && (
            <span className="ssr-preview-meta">
              {preview.slideCount} {preview.slideCount === 1 ? 'slide' : 'slides'} · {preview.format}
              {preview.aspectRatio ? ` · ${preview.aspectRatio}` : ''}
            </span>
          )}
        </div>

        {error && (
          <Alert color="red" variant="light" data-testid="ssr-preview-error">
            {error}
          </Alert>
        )}

        {(loading || preview) && (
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
        )}
    </Modal>
  );
}
