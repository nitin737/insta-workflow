import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Plus,
  RotateCcw,
  Settings,
  Wand2,
  X,
} from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { AutoQueueSchedule, AutoQueueSlot } from '../../services/autoQueueApi';
import {
  approveCarouselJob,
  type DeckFormat,
  type InstagramAccount,
} from '../../services/instaApi';
import {
  inventAndGenerateAutoQueueSlot,
  regenerateAutoQueueSlot,
} from '../../services/autoQueueApi';
import {
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  formatClockInZone,
  formatCountdownSeconds,
  formatShortDeckLabel,
  formatSlotLocalTimeIfDifferent,
  getAccountHealthDotClass,
  getSlotMutationBlockedReason,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
  isSlotActionBlockedByJobStatus,
  type BroadcastMatrixRow,
} from '../../utils/autoQueueHelpers';
import {
  computeNextGridFocusIndex,
  getTodayYmdInZone,
  isOverdueAwaitingSlot,
  isPastEmptyMatrixRow,
} from '../../utils/autoQueueInboxHelpers';
import {
  formatApproveButtonLabel,
  getTimeZoneShortLabel,
  isSameTimeZone,
  resolveSlotTimezone,
} from '../../utils/autoQueueTimezoneHelpers';
import SlotReviewPane, { SlotBadge } from './SlotReviewPane';
import '../../styles/auto-queue-v2-inbox.css';

export interface BroadcastGridProps {
  visibleAccounts: readonly InstagramAccount[];
  broadcastRows: readonly BroadcastMatrixRow<AutoQueueSlot>[];
  accountById: ReadonlyMap<string, InstagramAccount>;
  scheduleByAccountId: ReadonlyMap<string, AutoQueueSchedule>;
  brandKitNameById: ReadonlyMap<string, string>;
  browserTimeZone: string;
  awaitingCount: number;
  overdueCount: number;
  scheduledApprovedCount: number;
  blockedCount: number;
  selectedSlot: AutoQueueSlot | null;
  gridDrawerOpen: boolean;
  onOpenGridSlotDrawer: (slotId: string) => void;
  onCloseGridDrawer: () => void;
  onOpenAccountSchedule: (accountId: string) => void;
  onTriggerAccountForDate: (accountId: string, dateKey: string, cellKey: string) => void;
  busyTriggerCells: Readonly<Record<string, boolean>>;
  isTriggering: boolean;
  busySlotIds: Readonly<Record<string, string>>;
  slideIdx: number;
  onChangeSlideIdx: (nextIdx: number) => void;
  copiedSlotId: string | null;
  isQuotaBlocked: boolean;
  retryCountdownSeconds: number;
  confirmSkipSlotId: string | null;
  onRequestSkipConfirm: (slotId: string | null) => void;
  onCopyCaption: (slot: AutoQueueSlot) => void;
  onJumpToBacklog: (format: DeckFormat | '') => void;
  onOpenAccountsModal: () => void;
  onRunSlotAction: (
    slot: AutoQueueSlot,
    label: string,
    fn: () => Promise<unknown>,
    okMsg: string,
  ) => Promise<boolean>;
  onApproveSlot?: (slot: AutoQueueSlot) => void;
  activeTimeZone?: string;
  todayYmd?: string;
  cornerLabel?: string;
  cornerTitle?: string;
  filtersBar?: ReactNode;
  isFiltered?: boolean;
  onClearFilters?: () => void;
}

