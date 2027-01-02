import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ActionIcon, Badge, Button, NativeSelect, Select, Switch, TextInput } from '@mantine/core';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AUTO_QUEUE_TONE_CHOICES } from '../../hooks/useAutoQueueController';
import type { AutoQueueSchedule } from '../../services/autoQueueApi';
import { DECK_FORMATS, type DeckFormat, type InstagramAccount } from '../../services/instaApi';
import type { ThreadsAccount } from '../../services/threadsApi';
import type { BrandKit } from '../../utils/brandKitStore';
import {
  formatInstantInZone,
  getAccountHealthDotClass,
  type RotationEditorEntry,
} from '../../utils/autoQueueHelpers';
import {
  MAX_SLOT_TIMES,
  addSlotTimeChip,
  formatCurrentTimeInZone,
  getSupportedTimeZones,
  getTimeZoneShortLabel,
  getUtcOffsetLabel,
  isValidTimeZone,
  parseSlotTimesChips,
  removeSlotTimeChip,
  serializeSlotTimesChips,
} from '../../utils/autoQueueTimezoneHelpers';
import '../../styles/auto-queue-v2-tz.css';

export interface ScheduleEditorTabProps {
  accounts: readonly InstagramAccount[];
  accountById: ReadonlyMap<string, InstagramAccount>;
  scheduleByAccountId: ReadonlyMap<string, AutoQueueSchedule>;
  selectedAccountId: string;
  onSelectAccount: (accountId: string) => void;
  activeSchedule: AutoQueueSchedule | null;
  compatibleBrandKits: readonly BrandKit[];
  enabled: boolean;
  onQuickToggleEnabled: (next: boolean) => void;
  brandKitId: string;
  onChangeBrandKitId: (id: string) => void;
  timezone: string;
  onChangeTimezone: (tz: string) => void;
  slotTimesText: string;
  onChangeSlotTimesText: (text: string) => void;
  generateAtTime: string;
  onChangeGenerateAtTime: (time: string) => void;
  rotation: readonly RotationEditorEntry[];
  onAddRotationStep: () => void;
  onUpdateRotation: (index: number, patch: Partial<Omit<RotationEditorEntry, 'id'>>) => void;
  onMoveRotation: (index: number, delta: number) => void;
  onRemoveRotation: (index: number) => void;
  schedDirty: boolean;
  isSavingSchedule: boolean;
  isTriggering: boolean;
  onSaveSchedule: (e: FormEvent) => void;
  onTriggerTomorrow: () => void;
  onOpenAccountsModal: () => void;
  recommendedPillar?: string | null;
  onApplyRecommendedPillar?: (pillar: string) => void;
  threadsAccounts?: readonly ThreadsAccount[];
  autoCrossPostToThreads?: boolean;
  onChangeAutoCrossPostToThreads?: (next: boolean) => void;
  threadsAccountId?: string;
  onChangeThreadsAccountId?: (id: string) => void;
}

const SLIDE_COUNT_MIN = 3;
const SLIDE_COUNT_MAX = 10;

const clampSlideCount = (raw: string, fallback: number): number => {
  const safeFallback = Math.min(SLIDE_COUNT_MAX, Math.max(SLIDE_COUNT_MIN, fallback));
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return safeFallback;
  return Math.min(SLIDE_COUNT_MAX, Math.max(SLIDE_COUNT_MIN, parsed));
};

const isValidSlideCountDraft = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  const parsed = Number.parseInt(trimmed, 10);
  return parsed >= SLIDE_COUNT_MIN && parsed <= SLIDE_COUNT_MAX;
};

