import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  ListPlus,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import { useBrandKits } from '../hooks/useBrandKits';
import { DEFAULT_BRAND_KIT_ID } from '../utils/brandKitStore';
import {
  DECK_FORMATS,
  InstaApiError,
  approveCarouselJob,
  formatRetryDuration,
  type DeckFormat,
} from '../services/instaApi';
import {
  createAutoQueueTopics,
  deleteAutoQueueTopic,
  fetchAutoQueueSchedules,
  fetchAutoQueueSlots,
  fetchAutoQueueTopics,
  inventAndGenerateAutoQueueSlot,
  inventAutoQueueTopics,
  patchAutoQueueTopicStatus,
  regenerateAutoQueueSlot,
  skipAutoQueueSlot,
  toggleAutoQueueSchedule,
  triggerAutoQueueSchedule,
  upsertAutoQueueSchedule,
  type AutoQueueSlot,
} from '../services/autoQueueApi';
import {
  DEFAULT_AUTO_QUEUE_GENERATE_AT,
  DEFAULT_AUTO_QUEUE_SLOT_TIMES,
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  DEFAULT_ROTATION,
  formatInstantInZone,
  getAutoQueueSlotBadgeTone,
  isSlotOverdueForApproval,
  isValidSlotTime,
  parseBulkTopicLines,
  parseSlotTimesInput,
  validateRotationEntries,
  type AutoQueueTopicStatus,
  type RotationEntry,
} from '../utils/autoQueueHelpers';

const SCHEDULES_KEY = ['auto-queue', 'schedules'] as const;
const SLOTS_KEY = ['auto-queue', 'slots'] as const;
const TOPICS_KEY = ['auto-queue', 'topics'] as const;

const TONE_CHOICES = ['educational', 'punchy', 'deep-dive', 'storytelling'] as const;

