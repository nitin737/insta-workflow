import { useEffect, useMemo, useState } from 'react';
import { Button, Select, TextInput } from '@mantine/core';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  regenerateAutoQueueSlot,
  type AutoQueueSchedule,
  type AutoQueueSlot,
} from '../../services/autoQueueApi';
import { approveCarouselJob, type DeckFormat } from '../../services/instaApi';
import {
  ALL_AUTO_QUEUE_DECK_FORMATS,
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  formatClockInZone,
  formatShortDeckLabel,
} from '../../utils/autoQueueHelpers';
import {
  getTimeZoneShortLabel,
  resolveSlotTimezone,
} from '../../utils/autoQueueTimezoneHelpers';
import {
  INBOX_STATUS_FILTER_OPTIONS,
  formatDateWindowLabel,
  hasActiveInboxFilters,
  runBatchSlotOperation,
  selectBatchApprovableSlots,
  selectBatchRetryableSlots,
  type AutoQueueDateWindow,
  type AutoQueueWindowSpan,
  type BatchSlotOperationResult,
  type BatchSlotProgress,
  type InboxFiltersState,
  type InboxStatusFilter,
} from '../../utils/autoQueueInboxHelpers';
import '../../styles/auto-queue-v2-inbox.css';

export interface InboxWindowControlsProps {
  window: AutoQueueDateWindow;
  onShift: (direction: -1 | 1) => void;
  onToday: () => void;
  onChangeSpan: (span: AutoQueueWindowSpan) => void;
  disabled?: boolean;
}

export interface InboxFiltersBarProps {
  filters: InboxFiltersState;
  statusCounts: Readonly<Record<InboxStatusFilter, number>>;
  availableDeckFormats?: readonly string[];
  onChangeFilters: (next: InboxFiltersState) => void;
  onClearFilters: () => void;
  windowControls?: InboxWindowControlsProps;
  filteredSlots?: readonly AutoQueueSlot[];
  nowMs?: number;
  onBatchComplete?: (action: 'approve' | 'retry', result: BatchSlotOperationResult) => void;
  approveWorker?: (slot: AutoQueueSlot) => Promise<unknown>;
  retryWorker?: (slot: AutoQueueSlot) => Promise<unknown>;
  scheduleByAccountId?: ReadonlyMap<string, AutoQueueSchedule>;
  defaultTimeZone?: string;
  disabled?: boolean;
}

const EMPTY_SCHEDULE_MAP: ReadonlyMap<string, AutoQueueSchedule> = new Map();

type PendingBatchAction = 'approve' | 'retry' | null;

interface BatchSummaryState {
  action: 'approve' | 'retry';
  result: BatchSlotOperationResult;
}

