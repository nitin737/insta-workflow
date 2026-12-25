import SlideWrapper from './SlideWrapper';
import CodeBlock from './CodeBlock';
import type { BaseSlideProps, Slide5Data } from '../../types/carousel';

export type Slide5Props = BaseSlideProps<Slide5Data>;

export default function Slide5({
  slideData,
  handle,
  isScalingActive,
  exportSingleSlide,
}: Slide5Props) {
  const headline = slideData?.headline || 'Add This to Your Go.mod Today.';
  const quickstart = slideData?.quickstart || '';
  const minimalSetup = slideData?.minimalSetup || '';
  const resources = Array.isArray(slideData?.resources) ? slideData.resources : [];
  const ctas = Array.isArray(slideData?.ctas) ? slideData.ctas : [];
  const backgroundImage = slideData?.backgroundImage || '/background.png';

  return (
    <SlideWrapper
      slideNumber={5}
      isScalingActive={isScalingActive}
      exportSingleSlide={exportSingleSlide}
      backgroundImage={backgroundImage}
      badgeText="GET STARTED"
      badgeClass="badge-ai"
      handle={handle}
      footerAction="Save Post 🔖"
    >
      <div className="glow-accent-1"></div>
      <div className="glow-accent-2"></div>

      <div className="slide-content" style={{ gap: '20px', justifyContent: 'center' }}>
        <h2 className="slide-title-h1" style={{ fontSize: '3.2rem', textAlign: 'center', marginBottom: '10px' }}>
          {headline}
        </h2>

        {quickstart && (
          <div className="code-block" style={{ background: '#0d1117', border: '1px solid #30363d', padding: '16px', borderRadius: '8px' }}>
            <code style={{ color: '#58a6ff', fontFamily: 'var(--font-mono)' }}>$ {quickstart}</code>
          </div>
        )}

        {minimalSetup && (
          <CodeBlock
            code={minimalSetup}
            label="main.go"
            style={{ marginTop: '10px' }}
          />
        )}

        <div style={{ display: 'flex', gap: '20px', marginTop: '12px' }}>
          {resources.length > 0 && (
            <div className="s5-resources" style={{ flex: 1, padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
              <div style={{ marginBottom: '12px', color: '#cbd5e1', fontWeight: 600, fontSize: '1.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Resources</div>
              {resources.map((res, i) => (
                <div key={i} className="s5-resource-item" style={{ marginBottom: '8px' }}>
                  <span className="s5-resource-icon">📖</span>
                  <span className="s5-resource-label" style={{ color: '#f8fafc', fontWeight: 500, marginRight: '8px' }}>{res?.label}:</span>
                  <span className="s5-resource-url" style={{ color: '#00ADD8' }}>{res?.url}</span>
                </div>
              ))}
            </div>
          )}
          {ctas.length > 0 && (
            <div className="s5-resources" style={{ flex: 1, padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
              <div style={{ marginBottom: '12px', color: '#cbd5e1', fontWeight: 600, fontSize: '1.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Next Steps</div>
              {ctas.map((cta, i) => (
                <div key={i} className="s5-resource-item" style={{ marginBottom: '8px' }}>
                  <span className="s5-resource-icon">{cta?.icon}</span>
                  <span style={{ color: '#cbd5e1', fontSize: '1.05rem' }}>{cta?.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SlideWrapper>
  );
}
