export type BgStyle = 'solid' | 'grid' | 'radial';
export type FontPair = 'space-jetbrains' | 'system-mono' | 'editorial-mono';
export type ThemePreset = 'obsidian-bento' | 'matte-dark' | 'editorial-paper';
export type ShikiThemeName = 'vesper' | 'github-dark' | 'github-light';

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
  themePreset: ThemePreset;
}

export interface BrandPayload {
  name?: string;
  handle?: string;
  initials?: string;
  logoDataUrl?: string | null;
  bgStyle?: BgStyle;
  fontPair?: FontPair;
  themePreset?: ThemePreset;
  ctaFooter?: string;
  isCustom?: boolean;
}

const VALID_BG_STYLES = new Set<BgStyle>(['solid', 'grid', 'radial']);
const VALID_FONT_PAIRS = new Set<FontPair>(['space-jetbrains', 'system-mono', 'editorial-mono']);
const VALID_THEME_PRESETS = new Set<ThemePreset>(['obsidian-bento', 'matte-dark', 'editorial-paper']);

export interface ThemePresetSpec {
  id: ThemePreset;
  label: string;
  shikiTheme: ShikiThemeName;
  primary: string;
  secondary: string;
  accent: string;
  neon: string;
  bright: string;
  muted: string;
  bodyInk: string;
  bgStyle: BgStyle;
  fontPair: FontPair;
  surfaceCard: string;
  surfaceCardAccent: string;
  surfaceCode: string;
  surfaceCodeBar: string;
  borderHairline: string;
  radiusCard: string;
  radiusSm: string;
  gridLineColor: string;
  progressTrackBg: string;
  edgeCueColor: string;
  badgeBg: string;
  badgeBorder: string;
  badgeFg: string;
  badgeAiBg: string;
  badgeAiBorder: string;
  badgeAiFg: string;
  takeawayFg: string;
  beforeCardBg: string;
  beforeCardBorder: string;
  beforeAccent: string;
  diffAddBg: string;
  diffAddAccent: string;
  diffDelBg: string;
  diffDelAccent: string;
  focusLineBg: string;
  tableHeaderBg: string;
  tableRowBorder: string;
  diagramNodeFill: string;
  diagramNodeStroke: string;
  diagramEdge: string;
  diagramPillBg: string;
  diagramInk: string;
  diagramMuted: string;
}

