import { createHighlighter, type Highlighter, type ShikiTransformer } from 'shiki';
import { transformerNotationDiff, transformerNotationFocus } from '@shikijs/transformers';
import type { ShikiThemeName } from '../themes';

export const SHIKI_THEMES: ShikiThemeName[] = ['vesper', 'github-dark', 'github-light'];

export const SHIKI_LANGS = [
  'go',
  'typescript',
  'javascript',
  'python',
  'rust',
  'java',
  'yaml',
  'bash',
  'sql',
  'dockerfile',
  'json',
  'toml',
] as const;

const LOADED_LANG_SET = new Set<string>(SHIKI_LANGS);

let highlighterPromise: Promise<Highlighter> | null = null;

export async function getShikiHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: SHIKI_THEMES,
      langs: [...SHIKI_LANGS],
    }).catch((err) => {
      highlighterPromise = null;
      throw err;
    });
  }
  return highlighterPromise;
}

export function normalizeShikiLang(raw?: unknown): string {
  if (typeof raw !== 'string') return 'text';
  const cleaned = raw.trim().toLowerCase();
  switch (cleaned) {
    case 'golang':
      return 'go';
    case 'ts':
      return 'typescript';
    case 'js':
      return 'javascript';
    case 'py':
      return 'python';
    case 'rs':
      return 'rust';
    case 'yml':
      return 'yaml';
    case 'sh':
    case 'shell':
      return 'bash';
    case 'docker':
    case 'dockerfile':
      return 'dockerfile';
    default:
      return LOADED_LANG_SET.has(cleaned) ? cleaned : 'text';
  }
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function commentPrefixForLang(lang: string): string {
  switch (lang) {
    case 'python':
    case 'yaml':
    case 'bash':
    case 'dockerfile':
    case 'toml':
      return '#';
    case 'sql':
      return '--';
    default:
      return '//';
  }
}

function hasExplicitShikiNotation(raw: string): boolean {
  return /\[!code\s+(?:focus|\+\+|--|highlight)\b/.test(raw);
}

/**
 * Converts a legacy `beforeCode` / `afterCode` pair into a single unified snippet
 * annotated with `@shikijs/transformers` diff markers (`[!code --]` / `[!code ++]`)
 * so Shiki emits proper `.line.diff.remove` and `.line.diff.add` bands.
 */
export function buildUnifiedDiffSource(
  beforeRaw = '',
  afterRaw = '',
  language = 'go',
  maxLines = 14,
): string {
  const safeBefore = (beforeRaw || '').replace(/\r\n/g, '\n');
  const safeAfter = (afterRaw || '').replace(/\r\n/g, '\n');

  if (hasExplicitShikiNotation(safeAfter) && !safeBefore.trim()) {
    return safeAfter;
  }
  if (hasExplicitShikiNotation(safeBefore) && !safeAfter.trim()) {
    return safeBefore;
  }

  const markerPrefix = commentPrefixForLang(normalizeShikiLang(language));
  const beforeLines = safeBefore ? safeBefore.split('\n') : [];
  const afterLines = safeAfter ? safeAfter.split('\n') : [];
  const afterSet = new Set(afterLines.map((l) => l.trim()));
  const beforeSet = new Set(beforeLines.map((l) => l.trim()));

  const out: string[] = [];
  const emittedSame = new Set<string>();

  for (const line of beforeLines) {
    const key = line.trim();
    if (!key) continue;
    if (afterSet.has(key)) {
      if (!emittedSame.has(key)) {
        out.push(line);
        emittedSame.add(key);
      }
    } else {
      out.push(hasExplicitShikiNotation(line) ? line : `${line} ${markerPrefix} [!code --]`);
    }
  }

  for (const line of afterLines) {
    const key = line.trim();
    if (!key) continue;
    if (beforeSet.has(key)) {
      if (!emittedSame.has(key)) {
        out.push(line);
        emittedSame.add(key);
      }
    } else {
      out.push(hasExplicitShikiNotation(line) ? line : `${line} ${markerPrefix} [!code ++]`);
    }
  }

  return out.slice(0, maxLines).join('\n');
}

export function buildFallbackCodeHtml(code: string): string {
  const lines = (code || '').replace(/\r\n/g, '\n').split('\n');
  const inner = lines.map((line) => `<span class="line">${escapeHtml(line)}</span>`).join('');
  return `<pre class="shiki"><code>${inner}</code></pre>`;
}

export interface HighlightCodeOptions {
  code: string;
  language?: string;
  theme?: ShikiThemeName;
  transformers?: ShikiTransformer[];
}

export async function highlightCodeHtml({
  code,
  language = 'go',
  theme = 'vesper',
  transformers,
}: HighlightCodeOptions): Promise<string> {
  const safeCode = typeof code === 'string' ? code : '';
  if (!safeCode) return '';
  const lang = normalizeShikiLang(language);
  const safeTheme: ShikiThemeName = SHIKI_THEMES.includes(theme) ? theme : 'vesper';

  try {
    const highlighter = await getShikiHighlighter();
    return highlighter.codeToHtml(safeCode, {
      lang,
      theme: safeTheme,
      transformers: transformers ?? [
        transformerNotationDiff({ matchAlgorithm: 'v3' }),
        transformerNotationFocus({ matchAlgorithm: 'v3' }),
      ],
    });
  } catch {
    return buildFallbackCodeHtml(safeCode);
  }
}

export async function highlightDiffHtml({
  beforeCode = '',
  afterCode = '',
  language = 'go',
  theme = 'vesper',
}: {
  beforeCode?: string;
  afterCode?: string;
  language?: string;
  theme?: ShikiThemeName;
}): Promise<string> {
  const unified = buildUnifiedDiffSource(beforeCode, afterCode, language);
  if (!unified) return '';
  return highlightCodeHtml({ code: unified, language, theme });
}
