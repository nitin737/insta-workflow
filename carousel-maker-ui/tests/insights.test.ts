import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  collectAnalyticsInsights,
  fetchAnalyticsPosts,
  fetchAnalyticsSummary,
  fetchAnalyticsTrends,
  recordManualPostInsight,
  validateAnalyticsPostList,
  validateAnalyticsSummary,
  validateCollectionResult,
  validateTrendBucketList,
} from '../src/services/instaApi.ts';
import {
  DISCOVERY_TONE_OPTIONS,
  applyAutoHandoffToFields,
  buildAutoHandoffState,
  buildBreakdownRows,
  buildManualInsightPayload,
  buildMetricBreakdownRows,
  buildToneSelectOptions,
  clampRingPercent,
  computeBreakdownMean,
  computeInsightsDateWindow,
  filterAndSortAnalyticsPosts,
  formatAutoHandoffNotice,
  formatCapturedTimestamp,
  formatCompactMetric,
  formatEngagementScore,
  formatMediaFormatLabel,
  formatMetricDelta,
  formatScoreDelta,
  getTopBreakdownEntry,
  hasValidPillarSamples,
  parseAutoHandoffState,
} from '../src/utils/insightsHelpers.ts';
import { normalizeHashRoutePath } from '../src/utils/queueHelpers.ts';

