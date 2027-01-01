import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  RotateCcw,
  SkipForward,
  Wand2,
} from 'lucide-react';
import {
  approveCarouselJob,
  type DeckFormat,
  type InstagramAccount,
} from '../../services/instaApi';
import {
  inventAndGenerateAutoQueueSlot,
  regenerateAutoQueueSlot,
  skipAutoQueueSlot,
  type AutoQueueSlot,
} from '../../services/autoQueueApi';
import { formatHashtags, parseHashtagsInput } from '../../utils/exportCarousel';
import {
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  DERIVED_SCHEDULED_TOOLTIP,
  formatClockInZone,
  formatCountdownSeconds,
  formatDayGroupLabel,
  formatSlotLocalTimeIfDifferent,
  getAutoQueueSlotBadgeTone,
  getSlotMutationBlockedReason,
  isDerivedScheduledJob,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
  isSlotActionBlockedByJobStatus,
} from '../../utils/autoQueueHelpers';
import {
  getSlotPublishLintWarnings,
  isOverdueAwaitingSlot,
} from '../../utils/autoQueueInboxHelpers';
import {
  formatApproveButtonLabel,
  getTimeZoneShortLabel,
  isSameTimeZone,
} from '../../utils/autoQueueTimezoneHelpers';
import '../../styles/auto-queue-v2-inbox.css';

export interface SlotBadgeProps {
  slot: AutoQueueSlot;
  compact?: boolean;
}

export function SlotBadge({ slot, compact = false }: SlotBadgeProps) {
  const job = slot.job;
  const isErr = isErrorAutoQueueSlot(slot);
  const isInFlight = isInFlightAutoQueueSlot(slot);
  const overdue = isOverdueAwaitingSlot(slot);

  if (slot.slotState === 'ERROR') {
    return <span className="aq-badge aq-badge--danger">{slot.errorCode || 'ERROR'}</span>;
  }
  if (isErr) {
    return <span className="aq-badge aq-badge--danger">{job?.status || 'ERROR'}</span>;
  }
  if (slot.slotState === 'SKIPPED') {
    return <span className="aq-badge aq-badge--neutral">SKIPPED</span>;
  }
  if (isInFlight) {
    return <span className="aq-badge aq-badge--info">{job?.status}…</span>;
  }
  if (isDerivedScheduledJob(job)) {
    if (compact) {
      return (
        <span className="aq-badge-group" title={DERIVED_SCHEDULED_TOOLTIP}>
          <span className="aq-badge aq-badge--info">APPROVED</span>
          <span className="aq-badge aq-badge--sched">Scheduled*</span>
        </span>
      );
    }
    return (
      <span className="aq-badge aq-badge--sched" title={DERIVED_SCHEDULED_TOOLTIP}>
        APPROVED · Scheduled*
      </span>
    );
  }
  if (overdue) {
    return <span className="aq-badge aq-badge--warning">OVERDUE</span>;
  }
  if (job?.status === 'COMPLETED') {
    return <span className="aq-badge aq-badge--warning">AWAITING</span>;
  }
  const tone = getAutoQueueSlotBadgeTone(slot.slotState, job?.status);
  return <span className={`aq-badge aq-badge--${tone}`}>{job?.status || slot.slotState}</span>;
}

export interface SlotReviewPaneProps {
  slot: AutoQueueSlot;
  account?: InstagramAccount;
  browserTimeZone: string;
  slideIdx: number;
  onChangeSlideIdx: (nextIdx: number) => void;
  busyLabel?: string;
  copied: boolean;
  isQuotaBlocked: boolean;
  retryCountdownSeconds: number;
  confirmingSkip: boolean;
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
  onAfterApprove?: () => void;
  hideKbdHint?: boolean;
  className?: string;
  approveButtonLabel?: string;
  localTimeNote?: string | null;
  scheduleTimeZone?: string;
  scheduleTimeZoneLabel?: string;
}

