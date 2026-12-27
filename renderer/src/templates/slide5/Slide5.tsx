import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import vscDarkPlus from 'react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus.js';
import { TemplateArray } from '../../components/TemplateArray';

export interface Slide5Props {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  quickstart?: string;
  minimalSetup?: string;
  language?: string;
  resources?: any[];
  ctas?: any[];
  qrCodeDataUri?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  isTemplate?: boolean;
}

export default function Slide5({
  slideNumber = 5,
  totalSlides = 5,
  headline = "Add This to Your Go.mod Today.",
  quickstart = "",
  minimalSetup = "",
  language = "go",
  resources = [],
  ctas = [],
  qrCodeDataUri = "",
  backgroundImage = "../assets/other-slide-bg.jpg",
  handle = "@golang_verse",
  footerAction = "Save Post 🔖",
  isTemplate = false,
}: Slide5Props) {
  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="GET STARTED"
      badgeClass="badge-ai"
      handle={isTemplate ? "@[[${carousel.slide1.owner}]]" : handle}
      footerAction={footerAction}
    >
      <div className="glow-accent-1"></div>
      <div className="glow-accent-2"></div>

      <div className="slide-content" style={{ gap: '20px', justifyContent: 'center' }}>
        <h2 className="slide-title-h1" style={{ fontSize: '3.2rem', textAlign: 'center', marginBottom: '10px' }}>
          {isTemplate ? "[[${slide.headline}]]" : headline}
        </h2>

        {/* Quickstart */}
        {(isTemplate || quickstart) && (
          <div className="code-block" style={{ background: '#0d1117', border: '1px solid #30363d', padding: '16px', borderRadius: '8px' }}>
            <code style={{ color: '#58a6ff', fontFamily: 'var(--font-mono)' }}>$ {isTemplate ? "[[${slide.quickstart}]]" : quickstart}</code>
          </div>
        )}

        {/* Minimal Setup Code Block */}
        {(isTemplate || minimalSetup) && (
          <div className="code-block" style={{ marginTop: '10px' }}>
            <div className="code-block-header">
              <div className="code-tab">main.{language === 'python' ? 'py' : language === 'rust' ? 'rs' : language === 'java' ? 'java' : 'go'}</div>
            </div>
            <SyntaxHighlighter language={language} style={vscDarkPlus} customStyle={{ margin: 0, background: 'transparent', padding: '16px', fontSize: 'var(--code-font-size, 0.9rem)' }}>
              {isTemplate ? "[[${slide.minimalSetup}]]" : minimalSetup}
            </SyntaxHighlighter>
          </div>
        )}

        {/* Resources + QR */}
        <div style={{ display: 'flex', gap: '24px', marginTop: '20px', alignItems: 'stretch' }}>
          {(isTemplate || resources.length > 0) && (
            <div className="s5-resources" style={{ flex: 1, padding: '20px', background: 'rgba(255,255,255,0.03)', borderRadius: '12px' }}>
              <div style={{ marginBottom: '12px', color: '#cbd5e1', fontWeight: 600, fontSize: '1.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Resources</div>
              <TemplateArray name="resources" items={resources} isTemplate={isTemplate}>
                {(res, i) => (
                  <div key={i} className="s5-resource-item" style={{ marginBottom: '8px' }}>
                    <span className="s5-resource-icon">📖</span>
                    <span className="s5-resource-label" style={{ color: '#f8fafc', fontWeight: 500, marginRight: '8px' }}>
                      {isTemplate ? "[[${resourcesItem.label}]]" : res.label}:
                    </span>
                    <span className="s5-resource-url" style={{ color: '#00ADD8' }}>
                      {isTemplate ? "[[${resourcesItem.url}]]" : res.url}
                    </span>
                  </div>
                )}
              </TemplateArray>
            </div>
          )}
          {qrCodeDataUri && (
            <div className="s5-qr-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '14px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(0, 173, 216, 0.3)', borderRadius: '12px', minWidth: '132px' }}>
              <img src={qrCodeDataUri} alt="Repository QR Code" style={{ width: '92px', height: '92px', borderRadius: '6px' }} />
              <span style={{ marginTop: '8px', fontSize: '0.75rem', color: '#94a3b8', fontFamily: 'var(--font-mono)' }}>SCAN REPO</span>
            </div>
          )}
        </div>
      </div>
    </SlideWrapper>
  );
}
