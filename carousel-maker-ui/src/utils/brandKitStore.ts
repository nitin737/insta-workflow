export const BRAND_KIT_SCHEMA_VERSION = 1 as const;
export const BRAND_KITS_DB_NAME = 'carousel-maker-ui-brand-kits';
export const BRAND_KITS_DB_VERSION = 1;
export const BRAND_KITS_STORE_NAME = 'brand_kits';
export const DEFAULT_BRAND_KIT_ID = 'builtin-go-ai-tech-neon';
export const DEFAULT_SLIDE_BACKGROUND = '#0B0F19';
export const MAX_BRAND_LOGO_DATA_URL_BYTES = 512 * 1024;
export const MAX_CTA_FOOTER_LENGTH = 80;

export type BrandBgStyle = 'solid' | 'grid' | 'radial';
export type BrandFontPair = 'space-jetbrains' | 'system-mono' | 'editorial-mono';
export type BrandThemePreset = 'obsidian-bento' | 'matte-dark' | 'editorial-paper';

export interface BrandThemePresetOption {
  value: BrandThemePreset;
  label: string;
  description: string;
  bgHex: string;
  surfaceHex: string;
  accent: string;
  secondaryAccent: string;
  inkHex: string;
  mutedInkHex: string;
  borderHex: string;
  bgStyle: BrandBgStyle;
  fontPair: BrandFontPair;
  accentSuggestions?: ReadonlyArray<{ label: string; hex: string }>;
}

export const THEME_PRESET_OPTIONS: ReadonlyArray<BrandThemePresetOption> = [
  {
    value: 'obsidian-bento',
    label: 'Refined Obsidian Bento',
    description: 'Go-AI cyan identity with crisp 1px hairlines and subtle grid.',
    bgHex: '#0B0F19',
    surfaceHex: '#111827',
    accent: '#22D3EE',
    secondaryAccent: '#8B5CF6',
    inkHex: '#F8FAFC',
    mutedInkHex: '#94A3B8',
    borderHex: '#222D40',
    bgStyle: 'grid',
    fontPair: 'space-jetbrains',
  },
  {
    value: 'matte-dark',
    label: 'Matte Precision Dark',
    description: 'Linear/Raycast monochrome matte dark, 6–8px radii, zero glow.',
    bgHex: '#0C0E12',
    surfaceHex: '#13161C',
    accent: '#5E6AD2',
    secondaryAccent: '#5E6AD2',
    inkHex: '#F3F4F6',
    mutedInkHex: '#9CA3AF',
    borderHex: '#232730',
    bgStyle: 'solid',
    fontPair: 'space-jetbrains',
  },
  {
    value: 'editorial-paper',
    label: 'Editorial Paper Light',
    description: 'Warm off-white paper, dark ink, Lora headings + JetBrains Mono.',
    bgHex: '#F5F3EE',
    surfaceHex: '#FFFFFF',
    accent: '#C2410C',
    secondaryAccent: '#0F766E',
    inkHex: '#111318',
    mutedInkHex: '#4B5563',
    borderHex: '#D6D0C4',
    bgStyle: 'solid',
    fontPair: 'editorial-mono',
    accentSuggestions: [
      { label: 'Vermilion', hex: '#C2410C' },
      { label: 'Cobalt', hex: '#1D4ED8' },
      { label: 'Teal', hex: '#0F766E' },
    ],
  },
];

export const getThemePresetOption = (preset?: BrandThemePreset): BrandThemePresetOption =>
  THEME_PRESET_OPTIONS.find((opt) => opt.value === preset) ?? THEME_PRESET_OPTIONS[0];

export interface BrandKit {
  version: typeof BRAND_KIT_SCHEMA_VERSION;
  id: string;
  name: string;
  handle: string;
  initials: string;
  logoDataUrl?: string;
  accent: string;
  secondaryAccent: string;
  bgHex: string;
  surfaceHex: string;
  bgStyle: BrandBgStyle;
  fontPair: BrandFontPair;
  themePreset?: BrandThemePreset;
  ctaFooter: string;
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * Shared styling contract exported for E03 polymorphic SlideBlock layouts
 * and scoped strictly to slide frames (never mutating DESIGN.md shell tokens).
 */
export interface BrandKitTokens {
  bgHex: string;
  surfaceHex: string;
  accent: string;
  secondaryAccent: string;
  bgStyle: BrandBgStyle;
  fontPair: BrandFontPair;
  themePreset?: BrandThemePreset;
  handle: string;
  ctaFooter: string;
  initials?: string;
  logoDataUrl?: string;
}

export interface CreateBrandKitInput {
  name: string;
  handle: string;
  initials?: string;
  logoDataUrl?: string;
  accent?: string;
  secondaryAccent?: string;
  bgHex?: string;
  surfaceHex?: string;
  bgStyle?: BrandBgStyle;
  fontPair?: BrandFontPair;
  themePreset?: BrandThemePreset;
  ctaFooter?: string;
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  isDefault?: boolean;
}

export interface UpdateBrandKitInput {
  name?: string;
  handle?: string;
  initials?: string;
  logoDataUrl?: string;
  accent?: string;
  secondaryAccent?: string;
  bgHex?: string;
  surfaceHex?: string;
  bgStyle?: BrandBgStyle;
  fontPair?: BrandFontPair;
  themePreset?: BrandThemePreset;
  ctaFooter?: string;
  instagramAccountId?: string | null;
  threadsAccountId?: string | null;
  isDefault?: boolean;
}

export type BrandKitErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'UNAVAILABLE'
  | 'CORRUPT'
  | 'QUOTA'
  | 'WRITE_FAILED';

export class BrandKitStoreError extends Error {
  readonly code: BrandKitErrorCode;
  readonly cause?: unknown;

