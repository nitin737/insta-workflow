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
        <h2 className="slide-subtitle">{headline}</h2>

        <div className="s4-points-grid">
          {points.map((pt, i) => (
            <div key={i} className="s4-point-card">
              <div className="s4-point-title">{pt?.title}</div>
              <div className="s4-point-desc">{pt?.desc}</div>
            </div>
          ))}
        </div>
      </div>
    </SlideWrapper>
  );
}
