export type CodeNotationMarker = 'focus' | '++' | '--';

export interface ParsedNotationLine {
  text: string;
  marker?: CodeNotationMarker;
}

const NOTATION_RE = /\s*(?:\/\/|#|--)\s*\[!code\s+(focus|\+\+|--)\]\s*$/;

export function stripCodeNotation(line: string): ParsedNotationLine {
  const match = line.match(NOTATION_RE);
  if (!match) return { text: line };
  return { text: line.slice(0, match.index), marker: match[1] as CodeNotationMarker };
}

export function parseCodeNotationLines(code: string): {
  lines: ParsedNotationLine[];
  hasFocus: boolean;
} {
  const rawLines = (code || '').replace(/\r\n/g, '\n').split('\n');
  let hasFocus = false;
  const lines = rawLines.map((raw) => {
    const parsed = stripCodeNotation(raw);
    if (parsed.marker === 'focus') hasFocus = true;
    return parsed;
  });
  return { lines, hasFocus };
}
