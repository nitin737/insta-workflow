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

export type InsightsMetricKey =
  | 'engagementScore'
  | 'views'
  | 'reach'
  | 'likes'
  | 'comments'
  | 'saved'
  | 'shares';

export interface InsightsMetricOption {
  key: InsightsMetricKey;
  label: string;
  shortLabel: string;
}

export const INSIGHTS_METRIC_OPTIONS: ReadonlyArray<InsightsMetricOption> = [
  { key: 'engagementScore', label: 'Engagement Score', shortLabel: 'Score' },
  { key: 'views', label: 'Views', shortLabel: 'Views' },
  { key: 'reach', label: 'Reach', shortLabel: 'Reach' },
  { key: 'likes', label: 'Likes', shortLabel: 'Likes' },
  { key: 'comments', label: 'Comments', shortLabel: 'Comments' },
  { key: 'saved', label: 'Saves', shortLabel: 'Saves' },
  { key: 'shares', label: 'Shares', shortLabel: 'Shares' },
];

export interface GroupMetricsLike {
  postCount: number;
  avgViews: number;
  avgReach: number;
  avgLikes: number;
  avgComments: number;
  avgSaved: number;
  avgShares: number;
  avgEngagementScore: number;
}

export interface BreakdownRow {
  key: string;
  score: number;
  percentOfMax: number;
  deltaFromMean: number;
  isTop: boolean;
  isRecommended: boolean;
  postCount?: number;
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

export const formatCompactMetric = (value: number): string => {
  if (!Number.isFinite(value)) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1)}M`;
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}K`;
  }
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return value.toFixed(1).replace(/\.0$/, '');
};

export const formatMetricValue = (value: number, metric: InsightsMetricKey): string =>
  metric === 'engagementScore' ? formatEngagementScore(value) : formatCompactMetric(value);

export const formatMetricDelta = (delta: number, metric: InsightsMetricKey): string => {
  if (!Number.isFinite(delta) || delta === 0) {
    return metric === 'engagementScore' ? '0.00 vs avg' : '0 vs avg';
  }
  if (metric === 'engagementScore') {
    const rounded = delta.toFixed(2);
    if (rounded === '0.00' || rounded === '-0.00') {
      return '0.00 vs avg';
    }
    return `${delta > 0 ? '+' : ''}${rounded} vs avg`;
  }
  const formatted = formatCompactMetric(delta);
  if (formatted === '0' || formatted === '-0') {
    return '0 vs avg';
  }
  return `${delta > 0 ? '+' : ''}${formatted} vs avg`;
};

