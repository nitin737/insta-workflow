import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
}: ScheduleEditorTabProps) {
  const [tzSearch, setTzSearch] = useState('');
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
    setTzSearch('');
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

  const filteredTimeZones = useMemo(() => {
    const query = tzSearch.trim().toLowerCase();
    const matches = query
      ? allTimeZones.filter((zone) => zone.toLowerCase().includes(query))
      : allTimeZones;
    const trimmedCurrent = timezone.trim();
    if (trimmedCurrent && !matches.includes(trimmedCurrent)) {
      return [trimmedCurrent, ...matches];
    }
    return matches;
  }, [allTimeZones, timezone, tzSearch]);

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
        <span className="aq-badge aq-badge--warning">STEP 1 OF 2</span>
        <h3>Connect an Instagram account first</h3>
        <p className="aq-muted aq-empty-desc">
          Connect an account to configure a daily publishing schedule and rotation.
        </p>
        <button type="button" className="aq-btn aq-btn--primary" onClick={onOpenAccountsModal}>
          Manage Accounts
        </button>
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
              <span
                className={`aq-badge ${sched?.enabled ? 'aq-badge--success' : 'aq-badge--neutral'}`}
              >
                {sched?.enabled ? `ON · ${sched.generateAtTime} ${zoneBadge}` : 'PAUSED'}
              </span>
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
            {schedDirty && <span className="aq-badge aq-badge--warning">● Unsaved changes</span>}
          </div>
          <button type="button" className="aq-btn aq-btn--sm" onClick={onOpenAccountsModal}>
            Manage Accounts
          </button>
        </div>

        <form onSubmit={handleScheduleFormSubmit} className="aq-form-stack" noValidate>
          <div className="aq-toggle-row">
            <div>
              <div className="aq-toggle-title">Auto-Queue Enabled</div>
              <p className="aq-muted">
                Generates tomorrow&apos;s slots at night; posts wait for your approval.
              </p>
            </div>
            <input
              type="checkbox"
              aria-label="Enable Auto-Queue for selected account"
              data-testid="aq-toggle-enabled"
              checked={enabled}
              onChange={(e) => onQuickToggleEnabled(e.target.checked)}
            />
          </div>

          <div className="aq-form-grid">
            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-timezone-input">
                Timezone
              </label>
              <div className="aq-tz-control">
                <input
                  id="aq-timezone-search"
                  type="search"
                  className="aq-input"
                  aria-label="Filter timezones"
                  value={tzSearch}
                  onChange={(e) => setTzSearch(e.target.value)}
                  placeholder="Search IANA zone (e.g. New_York, Kolkata)…"
                />
                <select
                  id="aq-timezone-input"
                  className="aq-input aq-mono"
                  value={trimmedZone}
                  onChange={(e) => onChangeTimezone(e.target.value)}
                  data-testid="aq-timezone-select"
                >
                  {filteredTimeZones.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </select>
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
              <label className="aq-label" htmlFor="aq-generate-at-input">
                Generate Night Before
              </label>
              <input
                id="aq-generate-at-input"
                className="aq-input aq-mono"
                value={generateAtTime}
                onChange={(e) => onChangeGenerateAtTime(e.target.value)}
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
                  <input
                    id="aq-slot-times-input"
                    type="time"
                    className="aq-input aq-mono aq-time-chip-input"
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
                  <button
                    type="button"
                    className="aq-btn aq-btn--sm"
                    onClick={handleAddSlotTime}
                    data-testid="aq-btn-add-slot-time"
                  >
                    <Plus size={12} aria-hidden="true" />
                    Add
                  </button>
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
              <select
                id="aq-brand-kit-select"
                className="aq-input"
                value={brandKitId}
                onChange={(e) => onChangeBrandKitId(e.target.value)}
              >
                <option value="">Default Built-In Theme</option>
                {compatibleBrandKits.map((kit) => (
                  <option key={kit.id} value={kit.id}>
                    {kit.name} ({kit.handle})
                  </option>
                ))}
              </select>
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
                <button
                  type="button"
                  className="aq-btn aq-btn--sm"
                  onClick={onAddRotationStep}
                >
                  <Plus size={12} aria-hidden="true" />
                  Add Step
                </button>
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
                    <input
                      className="aq-input"
                      aria-label={`Rotation step ${idx + 1} pillar`}
                      value={entry.pillar}
                      onChange={(e) => onUpdateRotation(idx, { pillar: e.target.value })}
                      placeholder="Pillar"
                    />
                    <select
                      className="aq-input"
                      aria-label={`Rotation step ${idx + 1} tone`}
                      value={entry.tone}
                      onChange={(e) => onUpdateRotation(idx, { tone: e.target.value })}
                    >
                      {AUTO_QUEUE_TONE_CHOICES.map((tone) => (
                        <option key={tone} value={tone}>
                          {tone}
                        </option>
                      ))}
                    </select>
                    <select
                      className="aq-input"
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
                    </select>
                    <input
                      type="number"
                      min={SLIDE_COUNT_MIN}
                      max={SLIDE_COUNT_MAX}
                      className="aq-input aq-mono"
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
                      <button
                        type="button"
                        className="aq-btn aq-btn--sm aq-btn--ghost"
                        onClick={() => {
                          setSlideCountError(null);
                          onMoveRotation(idx, -1);
                        }}
                        disabled={idx === 0}
                        aria-label={`Move step ${idx + 1} up`}
                      >
                        <ArrowUp size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="aq-btn aq-btn--sm aq-btn--ghost"
                        onClick={() => {
                          setSlideCountError(null);
                          onMoveRotation(idx, 1);
                        }}
                        disabled={idx === rotation.length - 1}
                        aria-label={`Move step ${idx + 1} down`}
                      >
                        <ArrowDown size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="aq-btn aq-btn--sm aq-btn--ghost"
                        onClick={() => {
                          clearSlideCountDraft(entry.id);
                          setSlideCountError(null);
                          onRemoveRotation(idx);
                        }}
                        disabled={rotation.length <= 1}
                        aria-label={`Remove step ${idx + 1}`}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                      </button>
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
            <button
              type="submit"
              className="aq-btn aq-btn--primary"
              disabled={isSavingSchedule}
              data-testid="aq-btn-save-schedule"
            >
              {isSavingSchedule ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={13} aria-hidden="true" />
              )}
              Save Schedule
            </button>
            <button
              type="button"
              className="aq-btn"
              disabled={!activeSchedule || isTriggering}
              onClick={onTriggerTomorrow}
              data-testid="aq-btn-trigger-tomorrow"
            >
              {isTriggering ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Sparkles size={13} aria-hidden="true" />
              )}
              Generate Tomorrow Now
            </button>
          </div>
        </form>
      </section>
    </>
  );
}
