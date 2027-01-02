import type { DeckFormat } from '../services/instaApi.ts';

export const DEFAULT_AUTO_QUEUE_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_AUTO_QUEUE_GENERATE_AT = '20:00';
export const DEFAULT_AUTO_QUEUE_SLOT_TIMES: readonly string[] = ['09:00', '18:00'];

export type AutoQueueSlotState = 'QUEUED' | 'SKIPPED' | 'ERROR';
export type AutoQueueTopicStatus = 'PENDING' | 'USED' | 'SKIPPED';
export type AutoQueueTopicSource = 'MANUAL' | 'GEMINI_INVENTED';

export interface RotationEntry {
  pillar: string;
  tone: string;
  deckFormat: DeckFormat;
  slideCount?: number | null;
}

export interface RotationEditorEntry extends RotationEntry {
  id: string;
}

let fallbackRotationIdCounter = 0;

export const createRotationEntryId = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  fallbackRotationIdCounter += 1;
  return `rot-${Date.now()}-${fallbackRotationIdCounter}`;
};

export const toRotationEditorEntries = (
  entries: readonly RotationEntry[],
  idGenerator: () => string = createRotationEntryId,
): RotationEditorEntry[] => entries.map((entry) => ({ ...entry, id: idGenerator() }));

export const stripRotationEditorIds = (
  entries: readonly RotationEditorEntry[],
): RotationEntry[] =>
  entries.map(({ pillar, tone, deckFormat, slideCount }) => ({
    pillar,
    tone,
    deckFormat,
    ...(slideCount !== undefined ? { slideCount } : {}),
  }));

export const BLOCKING_JOB_STATUSES_FOR_SLOT_MUTATION: readonly string[] = [
  'APPROVED',
  'PUBLISHING',
  'PUBLISHED',
];

export const isSlotActionBlockedByJobStatus = (slot: {
  job?: { status?: string | null } | null;
}): boolean => {
  const status = slot.job?.status;
  return typeof status === 'string' && BLOCKING_JOB_STATUSES_FOR_SLOT_MUTATION.includes(status);
};

export const getSlotMutationBlockedReason = (
  slot: { job?: { status?: string | null } | null },
  action: 'skip' | 'regenerate' = 'skip',
): string | null => {
  if (!isSlotActionBlockedByJobStatus(slot)) return null;
  const status = slot.job?.status;
  const verb = action === 'regenerate' ? 'regenerating' : 'skipping';
  return `Linked job is ${status}. Manage or cancel it in Queue before ${verb}.`;
};

export const formatShortDeckLabel = (fmt: DeckFormat): string =>
  fmt === 'REPO_CARD_LEGACY' ? 'REPO_CARD' : fmt;

export const getAccountHealthDotClass = (status: string): string => {
  if (status === 'ACTIVE') return 'aq-dot--green';
  if (status === 'EXPIRING_SOON') return 'aq-dot--amber';
  return 'aq-dot--red';
};

export const isDerivedScheduledJob = (
  job?: { status?: string | null; scheduledAt?: string | null } | null,
): boolean => job?.status === 'APPROVED' && Boolean(job.scheduledAt);

export const DERIVED_SCHEDULED_TOOLTIP =
  'Derived: raw status is APPROVED with scheduledAt set.';

export const applyBaselineEnabledToggle = (
  baseline: ScheduleDraftSnapshot,
  nextEnabled: boolean,
): ScheduleDraftSnapshot => ({
  ...baseline,
  enabled: nextEnabled,
});

export const applyEnabledToggleToScheduleList = <
  T extends { instagramAccountId: string; enabled: boolean },
>(
  schedules: readonly T[],
  instagramAccountId: string,
  enabled: boolean,
): T[] =>
  schedules.map((sched) =>
    sched.instagramAccountId === instagramAccountId ? { ...sched, enabled } : sched,
  );