  constructor(code: BrandKitErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'BrandKitStoreError';
    this.code = code;
    this.cause = cause;
  }
}

export interface BrandKitRepository {
  list(): Promise<BrandKit[]>;
  get(id: string): Promise<BrandKit | null>;
  create(input: CreateBrandKitInput): Promise<BrandKit>;
  update(id: string, input: UpdateBrandKitInput): Promise<BrandKit>;
  duplicate(id: string): Promise<BrandKit>;
  delete(id: string): Promise<void>;
  /** Optional raw record upsert preserving server/client timestamps for sync. */
  putRaw?(record: BrandKit): Promise<void>;
  clearAll(): Promise<void>;
}

export interface ContrastEvaluation {
  ratio: number;
  formattedRatio: string;
  passesAa: boolean;
  label: string;
}

const linearizeSrgbChannel = (channel255: number): number => {
  const srgb = channel255 / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
};

export const computeRelativeLuminance = (hex: string): number | null => {
  if (!isValidHexColor(hex)) return null;
  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * linearizeSrgbChannel(r) +
    0.7152 * linearizeSrgbChannel(g) +
    0.0722 * linearizeSrgbChannel(b)
  );
};

export const computeContrastRatio = (
  foregroundHex: string,
  backgroundHex: string,
): number | null => {
  const l1 = computeRelativeLuminance(foregroundHex);
  const l2 = computeRelativeLuminance(backgroundHex);
  if (l1 === null || l2 === null) return null;
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
};

export const evaluateContrastAa = (
  accentHex: string,
  bgHex: string,
): ContrastEvaluation | null => {
  const ratio = computeContrastRatio(accentHex, bgHex);
  if (ratio === null) return null;
  const passesAa = ratio >= 4.5;
  const displayed = passesAa ? ratio : Math.floor(ratio * 100) / 100;
  return {
    ratio,
    formattedRatio: `${displayed.toFixed(2)}:1`,
    passesAa,
    label: passesAa ? 'AA ✓' : 'Low (< 4.5:1)',
  };
};

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const VALID_BG_STYLES = new Set<BrandBgStyle>(['solid', 'grid', 'radial']);
const VALID_FONT_PAIRS = new Set<BrandFontPair>(['space-jetbrains', 'system-mono', 'editorial-mono']);
const VALID_THEME_PRESETS = new Set<BrandThemePreset>(['obsidian-bento', 'matte-dark', 'editorial-paper']);
const SAFE_LOGO_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const LEGACY_GIF_DATA_URL_RE = /^data:image\/gif;base64,/i;
const UTF8_ENCODER = new TextEncoder();

const getUtf8ByteLength = (value: string): number => UTF8_ENCODER.encode(value).byteLength;

export const getSafeLogoDataUrl = (raw: unknown): string | undefined => {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!SAFE_LOGO_DATA_URL_RE.test(trimmed)) return undefined;
  if (getUtf8ByteLength(trimmed) > MAX_BRAND_LOGO_DATA_URL_BYTES) return undefined;
  return trimmed;
};

export const FONT_PAIR_OPTIONS: ReadonlyArray<{
  value: BrandFontPair;
  label: string;
  headingFamily: string;
  monoFamily: string;
}> = [
  {
    value: 'space-jetbrains',
    label: 'Space Grotesk + JetBrains Mono',
    headingFamily: "'Space Grotesk', 'Segoe UI', system-ui, sans-serif",
    monoFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  },
  {
    value: 'system-mono',
    label: 'System Sans + UI Monospace',
    headingFamily: "'Segoe UI', system-ui, -apple-system, sans-serif",
    monoFamily: "ui-monospace, 'Cascadia Code', Menlo, monospace",
  },
  {
    value: 'editorial-mono',
    label: 'Editorial Serif + JetBrains Mono',
    headingFamily: "'Lora', Georgia, 'Times New Roman', serif",
    monoFamily: "'JetBrains Mono', ui-monospace, Menlo, monospace",
  },
];

export const BG_STYLE_OPTIONS: ReadonlyArray<{ value: BrandBgStyle; label: string }> = [
  { value: 'radial', label: 'Radial Glow' },
  { value: 'grid', label: 'IDE Grid' },
  { value: 'solid', label: 'Solid Matte' },
];

export const DEFAULT_BRAND_KIT: BrandKit = {
  version: BRAND_KIT_SCHEMA_VERSION,
  id: DEFAULT_BRAND_KIT_ID,
  name: 'Go-AI Tech Neon',
  handle: '@golang_verse',
  initials: 'GA',
  accent: '#00ADD8',
  secondaryAccent: '#8B5CF6',
  bgHex: '#0B0F19',
  surfaceHex: '#1E293B',
  bgStyle: 'radial',
  fontPair: 'space-jetbrains',
  themePreset: 'obsidian-bento',
  ctaFooter: 'Swipe →',
  isDefault: true,
  createdAt: '2026-12-25T00:00:00.000Z',
  updatedAt: '2026-12-25T00:00:00.000Z',
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const isValidHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR_RE.test(value.trim());

export const normalizeHexColor = (value: unknown, fallback: string, fieldLabel: string): string => {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !HEX_COLOR_RE.test(value.trim())) {
    throw new BrandKitStoreError(
      'VALIDATION',
      `${fieldLabel} must be a 6-digit hex color (for example, #00ADD8).`,
    );
  }
  return value.trim().toUpperCase();
};

