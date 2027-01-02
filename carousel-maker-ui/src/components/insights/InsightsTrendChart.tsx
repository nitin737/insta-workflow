import { useMemo, useState } from 'react';
import { Alert, Button, Group, SegmentedControl, Skeleton, Text } from '@mantine/core';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { TrendBucket } from '../../services/instaApi';
import { formatCompactMetric, formatEngagementScore } from '../../utils/insightsHelpers';

export type TrendMetricKey = 'views' | 'reach' | 'avgEngagementScore';

interface InsightsTrendChartProps {
  buckets: readonly TrendBucket[];
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  rangeLabel: string;
}

const CHART_WIDTH = 960;
const CHART_HEIGHT = 220;
const PAD_LEFT = 56;
const PAD_RIGHT = 20;
const PAD_TOP = 18;
const PAD_BOTTOM = 34;

const METRIC_META: Record<TrendMetricKey, { label: string; color: string }> = {
  views: { label: 'Views', color: '#00ADD8' },
  reach: { label: 'Reach', color: '#8B5CF6' },
  avgEngagementScore: { label: 'Engagement Score', color: '#34D399' },
};

const formatTrendValue = (value: number, metric: TrendMetricKey): string =>
  metric === 'avgEngagementScore' ? formatEngagementScore(value) : formatCompactMetric(value);

const formatShortDate = (ymd: string): string => {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const date = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  if (Number.isNaN(date.getTime())) return ymd;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};

