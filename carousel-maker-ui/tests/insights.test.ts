import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  collectAnalyticsInsights,
  fetchAnalyticsSummary,
  validateAnalyticsSummary,
  validateCollectionResult,
} from '../src/services/instaApi.ts';
import {
  DISCOVERY_TONE_OPTIONS,
  applyAutoHandoffToFields,
  buildAutoHandoffState,
  buildBreakdownRows,
  buildMetricBreakdownRows,
  buildToneSelectOptions,
  clampRingPercent,
  computeBreakdownMean,
  formatAutoHandoffNotice,
  formatCapturedTimestamp,
  formatCompactMetric,
  formatEngagementScore,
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
