import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  InstaApiError,
  fetchCarouselJobs,
  validateCarouselJob,
} from '../src/services/instaApi.ts';
import {
  buildDroppedScheduleValue,
  buildSchedulePresets,
  canRescheduleJob,
  computeQueueFilterCounts,
  executeRescheduleWithRollback,
  extractJobDateKey,
  extractJobTimeLabel,
  getDerivedQueueCategory,
  getMonthGridDays,
  getMonthGridRange,
  getMonthRange,
  getWeekRange,
  getWeekStartKey,
  groupJobsByDateKey,
  isDerivedScheduled,
  matchesQueueFilter,
  resolveJobCalendarAnchor,
  shiftDateKey,
  shiftMonth,
  sortJobsByEffectiveTime,
  type CarouselJob,
} from '../src/utils/queueHelpers.ts';

const makeJob = (overrides: Partial<CarouselJob> = {}): CarouselJob => ({
  jobId: 'job-1',
  status: 'COMPLETED',
  imageUrls: [],
  pdfUrl: null,
  tenantId: 1,
  topic: 'spf13/cobra',
  caption: null,
  hashtags: null,
  carouselJson: null,
  qaScore: 90,
  qaNotes: null,
  scheduledAt: null,
  errorMessage: null,
  instagramContainerId: null,
  instagramMediaId: null,
  dryRun: true,
  createdAt: '2026-12-10T09:00:00',
  ...overrides,
});

describe('Story 5.1 — derived Scheduled & status filters (E05-REQ-03)', () => {
  it('derives Scheduled strictly as APPROVED + non-empty scheduledAt', () => {
    assert.equal(isDerivedScheduled(makeJob({ status: 'APPROVED', scheduledAt: '2026-12-25T10:00:00' })), true);
    assert.equal(isDerivedScheduled(makeJob({ status: 'APPROVED', scheduledAt: null })), false);
    assert.equal(isDerivedScheduled(makeJob({ status: 'APPROVED', scheduledAt: '   ' })), false);
    assert.equal(isDerivedScheduled(makeJob({ status: 'COMPLETED', scheduledAt: '2026-12-25T10:00:00' })), false);
    assert.equal(isDerivedScheduled(makeJob({ status: 'PUBLISHED', scheduledAt: '2026-12-25T10:00:00' })), false);
    assert.equal(isDerivedScheduled(makeJob({ status: 'PUBLISH_FAILED', scheduledAt: '2026-12-25T10:00:00' })), false);
  });

  it('categorizes and counts every job into mutually exclusive filter buckets summing to ALL', () => {
    const sample = [
      makeJob({ jobId: 'j1', status: 'COMPLETED', scheduledAt: null }),
      makeJob({ jobId: 'j2', status: 'PENDING', scheduledAt: null }),
      makeJob({ jobId: 'j3', status: 'APPROVED', scheduledAt: null }),
      makeJob({ jobId: 'j4', status: 'APPROVED', scheduledAt: '2026-12-28T09:00:00' }),
      makeJob({ jobId: 'j5', status: 'PUBLISHED', scheduledAt: '2026-12-12T10:00:00' }),
      makeJob({ jobId: 'j6', status: 'FAILED', scheduledAt: null }),
      makeJob({ jobId: 'j7', status: 'PUBLISH_FAILED', scheduledAt: '2026-12-15T14:00:00' }),
    ];

    assert.equal(getDerivedQueueCategory(sample[0]), 'awaiting');
    assert.equal(getDerivedQueueCategory(sample[1]), 'pending');
    assert.equal(getDerivedQueueCategory(sample[2]), 'approved');
    assert.equal(getDerivedQueueCategory(sample[3]), 'scheduled');
    assert.equal(getDerivedQueueCategory(sample[4]), 'published');
    assert.equal(getDerivedQueueCategory(sample[5]), 'failed');
    assert.equal(getDerivedQueueCategory(sample[6]), 'failed');

    const counts = computeQueueFilterCounts(sample);
    assert.deepEqual(counts, {
      ALL: 7,
      AWAITING: 2,
      APPROVED: 1,
      SCHEDULED: 1,
      PUBLISHED: 1,
      FAILED: 2,
    });

    assert.deepEqual(
      sample.filter((j) => matchesQueueFilter(j, 'SCHEDULED')).map((j) => j.jobId),
      ['j4'],
    );
    assert.deepEqual(
      sample.filter((j) => matchesQueueFilter(j, 'APPROVED')).map((j) => j.jobId),
      ['j3'],
    );
    assert.deepEqual(
      sample.filter((j) => matchesQueueFilter(j, 'FAILED')).map((j) => j.jobId),
      ['j6', 'j7'],
    );
  });
});

