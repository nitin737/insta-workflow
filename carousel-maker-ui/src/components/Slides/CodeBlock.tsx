import { PrismLight as SyntaxHighlighter } from 'react-syntax-highlighter';
import go from 'react-syntax-highlighter/dist/esm/languages/prism/go';
import bash from 'react-syntax-highlighter/dist/esm/languages/prism/bash';
import python from 'react-syntax-highlighter/dist/esm/languages/prism/python';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { detectCodeLanguage } from '../../utils/slideHelpers';

SyntaxHighlighter.registerLanguage('go', go);
SyntaxHighlighter.registerLanguage('bash', bash);
SyntaxHighlighter.registerLanguage('python', python);

interface CodeBlockProps {
  code: string;
  language?: string;
  label?: string;
  variant?: 'default' | 'before' | 'after';
}

export default function CodeBlock({
  code,
  language,
  label,
  variant = 'default',
}: CodeBlockProps) {
  const resolvedLang = language ?? detectCodeLanguage(code);
  const blockClass =
    variant === 'before'
      ? 'code-block code-block--before'
      : variant === 'after'
        ? 'code-block code-block--after'
        : 'code-block';
  const tabClass =
    variant === 'before'
      ? 'code-tab code-tab--danger'
      : variant === 'after'
        ? 'code-tab code-tab--cyan'
        : 'code-tab';

  return (
    <div className={blockClass}>
      {label && (
        <div className="code-block-header">
          <div className="code-dots" aria-hidden="true">
            <span className="code-dot dot-red"></span>
            <span className="code-dot dot-yellow"></span>
            <span className="code-dot dot-green"></span>
          </div>
          <div className={tabClass}>{label}</div>
        </div>
      )}
      <SyntaxHighlighter
        language={resolvedLang}
        style={vscDarkPlus}
        wrapLongLines
        customStyle={{
          margin: 0,
          background: 'transparent',
          padding: '16px 18px',
          fontSize: '1.02rem',
          lineHeight: 1.55,
          overflowX: 'hidden',
        }}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
}
