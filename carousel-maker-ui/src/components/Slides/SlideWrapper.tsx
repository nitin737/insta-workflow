import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  DEFAULT_ASPECT_RATIO,
  OVERFLOW_BLOCK_SELECTOR,
  OVERFLOW_ROOT_SELECTOR,
  getSlideDimensions,
  hasAnyElementOverflow,
  type AspectRatio,
} from '../../utils/slideHelpers';
import {
  DEFAULT_BRAND_KIT,
  buildBrandKitSlideCssVars,
  getSafeLogoDataUrl,
  type BrandKitTokens,
} from '../../utils/brandKitStore';

interface SlideWrapperProps {
  slideNumber: number;
  isScalingActive: boolean;
  aspectRatio?: AspectRatio;
  showSafeZone?: boolean;
  brandTokens?: BrandKitTokens;
  isCustomBrandKit?: boolean;
  exportSingleSlide: (slideNumber: number) => void;
  onOverflowChange?: (slideNumber: number, isOverflowing: boolean) => void;
  backgroundImage: string;
  showHeader?: boolean;
  badgeText?: string;
  badgeClass?: string;
  handle?: string;
  footerAction?: string;
  totalSlides?: number;
  backdrop?: ReactNode;
  children?: ReactNode;
}

export default function SlideWrapper({
  slideNumber,
  isScalingActive,
  aspectRatio = DEFAULT_ASPECT_RATIO,
  showSafeZone = false,
  brandTokens,
  isCustomBrandKit = false,
  exportSingleSlide,
  onOverflowChange,
  backgroundImage,
  showHeader = true,
  badgeText = '',
  badgeClass = 'badge-go',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  totalSlides = 5,
  backdrop,
  children,
}: SlideWrapperProps) {
  const { width: slideWidth, height: slideHeight } = getSlideDimensions(aspectRatio);
  const slotRef = useRef<HTMLDivElement>(null);
  const slideInnerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.38);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const onOverflowChangeRef = useRef(onOverflowChange);
  const lastReportedOverflowRef = useRef<boolean | null>(null);

  useEffect(() => {
    onOverflowChangeRef.current = onOverflowChange;
  }, [onOverflowChange]);

  useEffect(() => {
    lastReportedOverflowRef.current = null;
    return () => {
      if (lastReportedOverflowRef.current === true) {
        onOverflowChangeRef.current?.(slideNumber, false);
      }
      lastReportedOverflowRef.current = null;
    };
  }, [slideNumber]);

  useEffect(() => {
    if (!isScalingActive) return;

    const slot = slotRef.current;
    const target = slot?.parentElement ?? slot;
    if (!target) return;

    const updateScale = () => {
      const width = target.clientWidth;
      if (width > 0) {
        setScale(Math.min(1, width / slideWidth));
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(target);
    return () => observer.disconnect();
  }, [isScalingActive, slideWidth]);

  useEffect(() => {
    const slideEl = slideInnerRef.current;
    if (!slideEl) return;

    const rootTarget =
      slideEl.querySelector<HTMLElement>(OVERFLOW_ROOT_SELECTOR) ?? slideEl;
    const innerBlocks = Array.from(
      slideEl.querySelectorAll<HTMLElement>(OVERFLOW_BLOCK_SELECTOR),
    );
    const measuredTargets = [
      rootTarget,
      ...innerBlocks.filter((el) => el !== rootTarget),
    ];
    let cancelled = false;

    const measureOverflow = () => {
      if (cancelled) return;
      const overflowing = hasAnyElementOverflow(
        measuredTargets.map((el) => ({
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        })),
        2,
      );
      setIsOverflowing((prev) => (prev === overflowing ? prev : overflowing));
      if (lastReportedOverflowRef.current !== overflowing) {
        lastReportedOverflowRef.current = overflowing;
        onOverflowChangeRef.current?.(slideNumber, overflowing);
      }
    };

    measureOverflow();
    const rafId = requestAnimationFrame(measureOverflow);
    const observer = new ResizeObserver(measureOverflow);
    for (const el of measuredTargets) {
      observer.observe(el);
    }
    if (!measuredTargets.includes(slideEl)) {
      observer.observe(slideEl);
    }

    if (document.fonts?.ready) {
      void document.fonts.ready.then(measureOverflow);
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [children, isScalingActive, slideNumber, slideWidth, slideHeight]);

  const resolvedBackground =
    backgroundImage && !/^(https?:|data:|\/)/.test(backgroundImage)
      ? `/${backgroundImage.replace(/^(src\/assets\/|public\/)/, '')}`
      : backgroundImage;

  const effectiveScale = isScalingActive ? scale : 1;
  const frameWidth = Math.round(slideWidth * effectiveScale);
  const frameHeight = Math.round(slideHeight * effectiveScale);
  const frameStyle = {
    width: `${frameWidth}px`,
    height: `${frameHeight}px`,
    '--slide-width': `${slideWidth}px`,
    '--slide-height': `${slideHeight}px`,
  } as CSSProperties;

  const effectivePreset = brandTokens?.themePreset ?? 'obsidian-bento';
  const useBrandBackground = Boolean(brandTokens && (isCustomBrandKit || effectivePreset !== 'obsidian-bento'));
  const slideInnerStyle = {
    ...(resolvedBackground && !useBrandBackground ? { backgroundImage: `url('${resolvedBackground}')` } : {}),
    ...(brandTokens
      ? {
          backgroundColor: brandTokens.bgHex,
          ...buildBrandKitSlideCssVars(brandTokens),
        }
      : {}),
  } as CSSProperties;
  const bgStyleClass = useBrandBackground && brandTokens ? `slide-inner--bg-${brandTokens.bgStyle}` : '';
  const resolvedFooterAction =
    brandTokens?.ctaFooter && (brandTokens.ctaFooter !== DEFAULT_BRAND_KIT.ctaFooter || slideNumber < totalSlides)
      ? brandTokens.ctaFooter
      : footerAction;
  const resolvedHandle = handle || brandTokens?.handle || '@golang_verse';
  const safeLogoDataUrl = getSafeLogoDataUrl(brandTokens?.logoDataUrl);

  return (
    <div className="slide-card-shell">
      <div
        ref={slotRef}
        className={`slide-scale-frame ${!isScalingActive ? 'actual-size' : ''}`}
        data-aspect-ratio={aspectRatio}
        style={frameStyle}
      >
        <div
          className={`slide-wrapper ${!isScalingActive ? 'actual-size' : ''}`}
          id={`slide-${slideNumber}-wrap`}
          style={isScalingActive ? { transform: `scale(${effectiveScale})` } : undefined}
        >
          <div
            ref={slideInnerRef}
            className={`slide-inner ${bgStyleClass}`}
            id={`slide-${slideNumber}`}
            data-brand-bg={brandTokens?.bgHex}
            data-theme-preset={effectivePreset}
            style={slideInnerStyle}
          >
            {backdrop}
            {showHeader && (
              <div className="slide-header">
                <div className="slide-header-left">
                  {safeLogoDataUrl && (
                    <img
                      className="slide-header-logo"
                      src={safeLogoDataUrl}
                      alt=""
                    />
                  )}
                  <div className={`slide-badge ${badgeClass}`}>{badgeText}</div>
                </div>
                <div className="slide-header-right">
                  <div className="slide-progress-track" aria-hidden="true">
                    <div
                      className="slide-progress-fill"
                      style={{ width: `${Math.min(100, Math.max(10, Math.round((slideNumber / Math.max(1, totalSlides)) * 100)))}%` }}
                    />
                  </div>
                  <div className="footer-page">{slideNumber} / {totalSlides}</div>
                </div>
              </div>
            )}

            {children}

            <div className="slide-footer">
              <div className="footer-handle">{resolvedHandle}</div>
              <div className="footer-action">{resolvedFooterAction}</div>
            </div>
          </div>
        </div>
        {aspectRatio === '9:16' && showSafeZone && (
          <div
            className="story-safe-zone-overlay"
            data-export-exclude="true"
            data-testid={`story-safe-zone-${slideNumber}`}
            aria-hidden="true"
          >
            <div className="story-safe-zone-band story-safe-zone-band--top">
              <span className="story-safe-zone-label">Top 250px · Profile header</span>
            </div>
            <div className="story-safe-zone-band story-safe-zone-band--bottom">
              <span className="story-safe-zone-label">Bottom 250px · Reply bar</span>
            </div>
          </div>
        )}
      </div>

      <div className="slide-toolbar" style={{ width: `${frameWidth}px` }}>
        <div className="slide-toolbar-meta">
          <span className="slide-toolbar-label">Slide {slideNumber}</span>
          {isOverflowing && (
            <span className="slide-overflow-badge" role="status">
              Overflow — trim text
            </span>
          )}
        </div>
        <button
          type="button"
          className="slide-download-btn"
          onClick={() => exportSingleSlide(slideNumber)}
          title={`Download Slide ${slideNumber} as PNG`}
          aria-label={`Download Slide ${slideNumber} as PNG`}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          <span>Download PNG</span>
        </button>
      </div>
    </div>
  );
}