export default function InsightsTrendChart({
  buckets,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  rangeLabel,
}: InsightsTrendChartProps) {
  const [metric, setMetric] = useState<TrendMetricKey>('views');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const meta = METRIC_META[metric];

  const chart = useMemo(() => {
    const plotW = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
    const plotH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const values = buckets.map((b) => b[metric]);
    const rawMax = values.length > 0 ? Math.max(...values) : 0;
    const maxVal = rawMax > 0 ? rawMax : 1;

    const points = buckets.map((bucket, idx) => {
      const x =
        buckets.length === 1
          ? PAD_LEFT + plotW / 2
          : PAD_LEFT + (idx / (buckets.length - 1)) * plotW;
      const y = PAD_TOP + plotH - (bucket[metric] / maxVal) * plotH;
      return { x, y, bucket, value: bucket[metric] };
    });

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    const areaPath =
      points.length > 0
        ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(PAD_TOP + plotH).toFixed(1)} Z`
        : '';

    const yTicks = [0, 0.5, 1].map((ratio) => ({
      y: PAD_TOP + plotH - ratio * plotH,
      label: formatTrendValue(maxVal * ratio, metric),
    }));

    const xTickIndices =
      buckets.length <= 2
        ? buckets.map((_, i) => i)
        : [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1];

    return { points, linePath, areaPath, yTicks, xTickIndices, rawMax, plotH };
  }, [buckets, metric]);

  const activePoint =
    activeIndex !== null && activeIndex >= 0 && activeIndex < chart.points.length
      ? chart.points[activeIndex]
      : chart.points.length > 0
        ? chart.points[chart.points.length - 1]
        : null;

  return (
    <section
      className="insights-section"
      aria-label="Performance trends"
      data-testid="insights-trend-chart"
    >
      <div className="insights-section-header">
        <div>
          <div className="insights-section-eyebrow">Cumulative Daily Snapshots · {rangeLabel}</div>
          <h2 className="insights-section-heading">Performance Trends</h2>
        </div>
        <SegmentedControl
          size="xs"
          value={metric}
          onChange={(val) => setMetric(val as TrendMetricKey)}
          aria-label="Trend chart metric"
          data={[
            { value: 'views', label: 'Views' },
            { value: 'reach', label: 'Reach' },
            { value: 'avgEngagementScore', label: 'Score' },
          ]}
        />
      </div>

      <article className="insights-panel-card">
        {isError && (
          <Alert
            color="red"
            variant="light"
            icon={<AlertTriangle size={16} aria-hidden="true" />}
            title="Could not load performance trends"
            role="alert"
            data-testid="insights-trends-error"
          >
            <Group justify="space-between" align="flex-start" wrap="wrap" gap="sm">
              <Text size="sm">{errorMessage || 'Unable to fetch GET /api/v1/analytics/trends.'}</Text>
              <Button
                size="xs"
                variant="default"
                onClick={onRetry}
                leftSection={<RotateCcw size={14} aria-hidden="true" />}
              >
                Retry
              </Button>
            </Group>
          </Alert>
        )}

        {isLoading && <Skeleton height={220} radius="md" />}

        {!isLoading && !isError && (buckets.length === 0 || chart.rawMax === 0) && (
          <div className="insights-panel-empty" data-testid="insights-trends-empty">
            No trend snapshots recorded for this window yet. Log an insight or run{' '}
            <strong>Collect Now</strong> to populate daily history.
          </div>
        )}

        {!isLoading && !isError && buckets.length > 0 && chart.rawMax > 0 && (
          <>
            {activePoint && (
              <div className="insights-trend-readout" data-testid="insights-trend-readout">
                <span className="insights-badge insights-badge-neutral">
                  {formatShortDate(activePoint.bucket.date)}
                </span>
                <span className="insights-trend-readout-value" style={{ color: meta.color }}>
                  {meta.label}: {formatTrendValue(activePoint.value, metric)}
                </span>
                <span className="insights-post-sub">
                  {activePoint.bucket.postCount} unique post
                  {activePoint.bucket.postCount === 1 ? '' : 's'}
                </span>
              </div>
            )}

            <div className="insights-trend-svg-wrap">
              <svg
                viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
                role="img"
                aria-label={`${meta.label} trend over ${buckets.length} days`}
                className="insights-trend-svg"
                onMouseLeave={() => setActiveIndex(null)}
              >
                {chart.yTicks.map((tick) => (
                  <g key={tick.y}>
                    <line
                      x1={PAD_LEFT}
                      x2={CHART_WIDTH - PAD_RIGHT}
                      y1={tick.y}
                      y2={tick.y}
                      stroke="rgba(148, 163, 184, 0.16)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={PAD_LEFT - 10}
                      y={tick.y + 4}
                      textAnchor="end"
                      className="insights-trend-axis-label"
                    >
                      {tick.label}
                    </text>
                  </g>
                ))}

                <path d={chart.areaPath} fill={meta.color} opacity="0.14" />
                <path
                  d={chart.linePath}
                  fill="none"
                  stroke={meta.color}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />

                {chart.points.map((point, idx) => {
                  const isFocused = activePoint?.bucket.date === point.bucket.date;
                  return (
                    <g key={point.bucket.date}>
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={isFocused ? 5.5 : 3}
                        fill={isFocused ? meta.color : 'var(--mantine-color-dark-6)'}
                        stroke={meta.color}
                        strokeWidth="2"
                      />
                      <circle
                        cx={point.x}
                        cy={point.y}
                        r={12}
                        fill="transparent"
                        tabIndex={0}
                        aria-label={`${formatShortDate(point.bucket.date)}: ${meta.label} ${formatTrendValue(point.value, metric)} across ${point.bucket.postCount} posts`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onFocus={() => setActiveIndex(idx)}
                        onBlur={() => setActiveIndex(null)}
                      />
                    </g>
                  );
                })}

                {chart.xTickIndices.map((idx) => {
                  const p = chart.points[idx];
                  if (!p) return null;
                  return (
                    <text
                      key={p.bucket.date}
                      x={p.x}
                      y={CHART_HEIGHT - 10}
                      textAnchor={idx === 0 ? 'start' : idx === chart.points.length - 1 ? 'end' : 'middle'}
                      className="insights-trend-axis-label"
                    >
                      {formatShortDate(p.bucket.date)}
                    </text>
                  );
                })}
              </svg>
            </div>
          </>
        )}
      </article>
    </section>
  );
}
