import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  buildJobEventsUrl,
  fetchCarouselJobById,
  parseJobStatusEvent,
  submitCarouselJob,
  subscribeToJobEvents,
  type JobEventSourceLike,
  type JobStatusEvent,
} from '../src/services/instaApi.ts';
import {
  isInFlightJobStatus,
  isTerminalSseStatus,
} from '../src/utils/queueHelpers.ts';

const makeJob = (overrides: Record<string, unknown> = {}) => ({
  jobId: 'job-123',
  status: 'PENDING',
  imageUrls: [],
  pdfUrl: null,
  tenantId: 1,
  topic: 'spf13/cobra',
  caption: null,
  hashtags: null,
  carouselJson: null,
  qaScore: null,
  qaNotes: null,
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  ...overrides,
});

describe('Story 4.1 — submitCarouselJob & fetchCarouselJobById (E04-REQ-01, E04-REQ-03)', () => {
  it('validates blank topic, pillar, and tone before issuing a fetch', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response(JSON.stringify(makeJob()), { status: 202 });
    };

    for (const bad of [
      { topic: '   ', pillar: 'Go Bites', tone: 'educational' },
      { topic: 'cobra', pillar: '', tone: 'educational' },
      { topic: 'cobra', pillar: 'Go Bites', tone: '  ' },
    ]) {
      await assert.rejects(
        () => submitCarouselJob(bad, { fetchImpl: mockFetch }),
        (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
      );
    }
    assert.equal(called, false);
  });

  it('POSTs JSON payload to /api/v1/carousels and validates 202 Accepted job response', async () => {
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedBody = '';
    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? '';
      capturedBody = String(init?.body ?? '');
      return new Response(JSON.stringify(makeJob({ status: 'PENDING', topic: 'Go Channels' })), {
        status: 202,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const created = await submitCarouselJob(
      {
        topic: '  Go Channels  ',
        pillar: 'Go Bites',
        tone: 'punchy',
        targetDate: '2026-12-30T09:30',
        templateName: 'v1',
      },
      { baseUrl: 'http://api.test', fetchImpl: mockFetch },
    );

    assert.equal(capturedUrl, 'http://api.test/api/v1/carousels');
    assert.equal(capturedMethod, 'POST');
    assert.deepEqual(JSON.parse(capturedBody), {
      topic: 'Go Channels',
      pillar: 'Go Bites',
      tone: 'punchy',
      targetDate: new Date(2026, 11, 30, 9, 30, 0, 0).toISOString(),
      templateName: 'v1',
    });
    assert.equal(created.status, 'PENDING');
    assert.equal(created.topic, 'Go Channels');
  });

  it('fetches single job via GET /api/v1/carousels/{jobId} for SSE fallback refresh', async () => {
    let capturedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(JSON.stringify(makeJob({ jobId: 'id/with slash', status: 'COMPLETED' })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const fresh = await fetchCarouselJobById('id/with slash', {
      baseUrl: 'http://api.test',
      fetchImpl: mockFetch,
    });
    assert.equal(capturedUrl, 'http://api.test/api/v1/carousels/id%2Fwith%20slash');
    assert.equal(fresh.status, 'COMPLETED');
  });

  it('surfaces HTTP 400 error details from submitCarouselJob as InstaApiError', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: 'Invalid pillar' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () =>
        submitCarouselJob(
          { topic: 'cobra', pillar: 'Bad', tone: 'educational' },
          { baseUrl: 'http://api.test', fetchImpl: mockFetch },
        ),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 400 &&
        err.message.includes('Invalid pillar'),
    );
  });
});

describe('Story 4.1 — SSE parser, lifecycle cleanup & status helpers (E04-REQ-02, E04-REQ-03)', () => {
  it('classifies in-flight vs terminal SSE statuses accurately', () => {
    for (const s of ['PENDING', 'GENERATING', 'RENDERING', 'PUBLISHING'] as const) {
      assert.equal(isInFlightJobStatus(s), true);
      assert.equal(isTerminalSseStatus(s), false);
    }
    for (const s of ['COMPLETED', 'FAILED', 'APPROVED', 'PUBLISHED', 'PUBLISH_FAILED'] as const) {
      assert.equal(isInFlightJobStatus(s), false);
      assert.equal(isTerminalSseStatus(s), true);
    }
  });

  it('parses valid named status SSE payloads and rejects malformed data safely', () => {
    assert.deepEqual(
      parseJobStatusEvent(
        JSON.stringify({
          jobId: 'job-1',
          status: 'RENDERING',
          message: 'Rendering slides',
          timestamp: '2026-12-26T12:00:00Z',
        }),
      ),
      {
        jobId: 'job-1',
        status: 'RENDERING',
        message: 'Rendering slides',
        timestamp: '2026-12-26T12:00:00Z',
      },
    );
    assert.equal(parseJobStatusEvent('not-json'), null);
    assert.equal(parseJobStatusEvent(JSON.stringify({ jobId: '', status: 'PENDING' })), null);
    assert.equal(parseJobStatusEvent(JSON.stringify({ jobId: 'j1', status: 'UNKNOWN' })), null);
  });

  it('streams status events, ignores malformed frames, and closes EventSource automatically on terminal status', () => {
    const listeners = new Map<string, Array<(event: MessageEvent<string>) => void>>();
    let closeCount = 0;
    let capturedUrl = '';

    const fakeSource: JobEventSourceLike = {
      addEventListener(type, listener) {
        const list = listeners.get(type) ?? [];
        list.push(listener);
        listeners.set(type, list);
      },
      removeEventListener(type, listener) {
        const list = listeners.get(type) ?? [];
        listeners.set(
          type,
          list.filter((fn) => fn !== listener),
        );
      },
      onerror: null,
      close() {
        closeCount += 1;
      },
    };

    const received: JobStatusEvent[] = [];
    let closedCallbackCount = 0;

    const unsubscribe = subscribeToJobEvents(
      'job-99',
      {
        onStatus: (ev) => received.push(ev),
        onClose: () => {
          closedCallbackCount += 1;
        },
      },
      {
        baseUrl: 'http://api.test',
        eventSourceFactory: (url) => {
          capturedUrl = url;
          return fakeSource;
        },
      },
    );

    assert.equal(capturedUrl, buildJobEventsUrl('job-99', 'http://api.test'));
    const emitStatus = (data: string) => {
      for (const fn of listeners.get('status') ?? []) {
        fn({ data } as MessageEvent<string>);
      }
    };

    emitStatus('bad-frame');
    emitStatus(JSON.stringify({ jobId: 'job-99', status: 'GENERATING', message: 'Calling Gemini', timestamp: 't1' }));
    emitStatus(JSON.stringify({ jobId: 'job-99', status: 'RENDERING', message: 'Rendering PNGs', timestamp: 't2' }));
    assert.equal(closeCount, 0);

    emitStatus(JSON.stringify({ jobId: 'job-99', status: 'COMPLETED', message: 'Done', timestamp: 't3' }));
    assert.equal(closeCount, 1);
    assert.equal(closedCallbackCount, 1);
    assert.deepEqual(
      received.map((r) => r.status),
      ['GENERATING', 'RENDERING', 'COMPLETED'],
    );

    // Idempotent unsubscribe after auto-close
    unsubscribe();
    assert.equal(closeCount, 1);
  });

  it('closes EventSource and invokes onError cleanly when stream errors', () => {
    let closeCount = 0;
    let errorCount = 0;
    const fakeSource: JobEventSourceLike = {
      addEventListener() {},
      removeEventListener() {},
      onerror: null,
      close() {
        closeCount += 1;
      },
    };

    subscribeToJobEvents(
      'job-err',
      {
        onStatus: () => {},
        onError: () => {
          errorCount += 1;
        },
      },
      {
        baseUrl: 'http://api.test',
        eventSourceFactory: () => fakeSource,
      },
    );

    fakeSource.onerror?.(new Event('error'));
    assert.equal(closeCount, 1);
    assert.equal(errorCount, 1);
  });

  it('guards synchronous EventSource constructor throws and ignores mismatched jobId frames', () => {
    let errorCount = 0;
    const unsubThrow = subscribeToJobEvents(
      'job-throw',
      {
        onStatus: () => {},
        onError: () => {
          errorCount += 1;
        },
      },
      {
        baseUrl: 'http://api.test',
        eventSourceFactory: () => {
          throw new Error('CSP blocked');
        },
      },
    );
    assert.equal(errorCount, 1);
    unsubThrow();

    const listeners = new Map<string, Array<(event: MessageEvent<string>) => void>>();
    let closeCount = 0;
    const received: JobStatusEvent[] = [];
    subscribeToJobEvents(
      'job-a',
      { onStatus: (ev) => received.push(ev) },
      {
        baseUrl: 'http://api.test',
        eventSourceFactory: () => ({
          addEventListener(type, fn) {
            listeners.set(type, [...(listeners.get(type) ?? []), fn]);
          },
          onerror: null,
          close() {
            closeCount += 1;
          },
        }),
      },
    );
    for (const fn of listeners.get('status') ?? []) {
      fn({
        data: JSON.stringify({
          jobId: 'job-other',
          status: 'COMPLETED',
          message: 'wrong job',
          timestamp: 't1',
        }),
      } as MessageEvent<string>);
    }
    assert.equal(received.length, 0);
    assert.equal(closeCount, 0);
  });

  it('rejects non-202 HTTP responses from submitCarouselJob as INVALID_RESPONSE', async () => {
    await assert.rejects(
      () =>
        submitCarouselJob(
          { topic: 'cobra', pillar: 'Go Bites', tone: 'educational' },
          {
            baseUrl: 'http://api.test',
            fetchImpl: async () =>
              new Response(JSON.stringify(makeJob()), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }),
          },
        ),
      (err: unknown) =>
        err instanceof InstaApiError && err.code === 'INVALID_RESPONSE' && err.status === 200,
    );
  });
});
