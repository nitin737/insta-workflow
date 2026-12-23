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
    ...base,
    ...(overrides || {}),
  };
}

export function themeToCss(theme: ThemeTokens): string {
  return `:root {
  --color-primary: ${theme.primary};
  --color-secondary: ${theme.secondary};
  --color-tertiary: ${theme.accent};
  --color-neon-ai: ${theme.neon};
  --color-neutral-bright: ${theme.bright};
  --color-neutral-muted: ${theme.muted};
  --code-font-size: 0.9rem;
  --body-font-scale: 1;
}`;
}
