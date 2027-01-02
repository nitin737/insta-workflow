import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Group, NativeSelect, SegmentedControl, Skeleton, Text, TextInput } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Compass,
  DownloadCloud,
  ExternalLink,
  KeyRound,
  Loader2,
  Play,
  PlusCircle,
  Radar,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import PillarCombobox from '../components/PillarCombobox';
import InsightsBreakdownPanel, {
  type BreakdownChartMode,
} from '../components/insights/InsightsBreakdownPanel';
import InsightsFormatBreakdown from '../components/insights/InsightsFormatBreakdown';
import InsightsMetricsStrip from '../components/insights/InsightsMetricsStrip';
import InsightsPostExplorer from '../components/insights/InsightsPostExplorer';
import InsightsTrendChart from '../components/insights/InsightsTrendChart';
import LogInsightModal from '../components/insights/LogInsightModal';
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
  collectAnalyticsInsights,
  fetchAnalyticsPosts,
  fetchAnalyticsSummary,
  fetchAnalyticsTrends,
  fetchDiscoveryPreview,
  getInstaApiBaseUrl,
  triggerDiscovery,
  type AnalyticsPlatform,
  type AnalyticsPostRow,
  type AnalyticsSummary,
  type CarouselJob,
  type CollectionResult,
  type DiscoveryCandidate,
  type TrendBucket,
} from '../services/instaApi';
import {
  THREADS_ACCOUNTS_QUERY_KEY,
  fetchThreadsAccounts,
  type ThreadsAccount,
} from '../services/threadsApi';
import {
  DISCOVERY_PILLAR_SUGGESTIONS,
  DISCOVERY_QUICK_LANGS,
  INSIGHTS_DATE_RANGE_OPTIONS,
  buildAutoHandoffState,
  buildCandidateAutoHandoff,
  buildMetricBreakdownRows,
  buildToneSelectOptions,
  computeInsightsDateWindow,
  formatDiscoveryLangCode,
  formatEngagementScore,
  getTopBreakdownEntry,
  hasValidPillarSamples,
  isSafeExternalHttpUrl,
  mapPillarToDiscoveryLanguage,
  parseDiscoveryLimitInput,
  summarizeDiscoveryCoverage,
  type AutoGeneratorHandoff,
  type InsightsDateRangePreset,
  type InsightsMetricKey,
} from '../utils/insightsHelpers';

const ANALYTICS_SUMMARY_QUERY_KEY = ['analytics-summary'] as const;
const ANALYTICS_POSTS_QUERY_KEY = ['analytics-posts'] as const;
const ANALYTICS_TRENDS_QUERY_KEY = ['analytics-trends'] as const;
const QUEUE_QUERY_KEY_PREFIX = ['carousel-jobs'] as const;

type ChartMode = BreakdownChartMode;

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
          stroke="var(--color-status-warning)"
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

function InsightsLoadingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading analytics summary">
      <div className="insights-hero-grid">
        <Skeleton height={132} radius="md" />
        <Skeleton height={132} radius="md" />
        <Skeleton height={132} radius="md" />
        <Skeleton height={132} radius="md" />
      </div>
      <div className="insights-breakdown-grid" style={{ marginTop: 20 }}>
        <Skeleton height={240} radius="md" />
        <Skeleton height={240} radius="md" />
      </div>
    </div>
  );
}

