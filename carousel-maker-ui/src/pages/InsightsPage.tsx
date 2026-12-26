import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  Radar,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import {
  formatAccountHandle,
  formatExpiryCountdown,
  getHealthStatusTone,
  splitAlertAccounts,
} from '../utils/instagramAccountHelpers';
import {
  DEFAULT_DISCOVERY_LIMIT,
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  InstaApiError,
  fetchAnalyticsSummary,
  fetchDiscoveryPreview,
  getInstaApiBaseUrl,
  triggerDiscovery,
  type AnalyticsSummary,
  type CarouselJob,
  type DiscoveryCandidate,
} from '../services/instaApi';
import {
  DISCOVERY_PILLAR_SUGGESTIONS,
  DISCOVERY_QUICK_LANGS,
  buildAutoHandoffState,
  buildBreakdownRows,
  buildCandidateAutoHandoff,
  buildToneSelectOptions,
  computeBreakdownMean,
  formatDiscoveryLangCode,
  formatEngagementScore,
  formatScoreDelta,
  getTopBreakdownEntry,
  isSafeExternalHttpUrl,
  mapPillarToDiscoveryLanguage,
  parseDiscoveryLimitInput,
  summarizeDiscoveryCoverage,
  type AutoGeneratorHandoff,
  type BreakdownRow,
} from '../utils/insightsHelpers';

const ANALYTICS_SUMMARY_QUERY_KEY = ['analytics-summary'] as const;
const QUEUE_QUERY_KEY_PREFIX = ['carousel-jobs'] as const;

type ChartMode = 'bars' | 'radial';

interface BreakdownPanelProps {
  title: string;
  subtitle: string;
  accent: 'cyan' | 'violet';
  rows: readonly BreakdownRow[];
  meanScore: number | null;
  chartMode: ChartMode;
  totalSamples: number;
  emptyFieldLabel: string;
  footnote: string;
  selectedKey: string;
  onSelectRow: (key: string) => void;
}

function MiniProgressRing({ percent, accent }: { percent: number; accent: 'cyan' | 'violet' }) {
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  const strokeColor = accent === 'cyan' ? '#00ADD8' : '#8B5CF6';

  return (
    <svg width="54" height="54" viewBox="0 0 54 54" aria-hidden="true">
      <circle
        cx="27"
        cy="27"
        r={radius}
        fill="none"
        stroke="rgba(148, 163, 184, 0.16)"
        strokeWidth="5"
      />
      <circle
        cx="27"
        cy="27"
        r={radius}
        fill="none"
        stroke={strokeColor}
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 27 27)"
      />
    </svg>
  );
}

function BanditSplitRing() {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const exploitLen = circumference * 0.8;
  const exploreLen = circumference * 0.2;

  return (
    <div className="insights-ring-wrap" aria-hidden="true">
      <svg width="86" height="86" viewBox="0 0 86 86">
        <circle
          cx="43"
          cy="43"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="8"
        />
        <circle
          cx="43"
          cy="43"
          r={radius}
          fill="none"
          stroke="#00ADD8"
          strokeWidth="8"
          strokeDasharray={`${exploitLen} ${circumference - exploitLen}`}
          transform="rotate(-90 43 43)"
        />
        <circle
          cx="43"
          cy="43"
          r={radius}
          fill="none"
          stroke="#FBBF24"
          strokeWidth="8"
          strokeDasharray={`${exploreLen} ${circumference - exploreLen}`}
          strokeDashoffset={-exploitLen}
          transform="rotate(-90 43 43)"
        />
      </svg>
      <div className="insights-ring-center">
        <span className="insights-ring-pct">80/20</span>
        <span className="insights-ring-lbl">Bandit</span>
      </div>
    </div>
  );
}