export default function InboxFiltersBar({
  filters,
  statusCounts,
  availableDeckFormats = ALL_AUTO_QUEUE_DECK_FORMATS,
  onChangeFilters,
  onClearFilters,
  windowControls,
  filteredSlots = [],
  nowMs,
  onBatchComplete,
  approveWorker,
  retryWorker,
  scheduleByAccountId = EMPTY_SCHEDULE_MAP,
  defaultTimeZone = DEFAULT_AUTO_QUEUE_TIMEZONE,
  disabled = false,
}: InboxFiltersBarProps) {
  const [confirmAction, setConfirmAction] = useState<PendingBatchAction>(null);
  const [batchRunning, setBatchRunning] = useState<PendingBatchAction>(null);
  const [batchProgress, setBatchProgress] = useState<BatchSlotProgress | null>(null);
  const [batchSummary, setBatchSummary] = useState<BatchSummaryState | null>(null);

  const filtersActive = hasActiveInboxFilters(filters);

  const approvableSlots = useMemo(
    () => selectBatchApprovableSlots(filteredSlots, nowMs),
    [filteredSlots, nowMs],
  );
  const retryableSlots = useMemo(
    () => selectBatchRetryableSlots(filteredSlots),
    [filteredSlots],
  );

  const showApproveBatch = approvableSlots.length >= 2;
  const showRetryBatch = retryableSlots.length >= 1;
  const showBatchBar =
    showApproveBatch || showRetryBatch || batchRunning !== null || batchSummary !== null;

  useEffect(() => {
    setConfirmAction(null);
  }, [filters.deckFormat, filters.query, filters.status]);

  useEffect(() => {
    if (
      (confirmAction === 'approve' && !showApproveBatch) ||
      (confirmAction === 'retry' && !showRetryBatch)
    ) {
      setConfirmAction(null);
    }
  }, [confirmAction, showApproveBatch, showRetryBatch]);

  const formatSlotLabel = (slot: AutoQueueSlot): string => {
    const slotTz = resolveSlotTimezone(slot, scheduleByAccountId, defaultTimeZone);
    const tzLabel = getTimeZoneShortLabel(slotTz, slot.scheduledAt);
    return `${slot.accountHandle || slot.instagramAccountId.slice(0, 8)} · ${formatClockInZone(slot.scheduledAt, slotTz)} ${tzLabel}`;
  };

  const executeBatch = async (action: 'approve' | 'retry') => {
    const targets = action === 'approve' ? approvableSlots : retryableSlots;
    if (targets.length === 0) {
      setConfirmAction(null);
      return;
    }

    setConfirmAction(null);
    setBatchSummary(null);
    setBatchRunning(action);
    setBatchProgress({ completed: 0, total: targets.length, slotId: targets[0].id });

    const worker =
      action === 'approve'
        ? (approveWorker ??
          ((slot: AutoQueueSlot) => {
            const jobId = slot.job?.jobId ?? slot.jobId;
            if (!jobId) {
              return Promise.reject(new Error('Slot has no linked job ID.'));
            }
            return approveCarouselJob(jobId, null);
          }))
        : (retryWorker ?? ((slot: AutoQueueSlot) => regenerateAutoQueueSlot(slot.id)));

    const result = await runBatchSlotOperation(targets, worker, {
      onProgress: (progress) => setBatchProgress(progress),
      formatLabel: formatSlotLabel,
    });

    setBatchRunning(null);
    setBatchProgress(null);
    setBatchSummary({ action, result });
    onBatchComplete?.(action, result);
  };

  return (
    <div className="aq-filters-bar" data-testid="aq-inbox-filters-bar">
      {windowControls && (
        <div className="aq-window-controls" aria-label="Date window controls">
          <button
            type="button"
            className="aq-btn aq-btn--sm"
            disabled={windowControls.disabled}
            onClick={() => windowControls.onShift(-1)}
            data-testid="aq-window-prev"
          >
            <ChevronLeft size={13} aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--ghost"
            disabled={windowControls.disabled}
            onClick={windowControls.onToday}
            data-testid="aq-window-today"
          >
            Today
          </button>
          <button
            type="button"
            className="aq-btn aq-btn--sm"
            disabled={windowControls.disabled}
            onClick={() => windowControls.onShift(1)}
            data-testid="aq-window-next"
          >
            Next
            <ChevronRight size={13} aria-hidden="true" />
          </button>
          <span className="aq-window-label" data-testid="aq-window-label">
            {formatDateWindowLabel(windowControls.window)}
          </span>
          <Select
            size="xs"
            w={130}
            aria-label="Date window span"
            allowDeselect={false}
            value={windowControls.window.span}
            disabled={windowControls.disabled}
            data={[
              { value: '10d', label: '10d (-3/+7)' },
              { value: '14d', label: '14d (0/+14)' },
            ]}
            onChange={(val) =>
              windowControls.onChangeSpan(val === '14d' ? '14d' : '10d')
            }
            data-testid="aq-window-span"
          />
        </div>
      )}

      <div className="aq-filter-chips" role="group" aria-label="Filter slots by status">
        {INBOX_STATUS_FILTER_OPTIONS.map((option) => {
          const isActive = filters.status === option.value;
          const modifier =
            option.value === 'OVERDUE'
              ? ' aq-filter-chip--overdue'
              : option.value === 'ERROR'
                ? ' aq-filter-chip--error'
                : option.value === 'APPROVED'
                  ? ' aq-filter-chip--approved'
                  : option.value === 'PUBLISHED'
                    ? ' aq-filter-chip--published'
                    : '';
          return (
            <button
              key={option.value}
              type="button"
              className={`aq-filter-chip${modifier}${isActive ? ' active' : ''}`}
              aria-pressed={isActive}
              onClick={() => onChangeFilters({ ...filters, status: option.value })}
              data-testid={`aq-filter-status-${option.value.toLowerCase()}`}
            >
              <span>{option.label}</span>
              <span className="aq-filter-count">{statusCounts[option.value] ?? 0}</span>
            </button>
          );
        })}
      </div>

      <div className="aq-filter-controls-row">
        <TextInput
          size="xs"
          type="search"
          style={{ flex: 1, minWidth: 200 }}
          leftSection={<Search size={13} aria-hidden="true" />}
          value={filters.query}
          onChange={(e) => onChangeFilters({ ...filters, query: e.currentTarget.value })}
          placeholder="Search topic, @handle, or pillar…"
          aria-label="Search slots by topic, handle, or pillar"
          data-testid="aq-filter-search"
        />

        <Select
          size="xs"
          w={160}
          allowDeselect={false}
          value={filters.deckFormat}
          onChange={(val) => onChangeFilters({ ...filters, deckFormat: val ?? 'ALL' })}
          aria-label="Filter slots by deck format"
          data-testid="aq-filter-format"
          data={[
            { value: 'ALL', label: 'All formats' },
            ...availableDeckFormats.map((fmt) => ({
              value: fmt,
              label: formatShortDeckLabel(fmt as DeckFormat),
            })),
          ]}
        />

        {filtersActive && (
          <Button
            size="xs"
            variant="subtle"
            leftSection={<X size={12} aria-hidden="true" />}
            onClick={onClearFilters}
            data-testid="aq-clear-filters"
          >
            Clear filters
          </Button>
        )}
      </div>

      {showBatchBar && (
        <div className="aq-batch-bar">
          <div className="aq-batch-actions-row">
            {showApproveBatch && (
              <button
                type="button"
                className="aq-btn aq-btn--sm aq-btn--primary"
                disabled={disabled || batchRunning !== null}
                onClick={() => setConfirmAction('approve')}
                data-testid="aq-batch-approve-btn"
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                Approve Ready ({approvableSlots.length})
              </button>
            )}

            {showRetryBatch && (
              <button
                type="button"
                className="aq-btn aq-btn--sm"
                disabled={disabled || batchRunning !== null}
                onClick={() => setConfirmAction('retry')}
                data-testid="aq-batch-retry-btn"
              >
                <RotateCcw size={13} aria-hidden="true" />
                Retry Failed ({retryableSlots.length})
              </button>
            )}

            {batchRunning && batchProgress && (
              <span className="aq-batch-progress" role="status" aria-live="polite">
                <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                {batchRunning === 'approve' ? 'Approving' : 'Retrying'} {batchProgress.completed} /{' '}
                {batchProgress.total}
              </span>
            )}
          </div>

          {confirmAction === 'approve' && batchRunning === null && (
            <div className="aq-batch-confirm" role="region" aria-label="Confirm batch approve">
              <span>
                Approve <strong>{approvableSlots.length}</strong> scheduled slots? Overdue, error,
                and already-approved slots are excluded.
              </span>
              <div className="aq-actions">
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--primary"
                  onClick={() => void executeBatch('approve')}
                  data-testid="aq-batch-approve-confirm"
                >
                  Confirm Approve ({approvableSlots.length})
                </button>
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--ghost"
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {confirmAction === 'retry' && batchRunning === null && (
            <div
              className="aq-batch-confirm aq-batch-confirm--warn"
              role="region"
              aria-label="Confirm batch retry"
            >
              <span>
                Retry <strong>{retryableSlots.length}</strong> failed slots? Approved, publishing,
                and published jobs are excluded.
              </span>
              <div className="aq-actions">
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--warn"
                  onClick={() => void executeBatch('retry')}
                  data-testid="aq-batch-retry-confirm"
                >
                  Confirm Retry ({retryableSlots.length})
                </button>
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--ghost"
                  onClick={() => setConfirmAction(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {batchSummary && (
            <div
              className={`aq-batch-summary${batchSummary.result.failed.length > 0 ? ' aq-batch-summary--partial' : ''}`}
              role="status"
              aria-live="polite"
              data-testid="aq-batch-summary"
            >
              <div className="aq-batch-summary-head">
                <span>
                  {batchSummary.action === 'approve' ? 'Batch approve' : 'Batch retry'} complete:{' '}
                  <strong>{batchSummary.result.succeededIds.length}</strong> succeeded
                  {batchSummary.result.failed.length > 0
                    ? `, ${batchSummary.result.failed.length} failed (successes kept).`
                    : '.'}
                </span>
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--ghost"
                  onClick={() => setBatchSummary(null)}
                >
                  Dismiss
                </button>
              </div>
              {batchSummary.result.failed.length > 0 && (
                <ul className="aq-batch-failure-list">
                  {batchSummary.result.failed.map((failure) => (
                    <li key={failure.slotId}>
                      <strong>{failure.label}:</strong> {failure.error}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