export const resolveSafeBackgroundHex = (value: unknown, fallback = DEFAULT_SLIDE_BACKGROUND): string =>
  isValidHexColor(value) ? value.trim().toUpperCase() : fallback;

export const normalizeBrandKitName = (raw: unknown): string => {
  if (typeof raw !== 'string') {
    throw new BrandKitStoreError('VALIDATION', 'Brand Kit name must be text.');
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new BrandKitStoreError('VALIDATION', 'Enter a Brand Kit name before saving.');
  }
  return trimmed;
};

export const deriveBrandInitials = (name: string, handle = ''): string => {
  const source = name.trim() || handle.replace(/^@/, '').trim() || 'BK';
  const words = source.split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const normalizeCtaFooter = (raw: unknown, fallback: string): string => {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw !== 'string') {
    throw new BrandKitStoreError('VALIDATION', 'CTA footer must be text.');
  }
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (trimmed.length > MAX_CTA_FOOTER_LENGTH) {
    throw new BrandKitStoreError(
      'VALIDATION',
      `CTA footer must be at most ${MAX_CTA_FOOTER_LENGTH} characters.`,
    );
  }
  return trimmed;
};

export const validateLogoDataUrl = (raw: unknown): string | undefined => {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') {
    throw new BrandKitStoreError('VALIDATION', 'Logo must be a PNG, JPEG, or WebP image data URL.');
  }
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!SAFE_LOGO_DATA_URL_RE.test(trimmed)) {
    throw new BrandKitStoreError(
      'VALIDATION',
      'Logo must be a PNG, JPEG, or WebP image data URL.',
    );
  }
  if (getUtf8ByteLength(trimmed) > MAX_BRAND_LOGO_DATA_URL_BYTES) {
    throw new BrandKitStoreError(
      'VALIDATION',
      'Logo image exceeds the 512 KB local size cap. Choose a smaller image.',
    );
  }
  return trimmed;
};

const generateBrandKitId = (): string => {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `kit_${globalThis.crypto.randomUUID()}`;
  }
  return `kit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

export const buildNewBrandKitRecord = (
  input: CreateBrandKitInput,
  options: { idFactory?: () => string; nowFactory?: () => string } = {},
): BrandKit => {
  const name = normalizeBrandKitName(input.name);
  const handle = typeof input.handle === 'string' && input.handle.trim()
    ? input.handle.trim()
    : DEFAULT_BRAND_KIT.handle;
  const accent = normalizeHexColor(input.accent, DEFAULT_BRAND_KIT.accent, 'Primary accent');
  const secondaryAccent = normalizeHexColor(
    input.secondaryAccent,
    DEFAULT_BRAND_KIT.secondaryAccent,
    'Secondary accent',
  );
  const bgHex = normalizeHexColor(input.bgHex, DEFAULT_BRAND_KIT.bgHex, 'Background color');
  const surfaceHex = normalizeHexColor(input.surfaceHex, DEFAULT_BRAND_KIT.surfaceHex, 'Surface color');
  const bgStyle: BrandBgStyle = input.bgStyle ?? DEFAULT_BRAND_KIT.bgStyle;
  if (!VALID_BG_STYLES.has(bgStyle)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported background style: ${String(bgStyle)}.`);
  }
  const fontPair: BrandFontPair = input.fontPair ?? DEFAULT_BRAND_KIT.fontPair;
  if (!VALID_FONT_PAIRS.has(fontPair)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported font pair: ${String(fontPair)}.`);
  }
  const themePreset: BrandThemePreset = input.themePreset ?? 'obsidian-bento';
  if (!VALID_THEME_PRESETS.has(themePreset)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported theme preset: ${String(themePreset)}.`);
  }
  const logoDataUrl = validateLogoDataUrl(input.logoDataUrl);
  const initials =
    typeof input.initials === 'string' && input.initials.trim()
      ? input.initials.trim().slice(0, 4).toUpperCase()
      : deriveBrandInitials(name, handle);
  const ctaFooter = normalizeCtaFooter(input.ctaFooter, DEFAULT_BRAND_KIT.ctaFooter);
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();
  const id = (options.idFactory ?? generateBrandKitId)();

  const record: BrandKit = {
    version: BRAND_KIT_SCHEMA_VERSION,
    id,
    name,
    handle,
    initials,
    accent,
    secondaryAccent,
    bgHex,
    surfaceHex,
    bgStyle,
    fontPair,
    themePreset,
    ctaFooter,
    isDefault: Boolean(input.isDefault),
    createdAt: now,
    updatedAt: now,
  };

  if (logoDataUrl !== undefined) {
    record.logoDataUrl = logoDataUrl;
  }
  if (input.instagramAccountId !== undefined) {
    const cleaned =
      typeof input.instagramAccountId === 'string' ? input.instagramAccountId.trim() : null;
    record.instagramAccountId = cleaned && cleaned.length > 0 ? cleaned : null;
  }
  if (input.threadsAccountId !== undefined) {
    const cleaned =
      typeof input.threadsAccountId === 'string' ? input.threadsAccountId.trim() : null;
    record.threadsAccountId = cleaned && cleaned.length > 0 ? cleaned : null;
  }

  return record;
};

