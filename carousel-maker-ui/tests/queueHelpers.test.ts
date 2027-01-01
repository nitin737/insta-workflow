import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  approveCarouselJob,
  fetchCarouselJobs,
  publishCarouselJobNow,
  retryCarouselJob,
  validateCarouselJob,
  validateCarouselJobList,
} from '../src/services/instaApi.ts';
import {
  classifyPublishOutcome,
  formatScheduledAt,
  getHttpsThumbnailUrl,
  getStatusLabel,
  getStatusTone,
  normalizeHashRoutePath,
  normalizeScheduledAtInput,
  toDatetimeLocalValue,
  type CarouselJob,
  type JobStatus,
} from '../src/utils/queueHelpers.ts';

const makeJob = (overrides: Partial<CarouselJob> = {}): CarouselJob => ({
  jobId: '1db4f826-fab2-4e48-a444-06c5e02467bc',
  status: 'COMPLETED',
  imageUrls: ['https://res.cloudinary.com/demo/image/upload/slide-1.png'],
  pdfUrl: null,
  tenantId: 1,
  topic: 'spf13/cobra',
  caption: 'Build clean Go CLIs',
  hashtags: '#golang #cli',
  carouselJson: null,
  qaScore: 95,
  qaNotes: 'Clean layout',
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  ...overrides,
});

describe('normalizeHashRoutePath', () => {
  it('normalizes direct /auto, /auto-queue, and /queue paths (with or without trailing slash and mixed case)', () => {
    assert.equal(normalizeHashRoutePath('/queue', ''), '/#/queue');
    assert.equal(normalizeHashRoutePath('/queue/', ''), '/#/queue');
    assert.equal(normalizeHashRoutePath('/QUEUE', ''), '/#/queue');
    assert.equal(normalizeHashRoutePath('/auto', ''), '/#/auto');
    assert.equal(normalizeHashRoutePath('/auto/', ''), '/#/auto');
    assert.equal(normalizeHashRoutePath('/Auto/', ''), '/#/auto');
    assert.equal(normalizeHashRoutePath('/auto-queue', ''), '/#/auto-queue');
    assert.equal(normalizeHashRoutePath('/auto-queue/', ''), '/#/auto-queue');
    assert.equal(normalizeHashRoutePath('/AUTO-QUEUE/', ''), '/#/auto-queue');
  });

  it('preserves query strings when normalizing direct paths', () => {
    assert.equal(
      normalizeHashRoutePath('/auto-queue', '', '?tab=schedule&account=acc-1'),
      '/#/auto-queue?tab=schedule&account=acc-1',
    );
    assert.equal(
      normalizeHashRoutePath('/auto-queue/', '', 'layout=grid'),
      '/#/auto-queue?layout=grid',
    );
    assert.equal(
      normalizeHashRoutePath('/auto', '', '?tab=auto-queue&layout=grid'),
      '/#/auto?tab=auto-queue&layout=grid',
    );
  });

  it('leaves root, unrelated paths, nested paths, and already-hashed URLs untouched', () => {
    assert.equal(normalizeHashRoutePath('/', ''), null);
    assert.equal(normalizeHashRoutePath('/other', ''), null);
    assert.equal(normalizeHashRoutePath('/queue/123', ''), null);
    assert.equal(normalizeHashRoutePath('/auto-queue/123', ''), null);
    assert.equal(normalizeHashRoutePath('/queue', '#/queue'), null);
    assert.equal(normalizeHashRoutePath('/queue', '#/auto'), null);
    assert.equal(normalizeHashRoutePath('/auto-queue', '#/auto-queue'), null);
    assert.equal(normalizeHashRoutePath('/auto', '#/'), null);
  });
});

describe('getHttpsThumbnailUrl', () => {
  it('returns the first valid https URL and skips invalid earlier entries', () => {
    assert.equal(
      getHttpsThumbnailUrl([
        'http://insecure.example.com/1.png',
        '   ',
        './output/slide-1.png',
        'https://res.cloudinary.com/demo/slide-1.png',
        'https://res.cloudinary.com/demo/slide-2.png',
      ]),
      'https://res.cloudinary.com/demo/slide-1.png',
    );
  });

  it('returns null for missing, blank, local, http, javascript, data, or malformed URLs', () => {
    const invalidLists: Array<string[] | null | undefined> = [
      null,
      undefined,
      [],
      ['', '   '],
      ['http://res.cloudinary.com/demo/1.png'],
      ['https://'],
      ['https://   '],
      ['ftp://example.com/1.png'],
      ['javascript:alert(1)'],
      ['data:image/png;base64,abc'],
      ['/output/slide_1.png'],
      ['C:\\Users\\demo\\slide_1.png'],
    ];

    for (const list of invalidLists) {
      assert.equal(getHttpsThumbnailUrl(list), null, `expected null for ${JSON.stringify(list)}`);
    }
  });
});

