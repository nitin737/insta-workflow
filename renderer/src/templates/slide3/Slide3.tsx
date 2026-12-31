import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import ShikiCodeDiff from '../shared/ShikiCodeDiff';
import type { BgStyle, ThemePreset } from '../../themes';

export interface Slide3Props {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  beforeCode?: string;
  afterCode?: string;
  takeaway?: string;
  language?: string;
  showLineNumbers?: boolean;
  highlightedHtml?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
  isTemplate?: boolean;
}

export default function Slide3({
  slideNumber = 3,
  totalSlides = 5,
  headline = "",
  beforeCode = "",
  afterCode = "",
  takeaway = "",
  language = "go",
  showLineNumbers = true,
  highlightedHtml,
  backgroundImage = "../assets/other-slide-bg.jpg",
  handle = "@golang_verse",
  footerAction = "Swipe →",
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
  isTemplate = false,
}: Slide3Props) {
  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="BEFORE & AFTER"
      badgeClass="badge-go"
      handle={isTemplate ? "@[[${carousel.slide1.owner}]]" : handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="s3-content">
        <div className="s3-header">
          <div className="accent-line"></div>
          <h2 className="s3-title">
            {isTemplate ? "[[${slide.headline}]]" : headline}
          </h2>
        </div>

        {isTemplate ? (
          <>
            <div className="code-block">
              <div className="code-block-header">
                <div className="code-tab code-tab--danger">BEFORE</div>
              </div>
              <pre className="shiki-code-body">[[${slide.beforeCode}]]</pre>
            </div>
            <div className="code-block">
              <div className="code-block-header">
                <div className="code-tab code-tab--cyan">AFTER</div>
              </div>
              <pre className="shiki-code-body">[[${slide.afterCode}]]</pre>
            </div>
          </>
        ) : (
          (beforeCode || afterCode) && (
            <ShikiCodeDiff
              beforeCode={beforeCode}
              afterCode={afterCode}
              language={language}
              showLineNumbers={showLineNumbers}
              highlightedHtml={highlightedHtml}
            />
          )
        )}

        {takeaway && (
          <div className="s3-takeaway">
            <span className="takeaway-pill">KEY</span>
            <p className="s3-takeaway-text">
              {isTemplate ? "[[${slide.takeaway}]]" : takeaway}
            </p>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
