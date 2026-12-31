import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import type { BgStyle, ThemePreset } from '../../themes';

export interface ComparisonRow {
  criterion?: string;
  optionA?: string;
  optionB?: string;
  winner?: string | null;
}

export interface VsTableSlideProps {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  optionALabel?: string;
  optionBLabel?: string;
  rows?: ComparisonRow[];
  verdict?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
  isCustomBrandKit?: boolean;
}

export default function VsTableSlide({
  slideNumber = 3,
  totalSlides = 6,
  headline = '',
  optionALabel = 'Option A',
  optionBLabel = 'Option B',
  rows = [],
  verdict = '',
  backgroundImage = '../assets/other-slide-bg.jpg',
  handle = '@golang_verse',
  footerAction = 'Swipe →',
  logoDataUrl,
  bgStyle,
  themePreset,
  isCustomBrandKit = false,
}: VsTableSlideProps) {
  const safeHeadline = typeof headline === 'string' ? headline : '';
  const safeALabel = typeof optionALabel === 'string' && optionALabel.trim() ? optionALabel : 'Option A';
  const safeBLabel = typeof optionBLabel === 'string' && optionBLabel.trim() ? optionBLabel : 'Option B';
  const safeRows = Array.isArray(rows) ? rows.slice(0, 6) : [];
  const safeVerdict = typeof verdict === 'string' ? verdict : '';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="COMPARISON"
      badgeClass="badge-go"
      handle={handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="slide-content vs-table-content">
        <div className="vs-table-header">
          <div className="accent-line"></div>
          <h2 className="vs-table-title">{safeHeadline}</h2>
        </div>

        <div className="vs-table-shell">
          <table className="vs-table">
            <thead>
              <tr>
                <th className="vs-col-criterion">Criterion</th>
                <th className="vs-col-a">{safeALabel}</th>
                <th className="vs-col-b">{safeBLabel}</th>
              </tr>
            </thead>
            <tbody>
              {safeRows.map((row, idx) => {
                const winner =
                  typeof row?.winner === 'string' ? row.winner.trim().toUpperCase() : '';
                const aWins = winner === 'A';
                const bWins = winner === 'B';
                const isTie = winner === 'TIE';
                return (
                  <tr key={idx}>
                    <td className="vs-cell-criterion">
                      <span>{typeof row?.criterion === 'string' ? row.criterion : ''}</span>
                      {isTie && <span className="vs-winner-badge vs-winner-badge--tie">TIE</span>}
                    </td>
                    <td className={aWins ? 'vs-cell-win' : ''}>
                      <span>{typeof row?.optionA === 'string' ? row.optionA : ''}</span>
                      {aWins && <span className="vs-winner-badge">WIN</span>}
                    </td>
                    <td className={bWins ? 'vs-cell-win' : ''}>
                      <span>{typeof row?.optionB === 'string' ? row.optionB : ''}</span>
                      {bWins && <span className="vs-winner-badge">WIN</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {safeVerdict && (
          <div className="vs-table-verdict">
            <span className="vs-table-verdict-label">VERDICT</span>
            <p className="vs-table-verdict-text">{safeVerdict}</p>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
