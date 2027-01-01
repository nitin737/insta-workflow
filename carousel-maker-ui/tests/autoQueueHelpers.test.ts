import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_ROTATION,
  formatInstantInZone,
  getAutoQueueSlotBadgeTone,
  isSlotOverdueForApproval,
  isValidSlotTime,
  parseBulkTopicLines,
  parseSlotTimesInput,
  validateRotationEntries,
} from '../src/utils/autoQueueHelpers.ts';

describe('autoQueueHelpers', () => {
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
});
