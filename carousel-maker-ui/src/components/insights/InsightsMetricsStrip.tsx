import {
  Bookmark,
  Clock,
  Eye,
  Heart,
  MessageCircle,
  Share2,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { AnalyticsSummary } from '../../services/instaApi';
import {
  formatCapturedTimestamp,
  formatCompactMetric,
  formatEngagementScore,
} from '../../utils/insightsHelpers';

interface InsightsMetricsStripProps {
  summary: AnalyticsSummary;
}

interface KpiCardItem {
  key: string;
  label: string;
  total: string;
  avg: string;
  accent: 'cyan' | 'violet' | 'emerald' | 'amber' | 'neutral';
  icon: typeof Eye;
}

export default function InsightsMetricsStrip({ summary }: InsightsMetricsStripProps) {
  const totals = summary.totals;
  const averages = summary.averages;
  const totalPosts = summary.totalPosts ?? summary.totalSamples;
  const snapshotNote =
    summary.totalSamples > totalPosts
      ? `${totalPosts} unique post${totalPosts === 1 ? '' : 's'} · ${summary.totalSamples} snapshots`
      : `${totalPosts} unique post${totalPosts === 1 ? '' : 's'}`;

  const cards: KpiCardItem[] = [
    {
      key: 'views',
      label: 'Views',
      total: totals ? formatCompactMetric(totals.views) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.views)} / post` : 'No data',
      accent: 'cyan',
      icon: Eye,
    },
    {
      key: 'reach',
      label: 'Reach',
      total: totals ? formatCompactMetric(totals.reach) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.reach)} / post` : 'No data',
      accent: 'cyan',
      icon: Users,
    },
    {
      key: 'likes',
      label: 'Likes',
      total: totals ? formatCompactMetric(totals.likes) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.likes)} / post` : 'No data',
      accent: 'violet',
      icon: Heart,
    },
    {
      key: 'comments',
      label: 'Comments',
      total: totals ? formatCompactMetric(totals.comments) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.comments)} / post` : 'No data',
      accent: 'violet',
      icon: MessageCircle,
    },
    {
      key: 'saved',
      label: 'Saves',
      total: totals ? formatCompactMetric(totals.saved) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.saved)} / post` : 'No data',
      accent: 'emerald',
      icon: Bookmark,
    },
    {
      key: 'shares',
      label: 'Shares',
      total: totals ? formatCompactMetric(totals.shares) : '—',
      avg: averages ? `Avg ${formatCompactMetric(averages.shares)} / post` : 'No data',
      accent: 'amber',
      icon: Share2,
    },
    {
      key: 'engagementScore',
      label: 'Weighted Score',
      total: totals ? formatEngagementScore(totals.engagementScore) : '—',
      avg: averages ? `Avg ${formatEngagementScore(averages.engagementScore)} / post` : 'No data',
      accent: 'neutral',
      icon: TrendingUp,
    },
  ];

  return (
    <section
      className="insights-section"
      aria-label="Latest post performance metrics"
      data-testid="insights-metrics-strip"
    >
      <div className="insights-section-header">
        <div>
          <div className="insights-section-eyebrow">Latest Snapshot Per Post</div>
          <h2 className="insights-section-heading">Performance Totals &amp; Averages</h2>
        </div>
        <div className="insights-kpi-meta">
          <span className="insights-badge insights-badge-neutral">{snapshotNote}</span>
          <span
            className="insights-badge insights-badge-neutral"
            data-testid="insights-last-collected"
          >
            <Clock size={12} aria-hidden="true" />
            <span>Last collected: {formatCapturedTimestamp(summary.lastCollectedAt)}</span>
          </span>
        </div>
      </div>

      <div className="insights-kpi-grid">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.key}
              className={`insights-kpi-card insights-kpi-card--${card.accent}`}
              data-testid={`insights-kpi-${card.key}`}
            >
              <div className="insights-kpi-top">
                <span className="insights-stat-label">{card.label}</span>
                <Icon size={14} className="insights-kpi-icon" aria-hidden="true" />
              </div>
              <div className="insights-kpi-value">{card.total}</div>
              <p className="insights-kpi-sub">{card.avg}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
