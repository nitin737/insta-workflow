import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  fetchAnalyticsSummary,
  validateAnalyticsSummary,
} from '../src/services/instaApi.ts';
import {
  DISCOVERY_TONE_OPTIONS,
  applyAutoHandoffToFields,
  buildAutoHandoffState,
  buildBreakdownRows,
  buildToneSelectOptions,
  clampRingPercent,
  computeBreakdownMean,
  formatAutoHandoffNotice,
  formatEngagementScore,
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
