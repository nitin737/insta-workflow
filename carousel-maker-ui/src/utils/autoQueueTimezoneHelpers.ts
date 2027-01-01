import {
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  HH_MM_PATTERN,
  isIstTimeZone,
} from './autoQueueHelpers.ts';

export const MAX_SLOT_TIMES = 6;

export const CURATED_IANA_TIMEZONES: readonly string[] = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Amsterdam',
  'Europe/Madrid',
  'Europe/Stockholm',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Jakarta',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
];

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const toValidDate = (instant: string | number | Date = new Date()): Date | null => {
  const date = instant instanceof Date ? instant : new Date(instant);
  return Number.isNaN(date.getTime()) ? null : date;
};

const canonicalizeTimeZoneName = (zone: string): string => {
  const trimmed = zone.trim();
  if (isIstTimeZone(trimmed)) return 'Asia/Kolkata';
  return trimmed;
};

export const isSameTimeZone = (
  a: string | null | undefined,
  b: string | null | undefined,
): boolean => {
  if (!a || !b) return false;
  return canonicalizeTimeZoneName(a) === canonicalizeTimeZoneName(b);
};

export const isValidTimeZone = (zone: string | null | undefined): boolean => {
  if (!zone || !zone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone.trim() });
    return true;
  } catch {
    return false;
  }
};

export const getSupportedTimeZones = (): string[] => {
  const intlWithValues = Intl as typeof Intl & {
    supportedValuesOf?: (key: string) => string[];
  };
  const seen = new Set<string>();
  const result: string[] = [];

  const pushUnique = (zone: string) => {
    const trimmed = zone.trim();
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    result.push(trimmed);
  };

  for (const zone of CURATED_IANA_TIMEZONES) {
    pushUnique(zone);
  }

  try {
    if (typeof intlWithValues.supportedValuesOf === 'function') {
      const supported = intlWithValues.supportedValuesOf('timeZone');
      if (Array.isArray(supported)) {
        for (const zone of supported) {
          if (typeof zone === 'string') pushUnique(zone);
        }
      }
    }
  } catch {
    // Fallback cleanly to curated list
  }

  return result;
};

export interface SlotTimezoneLike {
  instagramAccountId: string;
}

export interface ScheduleTimezoneLike {
  timezone?: string | null;
}

export const resolveSlotTimezone = (
  slot: SlotTimezoneLike | null | undefined,
  scheduleByAccountId: ReadonlyMap<string, ScheduleTimezoneLike>,
  fallback: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string => {
  if (!slot) return fallback;
  const candidate = scheduleByAccountId.get(slot.instagramAccountId)?.timezone?.trim();
  if (candidate && isValidTimeZone(candidate)) {
    return candidate;
  }
  return fallback;
};

export const getTimeZoneShortLabel = (
  zone: string,
  instant: string | number | Date = new Date(),
): string => {
  const trimmed = zone.trim();
  if (!trimmed) return 'UTC';
  if (isIstTimeZone(trimmed)) return 'IST';
  if (trimmed === 'UTC' || trimmed === 'Etc/UTC') return 'UTC';

  const date = toValidDate(instant) ?? new Date();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: trimmed,
      timeZoneName: 'short',
    }).formatToParts(date);
    const value = parts.find((part) => part.type === 'timeZoneName')?.value?.trim();
    if (value) return value;
  } catch {
    // Fall through to raw trimmed zone
  }
  return trimmed;
};

const pad2 = (n: number): string => String(Math.abs(n)).padStart(2, '0');

export const getUtcOffsetLabel = (
  zone: string,
  instant: string | number | Date = new Date(),
): string => {
  const trimmed = zone.trim();
  if (!isValidTimeZone(trimmed)) return 'Invalid zone';
  const date = toValidDate(instant) ?? new Date();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: trimmed,
      timeZoneName: 'shortOffset',
    }).formatToParts(date);
    const raw = parts.find((part) => part.type === 'timeZoneName')?.value?.trim() ?? '';
    if (raw === 'GMT' || raw === 'UTC') return 'UTC+00:00';
    const match = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(raw);
    if (match) {
      const sign = match[1];
      const hours = pad2(Number(match[2]));
      const mins = pad2(Number(match[3] ?? '0'));
      return `UTC${sign}${hours}:${mins}`;
    }
  } catch {
    // Fall through to wall-clock difference calculation
  }

  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: trimmed,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    const h = get('hour') === 24 ? 0 : get('hour');
    const asUtcMs = Date.UTC(get('year'), get('month') - 1, get('day'), h, get('minute'), get('second'));
    const offsetMinutes = Math.round((asUtcMs - date.getTime()) / 60_000);
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absMins = Math.abs(offsetMinutes);
    return `UTC${sign}${pad2(Math.floor(absMins / 60))}:${pad2(absMins % 60)}`;
  } catch {
    return 'UTC+00:00';
  }
};

