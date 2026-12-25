import type { CSSProperties } from 'react';
import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import go from 'react-syntax-highlighter/dist/esm/languages/prism/go';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';

SyntaxHighlighter.registerLanguage('go', go);

interface CodeBlockProps {
  code: string;
  language?: string;
  label?: string;
  labelColor?: string;
  style?: CSSProperties;
}

export default function CodeBlock({
  code,
  language = 'go',
  label,
  labelColor,
  style,
}: CodeBlockProps) {
  return (
    <div className="code-block" style={style}>
      {label && (
        <div className="code-block-header">
          <div className="code-tab" style={labelColor ? { color: labelColor } : undefined}>
            {label}
          </div>
        </div>
      )}
      <SyntaxHighlighter
        language={language}
        style={vscDarkPlus}
        customStyle={{ margin: 0, background: 'transparent', padding: '16px', fontSize: '0.9rem' }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
