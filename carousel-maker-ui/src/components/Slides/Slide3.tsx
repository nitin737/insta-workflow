import SlideWrapper from './SlideWrapper';
import ShikiCodeDiff from './ShikiCodeDiff';
import type { BaseSlideProps, Slide3Data } from '../../types/carousel';

export type Slide3Props = BaseSlideProps<Slide3Data>;

export default function Slide3({
  slideData,
  slideNumber = 3,
  totalSlides = 5,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: Slide3Props) {
  const headline = slideData?.headline || '';
  const beforeCode = slideData?.beforeCode || '';
  const afterCode = slideData?.afterCode || '';
  const takeaway = slideData?.takeaway || '';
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
      badgeText="SIMPLICITY"
      badgeClass="badge-go"
      handle={handle}
      footerAction="Swipe →"
    >
      <div className="slide-content">
        <div className="accent-line"></div>
        <h2 className="s3-heading-title">{headline}</h2>

        {(beforeCode || afterCode) && (
          <ShikiCodeDiff beforeCode={beforeCode} afterCode={afterCode} />
        )}

        {takeaway && (
          <div className="s3-dev-experience">
            <span className="takeaway-pill">KEY</span>
            <span className="s3-dev-exp-text">{takeaway}</span>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
