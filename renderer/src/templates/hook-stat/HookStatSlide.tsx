import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import type { BgStyle, ThemePreset } from '../../themes';
import { resolveHookStatView } from './hookStatHelpers';

export interface HookStatSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  variant?: 'stat' | 'quote' | string;
  kicker?: string;
  value?: string;
  headline?: string;
  attribution?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
}

export default function HookStatSlide({
  slideNumber = 1,
  totalSlides = 6,
  variant = 'stat',
  kicker = '',
  value = '',
  headline = '',
  attribution = '',
  backgroundImage = '../assets/slide1-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
}: HookStatSlideProps) {
  const safeKicker = typeof kicker === 'string' ? kicker.trim() : '';
  const safeValue = typeof value === 'string' ? value : '';
  const safeAttribution = typeof attribution === 'string' ? attribution.trim() : '';
  const view = resolveHookStatView(variant, safeValue, headline);

  const backdrop = view.watermark ? (
    <div className="hook-stat-wm-frame" aria-hidden="true">
      <span
        className={`hook-stat-watermark${view.variant === 'quote' ? ' hook-stat-watermark--quote' : ''}`}
      >
        {view.watermark}
      </span>
    </div>
  ) : undefined;

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText={view.variant === 'quote' ? 'QUOTE' : 'KEY STAT'}
      badgeClass={view.variant === 'quote' ? 'badge-ai' : 'badge-go'}
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
      backdrop={backdrop}
    >
      <div className={`slide-content hook-stat-content hook-stat-content--${view.variant}`}>
        {safeKicker && (
          <div className="hook-stat-kicker">{safeKicker}</div>
        )}

        {view.variant === 'stat' && view.metricToken ? (
          <div className="hook-stat-hero-row">
            <div className={`hook-stat-value hook-stat-value--stat hook-stat-value--${view.valueTier}`}>
              {view.metricToken}
            </div>
            {view.wafflePercent !== null && (
              <div className="hook-stat-meter" aria-hidden="true">
                <div className="hook-stat-waffle">
                  {Array.from({ length: 10 }, (_, idx) => (
                    <span
                      key={idx}
                      className={`hook-stat-waffle-cell${idx < view.waffleLitBlocks ? ' is-lit' : ''}`}
                    />
                  ))}
                </div>
                <div className="hook-stat-meter-legend">
                  <strong>{view.waffleLitBlocks} / 10</strong>
                  <span>{view.wafflePercent}%</span>
                </div>
              </div>
            )}
          </div>
        ) : safeValue ? (
          <div className={`hook-stat-value hook-stat-value--${view.variant} hook-stat-value--${view.valueTier}`}>
            {view.variant === 'quote' ? `“${safeValue}”` : safeValue}
          </div>
        ) : null}

        {view.statement && (
          <h2 className="hook-stat-headline">{view.statement}</h2>
        )}

        {view.supportingLine && (
          <div className="hook-stat-sub-chip">
            <span className="hook-stat-sub-arrow" aria-hidden="true">→</span>
            <span>{view.supportingLine}</span>
          </div>
        )}

        {safeAttribution && (
          <div className="hook-stat-attribution">— {safeAttribution}</div>
        )}
      </div>
    </SlideWrapper>
  );
}
