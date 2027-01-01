import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_INBOX_FILTERS,
  computeInboxStatusCounts,
  computeNextGridFocusIndex,
  createDefaultDateWindow,
  filterInboxSlots,
  formatDateWindowLabel,
  getSlotPublishLintWarnings,
  getTodayYmdInZone,
  hasActiveInboxFilters,
  isOverdueAwaitingSlot,
  isPastEmptyMatrixRow,
  matchesInboxStatus,
  runBatchSlotOperation,
  selectBatchApprovableSlots,
  selectBatchRetryableSlots,
  shiftDateWindow,
  type InboxSlotLike,
} from '../src/utils/autoQueueInboxHelpers.ts';

const NOW_MS = Date.parse('2027-01-01T12:00:00Z');
const FUTURE_ISO = '2027-01-02T03:30:00Z';
const PAST_ISO = '2027-01-01T03:30:00Z';

const makeSlot = (overrides: Partial<InboxSlotLike> & { id: string }): InboxSlotLike => ({
  instagramAccountId: 'acc-1',
  accountHandle: '@go_bites',
  scheduledAt: FUTURE_ISO,
  slotState: 'QUEUED',
  deckFormat: 'TUTORIAL',
  pillar: 'Go Bites',
  overdue: false,
  jobId: `job-${overrides.id}`,
  job: {
    jobId: `job-${overrides.id}`,
    status: 'COMPLETED',
    topic: 'Context cancellation in Go',
    caption: 'Quick tip',
    hashtags: '#golang #backend',
  },
  ...overrides,
});

describe('autoQueueInboxHelpers — date windows', () => {
  it('creates default 10d (-3/+7) and 14d (0/+14) windows', () => {
    assert.deepEqual(createDefaultDateWindow('2027-01-01', '10d'), {
      from: '2026-12-29',
      to: '2027-01-08',
      span: '10d',
    });
    assert.deepEqual(createDefaultDateWindow('2027-01-01', '14d'), {
      from: '2027-01-01',
      to: '2027-01-15',
      span: '14d',
    });
  });

  it('shifts windows cleanly across year and DST boundaries and formats labels', () => {
    const win10 = createDefaultDateWindow('2027-01-01', '10d');
    assert.equal(formatDateWindowLabel(win10), 'Dec 29 → Jan 8 (10d)');

    const next10 = shiftDateWindow(win10, 1);
    assert.deepEqual(next10, { from: '2027-01-08', to: '2027-01-18', span: '10d' });
    assert.deepEqual(shiftDateWindow(next10, -1), win10);

    const dstWin = { from: '2027-03-07', to: '2027-03-21', span: '14d' as const };
    assert.deepEqual(shiftDateWindow(dstWin, 1), {
      from: '2027-03-21',
      to: '2027-04-04',
      span: '14d',
    });
  });

  it('resolves today YMD in a target timezone', () => {
    const lateUtc = Date.parse('2027-01-01T20:00:00Z');
    assert.equal(getTodayYmdInZone('Asia/Kolkata', lateUtc), '2027-01-02');
    assert.equal(getTodayYmdInZone('UTC', lateUtc), '2027-01-01');
  });

  it('detects past empty matrix rows only', () => {
    assert.equal(isPastEmptyMatrixRow({ dateKey: '2026-12-31', slotsByAccount: {} }, '2027-01-01'), true);
    assert.equal(
      isPastEmptyMatrixRow({ dateKey: '2026-12-31', slotsByAccount: { a1: undefined } }, '2027-01-01'),
      true,
    );
    assert.equal(
      isPastEmptyMatrixRow({ dateKey: '2026-12-31', slotsByAccount: { a1: { id: 's1' } } }, '2027-01-01'),
      false,
    );
    assert.equal(isPastEmptyMatrixRow({ dateKey: '2027-01-01', slotsByAccount: {} }, '2027-01-01'), false);
    assert.equal(isPastEmptyMatrixRow({ dateKey: '2027-01-02', slotsByAccount: {} }, '2027-01-01'), false);
  });
});