export const DEFAULT_ROTATION: RotationEntry[] = [
  { pillar: 'Go Bites', tone: 'educational', deckFormat: 'REPO_CARD_LEGACY', slideCount: 5 },
  { pillar: 'Go Bites', tone: 'educational', deckFormat: 'TUTORIAL', slideCount: 6 },
  { pillar: 'Go Bites', tone: 'punchy', deckFormat: 'COMPARISON', slideCount: 6 },
  { pillar: 'System Design', tone: 'deep-dive', deckFormat: 'DIAGRAM_EXPLAINER', slideCount: 6 },
];

export const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isValidSlotTime = (value: string): boolean => HH_MM_PATTERN.test(value.trim());

export const parseSlotTimesInput = (raw: string): string[] => {
  const parts = raw
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  const unique = Array.from(new Set(parts));
  return unique.sort();
};

export const validateRotationEntries = (entries: readonly RotationEntry[]): string | null => {
  if (entries.length === 0) {
    return 'Add at least 1 rotation entry before saving.';
  }
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry.pillar || !entry.pillar.trim()) {
      return `Rotation entry #${i + 1} requires a pillar.`;
    }
    if (entry.deckFormat !== 'REPO_CARD_LEGACY') {
      const count = entry.slideCount ?? 6;
      if (!Number.isInteger(count) || count < 3 || count > 10) {
        return `Rotation entry #${i + 1} slide count must be between 3 and 10.`;
      }
    }
  }
  return null;
};

export const parseBulkTopicLines = (raw: string): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const cleaned = line.replace(/\s+/g, ' ').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }
  return result;
};

export const formatInstantInZone = (iso: string | null | undefined, timeZone: string): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString();
  }
};

export const isSlotOverdueForApproval = (
  slot: { scheduledAt: string; job?: { status?: string } | null },
  nowMs: number = Date.now(),
): boolean => {
  if (slot.job?.status !== 'COMPLETED') return false;
  const scheduledMs = new Date(slot.scheduledAt).getTime();
  if (Number.isNaN(scheduledMs)) return false;
  return scheduledMs <= nowMs;
};

export const getAutoQueueSlotBadgeTone = (
  slotState: AutoQueueSlotState,
  jobStatus?: string | null,
): 'success' | 'info' | 'warning' | 'danger' | 'neutral' => {
  if (slotState === 'ERROR' || jobStatus === 'FAILED' || jobStatus === 'PUBLISH_FAILED') {
    return 'danger';
  }
  if (slotState === 'SKIPPED') return 'neutral';
  if (jobStatus === 'PUBLISHED') return 'success';
  if (jobStatus === 'APPROVED' || jobStatus === 'PUBLISHING') return 'info';
  if (jobStatus === 'COMPLETED') return 'warning';
  return 'neutral';
};

export const ALL_AUTO_QUEUE_DECK_FORMATS: readonly DeckFormat[] = [
  'REPO_CARD_LEGACY',
  'TUTORIAL',
  'COMPARISON',
  'DIAGRAM_EXPLAINER',
  'LISTICLE',
];

export const isErrorAutoQueueSlot = (slot: {
  slotState: AutoQueueSlotState;
  job?: { status?: string | null } | null;
}): boolean =>
  slot.slotState === 'ERROR' ||
  slot.job?.status === 'FAILED' ||
  slot.job?.status === 'PUBLISH_FAILED';

export const isInFlightAutoQueueSlot = (slot: {
  job?: { status?: string | null } | null;
}): boolean =>
  slot.job?.status === 'PENDING' ||
  slot.job?.status === 'GENERATING' ||
  slot.job?.status === 'RENDERING';

export interface FormatStockCount {
  deckFormat: DeckFormat;
  count: number;
}

