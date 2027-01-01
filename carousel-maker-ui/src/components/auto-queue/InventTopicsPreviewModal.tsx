import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, RefreshCw, Save, Sparkles, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { InventedTopicItem } from '../../services/autoQueueApi';
import type { DeckFormat } from '../../services/instaApi';
import { formatCountdownSeconds, formatShortDeckLabel } from '../../utils/autoQueueHelpers';
import '../../styles/auto-queue-v2-backlog.css';

interface InventPreviewDraftItem extends InventedTopicItem {
  clientId: string;
  selected: boolean;
}

export interface InventTopicsPreviewModalProps {
  isOpen: boolean;
  items: readonly InventedTopicItem[];
  deckFormat?: DeckFormat;
  pillar?: string;
  tone?: string;
  isLoading?: boolean;
  isSaving?: boolean;
  isQuotaBlocked?: boolean;
  retryCountdownSeconds?: number;
  errorMessage?: string | null;
  onClose: () => void;
  onRegenerate?: () => Promise<void> | void;
  onSaveSelected: (items: InventedTopicItem[]) => Promise<void> | void;
}

export default function InventTopicsPreviewModal({
  isOpen,
  items,
  deckFormat,
  pillar,
  tone,
  isLoading = false,
  isSaving = false,
  isQuotaBlocked = false,
  retryCountdownSeconds = 0,
  errorMessage = null,
  onClose,
  onRegenerate,
  onSaveSelected,
}: InventTopicsPreviewModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const [drafts, setDrafts] = useState<InventPreviewDraftItem[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    setDrafts(
      items.map((item, idx) => ({
        ...item,
        clientId: `${idx}-${item.deckFormat}-${item.topic.slice(0, 24)}`,
        selected: true,
      })),
    );
  }, [isOpen, items]);

  useDialogFocus({
    isOpen,
    dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: () => {
      if (!isSaving) onClose();
    },
  });

  const selectedDrafts = useMemo(
    () => drafts.filter((item) => item.selected),
    [drafts],
  );
  const selectedCount = selectedDrafts.length;
  const hasBlankSelectedTitle = selectedDrafts.some((item) => !item.topic.trim());
  const allSelected = drafts.length > 0 && selectedCount === drafts.length;

  if (!isOpen) return null;

  const toggleItem = (clientId: string) => {
    setDrafts((prev) =>
      prev.map((item) =>
        item.clientId === clientId ? { ...item, selected: !item.selected } : item,
      ),
    );
  };

  const updateTitle = (clientId: string, topic: string) => {
    setDrafts((prev) =>
      prev.map((item) => (item.clientId === clientId ? { ...item, topic } : item)),
    );
  };

  const toggleAll = () => {
    const nextValue = !allSelected;
    setDrafts((prev) => prev.map((item) => ({ ...item, selected: nextValue })));
  };

  const handleSave = () => {
    if (selectedCount === 0 || hasBlankSelectedTitle || isLoading || isSaving) return;
    const payload: InventedTopicItem[] = selectedDrafts.map((item) => ({
      topic: item.topic.trim(),
      pillar: item.pillar,
      tone: item.tone,
      deckFormat: item.deckFormat,
      slideCount: item.slideCount,
      savedTopicId: null,
    }));
    void onSaveSelected(payload);
  };

  const contextSummary = [
    deckFormat ? formatShortDeckLabel(deckFormat) : null,
    pillar || null,
    tone || null,
  ]
    .filter(Boolean)
    .join(' · ');

  const modalNode = (
    <div
      className="aq-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="aq-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid="aq-invent-preview-modal"
      >
        <div className="aq-modal-head">
          <div className="aq-modal-title-group">
            <h2 id={titleId} className="aq-modal-title">
              <Sparkles size={16} aria-hidden="true" />
              Review Gemini Topic Suggestions
            </h2>
            {contextSummary && <span className="aq-muted">{contextSummary}</span>}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="aq-btn aq-btn--ghost aq-btn--sm"
            aria-label="Close preview modal without saving"
            disabled={isSaving}
            onClick={onClose}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="aq-modal-body">
          {isQuotaBlocked && (
            <div className="aq-banner aq-banner--warn aq-banner--full" role="status">
              <div className="aq-banner-body">
                <strong>
                  <AlertTriangle size={14} aria-hidden="true" />
                  Gemini quota reached — preview kept open
                </strong>
                <span>
                  Wait before regenerating: retry in{' '}
                  <strong className="aq-mono">
                    {formatCountdownSeconds(retryCountdownSeconds)}
                  </strong>
                  . You can still edit and save existing suggestions.
                </span>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="aq-banner aq-banner--err aq-banner--full" role="alert">
              <div className="aq-banner-body">
                <strong>
                  <AlertTriangle size={14} aria-hidden="true" />
                  {errorMessage}
                </strong>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="aq-invent-empty">
              <Loader2 size={20} className="auto-icon-spin" aria-hidden="true" />
              <span className="aq-muted">Generating fresh topic suggestions…</span>
            </div>
          ) : drafts.length === 0 ? (
            <div className="aq-invent-empty">
              <span className="aq-muted">
                No unique topic suggestions were returned. Nothing was added to your backlog.
              </span>
              {onRegenerate && (
                <button
                  type="button"
                  className="aq-btn aq-btn--sm"
                  disabled={isQuotaBlocked || isSaving}
                  onClick={() => void onRegenerate()}
                >
                  <RefreshCw size={13} aria-hidden="true" />
                  {isQuotaBlocked
                    ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
                    : 'Try again'}
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="aq-invent-toolbar">
                <span className="aq-muted">
                  Nothing is saved until you confirm. Uncheck items to skip or edit titles inline.
                </span>
                <button
                  type="button"
                  className="aq-btn aq-btn--ghost aq-btn--sm"
                  disabled={isSaving}
                  onClick={toggleAll}
                >
                  {allSelected ? 'Unselect all' : 'Select all'}
                </button>
              </div>

              <div className="aq-invent-list">
                {drafts.map((item, idx) => {
                  const isBlank = item.selected && !item.topic.trim();
                  const slideSummary =
                    item.deckFormat === 'REPO_CARD_LEGACY'
                      ? 'Auto repo deck'
                      : `${item.slideCount} slides`;
                  return (
                    <div
                      key={item.clientId}
                      className={`aq-invent-item${item.selected ? '' : ' aq-invent-item--unchecked'}${isBlank ? ' aq-invent-item--invalid' : ''}`}
                    >
                      <input
                        type="checkbox"
                        className="aq-invent-check"
                        checked={item.selected}
                        disabled={isSaving}
                        aria-label={`Select suggestion ${idx + 1}`}
                        onChange={() => toggleItem(item.clientId)}
                      />
                      <div className="aq-invent-item-body">
                        <input
                          type="text"
                          className="aq-input"
                          value={item.topic}
                          disabled={isSaving}
                          aria-label={`Topic title for suggestion ${idx + 1}`}
                          placeholder="Enter topic title…"
                          onChange={(e) => updateTitle(item.clientId, e.target.value)}
                        />
                        <div className="aq-invent-meta">
                          <span>{formatShortDeckLabel(item.deckFormat)}</span>
                          <span>·</span>
                          <span>{item.pillar || 'Go Bites'}</span>
                          <span>·</span>
                          <span>{item.tone || 'educational'}</span>
                          <span>·</span>
                          <span>{slideSummary}</span>
                        </div>
                        {isBlank && (
                          <p className="aq-topic-edit-error" role="alert">
                            Topic title cannot be blank for a selected suggestion.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="aq-modal-foot">
          <div className="aq-actions">
            {onRegenerate && (
              <button
                type="button"
                className="aq-btn aq-btn--sm"
                disabled={isLoading || isSaving || isQuotaBlocked}
                onClick={() => void onRegenerate()}
                data-testid="aq-invent-modal-regenerate"
              >
                {isLoading ? (
                  <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw size={13} aria-hidden="true" />
                )}
                {isQuotaBlocked
                  ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
                  : 'Regenerate'}
              </button>
            )}
          </div>

          <div className="aq-actions">
            <button
              type="button"
              className="aq-btn aq-btn--ghost aq-btn--sm"
              disabled={isSaving}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="aq-btn aq-btn--primary aq-btn--sm"
              disabled={selectedCount === 0 || hasBlankSelectedTitle || isLoading || isSaving}
              onClick={handleSave}
              data-testid="aq-invent-modal-save"
            >
              {isSaving ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Save size={13} aria-hidden="true" />
              )}
              {selectedCount === 1
                ? 'Save 1 Selected Topic'
                : `Save ${selectedCount} Selected Topics`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
