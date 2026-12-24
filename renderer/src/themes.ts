export interface ThemeTokens {
  name: string;
  primary: string;
  secondary: string;
  accent: string;
  neon: string;
  bright: string;
  muted: string;
  language: string;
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
  },
};

const SAFE_HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
const SAFE_COLOR_FN = /^(?:rgb|hsl)a?\(\s*[0-9.,%\s/]+\)$/;

export function sanitizeCssColor(value: string | undefined, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (SAFE_HEX_COLOR.test(trimmed) || SAFE_COLOR_FN.test(trimmed)) {
    return trimmed;
  }
  return fallback;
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

  const safeOverrides = overrides || {};
  return {
    name: typeof safeOverrides.name === 'string' && /^[a-z0-9_-]{1,32}$/i.test(safeOverrides.name) ? safeOverrides.name : base.name,
    primary: sanitizeCssColor(safeOverrides.primary, base.primary),
    secondary: sanitizeCssColor(safeOverrides.secondary, base.secondary),
    accent: sanitizeCssColor(safeOverrides.accent, base.accent),
    neon: sanitizeCssColor(safeOverrides.neon, base.neon),
    bright: sanitizeCssColor(safeOverrides.bright, base.bright),
    muted: sanitizeCssColor(safeOverrides.muted, base.muted),
    language: typeof safeOverrides.language === 'string' && /^[a-z0-9_+-]{1,24}$/i.test(safeOverrides.language) ? safeOverrides.language : base.language,
  };
}

export function themeToCss(theme: ThemeTokens): string {
  return `:root {
  --color-primary: ${sanitizeCssColor(theme.primary, THEMES.go.primary)};
  --color-secondary: ${sanitizeCssColor(theme.secondary, THEMES.go.secondary)};
  --color-tertiary: ${sanitizeCssColor(theme.accent, THEMES.go.accent)};
  --color-neon-ai: ${sanitizeCssColor(theme.neon, THEMES.go.neon)};
  --color-neutral-bright: ${sanitizeCssColor(theme.bright, THEMES.go.bright)};
  --color-neutral-muted: ${sanitizeCssColor(theme.muted, THEMES.go.muted)};
  --code-font-size: 0.9rem;
  --body-font-scale: 1;
}`;
}