export const buildDuplicateBrandKitRecord = (
  source: BrandKit,
  options: { idFactory?: () => string; nowFactory?: () => string } = {},
): BrandKit => {
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();
  const id = (options.idFactory ?? generateBrandKitId)();
  const copy: BrandKit = {
    version: BRAND_KIT_SCHEMA_VERSION,
    id,
    name: `${source.name} (Copy)`,
    handle: source.handle,
    initials: source.initials,
    accent: source.accent,
    secondaryAccent: source.secondaryAccent,
    bgHex: source.bgHex,
    surfaceHex: source.surfaceHex,
    bgStyle: source.bgStyle,
    fontPair: source.fontPair,
    themePreset: source.themePreset ?? 'obsidian-bento',
    ctaFooter: source.ctaFooter,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };
  if (source.logoDataUrl !== undefined) {
    copy.logoDataUrl = source.logoDataUrl;
  }
  if (source.instagramAccountId !== undefined) {
    copy.instagramAccountId = source.instagramAccountId;
  }
  if (source.threadsAccountId !== undefined) {
    copy.threadsAccountId = source.threadsAccountId;
  }
  return copy;
};

export const applyBrandKitUpdate = (
  existing: BrandKit,
  input: UpdateBrandKitInput,
  options: { nowFactory?: () => string } = {},
): BrandKit => {
  const name = input.name !== undefined ? normalizeBrandKitName(input.name) : existing.name;
  const handle =
    input.handle !== undefined
      ? input.handle.trim() || DEFAULT_BRAND_KIT.handle
      : existing.handle;
  const accent =
    input.accent !== undefined
      ? normalizeHexColor(input.accent, existing.accent, 'Primary accent')
      : existing.accent;
  const secondaryAccent =
    input.secondaryAccent !== undefined
      ? normalizeHexColor(input.secondaryAccent, existing.secondaryAccent, 'Secondary accent')
      : existing.secondaryAccent;
  const bgHex =
    input.bgHex !== undefined
      ? normalizeHexColor(input.bgHex, existing.bgHex, 'Background color')
      : existing.bgHex;
  const surfaceHex =
    input.surfaceHex !== undefined
      ? normalizeHexColor(input.surfaceHex, existing.surfaceHex, 'Surface color')
      : existing.surfaceHex;
  const bgStyle: BrandBgStyle = input.bgStyle ?? existing.bgStyle;
  if (!VALID_BG_STYLES.has(bgStyle)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported background style: ${String(bgStyle)}.`);
  }
  const fontPair: BrandFontPair = input.fontPair ?? existing.fontPair;
  if (!VALID_FONT_PAIRS.has(fontPair)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported font pair: ${String(fontPair)}.`);
  }
  const themePreset: BrandThemePreset = input.themePreset ?? existing.themePreset ?? 'obsidian-bento';
  if (!VALID_THEME_PRESETS.has(themePreset)) {
    throw new BrandKitStoreError('VALIDATION', `Unsupported theme preset: ${String(themePreset)}.`);
  }
  const logoDataUrl =
    input.logoDataUrl !== undefined ? validateLogoDataUrl(input.logoDataUrl) : existing.logoDataUrl;
  const initials =
    input.initials !== undefined
      ? input.initials.trim().slice(0, 4).toUpperCase() || deriveBrandInitials(name, handle)
      : existing.initials;
  const ctaFooter =
    input.ctaFooter !== undefined
      ? normalizeCtaFooter(input.ctaFooter, DEFAULT_BRAND_KIT.ctaFooter)
      : existing.ctaFooter;
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();

  const updated: BrandKit = {
    ...existing,
    version: BRAND_KIT_SCHEMA_VERSION,
    name,
    handle,
    initials,
    accent,
    secondaryAccent,
    bgHex,
    surfaceHex,
    bgStyle,
    fontPair,
    themePreset,
    ctaFooter,
    isDefault: input.isDefault !== undefined ? Boolean(input.isDefault) : existing.isDefault,
    updatedAt: now,
  };

  if (logoDataUrl !== undefined) {
    updated.logoDataUrl = logoDataUrl;
  } else {
    delete updated.logoDataUrl;
  }
  if (input.instagramAccountId !== undefined) {
    const cleaned =
      typeof input.instagramAccountId === 'string' ? input.instagramAccountId.trim() : null;
    updated.instagramAccountId = cleaned && cleaned.length > 0 ? cleaned : null;
  }
  if (input.threadsAccountId !== undefined) {
    const cleaned =
      typeof input.threadsAccountId === 'string' ? input.threadsAccountId.trim() : null;
    updated.threadsAccountId = cleaned && cleaned.length > 0 ? cleaned : null;
  }

  return updated;
};