export const computePendingStockCounts = (
  topics: ReadonlyArray<{
    status: AutoQueueTopicStatus;
    deckFormat: DeckFormat;
    instagramAccountId?: string | null;
  }>,
  accountFilter: string = 'ALL',
  formats: readonly DeckFormat[] = ALL_AUTO_QUEUE_DECK_FORMATS,
): FormatStockCount[] => {
  const pending = topics.filter((topic) => {
    if (topic.status !== 'PENDING') return false;
    if (!accountFilter || accountFilter === 'ALL') return true;
    return !topic.instagramAccountId || topic.instagramAccountId === accountFilter;
  });
  return formats.map((deckFormat) => ({
    deckFormat,
    count: pending.filter((topic) => topic.deckFormat === deckFormat).length,
  }));
};

export const isIstTimeZone = (timeZone: string | null | undefined): boolean => {
  if (!timeZone) return false;
  const normalized = timeZone.trim();
  return normalized === 'Asia/Kolkata' || normalized === 'Asia/Calcutta';
};

export const getDateKeyInZone = (
  isoOrMs: string | number | Date,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string => {
  const date = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return y && m && d ? `${y}-${m}-${d}` : '';
  } catch {
    return date.toISOString().slice(0, 10);
  }
};

const dateKeyToDayNumber = (key: string): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000);
};

export const formatDayGroupLabel = (
  iso: string,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
  nowMs: number = Date.now(),
): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Scheduled';
  const shortDate = (() => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone,
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      }).format(date);
    } catch {
      return date.toISOString().slice(0, 10);
    }
  })();

  const slotDay = dateKeyToDayNumber(getDateKeyInZone(date, timeZone));
  const todayDay = dateKeyToDayNumber(getDateKeyInZone(nowMs, timeZone));
  if (slotDay === null || todayDay === null) return shortDate;

  const diff = slotDay - todayDay;
  if (diff === 0) return `Today · ${shortDate}`;
  if (diff === 1) return `Tomorrow · ${shortDate}`;
  if (diff === -1) return `Yesterday · ${shortDate}`;
  if (diff < -1) return `${Math.abs(diff)} Days Ago · ${shortDate}`;
  return shortDate;
};

export const formatClockInZone = (
  iso: string | null | undefined,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString();
  }
};

export const formatSlotLocalTimeIfDifferent = (
  iso: string | null | undefined,
  browserTimeZone: string,
  scheduleTimeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string | null => {
  if (!iso) return null;
  if (isIstTimeZone(browserTimeZone) && isIstTimeZone(scheduleTimeZone)) return null;
  if (browserTimeZone.trim() === scheduleTimeZone.trim()) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: browserTimeZone,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return null;
  }
};

export const formatCountdownSeconds = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return mins > 0 ? `${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
};

export type AutoQueueInboxLayout = 'desk' | 'grid';

export const AUTO_QUEUE_LAYOUT_STORAGE_KEY = 'carousel-maker-ui:auto-queue:layout';

export const getBroadcastGridTemplateColumns = (accountCount: number): string => {
  const safeCount = Math.max(1, Math.floor(accountCount));
  const accountColumn = safeCount === 1 ? 'minmax(260px, 360px)' : 'minmax(260px, 1fr)';
  return `136px repeat(${safeCount}, ${accountColumn})`;
};

export const parseAutoQueueInboxLayout = (raw: string | null | undefined): AutoQueueInboxLayout =>
  raw === 'grid' ? 'grid' : 'desk';

export const formatTimeInZone24h = (
  iso: string | null | undefined,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const h = parts.find((p) => p.type === 'hour')?.value ?? '';
    const m = parts.find((p) => p.type === 'minute')?.value ?? '';
    const hh = h === '24' ? '00' : h;
    return hh && m ? `${hh}:${m}` : '';
  } catch {
    return date.toISOString().slice(11, 16);
  }
};

export const formatUtcClock = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}Z`;
};

const isValidIanaTimeZone = (timeZone: string | null | undefined): boolean => {
  if (!timeZone || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timeZone.trim() });
    return true;
  } catch {
    return false;
  }
};

