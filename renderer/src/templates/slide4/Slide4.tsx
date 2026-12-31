import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import { TemplateArray } from '../../components/TemplateArray';
import type { BgStyle, ThemePreset } from '../../themes';

export interface Slide4Props {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  points?: any[];
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
  isTemplate?: boolean;
}

export default function Slide4({
  slideNumber = 4,
  totalSlides = 5,
  headline = "",
  points = [],
  backgroundImage = "../assets/other-slide-bg.jpg",
  handle = "@golang_verse",
  footerAction = "Swipe →",
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
  isTemplate = false,
}: Slide4Props) {
  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="INTEGRATION"
      badgeClass="badge-go"
      handle={isTemplate ? "@[[${carousel.slide1.owner}]]" : handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="slide-content">
        <div className="accent-line"></div>
        <h2 className="slide-subtitle">
          {isTemplate ? "[[${slide.headline}]]" : headline}
        </h2>

        <div className="bento-grid">
          <TemplateArray name="points" items={points} isTemplate={isTemplate}>
            {(pt, i) => {
              const isFeatured = i === 0 && points.length >= 3;
              const isTrailingSpan = i === points.length - 1 && points.length >= 2 && (points.length - (points.length >= 3 ? 1 : 0)) % 2 === 1;
              const cellClass = isFeatured
                ? 'bento-cell bento-cell--featured'
                : isTrailingSpan
                  ? 'bento-cell bento-cell--span'
                  : 'bento-cell';
              return (
                <div key={i} className={cellClass}>
                  <div className="bento-cell-index">{String(i + 1).padStart(2, '0')}</div>
                  <div className="bento-cell-title">
                    {isTemplate ? "[[${pointsItem.title}]]" : pt.title}
                  </div>
                  <div className="bento-cell-desc">
                    {isTemplate ? "[[${pointsItem.desc}]]" : pt.desc}
                  </div>
                </div>
              );
            }}
          </TemplateArray>
        </div>
      </div>
    </SlideWrapper>
  );
}
