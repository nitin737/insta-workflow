import React from 'react';
import SlideWrapper from '../slide1/components/SlideWrapper';
import ShikiCodeBlock from '../shared/ShikiCodeBlock';
import { TemplateArray } from '../../components/TemplateArray';
import type { BgStyle, ThemePreset } from '../../themes';

export interface Slide5Props {
  slideNumber?: number;
  totalSlides?: number;
  headline?: string;
  quickstart?: string;
  minimalSetup?: string;
  language?: string;
  fileName?: string;
  showLineNumbers?: boolean;
  highlightedHtml?: string;
  resources?: any[];
  ctas?: any[];
  qrCodeDataUri?: string;
  backgroundImage?: string;
  handle?: string;
  footerAction?: string;
  logoDataUrl?: string;
  bgStyle?: BgStyle;
  themePreset?: ThemePreset;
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

export function resolveCodeMeta(language: unknown, minimalSetup: unknown, fileName?: unknown): { tab: string; highlight: string } {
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
  showLineNumbers = false,
  highlightedHtml,
  resources = [],
  ctas = [],
  qrCodeDataUri = "",
  backgroundImage = "../assets/other-slide-bg.jpg",
  handle = "@golang_verse",
  footerAction = "Save Post 🔖",
  logoDataUrl,
  bgStyle,
  themePreset,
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
      themePreset={themePreset}
      isCustomBrandKit={isCustomBrandKit}
    >
      <div className="glow-accent-1"></div>
      <div className="glow-accent-2"></div>

      <div className="slide-content">
        <div className="accent-line"></div>
        <h2 className="slide-title-h1">
          {isTemplate ? "[[${slide.headline}]]" : headline}
        </h2>

        {/* Quickstart */}
        {(isTemplate || quickstart) && (
          <div className="s5-quickstart-bar">
            <code>$ {isTemplate ? "[[${slide.quickstart}]]" : quickstart}</code>
          </div>
        )}

        {/* Minimal Setup Code Block */}
        {isTemplate ? (
          <div className="code-block">
            <div className="code-block-header">
              <div className="code-dots" aria-hidden="true">
                <span className="code-dot"></span>
                <span className="code-dot"></span>
                <span className="code-dot"></span>
              </div>
              <div className="code-tab">{templateTab}</div>
            </div>
            <pre className="shiki-code-body">[[${slide.minimalSetup}]]</pre>
          </div>
        ) : (
          safeMinimalSetup && (
            <ShikiCodeBlock
              code={safeMinimalSetup}
              highlightedHtml={highlightedHtml}
              language={codeMeta.highlight}
              fileName={codeMeta.tab}
              showLineNumbers={showLineNumbers}
            />
          )
        )}

        {/* Resources + QR */}
        <div className="s5-resources-row">
          {(isTemplate || resources.length > 0) && (
            <div className="s5-resources">
              <div className="s5-resources-heading">Resources</div>
              <TemplateArray name="resources" items={resources} isTemplate={isTemplate}>
                {(res, i) => (
                  <div key={i} className="s5-resource-item">
                    <span className="s5-resource-icon" aria-hidden="true">→</span>
                    <span className="s5-resource-label">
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
            <div className="s5-qr-card">
              <img src={qrCodeDataUri} alt="Repository QR Code" style={{ width: '108px', height: '108px', borderRadius: '6px' }} />
              <span className="s5-qr-label">SCAN REPO</span>
            </div>
          )}
        </div>
      </div>
    </SlideWrapper>
  );
}