const getTimeZoneOffsetMs = (utcMs: number, timeZone: string): number | null => {
  try {
    const truncatedMs = Math.floor(utcMs / 1000) * 1000;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(truncatedMs));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const y = get('year');
    const m = get('month');
    const d = get('day');
    const rawH = get('hour');
    const min = get('minute');
    const sec = get('second');
    if (
      !Number.isFinite(y) ||
      !Number.isFinite(m) ||
      !Number.isFinite(d) ||
      !Number.isFinite(rawH) ||
      !Number.isFinite(min) ||
      !Number.isFinite(sec)
    ) {
      return null;
    }
    const h = rawH === 24 ? 0 : rawH;
    const localAsUtcMs = Date.UTC(y, m - 1, d, h, min, sec);
    return localAsUtcMs - truncatedMs;
  } catch {
    return null;
  }
};

const localSlotToUtcDate = (
  dateKey: string,
  time24h: string,
  timeZone: string,
): Date | null => {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!dateMatch || !isValidSlotTime(time24h)) return null;
  const tz = timeZone.trim();
  if (!isValidIanaTimeZone(tz)) return null;

  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const [hour, minute] = time24h.trim().split(':').map(Number);

  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const check = new Date(naiveUtcMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const offset1 = getTimeZoneOffsetMs(naiveUtcMs, tz);
  if (offset1 === null) return null;
  const guess1 = naiveUtcMs - offset1;
  const offset2 = getTimeZoneOffsetMs(guess1, tz);
  if (offset2 === null) return new Date(guess1);
  const candidate = naiveUtcMs - offset2;
  const offset3 = getTimeZoneOffsetMs(candidate, tz);
  if (offset3 === offset2) return new Date(candidate);
  // Spring-forward DST gap: shift forward into DST matching java.time.LocalDateTime.atZone
  return new Date(Math.max(guess1, candidate));
};

export const computeUtcClockForLocalSlot = (
  dateKey: string,
  time24h: string,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
): string => {
  const utcDate = localSlotToUtcDate(dateKey, time24h, timeZone);
  if (!utcDate) return '';
  return formatUtcClock(utcDate.toISOString());
};

export const addDaysToDateKey = (dateKey: string, deltaDays: number): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const ms =
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) + deltaDays * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
};

export const formatDayShortLabel = (
  dateKey: string,
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
  nowMs: number = Date.now(),
): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const midDayUtc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0),
  );
  const shortDate = (() => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'short',
      }).format(midDayUtc);
    } catch {
      return dateKey;
    }
  })();
  const weekday = (() => {
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'UTC',
        weekday: 'short',
      }).format(midDayUtc);
    } catch {
      return '';
    }
  })();

  const slotDay = dateKeyToDayNumber(dateKey);
  const todayDay = dateKeyToDayNumber(getDateKeyInZone(nowMs, timeZone));
  if (slotDay === null || todayDay === null) return shortDate;

  const diff = slotDay - todayDay;
  if (diff === 0) return `Today · ${shortDate}`;
  if (diff === 1) return `Tomorrow · ${shortDate}`;
  if (diff === -1) return `Yesterday · ${shortDate}`;
  if (diff < -1) return `${Math.abs(diff)}d ago · ${shortDate}`;
  return weekday ? `${weekday} · ${shortDate}` : shortDate;
};

export interface BroadcastMatrixSlotLike {
  id: string;
  instagramAccountId: string;
  scheduledAt: string;
}

export interface BroadcastMatrixScheduleLike {
  instagramAccountId: string;
  slotTimes: readonly string[];
  timezone?: string | null;
}

export interface BroadcastMatrixRow<TSlot extends BroadcastMatrixSlotLike> {
  key: string;
  dateKey: string;
  dayLabel: string;
  time24h: string;
  timeLabel: string;
  utcLabel: string;
  isPastDate: boolean;
  sampleIso: string | null;
  slotsByAccount: Record<string, TSlot>;
}

