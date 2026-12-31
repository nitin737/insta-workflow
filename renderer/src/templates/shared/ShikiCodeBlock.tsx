import React from 'react';
import { buildFallbackCodeHtml } from '../../utils/shikiHighlighter';

export interface ShikiCodeBlockProps {
  code?: string;
  highlightedHtml?: string;
  language?: string;
  fileName?: string;
  showLineNumbers?: boolean;
  className?: string;
}

export default function ShikiCodeBlock({
  code = '',
  highlightedHtml,
  language = 'go',
  fileName,
  showLineNumbers = false,
  className = '',
}: ShikiCodeBlockProps) {
  const safeLang = (language || 'go').trim().toLowerCase();
  const label = fileName || safeLang;
  const html = highlightedHtml || buildFallbackCodeHtml(code);
  const windowClass = [
    'shiki-window',
    showLineNumbers ? 'shiki-window--line-numbers' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={windowClass} role="region" aria-label={`Code snippet ${label}`}>
      <div className="shiki-window-bar">
        <div className="shiki-dots" aria-hidden="true">
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
        </div>
        <div className="code-tab">{label}</div>
      </div>
      <div
        className="shiki-container"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
