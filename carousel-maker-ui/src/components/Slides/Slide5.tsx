import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
import type { BaseSlideProps, Slide5Data } from '../../types/carousel';
import { resolveSnippetMetadata } from '../../utils/slideHelpers';

export type Slide5Props = BaseSlideProps<Slide5Data>;

export default function Slide5({
  slideData,
  slideNumber = 5,
  totalSlides = 5,
  handle,
  isScalingActive,
  aspectRatio,
  showSafeZone,
  brandTokens,
  isCustomBrandKit,
  exportSingleSlide,
  onOverflowChange,
}: Slide5Props) {
  const headline = slideData?.headline || 'Get Started in Seconds.';
  const quickstart = slideData?.quickstart || '';
  const minimalSetup = slideData?.minimalSetup || '';
  const snippetMeta = resolveSnippetMetadata(minimalSetup);
  const resources = Array.isArray(slideData?.resources) ? slideData.resources : [];
  const ctas = Array.isArray(slideData?.ctas) ? slideData.ctas : [];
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
      badgeText="GET STARTED"
      badgeClass="badge-ai"
      handle={handle}
      footerAction="Save Post"
    >
      <div className="glow-accent-1"></div>
      <div className="glow-accent-2"></div>

      <div className="slide-content s5-content">
        <h2 className="slide-title-h1 s5-headline">{headline}</h2>

        {quickstart && (
          <div className="s5-quickstart">
            <code>$ {quickstart}</code>
          </div>
        )}

        {minimalSetup && (
          <CodeBlock
            code={minimalSetup}
            label={snippetMeta.label}
          />
        )}

        {(resources.length > 0 || ctas.length > 0) && (
          <div className="s5-bottom-grid">
            {resources.length > 0 && (
              <div className="s5-card">
                <div className="s5-card-title">Resources</div>
                {resources.map((res, i) => (
                  <div key={i} className="s5-resource-item">
                    <span className="s5-resource-icon" aria-hidden="true">→</span>
                    <div>
                      <span className="s5-resource-label">{res?.label}:</span>
                      <span className="s5-resource-url">{res?.url}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {ctas.length > 0 && (
              <div className="s5-card">
                <div className="s5-card-title">Next Steps</div>
                {ctas.map((cta, i) => (
                  <div key={i} className="s5-resource-item">
                    <span className="s5-resource-icon" aria-hidden="true">{cta?.icon}</span>
                    <span className="s5-cta-text">{cta?.text}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