export default function InsightsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const triggerInFlightRef = useRef(false);
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const [pillarMetric, setPillarMetric] = useState<InsightsMetricKey>('engagementScore');
  const [toneMetric, setToneMetric] = useState<InsightsMetricKey>('engagementScore');
  const [dateRange, setDateRange] = useState<InsightsDateRangePreset>('30d');
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logSuccessNotice, setLogSuccessNotice] = useState<string | null>(null);
  const [collectResult, setCollectResult] = useState<CollectionResult | null>(null);
  const [collectError, setCollectError] = useState<string | null>(null);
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
  const [platformFilter, setPlatformFilter] = useState<AnalyticsPlatform>('INSTAGRAM');
  const [accountFilter, setAccountFilter] = useState<string>('ALL');
  const [threadsAccountFilter, setThreadsAccountFilter] = useState<string>('ALL');
  const apiBaseUrl = getInstaApiBaseUrl();
  const {
    accounts,
    accountsById,
    isLoading: isAccountsLoading,
    isError: isAccountsError,
    openAccountsModal,
  } = useInstagramAccounts();
  const threadsAccountsQuery = useQuery<ThreadsAccount[], Error>({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchThreadsAccounts({ signal }),
    retry: false,
  });
  const threadsAccounts = useMemo(
    () => threadsAccountsQuery.data ?? [],
    [threadsAccountsQuery.data],
  );
  const threadsAccountsById = useMemo(() => {
    const map = new Map<string, ThreadsAccount>();
    for (const acc of threadsAccounts) {
      map.set(acc.id, acc);
    }
    return map;
  }, [threadsAccounts]);
  const selectedAccountId =
    platformFilter === 'INSTAGRAM' && accountFilter !== 'ALL' ? accountFilter : null;
  const selectedAccount = selectedAccountId ? accountsById.get(selectedAccountId) ?? null : null;
  const selectedThreadsAccountId =
    platformFilter === 'THREADS' && threadsAccountFilter !== 'ALL' ? threadsAccountFilter : null;
  const selectedThreadsAccount = selectedThreadsAccountId
    ? threadsAccountsById.get(selectedThreadsAccountId) ?? null
    : null;
  const activeScopeKey =
    platformFilter === 'INSTAGRAM'
      ? selectedAccountId ?? 'ALL'
      : platformFilter === 'THREADS'
        ? selectedThreadsAccountId ?? 'ALL'
        : 'ALL';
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

  useEffect(() => {
    if (
      selectedThreadsAccountId &&
      !threadsAccountsQuery.isLoading &&
      !threadsAccountsQuery.isError &&
      !threadsAccountsById.has(selectedThreadsAccountId)
    ) {
      setThreadsAccountFilter('ALL');
    }
  }, [
    selectedThreadsAccountId,
    threadsAccountsQuery.isLoading,
    threadsAccountsQuery.isError,
    threadsAccountsById,
  ]);

  const handlePlatformChange = (nextPlatform: AnalyticsPlatform) => {
    setPlatformFilter(nextPlatform);
    if (nextPlatform !== 'INSTAGRAM') {
      setAccountFilter('ALL');
    }
    if (nextPlatform !== 'THREADS') {
      setThreadsAccountFilter('ALL');
    }
  };

  const dateWindow = useMemo(() => computeInsightsDateWindow(dateRange), [dateRange]);
  const windowQueryKey = dateWindow ? `${dateWindow.from}:${dateWindow.to}:${dateWindow.tz}` : 'ALL';
  const rangeLabel =
    dateRange === 'all' ? 'All time' : `Last ${dateRange}`;

  const invalidateAllAnalytics = () => {
    void queryClient.invalidateQueries({ queryKey: ANALYTICS_SUMMARY_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ANALYTICS_POSTS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ANALYTICS_TRENDS_QUERY_KEY });
  };

  const summaryQuery = useQuery<AnalyticsSummary, Error>({
    queryKey: [...ANALYTICS_SUMMARY_QUERY_KEY, platformFilter, activeScopeKey, windowQueryKey],
    queryFn: ({ signal }) =>
      fetchAnalyticsSummary({
        platform: platformFilter,
        instagramAccountId: selectedAccountId,
        threadsAccountId: selectedThreadsAccountId,
        from: dateWindow?.from,
        to: dateWindow?.to,
        tz: dateWindow?.tz,
        signal,
      }),
    retry: false,
  });

  const postsQuery = useQuery<AnalyticsPostRow[], Error>({
    queryKey: [...ANALYTICS_POSTS_QUERY_KEY, platformFilter, activeScopeKey, windowQueryKey],
    queryFn: ({ signal }) =>
      fetchAnalyticsPosts({
        platform: platformFilter,
        instagramAccountId: selectedAccountId,
        threadsAccountId: selectedThreadsAccountId,
        from: dateWindow?.from,
        to: dateWindow?.to,
        tz: dateWindow?.tz,
        signal,
      }),
    retry: false,
  });

  const trendsQuery = useQuery<TrendBucket[], Error>({
    queryKey: [...ANALYTICS_TRENDS_QUERY_KEY, platformFilter, activeScopeKey, windowQueryKey],
    queryFn: ({ signal }) =>
      fetchAnalyticsTrends({
        platform: platformFilter,
        instagramAccountId: selectedAccountId,
        threadsAccountId: selectedThreadsAccountId,
        from: dateWindow?.from,
        to: dateWindow?.to,
        tz: dateWindow?.tz,
        signal,
      }),
    retry: false,
  });

  const collectMutation = useMutation<CollectionResult, Error>({
    mutationFn: () => collectAnalyticsInsights(),
    onMutate: () => {
      setCollectResult(null);
      setCollectError(null);
    },
    onSuccess: (result) => {
      setCollectResult(result);
      setCollectError(null);
      invalidateAllAnalytics();
    },
    onError: (err) => {
      setCollectResult(null);
      setCollectError(
        err instanceof Error ? err.message : 'Failed to collect insights.',
      );
    },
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
  const hasPillarSamples = hasValidPillarSamples(summary?.avgEngagementByPillar);

  const pillarBreakdown = useMemo(
    () =>
      summary
        ? buildMetricBreakdownRows(
            summary.pillarMetrics,
            summary.avgEngagementByPillar,
            pillarMetric,
            summary.recommendedPillar,
          )
        : { rows: [], mean: null },
    [summary, pillarMetric],
  );
  const toneBreakdown = useMemo(
    () =>
      summary
        ? buildMetricBreakdownRows(
            summary.toneMetrics,
            summary.avgEngagementByTone,
            toneMetric,
          )
        : { rows: [], mean: null },
    [summary, toneMetric],
  );
  const pillarRows = pillarBreakdown.rows;
  const toneRows = toneBreakdown.rows;
  const pillarMean = pillarBreakdown.mean;
  const toneMean = toneBreakdown.mean;
  const topPillar = useMemo(() => {
    if (!summary) return null;
    if (summary.pillarMetrics !== undefined) {
      const top = buildMetricBreakdownRows(
        summary.pillarMetrics,
        summary.avgEngagementByPillar,
        'engagementScore',
      ).rows[0];
      return top ? { key: top.key, score: top.score } : null;
    }
    return getTopBreakdownEntry(summary.avgEngagementByPillar);
  }, [summary]);
  const topTone = useMemo(() => {
    if (!summary) return null;
    if (summary.toneMetrics !== undefined) {
      const top = buildMetricBreakdownRows(
        summary.toneMetrics,
        summary.avgEngagementByTone,
        'engagementScore',
      ).rows[0];
      return top ? { key: top.key, score: top.score } : null;
    }
    return getTopBreakdownEntry(summary.avgEngagementByTone);
  }, [summary]);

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
      return { dotClass: 'ok', label: 'API Connected' };
    }
    return { dotClass: 'loading', label: 'Connecting…' };
  })();

  return (
    <div className="insights-page-shell">
      <header className="insights-page-header">
        <div className="insights-header-meta">
          <div className="logo-container">
            <h1 className="app-title">Analytics</h1>
          </div>
          <span className="insights-badge insights-badge-neutral" title={`API: ${apiBaseUrl}`}>
            <span className={`insights-api-dot ${apiStatus.dotClass}`} aria-hidden="true" />
            <span>{apiStatus.label}</span>
          </span>
        </div>

        <div className="insights-header-actions">
          <Button
            size="sm"
            variant="default"
            onClick={() => openAccountsModal()}
            data-testid="btn-insights-manage-accounts"
            leftSection={<Users size={15} aria-hidden="true" />}
          >
            Accounts
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={() => {
              setLogSuccessNotice(null);
              setIsLogModalOpen(true);
            }}
            data-testid="btn-insights-log-insight"
            leftSection={<PlusCircle size={15} aria-hidden="true" />}
          >
            Log Insight
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={() => collectMutation.mutate()}
            disabled={collectMutation.isPending}
            aria-busy={collectMutation.isPending}
            data-testid="btn-insights-collect-now"
            leftSection={
              collectMutation.isPending ? (
                <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <DownloadCloud size={15} aria-hidden="true" />
              )
            }
          >
            {collectMutation.isPending ? 'Collecting…' : 'Collect Now'}
          </Button>
          <Button
            size="sm"
            variant="default"
            onClick={() => {
              void summaryQuery.refetch();
              void postsQuery.refetch();
              void trendsQuery.refetch();
            }}
            disabled={isRefreshing || postsQuery.isFetching || trendsQuery.isFetching}
            aria-label="Refresh analytics summary"
            leftSection={
              isRefreshing || postsQuery.isFetching || trendsQuery.isFetching ? (
                <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <RefreshCw size={15} aria-hidden="true" />
              )
            }
          >
            Refresh
          </Button>
          <Button
            size="sm"
            disabled={!summary || !hasPillarSamples}
            onClick={() =>
              summary && hasPillarSamples && openInAuto({ pillar: summary.recommendedPillar })
            }
            rightSection={<ArrowRight size={15} aria-hidden="true" />}
          >
            Use Recommended
          </Button>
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
                  <Button
                    size="xs"
                    onClick={() => openAccountsModal({ rotateAccountId: expiredAccounts[0].id })}
                    data-testid="btn-rotate-expired-token"
                    leftSection={<KeyRound size={13} aria-hidden="true" />}
                  >
                    Rotate token
                  </Button>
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
                  <Button
                    size="xs"
                    variant="default"
                    onClick={() =>
                      openAccountsModal({ rotateAccountId: expiringSoonAccounts[0].id })
                    }
                    data-testid="btn-rotate-expiring-token"
                    leftSection={<KeyRound size={13} aria-hidden="true" />}
                  >
                    Rotate token
                  </Button>
                </div>
              )}
            </div>
          )}

          <div className="insights-filter-bar">
            <div
              className="insights-range-control"
              role="group"
              aria-label="Analytics platform filter"
            >
              <span className="ig-account-filter-label">Platform:</span>
              <SegmentedControl
                size="xs"
                value={platformFilter}
                onChange={(val) => handlePlatformChange(val as AnalyticsPlatform)}
                data={[
                  { value: 'INSTAGRAM', label: 'Instagram' },
                  { value: 'THREADS', label: 'Threads' },
                  { value: 'ALL', label: 'All' },
                ]}
                data-testid="insights-platform-filter"
              />
            </div>

            {platformFilter === 'INSTAGRAM' && accounts.length > 0 && (
              <div
                className="ig-account-filter-row"
                role="group"
                aria-label="Filter insights by Instagram account"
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

            {platformFilter === 'THREADS' && threadsAccounts.length > 0 && (
              <div
                className="ig-account-filter-row"
                role="group"
                aria-label="Filter insights by Threads account"
                data-testid="insights-threads-account-filters"
              >
                <span className="ig-account-filter-label">Threads Account:</span>
                <div className="ig-account-filter-pills">
                  <button
                    type="button"
                    className={`queue-filter-pill${threadsAccountFilter === 'ALL' ? ' is-active' : ''}`}
                    aria-pressed={threadsAccountFilter === 'ALL'}
                    data-testid="insights-threads-account-filter-all"
                    onClick={() => setThreadsAccountFilter('ALL')}
                  >
                    All
                  </button>
                  {threadsAccounts.map((acc) => {
                    const isActive = threadsAccountFilter === acc.id;
                    const tone = getHealthStatusTone(acc.status);
                    return (
                      <button
                        key={acc.id}
                        type="button"
                        className={`queue-filter-pill${isActive ? ' is-active' : ''}`}
                        aria-pressed={isActive}
                        data-testid={`insights-threads-account-filter-${acc.id}`}
                        onClick={() => setThreadsAccountFilter(acc.id)}
                      >
                        <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                        <span>{formatAccountHandle(acc.handle, acc.id)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className="insights-range-control"
              role="group"
              aria-label="Analytics date range"
            >
              <span className="ig-account-filter-label">Window:</span>
              <SegmentedControl
                size="xs"
                value={dateRange}
                onChange={(val) => setDateRange(val as InsightsDateRangePreset)}
                data={INSIGHTS_DATE_RANGE_OPTIONS.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                }))}
                data-testid="insights-date-range"
              />
            </div>
          </div>

          {logSuccessNotice && (
            <div
              role="status"
              aria-live="polite"
              className="insights-success-banner"
              data-testid="insights-log-success"
            >
              <div className="insights-success-copy">
                <div className="insights-success-title">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{logSuccessNotice}</span>
                </div>
              </div>
              <Button size="xs" variant="default" onClick={() => setLogSuccessNotice(null)}>
                Dismiss
              </Button>
            </div>
          )}

          {collectResult && (
            <div
              role="status"
              aria-live="polite"
              className="insights-success-banner"
              data-testid="insights-collect-result"
            >
              <div className="insights-success-copy">
                <div className="insights-success-title">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>
                    Insights collection finished: {collectResult.collected} collected ·{' '}
                    {collectResult.skipped} skipped · {collectResult.failed} failed
                  </span>
                </div>
                <p className="insights-success-detail">
                  Latest snapshots were saved and KPI totals refreshed automatically.
                </p>
              </div>
              <Button
                size="xs"
                variant="default"
                onClick={() => setCollectResult(null)}
              >
                Dismiss
              </Button>
            </div>
          )}

          {collectError && (
            <Alert
              color="red"
              variant="light"
              icon={<AlertTriangle size={16} aria-hidden="true" />}
              title="Could not collect insights"
              role="alert"
              mb="md"
              data-testid="insights-collect-error"
            >
              <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
                <Text size="sm">{collectError}</Text>
                <Button
                  size="xs"
                  variant="default"
                  onClick={() => collectMutation.mutate()}
                  disabled={collectMutation.isPending}
                  leftSection={<RotateCcw size={14} aria-hidden="true" />}
                >
                  Retry
                </Button>
              </Group>
            </Alert>
          )}

          {summaryQuery.isError && (
            <Alert
              color="red"
              variant="light"
              icon={<AlertTriangle size={16} aria-hidden="true" />}
              title="Could not load analytics summary"
              role="alert"
              mb="md"
            >
              <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
                <div>
                  <Text size="sm">
                    {summaryQuery.error?.message || `Unable to reach ${apiBaseUrl}/api/v1/analytics/summary.`}
                  </Text>
                  <Text size="xs" c="dimmed" mt={4}>
                    Your locally saved drafts, slide JSON, and Brand Kits remain intact.
                  </Text>
                </div>
                <Button
                  size="xs"
                  variant="default"
                  leftSection={<RotateCcw size={14} aria-hidden="true" />}
                  onClick={() => void summaryQuery.refetch()}
                  disabled={isRefreshing}
                >
                  Retry
                </Button>
              </Group>
            </Alert>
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
                    <h2 className="insights-spotlight-title">
                      {hasPillarSamples ? summary.recommendedPillar : 'Insufficient data'}
                    </h2>
                    <p className="insights-spotlight-sub">
                      {hasPillarSamples
                        ? '80% Exploit top engagement · 20% Explore default pillars to avoid local optima.'
                        : 'Capture posts with a valid pillar before a performance-backed recommendation appears.'}
                    </p>
                    <div className="insights-spotlight-actions">
                      <Button
                        size="xs"
                        disabled={!hasPillarSamples}
                        onClick={() =>
                          hasPillarSamples && openInAuto({ pillar: summary.recommendedPillar })
                        }
                        rightSection={<ArrowRight size={14} aria-hidden="true" />}
                      >
                        {hasPillarSamples ? 'Open in /auto' : 'No recommendation yet'}
                      </Button>
                    </div>
                  </div>
                  <BanditSplitRing />
                </article>

                <article className="insights-stat-card">
                  <div className="insights-stat-top">
                    <span className="insights-stat-label">Unique Posts</span>
                    <BarChart3 size={14} aria-hidden="true" />
                  </div>
                  <div className="insights-stat-value">
                    {summary.totalPosts ?? summary.totalSamples}
                  </div>
                  <p className="insights-stat-sub">
                    {summary.totalPosts !== undefined && summary.totalSamples > summary.totalPosts
                      ? `${summary.totalSamples} total snapshots collected.`
                      : 'Deduplicated latest snapshot per post.'}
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

              {summary.totalSamples > 0 && <InsightsMetricsStrip summary={summary} />}

              {summary.totalSamples === 0 ? (
                <section className="insights-empty-card" aria-label="No analytics samples yet">
                  <h2 className="insights-empty-title">
                    {selectedAccount
                      ? `No post insights captured yet for ${formatAccountHandle(selectedAccount.handle, selectedAccount.id)}`
                      : selectedThreadsAccount
                        ? `No Threads insights captured yet for ${formatAccountHandle(selectedThreadsAccount.handle, selectedThreadsAccount.id)}`
                        : platformFilter === 'THREADS'
                          ? 'No Threads post insights captured yet'
                          : platformFilter === 'ALL'
                            ? 'No Instagram or Threads insights captured yet'
                            : 'No post insights captured yet'}
                  </h2>
                  <p className="insights-empty-desc">
                    {platformFilter === 'THREADS' ? (
                      <>
                        Once Threads post metrics are collected via <strong>Collect Now</strong> or
                        scheduled collection, Threads engagement breakdowns will appear here.
                      </>
                    ) : platformFilter === 'ALL' ? (
                      <>
                        Once Instagram or Threads post metrics are collected via{' '}
                        <strong>Collect Now</strong> or scheduled collection, combined engagement
                        breakdowns will appear here.
                      </>
                    ) : (
                      <>
                        Once carousel metrics are recorded via{' '}
                        <code>POST /api/v1/analytics/insights</code> or scheduled collection, pillar
                        and tone engagement breakdowns will appear here.
                      </>
                    )}{' '}
                    In the meantime, you can start in <strong>/auto</strong> using the default
                    recommendation:{' '}
                    {hasPillarSamples
                      ? <strong>{summary.recommendedPillar}</strong>
                      : <strong>No performance-backed recommendation is available</strong>}
                    .
                  </p>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    {selectedAccount && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => setAccountFilter('ALL')}
                      >
                        Show All Accounts
                      </Button>
                    )}
                    {selectedThreadsAccount && (
                      <Button
                        size="sm"
                        variant="default"
                        onClick={() => setThreadsAccountFilter('ALL')}
                      >
                        Show All Threads Accounts
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={!hasPillarSamples}
                      onClick={() =>
                        hasPillarSamples && openInAuto({ pillar: summary.recommendedPillar })
                      }
                      rightSection={<ArrowRight size={15} aria-hidden="true" />}
                    >
                      {hasPillarSamples
                        ? `Open /auto with ${summary.recommendedPillar}`
                        : 'No pillar recommendation yet'}
                    </Button>
                  </div>
                </section>
              ) : (
                <section className="insights-section" aria-label="Engagement breakdowns">
                  <div className="insights-section-header">
                    <div>
                      <div className="insights-section-eyebrow">Performance Averages</div>
                      <h2 className="insights-section-heading">Engagement Breakdowns</h2>
                    </div>
                    <SegmentedControl
                      size="xs"
                      value={chartMode}
                      onChange={(val) => setChartMode(val as ChartMode)}
                      aria-label="Breakdown chart mode"
                      data={[
                        { value: 'bars', label: 'Bars' },
                        { value: 'radial', label: 'Radial' },
                      ]}
                    />
                  </div>

                  <div className="insights-breakdown-grid">
                    <InsightsBreakdownPanel
                      title="Engagement by Pillar"
                      subtitle="Click any row to filter Discovery by pillar"
                      accent="cyan"
                      rows={pillarRows}
                      meanScore={pillarMean}
                      chartMode={chartMode}
                      activeMetric={pillarMetric}
                      onMetricChange={setPillarMetric}
                      metricDataAvailable={
                        pillarMetric === 'engagementScore' || summary.pillarMetrics !== undefined
                      }
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="pillar"
                      footnote="Ranked using the latest snapshot per unique post. Posts without a pillar tag are excluded."
                      selectedKey={discoveryPillar}
                      onSelectRow={handleSyncPillar}
                    />

                    <InsightsBreakdownPanel
                      title="Engagement by Tone"
                      subtitle="Click any row to filter Discovery by tone"
                      accent="violet"
                      rows={toneRows}
                      meanScore={toneMean}
                      chartMode={chartMode}
                      activeMetric={toneMetric}
                      onMetricChange={setToneMetric}
                      metricDataAvailable={
                        toneMetric === 'engagementScore' || summary.toneMetrics !== undefined
                      }
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="tone"
                      footnote="Ranked using the latest snapshot per unique post. Posts without a tone tag are excluded."
                      selectedKey={discoveryTone}
                      onSelectRow={handleSyncTone}
                    />
                  </div>
                </section>
              )}
            </>
          )}

          <InsightsTrendChart
            buckets={trendsQuery.data ?? []}
            isLoading={trendsQuery.isPending && !trendsQuery.data}
            isError={trendsQuery.isError}
            errorMessage={trendsQuery.error?.message}
            onRetry={() => void trendsQuery.refetch()}
            rangeLabel={dateRange === 'all' ? 'Last 30 days (default)' : rangeLabel}
          />

          {summary && summary.totalSamples > 0 && (
            <InsightsFormatBreakdown formatMetrics={summary.formatMetrics} />
          )}

          <InsightsPostExplorer
            posts={postsQuery.data ?? []}
            accountsById={accountsById}
            threadsAccountsById={threadsAccountsById}
            platformFilter={platformFilter}
            isLoading={postsQuery.isPending && !postsQuery.data}
            isError={postsQuery.isError}
            errorMessage={postsQuery.error?.message}
            onRetry={() => void postsQuery.refetch()}
          />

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
                  <PillarCombobox
                    id="discovery-pillar-input"
                    className="insights-input"
                    value={discoveryPillar}
                    options={DISCOVERY_PILLAR_SUGGESTIONS}
                    showLanguageHint
                    onChange={(nextValue) => {
                      setDiscoveryPillar(nextValue);
                      setSyncNotice(null);
                    }}
                    placeholder="Go Bites"
                  />
                </div>

                <div className="insights-field">
                  <label htmlFor="discovery-tone-select">Tone</label>
                  <NativeSelect
                    id="discovery-tone-select"
                    size="xs"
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
                  </NativeSelect>
                </div>

                <div className="insights-field">
                  <label htmlFor="discovery-limit-input">Limit (1–10)</label>
                  <TextInput
                    id="discovery-limit-input"
                    type="number"
                    size="xs"
                    min={1}
                    max={10}
                    step="1"
                    value={discoveryLimitInput}
                    onChange={(e) => setDiscoveryLimitInput(e.target.value)}
                    aria-describedby="discovery-limit-hint"
                  />
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={isDiscoveryBusy}
                  aria-busy={isPreviewLoading}
                  leftSection={
                    isPreviewLoading ? (
                      <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
                    ) : (
                      <Compass size={15} aria-hidden="true" />
                    )
                  }
                >
                  {isPreviewLoading ? 'Previewing…' : 'Preview Candidates'}
                </Button>

                <Button
                  size="sm"
                  color="violet"
                  className="insights-btn-violet"
                  disabled={isDiscoveryBusy}
                  aria-busy={isTriggerLoading}
                  onClick={runTrigger}
                  leftSection={
                    isTriggerLoading ? (
                      <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
                    ) : (
                      <Play size={14} aria-hidden="true" />
                    )
                  }
                >
                  {isTriggerLoading ? 'Queueing…' : 'Queue Batch'}
                </Button>
              </form>

              <div className="insights-endpoint-bar">
                <code>{previewEndpointDisplay}</code>
                <span id="discovery-limit-hint" className="insights-endpoint-meta">
                  Valid range: 1–10 · no Job created on preview
                </span>
              </div>

              {discoveryError && (
                <Alert
                  color="red"
                  variant="light"
                  icon={<AlertTriangle size={16} aria-hidden="true" />}
                  title={discoveryError.title}
                >
                  <Group justify="space-between" align="flex-start" gap="sm" wrap="wrap">
                    <div>
                      <p className="insights-error-detail">{discoveryError.message}</p>
                      <p className="insights-error-safe-note">
                        Your locally saved drafts, slide JSON, and Brand Kits remain intact.
                      </p>
                    </div>
                    <Button
                      size="xs"
                      variant="default"
                      disabled={isDiscoveryBusy}
                      onClick={handleRetryDiscovery}
                      leftSection={<RotateCcw size={14} aria-hidden="true" />}
                    >
                      Retry
                    </Button>
                  </Group>
                </Alert>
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
                    View in Queue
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
                            <Button
                              size="xs"
                              variant="default"
                              onClick={() => handoff && openInAuto(handoff)}
                              rightSection={<ArrowRight size={13} aria-hidden="true" />}
                            >
                              Open in /auto
                            </Button>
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

      <LogInsightModal
        opened={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        accounts={accounts}
        defaultAccountId={selectedAccountId}
        onSuccess={() => {
          setLogSuccessNotice('Insight snapshot saved. KPIs, trends, and posts refreshed.');
          invalidateAllAnalytics();
        }}
      />
    </div>
  );
}
