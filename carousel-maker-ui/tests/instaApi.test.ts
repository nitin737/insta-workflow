import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  InstaApiError,
  buildCarouselJsonUrl,
  fetchGeneratedCarouselJson,
  isAbortError,
  normalizeGitHubTopic,
  validateGeneratedCarouselPayload,
} from '../src/services/instaApi.ts';

const SAMPLE_SLIDES = {
  topic: 'cobra',
  caption: 'Build clean Go CLIs faster with Cobra.',
  hashtags: ['golang', 'cli', 'opensource', 'cobra', 'devtools'],
  slide1: {
    owner: 'spf13',
    repo: 'cobra',
    stars: '39k',
    bigTitle: 'Cobra',
  },
};

describe('normalizeGitHubTopic', () => {
  it('normalizes full https, http, bare-host, and shorthand GitHub inputs', () => {
    const cases = [
      'https://github.com/spf13/cobra',
      'http://github.com/spf13/cobra/',
      'https://www.github.com/spf13/cobra.git',
      'https://GITHUB.COM/spf13/cobra/tree/main?tab=readme#install',
      'github.com/spf13/cobra',
      'www.github.com/spf13/cobra.git',
      '  spf13/cobra  ',
      'spf13/cobra.git',
    ];

    for (const input of cases) {
      const result = normalizeGitHubTopic(input);
      assert.equal(result.owner, 'spf13', `owner mismatch for ${input}`);
      assert.equal(result.repo, 'cobra', `repo mismatch for ${input}`);
      assert.equal(result.topic, 'spf13/cobra', `topic mismatch for ${input}`);
      assert.equal(result.sourceUrl, 'https://github.com/spf13/cobra');
    }
  });

  it('rejects empty, non-GitHub, lookalike, and malformed repository inputs', () => {
    const invalidInputs = [
      '',
      '   ',
      'https://gitlab.com/spf13/cobra',
      'https://evil.com/github.com/spf13/cobra',
      'https://github.com.evil.com/spf13/cobra',
      'ftp://github.com/spf13/cobra',
      'https://github.com/spf13',
      'https://github.com/',
      'spf13',
      'spf13/cobra/extra',
      '../cobra',
      'spf13/..',
      'spf13/.',
      'spf13/cobra?foo=bar',
      'spf13/co bra',
      'spf13/co$bra',
    ];

    for (const input of invalidInputs) {
      assert.throws(
        () => normalizeGitHubTopic(input),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
        `expected VALIDATION error for ${JSON.stringify(input)}`,
      );
    }
  });
});

describe('buildCarouselJsonUrl', () => {
  it('encodes query parameters and trims trailing slashes on baseUrl', () => {
    const url = buildCarouselJsonUrl(
      'http://localhost:8081///',
      'spf13/cobra',
      'Go Bites',
      'educational',
      '2026-07-01T09:00:00Z',
    );
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'http://localhost:8081');
    assert.equal(parsed.pathname, '/api/v1/carousels/json');
    assert.equal(parsed.searchParams.get('topic'), 'spf13/cobra');
    assert.equal(parsed.searchParams.get('pillar'), 'Go Bites');
    assert.equal(parsed.searchParams.get('tone'), 'educational');
    assert.equal(parsed.searchParams.get('targetDate'), '2026-07-01T09:00:00Z');
  });

  it('falls back to default pillar and tone when blank', () => {
    const url = buildCarouselJsonUrl('http://localhost:8081', 'gin-gonic/gin', '   ', '');
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('pillar'), DEFAULT_PILLAR);
    assert.equal(parsed.searchParams.get('tone'), DEFAULT_TONE);
    assert.equal(parsed.searchParams.has('targetDate'), false);
  });
});