export const validateBrandKitRecord = (raw: unknown): BrandKit => {
  if (!isPlainObject(raw)) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit store contains a malformed record.');
  }
  if (raw.version !== BRAND_KIT_SCHEMA_VERSION) {
    throw new BrandKitStoreError('CORRUPT', `Unsupported Brand Kit schema version (${String(raw.version)}).`);
  }
  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record is missing a valid id.');
  }
  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record is missing a valid name.');
  }
  if (typeof raw.handle !== 'string' || typeof raw.initials !== 'string' || typeof raw.ctaFooter !== 'string') {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record is missing required text fields.');
  }
  if (
    !isValidHexColor(raw.accent) ||
    !isValidHexColor(raw.secondaryAccent) ||
    !isValidHexColor(raw.bgHex) ||
    !isValidHexColor(raw.surfaceHex)
  ) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record contains invalid hex colors.');
  }
  if (!VALID_BG_STYLES.has(raw.bgStyle as BrandBgStyle)) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record contains an invalid bgStyle.');
  }
  if (!VALID_FONT_PAIRS.has(raw.fontPair as BrandFontPair)) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record contains an invalid fontPair.');
  }
  if (raw.themePreset !== undefined && raw.themePreset !== null && !VALID_THEME_PRESETS.has(raw.themePreset as BrandThemePreset)) {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record contains an invalid themePreset.');
  }
  if (typeof raw.isDefault !== 'boolean') {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record is missing isDefault boolean.');
  }
  if (typeof raw.createdAt !== 'string' || typeof raw.updatedAt !== 'string') {
    throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit record is missing valid timestamps.');
  }
  let sanitizedLogoDataUrl: string | undefined;
  if (raw.logoDataUrl !== undefined) {
    if (
      typeof raw.logoDataUrl === 'string' &&
      LEGACY_GIF_DATA_URL_RE.test(raw.logoDataUrl.trim())
    ) {
      sanitizedLogoDataUrl = undefined;
    } else {
      try {
        sanitizedLogoDataUrl = validateLogoDataUrl(raw.logoDataUrl);
      } catch (err: unknown) {
        throw new BrandKitStoreError(
          'CORRUPT',
          err instanceof Error ? err.message : 'Saved Brand Kit record contains an invalid logo.',
          err,
        );
      }
    }
  }

  const record: BrandKit = {
    version: BRAND_KIT_SCHEMA_VERSION,
    id: raw.id,
    name: raw.name,
    handle: raw.handle,
    initials: raw.initials,
    accent: raw.accent.toUpperCase(),
    secondaryAccent: raw.secondaryAccent.toUpperCase(),
    bgHex: raw.bgHex.toUpperCase(),
    surfaceHex: raw.surfaceHex.toUpperCase(),
    bgStyle: raw.bgStyle as BrandBgStyle,
    fontPair: raw.fontPair as BrandFontPair,
    themePreset: (raw.themePreset as BrandThemePreset | undefined) ?? 'obsidian-bento',
    ctaFooter: raw.ctaFooter.trim(),
    isDefault: raw.isDefault,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (sanitizedLogoDataUrl !== undefined) {
    record.logoDataUrl = sanitizedLogoDataUrl;
  }
  if (
    raw.instagramAccountId !== undefined &&
    raw.instagramAccountId !== null &&
    typeof raw.instagramAccountId !== 'string'
  ) {
    throw new BrandKitStoreError(
      'CORRUPT',
      'Saved Brand Kit record contains an invalid instagramAccountId.',
    );
  }
  if (raw.instagramAccountId === null) {
    record.instagramAccountId = null;
  } else if (typeof raw.instagramAccountId === 'string' && raw.instagramAccountId.trim()) {
    record.instagramAccountId = raw.instagramAccountId.trim();
  }
  if (
    raw.threadsAccountId !== undefined &&
    raw.threadsAccountId !== null &&
    typeof raw.threadsAccountId !== 'string'
  ) {
    throw new BrandKitStoreError(
      'CORRUPT',
      'Saved Brand Kit record contains an invalid threadsAccountId.',
    );
  }
  if (raw.threadsAccountId === null) {
    record.threadsAccountId = null;
  } else if (typeof raw.threadsAccountId === 'string' && raw.threadsAccountId.trim()) {
    record.threadsAccountId = raw.threadsAccountId.trim();
  }

  return record;
};

export const extractBrandKitTokens = (kit: BrandKit): BrandKitTokens => {
  const safeLogo = getSafeLogoDataUrl(kit.logoDataUrl);
  const tokens: BrandKitTokens = {
    bgHex: kit.bgHex,
    surfaceHex: kit.surfaceHex,
    accent: kit.accent,
    secondaryAccent: kit.secondaryAccent,
    bgStyle: kit.bgStyle,
    fontPair: kit.fontPair,
    themePreset: kit.themePreset ?? 'obsidian-bento',
    handle: kit.handle,
    ctaFooter: kit.ctaFooter,
    initials: kit.initials,
  };
  if (safeLogo !== undefined) {
    tokens.logoDataUrl = safeLogo;
  }
  return tokens;
};

export const resolveActiveBrandKit = (
  kits: readonly BrandKit[],
  brandKitId?: string | null,
): BrandKit => {
  if (brandKitId && brandKitId !== DEFAULT_BRAND_KIT_ID) {
    const matched = kits.find((kit) => kit.id === brandKitId);
    if (matched) return matched;
  }
  if (brandKitId === DEFAULT_BRAND_KIT_ID) {
    return DEFAULT_BRAND_KIT;
  }
  const flaggedDefault = kits.find((kit) => kit.isDefault);
  return flaggedDefault ?? DEFAULT_BRAND_KIT;
};

const getFontPairMeta = (fontPair: BrandFontPair) =>
  FONT_PAIR_OPTIONS.find((item) => item.value === fontPair) ?? FONT_PAIR_OPTIONS[0];

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = resolveSafeBackgroundHex(hex, DEFAULT_SLIDE_BACKGROUND).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

/**
 * Generates CSS variables scoped strictly to `#slide-N` (`.slide-inner`).
 * Never writes to `:root` so Studio workspace shell tokens stay intact.
 * Uses `rgba(...)` rather than `color-mix(...)` for html2canvas 1.4.x compatibility.
 */
