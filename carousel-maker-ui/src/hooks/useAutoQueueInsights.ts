import { useQuery } from '@tanstack/react-query';
import { fetchAnalyticsSummary } from '../services/instaApi';
import { hasValidPillarSamples } from '../utils/insightsHelpers';

export const AUTO_QUEUE_INSIGHTS_KEY = ['analytics-summary'] as const;
const INSIGHTS_STALE_TIME_MS = 5 * 60_000;

export interface UseAutoQueueInsightsOptions {
  enabled?: boolean;
}

export interface UseAutoQueueInsightsResult {
  recommendedPillar: string | null;
  totalSamples: number;
  isLoading: boolean;
}

/**
 * Best-effort advisory hook fetching the winning content pillar from
 * `GET /api/v1/analytics/summary`. Fails silently when analytics are
 * unreachable, erroring, or have zero samples.
 */
export function useAutoQueueInsights(
  instagramAccountId?: string | null,
  options: UseAutoQueueInsightsOptions = {},
): UseAutoQueueInsightsResult {
  const normalizedAccountId =
    typeof instagramAccountId === 'string' &&
    instagramAccountId.trim() &&
    instagramAccountId.trim() !== 'ALL'
      ? instagramAccountId.trim()
      : null;

  const query = useQuery({
    queryKey: [...AUTO_QUEUE_INSIGHTS_KEY, normalizedAccountId ?? 'ALL'],
    enabled: options.enabled ?? true,
    retry: false,
    staleTime: INSIGHTS_STALE_TIME_MS,
    queryFn: async ({ signal }) => {
      try {
        const summary = await fetchAnalyticsSummary({
          instagramAccountId: normalizedAccountId ?? undefined,
          signal,
        });
        const pillar =
          typeof summary?.recommendedPillar === 'string' ? summary.recommendedPillar.trim() : '';
        const hasPillarSamples = hasValidPillarSamples(summary?.avgEngagementByPillar);
        const totalSamples =
          typeof summary?.totalSamples === 'number' && Number.isFinite(summary.totalSamples)
            ? summary.totalSamples
            : 0;
        if (totalSamples <= 0 || !pillar || !hasPillarSamples) {
          return { recommendedPillar: null, totalSamples: 0 };
        }
        return { recommendedPillar: pillar, totalSamples };
      } catch {
        return { recommendedPillar: null, totalSamples: 0 };
      }
    },
  });

  return {
    recommendedPillar: query.data?.recommendedPillar ?? null,
    totalSamples: query.data?.totalSamples ?? 0,
    isLoading: query.isLoading,
  };
}