/**
 * Builds chronological Day × Slot-Time rows for Option B (Multi-Account Broadcast Grid),
 * merging actual slots with configured Today/Tomorrow slot times so missing slots
 * render as actionable "Unscheduled" cells.
 */
export const buildBroadcastMatrixRows = <TSlot extends BroadcastMatrixSlotLike>(
  slots: readonly TSlot[],
  schedules: readonly BroadcastMatrixScheduleLike[],
  visibleAccountIds: readonly string[],
  timeZone: string = DEFAULT_AUTO_QUEUE_TIMEZONE,
  nowMs: number = Date.now(),
): BroadcastMatrixRow<TSlot>[] => {
  const targetTz = isValidIanaTimeZone(timeZone) ? timeZone.trim() : DEFAULT_AUTO_QUEUE_TIMEZONE;
  const todayKey = getDateKeyInZone(nowMs, targetTz);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  const visibleMatrixDateKeys = new Set([todayKey, tomorrowKey].filter(Boolean));
  const visibleSet = new Set(visibleAccountIds);

  const rowMap = new Map<
    string,
    {
      dateKey: string;
      time24h: string;
      utcLabel: string;
      sampleIso: string | null;
      slotsByAccount: Record<string, TSlot>;
    }
  >();

  const ensureRow = (
    dateKey: string,
    time24h: string,
    sampleIso: string | null,
    utcClockOverride?: string,
  ) => {
    const key = `${dateKey}__${time24h}`;
    let existing = rowMap.get(key);
    if (!existing) {
      existing = {
        dateKey,
        time24h,
        utcLabel: sampleIso
          ? formatUtcClock(sampleIso)
          : utcClockOverride || computeUtcClockForLocalSlot(dateKey, time24h, targetTz),
        sampleIso,
        slotsByAccount: {},
      };
      rowMap.set(key, existing);
    } else if (!existing.sampleIso && sampleIso) {
      existing.sampleIso = sampleIso;
      existing.utcLabel = formatUtcClock(sampleIso);
    }
    return existing;
  };

  for (const slot of slots) {
    if (visibleSet.size > 0 && !visibleSet.has(slot.instagramAccountId)) continue;
    const dateKey = getDateKeyInZone(slot.scheduledAt, targetTz);
    const time24h = formatTimeInZone24h(slot.scheduledAt, targetTz);
    if (!dateKey || !time24h) continue;
    const row = ensureRow(dateKey, time24h, slot.scheduledAt);
    row.slotsByAccount[slot.instagramAccountId] = slot;
  }

  // Ensure configured slot times for Today & Tomorrow appear so empty cells can be generated.
  // Convert schedules from other timezones into true targetTz instants instead of copying raw HH:mm.
  const isSameAsTargetTz = (candidate: string): boolean => {
    const normalized = candidate.trim();
    if (isIstTimeZone(normalized) && isIstTimeZone(targetTz)) return true;
    return normalized === targetTz;
  };

  let addedPlaceholder = false;
  const candidateSchedDates =
    todayKey && tomorrowKey
      ? [
          addDaysToDateKey(todayKey, -1),
          todayKey,
          tomorrowKey,
          addDaysToDateKey(tomorrowKey, 1),
        ]
      : [];

  for (const sched of schedules) {
    if (visibleSet.size > 0 && !visibleSet.has(sched.instagramAccountId)) continue;
    const rawSchedTz = sched.timezone?.trim() || '';
    const schedTz = rawSchedTz && isValidIanaTimeZone(rawSchedTz) ? rawSchedTz : targetTz;
    const validTimes = Array.from(
      new Set(sched.slotTimes.map((raw) => raw.trim()).filter(isValidSlotTime)),
    );
    if (validTimes.length === 0) continue;

    if (isSameAsTargetTz(schedTz)) {
      for (const dateKey of visibleMatrixDateKeys) {
        for (const time24h of validTimes) {
          ensureRow(dateKey, time24h, null);
          addedPlaceholder = true;
        }
      }
      continue;
    }

    for (const schedDateKey of candidateSchedDates) {
      for (const rawTime of validTimes) {
        const utcDate = localSlotToUtcDate(schedDateKey, rawTime, schedTz);
        if (!utcDate) continue;
        const iso = utcDate.toISOString();
        const convertedDateKey = getDateKeyInZone(utcDate, targetTz);
        const convertedTime24h = formatTimeInZone24h(iso, targetTz);
        if (!convertedDateKey || !convertedTime24h) continue;
        if (!visibleMatrixDateKeys.has(convertedDateKey)) continue;
        ensureRow(convertedDateKey, convertedTime24h, null, formatUtcClock(iso));
        addedPlaceholder = true;
      }
    }
  }

  if (!addedPlaceholder && visibleAccountIds.length > 0 && rowMap.size > 0) {
    for (const dateKey of visibleMatrixDateKeys) {
      for (const t of DEFAULT_AUTO_QUEUE_SLOT_TIMES) {
        ensureRow(dateKey, t, null);
      }
    }
  }

  const zoneShort = isIstTimeZone(targetTz) ? 'IST' : targetTz;
  return Array.from(rowMap.entries())
    .sort(([, a], [, b]) => {
      if (a.dateKey !== b.dateKey) return a.dateKey.localeCompare(b.dateKey);
      return a.time24h.localeCompare(b.time24h);
    })
    .map(([key, row]) => ({
      key,
      dateKey: row.dateKey,
      dayLabel: formatDayShortLabel(row.dateKey, targetTz, nowMs),
      time24h: row.time24h,
      timeLabel: `${row.time24h} ${zoneShort}`,
      utcLabel: row.utcLabel,
      isPastDate: row.dateKey < todayKey,
      sampleIso: row.sampleIso,
      slotsByAccount: row.slotsByAccount,
    }));
};

