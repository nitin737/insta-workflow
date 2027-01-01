export interface AutoGeneratorHandoff {
  pillar?: string;
  tone?: string;
  repoUrl?: string;
}

export interface AutoGeneratorFieldState {
  repoUrl: string;
  pillar: string;
  tone: string;
}

export type AutoHandoffFieldKey = keyof AutoGeneratorFieldState;

export interface AppliedAutoHandoffResult extends AutoGeneratorFieldState {
  appliedFields: AutoHandoffFieldKey[];
}

export interface BreakdownRow {
  key: string;
  score: number;
  percentOfMax: number;
  deltaFromMean: number;
  isTop: boolean;
  isRecommended: boolean;
}

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizeOptionalField = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

/**
 * Builds a sanitized `/auto` router handoff payload containing only trimmed,
 * non-blank fields. Returns `null` when no field has a usable value.
 * Reused by Story 6.1 (recommended pillar) and Story 6.2 (discovery candidate).
 */
export const buildAutoHandoffState = (
  input: AutoGeneratorHandoff,
): AutoGeneratorHandoff | null => {
  const pillar = normalizeOptionalField(input.pillar);
  const tone = normalizeOptionalField(input.tone);
  const repoUrl = normalizeOptionalField(input.repoUrl);

  if (!pillar && !tone && !repoUrl) {
    return null;
  }

  const state: AutoGeneratorHandoff = {};
  if (pillar) state.pillar = pillar;
  if (tone) state.tone = tone;
  if (repoUrl) state.repoUrl = repoUrl;
  return state;
};

/**
 * Safely parses unknown React Router `location.state` into a sanitized
 * `AutoGeneratorHandoff`, ignoring malformed or blank values.
 */
export const parseAutoHandoffState = (raw: unknown): AutoGeneratorHandoff | null => {
  if (!isPlainRecord(raw)) {
    return null;
  }
  return buildAutoHandoffState({
    pillar: typeof raw.pillar === 'string' ? raw.pillar : undefined,
    tone: typeof raw.tone === 'string' ? raw.tone : undefined,
    repoUrl: typeof raw.repoUrl === 'string' ? raw.repoUrl : undefined,
  });
};

/**
 * Applies only defined, non-blank handoff fields onto the generator's form
 * field values. Never touches slide JSON, active draft ID, or brand kit ID.
 */
export const applyAutoHandoffToFields = (
  current: AutoGeneratorFieldState,
  rawHandoff: unknown,
): AppliedAutoHandoffResult => {
  const handoff = parseAutoHandoffState(rawHandoff);
  if (!handoff) {
    return { ...current, appliedFields: [] };
  }

  const appliedFields: AutoHandoffFieldKey[] = [];
  let repoUrl = current.repoUrl;
  let pillar = current.pillar;
  let tone = current.tone;

  if (handoff.repoUrl) {
    repoUrl = handoff.repoUrl;
    appliedFields.push('repoUrl');
  }
  if (handoff.pillar) {
    pillar = handoff.pillar;
    appliedFields.push('pillar');
  }
  if (handoff.tone) {
    tone = handoff.tone;
    appliedFields.push('tone');
  }

  return { repoUrl, pillar, tone, appliedFields };
};

export const formatAutoHandoffNotice = (
  appliedFields: readonly AutoHandoffFieldKey[],
  values: AutoGeneratorFieldState,
): string | null => {
  if (appliedFields.length === 0) {
    return null;
  }

  const parts = appliedFields.map((field) => {
    switch (field) {
      case 'repoUrl':
        return `Repo "${values.repoUrl}"`;
      case 'pillar':
        return `Pillar "${values.pillar}"`;
      case 'tone':
        return `Tone "${values.tone}"`;
    }
  });

  return `Pre-filled ${parts.join(', ')} from Insights. Existing draft and Brand Kit remain unchanged.`;
};

const roundTwoDecimals = (value: number): number => Math.round(value * 100) / 100;

