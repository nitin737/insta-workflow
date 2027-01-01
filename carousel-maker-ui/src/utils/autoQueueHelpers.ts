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
