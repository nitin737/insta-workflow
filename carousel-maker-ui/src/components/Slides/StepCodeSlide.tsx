import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
import type { BaseSlideProps, StepCodeSlideData } from '../../types/carousel';

export type StepCodeSlideProps = BaseSlideProps<StepCodeSlideData>;

export default function StepCodeSlide({
  slideData,
  slideNumber = 2,
  totalSlides = 6,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: StepCodeSlideProps) {
  const rawStep = slideData?.stepNumber;
  const safeStep =
    typeof rawStep === 'number' && Number.isFinite(rawStep)
      ? Math.min(10, Math.max(1, Math.round(rawStep)))
      : 1;
  const headline = typeof slideData?.headline === 'string' ? slideData.headline : '';
  const instruction = typeof slideData?.instruction === 'string' ? slideData.instruction : '';
  const code = typeof slideData?.code === 'string' ? slideData.code : '';
  const language =
    typeof slideData?.language === 'string' && slideData.language.trim()
      ? slideData.language.trim().toLowerCase()
      : undefined;
  const note = typeof slideData?.note === 'string' ? slideData.note : '';
  const backgroundImage =
    typeof slideData?.backgroundImage === 'string' && slideData.backgroundImage
      ? slideData.backgroundImage
      : '/background.png';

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
      badgeText={`STEP ${safeStep}`}
      badgeClass="badge-go"
      handle={handle}
      footerAction={slideNumber < totalSlides ? 'Swipe →' : 'Save Post'}
    >
      <div className="slide-content step-code-content">
        <div className="step-code-header">
          <div className="step-code-number">{String(safeStep).padStart(2, '0')}</div>
          <h2 className="s3-heading-title step-code-title">{headline}</h2>
        </div>

        {instruction && <p className="step-code-instruction">{instruction}</p>}

        {code && (
          <CodeBlock
            code={code}
            language={language}
            label={language ?? 'code'}
            variant="after"
          />
        )}

        {note && (
          <div className="s3-dev-experience step-code-note">
            <span className="step-code-note-icon" aria-hidden="true">💡</span>
            <span className="s3-dev-exp-text">{note}</span>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