export const computeBreakdownMean = (
  scores: Readonly<Record<string, number>> | null | undefined,
): number | null => {
  if (!scores || typeof scores !== 'object') {
    return null;
  }
  const values = Object.values(scores).filter((v) => Number.isFinite(v));
  if (values.length === 0) {
    return null;
  }
  const sum = values.reduce((acc, value) => acc + value, 0);
  return roundTwoDecimals(sum / values.length);
};

export const hasValidPillarSamples = (
  scores: Readonly<Record<string, number>> | null | undefined,
): boolean => {
  if (!scores || typeof scores !== 'object') {
    return false;
  }
  return Object.entries(scores).some(
    ([key, value]) => key.trim().length > 0 && Number.isFinite(value),
  );
};

export const getTopBreakdownEntry = (
  scores: Readonly<Record<string, number>> | null | undefined,
): { key: string; score: number } | null => {
  const rows = buildBreakdownRows(scores);
  if (rows.length === 0) {
    return null;
  }
  return { key: rows[0].key, score: rows[0].score };
};

export const clampRingPercent = (score: number, maxScore: number): number => {
  if (!Number.isFinite(score) || !Number.isFinite(maxScore) || maxScore <= 0 || score <= 0) {
    return 0;
  }
  return Math.min(100, Math.max(0, (score / maxScore) * 100));
};

/**
 * Sorts engagement breakdown entries descending by score (tie-breaking
 * alphabetically by verbatim key) and derives display metadata.
 */
export const buildBreakdownRows = (
  scores: Readonly<Record<string, number>> | null | undefined,
  recommendedKey?: string,
): BreakdownRow[] => {
  if (!scores || typeof scores !== 'object') {
    return [];
  }
  const entries = Object.entries(scores).filter(([, value]) => Number.isFinite(value));
  if (entries.length === 0) {
    return [];
  }

  entries.sort(([keyA, scoreA], [keyB, scoreB]) => {
    if (scoreB !== scoreA) return scoreB - scoreA;
    return keyA.localeCompare(keyB);
  });

  const maxScore = Math.max(...entries.map(([, score]) => score));
  const mean = computeBreakdownMean(scores) ?? 0;

  return entries.map(([key, score], idx) => ({
    key,
    score: roundTwoDecimals(score),
    percentOfMax: Math.round(clampRingPercent(score, maxScore)),
    deltaFromMean: roundTwoDecimals(score - mean),
    isTop: idx === 0,
    isRecommended: recommendedKey !== undefined && key === recommendedKey,
  }));
};

export const formatEngagementScore = (score: number): string =>
  Number.isFinite(score) ? score.toFixed(2) : '0.00';

export const formatScoreDelta = (delta: number): string => {
  if (!Number.isFinite(delta) || delta === 0) {
    return '0.00 vs avg';
  }
  return `${delta > 0 ? '+' : ''}${delta.toFixed(2)} vs avg`;
};

export const DISCOVERY_QUICK_LANGS = [
  { key: 'go', label: 'Go', pillar: 'Go Bites' },
  { key: 'rust', label: 'Rust', pillar: 'Rust Systems' },
  { key: 'python', label: 'Python', pillar: 'AI Systems' },
  { key: 'java', label: 'Java', pillar: 'Java Systems' },
] as const;

export const GO_PILLAR_SUGGESTIONS = [
  'Go LLM',
  'Go Agents',
  'Go MCP',
  'Go RAG',
  'Go Vector DB',
  'Go Inference',
  'Go Web3',
  'Go EVM',
  'Go DeFi',
  'Go Nodes',
  'Go P2P',
  'Go Crypto',
  'Go Distributed',
  'Go Consensus',
  'Go eBPF',
  'Go K8s',
  'Go Networking',
  'Go Concurrency',
  'Go Perf',
  'Go CLI',
] as const;