describe('validateAnalyticsSummary & fetchAnalyticsSummary', () => {
  it('accepts valid extended summary payloads including empty maps and verbatim key casing', () => {
    const valid = validateAnalyticsSummary({
      totalSamples: 12,
      avgEngagementByPillar: {
        'Go Bites': 14.25,
        'go bites': 11.8,
      },
      avgEngagementByTone: {
        educational: 15.1,
        Educational: 10.4,
      },
      recommendedPillar: 'Go Bites',
    });

    assert.equal(valid.totalSamples, 12);
    assert.deepEqual(valid.avgEngagementByPillar, {
      'Go Bites': 14.25,
      'go bites': 11.8,
    });
    assert.deepEqual(valid.avgEngagementByTone, {
      educational: 15.1,
      Educational: 10.4,
    });
    assert.equal(valid.recommendedPillar, 'Go Bites');

    const empty = validateAnalyticsSummary({
      totalSamples: 0,
      avgEngagementByPillar: {},
      avgEngagementByTone: {},
      recommendedPillar: 'Rust Systems',
    });

    assert.equal(empty.totalSamples, 0);
    assert.deepEqual(empty.avgEngagementByPillar, {});
    assert.deepEqual(empty.avgEngagementByTone, {});
    assert.equal(empty.recommendedPillar, 'Rust Systems');
  });

  it('rejects malformed payloads with InstaApiError(INVALID_RESPONSE)', () => {
    const invalidPayloads: unknown[] = [
      null,
      [],
      'not-an-object',
      {
        // missing avgEngagementByTone
        totalSamples: 3,
        avgEngagementByPillar: { 'Go Bites': 10.5 },
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 3,
        avgEngagementByPillar: { 'Go Bites': '10.5' },
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 3,
        avgEngagementByPillar: {},
        avgEngagementByTone: { educational: Number.NaN },
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 3,
        avgEngagementByPillar: {},
        avgEngagementByTone: { educational: Number.POSITIVE_INFINITY },
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: -1,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 1.5,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 0,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: '   ',
      },
    ];

    for (const payload of invalidPayloads) {
      assert.throws(
        () => validateAnalyticsSummary(payload),
        (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
        `expected INVALID_RESPONSE for ${JSON.stringify(payload)}`,
      );
    }
  });

  it('fetches /api/v1/analytics/summary and maps HTTP/network/malformed errors cleanly', async () => {
    let requestedUrl = '';
    const okSummary = await fetchAnalyticsSummary({
      baseUrl: 'http://localhost:8081/',
      fetchImpl: async (input) => {
        requestedUrl = String(input);
        return new Response(
          JSON.stringify({
            totalSamples: 4,
            avgEngagementByPillar: { 'Go Bites': 12.34 },
            avgEngagementByTone: { educational: 12.34 },
            recommendedPillar: 'Go Bites',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    assert.equal(requestedUrl, 'http://localhost:8081/api/v1/analytics/summary');
    assert.equal(okSummary.totalSamples, 4);

    await assert.rejects(
      () =>
        fetchAnalyticsSummary({
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () =>
            new Response(JSON.stringify({ error: 'Database unavailable' }), { status: 500 }),
        }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 500 &&
        err.message.includes('Database unavailable'),
    );

    await assert.rejects(
      () =>
        fetchAnalyticsSummary({
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () => {
            throw new TypeError('Failed to fetch');
          },
        }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'NETWORK',
    );

    await assert.rejects(
      () =>
        fetchAnalyticsSummary({
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () =>
            new Response('not-valid-json', {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
        }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );

    await assert.rejects(
      () =>
        fetchAnalyticsSummary({
          baseUrl: 'http://localhost:8081',
          timeoutMs: 10,
          fetchImpl: async (_input, init) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener(
                'abort',
                () => reject(new DOMException('The operation was aborted.', 'AbortError')),
                { once: true },
              );
            }),
        }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'TIMEOUT',
    );
  });
});

describe('normalizeHashRoutePath (/insights)', () => {
  it('normalizes direct /insights paths with or without trailing slash and mixed case', () => {
    assert.equal(normalizeHashRoutePath('/insights', ''), '/#/insights');
    assert.equal(normalizeHashRoutePath('/insights/', ''), '/#/insights');
    assert.equal(normalizeHashRoutePath('/INSIGHTS', ''), '/#/insights');
    assert.equal(normalizeHashRoutePath('/insights', '#/insights'), null);
    assert.equal(normalizeHashRoutePath('/insights/details', ''), null);
  });
});

describe('/auto non-destructive handoff helpers', () => {
  it('builds and parses trimmed non-blank handoff fields only', () => {
    assert.deepEqual(buildAutoHandoffState({ pillar: '  Rust Systems  ' }), {
      pillar: 'Rust Systems',
    });
    assert.deepEqual(
      buildAutoHandoffState({
        repoUrl: ' https://github.com/spf13/cobra ',
        pillar: 'Go Bites',
        tone: '  deep-dive ',
      }),
      {
        repoUrl: 'https://github.com/spf13/cobra',
        pillar: 'Go Bites',
        tone: 'deep-dive',
      },
    );
    assert.equal(buildAutoHandoffState({ pillar: '   ', tone: '', repoUrl: '  ' }), null);
    assert.equal(parseAutoHandoffState(null), null);
    assert.equal(parseAutoHandoffState('Go Bites'), null);
    assert.equal(parseAutoHandoffState({ pillar: 42, tone: '   ' }), null);
  });

  it('applies only defined non-blank handoff fields while preserving untouched values', () => {
    const current = {
      repoUrl: 'https://github.com/existing/repo',
      pillar: 'Go Bites',
      tone: 'educational',
    };

    const pillarOnly = applyAutoHandoffToFields(current, { pillar: 'AI Systems' });
    assert.deepEqual(pillarOnly, {
      repoUrl: 'https://github.com/existing/repo',
      pillar: 'AI Systems',
      tone: 'educational',
      appliedFields: ['pillar'],
    });
    assert.equal(
      formatAutoHandoffNotice(pillarOnly.appliedFields, pillarOnly),
      'Pre-filled Pillar "AI Systems" from Insights. Existing draft and Brand Kit remain unchanged.',
    );

    const candidate = applyAutoHandoffToFields(current, {
      repoUrl: 'https://github.com/gin-gonic/gin',
      pillar: '  Go Bites  ',
      tone: 'punchy',
    });
    assert.deepEqual(candidate, {
      repoUrl: 'https://github.com/gin-gonic/gin',
      pillar: 'Go Bites',
      tone: 'punchy',
      appliedFields: ['repoUrl', 'pillar', 'tone'],
    });

    const ignored = applyAutoHandoffToFields(current, { pillar: '   ', tone: '' });
    assert.deepEqual(ignored, {
      repoUrl: 'https://github.com/existing/repo',
      pillar: 'Go Bites',
      tone: 'educational',
      appliedFields: [],
    });
    assert.equal(formatAutoHandoffNotice(ignored.appliedFields, ignored), null);
  });
});

describe('breakdown helpers', () => {
  it('requires at least one nonblank pillar with a finite score', () => {
    assert.equal(hasValidPillarSamples({}), false);
    assert.equal(hasValidPillarSamples({ '   ': 12 }), false);
    assert.equal(hasValidPillarSamples({ 'Go Bites': Number.NaN }), false);
    assert.equal(hasValidPillarSamples({ 'Go Bites': 12 }), true);
  });

  it('sorts descending by score, tie-breaks alphabetically, preserves casing, and marks recommended', () => {
    const rows = buildBreakdownRows(
      {
        'Rust Systems': 11.8,
        'Go Bites': 14.25,
        'AI Systems': 11.8,
      },
      'Go Bites',
    );

    assert.deepEqual(
      rows.map((r) => r.key),
      ['Go Bites', 'AI Systems', 'Rust Systems'],
    );
    assert.equal(rows[0].isTop, true);
    assert.equal(rows[0].isRecommended, true);
    assert.equal(rows[0].percentOfMax, 100);
    assert.equal(rows[1].isRecommended, false);
    assert.equal(computeBreakdownMean({ 'Rust Systems': 11.8, 'Go Bites': 14.25, 'AI Systems': 11.8 }), 12.62);
    assert.deepEqual(getTopBreakdownEntry({ 'Rust Systems': 11.8, 'Go Bites': 14.25 }), {
      key: 'Go Bites',
      score: 14.25,
    });
  });

  it('handles empty maps and formatting edge cases safely', () => {
    assert.deepEqual(buildBreakdownRows({}), []);
    assert.equal(computeBreakdownMean({}), null);
    assert.equal(getTopBreakdownEntry({}), null);
    assert.equal(clampRingPercent(5, 0), 0);
    assert.equal(clampRingPercent(15, 10), 100);
    assert.equal(formatEngagementScore(14.2), '14.20');
    assert.equal(formatScoreDelta(1.5), '+1.50 vs avg');
    assert.equal(formatScoreDelta(-0.75), '-0.75 vs avg');
    assert.equal(formatScoreDelta(0), '0.00 vs avg');
  });
});

describe('buildToneSelectOptions', () => {
  it('appends a synced option for unknown non-blank tones and avoids duplicates', () => {
    assert.deepEqual(buildToneSelectOptions(''), DISCOVERY_TONE_OPTIONS);
    assert.deepEqual(buildToneSelectOptions('   '), DISCOVERY_TONE_OPTIONS);
    assert.deepEqual(buildToneSelectOptions('educational'), DISCOVERY_TONE_OPTIONS);
    assert.deepEqual(buildToneSelectOptions('  punchy  '), DISCOVERY_TONE_OPTIONS);

    const withSynced = buildToneSelectOptions('  contrarian  ');
    assert.equal(withSynced.length, DISCOVERY_TONE_OPTIONS.length + 1);
    assert.deepEqual(withSynced[withSynced.length - 1], {
      value: 'contrarian',
      label: 'contrarian (synced)',
    });
  });
});

describe('Story 1 additive summary metrics & collect client', () => {
  it('validates extended summary payloads and rejects malformed additive fields', () => {
    const extended = validateAnalyticsSummary({
      totalSamples: 5,
      totalPosts: 2,
      lastCollectedAt: '2027-01-01T12:00:00Z',
      avgEngagementByPillar: { 'Go Bites': 20.5 },
      avgEngagementByTone: { educational: 20.5 },
      recommendedPillar: 'Go Bites',
      totals: {
        views: 1500,
        reach: 800,
        likes: 64,
        comments: 8,
        saved: 24,
        shares: 12,
        engagementScore: 25.0,
      },
      averages: {
        views: 750,
        reach: 400,
        likes: 32,
        comments: 4,
        saved: 12,
        shares: 6,
        engagementScore: 25.0,
      },
      pillarMetrics: {
        'Go Bites': {
          postCount: 2,
          avgViews: 750,
          avgReach: 400,
          avgLikes: 32,
          avgComments: 4,
          avgSaved: 12,
          avgShares: 6,
          avgEngagementScore: 25.0,
        },
      },
      toneMetrics: {},
    });

    assert.equal(extended.totalPosts, 2);
    assert.equal(extended.totals?.views, 1500);
    assert.equal(extended.pillarMetrics?.['Go Bites'].postCount, 2);

    const badPayloads: unknown[] = [
      {
        totalSamples: 1,
        totalPosts: -1,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 1,
        lastCollectedAt: 'not-a-date',
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
      },
      {
        totalSamples: 1,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
        totals: { views: '100', reach: 0, likes: 0, comments: 0, saved: 0, shares: 0, engagementScore: 0 },
      },
      {
        totalSamples: 1,
        avgEngagementByPillar: {},
        avgEngagementByTone: {},
        recommendedPillar: 'Go Bites',
        pillarMetrics: { 'Go Bites': { postCount: 1.5, avgViews: 10 } },
      },
    ];

    for (const payload of badPayloads) {
      assert.throws(
        () => validateAnalyticsSummary(payload),
        (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
      );
    }
  });

  it('posts to /api/v1/analytics/collect and validates collection result counts', async () => {
    let seenUrl = '';
    let seenMethod = '';
    const result = await collectAnalyticsInsights({
      baseUrl: 'http://localhost:8081/',
      fetchImpl: async (input, init) => {
        seenUrl = String(input);
        seenMethod = String(init?.method);
        return new Response(
          JSON.stringify({ collected: 2, skipped: 1, failed: 0 }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    assert.equal(seenUrl, 'http://localhost:8081/api/v1/analytics/collect');
    assert.equal(seenMethod, 'POST');
    assert.deepEqual(result, { collected: 2, skipped: 1, failed: 0 });

    assert.throws(
      () => validateCollectionResult({ collected: -1, skipped: 0, failed: 0 }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );

    await assert.rejects(
      () =>
        collectAnalyticsInsights({
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () =>
            new Response(JSON.stringify({ error: 'Upstream failure' }), { status: 500 }),
        }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 500 &&
        err.message.includes('Upstream failure'),
    );
  });

  it('re-ranks breakdown rows by selected metric with post counts and falls back cleanly', () => {
    const metrics = {
      'Go Bites': {
        postCount: 3,
        avgViews: 400,
        avgReach: 250,
        avgLikes: 20,
        avgComments: 2,
        avgSaved: 5,
        avgShares: 1,
        avgEngagementScore: 22.0,
      },
      'Rust Systems': {
        postCount: 1,
        avgViews: 1200,
        avgReach: 600,
        avgLikes: 45,
        avgComments: 8,
        avgSaved: 9,
        avgShares: 4,
        avgEngagementScore: 15.0,
      },
    };

    const byViews = buildMetricBreakdownRows(metrics, { 'Go Bites': 22, 'Rust Systems': 15 }, 'views', 'Go Bites');
    assert.deepEqual(byViews.rows.map((r) => r.key), ['Rust Systems', 'Go Bites']);
    assert.equal(byViews.rows[0].postCount, 1);
    assert.equal(byViews.rows[1].postCount, 3);
    assert.equal(byViews.rows[1].isRecommended, true);
    assert.equal(byViews.mean, 800);

    const legacyFallback = buildMetricBreakdownRows(undefined, { 'Go Bites': 12 }, 'engagementScore');
    assert.equal(legacyFallback.rows.length, 1);
    assert.equal(legacyFallback.rows[0].postCount, undefined);

    const missingMetricFallback = buildMetricBreakdownRows(undefined, { 'Go Bites': 12 }, 'likes');
    assert.deepEqual(missingMetricFallback.rows, []);
  });

  it('formats compact metrics, deltas, and captured timestamps cleanly', () => {
    assert.equal(formatCompactMetric(0), '0');
    assert.equal(formatCompactMetric(950), '950');
    assert.equal(formatCompactMetric(1250), '1.3K');
    assert.equal(formatCompactMetric(2_400_000), '2.4M');
    assert.equal(formatCompactMetric(12.5), '12.5');
    assert.equal(formatMetricDelta(200, 'views'), '+200 vs avg');
    assert.equal(formatMetricDelta(0, 'views'), '0 vs avg');
    assert.equal(formatMetricDelta(-0.04, 'comments'), '0 vs avg');
    assert.equal(formatMetricDelta(0.04, 'comments'), '0 vs avg');
    assert.equal(formatMetricDelta(-0.004, 'engagementScore'), '0.00 vs avg');
    assert.equal(formatMetricDelta(-1.25, 'engagementScore'), '-1.25 vs avg');
    assert.equal(formatCapturedTimestamp(null), 'Never');
    assert.equal(formatCapturedTimestamp(''), 'Never');
    assert.equal(formatCapturedTimestamp('invalid-timestamp'), 'Never');
    assert.notEqual(formatCapturedTimestamp('2027-01-01T12:00:00Z'), 'Never');
  });
});

describe('Story 2 per-post analytics explorer helpers & API client', () => {
  const samplePosts = [
    {
      id: 'p1',
      jobId: 'job-1',
      instagramAccountId: 'acc-1',
      instagramMediaId: 'm1',
      topic: 'spf13/cobra',
      mediaFormat: 'CAROUSEL',
      thumbnailUrl: 'https://cdn.example.com/1.png',
      pillar: 'Go Bites',
      tone: 'educational',
      publishedAt: '2027-01-01T09:00:00Z',
      capturedAt: '2027-01-01T12:00:00Z',
      views: 500,
      reach: 250,
      likes: 20,
      comments: 3,
      saved: 5,
      shares: 2,
      engagementScore: 19.6,
    },
    {
      id: 'p2',
      jobId: 'job-2',
      instagramAccountId: 'acc-1',
      instagramMediaId: 'm2',
      topic: 'go-channels-reel',
      mediaFormat: 'REEL',
      thumbnailUrl: null,
      pillar: 'Go Concurrency',
      tone: 'punchy',
      publishedAt: null,
      capturedAt: '2027-01-02T12:00:00Z',
      views: 900,
      reach: 400,
      likes: 40,
      comments: 6,
      saved: 8,
      shares: 5,
      engagementScore: 24.0,
    },
    {
      id: 'p3',
      jobId: null,
      instagramAccountId: null,
      instagramMediaId: 'm-orphan',
      topic: null,
      mediaFormat: null,
      thumbnailUrl: null,
      pillar: 'Go Bites',
      tone: null,
      publishedAt: null,
      capturedAt: '2027-01-02T10:00:00Z',
      views: 120,
      reach: 90,
      likes: 5,
      comments: 1,
      saved: 2,
      shares: 0,
      engagementScore: 14.44,
    },
  ];

  it('validates post rows including nullable orphan fields and rejects malformed payloads', () => {
    const parsed = validateAnalyticsPostList(samplePosts);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[2].jobId, null);
    assert.equal(parsed[2].topic, null);
    assert.equal(parsed[2].mediaFormat, null);

    assert.throws(
      () => validateAnalyticsPostList({}),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
    assert.throws(
      () => validateAnalyticsPostList([{ ...samplePosts[0], id: '  ' }]),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
    assert.throws(
      () => validateAnalyticsPostList([{ ...samplePosts[0], views: -5 }]),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
  });

  it('builds /api/v1/analytics/posts query params and rejects single date bounds', async () => {
    let seenUrl = '';
    const rows = await fetchAnalyticsPosts({
      baseUrl: 'http://localhost:8081/',
      instagramAccountId: 'acc-1',
      mediaFormat: 'REEL',
      sort: 'views',
      dir: 'desc',
      from: '2027-01-01',
      to: '2027-01-05',
      tz: 'Asia/Kolkata',
      fetchImpl: async (input) => {
        seenUrl = String(input);
        return new Response(JSON.stringify([samplePosts[1]]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    assert.equal(rows.length, 1);
    const parsedUrl = new URL(seenUrl);
    assert.equal(parsedUrl.pathname, '/api/v1/analytics/posts');
    assert.equal(parsedUrl.searchParams.get('instagramAccountId'), 'acc-1');
    assert.equal(parsedUrl.searchParams.get('mediaFormat'), 'REEL');
    assert.equal(parsedUrl.searchParams.get('sort'), 'views');
    assert.equal(parsedUrl.searchParams.get('dir'), 'desc');
    assert.equal(parsedUrl.searchParams.get('from'), '2027-01-01');
    assert.equal(parsedUrl.searchParams.get('to'), '2027-01-05');
    assert.equal(parsedUrl.searchParams.get('tz'), 'Asia/Kolkata');

    await assert.rejects(
      () => fetchAnalyticsPosts({ from: '2027-01-01' }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
  });

  it('filters and sorts analytics posts cleanly including orphaned rows', () => {
    assert.deepEqual(
      filterAndSortAnalyticsPosts(samplePosts, {
        sortKey: 'views',
        sortDir: 'desc',
      }).map((p) => p.id),
      ['p2', 'p1', 'p3'],
    );
    assert.deepEqual(
      filterAndSortAnalyticsPosts(samplePosts, {
        sortKey: 'likes',
        sortDir: 'asc',
      }).map((p) => p.id),
      ['p3', 'p1', 'p2'],
    );
    assert.deepEqual(
      filterAndSortAnalyticsPosts(samplePosts, {
        mediaFormat: 'REEL',
        sortKey: 'capturedAt',
        sortDir: 'desc',
      }).map((p) => p.id),
      ['p2'],
    );
    assert.deepEqual(
      filterAndSortAnalyticsPosts(samplePosts, {
        pillar: 'Go Bites',
        search: 'm-orphan',
        sortKey: 'capturedAt',
        sortDir: 'desc',
      }).map((p) => p.id),
      ['p3'],
    );
    assert.equal(formatMediaFormatLabel('CAROUSEL'), 'Carousel');
    assert.equal(formatMediaFormatLabel('SINGLE_IMAGE'), 'Single Image');
    assert.equal(formatMediaFormatLabel('STORY'), 'Story');
    assert.equal(formatMediaFormatLabel('REEL'), 'Reel');
    assert.equal(formatMediaFormatLabel('UNKNOWN'), 'Unknown');
    assert.equal(formatMediaFormatLabel(null), '—');
  });
});

describe('Story 3 date windows, trends client, and manual insight logging', () => {
  it('computes [from, to) YYYY-MM-DD windows in caller timezone and null for all', () => {
    const fixed = new Date('2027-01-02T01:00:00Z'); // 2027-01-02 06:30 in Asia/Kolkata
    assert.deepEqual(computeInsightsDateWindow('7d', fixed, 'Asia/Kolkata'), {
      from: '2026-12-27',
      to: '2027-01-03',
      tz: 'Asia/Kolkata',
    });
    assert.deepEqual(computeInsightsDateWindow('30d', fixed, 'UTC'), {
      from: '2026-12-04',
      to: '2027-01-03',
      tz: 'UTC',
    });
    assert.equal(computeInsightsDateWindow('all', fixed, 'UTC'), null);
  });

  it('validates trend buckets and passes query params to /api/v1/analytics/trends', async () => {
    let seenUrl = '';
    const buckets = await fetchAnalyticsTrends({
      baseUrl: 'http://localhost:8081/',
      instagramAccountId: 'acc-1',
      from: '2027-01-01',
      to: '2027-01-04',
      tz: 'UTC',
      fetchImpl: async (input) => {
        seenUrl = String(input);
        return new Response(
          JSON.stringify([
            {
              date: '2027-01-01',
              postCount: 1,
              views: 120,
              reach: 60,
              likes: 5,
              comments: 1,
              saved: 1,
              shares: 0,
              avgEngagementScore: 16.67,
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    });
    assert.equal(buckets.length, 1);
    const parsedUrl = new URL(seenUrl);
    assert.equal(parsedUrl.pathname, '/api/v1/analytics/trends');
    assert.equal(parsedUrl.searchParams.get('from'), '2027-01-01');
    assert.equal(parsedUrl.searchParams.get('to'), '2027-01-04');
    assert.equal(parsedUrl.searchParams.get('tz'), 'UTC');

    // When from/to are omitted, tz is still forwarded so backend defaults 30d window in caller tz
    let defaultWindowUrl = '';
    await fetchAnalyticsTrends({
      baseUrl: 'http://localhost:8081/',
      tz: 'Asia/Kolkata',
      fetchImpl: async (input) => {
        defaultWindowUrl = String(input);
        return new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    assert.equal(new URL(defaultWindowUrl).searchParams.get('tz'), 'Asia/Kolkata');

    assert.throws(
      () => validateTrendBucketList([{ date: '', postCount: 0, views: 0, reach: 0, likes: 0, comments: 0, saved: 0, shares: 0, avgEngagementScore: 0 }]),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
  });

  it('validates manual insight payloads, maps views -> impressions, and handles POST errors', async () => {
    const missing = buildManualInsightPayload({
      jobId: '',
      instagramAccountId: '',
      instagramMediaId: '',
      pillar: '   ',
      tone: 'educational',
      views: '100',
      reach: '50',
      likes: '5',
      comments: '1',
      saved: '0',
      shares: '0',
    });
    assert.equal(missing.ok, false);

    const negative = buildManualInsightPayload({
      jobId: '',
      instagramAccountId: '',
      instagramMediaId: '',
      pillar: 'Go Bites',
      tone: 'educational',
      views: '-5',
      reach: '50',
      likes: '5',
      comments: '1',
      saved: '0',
      shares: '0',
    });
    assert.equal(negative.ok, false);

    const valid = buildManualInsightPayload({
      jobId: '',
      instagramAccountId: 'acc-1',
      instagramMediaId: 'm-123',
      pillar: 'Go Bites',
      tone: 'educational',
      views: '500',
      reach: '250',
      likes: '20',
      comments: '2',
      saved: '5',
      shares: '3',
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;
    assert.equal(valid.payload.impressions, 500);

    let sentBody = '';
    await recordManualPostInsight(valid.payload, {
      baseUrl: 'http://localhost:8081',
      fetchImpl: async (_input, init) => {
        sentBody = String(init?.body ?? '');
        return new Response(JSON.stringify({ id: 'insight-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    });
    assert.equal(JSON.parse(sentBody).impressions, 500);

    await assert.rejects(
      () =>
        recordManualPostInsight(valid.payload, {
          baseUrl: 'http://localhost:8081',
          fetchImpl: async () =>
            new Response(JSON.stringify({ error: 'A pillar is required' }), { status: 400 }),
        }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.status === 400 &&
        err.message.includes('pillar'),
    );
  });
});

describe('Threads Insights UI API scoping & row helpers', () => {
  const emptySummaryJson = JSON.stringify({
    totalSamples: 0,
    avgEngagementByPillar: {},
    avgEngagementByTone: {},
    recommendedPillar: 'Go Bites',
  });

  it('serializes platform and threadsAccountId on summary, posts, and trends', async () => {
    const seenUrls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      seenUrls.push(url);
      if (url.includes('/summary')) {
        return new Response(emptySummaryJson, {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('[]', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await fetchAnalyticsSummary({
      baseUrl: 'http://localhost:8081',
      platform: 'THREADS',
      threadsAccountId: 'th-acc-1',
      fetchImpl,
    });
    await fetchAnalyticsPosts({
      baseUrl: 'http://localhost:8081',
      platform: 'THREADS',
      threadsAccountId: 'th-acc-1',
      mediaFormat: 'THREADS_TEXT',
      fetchImpl,
    });
    await fetchAnalyticsTrends({
      baseUrl: 'http://localhost:8081',
      platform: 'ALL',
      tz: 'UTC',
      fetchImpl,
    });

    const summaryUrl = new URL(seenUrls[0]);
    assert.equal(summaryUrl.searchParams.get('platform'), 'THREADS');
    assert.equal(summaryUrl.searchParams.get('threadsAccountId'), 'th-acc-1');
    assert.equal(summaryUrl.searchParams.get('instagramAccountId'), null);

    const postsUrl = new URL(seenUrls[1]);
    assert.equal(postsUrl.searchParams.get('platform'), 'THREADS');
    assert.equal(postsUrl.searchParams.get('threadsAccountId'), 'th-acc-1');
    assert.equal(postsUrl.searchParams.get('mediaFormat'), 'THREADS_TEXT');

    const trendsUrl = new URL(seenUrls[2]);
    assert.equal(trendsUrl.searchParams.get('platform'), 'ALL');
    assert.equal(trendsUrl.searchParams.get('instagramAccountId'), null);
    assert.equal(trendsUrl.searchParams.get('threadsAccountId'), null);
  });

  it('rejects conflicting account/platform combos and invalid platforms before fetching', async () => {
    let fetchCalls = 0;
    const fetchImpl: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response(emptySummaryJson, { status: 200 });
    };

    const badCombos = [
      { instagramAccountId: 'ig-1', threadsAccountId: 'th-1' },
      { instagramAccountId: 'ig-1', platform: 'THREADS' as const },
      { threadsAccountId: 'th-1', platform: 'INSTAGRAM' as const },
      { platform: 'TWITTER' as unknown as 'INSTAGRAM' },
    ];

    for (const combo of badCombos) {
      await assert.rejects(
        () => fetchAnalyticsSummary({ baseUrl: 'http://localhost:8081', ...combo, fetchImpl }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
      await assert.rejects(
        () => fetchAnalyticsPosts({ baseUrl: 'http://localhost:8081', ...combo, fetchImpl }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
      await assert.rejects(
        () => fetchAnalyticsTrends({ baseUrl: 'http://localhost:8081', ...combo, fetchImpl }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
    }

    assert.equal(fetchCalls, 0);
  });

  it('parses Threads fields, rejects invalid platform values, and filters/labels THREADS rows', () => {
    const baseRow = {
      id: 'row-th-1',
      jobId: 'job-th-1',
      instagramAccountId: null,
      instagramMediaId: null,
      topic: 'Threads hot take',
      mediaFormat: 'THREADS_TEXT',
      thumbnailUrl: null,
      pillar: 'Go Bites',
      tone: 'punchy',
      publishedAt: '2027-01-02T09:00:00Z',
      capturedAt: '2027-01-02T12:00:00Z',
      views: 300,
      reach: 150,
      likes: 12,
      comments: 4,
      saved: 0,
      shares: 3,
      engagementScore: 21.33,
      platform: 'threads',
      threadsAccountId: 'th-acc-1',
      threadsMediaId: 'th-media-999',
    };

    const parsed = validateAnalyticsPostList([baseRow]);
    assert.equal(parsed[0].platform, 'THREADS');
    assert.equal(parsed[0].threadsAccountId, 'th-acc-1');
    assert.equal(parsed[0].threadsMediaId, 'th-media-999');

    assert.throws(
      () => validateAnalyticsPostList([{ ...baseRow, platform: 'TWITTER' }]),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
    assert.throws(
      () => validateAnalyticsPostList([{ ...baseRow, platform: 123 }]),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );

    const byThreadsMediaId = filterAndSortAnalyticsPosts(parsed, {
      search: 'th-media-999',
      sortKey: 'capturedAt',
      sortDir: 'desc',
    });
    assert.deepEqual(byThreadsMediaId.map((p) => p.id), ['row-th-1']);

    const byPlatform = filterAndSortAnalyticsPosts(parsed, {
      search: 'threads',
      sortKey: 'capturedAt',
      sortDir: 'desc',
    });
    assert.deepEqual(byPlatform.map((p) => p.id), ['row-th-1']);

    assert.equal(formatMediaFormatLabel('THREADS'), 'Threads');
    assert.equal(formatMediaFormatLabel('THREADS_TEXT'), 'Threads Text');
  });
});