export const buildBrandKitSlideCssVars = (tokens: BrandKitTokens): Record<string, string> => {
  const font = getFontPairMeta(tokens.fontPair);
  const preset = getThemePresetOption(tokens.themePreset);
  const isLight = preset.value === 'editorial-paper';
  const isMatte = preset.value === 'matte-dark';
  return {
    '--color-primary': tokens.bgHex,
    '--color-secondary': tokens.surfaceHex,
    '--color-tertiary': tokens.accent,
    '--color-neon-ai': tokens.secondaryAccent,
    '--color-neutral-bright': preset.inkHex,
    '--color-neutral-muted': preset.mutedInkHex,
    '--surface-canvas': tokens.bgHex,
    '--surface-card': tokens.surfaceHex,
    '--surface-card-accent': isLight ? '#EFECE4' : isMatte ? '#181C24' : '#0F1C2E',
    '--surface-code': isLight ? '#FBFAF7' : isMatte ? '#0F1218' : '#0F141F',
    '--surface-code-bar': isLight ? '#EDEAE2' : isMatte ? '#161A22' : '#111827',
    '--border-hairline': preset.borderHex,
    '--ink-primary': preset.inkHex,
    '--ink-body': isLight ? '#1F2937' : isMatte ? '#D1D5DB' : '#E2E8F0',
    '--ink-muted': preset.mutedInkHex,
    '--radius-card': isMatte ? '8px' : isLight ? '10px' : '14px',
    '--radius-code': isMatte ? '8px' : isLight ? '10px' : '12px',
    '--radius-sm': isMatte || isLight ? '6px' : '8px',
    '--type-hero': '6.4rem',
    '--type-h1': '3.2rem',
    '--type-h2': '2.25rem',
    '--type-body': '1.55rem',
    '--type-body-lg': '1.65rem',
    '--type-code': '1.5rem',
    '--type-label': '1.25rem',
    '--type-meta': '1.15rem',
    '--grid-line-color': isLight ? 'rgba(17, 19, 24, 0.055)' : 'rgba(255, 255, 255, 0.036)',
    '--diagram-node-fill': tokens.surfaceHex,
    '--diagram-node-stroke': isLight ? '#BFB8A8' : isMatte ? '#2E3440' : '#334155',
    '--diagram-edge': tokens.accent,
    '--diagram-pill-bg': tokens.bgHex,
    '--diagram-ink': preset.inkHex,
    '--diagram-muted': preset.mutedInkHex,
    '--diff-add-bg': isLight ? 'rgba(22, 163, 74, 0.12)' : 'rgba(52, 211, 153, 0.14)',
    '--diff-add-accent': isLight ? '#15803D' : '#34D399',
    '--diff-del-bg': isLight ? 'rgba(220, 38, 38, 0.10)' : 'rgba(248, 113, 113, 0.14)',
    '--diff-del-accent': isLight ? '#B91C1C' : '#F87171',
    '--focus-line-bg': hexToRgba(tokens.accent, isLight ? 0.09 : 0.11),
    '--font-headings': font.headingFamily,
    '--font-body': font.headingFamily,
    '--font-mono': font.monoFamily,
    '--brand-radial-primary': hexToRgba(tokens.accent, isLight ? 0.14 : 0.24),
    '--brand-radial-secondary': hexToRgba(tokens.secondaryAccent, isLight ? 0.1 : 0.22),
  };
};

export const sortBrandKits = (kits: readonly BrandKit[]): BrandKit[] =>
  kits.slice().sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    const diff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (Number.isFinite(diff) && diff !== 0) return diff;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

export const mapBrandKitStorageError = (
  err: unknown,
  context: 'read' | 'write' | 'open',
): BrandKitStoreError => {
  if (err instanceof BrandKitStoreError) return err;

  const name =
    err && typeof err === 'object' && 'name' in err && typeof err.name === 'string'
      ? err.name
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'number'
      ? err.code
      : null;
  const message = err instanceof Error ? err.message : String(err ?? 'Unknown storage error');

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    /quota/i.test(message)
  ) {
    return new BrandKitStoreError(
      'QUOTA',
      'Browser storage quota exceeded while saving Brand Kit. Existing kits and drafts are safe.',
      err,
    );
  }
  if (context === 'open' || name === 'SecurityError' || name === 'InvalidStateError') {
    return new BrandKitStoreError(
      'UNAVAILABLE',
      `IndexedDB Brand Kit storage is unavailable (${message}). Falling back to Go-AI Tech Neon.`,
      err,
    );
  }
  if (context === 'read') {
    return new BrandKitStoreError('CORRUPT', `Could not read Brand Kits from IndexedDB (${message}).`, err);
  }
  return new BrandKitStoreError(
    'WRITE_FAILED',
    `Could not save Brand Kit to IndexedDB (${message}). Existing kits and drafts are intact.`,
    err,
  );
};

export interface InMemoryBrandKitRepositoryOptions {
  backingStore?: Map<string, unknown>;
  idFactory?: () => string;
  nowFactory?: () => string;
  unavailableError?: unknown;
  throwOnWrite?: unknown;
}