export const THEME_PRESETS: Record<ThemePreset, ThemePresetSpec> = {
  'obsidian-bento': {
    id: 'obsidian-bento',
    label: 'Refined Obsidian Bento',
    shikiTheme: 'vesper',
    primary: '#0B0F19',
    secondary: '#111827',
    accent: '#22D3EE',
    neon: '#8B5CF6',
    bright: '#F8FAFC',
    muted: '#94A3B8',
    bodyInk: '#E2E8F0',
    bgStyle: 'grid',
    fontPair: 'space-jetbrains',
    surfaceCard: '#111827',
    surfaceCardAccent: '#0F1C2E',
    surfaceCode: '#0F141F',
    surfaceCodeBar: '#111827',
    borderHairline: '#222D40',
    radiusCard: '14px',
    radiusSm: '8px',
    gridLineColor: 'rgba(255, 255, 255, 0.032)',
    progressTrackBg: '#1A2333',
    edgeCueColor: 'rgba(34, 211, 238, 0.28)',
    badgeBg: '#111827',
    badgeBorder: 'rgba(34, 211, 238, 0.36)',
    badgeFg: '#22D3EE',
    badgeAiBg: 'rgba(139, 92, 246, 0.14)',
    badgeAiBorder: 'rgba(167, 139, 250, 0.42)',
    badgeAiFg: '#DDD6FE',
    takeawayFg: '#0B0F19',
    beforeCardBg: '#17121A',
    beforeCardBorder: 'rgba(248, 113, 113, 0.36)',
    beforeAccent: '#FCA5A5',
    diffAddBg: 'rgba(52, 211, 153, 0.14)',
    diffAddAccent: '#34D399',
    diffDelBg: 'rgba(248, 113, 113, 0.14)',
    diffDelAccent: '#F87171',
    focusLineBg: 'rgba(34, 211, 238, 0.09)',
    tableHeaderBg: '#161F30',
    tableRowBorder: 'rgba(148, 163, 184, 0.16)',
    diagramNodeFill: '#111827',
    diagramNodeStroke: '#334155',
    diagramEdge: '#22D3EE',
    diagramPillBg: '#0B0F19',
    diagramInk: '#F8FAFC',
    diagramMuted: '#94A3B8',
  },
  'matte-dark': {
    id: 'matte-dark',
    label: 'Matte Precision Dark',
    shikiTheme: 'github-dark',
    primary: '#0C0E12',
    secondary: '#13161C',
    accent: '#5E6AD2',
    neon: '#5E6AD2',
    bright: '#F3F4F6',
    muted: '#9CA3AF',
    bodyInk: '#D1D5DB',
    bgStyle: 'solid',
    fontPair: 'space-jetbrains',
    surfaceCard: '#13161C',
    surfaceCardAccent: '#181C24',
    surfaceCode: '#0F1218',
    surfaceCodeBar: '#161A22',
    borderHairline: '#232730',
    radiusCard: '8px',
    radiusSm: '6px',
    gridLineColor: 'rgba(255, 255, 255, 0.025)',
    progressTrackBg: '#1D212A',
    edgeCueColor: 'rgba(94, 106, 210, 0.35)',
    badgeBg: '#13161C',
    badgeBorder: '#232730',
    badgeFg: '#E5E7EB',
    badgeAiBg: '#161A22',
    badgeAiBorder: '#2D323E',
    badgeAiFg: '#E5E7EB',
    takeawayFg: '#F9FAFB',
    beforeCardBg: '#171419',
    beforeCardBorder: 'rgba(248, 113, 113, 0.32)',
    beforeAccent: '#FCA5A5',
    diffAddBg: 'rgba(52, 211, 153, 0.13)',
    diffAddAccent: '#34D399',
    diffDelBg: 'rgba(248, 113, 113, 0.13)',
    diffDelAccent: '#F87171',
    focusLineBg: 'rgba(94, 106, 210, 0.12)',
    tableHeaderBg: '#181C24',
    tableRowBorder: '#232730',
    diagramNodeFill: '#13161C',
    diagramNodeStroke: '#2E3440',
    diagramEdge: '#5E6AD2',
    diagramPillBg: '#0C0E12',
    diagramInk: '#F3F4F6',
    diagramMuted: '#9CA3AF',
  },
  'editorial-paper': {
    id: 'editorial-paper',
    label: 'Editorial Paper Light',
    shikiTheme: 'github-light',
    primary: '#F5F3EE',
    secondary: '#FFFFFF',
    accent: '#C2410C',
    neon: '#0F766E',
    bright: '#111318',
    muted: '#4B5563',
    bodyInk: '#1F2937',
    bgStyle: 'solid',
    fontPair: 'editorial-mono',
    surfaceCard: '#FFFFFF',
    surfaceCardAccent: '#EFECE4',
    surfaceCode: '#FBFAF7',
    surfaceCodeBar: '#EDEAE2',
    borderHairline: '#D6D0C4',
    radiusCard: '10px',
    radiusSm: '6px',
    gridLineColor: 'rgba(17, 19, 24, 0.055)',
    progressTrackBg: '#E2DDD1',
    edgeCueColor: 'rgba(194, 65, 12, 0.35)',
    badgeBg: '#FFFFFF',
    badgeBorder: '#D6D0C4',
    badgeFg: '#111318',
    badgeAiBg: '#EFECE4',
    badgeAiBorder: '#C7BFB0',
    badgeAiFg: '#111318',
    takeawayFg: '#FFFFFF',
    beforeCardBg: '#FDF2F0',
    beforeCardBorder: 'rgba(185, 28, 28, 0.32)',
    beforeAccent: '#B91C1C',
    diffAddBg: 'rgba(22, 163, 74, 0.12)',
    diffAddAccent: '#15803D',
    diffDelBg: 'rgba(220, 38, 38, 0.10)',
    diffDelAccent: '#B91C1C',
    focusLineBg: 'rgba(194, 65, 12, 0.09)',
    tableHeaderBg: '#EDEAE2',
    tableRowBorder: '#DDD7CB',
    diagramNodeFill: '#FFFFFF',
    diagramNodeStroke: '#BFB8A8',
    diagramEdge: '#C2410C',
    diagramPillBg: '#F5F3EE',
    diagramInk: '#111318',
    diagramMuted: '#4B5563',
  },
};

export function resolveThemePreset(candidate?: unknown, fallback: ThemePreset = 'obsidian-bento'): ThemePreset {
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim() as ThemePreset;
    if (VALID_THEME_PRESETS.has(trimmed)) {
      return trimmed;
    }
  }
  return fallback;
}

export function shikiThemeForPreset(preset?: ThemePreset): ShikiThemeName {
  return THEME_PRESETS[resolveThemePreset(preset)].shikiTheme;
}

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
    secondary: '#111827',
    accent: '#22D3EE',
    neon: '#8B5CF6',
    bright: '#F8FAFC',
    muted: '#94A3B8',
    language: 'go',
    bgStyle: 'grid',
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

  const themePreset = resolveThemePreset(overrides?.themePreset, 'obsidian-bento');
  const preset = THEME_PRESETS[themePreset];
  const usePresetColors = themePreset !== 'obsidian-bento';

  return {
    name: typeof overrides?.name === 'string' ? overrides.name : base.name,
    primary: sanitizeColor(overrides?.primary, usePresetColors ? preset.primary : base.primary),
    secondary: sanitizeColor(overrides?.secondary, usePresetColors ? preset.secondary : base.secondary),
    accent: sanitizeColor(overrides?.accent, usePresetColors ? preset.accent : base.accent),
    neon: sanitizeColor(overrides?.neon, usePresetColors ? preset.neon : base.neon),
    bright: sanitizeColor(overrides?.bright, usePresetColors ? preset.bright : base.bright),
    muted: sanitizeColor(overrides?.muted, usePresetColors ? preset.muted : base.muted),
    language: typeof overrides?.language === 'string' ? overrides.language : base.language,
    bgStyle: resolveBgStyle(overrides?.bgStyle, usePresetColors ? preset.bgStyle : base.bgStyle),
    fontPair: resolveFontPair(overrides?.fontPair, usePresetColors ? preset.fontPair : base.fontPair),
    themePreset,
  };
}

