import React from 'react';
import { buildFallbackCodeHtml, buildUnifiedDiffSource } from '../../utils/shikiHighlighter';

function tabNameForLang(language: string): string {
  switch (language.toLowerCase()) {
    case 'python': case 'py': return 'main.py';
    case 'typescript': case 'ts': return 'index.ts';
    case 'javascript': case 'js': return 'index.js';
    case 'rust': case 'rs': return 'main.rs';
    case 'java': return 'Main.java';
    case 'yaml': case 'yml': return 'config.yml';
    case 'bash': case 'sh': return 'terminal.sh';
    case 'sql': return 'query.sql';
    case 'dockerfile': case 'docker': return 'Dockerfile';
    case 'json': return 'config.json';
    case 'toml': return 'config.toml';
    default: return 'main.go';
  }
}

export interface ShikiCodeDiffProps {
  beforeCode?: string;
  afterCode?: string;
  language?: string;
  fileName?: string;
  showLineNumbers?: boolean;
  highlightedHtml?: string;
}

export default function ShikiCodeDiff({
  beforeCode = '',
  afterCode = '',
  language = 'go',
  fileName,
  showLineNumbers = true,
  highlightedHtml,
}: ShikiCodeDiffProps) {
  const safeLang = (language || 'go').trim().toLowerCase();
  const label = fileName || tabNameForLang(safeLang);
  const fallbackSource = buildUnifiedDiffSource(beforeCode, afterCode, safeLang);
  const html = highlightedHtml || buildFallbackCodeHtml(fallbackSource);
  const windowClass = showLineNumbers ? 'shiki-window shiki-window--line-numbers' : 'shiki-window';

  return (
    <div className={windowClass} role="region" aria-label={`Code diff ${label}`}>
      <div className="shiki-window-bar">
        <div className="shiki-dots" aria-hidden="true">
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
        </div>
        <div className="code-tab">{label} · {safeLang}</div>
      </div>
      <div
        className="shiki-container"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
