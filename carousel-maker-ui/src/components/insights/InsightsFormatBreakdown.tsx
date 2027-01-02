import type { GroupMetrics } from '../../services/instaApi';
import {
  formatCompactMetric,
  formatEngagementScore,
  formatMediaFormatLabel,
} from '../../utils/insightsHelpers';

interface InsightsFormatBreakdownProps {
  formatMetrics: Readonly<Record<string, GroupMetrics>> | undefined;
}

const FORMAT_ORDER = [
  'CAROUSEL',
  'SINGLE_IMAGE',
  'STORY',
  'REEL',
  'THREADS_TEXT',
  'THREADS',
  'UNKNOWN',
] as const;

export default function InsightsFormatBreakdown({
  formatMetrics,
}: InsightsFormatBreakdownProps) {
  const entries = formatMetrics
    ? Object.entries(formatMetrics).sort(([a, ga], [b, gb]) => {
        if (gb.avgEngagementScore !== ga.avgEngagementScore) {
          return gb.avgEngagementScore - ga.avgEngagementScore;
        }
        const ai = FORMAT_ORDER.indexOf(a as (typeof FORMAT_ORDER)[number]);
        const bi = FORMAT_ORDER.indexOf(b as (typeof FORMAT_ORDER)[number]);
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      })
    : [];

  return (
    <section
      className="insights-section"
      aria-label="Media format performance"
      data-testid="insights-format-breakdown"
    >
      <div className="insights-section-header">
        <div>
          <div className="insights-section-eyebrow">Latest Snapshot By Format</div>
          <h2 className="insights-section-heading">Format Performance</h2>
        </div>
      </div>

      <article className="insights-panel-card">
        {entries.length === 0 ? (
          <div className="insights-panel-empty">
            No format breakdown available for this window yet.
          </div>
        ) : (
          <div className="insights-posts-table-wrap">
            <table className="insights-posts-table">
              <thead>
                <tr>
                  <th scope="col">Format</th>
                  <th scope="col" className="insights-posts-num-col">Posts</th>
                  <th scope="col" className="insights-posts-num-col">Avg Views</th>
                  <th scope="col" className="insights-posts-num-col">Avg Reach</th>
                  <th scope="col" className="insights-posts-num-col">Avg Likes</th>
                  <th scope="col" className="insights-posts-num-col">Avg Comments</th>
                  <th scope="col" className="insights-posts-num-col">Avg Saves</th>
                  <th scope="col" className="insights-posts-num-col">Avg Shares</th>
                  <th scope="col" className="insights-posts-num-col">Avg Score</th>
                </tr>
              </thead>
              <tbody>
                {entries.map(([formatKey, stats]) => (
                  <tr key={formatKey} data-testid={`insights-format-row-${formatKey}`}>
                    <td>
                      <span className="insights-badge insights-badge-neutral">
                        {formatMediaFormatLabel(formatKey)}
                      </span>
                    </td>
                    <td className="insights-posts-num-col">{stats.postCount}</td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgViews)}
                    </td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgReach)}
                    </td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgLikes)}
                    </td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgComments)}
                    </td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgSaved)}
                    </td>
                    <td className="insights-posts-num-col">
                      {formatCompactMetric(stats.avgShares)}
                    </td>
                    <td className="insights-posts-num-col insights-posts-score">
                      {formatEngagementScore(stats.avgEngagementScore)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
}
