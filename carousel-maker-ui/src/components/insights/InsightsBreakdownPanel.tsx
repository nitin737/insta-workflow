import {
  INSIGHTS_METRIC_OPTIONS,
  formatMetricDelta,
  formatMetricValue,
  type BreakdownRow,
  type InsightsMetricKey,
} from '../../utils/insightsHelpers';

export type BreakdownChartMode = 'bars' | 'radial';

interface InsightsBreakdownPanelProps {
  title: string;
  subtitle: string;
  accent: 'cyan' | 'violet';
  rows: readonly BreakdownRow[];
  meanScore: number | null;
  chartMode: BreakdownChartMode;
  activeMetric: InsightsMetricKey;
  onMetricChange: (metric: InsightsMetricKey) => void;
  metricDataAvailable?: boolean;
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

export default function InsightsBreakdownPanel({
  title,
  subtitle,
  accent,
  rows,
  meanScore,
  chartMode,
  activeMetric,
  onMetricChange,
  metricDataAvailable = true,
  totalSamples,
  emptyFieldLabel,
  footnote,
  selectedKey,
  onSelectRow,
}: InsightsBreakdownPanelProps) {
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
            Avg {formatMetricValue(meanScore, activeMetric)}
          </span>
        )}
      </div>

      <div
        className="insights-metric-switcher"
        role="group"
        aria-label={`${title} metric selector`}
      >
        {INSIGHTS_METRIC_OPTIONS.map((option) => {
          const isActive = option.key === activeMetric;
          return (
            <button
              key={option.key}
              type="button"
              className={`insights-metric-pill${isActive ? ` is-active is-active-${accent}` : ''}`}
              aria-pressed={isActive}
              onClick={() => onMetricChange(option.key)}
              data-testid={`insights-metric-${emptyFieldLabel}-${option.key}`}
            >
              {option.shortLabel}
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <div className="insights-panel-empty">
          {!metricDataAvailable
            ? `Per-metric ${emptyFieldLabel} breakdowns are unavailable from this API response. Switch back to Score or update insta-api.`
            : totalSamples > 0
              ? `All ${totalSamples} recorded sample${totalSamples === 1 ? '' : 's'} have a null or blank ${emptyFieldLabel}, so no grouped averages are shown here.`
              : `No ${emptyFieldLabel} averages yet. Capture PostInsight samples to populate this breakdown.`}
        </div>
      ) : chartMode === 'bars' ? (
        <div className="insights-bar-list">
          {rows.map((row, index) => {
            const isSelected = normalizedSelected.length > 0 && row.key === normalizedSelected;
            const formattedValue = formatMetricValue(row.score, activeMetric);
            return (
              <button
                key={row.key}
                type="button"
                className={`insights-bar-row ${row.isRecommended ? 'is-recommended' : ''} ${
                  isSelected ? `is-selected-${accent}` : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => onSelectRow(row.key)}
                aria-label={`Sync ${row.key} to Discovery controls (${formattedValue})`}
              >
                <div className="insights-bar-row-top">
                  <span className="insights-bar-name">
                    <span className="insights-bar-rank">#{index + 1}</span>
                    <span>{row.key}</span>
                    {typeof row.postCount === 'number' && (
                      <span
                        className="insights-badge insights-badge-neutral insights-count-badge"
                        title={`${row.postCount} unique post${row.postCount === 1 ? '' : 's'}`}
                      >
                        n={row.postCount}
                      </span>
                    )}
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
                    <span className="insights-bar-score">{formattedValue}</span>
                    <span className="insights-bar-delta">
                      {formatMetricDelta(row.deltaFromMean, activeMetric)}
                    </span>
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
            const formattedValue = formatMetricValue(row.score, activeMetric);
            return (
              <button
                key={row.key}
                type="button"
                className={`insights-radial-tile ${row.isRecommended ? 'is-recommended' : ''} ${
                  isSelected ? `is-selected-${accent}` : ''
                }`}
                aria-pressed={isSelected}
                onClick={() => onSelectRow(row.key)}
                aria-label={`Sync ${row.key} to Discovery controls (${formattedValue})`}
              >
                <div className="insights-mini-ring">
                  <MiniProgressRing percent={row.percentOfMax} accent={accent} />
                  <span className="insights-mini-ring-val">{formattedValue}</span>
                </div>
                <div className="insights-radial-meta">
                  <span className="insights-radial-key">{row.key}</span>
                  <span className="insights-radial-sub">
                    {typeof row.postCount === 'number' ? `n=${row.postCount} · ` : ''}
                    {formatMetricDelta(row.deltaFromMean, activeMetric)}
                  </span>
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