describe('validateGeneratedCarouselPayload', () => {
  it('accepts payloads containing at least one plain-object slide1..slide5 or a non-empty valid slides[] array', () => {
    assert.deepEqual(validateGeneratedCarouselPayload(SAMPLE_SLIDES), SAMPLE_SLIDES);
    const slide3Only = { topic: 'test', slide3: { headline: 'Before / After' } };
    assert.deepEqual(validateGeneratedCarouselPayload(slide3Only), slide3Only);
    const diagramOnly = {
      slides: [
        {
          type: 'DIAGRAM',
          headline: 'Flow',
          nodes: [{ id: 'a', label: 'API', kind: 'service' }],
          edges: [],
        },
      ],
    };
    assert.deepEqual(validateGeneratedCarouselPayload(diagramOnly), diagramOnly);
  });

  it('rejects null, primitives, arrays, empty/invalid slides-only payloads, and non-object slide fields', () => {
    for (const bad of [
      null,
      undefined,
      'str',
      42,
      [],
      {},
      { topic: 'empty' },
      { slides: [] },
      { topic: 'dynamic-only', slides: [{ type: 'hero' }] },
      { topic: 'bad-diagram-node', slides: [{ type: 'DIAGRAM', nodes: [{ id: '', label: 'Bad' }] }] },
      { topic: 'bad-slide', slide1: 'not-an-object' },
      { topic: 'bad-slide-array', slide2: [] },
      { topic: 'bad-slide-null', slide3: null },
    ]) {
      assert.throws(
        () => validateGeneratedCarouselPayload(bad),
        (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
        `expected INVALID_RESPONSE for ${JSON.stringify(bad)}`,
      );
    }
  });
});

describe('fetchGeneratedCarouselJson', () => {
  it('calls /api/v1/carousels/json with normalized topic and returns parsed payload', async () => {
    let capturedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(SAMPLE_SLIDES), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const result = await fetchGeneratedCarouselJson(
      {
        repoInput: 'https://github.com/spf13/cobra.git',
        pillar: 'Go Bites',
        tone: 'punchy',
      },
      { baseUrl: 'http://localhost:8081/', fetchImpl: mockFetch },
    );

    const reqUrl = new URL(capturedUrl);
    assert.equal(reqUrl.pathname, '/api/v1/carousels/json');
    assert.equal(reqUrl.searchParams.get('topic'), 'spf13/cobra');
    assert.equal(reqUrl.searchParams.get('pillar'), 'Go Bites');
    assert.equal(reqUrl.searchParams.get('tone'), 'punchy');
    assert.equal(result.repo.topic, 'spf13/cobra');
    assert.deepEqual(result.payload, SAMPLE_SLIDES);
  });

  it('does not issue any HTTP call when the repo input is invalid', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response('{}');
    };

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'https://gitlab.com/a/b' }, { fetchImpl: mockFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    assert.equal(called, false);
  });

  it('extracts JSON error messages on non-2xx responses', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: 'Gemini quota exceeded' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'spf13/cobra' }, { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 500 &&
        err.message.includes('Gemini quota exceeded'),
    );
  });

  it('surfaces plain-text HTTP errors cleanly', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response('Bad Gateway', { status: 502, statusText: 'Bad Gateway' });

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'spf13/cobra' }, { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 502 &&
        err.message.includes('Bad Gateway'),
    );
  });

  it('rejects malformed JSON bodies and payloads without slides', async () => {
    const invalidJsonFetch: typeof fetch = async () =>
      new Response('{not-json', { status: 200, headers: { 'Content-Type': 'application/json' } });

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'spf13/cobra' }, { fetchImpl: invalidJsonFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );

    const emptyObjectFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ topic: 'cobra' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'spf13/cobra' }, { fetchImpl: emptyObjectFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
  });

  it('wraps network errors with a clear backend reachability message', async () => {
    const mockFetch: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };

    await assert.rejects(
      () => fetchGeneratedCarouselJson({ repoInput: 'spf13/cobra' }, { baseUrl: 'http://localhost:8081', fetchImpl: mockFetch }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'NETWORK' &&
        err.message.includes('http://localhost:8081'),
    );
  });

  it('maps request timeouts to TIMEOUT errors', async () => {
    const mockFetch: typeof fetch = async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    await assert.rejects(
      () =>
        fetchGeneratedCarouselJson(
          { repoInput: 'spf13/cobra' },
          { fetchImpl: mockFetch, timeoutMs: 25 },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'TIMEOUT',
    );
  });

  it('propagates caller abort as AbortError', async () => {
    const controller = new AbortController();
    const mockFetch: typeof fetch = async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    const promise = fetchGeneratedCarouselJson(
      { repoInput: 'spf13/cobra' },
      { fetchImpl: mockFetch, signal: controller.signal, timeoutMs: 5000 },
    );
    controller.abort();

    await assert.rejects(promise, (err: unknown) => isAbortError(err));
  });

  it('maps timeout during response.json() to TIMEOUT instead of INVALID_RESPONSE', async () => {
    const mockFetch: typeof fetch = async (_input, init) => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: () =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('aborted while reading body');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
    }) as Response;

    await assert.rejects(
      () =>
        fetchGeneratedCarouselJson(
          { repoInput: 'spf13/cobra' },
          { fetchImpl: mockFetch, timeoutMs: 25 },
        ),
      (err: unknown) => err instanceof InstaApiError && err.code === 'TIMEOUT',
    );
  });

  it('propagates caller abort during response.json() as AbortError', async () => {
    const controller = new AbortController();
    const mockFetch: typeof fetch = async (_input, init) => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: () =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const abortErr = new Error('aborted while reading body');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
          controller.abort();
        }),
    }) as Response;

    await assert.rejects(
      () =>
        fetchGeneratedCarouselJson(
          { repoInput: 'spf13/cobra' },
          { fetchImpl: mockFetch, signal: controller.signal, timeoutMs: 5000 },
        ),
      (err: unknown) => isAbortError(err),
    );
  });

  it('parses structured 429 AI_QUOTA_EXCEEDED error details and Retry-After header', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          error: 'Gemini API quota exceeded for model gemini-3.6-flash (limit: 20). Please retry in 4m 12s.',
          code: 'AI_QUOTA_EXCEEDED',
          model: 'gemini-3.6-flash',
          limit: 20,
          retryIn: '4m 12s',
          retryAfterSeconds: 252,
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': '252',
          },
        },
      );

    await assert.rejects(
      () =>
        fetchGeneratedCarouselJson(
          { repoInput: 'spf13/cobra' },
          { fetchImpl: mockFetch },
        ),
      (err: unknown) => {
        assert.ok(err instanceof InstaApiError);
        assert.equal(err.code, 'HTTP');
        assert.equal(err.status, 429);
        assert.equal(err.errorCode, 'AI_QUOTA_EXCEEDED');
        assert.deepEqual(err.quotaDetails, {
          model: 'gemini-3.6-flash',
          limit: 20,
          retryIn: '4m 12s',
          retryAfterSeconds: 252,
        });
        assert.match(err.message, /gemini-3\.6-flash/);
        return true;
      },
    );
  });
});