describe('normalizeScheduledAtInput', () => {
  it('returns null for blank input and converts browser-local and offset inputs to UTC ISO-8601', () => {
    assert.equal(normalizeScheduledAtInput(''), null);
    assert.equal(normalizeScheduledAtInput('   '), null);
    assert.equal(
      normalizeScheduledAtInput('2026-12-25T14:30'),
      new Date(2026, 11, 25, 14, 30, 0, 0).toISOString(),
    );
    assert.equal(
      normalizeScheduledAtInput('2026-12-25T14:30:45'),
      new Date(2026, 11, 25, 14, 30, 45, 0).toISOString(),
    );
    assert.equal(normalizeScheduledAtInput('2026-12-25T14:30Z'), '2026-12-25T14:30:00.000Z');
    assert.equal(normalizeScheduledAtInput('2026-12-25T14:30+05:30'), '2026-12-25T09:00:00.000Z');
  });

  it('rejects malformed formats and non-existent calendar dates', () => {
    const invalidValues = [
      '2026-12-25 14:30',
      '2026-12-25',
      '2026-02-29T10:00',
      '2026-04-31T10:00',
      '2026-13-01T10:00',
      '2026-12-25T24:00',
      '2026-12-25T12:60',
      '2026-12-25T12:30:60',
    ];

    for (const value of invalidValues) {
      assert.throws(() => normalizeScheduledAtInput(value), `expected rejection for ${value}`);
    }
  });
});

describe('formatting and status helpers', () => {
  it('formats scheduledAt values in local time with timezone label and converts them to datetime-local values', () => {
    assert.equal(formatScheduledAt(null), 'Immediate (unscheduled)');
    assert.equal(formatScheduledAt('   '), 'Immediate (unscheduled)');
    assert.match(formatScheduledAt('2026-12-25T09:15:00'), /^2026-12-25 09:15 \S+/);
    assert.match(formatScheduledAt('2026-12-25T09:15:30.123'), /^2026-12-25 09:15 \S+/);
    assert.match(formatScheduledAt('2026-12-31T17:18:18.709Z'), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \S+/);
    assert.equal(toDatetimeLocalValue('2026-12-25T09:15:30'), '2026-12-25T09:15');
    assert.equal(
      toDatetimeLocalValue(new Date(2026, 11, 31, 17, 18, 0, 0).toISOString()),
      '2026-12-31T17:18',
    );
    assert.equal(toDatetimeLocalValue(null), '');
    assert.equal(toDatetimeLocalValue('not-a-date'), '');
  });

  it('classifies publish-now HTTP 200 outcomes as error on PUBLISH_FAILED/FAILED and notice otherwise', () => {
    assert.deepEqual(
      classifyPublishOutcome(
        makeJob({ status: 'PUBLISH_FAILED', errorMessage: 'Meta token expired' }),
      ),
      { kind: 'error', text: 'Publish failed: Meta token expired' },
    );
    assert.deepEqual(
      classifyPublishOutcome(makeJob({ status: 'PUBLISH_FAILED', errorMessage: null })),
      { kind: 'error', text: 'Publish finished with status PUBLISH_FAILED.' },
    );
    assert.deepEqual(
      classifyPublishOutcome(makeJob({ status: 'FAILED', errorMessage: 'Unexpected error' })),
      { kind: 'error', text: 'Publish failed: Unexpected error' },
    );
    assert.deepEqual(
      classifyPublishOutcome(makeJob({ status: 'APPROVED', dryRun: true })),
      {
        kind: 'notice',
        text: 'Dry-run validated URLs and caption — media_publish was skipped.',
      },
    );
    assert.deepEqual(
      classifyPublishOutcome(
        makeJob({ status: 'PUBLISHED', dryRun: false, instagramMediaId: '18121090598023973' }),
      ),
      { kind: 'notice', text: 'Published live (Media ID: 18121090598023973).' },
    );
  });

  it('maps every JobStatus to a tone and readable label', () => {
    const expectedTones: Record<JobStatus, string> = {
      PENDING: 'neutral',
      GENERATING: 'info',
      RENDERING: 'info',
      COMPLETED: 'warning',
      APPROVED: 'info',
      FAILED: 'danger',
      PUBLISHING: 'info',
      PUBLISHED: 'success',
      PUBLISH_FAILED: 'danger',
    };

    for (const [status, tone] of Object.entries(expectedTones)) {
      assert.equal(getStatusTone(status as JobStatus), tone);
      assert.equal(getStatusLabel(status as JobStatus).includes('_'), false);
    }
  });
});