export interface ScheduleDraftSnapshot {
  enabled: boolean;
  brandKitId: string;
  timezone: string;
  slotTimesText: string;
  generateAtTime: string;
  rotation: readonly RotationEntry[];
  autoCrossPostToThreads?: boolean;
  threadsAccountId?: string;
}

export const isScheduleDraftDirty = (
  draft: ScheduleDraftSnapshot,
  baseline: ScheduleDraftSnapshot,
): boolean => {
  if (draft.enabled !== baseline.enabled) return true;
  if (Boolean(draft.autoCrossPostToThreads) !== Boolean(baseline.autoCrossPostToThreads)) return true;
  const draftThreadsId = draft.autoCrossPostToThreads ? (draft.threadsAccountId ?? '').trim() : '';
  const baseThreadsId = baseline.autoCrossPostToThreads ? (baseline.threadsAccountId ?? '').trim() : '';
  if (draftThreadsId !== baseThreadsId) return true;
  if (draft.brandKitId.trim() !== baseline.brandKitId.trim()) return true;
  if (draft.timezone.trim() !== baseline.timezone.trim()) return true;
  if (draft.generateAtTime.trim() !== baseline.generateAtTime.trim()) return true;
  if (
    parseSlotTimesInput(draft.slotTimesText).join(',') !==
    parseSlotTimesInput(baseline.slotTimesText).join(',')
  ) {
    return true;
  }
  if (draft.rotation.length !== baseline.rotation.length) return true;
  for (let i = 0; i < draft.rotation.length; i++) {
    const a = draft.rotation[i];
    const b = baseline.rotation[i];
    const aSlides = a.deckFormat === 'REPO_CARD_LEGACY' ? 5 : (a.slideCount ?? 6);
    const bSlides = b.deckFormat === 'REPO_CARD_LEGACY' ? 5 : (b.slideCount ?? 6);
    if (
      a.pillar !== b.pillar ||
      a.tone !== b.tone ||
      a.deckFormat !== b.deckFormat ||
      aSlides !== bSlides
    ) {
      return true;
    }
  }
  return false;
};