export default function BroadcastGrid({
  visibleAccounts,
  broadcastRows,
  accountById,
  scheduleByAccountId,
  brandKitNameById,
  browserTimeZone,
  awaitingCount,
  overdueCount,
  scheduledApprovedCount,
  blockedCount,
  selectedSlot,
  gridDrawerOpen,
  onOpenGridSlotDrawer,
  onCloseGridDrawer,
  onOpenAccountSchedule,
  onTriggerAccountForDate,
  busyTriggerCells,
  isTriggering,
  busySlotIds,
  slideIdx,
  onChangeSlideIdx,
  copiedSlotId,
  isQuotaBlocked,
  retryCountdownSeconds,
  confirmSkipSlotId,
  onRequestSkipConfirm,
  onCopyCaption,
  onJumpToBacklog,
  onOpenAccountsModal,
  onRunSlotAction,
  onApproveSlot,
  activeTimeZone = DEFAULT_AUTO_QUEUE_TIMEZONE,
  todayYmd,
  cornerLabel = 'Night-before run',
  cornerTitle,
  filtersBar,
  isFiltered = false,
  onClearFilters,
}: BroadcastGridProps) {
  const gridDrawerRef = useRef<HTMLDivElement | null>(null);
  const gridDrawerCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const isDrawerVisible = gridDrawerOpen && Boolean(selectedSlot);
  const [showPastEmpty, setShowPastEmpty] = useState(false);
  const [focusedSlotId, setFocusedSlotId] = useState<string | null>(null);

  const activeZoneLabel = getTimeZoneShortLabel(activeTimeZone);
  const resolvedCornerTitle = cornerTitle ?? `${activeZoneLabel} Slots`;
  const resolvedTodayYmd = todayYmd ?? getTodayYmdInZone(activeTimeZone);

  const pastEmptyCount = useMemo(
    () => broadcastRows.filter((row) => isPastEmptyMatrixRow(row, resolvedTodayYmd)).length,
    [broadcastRows, resolvedTodayYmd],
  );

  const visibleRows = useMemo(
    () =>
      showPastEmpty
        ? broadcastRows
        : broadcastRows.filter((row) => !isPastEmptyMatrixRow(row, resolvedTodayYmd)),
    [broadcastRows, resolvedTodayYmd, showPastEmpty],
  );

  const orderedSlots = useMemo(() => {
    const list: AutoQueueSlot[] = [];
    for (const row of visibleRows) {
      for (const acc of visibleAccounts) {
        const slot = row.slotsByAccount[acc.id];
        if (slot) list.push(slot);
      }
    }
    return list;
  }, [visibleAccounts, visibleRows]);

  useEffect(() => {
    if (isDrawerVisible || orderedSlots.length === 0) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.closest('[contenteditable="true"]') ||
          target.closest('[role="dialog"]')
        ) {
          return;
        }
      }

      const key = event.key;
      const lower = key.toLowerCase();

      if (lower === 'j' || lower === 'k' || key === 'ArrowDown' || key === 'ArrowUp') {
        const currentIndex = focusedSlotId
          ? orderedSlots.findIndex((item) => item.id === focusedSlotId)
          : -1;
        const nextIndex = computeNextGridFocusIndex(currentIndex, orderedSlots.length, key);
        if (nextIndex >= 0 && nextIndex < orderedSlots.length) {
          event.preventDefault();
          const nextSlot = orderedSlots[nextIndex];
          setFocusedSlotId(nextSlot.id);
          const el = document.querySelector(`[data-testid="aq-grid-cell-${nextSlot.id}"]`);
          if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({ block: 'nearest' });
          }
        }
        return;
      }

      if (key === 'Enter' && focusedSlotId) {
        const focusedSlot = orderedSlots.find((item) => item.id === focusedSlotId);
        if (focusedSlot && target?.tagName !== 'BUTTON' && target?.tagName !== 'A') {
          event.preventDefault();
          onOpenGridSlotDrawer(focusedSlot.id);
        }
        return;
      }

      if (lower === 'a' && focusedSlotId) {
        const focusedSlot = orderedSlots.find((item) => item.id === focusedSlotId);
        if (
          focusedSlot?.job?.status === 'COMPLETED' &&
          !isErrorAutoQueueSlot(focusedSlot) &&
          !busySlotIds[focusedSlot.id]
        ) {
          event.preventDefault();
          if (onApproveSlot) {
            onApproveSlot(focusedSlot);
          } else {
            const overdue = isOverdueAwaitingSlot(focusedSlot);
            const slotTz = resolveSlotTimezone(focusedSlot, scheduleByAccountId, activeTimeZone);
            const tzLabel = getTimeZoneShortLabel(slotTz, focusedSlot.scheduledAt);
            const jobId = focusedSlot.job.jobId;
            void onRunSlotAction(
              focusedSlot,
              'Approving',
              () => approveCarouselJob(jobId, null),
              overdue
                ? 'Approved — overdue slot will publish immediately on next tick.'
                : `Approved — queued to publish at scheduled ${tzLabel} time.`,
            );
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    activeTimeZone,
    busySlotIds,
    focusedSlotId,
    isDrawerVisible,
    onApproveSlot,
    onOpenGridSlotDrawer,
    onRunSlotAction,
    orderedSlots,
    scheduleByAccountId,
  ]);

  useDialogFocus({
    isOpen: isDrawerVisible,
    dialogRef: gridDrawerRef,
    initialFocusRef: gridDrawerCloseBtnRef,
    onEscape: onCloseGridDrawer,
  });

  return (
    <>
      {filtersBar}

      <div className="aq-kpi-row">
        <div className="aq-kpi">
          <span className="aq-kpi-label">Awaiting Approval</span>
          <span className="aq-kpi-val aq-kpi-val--warn">{awaitingCount}</span>
        </div>
        <div className="aq-kpi">
          <span className="aq-kpi-label">Overdue (Pub Now)</span>
          <span className="aq-kpi-val aq-kpi-val--warn">{overdueCount}</span>
        </div>
        <div className="aq-kpi">
          <span className="aq-kpi-label">Approved · Sched*</span>
          <span className="aq-kpi-val aq-kpi-val--sched">{scheduledApprovedCount}</span>
        </div>
        <div className="aq-kpi">
          <span className="aq-kpi-label">Blocked / Failed</span>
          <span className="aq-kpi-val aq-kpi-val--danger">{blockedCount}</span>
        </div>
      </div>

      {pastEmptyCount > 0 && (
        <div className="aq-past-empty-toggle-row">
          <button
            type="button"
            className="aq-btn aq-btn--sm aq-btn--ghost"
            onClick={() => setShowPastEmpty((prev) => !prev)}
            data-testid="aq-toggle-past-empty"
          >
            {showPastEmpty
              ? `Hide past empty slots (${pastEmptyCount})`
              : `Show past empty slots (${pastEmptyCount})`}
          </button>
        </div>
      )}

      {visibleRows.length === 0 && isFiltered ? (
        <div className="aq-empty-box" data-testid="aq-filtered-empty">
          <span className="aq-badge aq-badge--neutral">0 MATCHES</span>
          <h3>No slots match your filters</h3>
          <p className="aq-muted aq-empty-desc">
            Try widening your status, format, or search query to see scheduled slots.
          </p>
          {onClearFilters && (
            <button
              type="button"
              className="aq-btn aq-btn--sm"
              onClick={onClearFilters}
              data-testid="aq-filtered-empty-clear"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="aq-bcast-wrap" data-testid="aq-broadcast-grid">
        <div
          className="aq-bcast-grid"
          style={{
            gridTemplateColumns: `136px repeat(${Math.max(1, visibleAccounts.length)}, minmax(260px, 1fr))`,
          }}
        >
          <div className="aq-bcast-corner">
            <span className="aq-kpi-label">{resolvedCornerTitle}</span>
            <span className="aq-muted">{cornerLabel}</span>
          </div>

          {visibleAccounts.map((acc) => {
            const sched = scheduleByAccountId.get(acc.id);
            const kitName = sched?.brandKitId ? brandKitNameById.get(sched.brandKitId) : null;
            const colHealthClass =
              acc.status === 'EXPIRED' || acc.status === 'DISCONNECTED'
                ? 'aq-bcast-col-head--expired'
                : acc.status === 'EXPIRING_SOON'
                  ? 'aq-bcast-col-head--expiring'
                  : '';

            return (
              <div
                key={acc.id}
                className={`aq-bcast-col-head${colHealthClass ? ` ${colHealthClass}` : ''}`}
              >
                <div className="aq-bcast-col-info">
                  <div className="aq-bcast-col-handle">
                    <span className={`aq-dot ${getAccountHealthDotClass(acc.status)}`} />
                    <span>{acc.handle}</span>
                  </div>
                  <div className="aq-bcast-col-meta aq-mono">
                    {sched
                      ? `${sched.enabled ? 'ON' : 'PAUSED'} · ${sched.generateAtTime} ${getTimeZoneShortLabel(sched.timezone)} · Step #${sched.rotationCursor + 1}/${Math.max(1, sched.rotation.length)}${kitName ? ` · ${kitName}` : ''}`
                      : 'No schedule configured'}
                  </div>
                </div>
                <button
                  type="button"
                  className="aq-btn aq-btn--sm aq-btn--ghost"
                  onClick={() => onOpenAccountSchedule(acc.id)}
                >
                  <Settings size={12} aria-hidden="true" />
                  Schedule
                </button>
              </div>
            );
          })}

          {visibleRows.map((row) => {
            const rowZoneLabel = getTimeZoneShortLabel(
              activeTimeZone,
              row.sampleIso ?? undefined,
            );
            const localRowTime =
              row.sampleIso && !isSameTimeZone(browserTimeZone, activeTimeZone)
                ? formatSlotLocalTimeIfDifferent(row.sampleIso, browserTimeZone, activeTimeZone)
                : null;
            return [
              <div
                key={`${row.key}-time`}
                className={`aq-bcast-time-cell${row.isPastDate ? ' aq-bcast-time-cell--past' : ''}`}
              >
                <span className="aq-mono aq-bcast-time-main">
                  {row.time24h} {rowZoneLabel}
                </span>
                <span className="aq-bcast-time-day">{row.dayLabel}</span>
                {row.utcLabel && <span className="aq-mono aq-bcast-time-utc">{row.utcLabel}</span>}
                {localRowTime && (
                  <span className="aq-mono aq-bcast-time-utc">{localRowTime}</span>
                )}
              </div>,
              ...visibleAccounts.map((acc) => {
                const slot = row.slotsByAccount[acc.id];
                const sched = scheduleByAccountId.get(acc.id);
                const cellKey = `${acc.id}:${row.dateKey}`;
                const cellTriggerBusy = Boolean(busyTriggerCells[cellKey]);

                if (!slot) {
                  if (row.isPastDate) {
                    return (
                      <div
                        key={`${row.key}-${acc.id}`}
                        className="aq-bcast-slot aq-bcast-slot--empty"
                      >
                        <span className="aq-muted">—</span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={`${row.key}-${acc.id}`}
                      className="aq-bcast-slot aq-bcast-slot--empty"
                    >
                      <span className="aq-muted">
                        {acc.handle} · {sched ? 'Unscheduled' : 'No schedule'}
                      </span>
                      {sched ? (
                        <button
                          type="button"
                          className="aq-btn aq-btn--sm"
                          disabled={cellTriggerBusy || isTriggering}
                          onClick={() => onTriggerAccountForDate(acc.id, row.dateKey, cellKey)}
                          title={`Idempotently generate missing slots for ${acc.handle} on ${row.dateKey}`}
                        >
                          {cellTriggerBusy ? (
                            <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                          ) : (
                            <Plus size={12} aria-hidden="true" />
                          )}
                          Generate {row.dateKey.slice(5)}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="aq-btn aq-btn--sm aq-btn--ghost"
                          onClick={() => onOpenAccountSchedule(acc.id)}
                        >
                          <Settings size={12} aria-hidden="true" />
                          Configure
                        </button>
                      )}
                    </div>
                  );
                }

                const job = slot.job;
                const isErr = isErrorAutoQueueSlot(slot);
                const isInFlight = isInFlightAutoQueueSlot(slot);
                const overdue = isOverdueAwaitingSlot(slot);
                const isSelected = gridDrawerOpen && selectedSlot?.id === slot.id;
                const isFocused = focusedSlotId === slot.id;
                const busy = busySlotIds[slot.id];
                const mutationBlocked = isSlotActionBlockedByJobStatus(slot);
                const regenerateBlockedReason = getSlotMutationBlockedReason(slot, 'regenerate');
                const images = job?.imageUrls ?? [];

                return (
                  <div
                    key={slot.id}
                    role="button"
                    tabIndex={0}
                    className={[
                      'aq-bcast-slot',
                      isSelected ? 'aq-bcast-slot--selected' : '',
                      isFocused ? 'aq-bcast-slot--focused' : '',
                      overdue ? 'aq-bcast-slot--overdue' : '',
                      isErr ? 'aq-bcast-slot--error' : '',
                      isInFlight ? 'aq-bcast-slot--inflight' : '',
                      slot.slotState === 'SKIPPED' ? 'aq-bcast-slot--skipped' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    data-testid={`aq-grid-cell-${slot.id}`}
                    data-focused={isFocused ? 'true' : undefined}
                    onClick={() => {
                      setFocusedSlotId(slot.id);
                      onOpenGridSlotDrawer(slot.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setFocusedSlotId(slot.id);
                        onOpenGridSlotDrawer(slot.id);
                      }
                    }}
                  >
                    <div className="aq-bcast-slot-head">
                      <span className="aq-badge aq-badge--neutral">
                        {slot.deckFormat ? formatShortDeckLabel(slot.deckFormat) : 'SLOT'}
                      </span>
                      <SlotBadge slot={slot} compact />
                    </div>

                    <div className="aq-bcast-slot-meta">
                      <span>{acc.handle}</span>
                      {job && job.qaScore !== null && job.qaScore >= 0 && (
                        <span>· QA {job.qaScore}</span>
                      )}
                    </div>

                    {isErr ? (
                      <>
                        <p className="aq-bcast-slot-topic">
                          {job?.topic ||
                            `${slot.errorCode || 'ERROR'}: ${slot.deckFormat || 'slot'}`}
                        </p>
                        <p className="aq-bcast-slot-err">
                          {slot.errorMessage ||
                            job?.errorMessage ||
                            'Failed. Retry or invent a fresh topic.'}
                        </p>
                        <div className="aq-bcast-slot-actions">
                          <button
                            type="button"
                            className="aq-btn aq-btn--sm aq-btn--primary"
                            disabled={Boolean(busy) || isQuotaBlocked}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onRunSlotAction(
                                slot,
                                'Inventing',
                                () => inventAndGenerateAutoQueueSlot(slot.id),
                                'Gemini invented a topic and queued generation for this slot.',
                              );
                            }}
                          >
                            <Wand2 size={12} aria-hidden="true" />
                            {isQuotaBlocked
                              ? `${formatCountdownSeconds(retryCountdownSeconds)}`
                              : 'Invent & Gen'}
                          </button>
                          <button
                            type="button"
                            className="aq-btn aq-btn--sm aq-btn--ghost"
                            disabled={Boolean(busy) || mutationBlocked}
                            title={regenerateBlockedReason ?? undefined}
                            onClick={(e) => {
                              e.stopPropagation();
                              void onRunSlotAction(
                                slot,
                                'Regenerating',
                                () => regenerateAutoQueueSlot(slot.id),
                                'Re-queued slot generation.',
                              );
                            }}
                          >
                            <RotateCcw size={12} aria-hidden="true" />
                            Retry
                          </button>
                        </div>
                      </>
                    ) : isInFlight ? (
                      <>
                        <div className="aq-bcast-thumb-strip" aria-hidden="true">
                          {[0, 1, 2, 3].map((idx) => (
                            <div key={idx} className="aq-bcast-thumb aq-skeleton" />
                          ))}
                        </div>
                        <p className="aq-bcast-slot-topic">
                          {job?.topic || `Generating ${slot.deckFormat || 'carousel'}…`}
                        </p>
                        <span className="aq-muted">Smart 10s poll active</span>
                      </>
                    ) : (
                      <>
                        {images.length > 0 ? (
                          <div className="aq-bcast-thumb-strip">
                            {images.slice(0, 4).map((url, idx) => (
                              <img
                                key={`${slot.id}-gthumb-${idx}`}
                                src={url}
                                alt={`Slide ${idx + 1}`}
                                className="aq-bcast-thumb"
                                loading="lazy"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="aq-bcast-thumb aq-bcast-thumb--placeholder">
                            {slot.slotState === 'SKIPPED' ? 'SKIPPED' : 'NO PREVIEW'}
                          </div>
                        )}
                        <p className="aq-bcast-slot-topic">
                          {job?.topic || `${slot.deckFormat || 'Scheduled'} slot`}
                        </p>
                        <div className="aq-bcast-slot-actions">
                          {job?.status === 'COMPLETED' && (
                            <button
                              type="button"
                              className={`aq-btn aq-btn--sm ${overdue ? 'aq-btn--warn' : 'aq-btn--primary'}`}
                              disabled={Boolean(busy)}
                              data-testid={`aq-grid-approve-${slot.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const slotTz = resolveSlotTimezone(
                                  slot,
                                  scheduleByAccountId,
                                  activeTimeZone,
                                );
                                const tzLabel = getTimeZoneShortLabel(slotTz, slot.scheduledAt);
                                if (onApproveSlot) {
                                  onApproveSlot(slot);
                                  return;
                                }
                                void onRunSlotAction(
                                  slot,
                                  'Approving',
                                  () => approveCarouselJob(job.jobId, null),
                                  overdue
                                    ? 'Approved — overdue slot will publish immediately on next tick.'
                                    : `Approved — queued to publish at scheduled ${tzLabel} time.`,
                                );
                              }}
                            >
                              {busy === 'Approving' ? (
                                <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 size={12} aria-hidden="true" />
                              )}
                              {overdue ? 'Approve & Pub Now' : 'Approve'}
                            </button>
                          )}
                          {slot.slotState === 'SKIPPED' && (
                            <button
                              type="button"
                              className="aq-btn aq-btn--sm aq-btn--primary"
                              disabled={Boolean(busy) || isQuotaBlocked}
                              onClick={(e) => {
                                e.stopPropagation();
                                void onRunSlotAction(
                                  slot,
                                  'Inventing',
                                  () => inventAndGenerateAutoQueueSlot(slot.id),
                                  'Gemini invented a topic and queued generation for this slot.',
                                );
                              }}
                            >
                              <Wand2 size={12} aria-hidden="true" />
                              Invent &amp; Gen
                            </button>
                          )}
                          <button
                            type="button"
                            className="aq-btn aq-btn--sm aq-btn--ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenGridSlotDrawer(slot.id);
                            }}
                          >
                            <Eye size={12} aria-hidden="true" />
                            Inspect
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              }),
            ];
          })}
        </div>
      </div>
      )}

      <div className="aq-kbd-hint">
        <span>
          <kbd>J</kbd>/<kbd>K</kbd> or <kbd>↓</kbd>/<kbd>↑</kbd> Move focus
        </span>
        <span>
          <kbd>Enter</kbd> Inspect slot
        </span>
        <span>
          <kbd>A</kbd> Approve focused ready slot
        </span>
      </div>

      {/* Slide-Over Review Drawer */}
      {isDrawerVisible &&
        selectedSlot &&
        (() => {
          const drawerTz = resolveSlotTimezone(
            selectedSlot,
            scheduleByAccountId,
            activeTimeZone,
          );
          const drawerTzLabel = getTimeZoneShortLabel(drawerTz, selectedSlot.scheduledAt);
          const drawerLocalNote = isSameTimeZone(browserTimeZone, drawerTz)
            ? null
            : formatSlotLocalTimeIfDifferent(selectedSlot.scheduledAt, browserTimeZone, drawerTz);
          const drawerOverdue = isOverdueAwaitingSlot(selectedSlot);
          const drawerApproveLabel = drawerOverdue
            ? 'Approve & Publish Now'
            : formatApproveButtonLabel(selectedSlot.scheduledAt, drawerTz, browserTimeZone);
          return (
            <div
              className="aq-drawer-backdrop"
              role="presentation"
              onClick={(e) => {
                if (e.target === e.currentTarget) onCloseGridDrawer();
              }}
            >
              <div
                ref={gridDrawerRef}
                tabIndex={-1}
                className="aq-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Slot Review Drawer"
                data-testid="aq-grid-drawer"
              >
                <div className="aq-drawer-head">
                  <h3 className="aq-drawer-title">
                    <span>
                      {selectedSlot.accountHandle || selectedSlot.instagramAccountId.slice(0, 8)}
                    </span>
                    <span className="aq-mono aq-muted">
                      {formatClockInZone(selectedSlot.scheduledAt, drawerTz)} {drawerTzLabel}
                    </span>
                  </h3>
                  <button
                    ref={gridDrawerCloseBtnRef}
                    type="button"
                    className="aq-btn aq-btn--sm aq-btn--ghost"
                    onClick={onCloseGridDrawer}
                    aria-label="Close slot review drawer"
                  >
                    <X size={14} aria-hidden="true" />
                    Close
                  </button>
                </div>
                <div className="aq-drawer-body">
                  <SlotReviewPane
                    slot={selectedSlot}
                    account={accountById.get(selectedSlot.instagramAccountId)}
                    browserTimeZone={browserTimeZone}
                    slideIdx={slideIdx}
                    onChangeSlideIdx={onChangeSlideIdx}
                    busyLabel={busySlotIds[selectedSlot.id]}
                    copied={copiedSlotId === selectedSlot.id}
                    isQuotaBlocked={isQuotaBlocked}
                    retryCountdownSeconds={retryCountdownSeconds}
                    confirmingSkip={confirmSkipSlotId === selectedSlot.id}
                    onRequestSkipConfirm={onRequestSkipConfirm}
                    onCopyCaption={onCopyCaption}
                    onJumpToBacklog={onJumpToBacklog}
                    onOpenAccountsModal={onOpenAccountsModal}
                    onRunSlotAction={onRunSlotAction}
                    scheduleTimeZone={drawerTz}
                    scheduleTimeZoneLabel={drawerTzLabel}
                    localTimeNote={drawerLocalNote}
                    approveButtonLabel={drawerApproveLabel}
                  />
                </div>
              </div>
            </div>
          );
        })()}
    </>
  );
}
