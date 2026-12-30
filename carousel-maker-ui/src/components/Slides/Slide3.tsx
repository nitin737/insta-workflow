import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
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
        <h2 className="s3-heading-title">{headline}</h2>

        {beforeCode && (
          <CodeBlock
            code={beforeCode}
            label="BEFORE (Manual)"
            variant="before"
          />
        )}

        {afterCode && (
          <CodeBlock
            code={afterCode}
            label="AFTER (With Library)"
            variant="after"
          />
        )}

        {takeaway && (
          <div className="s3-dev-experience">
            <svg className="s3-dev-exp-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M9 18h6" />
              <path d="M10 22h4" />
              <path d="M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2z" />
            </svg>
            <span className="s3-dev-exp-text">{takeaway}</span>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
