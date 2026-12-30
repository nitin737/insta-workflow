import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import vscDarkPlus from 'react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus.js';
import { TemplateArray } from '../../components/TemplateArray';
import type { BgStyle } from '../../themes';

export interface Slide5Props {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  quickstart?: string;
  minimalSetup?: string;
  language?: string;
  fileName?: string;
  resources?: any[];
  ctas?: any[];
  qrCodeDataUri?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  isCustomBrandKit?: boolean;
  isTemplate?: boolean;
}

const ALLOWED_PRISM_LANGS = new Set([
  'go', 'python', 'rust', 'java', 'typescript', 'javascript',
  'yaml', 'bash', 'sql', 'docker', 'json', 'toml', 'text',
]);

function normalizeLang(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'golang') return 'go';
  if (cleaned === 'ts') return 'typescript';
  if (cleaned === 'js') return 'javascript';
  if (cleaned === 'yml') return 'yaml';
  if (cleaned === 'sh' || cleaned === 'shell') return 'bash';
  if (cleaned === 'dockerfile') return 'docker';
  return cleaned;
}

function safeHighlight(lang: string): string {
  return ALLOWED_PRISM_LANGS.has(lang) ? lang : 'text';
}

function tabForLanguage(rawLang: string): { tab: string; highlight: string } | null {
  switch (rawLang) {
    case 'python': return { tab: 'main.py', highlight: 'python' };
    case 'rust': return { tab: 'main.rs', highlight: 'rust' };
    case 'java': return { tab: 'Main.java', highlight: 'java' };
    case 'typescript': return { tab: 'index.ts', highlight: 'typescript' };
    case 'javascript': return { tab: 'index.js', highlight: 'javascript' };
    case 'yaml': return { tab: 'config.yml', highlight: 'yaml' };
    case 'bash': return { tab: 'terminal.sh', highlight: 'bash' };
    case 'sql': return { tab: 'query.sql', highlight: 'sql' };
    case 'docker': return { tab: 'Dockerfile', highlight: 'docker' };
    default: return null;
  }
}

