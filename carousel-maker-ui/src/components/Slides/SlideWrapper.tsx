import { useEffect, useRef, useState, type ReactNode } from 'react';
import { hasElementOverflow } from '../../utils/slideHelpers';

interface SlideWrapperProps {
  slideNumber: number;
  isScalingActive: boolean;
  exportSingleSlide: (slideNumber: number) => void;
  backgroundImage: string;
  showHeader?: boolean;
  badgeText?: string;
  badgeClass?: string;
  handle?: string;
  footerAction?: string;
  totalSlides?: number;
  children?: ReactNode;
}

const SLIDE_SIZE = 1080;

export default function SlideWrapper({
  slideNumber,
  isScalingActive,
  exportSingleSlide,
  backgroundImage,
  showHeader = true,
  badgeText = '',
  badgeClass = 'badge-go',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  totalSlides = 5,
  children,
}: SlideWrapperProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const slideInnerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.38);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    if (!isScalingActive) return;

    const slot = slotRef.current;
    const target = slot?.parentElement ?? slot;
    if (!target) return;

    const updateScale = () => {
      const width = target.clientWidth;
      if (width > 0) {
        setScale(Math.min(1, width / SLIDE_SIZE));
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(target);
    return () => observer.disconnect();
  }, [isScalingActive]);

  useEffect(() => {
    const slideEl = slideInnerRef.current;
    if (!slideEl) return;

    const target = slideEl.querySelector<HTMLElement>('.slide-content, .github-hero-center') ?? slideEl;
    let cancelled = false;

    const measureOverflow = () => {
      if (cancelled) return;
      const overflowing = hasElementOverflow({
        scrollHeight: target.scrollHeight,
        clientHeight: target.clientHeight,
        scrollWidth: target.scrollWidth,
        clientWidth: target.clientWidth,
      });
      setIsOverflowing((prev) => (prev === overflowing ? prev : overflowing));
    };

    measureOverflow();
    const rafId = requestAnimationFrame(measureOverflow);
    const observer = new ResizeObserver(measureOverflow);
    observer.observe(target);
    if (target !== slideEl) {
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
  }, [children, isScalingActive]);

  const resolvedBackground =
    backgroundImage && !/^(https?:|data:|\/)/.test(backgroundImage)
      ? `/${backgroundImage.replace(/^(src\/assets\/|public\/)/, '')}`
      : backgroundImage;

  const effectiveScale = isScalingActive ? scale : 1;
  const frameSize = Math.round(SLIDE_SIZE * effectiveScale);

  return (
    <div className="slide-card-shell">
      <div
        ref={slotRef}
        className={`slide-scale-frame ${!isScalingActive ? 'actual-size' : ''}`}
        style={{ width: `${frameSize}px`, height: `${frameSize}px` }}
      >
        <div
          className={`slide-wrapper ${!isScalingActive ? 'actual-size' : ''}`}
          id={`slide-${slideNumber}-wrap`}
          style={isScalingActive ? { transform: `scale(${effectiveScale})` } : undefined}
        >
          <div
            ref={slideInnerRef}
            className="slide-inner"
            id={`slide-${slideNumber}`}
            style={resolvedBackground ? { backgroundImage: `url('${resolvedBackground}')` } : undefined}
          >
            {showHeader && (
              <div className="slide-header">
                <div className={`slide-badge ${badgeClass}`}>{badgeText}</div>
                <div className="footer-page">{slideNumber} / {totalSlides}</div>
              </div>
            )}

            {children}

            <div className="slide-footer">
              <div className="footer-handle">{handle}</div>
              <div className="footer-action">{footerAction}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="slide-toolbar" style={{ width: `${frameSize}px` }}>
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
