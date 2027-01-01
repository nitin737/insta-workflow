import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  fetchDiscoveryPreview,
  triggerDiscovery,
  validateDiscoveryCandidateList,
} from '../src/services/instaApi.ts';
import {
  DISCOVERY_PILLAR_SUGGESTIONS,
  GO_PILLAR_SUGGESTIONS,
  applyAutoHandoffToFields,
  buildCandidateAutoHandoff,
  filterPillarOptions,
  isSafeExternalHttpUrl,
  mapPillarToDiscoveryLanguage,
  parseDiscoveryLimitInput,
  summarizeDiscoveryCoverage,
} from '../src/utils/insightsHelpers.ts';

describe('validateDiscoveryCandidateList', () => {
  it('accepts valid candidate arrays and empty arrays', () => {
    const valid = validateDiscoveryCandidateList([
      {
        fullName: 'spf13/cobra',
        sourceUrl: 'https://github.com/spf13/cobra',
        language: 'Go',
        alreadyCovered: true,
      },
      {
        fullName: 'gin-gonic/gin',
        sourceUrl: 'https://github.com/gin-gonic/gin',
        language: 'Go',
        alreadyCovered: false,
      },
    ]);

    assert.equal(valid.length, 2);
    assert.equal(valid[0].fullName, 'spf13/cobra');
    assert.equal(valid[0].alreadyCovered, true);
    assert.equal(valid[1].alreadyCovered, false);
    assert.deepEqual(validateDiscoveryCandidateList([]), []);
  });

  it('rejects non-arrays, missing fields, and non-boolean alreadyCovered', () => {
    const invalidPayloads: unknown[] = [
      null,
      {},
      '[]',
      [null],
      [{ sourceUrl: 'https://github.com/a/b', language: 'Go', alreadyCovered: false }],
      [{ fullName: '   ', sourceUrl: 'https://github.com/a/b', language: 'Go', alreadyCovered: false }],
      [{ fullName: 'a/b', sourceUrl: '', language: 'Go', alreadyCovered: false }],
      [{ fullName: 'a/b', sourceUrl: 'https://github.com/a/b', language: '', alreadyCovered: false }],
      [{ fullName: 'a/b', sourceUrl: 'https://github.com/a/b', language: 'Go', alreadyCovered: 'true' }],
      [{ fullName: 'a/b', sourceUrl: 'https://github.com/a/b', language: 'Go' }],
    ];

    for (const payload of invalidPayloads) {
      assert.throws(
        () => validateDiscoveryCandidateList(payload),
        (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
        `expected INVALID_RESPONSE for ${JSON.stringify(payload)}`,
      );
    }
  });
});

describe('fetchDiscoveryPreview & triggerDiscovery', () => {
  it('rejects invalid limit values (0, 11, non-integer) client-side before calling fetch', async () => {
    let fetchCalled = false;
    const fetchImpl: typeof fetch = async () => {
      fetchCalled = true;
      return new Response('[]', { status: 200 });
    };

    for (const badLimit of [0, 11, -1, 2.5, Number.NaN]) {
      await assert.rejects(
        () => fetchDiscoveryPreview({ pillar: 'Go Bites', tone: 'educational', limit: badLimit }, { fetchImpl }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
      await assert.rejects(
        () => triggerDiscovery({ pillar: 'Go Bites', tone: 'educational', limit: badLimit }, { fetchImpl }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
    }

    assert.equal(fetchCalled, false);
  });

  it('calls preview with default params and extracts 400/502/503 error envelopes cleanly', async () => {
    let requestedUrl = '';
    const okCandidates = await fetchDiscoveryPreview(
      { pillar: '   ', tone: 'deep-dive' },
      {
        baseUrl: 'http://localhost:8081/',
        fetchImpl: async (input) => {
          requestedUrl = String(input);
          return new Response(
            JSON.stringify([
              {
                fullName: 'gin-gonic/gin',
                sourceUrl: 'https://github.com/gin-gonic/gin',
                language: 'Go',
                alreadyCovered: false,
              },
            ]),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.equal(
      requestedUrl,
      'http://localhost:8081/api/v1/discovery/preview?pillar=Go+Bites&tone=deep-dive&limit=5',
    );
    assert.equal(okCandidates.length, 1);

    const errorCases = [
      { status: 400, error: "'limit' must be between 1 and 10." },
      { status: 502, error: 'GitHub discovery search failed: upstream returned HTTP 429.' },
      { status: 503, error: 'GitHub discovery is disabled.' },
    ];

    for (const errCase of errorCases) {
      await assert.rejects(
        () =>
          fetchDiscoveryPreview(
            { pillar: 'Rust Systems', limit: 3 },
            {
              baseUrl: 'http://localhost:8081',
              fetchImpl: async () =>
                new Response(JSON.stringify({ error: errCase.error }), {
                  status: errCase.status,
                  headers: { 'Content-Type': 'application/json' },
                }),
            },
          ),
        (err: unknown) =>
          err instanceof InstaApiError &&
          err.code === 'HTTP' &&
          err.status === errCase.status &&
          err.message.includes(errCase.error),
      );
    }
  });

  it('validates 202 CarouselJob[] responses for triggerDiscovery including empty []', async () => {
    let method = '';
    let requestedUrl = '';

    const queued = await triggerDiscovery(
      { pillar: 'Rust Systems', tone: 'punchy', limit: 2 },
      {
        baseUrl: 'http://localhost:8081',
        fetchImpl: async (input, init) => {
          requestedUrl = String(input);
          method = init?.method ?? '';
          return new Response(
            JSON.stringify([
              {
                jobId: 'job-1',
                status: 'PENDING',
                imageUrls: [],
                topic: 'BurntSushi/ripgrep',
                dryRun: true,
              },
            ]),
            { status: 202, headers: { 'Content-Type': 'application/json' } },
          );
        },
      },
    );

    assert.equal(method, 'POST');
    assert.equal(
      requestedUrl,
      'http://localhost:8081/api/v1/discovery/trigger?pillar=Rust+Systems&tone=punchy&limit=2',
    );
    assert.equal(queued.length, 1);
    assert.equal(queued[0].topic, 'BurntSushi/ripgrep');

    const emptyQueued = await triggerDiscovery(
      { pillar: 'Go Bites', limit: 2 },
      {
        baseUrl: 'http://localhost:8081',
        fetchImpl: async () =>
          new Response('[]', { status: 202, headers: { 'Content-Type': 'application/json' } }),
      },
    );
    assert.deepEqual(emptyQueued, []);

    await assert.rejects(
      () =>
        triggerDiscovery(
          { pillar: 'Go Bites', limit: 2 },
          {
            baseUrl: 'http://localhost:8081',
            fetchImpl: async () =>
              new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }),
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );

    const triggerErrorCases = [
      { status: 400, error: "'limit' must be between 1 and 10." },
      { status: 502, error: 'GitHub discovery search failed.' },
      { status: 503, error: 'GitHub discovery is disabled.' },
    ];
    for (const errCase of triggerErrorCases) {
      await assert.rejects(
        () =>
          triggerDiscovery(
            { pillar: 'Go Bites', limit: 2 },
            {
              baseUrl: 'http://localhost:8081',
              fetchImpl: async () =>
                new Response(JSON.stringify({ error: errCase.error }), {
                  status: errCase.status,
                  headers: { 'Content-Type': 'application/json' },
                }),
            },
          ),
        (err: unknown) =>
          err instanceof InstaApiError &&
          err.code === 'HTTP' &&
          err.status === errCase.status &&
          err.message.includes(errCase.error),
      );
    }

    await assert.rejects(
      () =>
        triggerDiscovery(
          { pillar: 'Go Bites', limit: 2 },
          {
            baseUrl: 'http://localhost:8081',
            fetchImpl: async () => {
              throw new TypeError('Failed to fetch');
            },
          },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'NETWORK',
    );
  });
});

describe('discovery helpers & non-destructive candidate /auto handoff', () => {
  it('maps pillars to GitHub search languages identically to backend', () => {
    assert.equal(mapPillarToDiscoveryLanguage('Rust Systems'), 'Rust');
    assert.equal(mapPillarToDiscoveryLanguage('AI Systems'), 'Python');
    assert.equal(mapPillarToDiscoveryLanguage('Python Tips'), 'Python');
    assert.equal(mapPillarToDiscoveryLanguage('Java Microservices'), 'Java');
    assert.equal(mapPillarToDiscoveryLanguage('Go Bites'), 'Go');
    assert.equal(mapPillarToDiscoveryLanguage('DevOps'), 'Go');
    assert.equal(mapPillarToDiscoveryLanguage('   '), 'Go');
  });

  it('includes all 20 Go pillar suggestions without duplicates and maps every one to Go', () => {
    assert.equal(GO_PILLAR_SUGGESTIONS.length, 20);
    assert.equal(new Set(GO_PILLAR_SUGGESTIONS).size, 20);
    assert.equal(new Set(DISCOVERY_PILLAR_SUGGESTIONS).size, DISCOVERY_PILLAR_SUGGESTIONS.length);

    for (const baseline of ['Go Bites', 'Rust Systems', 'AI Systems', 'Java Systems', 'DevOps']) {
      assert.ok(
        DISCOVERY_PILLAR_SUGGESTIONS.includes(baseline as (typeof DISCOVERY_PILLAR_SUGGESTIONS)[number]),
        `missing baseline pillar ${baseline}`,
      );
    }

    for (const pillar of GO_PILLAR_SUGGESTIONS) {
      assert.equal(
        mapPillarToDiscoveryLanguage(pillar),
        'Go',
        `expected ${pillar} to map to Go`,
      );
      assert.ok(
        DISCOVERY_PILLAR_SUGGESTIONS.includes(pillar),
        `missing Go pillar ${pillar} in DISCOVERY_PILLAR_SUGGESTIONS`,
      );
    }
  });

  it('shows all pillars when combobox is opened pre-filled and filters only while typing', () => {
    const allWhenPreFilled = filterPillarOptions(DISCOVERY_PILLAR_SUGGESTIONS, 'Go Bites', false);
    assert.equal(allWhenPreFilled.length, DISCOVERY_PILLAR_SUGGESTIONS.length);

    const allWhenBlank = filterPillarOptions(DISCOVERY_PILLAR_SUGGESTIONS, '   ', true);
    assert.equal(allWhenBlank.length, DISCOVERY_PILLAR_SUGGESTIONS.length);

    const matchedWeb = filterPillarOptions(DISCOVERY_PILLAR_SUGGESTIONS, 'web3', true);
    assert.deepEqual(matchedWeb, ['Go Web3']);

    const customNoMatch = filterPillarOptions(DISCOVERY_PILLAR_SUGGESTIONS, 'My Custom Pillar', true);
    assert.deepEqual(customNoMatch, []);
  });

  it('summarizes coverage counts accurately', () => {
    assert.deepEqual(summarizeDiscoveryCoverage([]), {
      total: 0,
      ready: 0,
      alreadyCovered: 0,
      readyPct: 0,
      coveredPct: 0,
    });

    assert.deepEqual(
      summarizeDiscoveryCoverage([
        { alreadyCovered: true },
        { alreadyCovered: false },
        { alreadyCovered: false },
        { alreadyCovered: false },
      ]),
      {
        total: 4,
        ready: 3,
        alreadyCovered: 1,
        readyPct: 75,
        coveredPct: 25,
      },
    );
  });

  it('hands off candidate sourceUrl, pillar, and tone non-destructively', () => {
    const handoff = buildCandidateAutoHandoff(
      { sourceUrl: 'https://github.com/sharkdp/bat' },
      'Rust Systems',
      'deep-dive',
    );
    assert.deepEqual(handoff, {
      repoUrl: 'https://github.com/sharkdp/bat',
      pillar: 'Rust Systems',
      tone: 'deep-dive',
    });

    const applied = applyAutoHandoffToFields(
      { repoUrl: 'https://github.com/old/repo', pillar: 'Go Bites', tone: 'educational' },
      handoff,
    );
    assert.deepEqual(applied, {
      repoUrl: 'https://github.com/sharkdp/bat',
      pillar: 'Rust Systems',
      tone: 'deep-dive',
      appliedFields: ['repoUrl', 'pillar', 'tone'],
    });

    assert.equal(isSafeExternalHttpUrl('https://github.com/sharkdp/bat'), true);
    assert.equal(isSafeExternalHttpUrl('http://example.com'), true);
    assert.equal(isSafeExternalHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeExternalHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeExternalHttpUrl('ftp://example.com/repo'), false);
    assert.equal(isSafeExternalHttpUrl('not a url'), false);
    assert.equal(parseDiscoveryLimitInput('5'), 5);
    assert.equal(parseDiscoveryLimitInput('0'), 0);
    assert.equal(parseDiscoveryLimitInput('11'), 11);
    assert.equal(Number.isNaN(parseDiscoveryLimitInput('3.5')), true);
    assert.equal(Number.isNaN(parseDiscoveryLimitInput('')), true);
  });
});