export const formatCapturedTimestamp = (iso: string | null | undefined): string => {
  if (typeof iso !== 'string' || !iso.trim()) {
    return 'Never';
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return 'Never';
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const pickGroupMetricValue = (
  entry: GroupMetricsLike,
  metric: InsightsMetricKey,
): number => {
  switch (metric) {
    case 'views':
      return entry.avgViews;
    case 'reach':
      return entry.avgReach;
    case 'likes':
      return entry.avgLikes;
    case 'comments':
      return entry.avgComments;
    case 'saved':
      return entry.avgSaved;
    case 'shares':
      return entry.avgShares;
    case 'engagementScore':
    default:
      return entry.avgEngagementScore;
  }
};

/**
 * Builds sorted breakdown rows for any selected metric using deduplicated
 * `GroupMetrics` when available, falling back to legacy score maps otherwise.
 */
export const buildMetricBreakdownRows = (
  metricsMap: Readonly<Record<string, GroupMetricsLike>> | null | undefined,
  legacyScores: Readonly<Record<string, number>> | null | undefined,
  metric: InsightsMetricKey,
  recommendedKey?: string,
): { rows: BreakdownRow[]; mean: number | null } => {
  if (metricsMap && typeof metricsMap === 'object' && Object.keys(metricsMap).length > 0) {
    const scoreMap: Record<string, number> = {};
    const countsByKey: Record<string, number> = {};
    for (const [key, entry] of Object.entries(metricsMap)) {
      const value = pickGroupMetricValue(entry, metric);
      if (Number.isFinite(value)) {
        scoreMap[key] = value;
        countsByKey[key] = entry.postCount;
      }
    }
    const rows = buildBreakdownRows(scoreMap, recommendedKey).map((row) => ({
      ...row,
      postCount: countsByKey[row.key],
    }));
    return { rows, mean: computeBreakdownMean(scoreMap) };
  }
  if (metric !== 'engagementScore') {
    return { rows: [], mean: null };
  }
  return {
    rows: buildBreakdownRows(legacyScores, recommendedKey),
    mean: computeBreakdownMean(legacyScores),
  };
};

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

export interface AnalyticsPostFilterItem {
  id: string;
  jobId: string | null;
  instagramMediaId: string | null;
  topic: string | null;
  mediaFormat: string | null;
  pillar: string | null;
  tone: string | null;
  capturedAt: string | null;
  views: number;
  reach: number;
  likes: number;
  comments: number;
  saved: number;
  shares: number;
  engagementScore: number;
  platform?: string | null;
  threadsMediaId?: string | null;
}

export type AnalyticsPostSortKey =
  | 'capturedAt'
  | 'views'
  | 'reach'
  | 'likes'
  | 'comments'
  | 'saved'
  | 'shares'
  | 'engagementScore';

export interface AnalyticsPostFilterState {
  search?: string;
  pillar?: string;
  tone?: string;
  mediaFormat?: string;
  sortKey: AnalyticsPostSortKey;
  sortDir: 'asc' | 'desc';
}

export const ANALYTICS_MEDIA_FORMAT_OPTIONS = [
  { value: 'ALL', label: 'All formats' },
  { value: 'CAROUSEL', label: 'Carousel' },
  { value: 'SINGLE_IMAGE', label: 'Single Image' },
  { value: 'STORY', label: 'Story' },
  { value: 'REEL', label: 'Reel' },
  { value: 'THREADS_TEXT', label: 'Threads Text' },
] as const;

export const formatMediaFormatLabel = (raw: string | null | undefined): string => {
  switch ((raw ?? '').trim().toUpperCase()) {
    case 'CAROUSEL':
      return 'Carousel';
    case 'SINGLE_IMAGE':
      return 'Single Image';
    case 'STORY':
      return 'Story';
    case 'REEL':
      return 'Reel';
    case 'THREADS_TEXT':
      return 'Threads Text';
    case 'THREADS':
      return 'Threads';
    case 'UNKNOWN':
      return 'Unknown';
    default:
      return '—';
  }
};

export type InsightsDateRangePreset = '7d' | '30d' | '90d' | 'all';

export const INSIGHTS_DATE_RANGE_OPTIONS: ReadonlyArray<{
  value: InsightsDateRangePreset;
  label: string;
}> = [
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
  { value: 'all', label: 'All' },
];

export interface InsightsDateWindow {
  from: string;
  to: string;
  tz: string;
}

const formatYmdInTimeZone = (date: Date, timeZone: string): string => {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '1970';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const addCalendarDays = (ymd: string, deltaDays: number): string => {
  const [y, m, d] = ymd.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
};

/**
 * Computes `[from, to)` YYYY-MM-DD query bounds in the caller's timezone
 * (inclusive of today). Returns `null` for `'all'`.
 */
export const computeInsightsDateWindow = (
  preset: InsightsDateRangePreset,
  now: Date = new Date(),
  timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
): InsightsDateWindow | null => {
  if (preset === 'all') {
    return null;
  }
  const days = preset === '7d' ? 7 : preset === '90d' ? 90 : 30;
  const today = formatYmdInTimeZone(now, timeZone);
  return {
    from: addCalendarDays(today, -(days - 1)),
    to: addCalendarDays(today, 1),
    tz: timeZone || 'UTC',
  };
};

export interface ManualInsightFormValues {
  jobId: string;
  instagramAccountId: string;
  instagramMediaId: string;
  pillar: string;
  tone: string;
  views: string;
  reach: string;
  likes: string;
  comments: string;
  saved: string;
  shares: string;
}

export interface ParsedManualInsightResult {
  ok: true;
  payload: {
    jobId: string | null;
    instagramAccountId: string | null;
    instagramMediaId: string | null;
    pillar: string | null;
    tone: string | null;
    impressions: number;
    reach: number;
    likes: number;
    comments: number;
    saved: number;
    shares: number;
  };
}

export interface ParsedManualInsightError {
  ok: false;
  error: string;
}

const parseNonNegativeIntInput = (
  raw: string,
  label: string,
): { ok: true; value: number } | { ok: false; error: string } => {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: 0 };
  if (!/^\d+$/.test(trimmed)) {
    return { ok: false, error: `${label} must be a non-negative whole number.` };
  }
  const value = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(value) || value < 0) {
    return { ok: false, error: `${label} must be a non-negative whole number.` };
  }
  return { ok: true, value };
};

export const buildManualInsightPayload = (
  form: ManualInsightFormValues,
): ParsedManualInsightResult | ParsedManualInsightError => {
  const jobId = form.jobId.trim() || null;
  const pillar = form.pillar.trim() || null;
  if (!jobId && !pillar) {
    return { ok: false, error: 'Select a published job or enter a pillar.' };
  }

  const views = parseNonNegativeIntInput(form.views, 'Views');
  if (!views.ok) return views;
  const reach = parseNonNegativeIntInput(form.reach, 'Reach');
  if (!reach.ok) return reach;
  const likes = parseNonNegativeIntInput(form.likes, 'Likes');
  if (!likes.ok) return likes;
  const comments = parseNonNegativeIntInput(form.comments, 'Comments');
  if (!comments.ok) return comments;
  const saved = parseNonNegativeIntInput(form.saved, 'Saves');
  if (!saved.ok) return saved;
  const shares = parseNonNegativeIntInput(form.shares, 'Shares');
  if (!shares.ok) return shares;

  return {
    ok: true,
    payload: {
      jobId,
      instagramAccountId: form.instagramAccountId.trim() || null,
      instagramMediaId: form.instagramMediaId.trim() || null,
      pillar,
      tone: form.tone.trim() || null,
      impressions: views.value,
      reach: reach.value,
      likes: likes.value,
      comments: comments.value,
      saved: saved.value,
      shares: shares.value,
    },
  };
};

const toEpochMs = (iso: string | null | undefined): number => {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

export const filterAndSortAnalyticsPosts = <T extends AnalyticsPostFilterItem>(
  posts: readonly T[],
  state: AnalyticsPostFilterState,
): T[] => {
  const query = (state.search ?? '').trim().toLowerCase();
  const pillarFilter = (state.pillar ?? '').trim();
  const toneFilter = (state.tone ?? '').trim();
  const formatFilter = (state.mediaFormat ?? '').trim().toUpperCase();

  const filtered = posts.filter((post) => {
    if (pillarFilter && pillarFilter !== 'ALL' && post.pillar !== pillarFilter) {
      return false;
    }
    if (toneFilter && toneFilter !== 'ALL' && post.tone !== toneFilter) {
      return false;
    }
    if (
      formatFilter &&
      formatFilter !== 'ALL' &&
      (post.mediaFormat ?? '').toUpperCase() !== formatFilter
    ) {
      return false;
    }
    if (query) {
      const haystack = [
        post.topic ?? '',
        post.instagramMediaId ?? '',
        post.threadsMediaId ?? '',
        post.platform ?? '',
        post.pillar ?? '',
        post.tone ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const factor = state.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    let diff = 0;
    if (state.sortKey === 'capturedAt') {
      diff = toEpochMs(a.capturedAt) - toEpochMs(b.capturedAt);
    } else {
      diff = a[state.sortKey] - b[state.sortKey];
    }
    if (diff !== 0) {
      return diff * factor;
    }
    const timeTie = toEpochMs(b.capturedAt) - toEpochMs(a.capturedAt);
    if (timeTie !== 0) return timeTie;
    return b.id.localeCompare(a.id);
  });
};
