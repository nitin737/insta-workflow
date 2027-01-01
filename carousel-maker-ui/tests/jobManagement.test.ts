import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  bulkDeleteCarouselJobs,
  deleteCarouselJob,
  subscribeToJobEvents,
  unapproveCarouselJob,
  type JobEventSourceLike,
} from '../src/services/instaApi.ts';
import {
  canDeleteJob,
  canUnscheduleJob,
  getDeleteDisabledReason,
  isInFlightGenerationStatus,
  requiresDeleteContainerAck,
  type JobStatus,
} from '../src/utils/queueHelpers.ts';

const JOB_ID = '1db4f826-fab2-4e48-a444-06c5e02467bc';

describe('job management action matrix', () => {
  const deletable: JobStatus[] = [
    'PENDING',
    'GENERATING',
    'RENDERING',
    'COMPLETED',
    'APPROVED',
    'FAILED',
    'PUBLISH_FAILED',
  ];
  const nonDeletable: JobStatus[] = ['PUBLISHING', 'PUBLISHED'];

  it('allows deleting all statuses except PUBLISHING and PUBLISHED (Stories 1 & 3)', () => {
    for (const status of deletable) {
      assert.equal(canDeleteJob({ status }), true, `expected ${status} deletable`);
      assert.equal(getDeleteDisabledReason({ status }), null);
    }
    for (const status of nonDeletable) {
      assert.equal(canDeleteJob({ status }), false, `expected ${status} non-deletable`);
      assert.ok(getDeleteDisabledReason({ status }), `expected reason for ${status}`);
    }
  });

  it('flags only PENDING, GENERATING, RENDERING for Cancel & Delete copy', () => {
    assert.equal(isInFlightGenerationStatus('PENDING'), true);
    assert.equal(isInFlightGenerationStatus('GENERATING'), true);
    assert.equal(isInFlightGenerationStatus('RENDERING'), true);
    assert.equal(isInFlightGenerationStatus('PUBLISHING'), false);
    assert.equal(isInFlightGenerationStatus('COMPLETED'), false);
    assert.equal(isInFlightGenerationStatus('APPROVED'), false);
  });

  it('allows unscheduling only APPROVED jobs', () => {
    const all: JobStatus[] = [...deletable, ...nonDeletable];
    for (const status of all) {
      assert.equal(canUnscheduleJob({ status }), status === 'APPROVED');
    }
  });

  it('requires container acknowledgement only for PUBLISH_FAILED jobs with container ID', () => {
    assert.equal(
      requiresDeleteContainerAck({ status: 'PUBLISH_FAILED', instagramContainerId: '12345' }),
      true,
    );
    assert.equal(
      requiresDeleteContainerAck({ status: 'PUBLISH_FAILED', instagramContainerId: '   ' }),
      false,
    );
    assert.equal(
      requiresDeleteContainerAck({ status: 'PUBLISH_FAILED', instagramContainerId: null }),
      false,
    );
    assert.equal(
      requiresDeleteContainerAck({ status: 'APPROVED', instagramContainerId: '12345' }),
      false,
    );
  });
});

describe('deleteCarouselJob, bulkDeleteCarouselJobs & unapproveCarouselJob API helpers', () => {
  it('handles HTTP 204 No Content on DELETE', async () => {
    const calls: Array<{ url: string; method?: string }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      calls.push({ url: String(input), method: init?.method });
      return new Response(null, { status: 204 });
    };

    await deleteCarouselJob(JOB_ID, { baseUrl: 'http://localhost:8081', fetchImpl });
    assert.deepEqual(calls, [
      { url: `http://localhost:8081/api/v1/carousels/${JOB_ID}`, method: 'DELETE' },
    ]);
  });

  it('surfaces 409 Conflict as InstaApiError on DELETE', async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(JSON.stringify({ error: 'Cannot delete PUBLISHED job.' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => deleteCarouselJob(JOB_ID, { baseUrl: 'http://localhost:8081', fetchImpl }),
      (err: unknown) =>
        err instanceof InstaApiError &&
        err.status === 409 &&
        err.message.includes('PUBLISHED'),
    );
  });

  it('posts clearSchedule to /unapprove and validates returned job', async () => {
    let capturedBody = '';
    let capturedUrl = '';
    const fetchImpl: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          jobId: JOB_ID,
          status: 'COMPLETED',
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
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const updated = await unapproveCarouselJob(
      JOB_ID,
      { clearSchedule: true },
      { baseUrl: 'http://localhost:8081', fetchImpl },
    );
    assert.equal(capturedUrl, `http://localhost:8081/api/v1/carousels/${JOB_ID}/unapprove`);
    assert.deepEqual(JSON.parse(capturedBody), { clearSchedule: true });
    assert.equal(updated.status, 'COMPLETED');
    assert.equal(updated.scheduledAt, null);
  });

  it('validates bulkDeleteCarouselJobs limits and parses partial-success response', async () => {
    await assert.rejects(() => bulkDeleteCarouselJobs([]), InstaApiError);
    const fiftyOne = Array.from({ length: 51 }, (_, i) => `id-${i}`);
    await assert.rejects(() => bulkDeleteCarouselJobs(fiftyOne), InstaApiError);

    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          deletedIds: [JOB_ID],
          skipped: [{ jobId: 'pub-1', reason: 'Published', status: 'PUBLISHED' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const res = await bulkDeleteCarouselJobs([JOB_ID, 'pub-1', JOB_ID], {
      baseUrl: 'http://localhost:8081',
      fetchImpl,
    });
    assert.deepEqual(res.deletedIds, [JOB_ID]);
    assert.equal(res.skipped.length, 1);
    assert.equal(res.skipped[0].status, 'PUBLISHED');
  });

  it('handles SSE deleted event and closes stream', () => {
    const listeners = new Map<string, (e: MessageEvent<string>) => void>();
    let closed = false;
    const deletedIds: string[] = [];

    const mockSource: JobEventSourceLike = {
      onerror: null,
      addEventListener(type, listener) {
        listeners.set(type, listener);
      },
      removeEventListener(type) {
        listeners.delete(type);
      },
      close() {
        closed = true;
      },
    };

    subscribeToJobEvents(
      JOB_ID,
      {
        onStatus: () => {},
        onDeleted: (id) => deletedIds.push(id),
      },
      { eventSourceFactory: () => mockSource },
    );

    listeners.get('deleted')?.({
      data: JSON.stringify({ jobId: JOB_ID, timestamp: '2027-01-01T00:00:00Z' }),
    } as MessageEvent<string>);

    assert.deepEqual(deletedIds, [JOB_ID]);
    assert.equal(closed, true);
  });
});
