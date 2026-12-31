import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import ShikiCodeBlock from '../shared/ShikiCodeBlock';
import type { BgStyle, ThemePreset } from '../../themes';

export type BentoCellKind = 'stat' | 'checklist' | 'snippet';

export interface BentoCell {
  kind: BentoCellKind;
  label?: string;
  title?: string;
  value?: string;
  detail?: string;
  items?: string[];
  code?: string;
  language?: string;
  fileName?: string;
  showLineNumbers?: boolean;
  highlightedHtml?: string;
}

export interface BentoGridSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  cells?: BentoCell[];
  caption?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
}

export default function BentoGridSlide({
  slideNumber = 4,
  totalSlides = 6,
  headline = 'Reference Cheat Sheet',
  cells = [],
  caption = '',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
}: BentoGridSlideProps) {
  const safeCells = Array.isArray(cells) && cells.length > 0 ? cells.slice(0, 3) : [];
  const countClass = safeCells.length === 2 ? 'bento-ref-grid--2' : 'bento-ref-grid--3';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="CHEAT SHEET"
      badgeClass="badge-go"
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="bento-ref-content">
        <div className="bento-ref-header">
          <div className="accent-line"></div>
          <h2 className="bento-ref-title">{headline}</h2>
        </div>

        <div className={`bento-ref-grid ${countClass}`}>
          {safeCells.map((cell, idx) => {
            const isHero = idx === 0 && safeCells.length >= 3;
            const kind = cell.kind || 'checklist';
            const cellClass = [
              'bento-ref-card',
              `bento-ref-card--${kind}`,
              isHero ? 'bento-ref-card--hero' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div key={idx} className={cellClass}>
                {cell.label && (
                  <div className="bento-ref-label">{cell.label}</div>
                )}

                {kind === 'stat' && (
                  <div className="bento-ref-stat">
                    <div className="bento-ref-stat-value">{cell.value || '—'}</div>
                    {cell.title && <div className="bento-ref-stat-title">{cell.title}</div>}
                    {cell.detail && <div className="bento-ref-stat-detail">{cell.detail}</div>}
                  </div>
                )}

                {kind === 'checklist' && (
                  <div className="bento-ref-checklist">
                    {cell.title && <div className="bento-ref-card-title">{cell.title}</div>}
                    <ul className="bento-ref-list">
                      {(Array.isArray(cell.items) ? cell.items.slice(0, 4) : []).map((item, itemIdx) => (
                        <li key={itemIdx} className="bento-ref-list-item">
                          <span className="bento-ref-check" aria-hidden="true">✓</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {kind === 'snippet' && (
                  <div className="bento-ref-snippet">
                    {cell.title && <div className="bento-ref-card-title">{cell.title}</div>}
                    <ShikiCodeBlock
                      code={cell.code || ''}
                      highlightedHtml={cell.highlightedHtml}
                      language={cell.language || 'go'}
                      fileName={cell.fileName || cell.language || 'snippet'}
                      showLineNumbers={Boolean(cell.showLineNumbers)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {caption && (
          <div className="bento-ref-caption">{caption}</div>
        )}
      </div>
    </SlideWrapper>
  );
}
