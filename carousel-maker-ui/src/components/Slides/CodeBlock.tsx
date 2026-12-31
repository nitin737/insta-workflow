import { detectCodeLanguage } from '../../utils/slideHelpers';

interface CodeBlockProps {
  code: string;
  language?: string;
  label?: string;
  variant?: 'default' | 'before' | 'after';
  showLineNumbers?: boolean;
}

const NOTATION_RE = /\s*(?:\/\/|#|--)\s*\[!code\s+(focus|\+\+|--)\]\s*$/;

interface ParsedLine {
  text: string;
  marker?: 'focus' | '++' | '--';
}

function parseLines(code: string): { lines: ParsedLine[]; hasFocus: boolean } {
  const rawLines = (code || '').replace(/\r\n/g, '\n').split('\n');
  let hasFocus = false;
  const lines = rawLines.map((raw) => {
    const match = raw.match(NOTATION_RE);
    if (!match) return { text: raw };
    const marker = match[1] as 'focus' | '++' | '--';
    if (marker === 'focus') hasFocus = true;
    return { text: raw.slice(0, match.index), marker };
  });
  return { lines, hasFocus };
}

export default function CodeBlock({
  code,
  language,
  label,
  variant = 'default',
  showLineNumbers = false,
}: CodeBlockProps) {
  const resolvedLang = language ?? detectCodeLanguage(code);
  const { lines, hasFocus } = parseLines(code);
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
    <div className={blockClass} data-lang={resolvedLang}>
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
      <div className="shiki-code-body">
        {lines.map((line, idx) => {
          const classes = ['shiki-line'];
          if (line.marker === '++') classes.push('shiki-line--add');
          if (line.marker === '--') classes.push('shiki-line--del');
          if (line.marker === 'focus') classes.push('shiki-line--focus');
          if (hasFocus && line.marker !== 'focus') classes.push('shiki-line--dim');
          const gutter = line.marker === '++' ? '+' : line.marker === '--' ? '−' : '';
          return (
            <div key={idx} className={classes.join(' ')}>
              {showLineNumbers && <span className="shiki-ln">{idx + 1}</span>}
              {gutter && <span className="shiki-gutter" aria-hidden="true">{gutter}</span>}
              <span>{line.text || ' '}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
