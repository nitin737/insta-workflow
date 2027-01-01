import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CURATED_IANA_TIMEZONES,
  MAX_SLOT_TIMES,
  addSlotTimeChip,
  buildAutoQueueRedirectTarget,
  buildAutoQueueSearchParams,
  formatApproveButtonLabel,
  formatBroadcastGridCornerLabel,
  formatCurrentTimeInZone,
  getSupportedTimeZones,
  getTimeZoneShortLabel,
  getUtcOffsetLabel,
  isSameTimeZone,
  isValidTimeZone,
  parseAutoQueueSearchParams,
  parseSlotTimesChips,
  removeSlotTimeChip,
  resolveSlotTimezone,
  serializeSlotTimesChips,
} from '../src/utils/autoQueueTimezoneHelpers.ts';

describe('timezone catalog and validation helpers', () => {
  it('returns deduplicated supported timezones containing the curated set', () => {
    const zones = getSupportedTimeZones();
    assert.ok(zones.length >= CURATED_IANA_TIMEZONES.length);
    assert.equal(new Set(zones).size, zones.length);
    assert.ok(zones.includes('Asia/Kolkata'));
    assert.ok(zones.includes('America/New_York'));
    assert.ok(zones.includes('UTC'));
  });

  it('validates IANA timezones and canonicalizes IST aliases', () => {
    assert.equal(isValidTimeZone('Asia/Kolkata'), true);
    assert.equal(isValidTimeZone('America/New_York'), true);
    assert.equal(isValidTimeZone('UTC'), true);
    assert.equal(isValidTimeZone('Not/A_Zone'), false);
    assert.equal(isValidTimeZone(''), false);

    assert.equal(isSameTimeZone('Asia/Kolkata', 'Asia/Calcutta'), true);
    assert.equal(isSameTimeZone('Asia/Kolkata', 'America/New_York'), false);
    assert.equal(isSameTimeZone('UTC', null), false);
  });

  it('resolves slot timezone from parent schedule with safe fallback', () => {
    const schedules = new Map([
      ['acc-ny', { timezone: 'America/New_York' }],
      ['acc-bad', { timezone: 'Invalid/Zone' }],
      ['acc-empty', { timezone: '  ' }],
    ]);

    assert.equal(resolveSlotTimezone({ instagramAccountId: 'acc-ny' }, schedules), 'America/New_York');
    assert.equal(resolveSlotTimezone({ instagramAccountId: 'acc-bad' }, schedules), 'Asia/Kolkata');
    assert.equal(resolveSlotTimezone({ instagramAccountId: 'acc-empty' }, schedules), 'Asia/Kolkata');
    assert.equal(
      resolveSlotTimezone({ instagramAccountId: 'acc-missing' }, schedules, 'UTC'),
      'UTC',
    );
    assert.equal(resolveSlotTimezone(null, schedules, 'UTC'), 'UTC');
  });
});

describe('timezone formatting helpers', () => {
  it('formats short labels dynamically without leaking IST for non-IST zones', () => {
    const winter = '2026-01-15T14:00:00.000Z';
    const summer = '2026-07-15T14:00:00.000Z';

    assert.equal(getTimeZoneShortLabel('Asia/Kolkata', winter), 'IST');
    assert.equal(getTimeZoneShortLabel('Asia/Calcutta', winter), 'IST');
    assert.equal(getTimeZoneShortLabel('UTC', winter), 'UTC');
    assert.equal(getTimeZoneShortLabel('America/New_York', winter), 'EST');
    assert.equal(getTimeZoneShortLabel('America/New_York', summer), 'EDT');
  });

  it('formats UTC offsets accurately across DST and half-hour offsets', () => {
    const winter = '2026-01-15T14:00:00.000Z';
    const summer = '2026-07-15T14:00:00.000Z';

    assert.equal(getUtcOffsetLabel('Asia/Kolkata', winter), 'UTC+05:30');
    assert.equal(getUtcOffsetLabel('UTC', winter), 'UTC+00:00');
    assert.equal(getUtcOffsetLabel('America/New_York', winter), 'UTC-05:00');
    assert.equal(getUtcOffsetLabel('America/New_York', summer), 'UTC-04:00');
    assert.equal(getUtcOffsetLabel('Invalid/Zone', winter), 'Invalid zone');
  });

  it('formats current time in zone and returns empty string for invalid zones', () => {
    const instant = '2026-01-15T14:00:00.000Z';
    assert.equal(formatCurrentTimeInZone('Asia/Kolkata', instant), '19:30 IST');
    assert.equal(formatCurrentTimeInZone('America/New_York', instant), '09:00 EST');
    assert.equal(formatCurrentTimeInZone('UTC', instant), '14:00 UTC');
    assert.equal(formatCurrentTimeInZone('Invalid/Zone', instant), '');
  });

  it('formats Approve button label using schedule timezone (never leaking IST)', () => {
    const winter = '2026-01-15T14:00:00.000Z';
    const summer = '2026-07-15T13:00:00.000Z';

    assert.equal(
      formatApproveButtonLabel(winter, 'America/New_York', 'Asia/Kolkata'),
      'Approve for 09:00 EST',
    );
    assert.equal(
      formatApproveButtonLabel(summer, 'America/New_York', 'Asia/Kolkata'),
      'Approve for 09:00 EDT',
    );
    assert.equal(
      formatApproveButtonLabel(winter, 'Asia/Kolkata', 'Asia/Kolkata'),
      'Approve for 19:30 IST',
    );
    assert.equal(formatApproveButtonLabel('invalid', 'America/New_York'), 'Approve');
    assert.equal(formatApproveButtonLabel(null, 'UTC'), 'Approve');
  });

  it('computes Broadcast Grid corner label for empty, single, matching, and differing schedules', () => {
    const winter = '2026-01-15T14:00:00.000Z';

    assert.equal(formatBroadcastGridCornerLabel([], winter), 'Night-before run');
    assert.equal(
      formatBroadcastGridCornerLabel([{ generateAtTime: '20:00', timezone: 'America/New_York' }], winter),
      '20:00 EST',
    );
    assert.equal(
      formatBroadcastGridCornerLabel(
        [
          { generateAtTime: '20:00', timezone: 'Asia/Kolkata' },
          { generateAtTime: '20:00', timezone: 'Asia/Calcutta' },
        ],
        winter,
      ),
      '20:00 IST',
    );
    assert.equal(
      formatBroadcastGridCornerLabel(
        [
          { generateAtTime: '20:00', timezone: 'Asia/Kolkata' },
          { generateAtTime: '21:30', timezone: 'Asia/Kolkata' },
        ],
        winter,
      ),
      'Per-account runs',
    );
    assert.equal(
      formatBroadcastGridCornerLabel(
        [
          { generateAtTime: '20:00', timezone: 'Asia/Kolkata' },
          { generateAtTime: '20:00', timezone: 'America/New_York' },
        ],
        winter,
      ),
      'Per-account runs',
    );
  });
});

