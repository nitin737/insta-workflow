import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, Slide4Data } from '../../types/carousel';

export type Slide4Props = BaseSlideProps<Slide4Data>;

export default function Slide4({
  slideData,
  slideNumber = 4,
  totalSlides = 5,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: Slide4Props) {
  const headline = slideData?.headline || '';
  const points = Array.isArray(slideData?.points) ? slideData.points : [];
  const backgroundImage = slideData?.backgroundImage || '/background.png';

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
      badgeText="INTEGRATION"
      badgeClass="badge-go"
      handle={handle}
      footerAction="Swipe →"
    >
      <div className="slide-content">
        <div className="accent-line"></div>
        <h2 className="slide-subtitle">{headline}</h2>

        <div className="bento-grid">
          {points.map((pt, i) => {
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
                <div className="bento-cell-title">{pt?.title}</div>
                <div className="bento-cell-desc">{pt?.desc}</div>
              </div>
            );
          })}
        </div>
      </div>
    </SlideWrapper>
  );
}
