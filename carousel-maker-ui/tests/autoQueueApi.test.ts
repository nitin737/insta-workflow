import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { InstaApiError } from '../src/services/instaApi.ts';
import {
  fetchAutoQueueSlots,
  inventAutoQueueTopics,
} from '../src/services/autoQueueApi.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('autoQueueApi', () => {
  it('builds /api/v1/auto-queue/slots query parameters cleanly', async () => {
    let seenUrl = '';
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      seenUrl = String(input);
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const result = await fetchAutoQueueSlots(
      { tz: 'Asia/Kolkata', instagramAccountId: 'acc-123' },
      { baseUrl: 'http://localhost:8081/' },
    );
    assert.deepEqual(result, []);
    assert.equal(
      seenUrl,
      'http://localhost:8081/api/v1/auto-queue/slots?tz=Asia%2FKolkata&instagramAccountId=acc-123',
    );
  });

  it('preserves structured HTTP 429 AI_QUOTA_EXCEEDED metadata on topic invention', async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: 'Gemini API quota exceeded for model gemini-3.5-flash (limit: 20). Please retry in 2m 0s.',
          code: 'AI_QUOTA_EXCEEDED',
          model: 'gemini-3.5-flash',
          limit: 20,
          retryIn: '2m 0s',
          retryAfterSeconds: 120,
        }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '120' },
        },
      )) as typeof fetch;

    await assert.rejects(
      () =>
        inventAutoQueueTopics(
          { deckFormat: 'TUTORIAL', pillar: 'Go Bites', tone: 'educational', count: 2 },
          { baseUrl: 'http://localhost:8081' },
        ),
      (err: unknown) => {
        assert.ok(err instanceof InstaApiError);
        assert.equal(err.status, 429);
        assert.equal(err.errorCode, 'AI_QUOTA_EXCEEDED');
        assert.equal(err.quotaDetails?.model, 'gemini-3.5-flash');
        assert.equal(err.quotaDetails?.limit, 20);
        assert.equal(err.quotaDetails?.retryAfterSeconds, 120);
        return true;
      },
    );
  });
});