export const formatCurrentTimeInZone = (
  zone: string,
  now: string | number | Date = new Date(),
): string => {
  const trimmed = zone.trim();
  if (!isValidTimeZone(trimmed)) return '';
  const date = toValidDate(now);
  if (!date) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: trimmed,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const rawH = parts.find((p) => p.type === 'hour')?.value ?? '00';
    const h = rawH === '24' ? '00' : rawH;
    const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${h}:${m} ${getTimeZoneShortLabel(trimmed, date)}`;
  } catch {
    return '';
  }
};

export const formatApproveButtonLabel = (
  instant: string | null | undefined,
  scheduleZone: string,
  browserZone?: string,
): string => {
  if (!instant) return 'Approve';
  const date = toValidDate(instant);
  if (!date) return 'Approve';
  const zone = isValidTimeZone(scheduleZone) ? scheduleZone.trim() : DEFAULT_AUTO_QUEUE_TIMEZONE;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const rawH = parts.find((p) => p.type === 'hour')?.value ?? '';
    const h = rawH === '24' ? '00' : rawH;
    const m = parts.find((p) => p.type === 'minute')?.value ?? '';
    if (!h || !m) return 'Approve';
    const shortLabel = getTimeZoneShortLabel(zone, date);
    // Keep button copy compact; secondary browser-local clock is rendered alongside when browserZone differs.
    void browserZone;
    return `Approve for ${h}:${m} ${shortLabel}`;
  } catch {
    return 'Approve';
  }
};

export interface BroadcastCornerScheduleLike {
  generateAtTime?: string | null;
  timezone?: string | null;
}

export const formatBroadcastGridCornerLabel = (
  schedules: readonly BroadcastCornerScheduleLike[],
  instant: string | number | Date = new Date(),
): string => {
  if (schedules.length === 0) return 'Night-before run';

  const uniquePairs = new Map<string, { time: string; zone: string }>();
  for (const sched of schedules) {
    const time = sched.generateAtTime?.trim() ?? '';
    if (!time) continue;
    const rawZone = sched.timezone?.trim() ?? '';
    const zone = isValidTimeZone(rawZone) ? canonicalizeTimeZoneName(rawZone) : DEFAULT_AUTO_QUEUE_TIMEZONE;
    const key = `${time}__${zone}`;
    if (!uniquePairs.has(key)) {
      uniquePairs.set(key, { time, zone });
    }
  }

  if (uniquePairs.size === 0) return 'Night-before run';
  if (uniquePairs.size > 1) return 'Per-account runs';

  const only = uniquePairs.values().next().value;
  if (!only) return 'Night-before run';
  return `${only.time} ${getTimeZoneShortLabel(only.zone, instant)}`;
};

export const parseSlotTimesChips = (text: string): string[] => {
  const unique = new Set<string>();
  for (const token of text.split(/[,\s]+/)) {
    const trimmed = token.trim();
    if (HH_MM_PATTERN.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique).sort().slice(0, MAX_SLOT_TIMES);
};

export const serializeSlotTimesChips = (chips: readonly string[]): string => {
  const unique = new Set<string>();
  for (const chip of chips) {
    const trimmed = chip.trim();
    if (HH_MM_PATTERN.test(trimmed)) {
      unique.add(trimmed);
    }
  }
  return Array.from(unique).sort().join(', ');
};

export interface AddSlotTimeChipResult {
  chips: string[];
  error?: string;
}

export const addSlotTimeChip = (
  chips: readonly string[],
  value: string,
  max: number = MAX_SLOT_TIMES,
): AddSlotTimeChipResult => {
  const trimmed = value.trim();
  if (!HH_MM_PATTERN.test(trimmed)) {
    return {
      chips: [...chips],
      error: 'Enter a valid time in HH:mm format (00:00–23:59).',
    };
  }
  if (chips.includes(trimmed)) {
    return {
      chips: [...chips],
      error: `Slot time ${trimmed} is already added.`,
    };
  }
  if (chips.length >= max) {
    return {
      chips: [...chips],
      error: `Maximum ${max} publish slots per day.`,
    };
  }
  return {
    chips: [...chips, trimmed].sort(),
  };
};

export const removeSlotTimeChip = (chips: readonly string[], value: string): string[] => {
  const target = value.trim();
  return chips.filter((chip) => chip !== target);
};

export const AUTO_QUEUE_URL_SUB_TABS = ['inbox', 'backlog', 'schedule'] as const;
export type AutoQueueUrlSubTab = (typeof AUTO_QUEUE_URL_SUB_TABS)[number];
export type AutoQueueUrlLayout = 'desk' | 'grid';

export interface AutoQueueUrlState {
  tab: AutoQueueUrlSubTab;
  layout: AutoQueueUrlLayout;
  account: string;
  slot: string | null;
  from: string | null;
  to: string | null;
}

export interface AutoQueueUrlPatch {
  tab?: AutoQueueUrlSubTab | null;
  layout?: AutoQueueUrlLayout | null;
  account?: string | null;
  slot?: string | null;
  from?: string | null;
  to?: string | null;
}

const toSearchParams = (input: URLSearchParams | string): URLSearchParams => {
  if (input instanceof URLSearchParams) {
    return new URLSearchParams(input.toString());
  }
  const normalized = input.startsWith('?') ? input.slice(1) : input;
  return new URLSearchParams(normalized);
};

export const parseAutoQueueSearchParams = (
  searchParams: URLSearchParams | string,
): AutoQueueUrlState => {
  const params = toSearchParams(searchParams);
  const rawTab = params.get('tab')?.trim().toLowerCase();
  const tab: AutoQueueUrlSubTab =
    rawTab === 'backlog' || rawTab === 'schedule' ? rawTab : 'inbox';

  const rawLayout = params.get('layout')?.trim().toLowerCase();
  const layout: AutoQueueUrlLayout = rawLayout === 'grid' ? 'grid' : 'desk';

  const rawAccount = params.get('account')?.trim();
  const account = rawAccount && rawAccount.length > 0 ? rawAccount : 'ALL';

  const rawSlot = params.get('slot')?.trim();
  const slot = rawSlot && rawSlot.length > 0 ? rawSlot : null;

  const rawFrom = params.get('from')?.trim() ?? '';
  const from = DATE_KEY_PATTERN.test(rawFrom) ? rawFrom : null;

  const rawTo = params.get('to')?.trim() ?? '';
  const to = DATE_KEY_PATTERN.test(rawTo) ? rawTo : null;

  return { tab, layout, account, slot, from, to };
};

export const buildAutoQueueSearchParams = (
  current: URLSearchParams | string,
  patch: AutoQueueUrlPatch,
): URLSearchParams => {
  const next = toSearchParams(current);

  if (patch.tab !== undefined) {
    if (!patch.tab || patch.tab === 'inbox') {
      next.delete('tab');
    } else {
      next.set('tab', patch.tab);
    }
  }

  if (patch.layout !== undefined) {
    if (!patch.layout || patch.layout === 'desk') {
      next.delete('layout');
    } else {
      next.set('layout', patch.layout);
    }
  }

  if (patch.account !== undefined) {
    const clean = patch.account?.trim() ?? '';
    if (!clean || clean === 'ALL') {
      next.delete('account');
    } else {
      next.set('account', clean);
    }
  }

  if (patch.slot !== undefined) {
    const clean = patch.slot?.trim() ?? '';
    if (!clean) {
      next.delete('slot');
    } else {
      next.set('slot', clean);
    }
  }

  if (patch.from !== undefined) {
    const clean = patch.from?.trim() ?? '';
    if (!DATE_KEY_PATTERN.test(clean)) {
      next.delete('from');
    } else {
      next.set('from', clean);
    }
  }

  if (patch.to !== undefined) {
    const clean = patch.to?.trim() ?? '';
    if (!DATE_KEY_PATTERN.test(clean)) {
      next.delete('to');
    } else {
      next.set('to', clean);
    }
  }

  return next;
};

export const buildAutoQueueRedirectTarget = (search: URLSearchParams | string): string => {
  const params = toSearchParams(search);
  if (params.get('tab')?.trim().toLowerCase() === 'auto-queue') {
    params.delete('tab');
  }
  const qs = params.toString();
  return qs ? `/auto-queue?${qs}` : '/auto-queue';
};
