import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
import type { BaseSlideProps, Slide3Data } from '../../types/carousel';

export type Slide3Props = BaseSlideProps<Slide3Data>;

export default function Slide3({
  slideData,
  handle,
  isScalingActive,
  exportSingleSlide,
}: Slide3Props) {
  const headline = slideData?.headline || '';
  const beforeCode = slideData?.beforeCode || '';
  const afterCode = slideData?.afterCode || '';
  const takeaway = slideData?.takeaway || '';
  const backgroundImage = slideData?.backgroundImage || '/background.png';

  return (
    <SlideWrapper
      slideNumber={3}
      isScalingActive={isScalingActive}
      exportSingleSlide={exportSingleSlide}
      backgroundImage={backgroundImage}
      badgeText="SIMPLICITY"
      badgeClass="badge-go"
      handle={handle}
      footerAction="Swipe →"
    >
      <div className="s3-content" style={{ display: 'flex', flexDirection: 'column', gap: '24px', flex: 1, justifyContent: 'center' }}>
        <div className="s3-heading-row">
          <h2 className="s3-heading-title">{headline}</h2>
        </div>

        {beforeCode && (
          <CodeBlock
            code={beforeCode}
            label="BEFORE (Manual)"
            labelColor="#ef4444"
            style={{ opacity: 0.8, border: '1px dashed #ef4444' }}
          />
        )}

        {afterCode && (
          <CodeBlock
            code={afterCode}
            label="AFTER (With Library)"
            labelColor="#00ADD8"
            style={{ border: '1px solid #00ADD8', boxShadow: '0 0 20px rgba(0, 173, 216, 0.2)' }}
          />
        )}

        {takeaway && (
          <div className="s3-dev-experience" style={{ marginTop: '16px', background: 'rgba(255,255,255,0.05)', padding: '20px', borderRadius: '12px' }}>
            <span className="s3-dev-exp-icon">💡</span>
            <span className="s3-dev-exp-text" style={{ fontSize: '1.2rem', lineHeight: '1.5' }}>{takeaway}</span>
          </div>
        )}
      </div>
    </SlideWrapper>
  );
}
