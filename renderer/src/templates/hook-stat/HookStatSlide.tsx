import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import type { BgStyle, ThemePreset } from '../../themes';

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
  const safeVariant =
    typeof variant === 'string' && variant.trim().toLowerCase() === 'quote' ? 'quote' : 'stat';
  const safeKicker = typeof kicker === 'string' ? kicker.trim() : '';
  const safeValue = typeof value === 'string' ? value : '';
  const safeHeadline = typeof headline === 'string' ? headline : '';
  const safeAttribution = typeof attribution === 'string' ? attribution.trim() : '';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText={safeVariant === 'quote' ? 'QUOTE' : 'KEY STAT'}
      badgeClass={safeVariant === 'quote' ? 'badge-ai' : 'badge-go'}
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className={`slide-content hook-stat-content hook-stat-content--${safeVariant}`}>
        {safeKicker && (
          <div className="hook-stat-kicker">{safeKicker}</div>
        )}

        {safeValue && (
          <div className={`hook-stat-value hook-stat-value--${safeVariant}`}>
            {safeVariant === 'quote' ? `“${safeValue}”` : safeValue}
          </div>
        )}

        <h2 className="hook-stat-headline">{safeHeadline}</h2>

        {safeAttribution && (
          <div className="hook-stat-attribution">— {safeAttribution}</div>
        )}
      </div>
    </SlideWrapper>
  );
}
