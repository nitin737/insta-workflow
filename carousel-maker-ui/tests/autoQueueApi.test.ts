import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';

import { InstaApiError } from '../src/services/instaApi.ts';
import {
  computeTopicOrderSwapPatches,
  fetchAutoQueueSlots,
  inventAutoQueueTopics,
  patchAutoQueueTopic,
  patchAutoQueueTopicStatus,
  upsertAutoQueueSchedule,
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

  it('sends all 7 optional fields in patchAutoQueueTopic', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody: unknown = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenMethod = init?.method ?? '';
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ id: 'topic-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const patch = {
      topic: 'Go errgroup cancellation',
      pillar: 'Go Bites',
      tone: 'punchy',
      deckFormat: 'TUTORIAL' as const,
      slideCount: 7,
      status: 'PENDING' as const,
      sortOrder: 42,
    };

    await patchAutoQueueTopic('topic/1', patch, { baseUrl: 'http://localhost:8081/' });

    assert.equal(seenUrl, 'http://localhost:8081/api/v1/auto-queue/topics/topic%2F1');
    assert.equal(seenMethod, 'PATCH');
    assert.deepEqual(seenBody, patch);
  });

  it('delegates patchAutoQueueTopicStatus to patchAutoQueueTopic with status only', async () => {
    let seenMethod = '';
    let seenBody: unknown = null;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenMethod = init?.method ?? '';
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ id: 'topic-2', status: 'PENDING' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    await patchAutoQueueTopicStatus('topic-2', 'PENDING', { baseUrl: 'http://localhost:8081' });

    assert.equal(seenMethod, 'PATCH');
    assert.deepEqual(seenBody, { status: 'PENDING' });
  });

  it('supports inventAutoQueueTopics with persist: false for preview-before-save', async () => {
    let seenBody: unknown = null;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify([
          {
            topic: 'Redis streams vs Pub/Sub',
            pillar: 'System Design',
            tone: 'deep-dive',
            deckFormat: 'COMPARISON',
            slideCount: 6,
            savedTopicId: null,
          },
        ]),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
    }) as typeof fetch;

    const preview = await inventAutoQueueTopics(
      {
        deckFormat: 'COMPARISON',
        pillar: 'System Design',
        tone: 'deep-dive',
        count: 1,
        slideCount: 6,
        instagramAccountId: 'acc-9',
        persist: false,
      },
      { baseUrl: 'http://localhost:8081' },
    );

    assert.equal((seenBody as { persist?: boolean }).persist, false);
    assert.equal(preview.length, 1);
    assert.equal(preview[0].savedTopicId, null);
  });

  it('computes distinct sortOrder swap patches for normal, tied, and boundary rows', () => {
    const distinct = [
      { id: 'a', sortOrder: 10 },
      { id: 'b', sortOrder: 20 },
      { id: 'c', sortOrder: 30 },
    ];
    assert.equal(computeTopicOrderSwapPatches(distinct, 0, -1), null);
    assert.equal(computeTopicOrderSwapPatches(distinct, 2, 1), null);
    assert.deepEqual(computeTopicOrderSwapPatches(distinct, 1, -1), [
      { topicId: 'b', sortOrder: 10 },
      { topicId: 'a', sortOrder: 20 },
    ]);
    assert.deepEqual(computeTopicOrderSwapPatches(distinct, 0, 1), [
      { topicId: 'a', sortOrder: 20 },
      { topicId: 'b', sortOrder: 10 },
    ]);

    const allTied = [
      { id: 'a', sortOrder: 5 },
      { id: 'b', sortOrder: 5 },
      { id: 'c', sortOrder: 5 },
    ];
    const tiedPatches = computeTopicOrderSwapPatches(allTied, 1, 1);
    assert.ok(tiedPatches && tiedPatches.length > 0);
    const updatedTied = new Map(allTied.map((item) => [item.id, item.sortOrder]));
    for (const p of tiedPatches) {
      updatedTied.set(p.topicId, p.sortOrder);
    }
    assert.ok((updatedTied.get('a') ?? 0) < (updatedTied.get('c') ?? 0));
    assert.ok((updatedTied.get('c') ?? 0) < (updatedTied.get('b') ?? 0));

    const partialTie = [
      { id: 'a', sortOrder: 5 },
      { id: 'b', sortOrder: 5 },
      { id: 'c', sortOrder: 20 },
    ];
    const partialPatches = computeTopicOrderSwapPatches(partialTie, 0, 1);
    assert.deepEqual(partialPatches, [{ topicId: 'a', sortOrder: 6 }]);
  });

  it('sends autoCrossPostToThreads and threadsAccountId in upsertAutoQueueSchedule', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody: unknown = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      seenUrl = String(input);
      seenMethod = init?.method ?? '';
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify({
          id: 'sched-1',
          autoCrossPostToThreads: true,
          threadsAccountId: 'th-1',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const payload = {
      brandKitId: null,
      enabled: true,
      autoCrossPostToThreads: true,
      threadsAccountId: 'th-1',
      timezone: 'Asia/Kolkata',
      slotTimes: ['09:00'],
      generateAtTime: '20:00',
      rotation: [{ pillar: 'Go Bites', tone: 'educational', deckFormat: 'TUTORIAL' as const, slideCount: 6 }],
    };

    const saved = await upsertAutoQueueSchedule('ig-1', payload, { baseUrl: 'http://localhost:8081/' });
    assert.equal(seenUrl, 'http://localhost:8081/api/v1/auto-queue/schedules/ig-1');
    assert.equal(seenMethod, 'PUT');
    assert.deepEqual(seenBody, payload);
    assert.equal(saved.autoCrossPostToThreads, true);
    assert.equal(saved.threadsAccountId, 'th-1');
  });
});