export const DISCOVERY_PILLAR_SUGGESTIONS = [
  'Go Bites',
  'Rust Systems',
  'AI Systems',
  'Java Systems',
  'DevOps',
  ...GO_PILLAR_SUGGESTIONS,
] as const;

/**
 * Filters pillar combobox options. Returns the full list when `isFiltering` is
 * false (e.g., on focus/toggle while pre-filled with `"Go Bites"`) or when the
 * query is blank.
 */
export const filterPillarOptions = (
  options: readonly string[],
  query: string,
  isFiltering: boolean,
): readonly string[] => {
  if (!isFiltering) {
    return options;
  }
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return options;
  }
  return options.filter((option) => option.toLowerCase().includes(normalized));
};

export const DISCOVERY_TONE_OPTIONS = [
  { value: 'educational', label: 'Educational' },
  { value: 'punchy', label: 'Punchy' },
  { value: 'deep-dive', label: 'Deep Dive' },
  { value: 'storytelling', label: 'Storytelling' },
] as const;

export interface ToneSelectOption {
  value: string;
  label: string;
}

/**
 * Returns tone `<select>` options, appending a synced option when `currentTone`
 * is non-blank and not already present in `baseOptions`.
 */
export const buildToneSelectOptions = (
  currentTone: string,
  baseOptions: ReadonlyArray<ToneSelectOption> = DISCOVERY_TONE_OPTIONS,
): ReadonlyArray<ToneSelectOption> => {
  const trimmedTone = currentTone.trim();
  const hasMatch = baseOptions.some((option) => option.value === trimmedTone);
  if (!trimmedTone || hasMatch) {
    return baseOptions;
  }
  return [...baseOptions, { value: trimmedTone, label: `${trimmedTone} (synced)` }];
};

/**
 * Mirrors `GitHubDiscoveryService.mapPillarToLanguage` verbatim for UI quick-pill
 * active states and live preview hints.
 */
export const mapPillarToDiscoveryLanguage = (pillar: string): string => {
  const lower = (pillar ?? '').toLowerCase();
  if (lower.includes('rust')) return 'Rust';
  if (lower.includes('ai') || lower.includes('python')) return 'Python';
  if (lower.includes('java')) return 'Java';
  return 'Go';
};

export const formatDiscoveryLangCode = (language: string): string => {
  switch (language.toLowerCase()) {
    case 'rust':
      return 'RS';
    case 'python':
      return 'PY';
    case 'java':
      return 'JV';
    case 'go':
      return 'GO';
    default:
      return language.slice(0, 2).toUpperCase() || 'GH';
  }
};

export interface DiscoveryCoverageSummary {
  total: number;
  ready: number;
  alreadyCovered: number;
  readyPct: number;
  coveredPct: number;
}

export const summarizeDiscoveryCoverage = (
  candidates: ReadonlyArray<{ alreadyCovered: boolean }>,
): DiscoveryCoverageSummary => {
  const total = candidates.length;
  if (total === 0) {
    return { total: 0, ready: 0, alreadyCovered: 0, readyPct: 0, coveredPct: 0 };
  }
  const alreadyCovered = candidates.filter((item) => item.alreadyCovered).length;
  const ready = total - alreadyCovered;
  return {
    total,
    ready,
    alreadyCovered,
    readyPct: Math.round((ready / total) * 100),
    coveredPct: Math.round((alreadyCovered / total) * 100),
  };
};

export const buildCandidateAutoHandoff = (
  candidate: { sourceUrl: string },
  pillar: string,
  tone: string,
): AutoGeneratorHandoff | null =>
  buildAutoHandoffState({
    repoUrl: candidate.sourceUrl,
    pillar,
    tone,
  });

export const isSafeExternalHttpUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

export const parseDiscoveryLimitInput = (raw: string): number => {
  const trimmed = raw.trim();
  if (!trimmed || !/^-?\d+$/.test(trimmed)) {
    return Number.NaN;
  }
  return Number(trimmed);
};
