import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
import type { BaseSlideProps, BentoGridSlideData } from '../../types/carousel';

export type BentoGridSlideProps = BaseSlideProps<BentoGridSlideData>;

export default function BentoGridSlide({
  slideData,
  slideNumber = 4,
  totalSlides = 6,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: BentoGridSlideProps) {
  const headline = typeof slideData?.headline === 'string' && slideData.headline
    ? slideData.headline
    : 'Reference Cheat Sheet';
  const cells = Array.isArray(slideData?.cells) ? slideData.cells.slice(0, 3) : [];
  const caption = typeof slideData?.caption === 'string' ? slideData.caption : '';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/background.png';
  const countClass = cells.length === 2 ? 'bento-ref-grid--2' : 'bento-ref-grid--3';

  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      isScalingActive={isScalingActive}
      aspectRatio={aspectRatio}
      showSafeZone={showSafeZone}
      brandTokens={brandTokens}
      isCustomBrandKit={isCustomBrandKit}
      exportSingleSlide={exportSingleSlide}
      onOverflowChange={onOverflowChange}
      backgroundImage={backgroundImage}
      badgeText="CHEAT SHEET"
      badgeClass="badge-go"
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
    >
      <div className="slide-content bento-ref-content">
        <div className="bento-ref-header">
          <div className="accent-line"></div>
          <h2 className="bento-ref-title">{headline}</h2>
        </div>

        <div className={`bento-ref-grid ${countClass}`}>
          {cells.map((cell, idx) => {
            const isHero = idx === 0 && cells.length >= 3;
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
                {cell.label && <div className="bento-ref-label">{cell.label}</div>}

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
                      {(Array.isArray(cell.items) ? cell.items.slice(0, 4) : []).map((item, i) => (
                        <li key={i} className="bento-ref-list-item">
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
                    <CodeBlock
                      code={cell.code || ''}
                      language={cell.language || 'go'}
                      label={cell.fileName || cell.language || 'snippet'}
                      showLineNumbers={Boolean(cell.showLineNumbers)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {caption && <div className="bento-ref-caption">{caption}</div>}
      </div>
    </SlideWrapper>
  );
}