function BreakdownPanel({
  title,
  subtitle,
  accent,
  rows,
  meanScore,
  chartMode,
  totalSamples,
  emptyFieldLabel,
  footnote,
  selectedKey,
  onSelectRow,
}: BreakdownPanelProps) {
  const accentClass = accent === 'cyan' ? 'cyan-accent' : 'violet-accent';
  const normalizedSelected = selectedKey.trim();

  return (
    <article className={`insights-panel-card ${accentClass}`}>
      <div className="insights-panel-head">
        <div>
          <h3 className="insights-panel-title">{title}</h3>
          <p className="insights-panel-sub">{subtitle}</p>
        </div>
        {meanScore !== null && (
          <span
            className={`insights-badge ${
              accent === 'cyan' ? 'insights-badge-cyan' : 'insights-badge-violet'
            }`}
          >
            Avg {formatEngagementScore(meanScore)}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <div className="insights-panel-empty">
          {totalSamples > 0
            ? `All ${totalSamples} recorded sample${totalSamples === 1 ? '' : 's'} have a null or blank ${emptyFieldLabel}, so no grouped averages are shown here.`
            : `No ${emptyFieldLabel} averages yet. Capture PostInsight samples to populate this breakdown.`}
        </div>
      ) : chartMode === 'bars' ? (
        <div className="insights-bar-list">
          {rows.map((row, index) => {
            const isSelected = normalizedSelected.length > 0 && row.key === normalizedSelected;
            return (
              <button
                key={row.key}
                type="button"
                className={`insights-bar-row ${row.isRecommended ? 'is-recommended' : ''} ${
                  isSelected ? `is-selected-${accent}` : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => onSelectRow(row.key)}
                aria-label={`Sync ${row.key} to Discovery controls (${formatEngagementScore(row.score)})`}
              >
                <div className="insights-bar-row-top">
                  <span className="insights-bar-name">
                    <span className="insights-bar-rank">#{index + 1}</span>
                    <span>{row.key}</span>
                    {row.isRecommended && (
                      <span className="insights-badge insights-badge-cyan">Recommended</span>
                    )}
                    {isSelected && (
                      <span
                        className={`insights-badge ${
                          accent === 'cyan' ? 'insights-badge-cyan' : 'insights-badge-violet'
                        }`}
                      >
                        Selected
                      </span>
                    )}
                  </span>
                  <span className="insights-bar-score-wrap">
                    <span className="insights-bar-score">{formatEngagementScore(row.score)}</span>
                    <span className="insights-bar-delta">{formatScoreDelta(row.deltaFromMean)}</span>
                  </span>
                </div>
                <div className="insights-bar-track" aria-hidden="true">
                  <div
                    className={`insights-bar-fill ${accent}`}
                    style={{ width: `${row.percentOfMax}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="insights-radial-grid">
          {rows.map((row) => {
            const isSelected = normalizedSelected.length > 0 && row.key === normalizedSelected;
            return (
              <button
                key={row.key}
                type="button"
                className={`insights-radial-tile ${row.isRecommended ? 'is-recommended' : ''} ${
                  isSelected ? `is-selected-${accent}` : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => onSelectRow(row.key)}
                aria-label={`Sync ${row.key} to Discovery controls (${formatEngagementScore(row.score)})`}
              >
                <div className="insights-mini-ring">
                  <MiniProgressRing percent={row.percentOfMax} accent={accent} />
                  <span className="insights-mini-ring-val">{formatEngagementScore(row.score)}</span>
                </div>
                <div className="insights-radial-meta">
                  <span className="insights-radial-key">{row.key}</span>
                  <span className="insights-radial-sub">{formatScoreDelta(row.deltaFromMean)}</span>
                  {row.isRecommended && (
                    <span className="insights-badge insights-badge-cyan">Recommended</span>
                  )}
                  {isSelected && (
                    <span
                      className={`insights-badge ${
                        accent === 'cyan' ? 'insights-badge-cyan' : 'insights-badge-violet'
                      }`}
                    >
                      Selected
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      <p className="insights-panel-footnote">{footnote}</p>
    </article>
  );
}

function InsightsLoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading analytics summary">
      <div className="insights-hero-grid">
        <div className="insights-skeleton-block insights-skeleton-hero" />
        <div className="insights-skeleton-block insights-skeleton-hero" />
        <div className="insights-skeleton-block insights-skeleton-hero" />
        <div className="insights-skeleton-block insights-skeleton-hero" />
      </div>
      <div className="insights-breakdown-grid" style={{ marginTop: 20 }}>
        <div className="insights-skeleton-block insights-skeleton-panel" />
        <div className="insights-skeleton-block insights-skeleton-panel" />
      </div>
    </div>
  );
}

export default function InsightsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const triggerInFlightRef = useRef(false);
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const [discoveryPillar, setDiscoveryPillar] = useState<string>(DEFAULT_PILLAR);
  const [discoveryTone, setDiscoveryTone] = useState<string>(DEFAULT_TONE);
  const [discoveryLimitInput, setDiscoveryLimitInput] = useState<string>(
    String(DEFAULT_DISCOVERY_LIMIT),
  );
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [previewCandidates, setPreviewCandidates] = useState<DiscoveryCandidate[] | null>(null);
  const [lastPreviewMeta, setLastPreviewMeta] = useState<{
    pillar: string;
    tone: string;
    limit: number;
  } | null>(null);
  const [lastFailedAction, setLastFailedAction] = useState<'preview' | 'trigger' | null>(null);
  const [discoveryError, setDiscoveryError] = useState<{
    title: string;
    message: string;
    status?: number;
  } | null>(null);
  const [queuedBatch, setQueuedBatch] = useState<CarouselJob[] | null>(null);
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const apiBaseUrl = getInstaApiBaseUrl();
  const {
    accounts,
    accountsById,
    isLoading: isAccountsLoading,
    isError: isAccountsError,
    openAccountsModal,
  } = useInstagramAccounts();
  const selectedAccountId = accountFilter !== 'ALL' ? accountFilter : null;
  const selectedAccount = selectedAccountId ? accountsById.get(selectedAccountId) ?? null : null;
  const { expired: expiredAccounts, expiringSoon: expiringSoonAccounts } = useMemo(
    () => splitAlertAccounts(accounts),
    [accounts],
  );

  // Reset filter cleanly if selected account disappears from registry (including last account)
  useEffect(() => {
    if (
      selectedAccountId &&
      !isAccountsLoading &&
      !isAccountsError &&
      !accountsById.has(selectedAccountId)
    ) {
      setAccountFilter('ALL');
    }
  }, [selectedAccountId, isAccountsLoading, isAccountsError, accountsById]);

  const summaryQuery = useQuery<AnalyticsSummary, Error>({
    queryKey: [...ANALYTICS_SUMMARY_QUERY_KEY, selectedAccountId ?? 'ALL'],
    queryFn: ({ signal }) =>
      fetchAnalyticsSummary({ instagramAccountId: selectedAccountId, signal }),
    retry: false,
  });

  const classifyDiscoveryError = (
    err: unknown,
    action: 'preview' | 'trigger',
  ): { title: string; message: string; status?: number } => {
    const label = action === 'preview' ? 'discovery preview' : 'discovery queue trigger';
    if (err instanceof InstaApiError) {
      if (err.code === 'VALIDATION') {
        return {
          title: 'Invalid discovery parameters',
          message: err.message,
          status: 400,
        };
      }
      if (err.status === 400) {
        return {
          title: 'Invalid discovery request (HTTP 400)',
          message: err.message,
          status: 400,
        };
      }
      if (err.status === 503) {
        return {
          title: 'GitHub discovery is disabled (HTTP 503)',
          message: err.message,
          status: 503,
        };
      }
      if (err.status === 502) {
        return {
          title: 'Upstream GitHub search failed (HTTP 502)',
          message: err.message,
          status: 502,
        };
      }
      if (err.code === 'TIMEOUT') {
        return {
          title: 'Discovery request timed out',
          message: err.message,
        };
      }
      if (err.code === 'NETWORK') {
        return {
          title: 'Could not reach insta-api',
          message: err.message,
        };
      }
      return {
        title: `Could not complete ${label}`,
        message: err.message,
        status: err.status,
      };
    }
    return {
      title: `Could not complete ${label}`,
      message: err instanceof Error ? err.message : 'Unexpected discovery failure.',
    };
  };

  const previewMutation = useMutation<
    DiscoveryCandidate[],
    Error,
    { pillar: string; tone: string; limit: number }
  >({
    mutationFn: (params) => fetchDiscoveryPreview(params),
    onSuccess: (candidates, params) => {
      setPreviewCandidates(candidates);
      setLastPreviewMeta({
        pillar: params.pillar.trim() || DEFAULT_PILLAR,
        tone: params.tone.trim() || DEFAULT_TONE,
        limit: params.limit,
      });
      setDiscoveryError(null);
      setLastFailedAction(null);
    },
    onError: (err) => {
      setDiscoveryError(classifyDiscoveryError(err, 'preview'));
      setLastFailedAction('preview');
    },
  });

  const triggerMutation = useMutation<
    CarouselJob[],
    Error,
    { pillar: string; tone: string; limit: number }
  >({
    mutationFn: (params) => triggerDiscovery(params),
    onSuccess: (jobs) => {
      setQueuedBatch(jobs);
      setDiscoveryError(null);
      setLastFailedAction(null);
      void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
    },
    onError: (err) => {
      setDiscoveryError(classifyDiscoveryError(err, 'trigger'));
      setLastFailedAction('trigger');
    },
    onSettled: () => {
      triggerInFlightRef.current = false;
    },
  });

  const isPreviewLoading = previewMutation.isPending;
  const isTriggerLoading = triggerMutation.isPending;
  const isDiscoveryBusy = isPreviewLoading || isTriggerLoading;

  const activeDiscoveryLanguage = useMemo(
    () => mapPillarToDiscoveryLanguage(discoveryPillar),
    [discoveryPillar],
  );

  const toneOptions = useMemo(
    () => buildToneSelectOptions(discoveryTone),
    [discoveryTone],
  );

  const previewEndpointDisplay = useMemo(() => {
    const params = new URLSearchParams();
    params.set('pillar', discoveryPillar.trim() || DEFAULT_PILLAR);
    params.set('tone', discoveryTone.trim() || DEFAULT_TONE);
    params.set('limit', discoveryLimitInput.trim() || String(DEFAULT_DISCOVERY_LIMIT));
    return `GET /api/v1/discovery/preview?${params.toString()}`;
  }, [discoveryLimitInput, discoveryPillar, discoveryTone]);

  const coverageSummary = useMemo(
    () => summarizeDiscoveryCoverage(previewCandidates ?? []),
    [previewCandidates],
  );

  const runPreview = () => {
    const parsedLimit = parseDiscoveryLimitInput(discoveryLimitInput);
    setDiscoveryError(null);
    setLastFailedAction(null);
    previewMutation.mutate({
      pillar: discoveryPillar,
      tone: discoveryTone,
      limit: parsedLimit,
    });
  };

  const runTrigger = () => {
    if (triggerInFlightRef.current || isDiscoveryBusy) {
      return;
    }
    triggerInFlightRef.current = true;
    const parsedLimit = parseDiscoveryLimitInput(discoveryLimitInput);
    setDiscoveryError(null);
    setLastFailedAction(null);
    setQueuedBatch(null);
    triggerMutation.mutate({
      pillar: discoveryPillar,
      tone: discoveryTone,
      limit: parsedLimit,
    });
  };

  const handlePreviewSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    runPreview();
  };

  const handleRetryDiscovery = () => {
    if (lastFailedAction === 'trigger') {
      runTrigger();
    } else {
      runPreview();
    }
  };

  const handleSyncPillar = (pillar: string) => {
    setDiscoveryPillar(pillar);
    setSyncNotice(`Synced Pillar "${pillar}" (${mapPillarToDiscoveryLanguage(pillar)}) to Discovery.`);
  };

  const handleSyncTone = (tone: string) => {
    setDiscoveryTone(tone);
    setSyncNotice(`Synced Tone "${tone}" to Discovery.`);
  };

  const summary = summaryQuery.data;
  const isInitialLoading = summaryQuery.isPending && !summary;
  const isRefreshing = summaryQuery.isFetching;

  const pillarRows = useMemo(
    () =>
      summary
        ? buildBreakdownRows(summary.avgEngagementByPillar, summary.recommendedPillar)
        : [],
    [summary],
  );
  const toneRows = useMemo(
    () => (summary ? buildBreakdownRows(summary.avgEngagementByTone) : []),
    [summary],
  );
  const pillarMean = useMemo(
    () => (summary ? computeBreakdownMean(summary.avgEngagementByPillar) : null),
    [summary],
  );
  const toneMean = useMemo(
    () => (summary ? computeBreakdownMean(summary.avgEngagementByTone) : null),
    [summary],
  );
  const topPillar = useMemo(
    () => (summary ? getTopBreakdownEntry(summary.avgEngagementByPillar) : null),
    [summary],
  );
  const topTone = useMemo(
    () => (summary ? getTopBreakdownEntry(summary.avgEngagementByTone) : null),
    [summary],
  );

  const openInAuto = (handoff: AutoGeneratorHandoff) => {
    const state = buildAutoHandoffState(handoff);
    navigate('/auto', state ? { state } : undefined);
  };

  const apiStatus = (() => {
    if (isRefreshing) {
      return { dotClass: 'loading', label: 'Fetching…' };
    }
    if (summaryQuery.isError) {
      return { dotClass: 'error', label: 'Unreachable' };
    }
    if (summary && summary.totalSamples === 0) {
      return { dotClass: 'warn', label: '0 samples' };
    }
    if (summary) {
      return { dotClass: 'ok', label: 'insta-api · CORS OK' };
    }
    return { dotClass: 'loading', label: 'Connecting…' };
  })();

  return (
    <div className="insights-page-shell">
      <header className="insights-page-header">
        <div className="insights-header-meta">
          <div className="logo-container">
            <span className="logo-badge">GO+AI</span>
            <h1 className="app-title">Discovery &amp; Insights</h1>
          </div>
          <span className="insights-badge insights-badge-cyan">E06 · /insights</span>
          <span className="insights-badge insights-badge-neutral" title={`API: ${apiBaseUrl}`}>
            <span className={`insights-api-dot ${apiStatus.dotClass}`} aria-hidden="true" />
            <span>{apiStatus.label}</span>
          </span>
        </div>

        <div className="insights-header-actions">
          <button
            type="button"
            className="btn"
            onClick={() => openAccountsModal()}
            data-testid="btn-insights-manage-accounts"
          >
            <Users size={15} aria-hidden="true" />
            Accounts
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void summaryQuery.refetch()}
            disabled={isRefreshing}
            aria-label="Refresh analytics summary"
          >
            {isRefreshing ? (
              <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={15} aria-hidden="true" />
            )}
            Refresh
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!summary}
            onClick={() => summary && openInAuto({ pillar: summary.recommendedPillar })}
          >
            Use Recommended
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="insights-scroll">
        <main className="insights-main" aria-live="polite">
          {(expiredAccounts.length > 0 || expiringSoonAccounts.length > 0) && (
            <div className="ig-expiry-banner-stack" aria-label="Instagram token health alerts">
              {expiredAccounts.length > 0 && (
                <div
                  className="ig-expiry-banner ig-expiry-banner--danger"
                  role="alert"
                  data-testid="insights-expired-banner"
                >
                  <div className="ig-expiry-banner-copy">
                    <span className="ig-expiry-banner-title">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>
                        {expiredAccounts.map((a) => formatAccountHandle(a.handle, a.id)).join(', ')}{' '}
                        {expiredAccounts.length === 1 ? 'token has expired' : 'tokens have expired'}
                      </span>
                    </span>
                    <span className="ig-expiry-banner-detail">
                      Publishing and analytics collection are paused for these accounts until you
                      rotate their token.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => openAccountsModal({ rotateAccountId: expiredAccounts[0].id })}
                    data-testid="btn-rotate-expired-token"
                  >
                    <KeyRound size={13} aria-hidden="true" />
                    Rotate token
                  </button>
                </div>
              )}

              {expiringSoonAccounts.length > 0 && (
                <div
                  className="ig-expiry-banner ig-expiry-banner--warning"
                  role="status"
                  aria-live="polite"
                  data-testid="insights-expiring-banner"
                >
                  <div className="ig-expiry-banner-copy">
                    <span className="ig-expiry-banner-title">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>
                        {expiringSoonAccounts
                          .map((a) => {
                            const countdown = formatExpiryCountdown(a.tokenExpiresAt);
                            return `${formatAccountHandle(a.handle, a.id)}${countdown ? ` (${countdown})` : ''}`;
                          })
                          .join(', ')}{' '}
                        expiring soon
                      </span>
                    </span>
                    <span className="ig-expiry-banner-detail">
                      Rotate before expiry to avoid PUBLISH_FAILED jobs.
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      openAccountsModal({ rotateAccountId: expiringSoonAccounts[0].id })
                    }
                    data-testid="btn-rotate-expiring-token"
                  >
                    <KeyRound size={13} aria-hidden="true" />
                    Rotate token
                  </button>
                </div>
              )}
            </div>
          )}

          {accounts.length > 0 && (
            <div
              className="ig-account-filter-row"
              role="group"
              aria-label="Filter insights by Instagram account"
              style={{ marginBottom: 16 }}
            >
              <span className="ig-account-filter-label">Account:</span>
              <div className="ig-account-filter-pills">
                <button
                  type="button"
                  className={`queue-filter-pill${accountFilter === 'ALL' ? ' is-active' : ''}`}
                  aria-pressed={accountFilter === 'ALL'}
                  data-testid="insights-account-filter-all"
                  onClick={() => setAccountFilter('ALL')}
                >
                  All
                </button>
                {accounts.map((acc) => {
                  const isActive = accountFilter === acc.id;
                  const tone = getHealthStatusTone(acc.status);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      className={`queue-filter-pill${isActive ? ' is-active' : ''}`}
                      aria-pressed={isActive}
                      data-testid={`insights-account-filter-${acc.id}`}
                      onClick={() => setAccountFilter(acc.id)}
                    >
                      <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                      <span>{formatAccountHandle(acc.handle, acc.id)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {summaryQuery.isError && (
            <div role="alert" className="alert-banner insights-error-banner">
              <div className="insights-error-copy">
                <div className="insights-error-title">
                  <AlertTriangle size={16} aria-hidden="true" />
                  <span>Could not load analytics summary</span>
                </div>
                <p className="insights-error-detail">
                  {summaryQuery.error?.message || `Unable to reach ${apiBaseUrl}/api/v1/analytics/summary.`}
                </p>
                <p className="insights-error-safe-note">
                  Your locally saved drafts, slide JSON, and Brand Kits remain intact.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void summaryQuery.refetch()}
                disabled={isRefreshing}
              >
                <RotateCcw size={14} aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {isInitialLoading && <InsightsLoadingSkeleton />}

          {summary && (
            <>
              <section className="insights-hero-grid" aria-label="Analytics summary overview">
                <article className="insights-spotlight-card">
                  <div className="insights-spotlight-left">
                    <div className="insights-spotlight-eyebrow">
                      <Sparkles size={13} aria-hidden="true" />
                      <span>Recommended Next Pillar</span>
                    </div>
                    <h2 className="insights-spotlight-title">{summary.recommendedPillar}</h2>
                    <p className="insights-spotlight-sub">
                      80% Exploit top engagement · 20% Explore default pillars to avoid local optima.
                    </p>
                    <div className="insights-spotlight-actions">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openInAuto({ pillar: summary.recommendedPillar })}
                      >
                        Open in /auto
                        <ArrowRight size={14} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <BanditSplitRing />
                </article>

                <article className="insights-stat-card">
                  <div className="insights-stat-top">
                    <span className="insights-stat-label">Total Samples</span>
                    <BarChart3 size={14} aria-hidden="true" />
                  </div>
                  <div className="insights-stat-value">{summary.totalSamples}</div>
                  <p className="insights-stat-sub">
                    All PostInsight rows, including entries with null or blank pillar/tone.
                  </p>
                </article>

                <article className="insights-stat-card">
                  <div className="insights-stat-top">
                    <span className="insights-stat-label">Top Pillar Avg</span>
                    <span className="insights-badge insights-badge-cyan">Pillar</span>
                  </div>
                  <div className="insights-stat-value">
                    {topPillar ? formatEngagementScore(topPillar.score) : '—'}
                  </div>
                  <p className="insights-stat-sub">
                    {topPillar ? topPillar.key : 'No valid pillar samples yet.'}
                  </p>
                </article>

                <article className="insights-stat-card">
                  <div className="insights-stat-top">
                    <span className="insights-stat-label">Top Tone Avg</span>
                    <span className="insights-badge insights-badge-violet">Tone</span>
                  </div>
                  <div className="insights-stat-value">
                    {topTone ? formatEngagementScore(topTone.score) : '—'}
                  </div>
                  <p className="insights-stat-sub">
                    {topTone ? topTone.key : 'No valid tone samples yet.'}
                  </p>
                </article>
              </section>

              {summary.totalSamples === 0 ? (
                <section className="insights-empty-card" aria-label="No analytics samples yet">
                  <h2 className="insights-empty-title">
                    {selectedAccount
                      ? `No post insights captured yet for ${formatAccountHandle(selectedAccount.handle, selectedAccount.id)}`
                      : 'No post insights captured yet'}
                  </h2>
                  <p className="insights-empty-desc">
                    Once carousel metrics are recorded via{' '}
                    <code>POST /api/v1/analytics/insights</code> or scheduled collection, pillar and
                    tone engagement breakdowns will appear here. In the meantime, you can start in{' '}
                    <strong>/auto</strong> using the default recommendation:{' '}
                    <strong>{summary.recommendedPillar}</strong>.
                  </p>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {selectedAccount && (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setAccountFilter('ALL')}
                      >
                        Show All Accounts
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => openInAuto({ pillar: summary.recommendedPillar })}
                    >
                      Open /auto with {summary.recommendedPillar}
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  </div>
                </section>
              ) : (
                <section className="insights-section" aria-label="Engagement breakdowns">
                  <div className="insights-section-header">
                    <div>
                      <div className="insights-section-eyebrow">Performance Averages</div>
                      <h2 className="insights-section-heading">Engagement Breakdowns</h2>
                    </div>
                    <div className="insights-segmented" role="group" aria-label="Breakdown chart mode">
                      <button
                        type="button"
                        className={`insights-seg-btn ${chartMode === 'bars' ? 'active' : ''}`}
                        aria-pressed={chartMode === 'bars'}
                        onClick={() => setChartMode('bars')}
                      >
                        Bars
                      </button>
                      <button
                        type="button"
                        className={`insights-seg-btn ${chartMode === 'radial' ? 'active' : ''}`}
                        aria-pressed={chartMode === 'radial'}
                        onClick={() => setChartMode('radial')}
                      >
                        Radial
                      </button>
                    </div>
                  </div>

                  <div className="insights-breakdown-grid">
                    <BreakdownPanel
                      title="Engagement by Pillar"
                      subtitle="avgEngagementByPillar · click any row to sync Discovery pillar"
                      accent="cyan"
                      rows={pillarRows}
                      meanScore={pillarMean}
                      chartMode={chartMode}
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="pillar"
                      footnote="Null and blank pillar rows are excluded from this breakdown; persisted key casing is preserved verbatim."
                      selectedKey={discoveryPillar}
                      onSelectRow={handleSyncPillar}
                    />

                    <BreakdownPanel
                      title="Engagement by Tone"
                      subtitle="avgEngagementByTone · click any row to sync Discovery tone"
                      accent="violet"
                      rows={toneRows}
                      meanScore={toneMean}
                      chartMode={chartMode}
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="tone"
                      footnote="Null and blank tone rows are excluded from this breakdown; persisted key casing is preserved verbatim."
                      selectedKey={discoveryTone}
                      onSelectRow={handleSyncTone}
                    />
                  </div>
                </section>
              )}
            </>
          )}

          {/* Story 6.2 mount slot: GitHub Discovery Radar card renders directly below Breakdowns */}
          <section
            className="insights-discovery-slot"
            aria-label="GitHub Discovery Radar"
            data-slot="discovery-radar"
          >
            <article className="insights-discovery-card">
              <div
                className={`insights-discovery-scanline ${isPreviewLoading ? 'scanning' : ''}`}
                aria-hidden="true"
              />

              <div className="insights-discovery-head">
                <div>
                  <div className="insights-section-eyebrow">Read-Only Preview · Async Trigger</div>
                  <h2 className="insights-discovery-title">
                    <Radar size={18} aria-hidden="true" />
                    <span>GitHub Discovery Radar</span>
                  </h2>
                  <p className="insights-discovery-sub">
                    Preview trending repos pushed within 14 days (<code>stars:&gt;500</code>) without
                    creating jobs, open any candidate in <strong>/auto</strong>, or queue a batch
                    into <strong>/queue</strong>.
                  </p>
                </div>
                <span className="insights-badge insights-badge-cyan">
                  Search lang: {activeDiscoveryLanguage}
                </span>
              </div>

              <div className="insights-lang-row">
                <div className="insights-lang-pills" role="group" aria-label="Quick language presets">
                  {DISCOVERY_QUICK_LANGS.map((preset) => {
                    const isActive = activeDiscoveryLanguage === preset.label;
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        className={`insights-lang-pill ${isActive ? 'active' : ''}`}
                        aria-pressed={isActive}
                        onClick={() => {
                          setDiscoveryPillar(preset.pillar);
                          setSyncNotice(null);
                        }}
                      >
                        <span>{preset.label}</span>
                        <span className="insights-lang-pill-pillar">{preset.pillar}</span>
                      </button>
                    );
                  })}
                </div>
                {syncNotice && (
                  <span className="insights-sync-note" role="status" aria-live="polite">
                    {syncNotice}
                  </span>
                )}
              </div>

              <form className="insights-discovery-controls" onSubmit={handlePreviewSubmit} noValidate>
                <div className="insights-field">
                  <label htmlFor="discovery-pillar-input">Pillar</label>
                  <input
                    id="discovery-pillar-input"
                    type="text"
                    list="insights-discovery-pillar-options"
                    className="insights-input"
                    value={discoveryPillar}
                    onChange={(e) => {
                      setDiscoveryPillar(e.target.value);
                      setSyncNotice(null);
                    }}
                    placeholder="Go Bites"
                    autoComplete="off"
                  />
                  <datalist id="insights-discovery-pillar-options">
                    {DISCOVERY_PILLAR_SUGGESTIONS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>

                <div className="insights-field">
                  <label htmlFor="discovery-tone-select">Tone</label>
                  <select
                    id="discovery-tone-select"
                    className="insights-select"
                    value={discoveryTone}
                    onChange={(e) => {
                      setDiscoveryTone(e.target.value);
                      setSyncNotice(null);
                    }}
                  >
                    {toneOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="insights-field">
                  <label htmlFor="discovery-limit-input">Limit (1–10)</label>
                  <input
                    id="discovery-limit-input"
                    type="number"
                    min={1}
                    max={10}
                    step="1"
                    className="insights-input"
                    value={discoveryLimitInput}
                    onChange={(e) => setDiscoveryLimitInput(e.target.value)}
                    aria-describedby="discovery-limit-hint"
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isDiscoveryBusy}
                  aria-busy={isPreviewLoading}
                >
                  {isPreviewLoading ? (
                    <>
                      <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
                      Previewing…
                    </>
                  ) : (
                    <>
                      <Compass size={15} aria-hidden="true" />
                      Preview Candidates
                    </>
                  )}
                </button>

                <button
                  type="button"
                  className="btn insights-btn-violet"
                  disabled={isDiscoveryBusy}
                  aria-busy={isTriggerLoading}
                  onClick={runTrigger}
                >
                  {isTriggerLoading ? (
                    <>
                      <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
                      Queueing…
                    </>
                  ) : (
                    <>
                      <Play size={14} aria-hidden="true" />
                      Queue Batch (202)
                    </>
                  )}
                </button>
              </form>

              <div className="insights-endpoint-bar">
                <code>{previewEndpointDisplay}</code>
                <span id="discovery-limit-hint" className="insights-endpoint-meta">
                  Valid range: 1–10 · no Job created on preview
                </span>
              </div>

              {discoveryError && (
                <div role="alert" className="alert-banner insights-error-banner">
                  <div className="insights-error-copy">
                    <div className="insights-error-title">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>{discoveryError.title}</span>
                    </div>
                    <p className="insights-error-detail">{discoveryError.message}</p>
                    <p className="insights-error-safe-note">
                      Your locally saved drafts, slide JSON, and Brand Kits remain intact.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isDiscoveryBusy}
                    onClick={handleRetryDiscovery}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}

              {queuedBatch && (
                <div
                  role="status"
                  aria-live="polite"
                  className="insights-success-banner"
                >
                  <div className="insights-success-copy">
                    <div className="insights-success-title">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>
                        {queuedBatch.length === 0
                          ? 'Batch trigger accepted (202) — 0 new jobs queued'
                          : `Queued ${queuedBatch.length} carousel job${
                              queuedBatch.length === 1 ? '' : 's'
                            } (202 Accepted)`}
                      </span>
                    </div>
                    <p className="insights-success-detail">
                      {queuedBatch.length === 0
                        ? 'Trending matches may already be covered, or upstream GitHub search returned no queueable candidates.'
                        : 'Jobs are running asynchronously in insta-api.'}
                    </p>
                    {queuedBatch.length > 0 && (
                      <div className="insights-topic-chips">
                        {queuedBatch.map((job) => (
                          <span key={job.jobId} className="insights-topic-chip">
                            {job.topic}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <Link to="/queue" className="btn btn-sm insights-queue-link">
                    View in /queue
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              )}

              {isPreviewLoading && (
                <div className="insights-candidate-grid" aria-busy="true" aria-label="Loading discovery candidates">
                  <div className="insights-skeleton-block insights-skeleton-candidate" />
                  <div className="insights-skeleton-block insights-skeleton-candidate" />
                </div>
              )}

              {!isPreviewLoading && previewCandidates === null && !discoveryError && (
                <div className="insights-empty-card insights-discovery-idle">
                  <h3 className="insights-empty-title">Ready to scan trending repositories</h3>
                  <p className="insights-empty-desc">
                    Choose a pillar, tone, and limit, then click <strong>Preview Candidates</strong> to
                    inspect matching GitHub repos and see which ones are already covered before queueing.
                  </p>
                </div>
              )}

              {!isPreviewLoading && previewCandidates !== null && previewCandidates.length === 0 && (
                <div className="insights-empty-card insights-discovery-zero" role="status">
                  <h3 className="insights-empty-title">No trending repositories matched</h3>
                  <p className="insights-empty-desc">
                    GitHub returned <code>200 []</code> for{' '}
                    <strong>{lastPreviewMeta?.pillar ?? (discoveryPillar.trim() || DEFAULT_PILLAR)}</strong>{' '}
                    (<code>stars:&gt;500</code>, pushed within 14 days). Try a different quick language
                    pill or broaden your pillar name.
                  </p>
                </div>
              )}

              {!isPreviewLoading && previewCandidates !== null && previewCandidates.length > 0 && (
                <>
                  <div className="insights-coverage-wrap">
                    <div className="insights-coverage-meta">
                      <span>
                        <strong>{coverageSummary.ready} ready to queue</strong> ·{' '}
                        {coverageSummary.alreadyCovered} already covered
                      </span>
                      <span>
                        {coverageSummary.total} candidate{coverageSummary.total === 1 ? '' : 's'} ·{' '}
                        {lastPreviewMeta?.pillar ?? discoveryPillar}
                      </span>
                    </div>
                    <div className="insights-coverage-track" aria-hidden="true">
                      <div
                        className="insights-coverage-seg-ready"
                        style={{ width: `${coverageSummary.readyPct}%` }}
                      />
                      <div
                        className="insights-coverage-seg-covered"
                        style={{ width: `${coverageSummary.coveredPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="insights-candidate-grid">
                    {previewCandidates.map((candidate) => {
                      const handoff = buildCandidateAutoHandoff(
                        candidate,
                        lastPreviewMeta?.pillar ?? discoveryPillar,
                        lastPreviewMeta?.tone ?? discoveryTone,
                      );
                      const isSafeUrl = isSafeExternalHttpUrl(candidate.sourceUrl);
                      return (
                        <article
                          key={candidate.fullName}
                          className={`insights-candidate-card ${
                            candidate.alreadyCovered ? 'is-covered' : ''
                          }`}
                        >
                          <div className="insights-candidate-top">
                            <div className="insights-lang-tile" aria-hidden="true">
                              {formatDiscoveryLangCode(candidate.language)}
                            </div>
                            <div className="insights-candidate-info">
                              <div className="insights-candidate-fullname">{candidate.fullName}</div>
                              {isSafeUrl ? (
                                <a
                                  href={candidate.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="insights-candidate-url"
                                >
                                  <span>{candidate.sourceUrl}</span>
                                  <ExternalLink size={11} aria-hidden="true" />
                                </a>
                              ) : (
                                <span className="insights-candidate-url">{candidate.sourceUrl}</span>
                              )}
                              <div className="insights-candidate-badges">
                                <span className="insights-badge insights-badge-neutral">
                                  {candidate.language}
                                </span>
                                <span
                                  className={`insights-badge ${
                                    candidate.alreadyCovered
                                      ? 'insights-badge-amber'
                                      : 'insights-badge-emerald'
                                  }`}
                                >
                                  {candidate.alreadyCovered ? 'Already Covered' : 'New Candidate'}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="insights-candidate-footer">
                            <span className="insights-candidate-hint">
                              Preserves unsaved drafts &amp; Brand Kits
                            </span>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => handoff && openInAuto(handoff)}
                            >
                              Open in /auto
                              <ArrowRight size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              )}
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}