export const createInMemoryBrandKitRepository = (
  options: InMemoryBrandKitRepositoryOptions = {},
): BrandKitRepository => {
  const store = options.backingStore ?? new Map<string, unknown>();

  const ensureAvailable = () => {
    if (options.unavailableError !== undefined) {
      throw mapBrandKitStorageError(options.unavailableError, 'open');
    }
  };
  const ensureWritable = () => {
    if (options.throwOnWrite !== undefined) {
      throw mapBrandKitStorageError(options.throwOnWrite, 'write');
    }
  };

  return {
    async list() {
      ensureAvailable();
      const kits: BrandKit[] = [];
      for (const raw of store.values()) {
        kits.push(validateBrandKitRecord(raw));
      }
      return sortBrandKits(kits);
    },

    async get(id: string) {
      ensureAvailable();
      if (!store.has(id)) return null;
      return validateBrandKitRecord(store.get(id));
    },

    async create(input: CreateBrandKitInput) {
      ensureAvailable();
      const record = buildNewBrandKitRecord(input, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(record.id, { ...record });
      return { ...record };
    },

    async update(id: string, input: UpdateBrandKitInput) {
      ensureAvailable();
      if (!store.has(id)) {
        throw new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`);
      }
      const existing = validateBrandKitRecord(store.get(id));
      const updated = applyBrandKitUpdate(existing, input, {
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(id, { ...updated });
      return { ...updated };
    },

    async duplicate(id: string) {
      ensureAvailable();
      let source: BrandKit;
      if (id === DEFAULT_BRAND_KIT_ID && !store.has(id)) {
        source = DEFAULT_BRAND_KIT;
      } else if (store.has(id)) {
        source = validateBrandKitRecord(store.get(id));
      } else {
        throw new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`);
      }
      const copy = buildDuplicateBrandKitRecord(source, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(copy.id, { ...copy });
      return { ...copy };
    },

    async delete(id: string) {
      ensureAvailable();
      if (id === DEFAULT_BRAND_KIT_ID) {
        throw new BrandKitStoreError(
          'VALIDATION',
          'The built-in Go-AI Tech Neon Brand Kit cannot be deleted.',
        );
      }
      if (!store.has(id)) {
        throw new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`);
      }
      if (store.size <= 1) {
        throw new BrandKitStoreError(
          'VALIDATION',
          'At least one saved Brand Kit must remain.',
        );
      }
      ensureWritable();
      store.delete(id);
    },

    async clearAll() {
      ensureAvailable();
      ensureWritable();
      store.clear();
    },
  };
};

export interface IndexedDbBrandKitRepositoryOptions {
  dbName?: string;
  storeName?: string;
  idbFactory?: IDBFactory | null;
  idFactory?: () => string;
  nowFactory?: () => string;
}

const openBrandKitsDatabase = (
  idbFactory: IDBFactory,
  dbName: string,
  storeName: string,
): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = idbFactory.open(dbName, BRAND_KITS_DB_VERSION);
    } catch (err: unknown) {
      reject(mapBrandKitStorageError(err, 'open'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(mapBrandKitStorageError(request.error, 'open'));
    request.onblocked = () =>
      reject(
        new BrandKitStoreError(
          'UNAVAILABLE',
          'IndexedDB Brand Kit storage is blocked by another tab. Close other tabs and retry.',
        ),
      );
  });

export const createIndexedDbBrandKitRepository = (
  options: IndexedDbBrandKitRepositoryOptions = {},
): BrandKitRepository => {
  const dbName = options.dbName ?? BRAND_KITS_DB_NAME;
  const storeName = options.storeName ?? BRAND_KITS_STORE_NAME;

  const getFactory = (): IDBFactory => {
    if (options.idbFactory === null) {
      throw new BrandKitStoreError(
        'UNAVAILABLE',
        'IndexedDB is unavailable in this browser context. Falling back to Go-AI Tech Neon.',
      );
    }
    const resolved =
      options.idbFactory ?? (typeof globalThis.indexedDB !== 'undefined' ? globalThis.indexedDB : undefined);
    if (!resolved) {
      throw new BrandKitStoreError(
        'UNAVAILABLE',
        'IndexedDB is unavailable in this browser context. Falling back to Go-AI Tech Neon.',
      );
    }
    return resolved;
  };

  let dbPromise: Promise<IDBDatabase> | null = null;
  const resetDbCache = () => {
    dbPromise = null;
  };
  const getDb = async (): Promise<IDBDatabase> => {
    const factory = getFactory();
    if (!dbPromise) {
      dbPromise = openBrandKitsDatabase(factory, dbName, storeName)
        .then((db) => {
          db.onversionchange = () => {
            resetDbCache();
            try {
              db.close();
            } catch {
              // Ignore close errors during version change
            }
          };
          db.onclose = () => {
            resetDbCache();
          };
          return db;
        })
        .catch((err) => {
          resetDbCache();
          throw err;
        });
    }
    return dbPromise;
  };

  const runRead = async <T>(fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeName, 'readonly');
      } catch (err: unknown) {
        reject(mapBrandKitStorageError(err, 'open'));
        return;
      }
      let req: IDBRequest<T>;
      try {
        req = fn(tx.objectStore(storeName));
      } catch (err: unknown) {
        reject(mapBrandKitStorageError(err, 'read'));
        return;
      }
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(mapBrandKitStorageError(req.error, 'read'));
      tx.onabort = () => reject(mapBrandKitStorageError(tx.error ?? req.error, 'read'));
    });
  };

  const runWrite = async (fn: (store: IDBObjectStore) => void): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeName, 'readwrite');
      } catch (err: unknown) {
        reject(mapBrandKitStorageError(err, 'open'));
        return;
      }
      let settled = false;
      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        reject(mapBrandKitStorageError(err, 'write'));
      };
      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'));
      try {
        fn(tx.objectStore(storeName));
      } catch (err: unknown) {
        try {
          tx.abort();
        } catch {
          // Ignore abort errors after synchronous failure
        }
        fail(err);
      }
    });
  };

  return {
    async list() {
      const rawItems = await runRead<unknown[]>((store) => store.getAll());
      if (!Array.isArray(rawItems)) {
        throw new BrandKitStoreError('CORRUPT', 'Saved Brand Kit store returned an unexpected structure.');
      }
      return sortBrandKits(rawItems.map((item) => validateBrandKitRecord(item)));
    },

    async get(id: string) {
      const raw = await runRead<unknown>((store) => store.get(id));
      if (raw === undefined || raw === null) return null;
      return validateBrandKitRecord(raw);
    },

    async create(input: CreateBrandKitInput) {
      const record = buildNewBrandKitRecord(input, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      await runWrite((store) => {
        store.add(record);
      });
      return { ...record };
    },

    async update(id: string, input: UpdateBrandKitInput) {
      const db = await getDb();
      return new Promise<BrandKit>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapBrandKitStorageError(err, 'open'));
          return;
        }
        let settled = false;
        let updatedRecord: BrandKit | null = null;
        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapBrandKitStorageError(err, context));
        };
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          if (!updatedRecord) {
            reject(new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`));
            return;
          }
          resolve({ ...updatedRecord });
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getReq: IDBRequest<unknown>;
        try {
          store = tx.objectStore(storeName);
          getReq = store.get(id);
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(err, 'write');
          return;
        }

        getReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getReq.error, 'read');
        };

        getReq.onsuccess = () => {
          const raw = getReq.result;
          if (raw === undefined || raw === null) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`));
            return;
          }
          try {
            const existing = validateBrandKitRecord(raw);
            updatedRecord = applyBrandKitUpdate(existing, input, {
              nowFactory: options.nowFactory,
            });
            store.put(updatedRecord);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, err instanceof BrandKitStoreError && err.code === 'CORRUPT' ? 'read' : 'write');
          }
        };
      });
    },

    async duplicate(id: string) {
      if (id === DEFAULT_BRAND_KIT_ID) {
        const copy = buildDuplicateBrandKitRecord(DEFAULT_BRAND_KIT, {
          idFactory: options.idFactory,
          nowFactory: options.nowFactory,
        });
        await runWrite((store) => {
          store.add(copy);
        });
        return { ...copy };
      }

      const db = await getDb();
      return new Promise<BrandKit>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapBrandKitStorageError(err, 'open'));
          return;
        }
        let settled = false;
        let copyRecord: BrandKit | null = null;
        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapBrandKitStorageError(err, context));
        };
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          if (!copyRecord) {
            reject(new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`));
            return;
          }
          resolve({ ...copyRecord });
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getReq: IDBRequest<unknown>;
        try {
          store = tx.objectStore(storeName);
          getReq = store.get(id);
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(err, 'write');
          return;
        }

        getReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getReq.error, 'read');
        };

        getReq.onsuccess = () => {
          const raw = getReq.result;
          if (raw === undefined || raw === null) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`));
            return;
          }
          try {
            const source = validateBrandKitRecord(raw);
            copyRecord = buildDuplicateBrandKitRecord(source, {
              idFactory: options.idFactory,
              nowFactory: options.nowFactory,
            });
            store.add(copyRecord);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, err instanceof BrandKitStoreError && err.code === 'CORRUPT' ? 'read' : 'write');
          }
        };
      });
    },

    async delete(id: string) {
      if (id === DEFAULT_BRAND_KIT_ID) {
        throw new BrandKitStoreError(
          'VALIDATION',
          'The built-in Go-AI Tech Neon Brand Kit cannot be deleted.',
        );
      }

      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapBrandKitStorageError(err, 'open'));
          return;
        }
        let settled = false;
        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapBrandKitStorageError(err, context));
        };
        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getAllReq: IDBRequest<unknown[]>;
        try {
          store = tx.objectStore(storeName);
          getAllReq = store.getAll();
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(err, 'write');
          return;
        }

        getAllReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getAllReq.error, 'read');
        };

        getAllReq.onsuccess = () => {
          const all = Array.isArray(getAllReq.result) ? getAllReq.result : [];
          const hasTarget = all.some(
            (item) => item && typeof item === 'object' && 'id' in item && item.id === id,
          );
          if (!hasTarget) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new BrandKitStoreError('NOT_FOUND', `Brand Kit "${id}" was not found.`));
            return;
          }
          if (all.length <= 1) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(
              new BrandKitStoreError(
                'VALIDATION',
                'At least one saved Brand Kit must remain.',
              ),
            );
            return;
          }
          try {
            store.delete(id);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, 'write');
          }
        };
      });
    },

    async putRaw(record) {
      await runWrite((store) => {
        store.put(record);
      });
    },

    async clearAll() {
      await runWrite((store) => {
        store.clear();
      });
    },
  };
};

let defaultBrandKitRepository: BrandKitRepository | null = null;

export const getDefaultBrandKitRepository = (): BrandKitRepository => {
  if (!defaultBrandKitRepository) {
    defaultBrandKitRepository = createIndexedDbBrandKitRepository();
  }
  return defaultBrandKitRepository;
};