describe('Story 5.1 — calendar date ranges, Mon–Sun grids & grouping (E05-REQ-04)', () => {
  it('computes exclusive month ranges across year boundaries', () => {
    assert.deepEqual(getMonthRange(2026, 11), {
      from: '2026-12-01',
      to: '2027-01-01',
      label: 'December 2026',
    });
    assert.deepEqual(getMonthGridRange(2026, 11), {
      from: '2026-11-30',
      to: '2027-01-04',
      label: 'December 2026',
    });
    // Feb 2026 starts on Sunday (2026-02-01) -> 6 leading days (Mon Jan 26..Sat Jan 31), ends Sat Feb 28 -> 1 trailing day (Sun Mar 1)
    assert.deepEqual(getMonthGridRange(2026, 1), {
      from: '2026-01-26',
      to: '2026-03-02',
      label: 'February 2026',
    });
    assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, month: 0 });
    assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, month: 11 });
  });

  it('builds Mon–Sun month grid covering all days of the month with today highlight', () => {
    // Dec 1, 2026 is a Tuesday -> 1 leading cell (Mon Nov 30)
    const cells = getMonthGridDays(2026, 11, '2026-12-26');
    assert.equal(cells.length % 7, 0);
    assert.equal(cells[0].dateKey, '2026-11-30');
    assert.equal(cells[0].isOutside, true);
    assert.equal(cells[1].dateKey, '2026-12-01');
    assert.equal(cells[1].isOutside, false);

    const todayCell = cells.find((c) => c.dateKey === '2026-12-26');
    assert.equal(todayCell?.isToday, true);
    assert.equal(cells.filter((c) => c.isToday).length, 1);
  });

  it('computes Monday-anchored week ranges and handles Sunday input cleanly', () => {
    // 2026-12-27 is a Sunday -> week starts Monday 2026-12-21
    assert.equal(getWeekStartKey('2026-12-27'), '2026-12-21');
    const week = getWeekRange('2026-12-26', '2026-12-26');
    assert.equal(week.from, '2026-12-21');
    assert.equal(week.to, '2026-12-28');
    assert.equal(week.days.length, 7);
    assert.equal(week.days[0].weekday, 'Mon');
    assert.equal(week.days[6].weekday, 'Sun');
    assert.equal(week.days[5].isToday, true);
    assert.equal(shiftDateKey('2026-12-28', 7), '2027-01-04');
  });

  it('places scheduled jobs on scheduledAt and unscheduled jobs on createdAt', () => {
    const scheduled = makeJob({
      jobId: 'sched',
      scheduledAt: '2026-12-25T17:30:00',
      createdAt: '2026-11-20T08:00:00',
    });
    const unscheduled = makeJob({
      jobId: 'unsched',
      scheduledAt: null,
      createdAt: '2026-12-10T11:15:00',
    });
    const noDates = makeJob({
      jobId: 'none',
      scheduledAt: null,
      createdAt: null,
    });

    assert.equal(extractJobDateKey(scheduled), '2026-12-25');
    assert.deepEqual(extractJobTimeLabel(scheduled), { label: '17:30', isScheduledTime: true });
    assert.equal(extractJobDateKey(unscheduled), '2026-12-10');
    assert.deepEqual(extractJobTimeLabel(unscheduled), {
      label: '11:15 · created',
      isScheduledTime: false,
    });
    assert.equal(extractJobDateKey(noDates), null);

    const grouped = groupJobsByDateKey([scheduled, unscheduled, noDates]);
    assert.deepEqual(grouped.get('2026-12-25')?.map((j) => j.jobId), ['sched']);
    assert.deepEqual(grouped.get('2026-12-10')?.map((j) => j.jobId), ['unsched']);
    assert.deepEqual(
      sortJobsByEffectiveTime([scheduled, unscheduled], 'asc').map((j) => j.jobId),
      ['unsched', 'sched'],
    );
  });

  it('resolves deep-link calendar anchor from scheduledAt ?? createdAt and rejects missing/invalid dates', () => {
    assert.deepEqual(
      resolveJobCalendarAnchor(
        makeJob({ scheduledAt: '2027-01-03T18:00:00', createdAt: '2026-12-10T09:00:00' }),
      ),
      {
        year: 2027,
        month: 0,
        weekStartKey: '2026-12-28',
        dateKey: '2027-01-03',
      },
    );
    assert.deepEqual(
      resolveJobCalendarAnchor(makeJob({ scheduledAt: null, createdAt: '2026-11-30T08:15:00' })),
      {
        year: 2026,
        month: 10,
        weekStartKey: '2026-11-30',
        dateKey: '2026-11-30',
      },
    );
    assert.equal(
      resolveJobCalendarAnchor(makeJob({ scheduledAt: null, createdAt: null })),
      null,
    );
    assert.equal(
      resolveJobCalendarAnchor(makeJob({ scheduledAt: '2026-02-31T10:00:00', createdAt: null })),
      null,
    );
  });
});

