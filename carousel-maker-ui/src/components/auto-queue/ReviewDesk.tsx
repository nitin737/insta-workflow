import { useRef, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { AutoQueueSchedule, AutoQueueSlot } from '../../services/autoQueueApi';
import type { DeckFormat, InstagramAccount } from '../../services/instaApi';
import {
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  formatClockInZone,
  formatSlotLocalTimeIfDifferent,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
} from '../../utils/autoQueueHelpers';
import { isOverdueAwaitingSlot } from '../../utils/autoQueueInboxHelpers';
import {
  formatApproveButtonLabel,
  getTimeZoneShortLabel,
  isSameTimeZone,
  resolveSlotTimezone,
} from '../../utils/autoQueueTimezoneHelpers';
import SlotReviewPane, { SlotBadge } from './SlotReviewPane';

const EMPTY_SCHEDULE_MAP: ReadonlyMap<string, AutoQueueSchedule> = new Map();

export interface ReviewDeskDayGroup {
  label: string;
  items: AutoQueueSlot[];
}

export interface ReviewDeskProps {
  slotsByDay: readonly ReviewDeskDayGroup[];
  selectedSlot: AutoQueueSlot | null;
  accountById: ReadonlyMap<string, InstagramAccount>;
  scheduleByAccountId?: ReadonlyMap<string, AutoQueueSchedule>;
  defaultTimeZone?: string;
  browserTimeZone: string;
  awaitingCount: number;
  overdueCount: number;
  scheduledApprovedCount: number;
  blockedCount: number;
  slideIdx: number;
  onChangeSlideIdx: (nextIdx: number) => void;
  busySlotIds: Readonly<Record<string, string>>;
  copiedSlotId: string | null;
  isQuotaBlocked: boolean;
  retryCountdownSeconds: number;
  confirmSkipSlotId: string | null;
  onRequestSkipConfirm: (slotId: string | null) => void;
  onSelectSlot: (slotId: string) => void;
  onCopyCaption: (slot: AutoQueueSlot) => void;
  onJumpToBacklog: (format: DeckFormat | '') => void;
  onOpenAccountsModal: () => void;
  onRunSlotAction: (
    slot: AutoQueueSlot,
    label: string,
    fn: () => Promise<unknown>,
    okMsg: string,
  ) => Promise<boolean>;
  isMobileViewport: boolean;
  mobileSheetOpen: boolean;
  onCloseMobileSheet: () => void;
  isFiltered?: boolean;
  onClearFilters?: () => void;
  filtersBar?: ReactNode;
}

export default function ReviewDesk({
  slotsByDay,
  selectedSlot,
  accountById,
  scheduleByAccountId = EMPTY_SCHEDULE_MAP,
  defaultTimeZone = DEFAULT_AUTO_QUEUE_TIMEZONE,
  browserTimeZone,
  awaitingCount,
  overdueCount,
  scheduledApprovedCount,
  blockedCount,
  slideIdx,
  onChangeSlideIdx,
  busySlotIds,
  copiedSlotId,
  isQuotaBlocked,
  retryCountdownSeconds,
  confirmSkipSlotId,
  onRequestSkipConfirm,
  onSelectSlot,
  onCopyCaption,
  onJumpToBacklog,
  onOpenAccountsModal,
  onRunSlotAction,
  isMobileViewport,
  mobileSheetOpen,
  onCloseMobileSheet,
  isFiltered = false,
  onClearFilters,
  filtersBar,
}: ReviewDeskProps) {
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);
  const sheetCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const isSheetVisible = isMobileViewport && mobileSheetOpen && Boolean(selectedSlot);

  const selectedSlotTz = selectedSlot
    ? resolveSlotTimezone(selectedSlot, scheduleByAccountId, defaultTimeZone)
    : defaultTimeZone;
  const selectedSlotTzLabel = selectedSlot
    ? getTimeZoneShortLabel(selectedSlotTz, selectedSlot.scheduledAt)
    : getTimeZoneShortLabel(defaultTimeZone);
  const selectedSlotLocalNote =
    selectedSlot && !isSameTimeZone(browserTimeZone, selectedSlotTz)
      ? formatSlotLocalTimeIfDifferent(selectedSlot.scheduledAt, browserTimeZone, selectedSlotTz)
      : null;
  const selectedSlotOverdue = selectedSlot ? isOverdueAwaitingSlot(selectedSlot) : false;
  const selectedSlotApproveLabel = selectedSlot
    ? selectedSlotOverdue
      ? 'Approve & Publish Now'
      : formatApproveButtonLabel(selectedSlot.scheduledAt, selectedSlotTz, browserTimeZone)
    : undefined;

  useDialogFocus({
    isOpen: isSheetVisible,
    dialogRef: mobileSheetRef,
    initialFocusRef: sheetCloseBtnRef,
    onEscape: onCloseMobileSheet,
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

      {slotsByDay.length === 0 && isFiltered ? (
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
        <div className="aq-desk-grid">
        <div className="aq-inbox-list" aria-label="Scheduled Slots">
          {slotsByDay.map((group) => (
            <div key={group.label}>
              <div className="aq-day-group-label">
                <span>{group.label}</span>
                <span>
                  {group.items.length} slot{group.items.length === 1 ? '' : 's'}
                </span>
              </div>
              {group.items.map((slot) => {
                const isErr = isErrorAutoQueueSlot(slot);
                const isInFlight = isInFlightAutoQueueSlot(slot);
                const overdue = isOverdueAwaitingSlot(slot);
                const isSelected = selectedSlot?.id === slot.id;
                const slotTz = resolveSlotTimezone(slot, scheduleByAccountId, defaultTimeZone);
                const slotTzLabel = getTimeZoneShortLabel(slotTz, slot.scheduledAt);
                const localTime = isSameTimeZone(browserTimeZone, slotTz)
                  ? null
                  : formatSlotLocalTimeIfDifferent(slot.scheduledAt, browserTimeZone, slotTz);
                const job = slot.job;

                return (
                  <button
                    key={slot.id}
                    type="button"
                    className={[
                      'aq-inbox-item',
                      isSelected ? 'selected' : '',
                      overdue ? 'overdue' : '',
                      isErr ? 'error' : '',
                      isInFlight ? 'inflight' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    data-testid={`aq-slot-card-${slot.id}`}
                    onClick={() => onSelectSlot(slot.id)}
                  >
                    <div className="aq-inbox-top">
                      <span className="aq-mono aq-inbox-time">
                        {formatClockInZone(slot.scheduledAt, slotTz)} {slotTzLabel}
                        {localTime ? ` · ${localTime}` : ''}
                      </span>
                      <SlotBadge slot={slot} />
                    </div>
                    <p className="aq-inbox-topic">
                      {job?.topic ||
                        (isErr
                          ? slot.errorMessage || `Blocked ${slot.deckFormat || 'slot'}`
                          : `${slot.deckFormat || 'Scheduled'} slot`)}
                    </p>
                    <div className="aq-inbox-sub">
                      <span>{slot.accountHandle || slot.instagramAccountId.slice(0, 8)}</span>
                      {slot.deckFormat && <span>· {slot.deckFormat}</span>}
                      {job && job.qaScore !== null && job.qaScore >= 0 && (
                        <span>· QA {job.qaScore}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {!isMobileViewport && selectedSlot && (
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
            scheduleTimeZone={selectedSlotTz}
            scheduleTimeZoneLabel={selectedSlotTzLabel}
            localTimeNote={selectedSlotLocalNote}
            approveButtonLabel={selectedSlotApproveLabel}
            className="aq-review-pane aq-review-pane--desktop"
          />
        )}
        </div>
      )}

      {/* Mobile Detail Sheet (<= 900px) — reuses SlotReviewPane for full action parity */}
      {isSheetVisible && selectedSlot && (
        <div
          ref={mobileSheetRef}
          tabIndex={-1}
          className="aq-mobile-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="Slot Review Sheet"
          data-testid="aq-mobile-sheet"
        >
          <div className="aq-mobile-sheet-head">
            <button
              ref={sheetCloseBtnRef}
              type="button"
              className="aq-btn aq-btn--sm aq-btn--ghost"
              onClick={onCloseMobileSheet}
            >
              <ArrowLeft size={14} aria-hidden="true" />
              Back to Inbox
            </button>
            <SlotBadge slot={selectedSlot} />
          </div>
          <div className="aq-mobile-sheet-body">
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
              scheduleTimeZone={selectedSlotTz}
              scheduleTimeZoneLabel={selectedSlotTzLabel}
              localTimeNote={selectedSlotLocalNote}
              approveButtonLabel={selectedSlotApproveLabel}
              onAfterApprove={onCloseMobileSheet}
              hideKbdHint
            />
          </div>
        </div>
      )}
    </>
  );
}
