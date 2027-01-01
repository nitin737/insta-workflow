import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ListPlus,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { AUTO_QUEUE_TONE_CHOICES } from '../../hooks/useAutoQueueController';
import {
  computeTopicOrderSwapPatches,
  type AutoQueueTopic,
  type PatchAutoQueueTopicPayload,
} from '../../services/autoQueueApi';
import { DECK_FORMATS, type DeckFormat, type InstagramAccount } from '../../services/instaApi';
import {
  formatCountdownSeconds,
  type AutoQueueTopicStatus,
} from '../../utils/autoQueueHelpers';
import '../../styles/auto-queue-v2-backlog.css';

interface TopicEditDraft {
  topic: string;
  pillar: string;
  tone: string;
  deckFormat: DeckFormat;
  slideCount: number;
}

export interface TopicBacklogTabProps {
  accounts: readonly InstagramAccount[];
  accountById: ReadonlyMap<string, InstagramAccount>;
  topics: readonly AutoQueueTopic[];
  isLoadingTopics: boolean;
  topicStatusFilter: AutoQueueTopicStatus | '';
  onChangeTopicStatusFilter: (status: AutoQueueTopicStatus | '') => void;
  topicFormatFilter: DeckFormat | '';
  onChangeTopicFormatFilter: (format: DeckFormat | '') => void;
  newTopicFormat: DeckFormat;
  onChangeNewTopicFormat: (format: DeckFormat) => void;
  newTopicPillar: string;
  onChangeNewTopicPillar: (pillar: string) => void;
  newTopicTone: string;
  onChangeNewTopicTone: (tone: string) => void;
  newTopicSlideCount: number;
  onChangeNewTopicSlideCount: (count: number) => void;
  newTopicAccountScope: string;
  onChangeNewTopicAccountScope: (scope: string) => void;
  bulkTopicsText: string;
  onChangeBulkTopicsText: (text: string) => void;
  inventCount: number;
  onChangeInventCount: (count: number) => void;
  isAddingTopics: boolean;
  isInventingTopics: boolean;
  isQuotaBlocked: boolean;
  retryCountdownSeconds: number;
  confirmDeleteTopicId: string | null;
  onRequestDeleteConfirm: (topicId: string | null) => void;
  onAddTopics: (e: FormEvent) => void;
  onInventTopics: (format: DeckFormat, count: number) => void;
  onRestoreTopic: (topicId: string) => void;
  onDeleteTopic: (topicId: string) => void;
  onUpdateTopic?: (topicId: string, patch: PatchAutoQueueTopicPayload) => Promise<void> | void;
  onReorderTopic?: (topicId: string, direction: -1 | 1) => Promise<void> | void;
  recommendedPillar?: string | null;
  onUseRecommendedPillar?: (pillar: string) => void;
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

export default function TopicBacklogTab({
  accounts,
  accountById,
  topics,
  isLoadingTopics,
  topicStatusFilter,
  onChangeTopicStatusFilter,
  topicFormatFilter,
  onChangeTopicFormatFilter,
  newTopicFormat,
  onChangeNewTopicFormat,
  newTopicPillar,
  onChangeNewTopicPillar,
  newTopicTone,
  onChangeNewTopicTone,
  newTopicSlideCount,
  onChangeNewTopicSlideCount,
  newTopicAccountScope,
  onChangeNewTopicAccountScope,
  bulkTopicsText,
  onChangeBulkTopicsText,
  inventCount,
  onChangeInventCount,
  isAddingTopics,
  isInventingTopics,
  isQuotaBlocked,
  retryCountdownSeconds,
  confirmDeleteTopicId,
  onRequestDeleteConfirm,
  onAddTopics,
  onInventTopics,
  onRestoreTopic,
  onDeleteTopic,
  onUpdateTopic,
  onReorderTopic,
  recommendedPillar,
  onUseRecommendedPillar,
}: TopicBacklogTabProps) {
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<TopicEditDraft | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [busyTopicIds, setBusyTopicIds] = useState<Record<string, boolean>>({});
  const [newTopicSlideCountDraft, setNewTopicSlideCountDraft] = useState<string>(() =>
    String(newTopicSlideCount),
  );
  const [newTopicSlideError, setNewTopicSlideError] = useState<string | null>(null);

  useEffect(() => {
    setNewTopicSlideCountDraft(String(newTopicSlideCount));
  }, [newTopicSlideCount]);

  useEffect(() => {
    if (newTopicFormat === 'REPO_CARD_LEGACY') {
      setNewTopicSlideCountDraft(String(newTopicSlideCount));
      setNewTopicSlideError(null);
    }
  }, [newTopicFormat, newTopicSlideCount]);

  const handleAddTopicsSubmit = (e: FormEvent) => {
    if (newTopicFormat !== 'REPO_CARD_LEGACY') {
      if (!isValidSlideCountDraft(newTopicSlideCountDraft)) {
        e.preventDefault();
        setNewTopicSlideError(
          `Slide count must be between ${SLIDE_COUNT_MIN} and ${SLIDE_COUNT_MAX}.`,
        );
        return;
      }
      const parsed = Number.parseInt(newTopicSlideCountDraft.trim(), 10);
      if (parsed !== newTopicSlideCount) {
        onChangeNewTopicSlideCount(parsed);
      }
    }
    setNewTopicSlideError(null);
    onAddTopics(e);
  };

  const handleNewTopicSlideBlur = () => {
    const clamped = clampSlideCount(newTopicSlideCountDraft, newTopicSlideCount);
    setNewTopicSlideCountDraft(String(clamped));
    if (clamped !== newTopicSlideCount) {
      onChangeNewTopicSlideCount(clamped);
    }
    setNewTopicSlideError(null);
  };

  const pendingTopics = useMemo(
    () => topics.filter((item) => item.status === 'PENDING'),
    [topics],
  );
  const pendingIndexById = useMemo(() => {
    const map = new Map<string, number>();
    pendingTopics.forEach((item, idx) => map.set(item.id, idx));
    return map;
  }, [pendingTopics]);

  const trimmedRecommendedPillar = recommendedPillar?.trim() || '';
  const canEdit = Boolean(onUpdateTopic);
  const canReorder = Boolean(onReorderTopic || onUpdateTopic);

  const setTopicBusy = (topicId: string, busy: boolean) => {
    setBusyTopicIds((prev) => {
      if (busy) return { ...prev, [topicId]: true };
      const next = { ...prev };
      delete next[topicId];
      return next;
    });
  };

  const startEditing = (item: AutoQueueTopic) => {
    setEditingTopicId(item.id);
    setEditDraft({
      topic: item.topic,
      pillar: item.pillar ?? '',
      tone: item.tone ?? 'educational',
      deckFormat: item.deckFormat,
      slideCount:
        item.deckFormat === 'REPO_CARD_LEGACY'
          ? 5
          : Math.min(10, Math.max(3, item.slideCount ?? 6)),
    });
    setEditError(null);
    onRequestDeleteConfirm(null);
  };

  const cancelEditing = () => {
    setEditingTopicId(null);
    setEditDraft(null);
    setEditError(null);
  };

  const handleSaveEdit = async (e: FormEvent, item: AutoQueueTopic) => {
    e.preventDefault();
    if (!editDraft || !onUpdateTopic) {
      cancelEditing();
      return;
    }

    const trimmedTopic = editDraft.topic.trim();
    if (!trimmedTopic) {
      setEditError('Topic title cannot be blank.');
      return;
    }

    const isLegacy = editDraft.deckFormat === 'REPO_CARD_LEGACY';
    if (
      !isLegacy &&
      (!Number.isInteger(editDraft.slideCount) ||
        editDraft.slideCount < 3 ||
        editDraft.slideCount > 10)
    ) {
      setEditError('Slide count must be between 3 and 10.');
      return;
    }

    const patch: PatchAutoQueueTopicPayload = {
      topic: trimmedTopic,
      pillar: editDraft.pillar.trim() || null,
      tone: editDraft.tone.trim() || null,
      deckFormat: editDraft.deckFormat,
      slideCount: isLegacy ? null : editDraft.slideCount,
    };

    setEditError(null);
    setTopicBusy(item.id, true);
    try {
      await onUpdateTopic(item.id, patch);
      cancelEditing();
    } catch (err: unknown) {
      setEditError(err instanceof Error ? err.message : 'Unable to save topic changes.');
    } finally {
      setTopicBusy(item.id, false);
    }
  };

  const handleMoveTopic = async (item: AutoQueueTopic, direction: -1 | 1) => {
    const pendingIdx = pendingIndexById.get(item.id);
    if (pendingIdx === undefined || !canReorder) return;

    setTopicBusy(item.id, true);
    try {
      if (onReorderTopic) {
        await onReorderTopic(item.id, direction);
        return;
      }
      if (!onUpdateTopic) return;
      const patches = computeTopicOrderSwapPatches(pendingTopics, pendingIdx, direction);
      if (!patches || patches.length === 0) return;
      for (const patch of patches) {
        await onUpdateTopic(patch.topicId, { sortOrder: patch.sortOrder });
      }
    } finally {
      setTopicBusy(item.id, false);
    }
  };

  const handleApplyRecommendedPillar = () => {
    if (!trimmedRecommendedPillar) return;
    if (onUseRecommendedPillar) {
      onUseRecommendedPillar(trimmedRecommendedPillar);
      return;
    }
    onChangeNewTopicPillar(trimmedRecommendedPillar);
  };

  return (
    <>
      <section className="aq-card aq-section-gap" aria-label="Add Topics to Backlog">
        <div className="aq-card-header">
          <h2 className="aq-card-title">
            <ListPlus size={16} aria-hidden="true" />
            Mixed Topic Backlog
          </h2>
          <span className="aq-badge aq-badge--neutral">{topics.length} shown</span>
        </div>

        <form onSubmit={handleAddTopicsSubmit} className="aq-form-stack" noValidate>
          <div className="aq-form-grid">
            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-topic-format">
                Deck Format
              </label>
              <select
                id="aq-topic-format"
                className="aq-input"
                value={newTopicFormat}
                onChange={(e) => onChangeNewTopicFormat(e.target.value as DeckFormat)}
              >
                {DECK_FORMATS.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    {fmt}
                  </option>
                ))}
              </select>
            </div>