describe('Story 5.1 — fetchCarouselJobs range params & createdAt parsing (E05-REQ-01, E05-REQ-02)', () => {
  it('appends from and to query parameters and preserves createdAt on validated jobs', async () => {
    let capturedUrl = '';
    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify([
          makeJob({ jobId: 'dec-1', createdAt: '2026-12-03T10:00:00' }),
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const result = await fetchCarouselJobs({
      baseUrl: 'http://api.test',
      from: '2026-12-01',
      to: '2027-01-01',
      tz: 'Asia/Kolkata',
      fetchImpl: mockFetch,
    });

    assert.equal(
      capturedUrl,
      'http://api.test/api/v1/carousels?from=2026-12-01&to=2027-01-01&tz=Asia%2FKolkata',
    );
    assert.equal(result[0].createdAt, '2026-12-03T10:00:00');
  });

  it('rejects single-bound date-range queries before calling fetch', async () => {
    let called = false;
    const mockFetch: typeof fetch = async () => {
      called = true;
      return new Response('[]', { status: 200 });
    };

    await assert.rejects(
      () => fetchCarouselJobs({ baseUrl: 'http://api.test', from: '2026-12-01', fetchImpl: mockFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    await assert.rejects(
      () => fetchCarouselJobs({ baseUrl: 'http://api.test', to: '2027-01-01', fetchImpl: mockFetch }),
      (err: unknown) => err instanceof InstaApiError && err.code === 'VALIDATION',
    );
    assert.equal(called, false);
  });

  it('keeps createdAt omitted when absent from legacy payloads', () => {
    const legacy: Record<string, unknown> = makeJob();
    delete legacy.createdAt;
    const validated = validateCarouselJob(legacy);
    assert.equal('createdAt' in validated, false);
  });
});

describe('Story 5.2 — reschedule helpers, presets & rollback safety (E05-REQ-06, E05-REQ-07)', () => {
  it('allows rescheduling only on COMPLETED and APPROVED jobs', () => {
    assert.equal(canRescheduleJob({ status: 'COMPLETED' }), true);
    assert.equal(canRescheduleJob({ status: 'APPROVED' }), true);
    for (const status of [
      'PENDING',
      'GENERATING',
      'RENDERING',
      'PUBLISHING',
      'PUBLISHED',
      'FAILED',
      'PUBLISH_FAILED',
    ] as const) {
      assert.equal(canRescheduleJob({ status }), false);
    }
  });

  it('builds dropped schedule values preserving existing time or defaulting to 09:00', () => {
    assert.equal(
      buildDroppedScheduleValue('2026-12-28', '2026-12-23T15:45:00'),
      '2026-12-28T15:45',
    );
    assert.equal(buildDroppedScheduleValue('2026-12-28', null), '2026-12-28T09:00');
    assert.equal(buildDroppedScheduleValue('2026-12-28', '   '), '2026-12-28T09:00');
    assert.equal(buildDroppedScheduleValue('2026-12-28', 'bad-value', '10:30'), '2026-12-28T10:30');
    assert.throws(() => buildDroppedScheduleValue('28-12-2026', null));
  });

  it('generates deterministic quick schedule presets relative to a reference date', () => {
    const presets = buildSchedulePresets(new Date(2026, 11, 26, 12, 0, 0)); // Sat Dec 26, 2026
    assert.deepEqual(
      presets.map((p) => p.value),
      [
        '2026-12-27T09:00',
        '2026-12-27T18:00',
        '2026-12-29T09:00',
        '2026-12-28T09:00', // Next Monday
      ],
    );
  });

  it('updates job list on success and rolls back untouched with error on failure', async () => {
    const original = [
      makeJob({ jobId: 'job-a', status: 'APPROVED', scheduledAt: '2026-12-23T09:00:00' }),
      makeJob({ jobId: 'job-b', status: 'COMPLETED', scheduledAt: null }),
    ];

    const failure = await executeRescheduleWithRollback(original, 'job-a', async () => {
      throw new InstaApiError('Server error (HTTP 500)', 'HTTP', 500);
    });
    assert.equal(failure.ok, false);
    if (!failure.ok) {
      assert.equal(failure.error, 'Server error (HTTP 500)');
      assert.equal(failure.jobs, original);
      assert.equal(failure.jobs[0].scheduledAt, '2026-12-23T09:00:00');
    }

    const success = await executeRescheduleWithRollback(original, 'job-a', async () => ({
      ...original[0],
      scheduledAt: '2026-12-28T09:00:00',
    }));
    assert.equal(success.ok, true);
    if (success.ok) {
      assert.equal(success.jobs[0].scheduledAt, '2026-12-28T09:00:00');
      assert.equal(original[0].scheduledAt, '2026-12-23T09:00:00');
    }
  });
});
