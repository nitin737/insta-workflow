import React from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import vscDarkPlus from 'react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus.js';
import SlideWrapper from '../slide1/components/SlideWrapper';
import type { BgStyle } from '../../themes';

export interface StepCodeSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  stepNumber?: number;
  headline?: string;
  instruction?: string;
  code?: string;
  language?: string;
  note?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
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
  note = '',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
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
          <div className="code-block step-code-block">
            <div className="code-block-header">
              <div className="code-dots">
                <span className="code-dot dot-red"></span>
                <span className="code-dot dot-yellow"></span>
                <span className="code-dot dot-green"></span>
              </div>
              <div className="code-tab">{safeLang}</div>
            </div>
            <SyntaxHighlighter
              language={safeLang}
              style={vscDarkPlus}
              wrapLongLines
              customStyle={{
                margin: 0,
                background: 'transparent',
                padding: '22px 24px',
                fontSize: 'var(--code-font-size, 0.9rem)',
                lineHeight: 1.55,
                overflowX: 'hidden',
              }}
            >
              {safeCode}
            </SyntaxHighlighter>
          </div>
        )}

        {safeNote && (
          <div className="step-code-note">
            <span className="step-code-note-icon">💡</span>
            <p className="step-code-note-text">{safeNote}</p>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
