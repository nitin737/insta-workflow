import SlideWrapper from './SlideWrapper';
import type { BaseSlideProps, Slide2Data } from '../../types/carousel';

export type Slide2Props = BaseSlideProps<Slide2Data>;

export default function Slide2({
  slideData,
  slideNumber = 2,
  totalSlides = 5,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: Slide2Props) {
  const headline = slideData?.headline || '';
  const pain = slideData?.pain || '';
  const cure = slideData?.cure || '';
  const features = Array.isArray(slideData?.features) ? slideData.features : [];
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
      badgeText="THE PROBLEM & THE SOLUTION"
      badgeClass="badge-go"
      handle={handle}
      footerAction="Swipe →"
    >
      <div className="s2-glow-red" />
      <div className="s2-glow-cyan" />

      <div className="slide-content">
        <h2 className="s2-heading-title">{headline}</h2>

        <div className="s2-compare-stack">
          <div className="s2-card s2-card--before">
            <div className="s2-card-accent s2-card-accent--before"></div>
            <div className="s2-card-header">
              <div className="s2-card-icon s2-card-icon--before" aria-hidden="true">!</div>
              <span className="s2-card-label s2-card-label--before">THE PAIN</span>
            </div>
            <div className="s2-point-text">{pain}</div>
          </div>

          <div className="s2-divider">
            <div className="s2-divider-line"></div>
            <div className="s2-divider-badge">VS</div>
            <div className="s2-divider-line"></div>
          </div>

          <div className="s2-card s2-card--after">
            <div className="s2-card-accent s2-card-accent--after"></div>
            <div className="s2-card-header">
              <div className="s2-card-icon s2-card-icon--after" aria-hidden="true">✦</div>
              <span className="s2-card-label s2-card-label--after">THE CURE</span>
            </div>
            <div className="s2-point-text">{cure}</div>

            {features.length > 0 && (
              <ul className="s2-checkpoint-list">
                {features.map((pt, i) => (
                  <li key={i} className="s2-checkpoint-item">
                    <span className="s2-checkpoint-icon" aria-hidden="true">✓</span>
                    <span className="s2-checkpoint-text">{pt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </SlideWrapper>
  );
}
