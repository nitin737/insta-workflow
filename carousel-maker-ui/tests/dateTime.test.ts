import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  datetimeLocalToUtcIso,
  formatLocalDate,
  formatLocalDateTime,
  isoToDatetimeLocal,
  parseDateTimeInput,
  toIsoDateKey,
} from '../src/utils/dateTime.ts';

describe('dateTime canonical helpers', () => {
  it('round-trips browser-local datetime-local values through UTC ISO-8601', () => {
    const localInput = '2026-12-31T09:30';
    const utcIso = datetimeLocalToUtcIso(localInput);
    assert.ok(utcIso);
    assert.match(utcIso, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert.equal(isoToDatetimeLocal(utcIso), localInput);
  });

  it('normalizes explicit offset ISO strings to UTC Z instants', () => {
    assert.equal(
      datetimeLocalToUtcIso('2026-12-31T10:00:00+05:30'),
      '2026-12-31T04:30:00.000Z',
    );
    assert.equal(
      datetimeLocalToUtcIso('2026-12-31T10:00:00-04:00'),
      '2026-12-31T14:00:00.000Z',
    );
  });

  it('rejects malformed and nonexistent calendar dates', () => {
    for (const bad of ['2026-02-30T10:00', '2026-13-01T00:00', '2026-12-31 09:00', '2026-12-31']) {
      assert.throws(() => datetimeLocalToUtcIso(bad), `expected throw for ${bad}`);
      assert.equal(parseDateTimeInput(bad), null);
    }
    assert.equal(datetimeLocalToUtcIso('   '), null);
  });

  it('formats local date and datetime consistently with optional timezone label', () => {
    const sample = new Date(2026, 11, 31, 9, 5, 0, 0);
    const iso = sample.toISOString();
    assert.equal(toIsoDateKey(sample), '2026-12-31');
    assert.equal(formatLocalDate(iso), '2026-12-31');
    assert.equal(formatLocalDateTime(iso), '2026-12-31 09:05');
    assert.match(formatLocalDateTime(iso, { includeTimeZone: true }), /^2026-12-31 09:05 \S+$/);
  });
});