export default function SlotReviewPane({
  slot,
  account,
  browserTimeZone,
  slideIdx,
  onChangeSlideIdx,
  busyLabel,
  copied,
  isQuotaBlocked,
  retryCountdownSeconds,
  confirmingSkip,
  onRequestSkipConfirm,
  onCopyCaption,
  onJumpToBacklog,
  onOpenAccountsModal,
  onRunSlotAction,
  onAfterApprove,
  hideKbdHint = false,
  className,
  approveButtonLabel,
  localTimeNote,
  scheduleTimeZone,
  scheduleTimeZoneLabel,
}: SlotReviewPaneProps) {
  const effectiveZone = scheduleTimeZone || DEFAULT_AUTO_QUEUE_TIMEZONE;
  const effectiveZoneLabel =
    scheduleTimeZoneLabel || getTimeZoneShortLabel(effectiveZone, slot.scheduledAt);
  const job = slot.job;
  const isErr = isErrorAutoQueueSlot(slot);
  const isInFlight = isInFlightAutoQueueSlot(slot);
  const isPublishFailed = job?.status === 'PUBLISH_FAILED';
  const overdue = isOverdueAwaitingSlot(slot);
  const expiredWarn =
    account && (account.status === 'EXPIRED' || account.status === 'DISCONNECTED');
  const images = job?.imageUrls ?? [];
  const safeSlideIdx = images.length > 0 ? Math.min(slideIdx, images.length - 1) : 0;
  const formattedHashtags = formatHashtags(parseHashtagsInput(job?.hashtags ?? ''));
  const localTime =
    localTimeNote !== undefined
      ? localTimeNote
      : isSameTimeZone(browserTimeZone, effectiveZone)
        ? null
        : formatSlotLocalTimeIfDifferent(slot.scheduledAt, browserTimeZone, effectiveZone);
  const effectiveApproveLabel =
    approveButtonLabel ??
    (overdue
      ? 'Approve & Publish Now'
      : formatApproveButtonLabel(slot.scheduledAt, effectiveZone, browserTimeZone));
  const lintWarnings = getSlotPublishLintWarnings(slot);
  const derivedScheduled = isDerivedScheduledJob(job);
  const mutationBlocked = isSlotActionBlockedByJobStatus(slot);
  const skipBlockedReason = getSlotMutationBlockedReason(slot, 'skip');
  const regenerateBlockedReason = getSlotMutationBlockedReason(slot, 'regenerate');
  const canShowSkipButton = slot.slotState !== 'SKIPPED' && job?.status !== 'PUBLISHED';
  const canShowRegenerateButton =
    !isErr && slot.slotState !== 'SKIPPED' && job?.status !== 'PUBLISHED';

  const handleApprove = () => {
    if (!job) return;
    void onRunSlotAction(
      slot,
      'Approving',
      () => approveCarouselJob(job.jobId, null),
      overdue
        ? 'Approved — overdue slot will publish immediately on next tick.'
        : `Approved — queued to publish at scheduled ${effectiveZoneLabel} time.`,
    ).then((ok) => {
      if (ok) onAfterApprove?.();
    });
  };

  return (
    <div className={className}>
      <div className="aq-review-head">
        <div>
          <div className="aq-review-head-row">
            <span className="aq-mono aq-review-time">
              {formatDayGroupLabel(slot.scheduledAt, effectiveZone)} ·{' '}
              {formatClockInZone(slot.scheduledAt, effectiveZone)} {effectiveZoneLabel}
              {localTime && <span className="aq-muted"> (your time: {localTime})</span>}
            </span>
            <SlotBadge slot={slot} />
          </div>
          <div className="aq-muted aq-review-meta">
            {slot.accountHandle || slot.instagramAccountId.slice(0, 8)}
            {slot.deckFormat && ` · ${slot.deckFormat}`}
            {slot.pillar && ` · ${slot.pillar}`}
            {slot.sourceKind && ` · ${slot.sourceKind}`}
            {derivedScheduled && ` · ${DERIVED_SCHEDULED_TOOLTIP}`}
          </div>
        </div>
        {job && job.qaScore !== null && job.qaScore >= 0 && (
          <span className="aq-badge aq-badge--success">QA {job.qaScore}/100</span>
        )}
      </div>

      {expiredWarn && (
        <div className="aq-banner aq-banner--err aq-review-banner" role="alert">
          <div className="aq-banner-body">
            <strong>
              Account token {account.status} ({account.handle})
            </strong>
            <span>
              Rotate token before approving — publishing will fail at{' '}
              {formatClockInZone(slot.scheduledAt, effectiveZone)} {effectiveZoneLabel}.
            </span>
          </div>
          <button type="button" className="aq-btn aq-btn--sm" onClick={onOpenAccountsModal}>
            Manage Accounts
          </button>
        </div>
      )}

      {isErr ? (
        <div className="aq-review-error-wrap">
          <div className="aq-banner aq-banner--err aq-banner--full">
            <div className="aq-banner-body">
              <strong>
                {slot.slotState === 'ERROR'
                  ? slot.errorCode || 'ERROR'
                  : job?.status || 'ERROR'}
                : {job?.topic || `No topic generated for ${slot.deckFormat || 'slot'}`}
              </strong>
              <span>
                {slot.errorMessage ||
                  job?.errorMessage ||
                  'Generation or publishing failed. Retry below or invent a fresh topic.'}
              </span>
            </div>
          </div>
          <div className="aq-actions">
            <button
              type="button"
              className="aq-btn aq-btn--primary"
              disabled={Boolean(busyLabel) || isQuotaBlocked || isPublishFailed}
              title={
                isPublishFailed
                  ? 'Publish-failed jobs must be retried via Regenerate or managed in Publish Queue.'
                  : undefined
              }
              data-testid={`aq-invent-slot-${slot.id}`}
              onClick={() =>
                void onRunSlotAction(
                  slot,
                  'Inventing',
                  () => inventAndGenerateAutoQueueSlot(slot.id),
                  'Gemini invented a topic and queued generation for this slot.',
                )
              }
            >
              {busyLabel === 'Inventing' ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <Wand2 size={13} aria-hidden="true" />
              )}
              {isQuotaBlocked
                ? `Quota reset in ${formatCountdownSeconds(retryCountdownSeconds)}`
                : 'Invent Topic & Generate (Gemini)'}
            </button>
            <button
              type="button"
              className="aq-btn"
              disabled={Boolean(busyLabel) || mutationBlocked}
              title={regenerateBlockedReason ?? undefined}
              onClick={() =>
                void onRunSlotAction(
                  slot,
                  'Regenerating',
                  () => regenerateAutoQueueSlot(slot.id),
                  'Re-queued slot generation.',
                )
              }
            >
              {busyLabel === 'Regenerating' ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <RotateCcw size={13} aria-hidden="true" />
              )}
              Regenerate
            </button>
            <button
              type="button"
              className="aq-btn aq-btn--ghost"
              onClick={() => onJumpToBacklog(slot.deckFormat ?? '')}
            >
              Add to Backlog
            </button>
          </div>
        </div>
      ) : (
        <>
          {overdue && (
            <div className="aq-banner aq-banner--warn aq-review-banner">
              <div className="aq-banner-body">
                <strong>Past slot — approving publishes immediately</strong>
                <span>
                  This slot ({formatClockInZone(slot.scheduledAt, effectiveZone)}{' '}
                  {effectiveZoneLabel})
                  already passed. The amber button publishes on the next 60s tick.
                </span>
              </div>
            </div>
          )}

          <div className="aq-review-body">
            <div>
              {isInFlight ? (
                <div className="aq-slide-frame aq-skeleton aq-slide-placeholder">
                  <span className="aq-badge aq-badge--info">{job?.status}…</span>
                  <span className="aq-muted">Smart 10s polling active</span>
                </div>
              ) : images.length > 0 ? (
                <>
                  <div className="aq-slide-frame">
                    <img
                      src={images[safeSlideIdx]}
                      alt={`Slide ${safeSlideIdx + 1} of ${images.length}`}
                      className="aq-slide-img"
                    />
                  </div>
                  <div className="aq-review-scrubber">
                    <button
                      type="button"
                      className="aq-btn aq-btn--sm"
                      disabled={safeSlideIdx === 0}
                      onClick={() => onChangeSlideIdx(Math.max(0, safeSlideIdx - 1))}
                    >
                      <ChevronLeft size={13} aria-hidden="true" />
                      Prev
                    </button>
                    <span className="aq-mono aq-muted">
                      Slide {safeSlideIdx + 1} of {images.length}
                    </span>
                    <button
                      type="button"
                      className="aq-btn aq-btn--sm"
                      disabled={safeSlideIdx >= images.length - 1}
                      onClick={() => onChangeSlideIdx(Math.min(images.length - 1, safeSlideIdx + 1))}
                    >
                      Next
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="aq-slide-frame aq-slide-placeholder">
                  <span className="aq-badge aq-badge--neutral">
                    {slot.slotState === 'SKIPPED' ? 'SKIPPED' : 'NO PREVIEW'}
                  </span>
                  <span className="aq-muted">Rendered slides appear here when ready.</span>
                </div>
              )}
            </div>

            <div className="aq-review-copy">
              <span className="aq-label">Topic</span>
              <div className="aq-review-topic">
                {job?.topic || `${slot.deckFormat || 'Scheduled'} slot`}
              </div>

              {isInFlight ? (
                <div className="aq-banner aq-banner--info aq-banner--full">
                  <div className="aq-banner-body">
                    <strong>Generating slides on sequential worker…</strong>
                    <span>
                      Auto-refreshing every 10s until ready for review (slows to 30s when idle).
                    </span>
                  </div>
                </div>
              ) : job ? (
                <>
                  <div className="aq-caption-head">
                    <span className="aq-label">Generated Caption (Read-only)</span>
                    {(job.caption || formattedHashtags) && (
                      <button
                        type="button"
                        className="aq-btn aq-btn--sm aq-btn--ghost"
                        onClick={() => onCopyCaption(slot)}
                      >
                        {copied ? (
                          <Check size={12} aria-hidden="true" />
                        ) : (
                          <Copy size={12} aria-hidden="true" />
                        )}
                        {copied ? 'Copied' : 'Copy Caption'}
                      </button>
                    )}
                  </div>
                  <p className="aq-caption-box">{job.caption || 'No caption generated yet.'}</p>
                  {formattedHashtags && <div className="aq-hash-line">{formattedHashtags}</div>}
                  {lintWarnings.length > 0 && (
                    <div
                      className="aq-lint-strip"
                      role="note"
                      aria-label="Pre-publish advisory warnings"
                      data-testid={`aq-lint-strip-${slot.id}`}
                    >
                      <div className="aq-lint-head">
                        <AlertTriangle size={12} aria-hidden="true" />
                        <span>Pre-publish advisory ({lintWarnings.length}) — non-blocking</span>
                      </div>
                      <div className="aq-lint-list">
                        {lintWarnings.map((warning, idx) => (
                          <span
                            key={`${warning.ruleId}-${warning.slideNumber ?? 'deck'}-${idx}`}
                            className={`aq-lint-chip aq-lint-chip--${warning.severity}`}
                            title={warning.ruleId}
                          >
                            {warning.message}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="aq-muted aq-edit-hint">
                    Need caption/slide edits, Studio reopen, or Repurpose? Use{' '}
                    <strong>Open in Queue</strong> below.
                  </p>
                </>
              ) : (
                <p className="aq-muted">No job linked to this slot yet.</p>
              )}
            </div>
          </div>
        </>
      )}

      <div className="aq-review-footer">
        <div className="aq-actions">
          {job && (
            <Link
              to={`/queue?jobId=${encodeURIComponent(job.jobId)}`}
              className="aq-btn aq-btn--ghost aq-btn--sm"
            >
              <ExternalLink size={12} aria-hidden="true" />
              Open in Queue
            </Link>
          )}

          {slot.slotState === 'SKIPPED' && (
            <button
              type="button"
              className="aq-btn aq-btn--primary aq-btn--sm"
              disabled={Boolean(busyLabel) || isQuotaBlocked}
              data-testid={`aq-invent-slot-${slot.id}`}
              onClick={() =>
                void onRunSlotAction(
                  slot,
                  'Inventing',
                  () => inventAndGenerateAutoQueueSlot(slot.id),
                  'Gemini invented a topic and queued generation for this slot.',
                )
              }
            >
              <Wand2 size={12} aria-hidden="true" />
              {isQuotaBlocked
                ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
                : 'Invent Topic & Generate'}
            </button>
          )}

          {canShowRegenerateButton && (
            <button
              type="button"
              className="aq-btn aq-btn--sm"
              disabled={Boolean(busyLabel) || mutationBlocked}
              title={regenerateBlockedReason ?? undefined}
              onClick={() =>
                void onRunSlotAction(
                  slot,
                  'Regenerating',
                  () => regenerateAutoQueueSlot(slot.id),
                  'Re-queued slot generation.',
                )
              }
            >
              {busyLabel === 'Regenerating' ? (
                <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <RotateCcw size={12} aria-hidden="true" />
              )}
              Regenerate
            </button>
          )}

          {canShowSkipButton &&
            (confirmingSkip && !mutationBlocked ? (
              <div className="aq-confirm-inline">
                <span className="aq-muted">Skip slot?</span>
                <button
                  type="button"
                  className="aq-btn aq-btn--danger aq-btn--sm"
                  disabled={Boolean(busyLabel)}
                  onClick={() => {
                    onRequestSkipConfirm(null);
                    void onRunSlotAction(
                      slot,
                      'Skipping',
                      () => skipAutoQueueSlot(slot.id),
                      'Slot skipped.',
                    );
                  }}
                >
                  Confirm Skip
                </button>
                <button
                  type="button"
                  className="aq-btn aq-btn--ghost aq-btn--sm"
                  onClick={() => onRequestSkipConfirm(null)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="aq-btn aq-btn--danger-ghost aq-btn--sm"
                disabled={Boolean(busyLabel) || mutationBlocked}
                title={skipBlockedReason ?? undefined}
                onClick={() => onRequestSkipConfirm(slot.id)}
              >
                <SkipForward size={12} aria-hidden="true" />
                Skip
              </button>
            ))}
        </div>

        {job?.status === 'COMPLETED' ? (
          <button
            type="button"
            className={`aq-btn ${overdue ? 'aq-btn--warn' : 'aq-btn--primary'}`}
            disabled={Boolean(busyLabel)}
            data-testid={`aq-approve-${slot.id}`}
            onClick={handleApprove}
          >
            {busyLabel === 'Approving' ? (
              <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 size={13} aria-hidden="true" />
            )}
            {effectiveApproveLabel}
          </button>
        ) : job?.status === 'APPROVED' ? (
          <span
            className="aq-badge aq-badge--sched"
            title={derivedScheduled ? DERIVED_SCHEDULED_TOOLTIP : undefined}
          >
            {derivedScheduled ? 'APPROVED · Scheduled*' : 'APPROVED'} · Auto-publishes at{' '}
            {formatClockInZone(slot.scheduledAt, effectiveZone)} {effectiveZoneLabel}
          </span>
        ) : null}
      </div>

      {!hideKbdHint && (
        <div className="aq-kbd-hint">
          <span>
            <kbd>J</kbd>/<kbd>K</kbd> or <kbd>↓</kbd>/<kbd>↑</kbd> Next/Prev slot
          </span>
          <span>
            <kbd>←</kbd>/<kbd>→</kbd> Scrub slides
          </span>
          <span>
            <kbd>A</kbd> Approve selected
          </span>
        </div>
      )}
    </div>
  );
}
