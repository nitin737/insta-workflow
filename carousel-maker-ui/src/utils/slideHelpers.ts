export type CodeLanguage = 'bash' | 'python' | 'go';

export interface SnippetMetadata {
  language: CodeLanguage;
  label: string;
}

export interface OverflowMetrics {
  scrollHeight: number;
  clientHeight: number;
  scrollWidth: number;
  clientWidth: number;
}

const KNOWN_LANGUAGES: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /\btypescript\b/i, label: 'TypeScript' },
  { pattern: /\bjavascript\b/i, label: 'JavaScript' },
  { pattern: /\bpython\b/i, label: 'Python' },
  { pattern: /\brust\b/i, label: 'Rust' },
  { pattern: /\b(?:go|golang)\b/i, label: 'Go' },
  { pattern: /\bjava\b/i, label: 'Java' },
  { pattern: /(?:^|[^\w])c\+\+/i, label: 'C++' },
];

const SNIPPET_LABELS: Record<CodeLanguage, string> = {
  bash: 'setup.sh',
  python: 'main.py',
  go: 'main.go',
};

export const detectCodeLanguage = (code: string): CodeLanguage => {
  if (/^\s*(pip|npm|go get|docker|curl|git)\b/m.test(code)) {
    return 'bash';
  }
  if (/^\s*(?:async\s+def |def |from [\w.]+ import )/m.test(code)) {
    return 'python';
  }
  if (/^\s*#\s*(Heavy|Setup|Install)/m.test(code)) {
    return 'bash';
  }
  return 'go';
};

export const resolveSnippetMetadata = (code: string): SnippetMetadata => {
  const language = detectCodeLanguage(code);
  return {
    language,
    label: SNIPPET_LABELS[language],
  };
};

export const resolvePrimaryLanguageLabel = (highlightedText: unknown): string => {
  if (typeof highlightedText !== 'string') return 'Primary';
  const trimmed = highlightedText.trim();
  if (!trimmed) return 'Primary';

  for (const entry of KNOWN_LANGUAGES) {
    if (entry.pattern.test(trimmed)) {
      return entry.label;
    }
  }

  return 'Primary';
};

export const sanitizeAvatarUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
};

export const resolveAvatarSlots = (values: unknown, slotCount: number): Array<string | null> => {
  const safeCount = Math.max(0, Math.floor(slotCount));
  const list = Array.isArray(values) ? values : [];
  const slots: Array<string | null> = [];

  for (let i = 0; i < safeCount; i++) {
    slots.push(sanitizeAvatarUrl(list[i]));
  }

  return slots;
};

export const hasElementOverflow = (metrics: OverflowMetrics, tolerance = 2): boolean =>
  metrics.scrollHeight > metrics.clientHeight + tolerance ||
  metrics.scrollWidth > metrics.clientWidth + tolerance;
