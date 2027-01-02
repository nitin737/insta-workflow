import { Link } from 'react-router-dom';
import { Alert, Badge, Button, Group, Tooltip } from '@mantine/core';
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
import ThreadsTextSlotComposer from './ThreadsTextSlotComposer';
import '../../styles/auto-queue-v2-inbox.css';

export interface SlotBadgeProps {
  slot: AutoQueueSlot;
  compact?: boolean;
}

const TONE_TO_MANTINE_COLOR: Record<string, string> = {
  danger: 'red',
  warning: 'yellow',
  info: 'cyan',
  sched: 'violet',
  success: 'teal',
  neutral: 'gray',
};

export function SlotBadge({ slot, compact = false }: SlotBadgeProps) {
  const job = slot.job;
  const isErr = isErrorAutoQueueSlot(slot);
  const isInFlight = isInFlightAutoQueueSlot(slot);
  const overdue = isOverdueAwaitingSlot(slot);

  if (slot.slotState === 'ERROR') {
    return <Badge size="xs" variant="light" color="red">{slot.errorCode || 'ERROR'}</Badge>;
  }
  if (isErr) {
    return <Badge size="xs" variant="light" color="red">{job?.status || 'ERROR'}</Badge>;
  }
  if (slot.slotState === 'SKIPPED') {
    return <Badge size="xs" variant="light" color="gray">SKIPPED</Badge>;
  }
  if (isInFlight) {
    return <Badge size="xs" variant="light" color="cyan">{job?.status}…</Badge>;
  }
  if (isDerivedScheduledJob(job)) {
    if (compact) {
      return (
        <Tooltip label={DERIVED_SCHEDULED_TOOLTIP} multiline maw={280}>
          <Group gap={4} wrap="nowrap">
            <Badge size="xs" variant="light" color="cyan">APPROVED</Badge>
            <Badge size="xs" variant="light" color="violet">Scheduled*</Badge>
          </Group>
        </Tooltip>
      );
    }
    return (
      <Tooltip label={DERIVED_SCHEDULED_TOOLTIP} multiline maw={280}>
        <Badge size="xs" variant="light" color="violet">
          APPROVED · Scheduled*
        </Badge>
      </Tooltip>
    );
  }
  if (overdue) {
    return <Badge size="xs" variant="light" color="yellow">OVERDUE</Badge>;
  }
  if (job?.status === 'COMPLETED') {
    return <Badge size="xs" variant="light" color="yellow">AWAITING</Badge>;
  }
  const tone = getAutoQueueSlotBadgeTone(slot.slotState, job?.status);
  return <Badge size="xs" variant="light" color={TONE_TO_MANTINE_COLOR[tone] ?? 'gray'}>{job?.status || slot.slotState}</Badge>;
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
          <Badge size="xs" variant="light" color="teal">QA {job.qaScore}/100</Badge>
        )}
      </div>

      {expiredWarn && (
        <Alert
          color="red"
          variant="light"
          title={`Account token ${account.status} (${account.handle})`}
        >
          <Group justify="space-between" align="center" gap="xs" wrap="wrap">
            <span>
              Rotate token before approving — publishing will fail at{' '}
              {formatClockInZone(slot.scheduledAt, effectiveZone)} {effectiveZoneLabel}.
            </span>
            <Button size="xs" variant="default" onClick={onOpenAccountsModal}>
              Manage Accounts
            </Button>
          </Group>
        </Alert>
      )}

      {isErr ? (
        <div className="aq-review-error-wrap">
          <Alert
            color="red"
            variant="light"
            title={`${
              slot.slotState === 'ERROR' ? slot.errorCode || 'ERROR' : job?.status || 'ERROR'
            }: ${job?.topic || `No topic generated for ${slot.deckFormat || 'slot'}`}`}
          >
            {slot.errorMessage ||
              job?.errorMessage ||
              'Generation or publishing failed. Retry below or invent a fresh topic.'}
          </Alert>
          <div className="aq-actions">
            <Button
              size="sm"
              disabled={Boolean(busyLabel) || isQuotaBlocked || isPublishFailed}
              title={
                isPublishFailed
                  ? 'Publish-failed jobs must be retried via Regenerate or managed in Queue.'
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
              leftSection={
                busyLabel === 'Inventing' ? (
                  <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <Wand2 size={13} aria-hidden="true" />
                )
              }
            >
              {isQuotaBlocked
                ? `Quota reset in ${formatCountdownSeconds(retryCountdownSeconds)}`
                : 'Invent Topic & Generate (Gemini)'}
            </Button>
            <Button
              size="sm"
              variant="default"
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
              leftSection={
                busyLabel === 'Regenerating' ? (
                  <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw size={13} aria-hidden="true" />
                )
              }
            >
              Regenerate
            </Button>
            <Button
              size="sm"
              variant="subtle"
              onClick={() => onJumpToBacklog(slot.deckFormat ?? '')}
            >
              Add to Backlog
            </Button>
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
            {job && (job.mediaFormat || '').toUpperCase() === 'THREADS_TEXT' ? (
              <div style={{ gridColumn: '1 / -1' }}>
                <span className="aq-label">Topic</span>
                <div className="aq-review-topic" style={{ marginBottom: 12 }}>
                  {job.topic || 'Threads text post'}
                </div>
                <ThreadsTextSlotComposer
                  jobId={job.jobId}
                  initialText={job.threadsText ?? ''}
                  readOnly={
                    job.threadsStatus === 'PUBLISHING' ||
                    job.threadsStatus === 'PUBLISHED'
                  }
                  onSaved={() => onAfterApprove?.()}
                />
              </div>
            ) : (
            <>
            <div>
              {isInFlight ? (
                <div className="aq-slide-frame aq-skeleton aq-slide-placeholder">
                  <Badge size="xs" variant="light" color="cyan">{job?.status}…</Badge>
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
                    <Button
                      size="xs"
                      variant="default"
                      disabled={safeSlideIdx === 0}
                      onClick={() => onChangeSlideIdx(Math.max(0, safeSlideIdx - 1))}
                      leftSection={<ChevronLeft size={13} aria-hidden="true" />}
                    >
                      Prev
                    </Button>
                    <span className="aq-mono aq-muted">
                      Slide {safeSlideIdx + 1} of {images.length}
                    </span>
                    <Button
                      size="xs"
                      variant="default"
                      disabled={safeSlideIdx >= images.length - 1}
                      onClick={() => onChangeSlideIdx(Math.min(images.length - 1, safeSlideIdx + 1))}
                      rightSection={<ChevronRight size={13} aria-hidden="true" />}
                    >
                      Next
                    </Button>
                  </div>
                </>
              ) : (
                <div className="aq-slide-frame aq-slide-placeholder">
                  <Badge size="xs" variant="light" color="gray">
                    {slot.slotState === 'SKIPPED' ? 'SKIPPED' : 'NO PREVIEW'}
                  </Badge>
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
                      <Button
                        size="xs"
                        variant="subtle"
                        onClick={() => onCopyCaption(slot)}
                        leftSection={
                          copied ? (
                            <Check size={12} aria-hidden="true" />
                          ) : (
                            <Copy size={12} aria-hidden="true" />
                          )
                        }
                      >
                        {copied ? 'Copied' : 'Copy Caption'}
                      </Button>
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
                    Need caption/slide edits, Editor reopen, or Repurpose? Use{' '}
                    <strong>Open in Queue</strong> below.
                  </p>
                </>
              ) : (
                <p className="aq-muted">No job linked to this slot yet.</p>
              )}
            </div>
            </>
            )}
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
            <Button
              size="xs"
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
              leftSection={<Wand2 size={12} aria-hidden="true" />}
            >
              {isQuotaBlocked
                ? `Retry in ${formatCountdownSeconds(retryCountdownSeconds)}`
                : 'Invent Topic & Generate'}
            </Button>
          )}

          {canShowRegenerateButton && (
            <Button
              size="xs"
              variant="default"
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
              leftSection={
                busyLabel === 'Regenerating' ? (
                  <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                ) : (
                  <RotateCcw size={12} aria-hidden="true" />
                )
              }
            >
              Regenerate
            </Button>
          )}

          {canShowSkipButton &&
            (confirmingSkip && !mutationBlocked ? (
              <div className="aq-confirm-inline">
                <span className="aq-muted">Skip slot?</span>
                <Button
                  size="xs"
                  color="red"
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
                </Button>
                <Button
                  size="xs"
                  variant="subtle"
                  onClick={() => onRequestSkipConfirm(null)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                size="xs"
                variant="subtle"
                color="red"
                disabled={Boolean(busyLabel) || mutationBlocked}
                title={skipBlockedReason ?? undefined}
                onClick={() => onRequestSkipConfirm(slot.id)}
                leftSection={<SkipForward size={12} aria-hidden="true" />}
              >
                Skip
              </Button>
            ))}
        </div>

        {job?.status === 'COMPLETED' ? (
          <Button
            size="sm"
            color={overdue ? 'yellow' : undefined}
            disabled={Boolean(busyLabel)}
            data-testid={`aq-approve-${slot.id}`}
            onClick={handleApprove}
            leftSection={
              busyLabel === 'Approving' ? (
                <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 size={13} aria-hidden="true" />
              )
            }
          >
            {effectiveApproveLabel}
          </Button>
        ) : job?.status === 'APPROVED' ? (
          <Tooltip
            label={derivedScheduled ? DERIVED_SCHEDULED_TOOLTIP : undefined}
            disabled={!derivedScheduled}
            multiline
            maw={280}
          >
            <Badge size="xs" variant="light" color="violet">
              {derivedScheduled ? 'APPROVED · Scheduled*' : 'APPROVED'} · Auto-publishes at{' '}
              {formatClockInZone(slot.scheduledAt, effectiveZone)} {effectiveZoneLabel}
            </Badge>
          </Tooltip>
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