function resolveCodeMeta(language: unknown, minimalSetup: unknown, fileName?: unknown): { tab: string; highlight: string } {
  const rawLang = normalizeLang(language);
  const code = typeof minimalSetup === 'string' ? minimalSetup.trim() : '';
  const safeFile = typeof fileName === 'string' ? fileName.trim() : '';

  if (safeFile) {
    const ext = safeFile.includes('.') ? safeFile.split('.').pop()!.toLowerCase() : '';
    const inferred = safeFile.toLowerCase() === 'dockerfile'
      ? 'docker'
      : normalizeLang(ext === 'py' ? 'python' : ext === 'rs' ? 'rust' : ext);
    return { tab: safeFile, highlight: safeHighlight(inferred || rawLang || 'text') };
  }

  // Respect explicit non-Go language before content heuristics
  const explicit = tabForLanguage(rawLang);
  if (explicit) {
    return explicit;
  }

  // Anchored, unambiguous content heuristics for empty/default ('go') language
  const isGoCode = /\b(?:package\s+\w+|func\s*(?:\(|\w+)|import\s*\(|:=\s*|type\s+\w+\s+struct\b|http3?\.\w+\{)/.test(code);
  if (/^\s*(?:FROM\s+\S+|WORKDIR\s+\S+|COPY\s+\S+|RUN\s+\S+)/m.test(code)) {
    return { tab: 'Dockerfile', highlight: 'docker' };
  }
  if (/^\s*(?:services:|cache-from:|cache-to:|-\s+name:|steps:|jobs:)/m.test(code)) {
    return { tab: 'workflow.yml', highlight: 'yaml' };
  }
  if (/^\s*(?:SELECT\s+.+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE|CREATE\s+INDEX)\b/im.test(code)) {
    return { tab: 'query.sql', highlight: 'sql' };
  }
  if (/^\s*(?:curl\s+|docker\s+|kubectl\s+|npm\s+|go\s+get\s+|export\s+[A-Z_][A-Z0-9_]*=)/m.test(code)) {
    return { tab: 'terminal.sh', highlight: 'bash' };
  }
  if (!rawLang || rawLang === 'go') {
    return isGoCode || code === '' ? { tab: 'main.go', highlight: 'go' } : { tab: 'snippet', highlight: 'text' };
  }
  return { tab: `snippet.${rawLang}`, highlight: safeHighlight(rawLang) };
}

export default function Slide5({
  slideNumber = 5,
  totalSlides = 5,
  headline = "Add This to Your Go.mod Today.",
  quickstart = "",
  minimalSetup = "",
  language = "go",
  fileName,
  resources = [],
  ctas = [],
  qrCodeDataUri = "",
  backgroundImage = "../assets/other-slide-bg.jpg",
  handle = "@golang_verse",
  footerAction = "Save Post 🔖",
  logoDataUrl,
  bgStyle,
  isCustomBrandKit = false,
  isTemplate = false,
}: Slide5Props) {
  const normalizedLang = normalizeLang(language);
  const safeMinimalSetup = typeof minimalSetup === 'string' ? minimalSetup : '';
  const codeMeta = resolveCodeMeta(language, safeMinimalSetup, fileName);
  const templateTab = tabForLanguage(normalizedLang)?.tab || 'main.go';
  return (
    <SlideWrapper
      slideNumber={slideNumber}
      totalSlides={totalSlides}
      backgroundImage={backgroundImage}
      badgeText="GET STARTED"
      badgeClass="badge-ai"
      handle={isTemplate ? "@[[${carousel.slide1.owner}]]" : handle}
      footerAction={footerAction}
      logoDataUrl={logoDataUrl}
      bgStyle={bgStyle}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="glow-accent-1"></div>
      <div className="glow-accent-2"></div>

      <div className="slide-content" style={{ gap: '20px', justifyContent: 'center' }}>
        <h2 className="slide-title-h1" style={{ fontSize: '3.2rem', textAlign: 'center', marginBottom: '10px' }}>
          {isTemplate ? "[[${slide.headline}]]" : headline}
        </h2>

        {/* Quickstart */}
        {(isTemplate || quickstart) && (
          <div className="code-block" style={{ padding: '16px', borderRadius: '8px' }}>
            <code style={{ color: '#58a6ff', fontFamily: 'var(--font-mono)' }}>$ {isTemplate ? "[[${slide.quickstart}]]" : quickstart}</code>
          </div>
        )}

        {/* Minimal Setup Code Block */}
        {(isTemplate || safeMinimalSetup) && (
          <div className="code-block" style={{ marginTop: '10px' }}>
            <div className="code-block-header">
              <div className="code-tab">{isTemplate ? templateTab : codeMeta.tab}</div>
            </div>
            <SyntaxHighlighter language={isTemplate ? safeHighlight(normalizedLang || 'go') : codeMeta.highlight} style={vscDarkPlus} customStyle={{ margin: 0, background: 'transparent', padding: '16px', fontSize: 'var(--code-font-size, 0.9rem)' }}>
              {isTemplate ? "[[${slide.minimalSetup}]]" : safeMinimalSetup}
            </SyntaxHighlighter>
          </div>
        )}

        {/* Resources + QR */}
        <div style={{ display: 'flex', gap: '24px', marginTop: '20px', alignItems: 'stretch' }}>
          {(isTemplate || resources.length > 0) && (
            <div className="s5-resources" style={{ flex: 1, padding: '20px', borderRadius: '12px' }}>
              <div style={{ marginBottom: '12px', color: '#cbd5e1', fontWeight: 600, fontSize: '1.2rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Resources</div>
              <TemplateArray name="resources" items={resources} isTemplate={isTemplate}>
                {(res, i) => (
                  <div key={i} className="s5-resource-item" style={{ marginBottom: '8px' }}>
                    <span className="s5-resource-icon">📖</span>
                    <span className="s5-resource-label" style={{ color: '#f8fafc', fontWeight: 500, marginRight: '8px' }}>
                      {isTemplate ? "[[${resourcesItem.label}]]" : res.label}:
                    </span>
                    <span className="s5-resource-url">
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