export function themeToCss(theme: ThemeTokens): string {
  const themePreset = resolveThemePreset(theme.themePreset, 'obsidian-bento');
  const preset = THEME_PRESETS[themePreset];
  const primary = sanitizeColor(theme.primary, preset.primary);
  const secondary = sanitizeColor(theme.secondary, preset.secondary);
  const accent = sanitizeColor(theme.accent, preset.accent);
  const neon = sanitizeColor(theme.neon, preset.neon);
  const bright = sanitizeColor(theme.bright, preset.bright);
  const muted = sanitizeColor(theme.muted, preset.muted);
  const fontPair = resolveFontPair(theme.fontPair, preset.fontPair);
  const fonts = FONT_PAIR_STACKS[fontPair];

  const cardSurface = themePreset === 'obsidian-bento' ? preset.surfaceCard : secondary;
  const accentAlpha = themePreset === 'editorial-paper' ? 0.14 : 0.24;
  const badgeFg = themePreset === 'obsidian-bento' ? accent : preset.badgeFg;
  const diagramEdge = themePreset === 'editorial-paper' || themePreset === 'matte-dark' ? accent : preset.diagramEdge;

  return `:root {
  --color-primary: ${primary};
  --color-secondary: ${secondary};
  --color-tertiary: ${accent};
  --color-neon-ai: ${neon};
  --color-neutral-bright: ${bright};
  --color-neutral-muted: ${muted};
  --surface-canvas: ${primary};
  --surface-card: ${cardSurface};
  --surface-card-accent: ${preset.surfaceCardAccent};
  --surface-code: ${preset.surfaceCode};
  --surface-code-bar: ${preset.surfaceCodeBar};
  --border-hairline: ${preset.borderHairline};
  --ink-primary: ${bright};
  --ink-body: ${preset.bodyInk};
  --ink-muted: ${muted};
  --radius-card: ${preset.radiusCard};
  --radius-code: ${preset.id === 'matte-dark' ? '8px' : preset.id === 'editorial-paper' ? '10px' : '12px'};
  --radius-sm: ${preset.radiusSm};
  --type-hero: 6.4rem;
  --type-h1: 3.2rem;
  --type-h2: 2.25rem;
  --type-body: 1.55rem;
  --type-body-lg: 1.65rem;
  --type-code: 1.5rem;
  --type-label: 1.25rem;
  --type-meta: 1.15rem;
  --grid-line-color: ${preset.gridLineColor};
  --progress-track-bg: ${preset.progressTrackBg};
  --edge-cue-color: ${hexToRgba(accent, 0.28, preset.accent)};
  --badge-bg: ${preset.badgeBg};
  --badge-border: ${themePreset === 'obsidian-bento' ? hexToRgba(accent, 0.36, preset.accent) : preset.badgeBorder};
  --badge-fg: ${badgeFg};
  --badge-ai-bg: ${preset.badgeAiBg};
  --badge-ai-border: ${preset.badgeAiBorder};
  --badge-ai-fg: ${preset.badgeAiFg};
  --takeaway-fg: ${preset.takeawayFg};
  --before-card-bg: ${preset.beforeCardBg};
  --before-card-border: ${preset.beforeCardBorder};
  --before-accent: ${preset.beforeAccent};
  --diff-add-bg: ${preset.diffAddBg};
  --diff-add-accent: ${preset.diffAddAccent};
  --diff-del-bg: ${preset.diffDelBg};
  --diff-del-accent: ${preset.diffDelAccent};
  --focus-line-bg: ${hexToRgba(accent, 0.1, preset.accent)};
  --table-header-bg: ${preset.tableHeaderBg};
  --table-row-border: ${preset.tableRowBorder};
  --diagram-node-fill: ${cardSurface};
  --diagram-node-stroke: ${preset.diagramNodeStroke};
  --diagram-edge: ${diagramEdge};
  --diagram-pill-bg: ${primary};
  --diagram-ink: ${bright};
  --diagram-muted: ${muted};
  --font-headings: ${fonts.headings};
  --font-body: ${fonts.body};
  --font-mono: ${fonts.mono};
  --brand-radial-primary: ${hexToRgba(accent, accentAlpha, preset.accent)};
  --brand-radial-secondary: ${hexToRgba(neon, themePreset === 'editorial-paper' ? 0.12 : 0.22, preset.neon)};
  --code-font-size: 1.5rem;
  --body-font-scale: 1;
}`;
}