describe('validateCarouselJob and validateCarouselJobList', () => {
  it('accepts valid jobs and rejects malformed payloads', () => {
    const valid = makeJob({
      status: 'PUBLISHED',
      instagramContainerId: '18041499731887674',
      instagramMediaId: '18121090598023973',
      dryRun: false,
      scheduledAt: '2026-12-25T09:00:00',
    });
    assert.deepEqual(validateCarouselJob(valid), valid);
    assert.deepEqual(validateCarouselJobList([valid]), [valid]);

    for (const bad of [
      null,
      {},
      makeJob({ jobId: '' }),
      { ...makeJob(), status: 'UNKNOWN_STATUS' },
      { ...makeJob(), dryRun: 'true' },
      { ...makeJob(), imageUrls: [123] },
    ]) {
      assert.throws(
        () => validateCarouselJob(bad),
        (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
      );
    }

    assert.throws(
      () => validateCarouselJobList({ jobs: [] }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'INVALID_RESPONSE',
    );
  });
});

describe('queue API functions', () => {
  it('fetches carousel jobs from GET /api/v1/carousels', async () => {
    const fixture = [makeJob(), makeJob({ jobId: 'job-2', status: 'APPROVED', dryRun: false })];
    let capturedUrl = '';
    let capturedMethod = '';

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? 'GET';
      return new Response(JSON.stringify(fixture), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const jobs = await fetchCarouselJobs({ baseUrl: 'http://localhost:8081/', fetchImpl: mockFetch });
    assert.equal(capturedMethod, 'GET');
    assert.equal(capturedUrl, 'http://localhost:8081/api/v1/carousels');
    assert.equal(jobs.length, 2);
    assert.equal(jobs[1].status, 'APPROVED');
  });

  it('posts approve requests with optional scheduledAt and blocks invalid schedules before fetch', async () => {
    const calls: Array<{ url: string; method: string; body: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method ?? '',
        body: String(init?.body ?? ''),
      });
      return new Response(
        JSON.stringify(
          makeJob({
            status: 'APPROVED',
            scheduledAt: calls.length === 1 ? '2026-12-26T10:30:00' : null,
          }),
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const scheduled = await approveCarouselJob('job-1', '2026-12-26T10:30', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: mockFetch,
    });
    assert.equal(scheduled.status, 'APPROVED');
    assert.equal(calls[0].url, 'http://localhost:8081/api/v1/carousels/job-1/approve');
    assert.equal(calls[0].method, 'POST');
    assert.deepEqual(JSON.parse(calls[0].body), {
      scheduledAt: new Date(2026, 11, 26, 10, 30, 0, 0).toISOString(),
    });

    await approveCarouselJob('job-1', null, {
      baseUrl: 'http://localhost:8081',
      fetchImpl: mockFetch,
    });
    assert.deepEqual(JSON.parse(calls[1].body), {});

    await assert.rejects(
      () =>
        approveCarouselJob('job-1', 'not-a-date', {
          baseUrl: 'http://localhost:8081',
          fetchImpl: mockFetch,
        }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    assert.equal(calls.length, 2);
  });

  it('calls publish-now and maps HTTP 409 Conflict cleanly', async () => {
    let calledUrl = '';
    const okFetch: typeof fetch = async (input) => {
      calledUrl = String(input);
      return new Response(
        JSON.stringify(
          makeJob({ status: 'PUBLISHED', instagramMediaId: '18121090598023973', dryRun: false }),
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const published = await publishCarouselJobNow('job-9', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: okFetch,
    });
    assert.equal(calledUrl, 'http://localhost:8081/api/v1/carousels/job-9/publish-now');
    assert.equal(published.instagramMediaId, '18121090598023973');

    const conflictFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: 'Job must be APPROVED before publishing now' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => publishCarouselJobNow('job-9', { baseUrl: 'http://localhost:8081', fetchImpl: conflictFetch }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.code === 'HTTP' &&
        err.status === 409 &&
        err.message.includes('APPROVED'),
    );
  });

  it('calls retry without resetContainer by default and with ?resetContainer=true when requested', async () => {
    const urls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      urls.push(String(input));
      return new Response(JSON.stringify(makeJob({ status: 'APPROVED' })), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    await retryCarouselJob('job-fail', undefined, {
      baseUrl: 'http://localhost:8081',
      fetchImpl: mockFetch,
    });
    await retryCarouselJob('job-fail', { resetContainer: true }, {
      baseUrl: 'http://localhost:8081',
      fetchImpl: mockFetch,
    });

    assert.equal(urls[0], 'http://localhost:8081/api/v1/carousels/job-fail/retry');
    assert.equal(urls[1], 'http://localhost:8081/api/v1/carousels/job-fail/retry?resetContainer=true');

    const networkFetch: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await assert.rejects(
      () => retryCarouselJob('job-fail', undefined, { baseUrl: 'http://localhost:8081', fetchImpl: networkFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'NETWORK',
    );
  });
});
