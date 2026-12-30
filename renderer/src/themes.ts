export type BgStyle = 'solid' | 'grid' | 'radial';
export type FontPair = 'space-jetbrains' | 'system-mono' | 'editorial-mono';

export const MAX_LOGO_DATA_URL_BYTES = 512 * 1024;
export const SAFE_LOGO_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export interface ThemeTokens {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  neon: string;
  bright: string;
  muted: string;
  language: string;
  bgStyle: BgStyle;
  fontPair: FontPair;
}

export interface BrandPayload {
  name?: string;
  handle?: string;
  initials?: string;
  logoDataUrl?: string | null;
  bgStyle?: BgStyle;
  fontPair?: FontPair;
  ctaFooter?: string;
  isCustom?: boolean;
}

const VALID_BG_STYLES = new Set<BgStyle>(['solid', 'grid', 'radial']);
const VALID_FONT_PAIRS = new Set<FontPair>(['space-jetbrains', 'system-mono', 'editorial-mono']);

const FONT_PAIR_STACKS: Record<FontPair, { headings: string; body: string; mono: string }> = {
  'space-jetbrains': {
    headings: "'Space Grotesk', 'Segoe UI', system-ui, sans-serif",
    body: "'Space Grotesk', 'Segoe UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  },
  'system-mono': {
    headings: "'Segoe UI', system-ui, -apple-system, sans-serif",
    body: "'Segoe UI', system-ui, -apple-system, sans-serif",
    mono: "ui-monospace, 'Cascadia Code', Menlo, monospace",
  },
  'editorial-mono': {
    headings: "'Lora', Georgia, 'Times New Roman', serif",
    body: "'Lora', Georgia, 'Times New Roman', serif",
    mono: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  },
};

export function resolveBgStyle(candidate?: unknown, fallback: BgStyle = 'radial'): BgStyle {
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim() as BgStyle;
    if (VALID_BG_STYLES.has(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

export function resolveFontPair(candidate?: unknown, fallback: FontPair = 'space-jetbrains'): FontPair {
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim() as FontPair;
    if (VALID_FONT_PAIRS.has(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

export function sanitizeLogoDataUrl(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/['"()\\<>\r\n]/.test(trimmed)) return '';
  if (Buffer.byteLength(trimmed, 'utf8') > MAX_LOGO_DATA_URL_BYTES) return '';
  if (!SAFE_LOGO_DATA_URL_RE.test(trimmed)) return '';
  return trimmed;
}

const THEMES: Record<string, ThemeTokens> = {
  go: {
    name: 'go',
    primary: '#0B0F19',
    secondary: '#1E293B',
    accent: '#00ADD8',
    neon: '#8B5CF6',
    bright: '#F8FAFC',
    muted: '#94A3B8',
    language: 'go',
    bgStyle: 'radial',
    fontPair: 'space-jetbrains',
  },
  rust: {
    name: 'rust',
    primary: '#110D0B',
    secondary: '#261C17',
    accent: '#F97316',
    neon: '#FACC15',
    bright: '#FFFBEB',
    muted: '#A8A29E',
    language: 'rust',
    bgStyle: 'radial',
    fontPair: 'space-jetbrains',
  },
  ai: {
    name: 'ai',
    primary: '#090915',
    secondary: '#1A1833',
    accent: '#A855F7',
    neon: '#22D3EE',
    bright: '#F8FAFC',
    muted: '#94A3B8',
    language: 'python',
    bgStyle: 'radial',
    fontPair: 'space-jetbrains',
  },
  devops: {
    name: 'devops',
    primary: '#07111A',
    secondary: '#132638',
    accent: '#10B981',
    neon: '#38BDF8',
    bright: '#F0FDF4',
    muted: '#94A3B8',
    language: 'yaml',
    bgStyle: 'radial',
    fontPair: 'space-jetbrains',
  },
  java: {
    name: 'java',
    primary: '#0D1017',
    secondary: '#1E2433',
    accent: '#EC4899',
    neon: '#F59E0B',
    bright: '#F8FAFC',
    muted: '#94A3B8',
    language: 'java',
    bgStyle: 'radial',
    fontPair: 'space-jetbrains',
  },
};

const SAFE_CSS_COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|hsla?\(\s*\d{1,3}(?:deg)?\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|transparent)$/;

function sanitizeColor(candidate: string | undefined, fallback: string): string {
  if (typeof candidate !== 'string') {
    return fallback;
  }
  const trimmed = candidate.trim();
  return SAFE_CSS_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function hexToRgba(hex: string, alpha: number, fallbackHex: string): string {
  const safe = sanitizeColor(hex, fallbackHex);
  const match = safe.match(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/);
  if (!match) {
    return hexToRgba(fallbackHex, alpha, '#00ADD8');
  }
  const raw = match[1].length === 3
    ? match[1].split('').map((c) => c + c).join('')
    : match[1];
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveTheme(pillar?: string, tone?: string, overrides?: Partial<ThemeTokens>): ThemeTokens {
  const key = (pillar || '').toLowerCase();
  let base = THEMES.go;

  if (key.includes('rust')) base = THEMES.rust;
  else if (key.includes('ai') || key.includes('ml') || key.includes('llm') || key.includes('python')) base = THEMES.ai;
  else if (key.includes('devops') || key.includes('k8s') || key.includes('cloud') || key.includes('docker')) base = THEMES.devops;
  else if (key.includes('java') || key.includes('spring')) base = THEMES.java;

  if (tone && tone.toLowerCase().includes('bold')) {
    base = { ...base, neon: '#F43F5E' };
  }

  return {
    name: typeof overrides?.name === 'string' ? overrides.name : base.name,
    primary: sanitizeColor(overrides?.primary, base.primary),
    secondary: sanitizeColor(overrides?.secondary, base.secondary),
    accent: sanitizeColor(overrides?.accent, base.accent),
    neon: sanitizeColor(overrides?.neon, base.neon),
    bright: sanitizeColor(overrides?.bright, base.bright),
    muted: sanitizeColor(overrides?.muted, base.muted),
    language: typeof overrides?.language === 'string' ? overrides.language : base.language,
    bgStyle: resolveBgStyle(overrides?.bgStyle, base.bgStyle),
    fontPair: resolveFontPair(overrides?.fontPair, base.fontPair),
  };
}

export function themeToCss(theme: ThemeTokens): string {
  const primary = sanitizeColor(theme.primary, THEMES.go.primary);
  const secondary = sanitizeColor(theme.secondary, THEMES.go.secondary);
  const accent = sanitizeColor(theme.accent, THEMES.go.accent);
  const neon = sanitizeColor(theme.neon, THEMES.go.neon);
  const bright = sanitizeColor(theme.bright, THEMES.go.bright);
  const muted = sanitizeColor(theme.muted, THEMES.go.muted);
  const fontPair = resolveFontPair(theme.fontPair, 'space-jetbrains');
  const fonts = FONT_PAIR_STACKS[fontPair];

  return `:root {
  --color-primary: ${primary};
  --color-secondary: ${secondary};
  --color-tertiary: ${accent};
  --color-neon-ai: ${neon};
  --color-neutral-bright: ${bright};
  --color-neutral-muted: ${muted};
  --font-headings: ${fonts.headings};
  --font-body: ${fonts.body};
  --font-mono: ${fonts.mono};
  --brand-radial-primary: ${hexToRgba(accent, 0.24, THEMES.go.accent)};
  --brand-radial-secondary: ${hexToRgba(neon, 0.22, THEMES.go.neon)};
  --code-font-size: 0.9rem;
  --body-font-scale: 1;
}`;
}
