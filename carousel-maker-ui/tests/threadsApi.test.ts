import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatThreadsStatusTone,
  updateJobThreadsText,
  createThreadsAccount,
  fetchThreadsPublishingLimit,
} from '../src/services/threadsApi.ts';
import {
  buildNewBrandKitRecord,
  validateBrandKitRecord,
} from '../src/utils/brandKitStore.ts';

describe('threadsApi & brandKit threadsAccountId', () => {
  it('maps Threads statuses to Mantine badge tones', () => {
    assert.equal(formatThreadsStatusTone('PUBLISHED'), 'teal');
    assert.equal(formatThreadsStatusTone('PENDING'), 'cyan');
    assert.equal(formatThreadsStatusTone('PUBLISH_FAILED'), 'red');
    assert.equal(formatThreadsStatusTone('EXPIRING_SOON'), 'yellow');
    assert.equal(formatThreadsStatusTone(null), 'gray');
  });

  it('rejects missing required fields on createThreadsAccount', () => {
    assert.throws(
      () =>
        createThreadsAccount({
          threadsUserId: '  ',
          handle: '@go',
          accessToken: 'secret',
        }),
      /Threads User ID is required/,
    );
  });

  it('sends PATCH /threads-text with JSON body', async () => {
    let seenUrl = '';
    let seenMethod = '';
    let seenBody = '';
    const fakeFetch: typeof fetch = async (input, init) => {
      seenUrl = String(input);
      seenMethod = init?.method ?? 'GET';
      seenBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({
          jobId: 'job-1',
          instagramStatus: 'COMPLETED',
          publishToThreads: true,
          threadsAccountId: null,
          threadsStatus: null,
          threadsContainerId: null,
          threadsMediaId: null,
          threadsText: 'Updated draft',
          threadsErrorMessage: null,
          threadsDryRun: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await updateJobThreadsText('job-1', 'Updated draft', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: fakeFetch,
    });
    assert.equal(seenUrl, 'http://localhost:8081/api/v1/carousels/job-1/threads-text');
    assert.equal(seenMethod, 'PATCH');
    assert.deepEqual(JSON.parse(seenBody), { text: 'Updated draft' });
    assert.equal(res.threadsText, 'Updated draft');
  });

  it('preserves and validates threadsAccountId in brandKitStore', () => {
    const kit = buildNewBrandKitRecord({
      name: 'Threads Kit',
      handle: '@threads.kit',
      threadsAccountId: 'th-acc-123',
    });
    assert.equal(kit.threadsAccountId, 'th-acc-123');

    const validated = validateBrandKitRecord(kit);
    assert.equal(validated.threadsAccountId, 'th-acc-123');

    assert.throws(
      () => validateBrandKitRecord({ ...kit, threadsAccountId: 42 }),
      /threadsAccountId/,
    );
  });

  it('fetches Threads publishing limit quota payload', async () => {
    let seenUrl = '';
    const fakeFetch: typeof fetch = async (input) => {
      seenUrl = String(input);
      return new Response(
        JSON.stringify({ quotaUsage: 12, quotaTotal: 250, durationSeconds: 86400 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const quota = await fetchThreadsPublishingLimit('acc-1', {
      baseUrl: 'http://localhost:8081',
      fetchImpl: fakeFetch,
    });
    assert.equal(seenUrl, 'http://localhost:8081/api/v1/threads-accounts/acc-1/publishing-limit');
    assert.deepEqual(quota, { quotaUsage: 12, quotaTotal: 250, durationSeconds: 86400 });
  });
});