describe('slot time chip helpers', () => {
  it('parses, deduplicates, sorts, and caps HH:mm slot time chips', () => {
    const parsed = parseSlotTimesChips('18:00, 09:00, bad, 09:00 12:30, 24:00');
    assert.deepEqual(parsed, ['09:00', '12:30', '18:00']);
    assert.equal(serializeSlotTimesChips(['18:00', '09:00', '09:00']), '09:00, 18:00');

    const capped = parseSlotTimesChips('01:00, 02:00, 03:00, 04:00, 05:00, 06:00, 07:00');
    assert.equal(capped.length, MAX_SLOT_TIMES);
    assert.equal(capped.includes('07:00'), false);
  });

  it('adds valid chips in sorted order, rejects duplicates/invalid/overflow, and removes chips', () => {
    const invalid = addSlotTimeChip(['09:00'], '9:00');
    assert.ok(invalid.error);
    assert.deepEqual(invalid.chips, ['09:00']);

    const duplicate = addSlotTimeChip(['09:00', '18:00'], '09:00');
    assert.ok(duplicate.error);
    assert.deepEqual(duplicate.chips, ['09:00', '18:00']);

    const added = addSlotTimeChip(['18:00', '09:00'], '12:00');
    assert.equal(added.error, undefined);
    assert.deepEqual(added.chips, ['09:00', '12:00', '18:00']);

    const full = ['06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];
    const seventh = addSlotTimeChip(full, '22:00', 6);
    assert.match(seventh.error ?? '', /Maximum 6/);
    assert.deepEqual(seventh.chips, full);

    assert.deepEqual(removeSlotTimeChip(added.chips, '12:00'), ['09:00', '18:00']);
  });
});

describe('URL search param and legacy redirect helpers', () => {
  it('parses valid URL state and falls back safely on invalid values', () => {
    const parsed = parseAutoQueueSearchParams(
      '?tab=schedule&layout=grid&account=acc-1&slot=slot-9&from=2026-01-01&to=2026-01-10',
    );
    assert.deepEqual(parsed, {
      tab: 'schedule',
      layout: 'grid',
      account: 'acc-1',
      slot: 'slot-9',
      from: '2026-01-01',
      to: '2026-01-10',
    });

    const fallback = parseAutoQueueSearchParams('?tab=bogus&layout=invalid&from=nope');
    assert.deepEqual(fallback, {
      tab: 'inbox',
      layout: 'desk',
      account: 'ALL',
      slot: null,
      from: null,
      to: null,
    });
  });

  it('builds updated search params while omitting default values', () => {
    const base = new URLSearchParams('tab=schedule&layout=grid&account=acc-1&slot=slot-1');
    const updated = buildAutoQueueSearchParams(base, {
      tab: 'inbox',
      layout: 'desk',
      account: 'ALL',
      slot: null,
      from: '2026-01-02',
      to: '2026-01-09',
    });
    assert.equal(updated.toString(), 'from=2026-01-02&to=2026-01-09');
  });

  it('builds legacy /auto?tab=auto-queue redirect target preserving extra params', () => {
    assert.equal(buildAutoQueueRedirectTarget('?tab=auto-queue'), '/auto-queue');
    assert.equal(
      buildAutoQueueRedirectTarget('?tab=auto-queue&layout=grid&account=acc-42'),
      '/auto-queue?layout=grid&account=acc-42',
    );
    assert.equal(
      buildAutoQueueRedirectTarget(new URLSearchParams('tab=auto-queue&slot=s-1')),
      '/auto-queue?slot=s-1',
    );
  });
});