            <div className="aq-field">
              <div className="aq-label-row">
                <label className="aq-label" htmlFor="aq-topic-pillar">
                  Pillar
                </label>
                {trimmedRecommendedPillar && (
                  <button
                    type="button"
                    className="aq-insights-chip"
                    onClick={handleApplyRecommendedPillar}
                    title="Use winning pillar from published post insights"
                    data-testid="aq-insights-pick-chip"
                  >
                    <Sparkles size={11} aria-hidden="true" />
                    Insights pick: {trimmedRecommendedPillar}
                  </button>
                )}
              </div>
              <input
                id="aq-topic-pillar"
                className="aq-input"
                value={newTopicPillar}
                onChange={(e) => onChangeNewTopicPillar(e.target.value)}
              />
            </div>

            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-topic-account">
                Account Scope
              </label>
              <select
                id="aq-topic-account"
                className="aq-input"
                value={newTopicAccountScope}
                onChange={(e) => onChangeNewTopicAccountScope(e.target.value)}
              >
                <option value="SHARED">Shared (All Accounts)</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.handle}
                  </option>
                ))}
              </select>
            </div>

            <div className="aq-field">
              <label className="aq-label" htmlFor="aq-topic-tone">
                Tone / Slides
              </label>
              <div className="aq-inline-pair">
                <select
                  id="aq-topic-tone"
                  className="aq-input"
                  value={newTopicTone}
                  onChange={(e) => onChangeNewTopicTone(e.target.value)}
                >
                  {AUTO_QUEUE_TONE_CHOICES.map((tone) => (
                    <option key={tone} value={tone}>
                      {tone}
                    </option>
                  ))}
                </select>
                {newTopicFormat !== 'REPO_CARD_LEGACY' && (
                  <input
                    type="number"
                    min={SLIDE_COUNT_MIN}
                    max={SLIDE_COUNT_MAX}
                    aria-label="Slide count"
                    className="aq-input aq-input--num"
                    value={newTopicSlideCountDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setNewTopicSlideCountDraft(raw);
                      if (isValidSlideCountDraft(raw)) {
                        const parsed = Number.parseInt(raw.trim(), 10);
                        onChangeNewTopicSlideCount(parsed);
                        setNewTopicSlideError(null);
                      }
                    }}
                    onBlur={handleNewTopicSlideBlur}
                  />
                )}
              </div>
              {newTopicSlideError && (
                <p className="aq-topic-edit-error" role="alert">
                  {newTopicSlideError}
                </p>
              )}
            </div>
          </div>

          <div className="aq-field">
            <label className="aq-label" htmlFor="aq-bulk-topics">
              Add Topics (1 per line, case-insensitively deduped)
            </label>
            <textarea
              id="aq-bulk-topics"
              rows={3}
              className="aq-input aq-textarea"
              value={bulkTopicsText}
              onChange={(e) => onChangeBulkTopicsText(e.target.value)}
              placeholder={'Go context cancellation patterns\nPostgreSQL B-Tree vs GIN indexes'}
            />
          </div>

          <div className="aq-actions">
            <button
              type="submit"
              className="aq-btn aq-btn--primary aq-btn--sm"
              disabled={isAddingTopics}
            >
              {isAddingTopics ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Plus size={13} aria-hidden="true" />
              )}
              Add to Backlog
            </button>
            <input
              type="number"
              min={1}
              max={10}
              aria-label="Number of topics for Gemini to invent"
              className="aq-input aq-input--num"
              value={inventCount}
              onChange={(e) =>
                onChangeInventCount(
                  Math.min(10, Math.max(1, Number.parseInt(e.target.value, 10) || 1)),
                )
              }
            />
            <button
              type="button"
              className="aq-btn aq-btn--sm"
              disabled={isInventingTopics || isQuotaBlocked}
              onClick={() => onInventTopics(newTopicFormat, inventCount)}
              data-testid="aq-btn-invent-topics"
            >
              {isInventingTopics ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Wand2 size={13} aria-hidden="true" />
              )}
              {isQuotaBlocked
                ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
                : `Invent ${inventCount} Topics (Gemini)`}
            </button>
          </div>
        </form>
      </section>

      <div className="aq-filter-bar">
        <select
          className="aq-input aq-input--auto"
          aria-label="Filter topics by status"
          value={topicStatusFilter}
          onChange={(e) => onChangeTopicStatusFilter(e.target.value as AutoQueueTopicStatus | '')}
        >
          <option value="PENDING">Status: PENDING</option>
          <option value="USED">Status: USED</option>
          <option value="SKIPPED">Status: SKIPPED</option>
          <option value="">All statuses</option>
        </select>
        <select
          className="aq-input aq-input--auto"
          aria-label="Filter topics by deck format"
          value={topicFormatFilter}
          onChange={(e) => onChangeTopicFormatFilter(e.target.value as DeckFormat | '')}
        >
          <option value="">All formats</option>
          {DECK_FORMATS.map((fmt) => (
            <option key={fmt} value={fmt}>
              {fmt}
            </option>
          ))}
        </select>
        {(topicFormatFilter || topicStatusFilter !== 'PENDING') && (
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--ghost"
            onClick={() => {
              onChangeTopicFormatFilter('');
              onChangeTopicStatusFilter('PENDING');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="aq-topic-list">
        {isLoadingTopics ? (
          <div role="status" aria-busy="true" data-testid="aq-topics-skeleton" className="aq-topic-list">
            <span className="aq-sr-only">Loading topic backlog…</span>
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={`skel-topic-${idx}`} className="aq-skeleton-row" aria-hidden="true">
                <div className="aq-skeleton-stack">
                  <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--title" />
                  <div className="aq-skeleton aq-skeleton-line aq-skeleton-line--meta" />
                </div>
                <div className="aq-topic-actions">
                  <div className="aq-skeleton aq-skeleton-badge" />
                  <div className="aq-skeleton aq-skeleton-badge" />
                </div>
              </div>
            ))}
          </div>
        ) : topics.length === 0 ? (
          <div className="aq-empty-box">
            <span className="aq-muted">
              No topics match these filters. Non-repo slots alert loudly when empty.
            </span>
            {(topicFormatFilter || topicStatusFilter !== 'PENDING') && (
              <button
                type="button"
                className="aq-btn aq-btn--sm"
                onClick={() => {
                  onChangeTopicFormatFilter('');
                  onChangeTopicStatusFilter('PENDING');
                }}
              >
                Clear filter
              </button>
            )}
          </div>
        ) : (
          topics.map((item) => {
            const confirmingDel = confirmDeleteTopicId === item.id;
            const isEditing = editingTopicId === item.id && editDraft !== null;
            const isRowBusy = Boolean(busyTopicIds[item.id]);
            const pendingIdx = pendingIndexById.get(item.id);
            const isPending = item.status === 'PENDING' && pendingIdx !== undefined;
            const scopeLabel = item.instagramAccountId
              ? accountById.get(item.instagramAccountId)?.handle ||
                item.instagramAccountId.slice(0, 8)
              : 'Shared';
            const slideLabel =
              item.deckFormat === 'REPO_CARD_LEGACY'
                ? null
                : `${item.slideCount ?? 6} slides`;

            if (isEditing && editDraft) {
              const editIsLegacy = editDraft.deckFormat === 'REPO_CARD_LEGACY';
              const toneChoices = (AUTO_QUEUE_TONE_CHOICES as readonly string[]).includes(
                editDraft.tone,
              )
                ? AUTO_QUEUE_TONE_CHOICES
                : [editDraft.tone, ...AUTO_QUEUE_TONE_CHOICES];

              return (
                <div key={item.id} className="aq-topic-row aq-topic-row--editing">
                  <form
                    className="aq-topic-edit-form"
                    onSubmit={(e) => void handleSaveEdit(e, item)}
                    noValidate
                  >
                    <div className="aq-topic-edit-grid">
                      <div className="aq-field">
                        <label className="aq-label" htmlFor={`aq-edit-topic-${item.id}`}>
                          Topic Title
                        </label>
                        <input
                          id={`aq-edit-topic-${item.id}`}
                          className="aq-input"
                          value={editDraft.topic}
                          disabled={isRowBusy}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, topic: e.target.value } : prev,
                            )
                          }
                        />
                      </div>

                      <div className="aq-field">
                        <label className="aq-label" htmlFor={`aq-edit-pillar-${item.id}`}>
                          Pillar
                        </label>
                        <input
                          id={`aq-edit-pillar-${item.id}`}
                          className="aq-input"
                          value={editDraft.pillar}
                          disabled={isRowBusy}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, pillar: e.target.value } : prev,
                            )
                          }
                        />
                      </div>

                      <div className="aq-field">
                        <label className="aq-label" htmlFor={`aq-edit-tone-${item.id}`}>
                          Tone
                        </label>
                        <select
                          id={`aq-edit-tone-${item.id}`}
                          className="aq-input"
                          value={editDraft.tone}
                          disabled={isRowBusy}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev ? { ...prev, tone: e.target.value } : prev,
                            )
                          }
                        >
                          {toneChoices.map((tone) => (
                            <option key={tone} value={tone}>
                              {tone}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="aq-field">
                        <label className="aq-label" htmlFor={`aq-edit-format-${item.id}`}>
                          Format
                        </label>
                        <select
                          id={`aq-edit-format-${item.id}`}
                          className="aq-input"
                          value={editDraft.deckFormat}
                          disabled={isRowBusy}
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev
                                ? { ...prev, deckFormat: e.target.value as DeckFormat }
                                : prev,
                            )
                          }
                        >
                          {DECK_FORMATS.map((fmt) => (
                            <option key={fmt} value={fmt}>
                              {fmt}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="aq-field">
                        <label className="aq-label" htmlFor={`aq-edit-slides-${item.id}`}>
                          Slides
                        </label>
                        <input
                          id={`aq-edit-slides-${item.id}`}
                          type="number"
                          min={3}
                          max={10}
                          className="aq-input"
                          disabled={isRowBusy || editIsLegacy}
                          value={
                            editIsLegacy
                              ? ''
                              : Number.isFinite(editDraft.slideCount)
                                ? editDraft.slideCount
                                : ''
                          }
                          placeholder={editIsLegacy ? 'Auto' : '6'}
                          title={
                            editIsLegacy
                              ? 'Slide count is fixed for REPO_CARD_LEGACY decks.'
                              : 'Choose between 3 and 10 slides.'
                          }
                          onChange={(e) =>
                            setEditDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    slideCount: Number.parseInt(e.target.value, 10),
                                  }
                                : prev,
                            )
                          }
                        />
                      </div>
                    </div>

                    <div className="aq-topic-edit-footer">
                      <div>
                        {editError ? (
                          <p className="aq-topic-edit-error" role="alert">
                            {editError}
                          </p>
                        ) : (
                          <span className="aq-muted">
                            {scopeLabel} · {item.status}
                          </span>
                        )}
                      </div>
                      <div className="aq-actions">
                        <button
                          type="button"
                          className="aq-btn aq-btn--ghost aq-btn--sm"
                          disabled={isRowBusy}
                          onClick={cancelEditing}
                        >
                          <X size={12} aria-hidden="true" />
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="aq-btn aq-btn--primary aq-btn--sm"
                          disabled={isRowBusy}
                        >
                          {isRowBusy ? (
                            <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                          ) : (
                            <Check size={12} aria-hidden="true" />
                          )}
                          Save
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              );
            }

            return (
              <div key={item.id} className="aq-topic-row">
                <div className="aq-topic-info">
                  <span className="aq-topic-title">{item.topic}</span>
                  <span className="aq-muted aq-topic-meta">
                    {item.deckFormat} · {item.pillar || 'Go Bites'}
                    {item.tone ? ` · ${item.tone}` : ''}
                    {slideLabel ? ` · ${slideLabel}` : ''} · {scopeLabel} ·{' '}
                    {item.source === 'GEMINI_INVENTED' ? 'Gemini' : 'Manual'}
                  </span>
                </div>
                <div className="aq-topic-actions">
                  {isPending && (
                    <div className="aq-topic-reorder" aria-label="Reorder priority">
                      <button
                        type="button"
                        className="aq-btn aq-btn--ghost aq-btn--sm aq-topic-icon-btn"
                        disabled={!canReorder || isRowBusy || pendingIdx === 0}
                        aria-label={`Move topic "${item.topic}" up`}
                        title={
                          !canReorder
                            ? 'Priority reorder handler is unavailable.'
                            : pendingIdx === 0
                              ? 'Already highest priority'
                              : 'Move up in priority'
                        }
                        onClick={() => void handleMoveTopic(item, -1)}
                      >
                        <ArrowUp size={12} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="aq-btn aq-btn--ghost aq-btn--sm aq-topic-icon-btn"
                        disabled={
                          !canReorder ||
                          isRowBusy ||
                          pendingIdx === pendingTopics.length - 1
                        }
                        aria-label={`Move topic "${item.topic}" down`}
                        title={
                          !canReorder
                            ? 'Priority reorder handler is unavailable.'
                            : pendingIdx === pendingTopics.length - 1
                              ? 'Already lowest priority'
                              : 'Move down in priority'
                        }
                        onClick={() => void handleMoveTopic(item, 1)}
                      >
                        <ArrowDown size={12} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                  <span
                    className={`aq-badge ${item.status === 'PENDING' ? 'aq-badge--success' : 'aq-badge--neutral'}`}
                  >
                    {item.status}
                  </span>
                  <button
                    type="button"
                    className="aq-btn aq-btn--sm"
                    disabled={!canEdit || isRowBusy}
                    aria-label={`Edit topic "${item.topic}"`}
                    title={canEdit ? 'Edit topic inline' : 'Topic editing handler is unavailable.'}
                    onClick={() => startEditing(item)}
                  >
                    <Pencil size={12} aria-hidden="true" />
                    Edit
                  </button>
                  {item.status !== 'PENDING' && (
                    <button
                      type="button"
                      className="aq-btn aq-btn--sm"
                      title="Return to PENDING"
                      aria-label={`Return topic "${item.topic}" to PENDING`}
                      disabled={isRowBusy}
                      onClick={() => onRestoreTopic(item.id)}
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                    </button>
                  )}
                  {confirmingDel ? (
                    <>
                      <button
                        type="button"
                        className="aq-btn aq-btn--danger aq-btn--sm"
                        disabled={isRowBusy}
                        onClick={() => onDeleteTopic(item.id)}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="aq-btn aq-btn--ghost aq-btn--sm"
                        disabled={isRowBusy}
                        onClick={() => onRequestDeleteConfirm(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="aq-btn aq-btn--ghost aq-btn--sm"
                      disabled={isRowBusy}
                      onClick={() => onRequestDeleteConfirm(item.id)}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