export default function ScheduleEditorTab({
  accounts,
  accountById,
  scheduleByAccountId,
  selectedAccountId,
  onSelectAccount,
  activeSchedule,
  compatibleBrandKits,
  enabled,
  onQuickToggleEnabled,
  brandKitId,
  onChangeBrandKitId,
  timezone,
  onChangeTimezone,
  slotTimesText,
  onChangeSlotTimesText,
  generateAtTime,
  onChangeGenerateAtTime,
  rotation,
  onAddRotationStep,
  onUpdateRotation,
  onMoveRotation,
  onRemoveRotation,
  schedDirty,
  isSavingSchedule,
  isTriggering,
  onSaveSchedule,
  onTriggerTomorrow,
  onOpenAccountsModal,
  recommendedPillar,
  onApplyRecommendedPillar,
  threadsAccounts = [],
  autoCrossPostToThreads = false,
  onChangeAutoCrossPostToThreads,
  threadsAccountId = '',
  onChangeThreadsAccountId,
}: ScheduleEditorTabProps) {
  const [pendingTime, setPendingTime] = useState('');
  const [chipError, setChipError] = useState<string | null>(null);
  const [slideCountDrafts, setSlideCountDrafts] = useState<Record<string, string>>({});
  const [slideCountError, setSlideCountError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setPendingTime('');
    setChipError(null);
    setSlideCountDrafts({});
    setSlideCountError(null);
  }, [selectedAccountId]);

  const clearSlideCountDraft = (entryId: string) => {
    setSlideCountDrafts((prev) => {
      if (!(entryId in prev)) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
  };

  const handleScheduleFormSubmit = (e: FormEvent) => {
    for (let i = 0; i < rotation.length; i++) {
      const entry = rotation[i];
      if (entry.deckFormat === 'REPO_CARD_LEGACY') continue;
      const draft = slideCountDrafts[entry.id];
      if (draft !== undefined) {
        if (!isValidSlideCountDraft(draft)) {
          e.preventDefault();
          setSlideCountError(
            `Rotation step #${i + 1} slide count must be between ${SLIDE_COUNT_MIN} and ${SLIDE_COUNT_MAX}.`,
          );
          return;
        }
      } else {
        const count = entry.slideCount ?? 6;
        if (!Number.isInteger(count) || count < SLIDE_COUNT_MIN || count > SLIDE_COUNT_MAX) {
          e.preventDefault();
          setSlideCountError(
            `Rotation step #${i + 1} slide count must be between ${SLIDE_COUNT_MIN} and ${SLIDE_COUNT_MAX}.`,
          );
          return;
        }
      }
    }
    setSlideCountError(null);
    setSlideCountDrafts({});
    onSaveSchedule(e);
  };

  const allTimeZones = useMemo(() => getSupportedTimeZones(), []);

  const timeZoneOptions = useMemo(() => {
    const trimmedCurrent = timezone.trim();
    if (trimmedCurrent && !allTimeZones.includes(trimmedCurrent)) {
      return [trimmedCurrent, ...allTimeZones];
    }
    return allTimeZones;
  }, [allTimeZones, timezone]);

  const slotTimeChips = useMemo(() => parseSlotTimesChips(slotTimesText), [slotTimesText]);

  const trimmedZone = timezone.trim();
  const zoneValid = isValidTimeZone(trimmedZone);
  const currentTimePreview = zoneValid ? formatCurrentTimeInZone(trimmedZone, nowTick) : '';
  const utcOffsetPreview = zoneValid ? getUtcOffsetLabel(trimmedZone, nowTick) : '';

  const handleAddSlotTime = () => {
    const result = addSlotTimeChip(slotTimeChips, pendingTime, MAX_SLOT_TIMES);
    if (result.error) {
      setChipError(result.error);
      return;
    }
    setChipError(null);
    setPendingTime('');
    onChangeSlotTimesText(serializeSlotTimesChips(result.chips));
  };

  const handleRemoveSlotTime = (value: string) => {
    setChipError(null);
    const next = removeSlotTimeChip(slotTimeChips, value);
    onChangeSlotTimesText(serializeSlotTimesChips(next));
  };

  const trimmedRecommendedPillar = recommendedPillar?.trim() ?? '';

  if (accounts.length === 0) {
    return (
      <div className="aq-empty-box">
        <Badge size="xs" variant="light" color="yellow">STEP 1 OF 2</Badge>
        <h3>Connect an Instagram account first</h3>
        <p className="aq-muted aq-empty-desc">
          Connect an account to configure a daily publishing schedule and rotation.
        </p>
        <Button size="sm" onClick={onOpenAccountsModal}>
          Manage Accounts
        </Button>
      </div>
    );
  }

  return (
    <>
      <div className="aq-acct-strip" aria-label="Account Schedules">
        {accounts.map((acc) => {
          const sched = scheduleByAccountId.get(acc.id);
          const isActive = acc.id === selectedAccountId;
          const zoneBadge = sched ? getTimeZoneShortLabel(sched.timezone, nowTick) : '';
          return (
            <button
              key={acc.id}
              type="button"
              className={`aq-acct-pill${isActive ? ' active' : ''}`}
              onClick={() => onSelectAccount(acc.id)}
            >
              <span className={`aq-dot ${getAccountHealthDotClass(acc.status)}`} />
              <span>{acc.handle}</span>
              <Badge
                size="xs"
                variant="light"
                color={sched?.enabled ? 'teal' : 'gray'}
              >
                {sched?.enabled ? `ON · ${sched.generateAtTime} ${zoneBadge}` : 'PAUSED'}
              </Badge>
            </button>
          );
        })}
      </div>

      <section className="aq-card" aria-label="Per-Account Daily Schedule">
        <div className="aq-card-header">
          <div className="aq-review-head-row">
            <h2 className="aq-card-title">
              <CalendarClock size={16} aria-hidden="true" />
              {accountById.get(selectedAccountId)?.handle || 'Account'} Schedule
            </h2>
            {schedDirty && <Badge size="xs" variant="light" color="yellow">● Unsaved changes</Badge>}
          </div>
          <Button size="xs" variant="default" onClick={onOpenAccountsModal}>
            Manage Accounts
          </Button>
        </div>

        <form onSubmit={handleScheduleFormSubmit} className="aq-form-stack" noValidate>
          <div className="aq-toggle-row">
            <div>
              <div className="aq-toggle-title">Planner Enabled</div>
              <p className="aq-muted">
                Generates tomorrow&apos;s slots at night; posts wait for your approval.
              </p>
            </div>
            <Switch
              aria-label="Enable Planner for selected account"
              data-testid="aq-toggle-enabled"
              checked={enabled}
              onChange={(e) => onQuickToggleEnabled(e.currentTarget.checked)}
            />
          </div>

          {onChangeAutoCrossPostToThreads && (
            <div className="aq-toggle-row">
              <div>
                <div className="aq-toggle-title">Also cross-post to Threads</div>
                <p className="aq-muted">
                  Marks generated Instagram carousels for Threads cross-posting; nothing publishes
                  until you approve each slot.
                </p>
              </div>
              <Switch
                aria-label="Also cross-post generated slots to Threads"
                data-testid="aq-toggle-crosspost-threads"
                checked={autoCrossPostToThreads}
                onChange={(e) => onChangeAutoCrossPostToThreads(e.currentTarget.checked)}
              />
            </div>
          )}

          {onChangeAutoCrossPostToThreads && autoCrossPostToThreads && (
            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-threads-account-select">
                Threads Account Override (Optional)
              </label>
              <NativeSelect
                id="aq-threads-account-select"
                size="xs"
                value={threadsAccountId}
                onChange={(e) => onChangeThreadsAccountId?.(e.currentTarget.value)}
                data-testid="aq-threads-account-select"
              >
                <option value="">Use Brand Kit / global default</option>
                {threadsAccountId &&
                  !threadsAccounts.some((acc) => acc.id === threadsAccountId) && (
                    <option value={threadsAccountId}>
                      Unavailable account ({threadsAccountId})
                    </option>
                  )}
                {threadsAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.handle} ({acc.status.replace('_', ' ')})
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}

          <div className="aq-form-grid">
            <div className="aq-field">
              <div className="aq-tz-control">
                <Select
                  id="aq-timezone-input"
                  label="Timezone"
                  size="xs"
                  searchable
                  allowDeselect={false}
                  nothingFoundMessage="No matching IANA zone"
                  value={trimmedZone}
                  data={timeZoneOptions}
                  onChange={(val) => {
                    if (val) onChangeTimezone(val);
                  }}
                  data-testid="aq-timezone-select"
                />
                {zoneValid ? (
                  <div className="aq-tz-preview" data-testid="aq-tz-preview">
                    <span>Current time in zone:</span>
                    <span className="aq-tz-preview-value">{currentTimePreview}</span>
                    <span className="aq-tz-preview-offset">({utcOffsetPreview})</span>
                  </div>
                ) : (
                  <div className="aq-tz-preview aq-tz-preview--invalid" role="status">
                    Select a valid IANA timezone.
                  </div>
                )}
              </div>
            </div>
            <div className="aq-field">
              <TextInput
                id="aq-generate-at-input"
                label="Generate Night Before"
                size="xs"
                styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                value={generateAtTime}
                onChange={(e) => onChangeGenerateAtTime(e.currentTarget.value)}
                placeholder="20:00"
              />
            </div>
            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-slot-times-input">
                Publish Slots (HH:mm){' '}
                <span className="aq-time-chip-count">
                  ({slotTimeChips.length}/{MAX_SLOT_TIMES})
                </span>
              </label>
              <div className="aq-time-chips-control" data-testid="aq-slot-times-chips">
                <div className="aq-time-chips-list" aria-label="Configured publish slot times">
                  {slotTimeChips.length === 0 ? (
                    <span className="aq-muted">No publish slots added yet.</span>
                  ) : (
                    slotTimeChips.map((chip) => (
                      <span key={chip} className="aq-time-chip" data-testid={`aq-time-chip-${chip}`}>
                        <span>{chip}</span>
                        <button
                          type="button"
                          className="aq-time-chip-remove"
                          aria-label={`Remove slot time ${chip}`}
                          onClick={() => handleRemoveSlotTime(chip)}
                        >
                          <X size={12} aria-hidden="true" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
                <div className="aq-time-chip-adder">
                  <TextInput
                    id="aq-slot-times-input"
                    type="time"
                    size="xs"
                    className="aq-time-chip-input"
                    styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                    value={pendingTime}
                    onChange={(e) => {
                      setPendingTime(e.target.value);
                      if (chipError) setChipError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSlotTime();
                      }
                    }}
                    aria-label="New publish slot time"
                  />
                  <Button
                    size="xs"
                    variant="default"
                    onClick={handleAddSlotTime}
                    data-testid="aq-btn-add-slot-time"
                    leftSection={<Plus size={12} aria-hidden="true" />}
                  >
                    Add
                  </Button>
                </div>
                {chipError && (
                  <p className="aq-time-chip-error" role="alert" data-testid="aq-slot-time-error">
                    {chipError}
                  </p>
                )}
              </div>
            </div>
            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-brand-kit-select">
                Brand Kit (Optional)
              </label>
              <NativeSelect
                id="aq-brand-kit-select"
                size="xs"
                value={brandKitId}
                onChange={(e) => onChangeBrandKitId(e.target.value)}
              >
                <option value="">Default Built-In Theme</option>
                {compatibleBrandKits.map((kit) => (
                  <option key={kit.id} value={kit.id}>
                    {kit.name} ({kit.handle})
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <div className="aq-field">
            <div className="aq-card-header">
              <span className="aq-label">
                Fixed Mixed Rotation ({rotation.length}
                {activeSchedule
                  ? ` · Cursor → Step #${activeSchedule.rotationCursor + 1}`
                  : ''}
                )
              </span>
              <div className="aq-rotation-header-actions">
                {trimmedRecommendedPillar && (
                  <button
                    type="button"
                    className="aq-insights-pick-chip"
                    disabled={!onApplyRecommendedPillar}
                    onClick={() => onApplyRecommendedPillar?.(trimmedRecommendedPillar)}
                    data-testid="aq-insights-pick-chip"
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    Insights pick: {trimmedRecommendedPillar}
                  </button>
                )}
                <Button
                  size="xs"
                  variant="default"
                  onClick={onAddRotationStep}
                  leftSection={<Plus size={12} aria-hidden="true" />}
                >
                  Add Step
                </Button>
              </div>
            </div>

            <div className="aq-rotation-list">
              {rotation.map((entry, idx) => {
                const isCursor = activeSchedule?.rotationCursor === idx;
                return (
                  <div key={entry.id} className="aq-rotation-row">
                    <span
                      className={`aq-mono aq-rot-idx${isCursor ? ' is-cursor' : ''}`}
                      title={isCursor ? 'Next rotation step' : `Step #${idx + 1}`}
                    >
                      {isCursor ? '▶' : `#${idx + 1}`}
                    </span>
                    <TextInput
                      size="xs"
                      aria-label={`Rotation step ${idx + 1} pillar`}
                      value={entry.pillar}
                      onChange={(e) => onUpdateRotation(idx, { pillar: e.target.value })}
                      placeholder="Pillar"
                    />
                    <NativeSelect
                      size="xs"
                      aria-label={`Rotation step ${idx + 1} tone`}
                      value={entry.tone}
                      onChange={(e) => onUpdateRotation(idx, { tone: e.target.value })}
                    >
                      {AUTO_QUEUE_TONE_CHOICES.map((tone) => (
                        <option key={tone} value={tone}>
                          {tone}
                        </option>
                      ))}
                    </NativeSelect>
                    <NativeSelect
                      size="xs"
                      aria-label={`Rotation step ${idx + 1} deck format`}
                      value={entry.deckFormat}
                      onChange={(e) => {
                        const nextFormat = e.target.value as DeckFormat;
                        clearSlideCountDraft(entry.id);
                        setSlideCountError(null);
                        onUpdateRotation(idx, {
                          deckFormat: nextFormat,
                          slideCount:
                            nextFormat === 'REPO_CARD_LEGACY' ? 5 : (entry.slideCount ?? 6),
                        });
                      }}
                    >
                      {DECK_FORMATS.map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      ))}
                    </NativeSelect>
                    <TextInput
                      type="number"
                      size="xs"
                      min={SLIDE_COUNT_MIN}
                      max={SLIDE_COUNT_MAX}
                      styles={{ input: { fontFamily: 'var(--mantine-font-family-monospace)' } }}
                      aria-label={`Rotation step ${idx + 1} slide count`}
                      disabled={entry.deckFormat === 'REPO_CARD_LEGACY'}
                      value={
                        entry.deckFormat === 'REPO_CARD_LEGACY'
                          ? '5'
                          : (slideCountDrafts[entry.id] ?? String(entry.slideCount ?? 6))
                      }
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSlideCountDrafts((prev) => ({ ...prev, [entry.id]: raw }));
                        if (isValidSlideCountDraft(raw)) {
                          const parsed = Number.parseInt(raw.trim(), 10);
                          onUpdateRotation(idx, { slideCount: parsed });
                          setSlideCountError(null);
                        }
                      }}
                      onBlur={() => {
                        if (!(entry.id in slideCountDrafts)) return;
                        const clamped = clampSlideCount(
                          slideCountDrafts[entry.id],
                          entry.slideCount ?? 6,
                        );
                        onUpdateRotation(idx, { slideCount: clamped });
                        clearSlideCountDraft(entry.id);
                        setSlideCountError(null);
                      }}
                    />
                    <div className="aq-rotation-actions">
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        onClick={() => {
                          setSlideCountError(null);
                          onMoveRotation(idx, -1);
                        }}
                        disabled={idx === 0}
                        aria-label={`Move step ${idx + 1} up`}
                      >
                        <ArrowUp size={12} aria-hidden="true" />
                      </ActionIcon>
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        onClick={() => {
                          setSlideCountError(null);
                          onMoveRotation(idx, 1);
                        }}
                        disabled={idx === rotation.length - 1}
                        aria-label={`Move step ${idx + 1} down`}
                      >
                        <ArrowDown size={12} aria-hidden="true" />
                      </ActionIcon>
                      <ActionIcon
                        size="sm"
                        variant="subtle"
                        onClick={() => {
                          clearSlideCountDraft(entry.id);
                          setSlideCountError(null);
                          onRemoveRotation(idx);
                        }}
                        disabled={rotation.length <= 1}
                        aria-label={`Remove step ${idx + 1}`}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </ActionIcon>
                    </div>
                  </div>
                );
              })}
            </div>
            {slideCountError && (
              <p className="aq-time-chip-error" role="alert">
                {slideCountError}
              </p>
            )}
          </div>

          {activeSchedule && (
            <p className="aq-muted">
              Next generation run:{' '}
              <strong>
                {formatInstantInZone(activeSchedule.nextGenerateAt, activeSchedule.timezone)}{' '}
                {getTimeZoneShortLabel(activeSchedule.timezone, activeSchedule.nextGenerateAt)}
              </strong>{' '}
              · Cursor: step #{activeSchedule.rotationCursor + 1}
            </p>
          )}

          <div className="aq-actions">
            <Button
              type="submit"
              size="sm"
              disabled={isSavingSchedule}
              data-testid="aq-btn-save-schedule"
              leftSection={
                isSavingSchedule ? (
                  <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={13} aria-hidden="true" />
                )
              }
            >
              Save Schedule
            </Button>
            <Button
              size="sm"
              variant="default"
              disabled={!activeSchedule || isTriggering}
              onClick={onTriggerTomorrow}
              data-testid="aq-btn-trigger-tomorrow"
              leftSection={
                isTriggering ? (
                  <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <Sparkles size={13} aria-hidden="true" />
                )
              }
            >
              Generate Tomorrow Now
            </Button>
          </div>
        </form>
      </section>
    </>
  );
}