export default function AutoQueuePanel() {
  const queryClient = useQueryClient();
  const { accounts, openAccountsModal } = useInstagramAccounts();
  const brandKits = useBrandKits({ activeKitStorageKey: 'carousel-maker-ui:auto:activeBrandKitId' });

  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [slotFilterAccount, setSlotFilterAccount] = useState<string>('ALL');
  const [topicStatusFilter, setTopicStatusFilter] = useState<AutoQueueTopicStatus | ''>('PENDING');
  const [topicFormatFilter, setTopicFormatFilter] = useState<DeckFormat | ''>('');

  // Schedule editor form state
  const [enabled, setEnabled] = useState(false);
  const [brandKitId, setBrandKitId] = useState('');
  const [timezone, setTimezone] = useState(DEFAULT_AUTO_QUEUE_TIMEZONE);
  const [slotTimesText, setSlotTimesText] = useState(DEFAULT_AUTO_QUEUE_SLOT_TIMES.join(', '));
  const [generateAtTime, setGenerateAtTime] = useState(DEFAULT_AUTO_QUEUE_GENERATE_AT);
  const [rotation, setRotation] = useState<RotationEntry[]>(DEFAULT_ROTATION);

  // Backlog add & Gemini invent state
  const [bulkTopicsText, setBulkTopicsText] = useState('');
  const [newTopicFormat, setNewTopicFormat] = useState<DeckFormat>('TUTORIAL');
  const [newTopicPillar, setNewTopicPillar] = useState('Go Bites');
  const [newTopicTone, setNewTopicTone] = useState('educational');
  const [newTopicSlideCount, setNewTopicSlideCount] = useState(6);
  const [newTopicAccountScope, setNewTopicAccountScope] = useState<string>('SHARED');
  const [inventCount, setInventCount] = useState(3);

  // Feedback & pending guards
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackQuotaMeta, setFeedbackQuotaMeta] = useState<string | null>(null);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [isAddingTopics, setIsAddingTopics] = useState(false);
  const [isInventingTopics, setIsInventingTopics] = useState(false);
  const [busySlotIds, setBusySlotIds] = useState<Record<string, string>>({});

  const schedulesQuery = useQuery({
    queryKey: SCHEDULES_KEY,
    queryFn: ({ signal }) => fetchAutoQueueSchedules({ signal }),
  });

  const slotsQuery = useQuery({
    queryKey: [...SLOTS_KEY, slotFilterAccount],
    queryFn: ({ signal }) =>
      fetchAutoQueueSlots(
        {
          tz: DEFAULT_AUTO_QUEUE_TIMEZONE,
          instagramAccountId: slotFilterAccount === 'ALL' ? null : slotFilterAccount,
        },
        { signal },
      ),
    refetchInterval: 30_000,
  });

  const topicsQuery = useQuery({
    queryKey: [...TOPICS_KEY, topicStatusFilter, topicFormatFilter, slotFilterAccount],
    queryFn: ({ signal }) =>
      fetchAutoQueueTopics(
        {
          status: topicStatusFilter,
          deckFormat: topicFormatFilter,
          instagramAccountId: slotFilterAccount === 'ALL' ? null : slotFilterAccount,
        },
        { signal },
      ),
  });

  useEffect(() => {
    if (!selectedAccountId && accounts.length > 0) {
      setSelectedAccountId(accounts[0].id);
    }
  }, [accounts, selectedAccountId]);

  const activeSchedule = useMemo(
    () => (schedulesQuery.data ?? []).find((s) => s.instagramAccountId === selectedAccountId) ?? null,
    [schedulesQuery.data, selectedAccountId],
  );

  useEffect(() => {
    if (activeSchedule) {
      setEnabled(activeSchedule.enabled);
      setBrandKitId(activeSchedule.brandKitId ?? '');
      setTimezone(activeSchedule.timezone || DEFAULT_AUTO_QUEUE_TIMEZONE);
      setSlotTimesText(activeSchedule.slotTimes.join(', '));
      setGenerateAtTime(activeSchedule.generateAtTime || DEFAULT_AUTO_QUEUE_GENERATE_AT);
      setRotation(activeSchedule.rotation.length > 0 ? activeSchedule.rotation : DEFAULT_ROTATION);
    } else if (selectedAccountId) {
      setEnabled(false);
      setBrandKitId('');
      setTimezone(DEFAULT_AUTO_QUEUE_TIMEZONE);
      setSlotTimesText(DEFAULT_AUTO_QUEUE_SLOT_TIMES.join(', '));
      setGenerateAtTime(DEFAULT_AUTO_QUEUE_GENERATE_AT);
      setRotation(DEFAULT_ROTATION);
    }
  }, [activeSchedule, selectedAccountId]);

  const compatibleBrandKits = useMemo(
    () =>
      brandKits.kits.filter(
        (kit) =>
          kit.id !== DEFAULT_BRAND_KIT_ID &&
          (!kit.instagramAccountId || kit.instagramAccountId === selectedAccountId),
      ),
    [brandKits.kits, selectedAccountId],
  );

  const reportError = (err: unknown, fallback: string) => {
    setFeedbackNotice(null);
    if (err instanceof InstaApiError) {
      setFeedbackError(err.message);
      if (err.quotaDetails) {
        const parts: string[] = [];
        if (err.quotaDetails.model) parts.push(`Model: ${err.quotaDetails.model}`);
        if (err.quotaDetails.limit !== undefined) parts.push(`Limit: ${err.quotaDetails.limit}`);
        if (err.quotaDetails.retryIn) {
          parts.push(`Retry in: ${err.quotaDetails.retryIn}`);
        } else if (err.quotaDetails.retryAfterSeconds !== undefined) {
          parts.push(`Retry in: ${formatRetryDuration(err.quotaDetails.retryAfterSeconds)}`);
        }
        setFeedbackQuotaMeta(parts.length > 0 ? parts.join(' • ') : null);
      } else {
        setFeedbackQuotaMeta(null);
      }
      return;
    }
    setFeedbackQuotaMeta(null);
    setFeedbackError(err instanceof Error ? err.message : fallback);
  };

  const clearFeedback = () => {
    setFeedbackError(null);
    setFeedbackQuotaMeta(null);
    setFeedbackNotice(null);
  };

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: SCHEDULES_KEY });
    void queryClient.invalidateQueries({ queryKey: SLOTS_KEY });
    void queryClient.invalidateQueries({ queryKey: TOPICS_KEY });
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!selectedAccountId) {
      setFeedbackError('Connect and select an Instagram account first.');
      return;
    }
    const parsedSlots = parseSlotTimesInput(slotTimesText);
    if (parsedSlots.length === 0 || parsedSlots.some((t) => !isValidSlotTime(t))) {
      setFeedbackError('Slot times must use 24-hour HH:mm format (for example: 09:00, 18:00).');
      return;
    }
    if (!isValidSlotTime(generateAtTime)) {
      setFeedbackError('Night-before generate time must use 24-hour HH:mm format (for example: 20:00).');
      return;
    }
    const rotationErr = validateRotationEntries(rotation);
    if (rotationErr) {
      setFeedbackError(rotationErr);
      return;
    }

    setIsSavingSchedule(true);
    try {
      await upsertAutoQueueSchedule(selectedAccountId, {
        brandKitId: brandKitId.trim() || null,
        enabled,
        timezone: timezone.trim() || DEFAULT_AUTO_QUEUE_TIMEZONE,
        slotTimes: parsedSlots,
        generateAtTime: generateAtTime.trim(),
        rotation,
      });
      setFeedbackNotice('Saved Daily Auto-Queue schedule.');
      invalidateAll();
    } catch (err) {
      reportError(err, 'Failed to save schedule.');
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const handleQuickToggleEnabled = async (next: boolean) => {
    setEnabled(next);
    if (!activeSchedule) return;
    clearFeedback();
    try {
      await toggleAutoQueueSchedule(activeSchedule.instagramAccountId, next);
      setFeedbackNotice(next ? 'Schedule enabled.' : 'Schedule paused.');
      invalidateAll();
    } catch (err) {
      setEnabled(!next);
      reportError(err, 'Failed to toggle schedule.');
    }
  };

  const handleTriggerTomorrow = async () => {
    if (!selectedAccountId) return;
    clearFeedback();
    setIsTriggering(true);
    try {
      const slots = await triggerAutoQueueSchedule(selectedAccountId);
      setFeedbackNotice(`Triggered ${slots.length} slot(s) for tomorrow (idempotent — existing slots preserved).`);
      invalidateAll();
    } catch (err) {
      reportError(err, 'Failed to trigger schedule.');
    } finally {
      setIsTriggering(false);
    }
  };

  const handleAddTopics = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const lines = parseBulkTopicLines(bulkTopicsText);
    if (lines.length === 0) {
      setFeedbackError('Paste at least 1 topic brief (one per line).');
      return;
    }
    const scopedAccountId = newTopicAccountScope === 'SHARED' ? null : newTopicAccountScope;
    setIsAddingTopics(true);
    try {
      const created = await createAutoQueueTopics({
        items: lines.map((topic) => ({ topic })),
        instagramAccountId: scopedAccountId,
        pillar: newTopicPillar.trim() || 'Go Bites',
        tone: newTopicTone,
        deckFormat: newTopicFormat,
        slideCount: newTopicFormat === 'REPO_CARD_LEGACY' ? 5 : newTopicSlideCount,
      });
      setBulkTopicsText('');
      setFeedbackNotice(`Added ${created.length} unique topic(s) to backlog.`);
      invalidateAll();
    } catch (err) {
      reportError(err, 'Failed to add topics.');
    } finally {
      setIsAddingTopics(false);
    }
  };

  const handleInventTopics = async () => {
    clearFeedback();
    setIsInventingTopics(true);
    try {
      const scopedAccountId = newTopicAccountScope === 'SHARED' ? null : newTopicAccountScope;
      const items = await inventAutoQueueTopics({
        deckFormat: newTopicFormat,
        pillar: newTopicPillar.trim() || 'Go Bites',
        tone: newTopicTone,
        count: Math.min(10, Math.max(1, inventCount)),
        slideCount: newTopicFormat === 'REPO_CARD_LEGACY' ? 5 : newTopicSlideCount,
        instagramAccountId: scopedAccountId,
        persist: true,
      });
      setFeedbackNotice(`Gemini invented and queued ${items.length} ${newTopicFormat} topic(s).`);
      invalidateAll();
    } catch (err) {
      reportError(err, 'Failed to invent topics with Gemini.');
    } finally {
      setIsInventingTopics(false);
    }
  };

  const runSlotAction = async (slot: AutoQueueSlot, label: string, fn: () => Promise<unknown>, okMsg: string) => {
    clearFeedback();
    setBusySlotIds((prev) => ({ ...prev, [slot.id]: label }));
    try {
      await fn();
      setFeedbackNotice(okMsg);
      invalidateAll();
    } catch (err) {
      reportError(err, `Failed to ${label.toLowerCase()} slot.`);
    } finally {
      setBusySlotIds((prev) => {
        const next = { ...prev };
        delete next[slot.id];
        return next;
      });
    }
  };

  const updateRotation = (index: number, patch: Partial<RotationEntry>) => {
    setRotation((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const moveRotation = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= rotation.length) return;
    setRotation((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const slots = slotsQuery.data ?? [];
  const topics = topicsQuery.data ?? [];

  return (
    <div className="aq-shell" data-testid="auto-queue-panel">
      <div className="aq-column">
        <section className="aq-card" aria-label="Per-Account Daily Schedule">
          <div className="aq-card-header">
            <h2 className="aq-card-title">
              <CalendarClock size={16} aria-hidden="true" />
              Night-Before Schedule
            </h2>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => openAccountsModal()}
            >
              Manage Accounts
            </button>
          </div>

          {accounts.length === 0 ? (
            <div className="aq-banner aq-banner--error">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Connect an Instagram account to configure a daily 9:00 AM / 6:00 PM IST schedule.</span>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSaveSchedule(e)} className="aq-column">
              <div className="aq-field">
                <label className="aq-label" htmlFor="aq-account-select">Instagram Account</label>
                <select
                  id="aq-account-select"
                  className="channel-handle-input channel-handle-input--select"
                  value={selectedAccountId}
                  onChange={(e) => setSelectedAccountId(e.target.value)}
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.handle} ({acc.status})
                    </option>
                  ))}
                </select>
              </div>

              <div className="aq-toggle-row">
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>Auto-Queue Enabled</div>
                  <p className="aq-hint">
                    Generates tomorrow&apos;s slots at night; posts wait for your approval.
                  </p>
                </div>
                <input
                  type="checkbox"
                  aria-label="Enable Auto-Queue for selected account"
                  data-testid="aq-toggle-enabled"
                  checked={enabled}
                  onChange={(e) => void handleQuickToggleEnabled(e.target.checked)}
                />
              </div>

              <div className="aq-grid-2">
                <div className="aq-field">
                  <label className="aq-label" htmlFor="aq-timezone-input">Timezone</label>
                  <input
                    id="aq-timezone-input"
                    className="channel-handle-input"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    placeholder="Asia/Kolkata"
                  />
                </div>
                <div className="aq-field">
                  <label className="aq-label" htmlFor="aq-generate-at-input">Generate Night Before</label>
                  <input
                    id="aq-generate-at-input"
                    className="channel-handle-input"
                    value={generateAtTime}
                    onChange={(e) => setGenerateAtTime(e.target.value)}
                    placeholder="20:00"
                  />
                </div>
              </div>

              <div className="aq-grid-2">
                <div className="aq-field">
                  <label className="aq-label" htmlFor="aq-slot-times-input">Publish Slots (HH:mm)</label>
                  <input
                    id="aq-slot-times-input"
                    className="channel-handle-input"
                    value={slotTimesText}
                    onChange={(e) => setSlotTimesText(e.target.value)}
                    placeholder="09:00, 18:00"
                  />
                </div>
                <div className="aq-field">
                  <label className="aq-label" htmlFor="aq-brand-kit-select">Brand Kit (Optional)</label>
                  <select
                    id="aq-brand-kit-select"
                    className="channel-handle-input channel-handle-input--select"
                    value={brandKitId}
                    onChange={(e) => setBrandKitId(e.target.value)}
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
                  <span className="aq-label">Fixed Mixed Rotation ({rotation.length})</span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      setRotation((prev) => [
                        ...prev,
                        { pillar: 'Go Bites', tone: 'educational', deckFormat: 'TUTORIAL', slideCount: 6 },
                      ])
                    }
                  >
                    <Plus size={12} aria-hidden="true" />
                    Add Step
                  </button>
                </div>
                <div className="aq-rotation-list">
                  {rotation.map((entry, idx) => (
                    <div key={`${entry.deckFormat}-${idx}`} className="aq-rotation-row">
                      <input
                        className="channel-handle-input"
                        aria-label={`Rotation step ${idx + 1} pillar`}
                        value={entry.pillar}
                        onChange={(e) => updateRotation(idx, { pillar: e.target.value })}
                        placeholder="Pillar"
                      />
                      <select
                        className="channel-handle-input channel-handle-input--select"
                        aria-label={`Rotation step ${idx + 1} tone`}
                        value={entry.tone}
                        onChange={(e) => updateRotation(idx, { tone: e.target.value })}
                      >
                        {TONE_CHOICES.map((tone) => (
                          <option key={tone} value={tone}>{tone}</option>
                        ))}
                      </select>
                      <select
                        className="channel-handle-input channel-handle-input--select"
                        aria-label={`Rotation step ${idx + 1} deck format`}
                        value={entry.deckFormat}
                        onChange={(e) => {
                          const nextFormat = e.target.value as DeckFormat;
                          updateRotation(idx, {
                            deckFormat: nextFormat,
                            slideCount: nextFormat === 'REPO_CARD_LEGACY' ? 5 : (entry.slideCount ?? 6),
                          });
                        }}
                      >
                        {DECK_FORMATS.map((fmt) => (
                          <option key={fmt} value={fmt}>{fmt}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={3}
                        max={10}
                        className="channel-handle-input"
                        aria-label={`Rotation step ${idx + 1} slide count`}
                        disabled={entry.deckFormat === 'REPO_CARD_LEGACY'}
                        value={entry.deckFormat === 'REPO_CARD_LEGACY' ? 5 : (entry.slideCount ?? 6)}
                        onChange={(e) =>
                          updateRotation(idx, { slideCount: Number.parseInt(e.target.value, 10) || 6 })
                        }
                      />
                      <div className="aq-rotation-actions">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => moveRotation(idx, -1)}
                          disabled={idx === 0}
                          aria-label={`Move step ${idx + 1} up`}
                        >
                          <ArrowUp size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => moveRotation(idx, 1)}
                          disabled={idx === rotation.length - 1}
                          aria-label={`Move step ${idx + 1} down`}
                        >
                          <ArrowDown size={12} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => setRotation((prev) => prev.filter((_, i) => i !== idx))}
                          disabled={rotation.length <= 1}
                          aria-label={`Remove step ${idx + 1}`}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {activeSchedule && (
                <p className="aq-hint">
                  Next generation run: <strong>{formatInstantInZone(activeSchedule.nextGenerateAt, activeSchedule.timezone)}</strong> ·
                  Cursor: step #{activeSchedule.rotationCursor + 1}
                </p>
              )}

              <div className="aq-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isSavingSchedule}
                  data-testid="aq-btn-save-schedule"
                >
                  {isSavingSchedule ? <Loader2 size={13} className="auto-icon-spin" /> : <CheckCircle2 size={13} />}
                  Save Schedule
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={!activeSchedule || isTriggering}
                  onClick={() => void handleTriggerTomorrow()}
                  data-testid="aq-btn-trigger-tomorrow"
                >
                  {isTriggering ? <Loader2 size={13} className="auto-icon-spin" /> : <Sparkles size={13} />}
                  Generate Tomorrow Now
                </button>
              </div>
            </form>
          )}
        </section>

        <section className="aq-card" aria-label="Topic Backlog">
          <div className="aq-card-header">
            <h2 className="aq-card-title">
              <ListPlus size={16} aria-hidden="true" />
              Mixed Topic Backlog
            </h2>
            <span className="aq-badge aq-badge--neutral">{topics.length} shown</span>
          </div>

          <form onSubmit={(e) => void handleAddTopics(e)} className="aq-column">
            <div className="aq-grid-2">
              <div className="aq-field">
                <label className="aq-label" htmlFor="aq-topic-format">Deck Format</label>
                <select
                  id="aq-topic-format"
                  className="channel-handle-input channel-handle-input--select"
                  value={newTopicFormat}
                  onChange={(e) => setNewTopicFormat(e.target.value as DeckFormat)}
                >
                  {DECK_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>{fmt}</option>
                  ))}
                </select>
              </div>
              <div className="aq-field">
                <label className="aq-label" htmlFor="aq-topic-account">Account Scope</label>
                <select
                  id="aq-topic-account"
                  className="channel-handle-input channel-handle-input--select"
                  value={newTopicAccountScope}
                  onChange={(e) => setNewTopicAccountScope(e.target.value)}
                >
                  <option value="SHARED">Shared (All Accounts)</option>
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.handle}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="aq-grid-2">
              <div className="aq-field">
                <label className="aq-label" htmlFor="aq-topic-pillar">Pillar</label>
                <input
                  id="aq-topic-pillar"
                  className="channel-handle-input"
                  value={newTopicPillar}
                  onChange={(e) => setNewTopicPillar(e.target.value)}
                />
              </div>
              <div className="aq-field">
                <label className="aq-label" htmlFor="aq-topic-tone">Tone / Slides</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select
                    id="aq-topic-tone"
                    className="channel-handle-input channel-handle-input--select"
                    value={newTopicTone}
                    onChange={(e) => setNewTopicTone(e.target.value)}
                  >
                    {TONE_CHOICES.map((tone) => (
                      <option key={tone} value={tone}>{tone}</option>
                    ))}
                  </select>
                  {newTopicFormat !== 'REPO_CARD_LEGACY' && (
                    <input
                      type="number"
                      min={3}
                      max={10}
                      className="channel-handle-input"
                      style={{ width: 64 }}
                      value={newTopicSlideCount}
                      onChange={(e) => setNewTopicSlideCount(Number.parseInt(e.target.value, 10) || 6)}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-bulk-topics">Add Topics (1 per line)</label>
              <textarea
                id="aq-bulk-topics"
                rows={3}
                className="channel-handle-input"
                value={bulkTopicsText}
                onChange={(e) => setBulkTopicsText(e.target.value)}
                placeholder={'Go context cancellation patterns\nPostgreSQL B-Tree vs GIN indexes'}
              />
            </div>

            <div className="aq-actions">
              <button type="submit" className="btn btn-primary btn-sm" disabled={isAddingTopics}>
                {isAddingTopics ? <Loader2 size={13} className="auto-icon-spin" /> : <Plus size={13} />}
                Add to Backlog
              </button>
              <input
                type="number"
                min={1}
                max={10}
                aria-label="Number of topics for Gemini to invent"
                className="channel-handle-input"
                style={{ width: 58, padding: '4px 8px' }}
                value={inventCount}
                onChange={(e) => setInventCount(Math.min(10, Math.max(1, Number.parseInt(e.target.value, 10) || 1)))}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={isInventingTopics}
                onClick={() => void handleInventTopics()}
                data-testid="aq-btn-invent-topics"
              >
                {isInventingTopics ? <Loader2 size={13} className="auto-icon-spin" /> : <Wand2 size={13} />}
                Invent Topics (Gemini)
              </button>
            </div>
          </form>

          <div className="aq-grid-2">
            <select
              className="channel-handle-input channel-handle-input--select"
              aria-label="Filter topics by status"
              value={topicStatusFilter}
              onChange={(e) => setTopicStatusFilter(e.target.value as AutoQueueTopicStatus | '')}
            >
              <option value="PENDING">Pending</option>
              <option value="USED">Used</option>
              <option value="SKIPPED">Skipped</option>
              <option value="">All statuses</option>
            </select>
            <select
              className="channel-handle-input channel-handle-input--select"
              aria-label="Filter topics by deck format"
              value={topicFormatFilter}
              onChange={(e) => setTopicFormatFilter(e.target.value as DeckFormat | '')}
            >
              <option value="">All formats</option>
              {DECK_FORMATS.map((fmt) => (
                <option key={fmt} value={fmt}>{fmt}</option>
              ))}
            </select>
          </div>

          <div className="aq-topic-list">
            {topics.length === 0 ? (
              <p className="aq-hint">No topics match the current filter. Non-repo slots alert loudly when empty.</p>
            ) : (
              topics.map((item) => (
                <div key={item.id} className="aq-topic-row">
                  <div className="aq-topic-info">
                    <span className="aq-topic-title">{item.topic}</span>
                    <span className="aq-hint">
                      {item.deckFormat} · {item.pillar || 'Go Bites'} · {item.source === 'GEMINI_INVENTED' ? 'Gemini' : 'Manual'}
                    </span>
                  </div>
                  <div className="aq-rotation-actions">
                    {item.status !== 'PENDING' && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        title="Return to PENDING"
                        onClick={() => void patchAutoQueueTopicStatus(item.id, 'PENDING').then(invalidateAll)}
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm"
                      title="Delete topic"
                      onClick={() => void deleteAutoQueueTopic(item.id).then(invalidateAll)}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="aq-column">
        {feedbackError && (
          <div role="alert" className="aq-banner aq-banner--error" data-testid="aq-error-banner">
            <AlertTriangle size={15} aria-hidden="true" />
            <div>
              <div>{feedbackError}</div>
              {feedbackQuotaMeta && <div style={{ fontSize: '0.73rem', opacity: 0.9 }}>{feedbackQuotaMeta}</div>}
            </div>
          </div>
        )}
        {feedbackNotice && !feedbackError && (
          <div role="status" aria-live="polite" className="aq-banner aq-banner--ok">
            <CheckCircle2 size={15} aria-hidden="true" />
            <span>{feedbackNotice}</span>
          </div>
        )}

        <section className="aq-card" aria-label="Approval Queue Slots">
          <div className="aq-card-header">
            <h2 className="aq-card-title">
              <CheckCircle2 size={16} aria-hidden="true" />
              Approval Queue (Yesterday → Next 7 Days)
            </h2>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <select
                className="channel-handle-input channel-handle-input--select"
                aria-label="Filter slots by account"
                value={slotFilterAccount}
                onChange={(e) => setSlotFilterAccount(e.target.value)}
              >
                <option value="ALL">All Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>{acc.handle}</option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void slotsQuery.refetch()}
                disabled={slotsQuery.isFetching}
              >
                <RefreshCw size={13} className={slotsQuery.isFetching ? 'auto-icon-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>

          {slotsQuery.isLoading ? (
            <p className="aq-hint">Loading Auto-Queue slots…</p>
          ) : slots.length === 0 ? (
            <p className="aq-hint">
              No scheduled slots yet. Save an account schedule, add non-repo topics to the backlog, and click{' '}
              <strong>Generate Tomorrow Now</strong> (or wait for the night-before run at 20:00 IST).
            </p>
          ) : (
            <div className="aq-slots-grid">
              {slots.map((slot) => {
                const job = slot.job;
                const overdue = slot.overdue || isSlotOverdueForApproval(slot);
                const badgeTone = getAutoQueueSlotBadgeTone(slot.slotState, job?.status);
                const statusText = slot.slotState === 'ERROR'
                  ? slot.errorCode || 'ERROR'
                  : slot.slotState === 'SKIPPED'
                    ? 'SKIPPED'
                    : job?.status || 'QUEUED';
                const busy = busySlotIds[slot.id];

                return (
                  <article
                    key={slot.id}
                    className={`aq-slot-card${slot.slotState === 'ERROR' ? ' aq-slot-card--error' : ''}${overdue ? ' aq-slot-card--overdue' : ''}`}
                    data-testid={`aq-slot-card-${slot.id}`}
                  >
                    <div className="aq-slot-top">
                      <span className="aq-slot-time">
                        {formatInstantInZone(slot.scheduledAt, DEFAULT_AUTO_QUEUE_TIMEZONE)} IST
                      </span>
                      <span className={`aq-badge aq-badge--${badgeTone}`}>{statusText}</span>
                    </div>

                    <div className="aq-meta-row">
                      <span>{slot.accountHandle || slot.instagramAccountId.slice(0, 8)}</span>
                      {slot.deckFormat && <span>· {slot.deckFormat}</span>}
                      {slot.pillar && <span>· {slot.pillar}</span>}
                      {slot.sourceKind && <span>· {slot.sourceKind}</span>}
                      {job && job.qaScore !== null && job.qaScore >= 0 && (
                        <span>· QA {job.qaScore}/100</span>
                      )}
                    </div>

                    {overdue && (
                      <span className="aq-badge aq-badge--warning">
                        Past slot — approving publishes immediately
                      </span>
                    )}

                    {slot.slotState === 'ERROR' && slot.errorMessage && (
                      <div className="aq-banner aq-banner--error">
                        <AlertTriangle size={13} aria-hidden="true" />
                        <span>{slot.errorMessage}</span>
                      </div>
                    )}

                    {job && (
                      <>
                        <p className="aq-slot-topic">{job.topic}</p>
                        {job.imageUrls?.length > 0 && (
                          <div className="aq-thumbs">
                            {job.imageUrls.slice(0, 5).map((url, idx) => (
                              <img
                                key={`${slot.id}-thumb-${idx}`}
                                src={url}
                                alt={`Slide ${idx + 1}`}
                                className="aq-thumb"
                                loading="lazy"
                              />
                            ))}
                          </div>
                        )}
                        {job.caption && <p className="aq-slot-caption">{job.caption}</p>}
                      </>
                    )}

                    <div className="aq-actions">
                      {job?.status === 'COMPLETED' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={Boolean(busy)}
                          data-testid={`aq-approve-${slot.id}`}
                          onClick={() =>
                            void runSlotAction(
                              slot,
                              'Approving',
                              () => approveCarouselJob(job.jobId, null),
                              overdue
                                ? 'Approved — overdue slot will publish immediately on next tick.'
                                : 'Approved — queued to publish at scheduled IST time.',
                            )
                          }
                        >
                          {busy === 'Approving' ? <Loader2 size={12} className="auto-icon-spin" /> : <CheckCircle2 size={12} />}
                          {overdue ? 'Approve & Publish Now' : 'Approve'}
                        </button>
                      )}

                      {(slot.slotState === 'ERROR' || slot.slotState === 'SKIPPED') && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={Boolean(busy)}
                          data-testid={`aq-invent-slot-${slot.id}`}
                          onClick={() =>
                            void runSlotAction(
                              slot,
                              'Inventing',
                              () => inventAndGenerateAutoQueueSlot(slot.id),
                              'Gemini invented a topic and queued generation for this slot.',
                            )
                          }
                        >
                          {busy === 'Inventing' ? <Loader2 size={12} className="auto-icon-spin" /> : <Wand2 size={12} />}
                          Invent Topic &amp; Generate
                        </button>
                      )}

                      {slot.slotState !== 'SKIPPED' && job?.status !== 'PUBLISHED' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void runSlotAction(
                              slot,
                              'Regenerating',
                              () => regenerateAutoQueueSlot(slot.id),
                              'Re-queued slot generation.',
                            )
                          }
                        >
                          <RotateCcw size={12} aria-hidden="true" />
                          Regenerate
                        </button>
                      )}

                      {slot.slotState !== 'SKIPPED' && job?.status !== 'PUBLISHED' && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void runSlotAction(
                              slot,
                              'Skipping',
                              () => skipAutoQueueSlot(slot.id),
                              'Slot skipped.',
                            )
                          }
                        >
                          <SkipForward size={12} aria-hidden="true" />
                          Skip
                        </button>
                      )}

                      {job && (
                        <Link to={`/queue?jobId=${encodeURIComponent(job.jobId)}`} className="btn btn-sm">
                          <ExternalLink size={12} aria-hidden="true" />
                          Queue
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
