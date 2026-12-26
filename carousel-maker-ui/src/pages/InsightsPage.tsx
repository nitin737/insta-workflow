import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { fetchAnalyticsSummary, getInstaApiBaseUrl, type AnalyticsSummary } from '../services/instaApi';
import {
  buildAutoHandoffState,
  buildBreakdownRows,
  computeBreakdownMean,
  formatEngagementScore,
  formatScoreDelta,
  getTopBreakdownEntry,
  type AutoGeneratorHandoff,
  type BreakdownRow,
} from '../utils/insightsHelpers';

const ANALYTICS_SUMMARY_QUERY_KEY = ['analytics-summary'] as const;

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
  onSelectRow,
}: BreakdownPanelProps) {
  const accentClass = accent === 'cyan' ? 'cyan-accent' : 'violet-accent';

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
          {rows.map((row, index) => (
            <button
              key={row.key}
              type="button"
              className={`insights-bar-row ${row.isRecommended ? 'is-recommended' : ''}`}
              onClick={() => onSelectRow(row.key)}
              aria-label={`Open ${row.key} in Auto-Generate (${formatEngagementScore(row.score)})`}
            >
              <div className="insights-bar-row-top">
                <span className="insights-bar-name">
                  <span className="insights-bar-rank">#{index + 1}</span>
                  <span>{row.key}</span>
                  {row.isRecommended && (
                    <span className="insights-badge insights-badge-cyan">Recommended</span>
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
          ))}
        </div>
      ) : (
        <div className="insights-radial-grid">
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              className={`insights-radial-tile ${row.isRecommended ? 'is-recommended' : ''}`}
              onClick={() => onSelectRow(row.key)}
              aria-label={`Open ${row.key} in Auto-Generate (${formatEngagementScore(row.score)})`}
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
              </div>
            </button>
          ))}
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
  const [chartMode, setChartMode] = useState<ChartMode>('bars');
  const apiBaseUrl = getInstaApiBaseUrl();

  const summaryQuery = useQuery<AnalyticsSummary, Error>({
    queryKey: ANALYTICS_SUMMARY_QUERY_KEY,
    queryFn: ({ signal }) => fetchAnalyticsSummary({ signal }),
    retry: false,
  });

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
                  <h2 className="insights-empty-title">No post insights captured yet</h2>
                  <p className="insights-empty-desc">
                    Once carousel metrics are recorded via{' '}
                    <code>POST /api/v1/analytics/insights</code> or scheduled collection, pillar and
                    tone engagement breakdowns will appear here. In the meantime, you can start in{' '}
                    <strong>/auto</strong> using the default recommendation:{' '}
                    <strong>{summary.recommendedPillar}</strong>.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openInAuto({ pillar: summary.recommendedPillar })}
                  >
                    Open /auto with {summary.recommendedPillar}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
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
                      subtitle="avgEngagementByPillar · click any row to pre-fill /auto"
                      accent="cyan"
                      rows={pillarRows}
                      meanScore={pillarMean}
                      chartMode={chartMode}
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="pillar"
                      footnote="Null and blank pillar rows are excluded from this breakdown; persisted key casing is preserved verbatim."
                      onSelectRow={(pillar) => openInAuto({ pillar })}
                    />

                    <BreakdownPanel
                      title="Engagement by Tone"
                      subtitle="avgEngagementByTone · click any row to pre-fill /auto"
                      accent="violet"
                      rows={toneRows}
                      meanScore={toneMean}
                      chartMode={chartMode}
                      totalSamples={summary.totalSamples}
                      emptyFieldLabel="tone"
                      footnote="Null and blank tone rows are excluded from this breakdown; persisted key casing is preserved verbatim."
                      onSelectRow={(tone) => openInAuto({ tone })}
                    />
                  </div>
                </section>
              )}
            </>
          )}

          {/* Story 6.2 mount slot: GitHub Discovery Radar card renders directly below Breakdowns */}
          <section className="insights-discovery-slot" aria-label="Discovery slot" data-slot="discovery-radar" />
        </main>
      </div>
    </div>
  );
}
