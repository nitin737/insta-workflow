import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import ShikiCodeBlock from '../shared/ShikiCodeBlock';
import type { BgStyle, ThemePreset } from '../../themes';

export interface StepCodeSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  stepNumber?: number;
  headline?: string;
  instruction?: string;
  code?: string;
  language?: string;
  showLineNumbers?: boolean;
  highlightedHtml?: string;
  note?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
}

export default function StepCodeSlide({
  slideNumber = 2,
  totalSlides = 6,
  stepNumber = 1,
  headline = '',
  instruction = '',
  code = '',
  language = 'go',
  showLineNumbers = true,
  highlightedHtml,
  note = '',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
}: StepCodeSlideProps) {
  const safeStep =
    typeof stepNumber === 'number' && Number.isFinite(stepNumber)
      ? Math.min(10, Math.max(1, Math.round(stepNumber)))
      : 1;
  const safeHeadline = typeof headline === 'string' ? headline : '';
  const safeInstruction = typeof instruction === 'string' ? instruction : '';
  const safeCode = typeof code === 'string' ? code : '';
  const safeLang = typeof language === 'string' && language.trim() ? language.trim().toLowerCase() : 'go';
  const safeNote = typeof note === 'string' ? note : '';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText={`STEP ${safeStep}`}
      badgeClass="badge-go"
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="slide-content step-code-content">
        <div className="step-code-header">
          <div className="step-code-number">{String(safeStep).padStart(2, '0')}</div>
          <h2 className="step-code-title">{safeHeadline}</h2>
        </div>

        {safeInstruction && (
          <p className="step-code-instruction">{safeInstruction}</p>
        )}

        {safeCode && (
          <ShikiCodeBlock
            code={safeCode}
            highlightedHtml={highlightedHtml}
            language={safeLang}
            fileName={safeLang}
            showLineNumbers={showLineNumbers}
            className="step-code-block"
          />
        )}

        {safeNote && (
          <div className="step-code-note">
            <span className="step-code-note-icon" aria-hidden="true">KEY</span>
            <p className="step-code-note-text">{safeNote}</p>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
