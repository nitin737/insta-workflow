/**
 * Canonical date/time helpers for `carousel-maker-ui`.
 *
 * Contract:
 * - Wire / persisted timestamps are ISO-8601 UTC instants (`...Z` or `±HH:mm`).
 * - Every HTML `<input type="datetime-local">` operates in the browser's local timezone:
 *   - Read:  UTC ISO-8601 -> local `YYYY-MM-DDTHH:mm` via `isoToDatetimeLocal`.
 *   - Write: local `YYYY-MM-DDTHH:mm[:ss]` (or offset ISO) -> UTC ISO-8601 `...Z` via `datetimeLocalToUtcIso`.
 * - Date-only keys (`from`/`to`, calendar buckets, export filenames) use `YYYY-MM-DD`.
 */

const pad2 = (value: number): string => String(value).padStart(2, '0');

const LOCAL_DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const LOCAL_DATETIME_WITH_FRAC_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?$/;
const OFFSET_ISO_DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export const getBrowserTimeZone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim().length > 0 ? tz.trim() : 'UTC';
  } catch {
    return 'UTC';
  }
};

export const getBrowserTimeZoneShortLabel = (date: Date = new Date()): string => {
  try {
    const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(date);
    const tzPart = parts.find((part) => part.type === 'timeZoneName')?.value;
    if (tzPart && tzPart.trim().length > 0) {
      return tzPart.trim();
    }
  } catch {
    // Fall through to IANA id
  }
  return getBrowserTimeZone();
};

export const toIsoDateKey = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

/**
 * Parses an ISO-8601 string (with offset/Z) or legacy local datetime string into a `Date`.
 * Returns `null` for blank, malformed, or nonexistent calendar dates.
 */
export const parseDateTimeInput = (raw: string | null | undefined): Date | null => {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();

  const localMatch = LOCAL_DATETIME_WITH_FRAC_RE.exec(trimmed);
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const day = Number(localMatch[3]);
    const hour = Number(localMatch[4]);
    const minute = Number(localMatch[5]);
    const second = localMatch[6] ? Number(localMatch[6]) : 0;

    if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
      return null;
    }
    const localDate = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      localDate.getFullYear() !== year ||
      localDate.getMonth() !== month - 1 ||
      localDate.getDate() !== day ||
      localDate.getHours() !== hour ||
      localDate.getMinutes() !== minute ||
      localDate.getSeconds() !== second
    ) {
      return null;
    }
    return localDate;
  }

  if (OFFSET_ISO_DATETIME_RE.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) {
      return new Date(ms);
    }
  }

  return null;
};

/**
 * Converts a UTC/offset ISO-8601 string (or legacy local datetime) to a
 * browser-local HTML `datetime-local` value (`YYYY-MM-DDTHH:mm`).
 */
export const isoToDatetimeLocal = (iso: string | null | undefined): string => {
  const date = parseDateTimeInput(iso);
  if (!date) return '';
  return `${toIsoDateKey(date)}T${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

/**
 * Validates an HTML `datetime-local` value (interpreted in browser-local time)
 * or an explicit-offset ISO-8601 string and returns a canonical UTC ISO-8601
 * string (`...Z`). Returns `null` for blank input.
 */
export const datetimeLocalToUtcIso = (
  raw: string,
  errorPrefix = 'Schedule time',
): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const localMatch = LOCAL_DATETIME_RE.exec(trimmed);
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const day = Number(localMatch[3]);
    const hour = Number(localMatch[4]);
    const minute = Number(localMatch[5]);
    const second = localMatch[6] ? Number(localMatch[6]) : 0;

    if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
      throw new Error(`${errorPrefix} contains an out-of-range date or time value.`);
    }

    const parsed = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      throw new Error(`${errorPrefix} refers to a calendar date that does not exist.`);
    }
    return parsed.toISOString();
  }

  if (OFFSET_ISO_DATETIME_RE.test(trimmed)) {
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) {
      return new Date(ms).toISOString();
    }
  }

  throw new Error(`${errorPrefix} must be a valid date and time (YYYY-MM-DDTHH:mm).`);
};

export interface FormatLocalDateTimeOptions {
  includeTimeZone?: boolean;
}

/**
 * Formats an ISO-8601 timestamp in the browser's local timezone as `YYYY-MM-DD HH:mm`
 * (optionally suffixed with the short local timezone label, e.g., `IST` or `UTC`).
 */
export const formatLocalDateTime = (
  iso: string | null | undefined,
  options: FormatLocalDateTimeOptions = {},
): string => {
  if (!iso || !iso.trim()) return '';
  const date = parseDateTimeInput(iso);
  if (!date) return iso.trim();
  const base = `${toIsoDateKey(date)} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  if (options.includeTimeZone) {
    return `${base} ${getBrowserTimeZoneShortLabel(date)}`;
  }
  return base;
};

/**
 * Formats an ISO-8601 timestamp as a browser-local date (`YYYY-MM-DD`).
 */
export const formatLocalDate = (iso: string | null | undefined): string => {
  if (!iso || !iso.trim()) return '';
  const date = parseDateTimeInput(iso);
  if (!date) return iso.trim().slice(0, 10);
  return toIsoDateKey(date);
};

/**
 * Formats an ISO-8601 timestamp as a compact human label in the browser's locale
 * (e.g., `Dec 31, 11:35 AM`).
 */
export const formatLocalDateTimeCompact = (iso: string): string => {
  const date = parseDateTimeInput(iso);
  if (!date) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
