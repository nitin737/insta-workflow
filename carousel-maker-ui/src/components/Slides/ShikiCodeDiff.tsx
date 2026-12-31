import type { ReactNode } from 'react';
import { detectCodeLanguage } from '../../utils/slideHelpers';

interface DiffLine {
  kind: 'same' | 'del' | 'add';
  text: string;
  focused?: boolean;
  dim?: boolean;
}

const KEYWORDS = new Set([
  'package', 'import', 'func', 'var', 'const', 'type', 'struct', 'interface',
  'return', 'if', 'else', 'for', 'range', 'defer', 'go', 'chan', 'select',
  'def', 'async', 'await', 'from', 'class', 'let', 'export', 'fn', 'pub',
  'use', 'impl', 'match', 'true', 'false', 'nil', 'null', 'none', 'err',
]);

const NOTATION_RE = /\s*(?:\/\/|#|--)\s*\[!code\s+(focus|\+\+|--)\]\s*$/;

function stripNotation(line: string): { text: string; marker?: 'focus' | '++' | '--' } {
  const m = line.match(NOTATION_RE);
  if (!m) return { text: line };
  return { text: line.slice(0, m.index), marker: m[1] as 'focus' | '++' | '--' };
}

function renderHighlightedText(line: string): ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('#') || trimmed.startsWith('--')) {
    return <span className="shiki-cm">{line}</span>;
  }

  const tokens = line.split(/("(?:[^"\\]|\\.)*"|`[^`]*`|\b[A-Za-z_][A-Za-z0-9_]*\b|\b\d+(?:\.\d+)?\b)/g);
  return tokens.map((tok, i) => {
    if (!tok) return null;
    if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith('`') && tok.endsWith('`'))) {
      return <span key={i} className="shiki-st">{tok}</span>;
    }
    if (/^\d+(?:\.\d+)?$/.test(tok)) {
      return <span key={i} className="shiki-nu">{tok}</span>;
    }
    if (KEYWORDS.has(tok)) {
      return <span key={i} className="shiki-kw">{tok}</span>;
    }
    const next = tokens[i + 1] ?? '';
    if (/^[A-Za-z_]/.test(tok) && next.startsWith('(')) {
      return <span key={i} className="shiki-fn">{tok}</span>;
    }
    if (/^[A-Z][A-Za-z0-9_]*$/.test(tok)) {
      return <span key={i} className="shiki-ty">{tok}</span>;
    }
    return tok;
  });
}

function isBoilerplate(text: string): boolean {
  const t = text.trim();
  return t === '' || t.startsWith('package ') || t === 'import (' || t === ')' || t === '}' || t === '{';
}

function computeSimpleDiff(beforeRaw: string, afterRaw: string): { lines: DiffLine[]; hasFocus: boolean } {
  const beforeLines = beforeRaw ? beforeRaw.replace(/\r\n/g, '\n').split('\n') : [];
  const afterLines = afterRaw ? afterRaw.replace(/\r\n/g, '\n').split('\n') : [];
  const afterSet = new Set(afterLines.map((l) => stripNotation(l).text.trim()));
  const beforeSet = new Set(beforeLines.map((l) => stripNotation(l).text.trim()));

  const result: DiffLine[] = [];
  const emittedSame = new Set<string>();
  let hasFocus = false;

  const pushLine = (raw: string, fallbackKind: 'same' | 'del' | 'add') => {
    const { text, marker } = stripNotation(raw);
    if (marker === 'focus') hasFocus = true;
    const kind = marker === '++' ? 'add' : marker === '--' ? 'del' : fallbackKind;
    result.push({
      kind,
      text,
      focused: marker === 'focus',
      dim: kind === 'same' && isBoilerplate(text),
    });
  };

  for (const line of beforeLines) {
    const key = stripNotation(line).text.trim();
    if (!key) continue;
    if (afterSet.has(key)) {
      if (!emittedSame.has(key)) {
        pushLine(line, 'same');
        emittedSame.add(key);
      }
    } else {
      pushLine(line, 'del');
    }
  }

  for (const line of afterLines) {
    const key = stripNotation(line).text.trim();
    if (!key) continue;
    if (beforeSet.has(key)) {
      if (!emittedSame.has(key)) {
        pushLine(line, 'same');
        emittedSame.add(key);
      }
    } else {
      pushLine(line, 'add');
    }
  }

  return { lines: result.slice(0, 12), hasFocus };
}

function tabNameForLang(language: string): string {
  switch (language.toLowerCase()) {
    case 'python': case 'py': return 'main.py';
    case 'typescript': case 'ts': return 'index.ts';
    case 'javascript': case 'js': return 'index.js';
    case 'rust': case 'rs': return 'main.rs';
    case 'java': return 'Main.java';
    case 'yaml': case 'yml': return 'config.yml';
    case 'sql': return 'query.sql';
    case 'bash': case 'sh': return 'terminal.sh';
    default: return 'main.go';
  }
}

interface ShikiCodeDiffProps {
  beforeCode?: string;
  afterCode?: string;
  language?: string;
  showLineNumbers?: boolean;
}

export default function ShikiCodeDiff({
  beforeCode = '',
  afterCode = '',
  language,
  showLineNumbers = true,
}: ShikiCodeDiffProps) {
  const resolvedLang = (language || detectCodeLanguage(`${beforeCode}\n${afterCode}`)).trim().toLowerCase();
  const label = tabNameForLang(resolvedLang);
  const { lines, hasFocus } = computeSimpleDiff(beforeCode, afterCode);

  return (
    <div className="shiki-window" role="region" aria-label={`Code diff ${label}`}>
      <div className="shiki-window-bar">
        <div className="shiki-dots" aria-hidden="true">
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
          <span className="shiki-dot"></span>
        </div>
        <div className="code-tab">{label} · {resolvedLang}</div>
      </div>
      <div className="shiki-code-body">
        {lines.map((line, idx) => {
          const isDimmed = hasFocus ? !line.focused : line.dim;
          const lineClass =
            line.kind === 'add'
              ? `shiki-line shiki-line--add${hasFocus && !line.focused ? ' shiki-line--dim' : ''}`
              : line.kind === 'del'
                ? `shiki-line shiki-line--del${hasFocus && !line.focused ? ' shiki-line--dim' : ''}`
                : isDimmed
                  ? 'shiki-line shiki-line--dim'
                  : 'shiki-line shiki-line--focus';
          const gutter = line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' ';
          return (
            <div key={idx} className={lineClass}>
              {showLineNumbers && <span className="shiki-ln">{idx + 1}</span>}
              <span className="shiki-gutter" aria-hidden="true">{gutter}</span>
              <span>{renderHighlightedText(line.text)}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