describe('autoQueueInboxHelpers — filters and counts', () => {
  const sampleSlots: InboxSlotLike[] = [
    makeSlot({
      id: 'await-1',
      accountHandle: '@cobra_cli',
      pillar: 'CLI Tooling',
      deckFormat: 'TUTORIAL',
      job: { jobId: 'j1', status: 'COMPLETED', topic: 'Build fast CLIs with Cobra' },
    }),
    makeSlot({
      id: 'overdue-1',
      scheduledAt: PAST_ISO,
      accountHandle: '@cobra_cli',
      pillar: 'CLI Tooling',
      deckFormat: 'COMPARISON',
      job: { jobId: 'j2', status: 'COMPLETED', topic: 'Cobra vs Flag package' },
    }),
    makeSlot({
      id: 'err-state',
      slotState: 'ERROR',
      jobId: null,
      job: null,
      pillar: 'System Design',
    }),
    makeSlot({
      id: 'err-job',
      slotState: 'QUEUED',
      job: { jobId: 'j4', status: 'PUBLISH_FAILED', topic: 'Redis streams' },
    }),
    makeSlot({
      id: 'approved-1',
      job: { jobId: 'j5', status: 'APPROVED', topic: 'Postgres MVCC', scheduledAt: FUTURE_ISO },
    }),
    makeSlot({
      id: 'publishing-1',
      job: { jobId: 'j6', status: 'PUBLISHING', topic: 'Kafka partitions' },
    }),
    makeSlot({
      id: 'pub-1',
      scheduledAt: PAST_ISO,
      job: { jobId: 'j7', status: 'PUBLISHED', topic: 'Go generics' },
    }),
    makeSlot({
      id: 'skip-1',
      slotState: 'SKIPPED',
      jobId: null,
      job: null,
    }),
    makeSlot({
      id: 'inflight-1',
      job: { jobId: 'j9', status: 'GENERATING', topic: 'gRPC deadlines' },
    }),
  ];

  it('computes accurate mutually exclusive status counts', () => {
    const counts = computeInboxStatusCounts(sampleSlots, NOW_MS);
    assert.deepEqual(counts, {
      ALL: 9,
      AWAITING: 1,
      OVERDUE: 1,
      ERROR: 2,
      APPROVED: 2,
      PUBLISHED: 1,
      SKIPPED: 1,
    });
    assert.equal(matchesInboxStatus(sampleSlots[1], 'OVERDUE', NOW_MS), true);
    assert.equal(matchesInboxStatus(sampleSlots[1], 'AWAITING', NOW_MS), false);
    assert.equal(matchesInboxStatus(sampleSlots[6], 'OVERDUE', NOW_MS), false);
    assert.equal(matchesInboxStatus(sampleSlots[6], 'PUBLISHED', NOW_MS), true);
  });

  it('isOverdueAwaitingSlot matches overdue awaiting semantics and excludes terminal/error/skipped slots', () => {
    assert.equal(
      isOverdueAwaitingSlot(makeSlot({ id: 'past-completed', scheduledAt: PAST_ISO }), NOW_MS),
      true,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({ id: 'flag-overdue', scheduledAt: FUTURE_ISO, overdue: true }),
        NOW_MS,
      ),
      true,
    );
    assert.equal(
      isOverdueAwaitingSlot(makeSlot({ id: 'future-completed', scheduledAt: FUTURE_ISO }), NOW_MS),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({ id: 'skipped-overdue', slotState: 'SKIPPED', overdue: true, job: null }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({ id: 'error-overdue', slotState: 'ERROR', overdue: true, job: null }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({ id: 'failed-overdue', overdue: true, job: { jobId: 'jf', status: 'FAILED' } }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({
          id: 'pub-failed-overdue',
          overdue: true,
          job: { jobId: 'jpf', status: 'PUBLISH_FAILED' },
        }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({
          id: 'approved-overdue',
          scheduledAt: PAST_ISO,
          overdue: true,
          job: { jobId: 'ja', status: 'APPROVED' },
        }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({
          id: 'publishing-overdue',
          scheduledAt: PAST_ISO,
          overdue: true,
          job: { jobId: 'jp', status: 'PUBLISHING' },
        }),
        NOW_MS,
      ),
      false,
    );
    assert.equal(
      isOverdueAwaitingSlot(
        makeSlot({
          id: 'published-overdue',
          scheduledAt: PAST_ISO,
          overdue: true,
          job: { jobId: 'jpub', status: 'PUBLISHED' },
        }),
        NOW_MS,
      ),
      false,
    );
  });

  it('filters by status, deckFormat, and trimmed case-insensitive query', () => {
    assert.equal(hasActiveInboxFilters(DEFAULT_INBOX_FILTERS), false);
    assert.equal(hasActiveInboxFilters({ ...DEFAULT_INBOX_FILTERS, query: '   ' }), false);
    assert.equal(hasActiveInboxFilters({ ...DEFAULT_INBOX_FILTERS, query: 'cobra' }), true);

    const overdueCobra = filterInboxSlots(
      sampleSlots,
      { status: 'OVERDUE', deckFormat: 'ALL', query: '  COBRA ' },
      undefined,
      NOW_MS,
    );
    assert.deepEqual(
      overdueCobra.map((s) => s.id),
      ['overdue-1'],
    );

    const formatFiltered = filterInboxSlots(
      sampleSlots,
      { status: 'ALL', deckFormat: 'COMPARISON', query: '' },
      undefined,
      NOW_MS,
    );
    assert.deepEqual(
      formatFiltered.map((s) => s.id),
      ['overdue-1'],
    );

    const pillarMatch = filterInboxSlots(
      sampleSlots,
      { status: 'ALL', deckFormat: 'ALL', query: 'system design' },
      undefined,
      NOW_MS,
    );
    assert.deepEqual(
      pillarMatch.map((s) => s.id),
      ['err-state'],
    );

    const accountMap = new Map([['acc-2', { handle: '@mapped_handle' }]]);
    const handleLookupSlot = makeSlot({ id: 'h1', instagramAccountId: 'acc-2', accountHandle: null });
    assert.equal(
      filterInboxSlots([handleLookupSlot], { status: 'ALL', deckFormat: 'ALL', query: 'mapped_handle' }, accountMap, NOW_MS)
        .length,
      1,
    );
  });
});

describe('autoQueueInboxHelpers — pre-publish lint warnings', () => {
  it('safely returns [] for missing or malformed carouselJson', () => {
    assert.deepEqual(getSlotPublishLintWarnings(null), []);
    assert.deepEqual(getSlotPublishLintWarnings(makeSlot({ id: 's1', job: null })), []);
    assert.deepEqual(
      getSlotPublishLintWarnings(
        makeSlot({ id: 's2', job: { jobId: 'j2', status: 'COMPLETED', carouselJson: '{not valid' } }),
      ),
      [],
    );
    assert.deepEqual(
      getSlotPublishLintWarnings(
        makeSlot({ id: 's3', job: { jobId: 'j3', status: 'COMPLETED', carouselJson: 'null' } }),
      ),
      [],
    );
  });

  it('returns [] for a clean valid carousel', () => {
    const cleanJson = JSON.stringify({
      caption: 'Short caption for Go engineers.',
      hashtags: ['golang', 'backend'],
      slides: [
        { type: 'HOOK_STAT', headline: 'Zero allocs' },
        {
          type: 'QUICKSTART_CTA',
          headline: 'Try it today',
          minimalSetup: 'go test ./...',
          ctas: [{ icon: 'bookmark', text: 'Save this post' }],
        },
      ],
    });
    const warnings = getSlotPublishLintWarnings(
      makeSlot({
        id: 'clean',
        job: { jobId: 'jc', status: 'COMPLETED', mediaFormat: 'CAROUSEL', carouselJson: cleanJson },
      }),
    );
    assert.deepEqual(warnings, []);
  });

  it('flags 31 hashtags, 12-line code snippets, long captions, and missing CTA', () => {
    const twelveLineCode = Array.from({ length: 12 }, (_, i) => `fmt.Println(${i})`).join('\n');
    const json = JSON.stringify({
      caption: 'x'.repeat(2210),
      hashtags: Array.from({ length: 31 }, (_, i) => `tag${i + 1}`),
      slides: [
        {
          type: 'STEP_CODE',
          stepNumber: 1,
          headline: 'Step one',
          code: twelveLineCode,
        },
      ],
    });
    const warnings = getSlotPublishLintWarnings(
      makeSlot({
        id: 'warn',
        job: { jobId: 'jw', status: 'COMPLETED', mediaFormat: 'CAROUSEL', carouselJson: json },
      }),
    );
    const ruleIds = new Set(warnings.map((w) => w.ruleId));
    assert.equal(ruleIds.has('CAPTION_LENGTH'), true);
    assert.equal(ruleIds.has('HASHTAG_LIMIT'), true);
    assert.equal(ruleIds.has('CODE_LINE_COUNT'), true);
    assert.equal(ruleIds.has('MISSING_FINAL_CTA'), true);
  });

  it('adapts legacy slide1..slide5 JSON to catch 12-line CODE_DIFF snippets', () => {
    const twelveLines = Array.from({ length: 12 }, (_, i) => `line${i} := ${i}`).join('\n');
    const legacyJson = JSON.stringify({
      caption: 'Legacy deck',
      hashtags: ['go'],
      slide1: { headline: 'Cover' },
      slide3: { beforeCode: twelveLines, afterCode: 'ok()' },
      slide5: { ctas: [{ icon: 'star', text: 'Save this' }] },
    });
    const warnings = getSlotPublishLintWarnings(
      makeSlot({
        id: 'legacy',
        job: { jobId: 'jl', status: 'COMPLETED', carouselJson: legacyJson },
      }),
    );
    assert.equal(
      warnings.some((w) => w.ruleId === 'CODE_LINE_COUNT'),
      true,
    );
  });
});

describe('autoQueueInboxHelpers — batch triage and grid keyboard focus', () => {
  it('selectBatchApprovableSlots includes ONLY non-overdue COMPLETED slots with jobId', () => {
    const slots: InboxSlotLike[] = [
      makeSlot({ id: 'ready-1' }),
      makeSlot({ id: 'ready-2', scheduledAt: '2027-01-03T03:30:00Z' }),
      makeSlot({ id: 'overdue-flag', overdue: true }),
      makeSlot({ id: 'overdue-time', scheduledAt: PAST_ISO }),
      makeSlot({ id: 'err-state', slotState: 'ERROR' }),
      makeSlot({ id: 'failed-job', job: { jobId: 'jf', status: 'FAILED' } }),
      makeSlot({ id: 'approved', job: { jobId: 'ja', status: 'APPROVED' } }),
      makeSlot({ id: 'publishing', job: { jobId: 'jp', status: 'PUBLISHING' } }),
      makeSlot({ id: 'published', job: { jobId: 'jpub', status: 'PUBLISHED' } }),
      makeSlot({ id: 'skipped', slotState: 'SKIPPED' }),
      makeSlot({ id: 'inflight', job: { jobId: 'jinf', status: 'RENDERING' } }),
      makeSlot({ id: 'no-job-id', jobId: null, job: { status: 'COMPLETED' } }),
    ];

    assert.deepEqual(
      selectBatchApprovableSlots(slots, NOW_MS).map((s) => s.id),
      ['ready-1', 'ready-2'],
    );
  });

  it('selectBatchRetryableSlots excludes NO_TOPIC and blocked active jobs', () => {
    const slots: InboxSlotLike[] = [
      makeSlot({ id: 'err-state', slotState: 'ERROR', jobId: null, job: null }),
      makeSlot({
        id: 'no-topic',
        slotState: 'ERROR',
        errorCode: 'NO_TOPIC',
        jobId: null,
        job: null,
      }),
      makeSlot({ id: 'failed', job: { jobId: 'j1', status: 'FAILED' } }),
      makeSlot({ id: 'pub-failed', job: { jobId: 'j2', status: 'PUBLISH_FAILED' } }),
      makeSlot({ id: 'err-but-approved', slotState: 'ERROR', job: { jobId: 'j3', status: 'APPROVED' } }),
      makeSlot({ id: 'err-but-publishing', slotState: 'ERROR', job: { jobId: 'j4', status: 'PUBLISHING' } }),
      makeSlot({ id: 'err-but-published', slotState: 'ERROR', job: { jobId: 'j5', status: 'PUBLISHED' } }),
      makeSlot({ id: 'ready', job: { jobId: 'j6', status: 'COMPLETED' } }),
    ];

    assert.deepEqual(
      selectBatchRetryableSlots(slots).map((s) => s.id),
      ['err-state', 'failed', 'pub-failed'],
    );
  });

  it('runBatchSlotOperation runs sequentially and preserves successes on partial failure', async () => {
    const targets = [makeSlot({ id: 's1' }), makeSlot({ id: 's2' }), makeSlot({ id: 's3' })];
    const order: string[] = [];
    const progressLog: Array<{ completed: number; total: number }> = [];

    const result = await runBatchSlotOperation(
      targets,
      async (slot) => {
        order.push(slot.id);
        if (slot.id === 's2') throw new Error('IG rate limit');
      },
      {
        onProgress: ({ completed, total }) => progressLog.push({ completed, total }),
        formatLabel: (slot) => `slot-${slot.id}`,
      },
    );

    assert.deepEqual(order, ['s1', 's2', 's3']);
    assert.deepEqual(progressLog, [
      { completed: 1, total: 3 },
      { completed: 2, total: 3 },
      { completed: 3, total: 3 },
    ]);
    assert.deepEqual(result.succeededIds, ['s1', 's3']);
    assert.deepEqual(result.failed, [{ slotId: 's2', label: 'slot-s2', error: 'IG rate limit' }]);
  });

  it('computes next Broadcast Grid focus index for J/K/Arrow keys', () => {
    assert.equal(computeNextGridFocusIndex(-1, 0, 'j'), -1);
    assert.equal(computeNextGridFocusIndex(-1, 3, 'j'), 0);
    assert.equal(computeNextGridFocusIndex(0, 3, 'J'), 1);
    assert.equal(computeNextGridFocusIndex(1, 3, 'ArrowDown'), 2);
    assert.equal(computeNextGridFocusIndex(2, 3, 'j'), 2);
    assert.equal(computeNextGridFocusIndex(2, 3, 'k'), 1);
    assert.equal(computeNextGridFocusIndex(1, 3, 'ArrowUp'), 0);
    assert.equal(computeNextGridFocusIndex(0, 3, 'K'), 0);
    assert.equal(computeNextGridFocusIndex(1, 3, 'x'), 1);
  });
});
