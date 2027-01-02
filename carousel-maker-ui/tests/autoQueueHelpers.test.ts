import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_ROTATION,
  addDaysToDateKey,
  applyBaselineEnabledToggle,
  applyEnabledToggleToScheduleList,
  buildBroadcastMatrixRows,
  computePendingStockCounts,
  computeUtcClockForLocalSlot,
  formatClockInZone,
  formatCountdownSeconds,
  formatDayGroupLabel,
  formatDayShortLabel,
  formatInstantInZone,
  formatShortDeckLabel,
  formatSlotLocalTimeIfDifferent,
  formatTimeInZone24h,
  formatUtcClock,
  getAccountHealthDotClass,
  getAutoQueueSlotBadgeTone,
  getBroadcastGridTemplateColumns,
  getSlotMutationBlockedReason,
  isDerivedScheduledJob,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
  isScheduleDraftDirty,
  isSlotActionBlockedByJobStatus,
  isSlotOverdueForApproval,
  isValidSlotTime,
  parseAutoQueueInboxLayout,
  parseBulkTopicLines,
  parseSlotTimesInput,
  stripRotationEditorIds,
  toRotationEditorEntries,
  validateRotationEntries,
} from '../src/utils/autoQueueHelpers.ts';

describe('autoQueueHelpers', () => {
  it('keeps a single broadcast account column compact on desktop', () => {
    assert.equal(getBroadcastGridTemplateColumns(1), '136px repeat(1, minmax(260px, 360px))');
    assert.equal(getBroadcastGridTemplateColumns(2), '136px repeat(2, minmax(260px, 1fr))');
  });

  it('validates 24-hour HH:mm slot times and sorts unique entries', () => {
    assert.equal(isValidSlotTime('09:00'), true);
    assert.equal(isValidSlotTime('18:00'), true);
    assert.equal(isValidSlotTime('24:00'), false);
    assert.equal(isValidSlotTime('9:00'), false);

    assert.deepEqual(parseSlotTimesInput('18:00, 09:00, 18:00'), ['09:00', '18:00']);
  });

  it('validates rotation entries', () => {
    assert.equal(validateRotationEntries(DEFAULT_ROTATION), null);
    assert.match(validateRotationEntries([]) ?? '', /at least 1/);
    assert.match(
      validateRotationEntries([{ pillar: ' ', tone: 'educational', deckFormat: 'TUTORIAL', slideCount: 6 }]) ?? '',
      /pillar/,
    );
    assert.match(
      validateRotationEntries([{ pillar: 'Go', tone: 'educational', deckFormat: 'TUTORIAL', slideCount: 2 }]) ?? '',
      /3 and 10/,
    );
  });

  it('parses bulk topic lines with whitespace collapse and case-insensitive dedupe', () => {
    const parsed = parseBulkTopicLines('  Go context   patterns \n\ngo context patterns\nPostgreSQL indexes\n');
    assert.deepEqual(parsed, ['Go context patterns', 'PostgreSQL indexes']);
  });

  it('detects overdue COMPLETED slots accurately', () => {
    const now = Date.parse('2027-01-02T05:00:00Z');
    assert.equal(
      isSlotOverdueForApproval({ scheduledAt: '2027-01-02T03:30:00Z', job: { status: 'COMPLETED' } }, now),
      true,
    );
    assert.equal(
      isSlotOverdueForApproval({ scheduledAt: '2027-01-02T12:30:00Z', job: { status: 'COMPLETED' } }, now),
      false,
    );
    assert.equal(
      isSlotOverdueForApproval({ scheduledAt: '2027-01-02T03:30:00Z', job: { status: 'PUBLISHED' } }, now),
      false,
    );
  });

  it('formats IST instants and resolves badge tones', () => {
    const formatted = formatInstantInZone('2027-01-02T03:30:00Z', 'Asia/Kolkata');
    assert.match(formatted.toLowerCase(), /09:00|9:00/);
    assert.equal(getAutoQueueSlotBadgeTone('ERROR', null), 'danger');
    assert.equal(getAutoQueueSlotBadgeTone('QUEUED', 'COMPLETED'), 'warning');
    assert.equal(getAutoQueueSlotBadgeTone('QUEUED', 'APPROVED'), 'info');
    assert.equal(getAutoQueueSlotBadgeTone('QUEUED', 'PUBLISHED'), 'success');
  });

  it('detects error and in-flight slots including recovered FAILED jobs', () => {
    assert.equal(isErrorAutoQueueSlot({ slotState: 'ERROR', job: null }), true);
    assert.equal(isErrorAutoQueueSlot({ slotState: 'QUEUED', job: { status: 'FAILED' } }), true);
    assert.equal(isErrorAutoQueueSlot({ slotState: 'QUEUED', job: { status: 'PUBLISH_FAILED' } }), true);
    assert.equal(isErrorAutoQueueSlot({ slotState: 'QUEUED', job: { status: 'COMPLETED' } }), false);

    assert.equal(isInFlightAutoQueueSlot({ job: { status: 'PENDING' } }), true);
    assert.equal(isInFlightAutoQueueSlot({ job: { status: 'GENERATING' } }), true);
    assert.equal(isInFlightAutoQueueSlot({ job: { status: 'RENDERING' } }), true);
    assert.equal(isInFlightAutoQueueSlot({ job: { status: 'COMPLETED' } }), false);
  });

  it('computes unfiltered PENDING format stock counts scoped by account', () => {
    const counts = computePendingStockCounts(
      [
        { status: 'PENDING', deckFormat: 'REPO_CARD_LEGACY', instagramAccountId: 'a1' },
        { status: 'PENDING', deckFormat: 'TUTORIAL', instagramAccountId: null },
        { status: 'PENDING', deckFormat: 'TUTORIAL', instagramAccountId: 'a2' },
        { status: 'USED', deckFormat: 'COMPARISON', instagramAccountId: null },
      ],
      'a1',
    );
    assert.equal(counts.find((c) => c.deckFormat === 'REPO_CARD_LEGACY')?.count, 1);
    assert.equal(counts.find((c) => c.deckFormat === 'TUTORIAL')?.count, 1);
    assert.equal(counts.find((c) => c.deckFormat === 'COMPARISON')?.count, 0);
    assert.equal(counts.find((c) => c.deckFormat === 'DIAGRAM_EXPLAINER')?.count, 0);
  });

  it('formats day groups, clock, local tz fallback, countdown, and dirty check', () => {
    const now = Date.parse('2027-01-01T06:00:00Z'); // 11:30 AM IST Fri 01 Jan
    assert.match(formatDayGroupLabel('2027-01-01T03:30:00Z', 'Asia/Kolkata', now), /^Today · /);
    assert.match(formatDayGroupLabel('2027-01-02T03:30:00Z', 'Asia/Kolkata', now), /^Tomorrow · /);
    assert.match(formatDayGroupLabel('2026-12-30T03:30:00Z', 'Asia/Kolkata', now), /^2 Days Ago · /);
    assert.match(formatClockInZone('2027-01-02T03:30:00Z', 'Asia/Kolkata').toLowerCase(), /09:00|9:00/);

    assert.equal(formatSlotLocalTimeIfDifferent('2027-01-02T03:30:00Z', 'Asia/Kolkata', 'Asia/Kolkata'), null);
    assert.equal(formatSlotLocalTimeIfDifferent('2027-01-02T03:30:00Z', 'Asia/Calcutta', 'Asia/Kolkata'), null);
    assert.ok(formatSlotLocalTimeIfDifferent('2027-01-02T03:30:00Z', 'America/New_York', 'Asia/Kolkata'));

    assert.equal(formatCountdownSeconds(95), '1m 35s');
    assert.equal(formatCountdownSeconds(8), '8s');
    assert.equal(formatCountdownSeconds(-2), '0s');

    const base = {
      enabled: true,
      brandKitId: '',
      timezone: 'Asia/Kolkata',
      slotTimesText: '09:00, 18:00',
      generateAtTime: '20:00',
      rotation: DEFAULT_ROTATION,
    };
    assert.equal(isScheduleDraftDirty({ ...base, slotTimesText: '18:00, 09:00' }, base), false);
    assert.equal(isScheduleDraftDirty({ ...base, generateAtTime: '21:00' }, base), true);
    assert.equal(
      isScheduleDraftDirty({ ...base, autoCrossPostToThreads: true }, base),
      true,
    );
    assert.equal(
      isScheduleDraftDirty(
        { ...base, autoCrossPostToThreads: false, threadsAccountId: 'th-stale' },
        base,
      ),
      false,
    );
    assert.equal(
      isScheduleDraftDirty(
        { ...base, autoCrossPostToThreads: true, threadsAccountId: 'th-2' },
        { ...base, autoCrossPostToThreads: true, threadsAccountId: 'th-1' },
      ),
      true,
    );
  });

  it('builds chronological broadcast matrix rows merging slots and configured Today/Tomorrow times', () => {
    const now = Date.parse('2027-01-01T06:00:00Z'); // 11:30 IST on 2027-01-01
    assert.equal(parseAutoQueueInboxLayout('grid'), 'grid');
    assert.equal(parseAutoQueueInboxLayout('invalid'), 'desk');
    assert.equal(formatTimeInZone24h('2027-01-01T03:30:00Z', 'Asia/Kolkata'), '09:00');
    assert.equal(formatTimeInZone24h('2027-01-01T12:30:00Z', 'Asia/Kolkata'), '18:00');
    assert.equal(formatUtcClock('2027-01-01T03:30:00Z'), '03:30Z');
    assert.equal(computeUtcClockForLocalSlot('2027-01-02', '09:00', 'Asia/Kolkata'), '03:30Z');
    assert.equal(computeUtcClockForLocalSlot('2027-01-02', '18:00', 'Asia/Kolkata'), '12:30Z');
    assert.equal(addDaysToDateKey('2026-12-31', 1), '2027-01-01');
    assert.equal(formatDayShortLabel('2027-01-01', 'Asia/Kolkata', now), 'Today · 01 Jan');
    assert.equal(formatDayShortLabel('2027-01-02', 'Asia/Kolkata', now), 'Tomorrow · 02 Jan');

    const rows = buildBroadcastMatrixRows(
      [
        { id: 's1', instagramAccountId: 'a1', scheduledAt: '2027-01-01T03:30:00Z' },
        { id: 's2', instagramAccountId: 'a2', scheduledAt: '2027-01-02T12:30:00Z' },
        { id: 's3', instagramAccountId: 'a1', scheduledAt: '2026-12-31T12:30:00Z' },
      ],
      [
        { instagramAccountId: 'a1', slotTimes: ['09:00', '18:00'] },
        { instagramAccountId: 'a2', slotTimes: ['09:00', '18:00'] },
      ],
      ['a1', 'a2'],
      'Asia/Kolkata',
      now,
    );

    assert.equal(rows.length, 5);
    assert.equal(rows[0].dateKey, '2026-12-31');
    assert.equal(rows[0].isPastDate, true);
    assert.equal(rows[0].slotsByAccount.a1?.id, 's3');

    assert.equal(rows[1].dateKey, '2027-01-01');
    assert.equal(rows[1].time24h, '09:00');
    assert.equal(rows[1].utcLabel, '03:30Z');
    assert.equal(rows[1].slotsByAccount.a1?.id, 's1');
    assert.equal(rows[1].slotsByAccount.a2, undefined);

    assert.equal(rows[4].dateKey, '2027-01-02');
    assert.equal(rows[4].time24h, '18:00');
    assert.equal(rows[4].slotsByAccount.a2?.id, 's2');
  });

  it('computes UTC clock across non-IST timezones including DST and invalid inputs', () => {
    assert.equal(computeUtcClockForLocalSlot('2027-01-02', '09:00', 'Asia/Kolkata'), '03:30Z');
    assert.equal(computeUtcClockForLocalSlot('2027-01-02', '18:00', 'Asia/Calcutta'), '12:30Z');
    assert.equal(computeUtcClockForLocalSlot('2027-01-15', '09:00', 'America/New_York'), '14:00Z'); // EST (UTC-5)
    assert.equal(computeUtcClockForLocalSlot('2027-07-15', '09:00', 'America/New_York'), '13:00Z'); // EDT (UTC-4)
    assert.equal(computeUtcClockForLocalSlot('2027-03-14', '04:00', 'America/New_York'), '08:00Z'); // DST spring-forward day (EDT)
    assert.equal(computeUtcClockForLocalSlot('2027-03-14', '02:30', 'America/New_York'), '07:30Z'); // DST spring-forward gap shifts forward to 03:30 EDT (matches Java atZone)
    assert.equal(computeUtcClockForLocalSlot('2027-03-28', '02:30', 'Europe/Berlin'), '01:30Z'); // Positive-offset DST gap shifts forward to 03:30 CEST
    assert.equal(computeUtcClockForLocalSlot('2027-11-07', '09:00', 'America/New_York'), '14:00Z'); // DST fall-back day (EST)
    assert.equal(computeUtcClockForLocalSlot('2027-01-15', '09:00', 'UTC'), '09:00Z');
    assert.equal(computeUtcClockForLocalSlot('2027-01-15', '09:00', 'Invalid/Zone'), '');
    assert.equal(computeUtcClockForLocalSlot('2027-01-15', '09:00', ''), '');
    assert.equal(computeUtcClockForLocalSlot('2027-01-15', '25:00', 'America/New_York'), '');
    assert.equal(computeUtcClockForLocalSlot('2027-02-31', '09:00', 'UTC'), '');
    assert.equal(computeUtcClockForLocalSlot('not-a-date', '09:00', 'UTC'), '');
  });

  it('converts mixed-timezone placeholder slotTimes into true target timezone instants', () => {
    // 2027-01-15 06:00Z = 11:30 IST (Fri) / 01:00 EST (Fri)
    const winterNow = Date.parse('2027-01-15T06:00:00Z');

    // View in Asia/Kolkata: America/New_York 09:00 EST = 14:00Z = 19:30 IST (NOT raw 09:00 IST)
    const istRows = buildBroadcastMatrixRows(
      [{ id: 'ny-real', instagramAccountId: 'a-ny', scheduledAt: '2027-01-15T14:00:00Z' }],
      [
        { instagramAccountId: 'a-ist', timezone: 'Asia/Kolkata', slotTimes: ['09:00'] },
        { instagramAccountId: 'a-ny', timezone: 'America/New_York', slotTimes: ['09:00'] },
      ],
      ['a-ist', 'a-ny'],
      'Asia/Kolkata',
      winterNow,
    );

    assert.deepEqual(
      istRows.map((r) => `${r.dateKey} ${r.time24h} ${r.utcLabel}`),
      [
        '2027-01-15 09:00 03:30Z',
        '2027-01-15 19:30 14:00Z',
        '2027-01-16 09:00 03:30Z',
        '2027-01-16 19:30 14:00Z',
      ],
    );
    assert.equal(istRows[1].slotsByAccount['a-ny']?.id, 'ny-real');

    // View in America/New_York: Asia/Kolkata 09:00 IST rolls back to 22:30 EST on previous local day
    const nyRows = buildBroadcastMatrixRows(
      [],
      [
        { instagramAccountId: 'a-ist', timezone: 'Asia/Kolkata', slotTimes: ['09:00'] },
        { instagramAccountId: 'a-ny', timezone: 'America/New_York', slotTimes: ['09:00'] },
      ],
      ['a-ist', 'a-ny'],
      'America/New_York',
      winterNow,
    );

    assert.deepEqual(
      nyRows.map((r) => `${r.dateKey} ${r.time24h} ${r.utcLabel}`),
      [
        '2027-01-15 09:00 14:00Z',
        '2027-01-15 22:30 03:30Z',
        '2027-01-16 09:00 14:00Z',
        '2027-01-16 22:30 03:30Z',
      ],
    );

    // Summer EDT: America/New_York 09:00 EDT = 13:00Z = 18:30 IST
    const summerNow = Date.parse('2027-07-15T06:00:00Z');
    const summerIstRows = buildBroadcastMatrixRows(
      [],
      [
        { instagramAccountId: 'a-ist', timezone: 'Asia/Kolkata', slotTimes: ['09:00'] },
        { instagramAccountId: 'a-ny', timezone: 'America/New_York', slotTimes: ['09:00'] },
      ],
      ['a-ist', 'a-ny'],
      'Asia/Kolkata',
      summerNow,
    );

    assert.deepEqual(
      summerIstRows.map((r) => `${r.dateKey} ${r.time24h} ${r.utcLabel}`),
      [
        '2027-07-15 09:00 03:30Z',
        '2027-07-15 18:30 13:00Z',
        '2027-07-16 09:00 03:30Z',
        '2027-07-16 18:30 13:00Z',
      ],
    );

    // Invalid target or schedule timezone does not throw
    const invalidTzRows = buildBroadcastMatrixRows(
      [],
      [{ instagramAccountId: 'a-bad', timezone: 'Not/A_Zone', slotTimes: ['09:00'] }],
      ['a-bad'],
      'Also/Invalid',
      winterNow,
    );
    assert.equal(invalidTzRows.length, 2);
    assert.equal(invalidTzRows[0].time24h, '09:00');
  });

  it('guards skip/regenerate actions when linked job is APPROVED, PUBLISHING, or PUBLISHED', () => {
    for (const status of ['APPROVED', 'PUBLISHING', 'PUBLISHED']) {
      assert.equal(isSlotActionBlockedByJobStatus({ job: { status } }), true);
      assert.match(getSlotMutationBlockedReason({ job: { status } }, 'skip') ?? '', /in Queue/);
      assert.match(
        getSlotMutationBlockedReason({ job: { status } }, 'regenerate') ?? '',
        new RegExp(status),
      );
    }

    for (const status of ['COMPLETED', 'FAILED', 'PUBLISH_FAILED', null, undefined]) {
      assert.equal(isSlotActionBlockedByJobStatus({ job: { status } }), false);
      assert.equal(getSlotMutationBlockedReason({ job: { status } }, 'skip'), null);
    }
    assert.equal(isSlotActionBlockedByJobStatus({ job: null }), false);
  });

  it('assigns stable rotation editor IDs and strips them cleanly for API serialization', () => {
    let seq = 0;
    const editorEntries = toRotationEditorEntries(DEFAULT_ROTATION, () => `step-${++seq}`);
    assert.deepEqual(
      editorEntries.map((e) => e.id),
      ['step-1', 'step-2', 'step-3', 'step-4'],
    );

    const reordered = [editorEntries[1], editorEntries[0], editorEntries[2], editorEntries[3]];
    assert.equal(reordered[0].id, 'step-2');
    assert.equal(reordered[1].id, 'step-1');

    const serialized = stripRotationEditorIds(reordered);
    assert.equal('id' in serialized[0], false);
    assert.equal(serialized[0].deckFormat, DEFAULT_ROTATION[1].deckFormat);
  });

  it('updates only baseline enabled on quick toggle without clearing unsaved edits', () => {
    const baseline = {
      enabled: false,
      brandKitId: 'kit-1',
      timezone: 'Asia/Kolkata',
      slotTimesText: '09:00, 18:00',
      generateAtTime: '20:00',
      rotation: DEFAULT_ROTATION,
    };
    const editedDraft = {
      ...baseline,
      enabled: true,
      generateAtTime: '21:30',
      rotation: [{ pillar: 'Distributed Systems', tone: 'deep-dive', deckFormat: 'TUTORIAL' as const, slideCount: 7 }],
    };

    const nextBaseline = applyBaselineEnabledToggle(baseline, true);
    assert.equal(nextBaseline.enabled, true);
    assert.equal(nextBaseline.generateAtTime, '20:00');
    assert.equal(isScheduleDraftDirty(editedDraft, nextBaseline), true);

    const cleanDraftToggled = { ...baseline, enabled: true };
    assert.equal(isScheduleDraftDirty(cleanDraftToggled, nextBaseline), false);

    const cached = [
      { instagramAccountId: 'a1', enabled: false, generateAtTime: '20:00' },
      { instagramAccountId: 'a2', enabled: true, generateAtTime: '19:00' },
    ];
    const updated = applyEnabledToggleToScheduleList(cached, 'a1', true);
    assert.equal(updated[0].enabled, true);
    assert.equal(updated[0].generateAtTime, '20:00');
    assert.equal(updated[1].enabled, true);
  });

  it('identifies derived scheduled jobs and formats deck/account helpers', () => {
    assert.equal(isDerivedScheduledJob({ status: 'APPROVED', scheduledAt: '2027-01-02T03:30:00Z' }), true);
    assert.equal(isDerivedScheduledJob({ status: 'APPROVED', scheduledAt: null }), false);
    assert.equal(isDerivedScheduledJob({ status: 'COMPLETED', scheduledAt: '2027-01-02T03:30:00Z' }), false);

    assert.equal(formatShortDeckLabel('REPO_CARD_LEGACY'), 'REPO_CARD');
    assert.equal(formatShortDeckLabel('TUTORIAL'), 'TUTORIAL');
    assert.equal(getAccountHealthDotClass('ACTIVE'), 'aq-dot--green');
    assert.equal(getAccountHealthDotClass('EXPIRING_SOON'), 'aq-dot--amber');
    assert.equal(getAccountHealthDotClass('EXPIRED'), 'aq-dot--red');
  });
});
