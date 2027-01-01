import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  ImageOff,
  Loader2,
  Repeat2,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { getBrowserTimeZoneShortLabel } from '../utils/dateTime';
import {
  buildSchedulePresets,
  canDeleteJob,
  canRepurposeJob,
  canRescheduleJob,
  canUnscheduleJob,
  formatReelDuration,
  formatScheduledAt,
  formatShortSourceJobId,
  formatVideoSize,
  getDeleteDisabledReason,
  getDerivedQueueCategory,
  getDerivedQueueCategoryLabel,
  getFormatChipVariant,
  getHttpsThumbnailUrl,
  getHttpsVideoUrl,
  getQaScoreLabel,
  getQaScoreTone,
  getSafePdfUrl,
  getStatusLabel,
  getStatusTone,
  isDerivedScheduled,
  isInFlightGenerationStatus,
  isInFlightJobStatus,
  isReelJob,
  toDatetimeLocalValue,
  type CarouselJob,
} from '../utils/queueHelpers';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import {
  classifyJobAccountLabel,
  getHealthStatusTone,
} from '../utils/instagramAccountHelpers';

interface QueueJobDrawerProps {
  job: CarouselJob | null;
  initialScheduleValue: string;
  dropTargetDate: string | null;
  isSavingSchedule: boolean;
  isRetrying: boolean;
  isPublishing: boolean;
  isReopening: boolean;
  isUnscheduling?: boolean;
  isDeleting?: boolean;
  resetContainer: boolean;
  errorMessage: string | null;
  noticeMessage: string | null;
  onClose: () => void;
  onDismissError: () => void;
  onToggleResetContainer: (checked: boolean) => void;
  onSaveSchedule: (job: CarouselJob, scheduleValue: string) => void;
  onRetry: (job: CarouselJob) => void;
  onPublishNow: (job: CarouselJob) => void;
  onUnschedule?: (job: CarouselJob) => void;
  onRequestDelete?: (job: CarouselJob) => void;
  onReopenInStudio: (job: CarouselJob) => void;
  onOpenRepurpose?: (job: CarouselJob) => void;
  onSelectSourceJob?: (sourceJobId: string) => void;
  suspendKeyboard?: boolean;
}

const shortId = (id: string): string => (id.length > 16 ? `${id.slice(0, 12)}…` : id);

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function QueueJobDrawer({
  job,
  initialScheduleValue,
  dropTargetDate,
  isSavingSchedule,
  isRetrying,
  isPublishing,
  isReopening,
  isUnscheduling = false,
  isDeleting = false,
  resetContainer,
  errorMessage,
  noticeMessage,
  onClose,
  onDismissError,
  onToggleResetContainer,
  onSaveSchedule,
  onRetry,
  onPublishNow,
  onUnschedule,
  onRequestDelete,
  onReopenInStudio,
  onOpenRepurpose,
  onSelectSourceJob,
  suspendKeyboard = false,
}: QueueJobDrawerProps) {
  const scheduleInputId = useId();
  const drawerRef = useRef<HTMLElement | null>(null);
  const { accountsById } = useInstagramAccounts();
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [scheduleDraft, setScheduleDraft] = useState(initialScheduleValue);
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);
  const [brokenThumb, setBrokenThumb] = useState(false);

  const presets = useMemo(() => buildSchedulePresets(), []);
  const isOpen = job !== null;

  useEffect(() => {
    setScheduleDraft(initialScheduleValue);
    setLocalValidationError(null);
    setBrokenThumb(false);
  }, [job?.jobId, initialScheduleValue]);

  useEffect(() => {
    if (!isOpen || suspendKeyboard) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move initial focus inside the dialog for keyboard/screen-reader users.
    const focusTarget = closeBtnRef.current ?? drawerRef.current;
    focusTarget?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }

      if (event.key !== 'Tab' || !drawerRef.current) return;
      const focusables = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);

      if (focusables.length === 0) {
        event.preventDefault();
        drawerRef.current.focus();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !drawerRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !drawerRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [isOpen, suspendKeyboard, onClose]);

  if (!job) {
    return null;
  }

  const category = getDerivedQueueCategory(job);
  const categoryLabel = getDerivedQueueCategoryLabel(category);
  const derivedScheduled = isDerivedScheduled(job);
  const rawTone = getStatusTone(job.status);
  const reschedulable = canRescheduleJob(job);
  const unschedulable = canUnscheduleJob(job);
  const deletable = canDeleteJob(job);
  const deleteDisabledReason = getDeleteDisabledReason(job);
  const isBusy = isSavingSchedule || isRetrying || isPublishing || isUnscheduling || isDeleting;
  const isInFlight = isInFlightJobStatus(job.status);
  const isCancelDelete = isInFlightGenerationStatus(job.status);

  const isReel = isReelJob(job);
  const safeVideoUrl = isReel ? getHttpsVideoUrl(job.videoUrl) : null;
  const safeCoverUrl = isReel ? getHttpsVideoUrl(job.coverUrl) : null;
  const reelDurationLabel = isReel ? formatReelDuration(job.durationSeconds) : null;
  const reelSizeLabel = isReel ? formatVideoSize(job.videoSizeBytes) : null;
  const thumbnailUrl = safeCoverUrl ?? getHttpsThumbnailUrl(job.imageUrls);
  const safePdfUrl = getSafePdfUrl(job.pdfUrl);
  const hasQaScore = typeof job.qaScore === 'number' && Number.isFinite(job.qaScore);
  const qaTone = hasQaScore ? getQaScoreTone(job.qaScore as number) : null;
  const qaNotes =
    typeof job.qaNotes === 'string' && job.qaNotes.trim().length > 0 ? job.qaNotes.trim() : null;
  const hasCarouselJson =
    typeof job.carouselJson === 'string' && job.carouselJson.trim().length > 0;
  const displayError = localValidationError ?? errorMessage;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reschedulable || isBusy) return;

    const trimmed = scheduleDraft.trim();
    if (job.status === 'APPROVED' && !trimmed) {
      setLocalValidationError(
        'Pick a date and time to reschedule this approved job (unscheduling is not supported).',
      );
      return;
    }

    setLocalValidationError(null);
    onSaveSchedule(job, trimmed);
  };

  return (
    <div
      className="drawer-backdrop is-open"
      data-testid="job-drawer-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <aside
        ref={drawerRef}
        tabIndex={-1}
        className="drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="queue-drawer-title"
        data-testid="job-drawer"
      >
        <div className="drawer-head">
          <div className="drawer-head-text">
            <h2 id="queue-drawer-title" className="drawer-title">
              {job.topic || 'Untitled carousel'}
            </h2>
            <p className="drawer-subtitle" title={job.jobId}>
              ID: {shortId(job.jobId)}
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-sm drawer-close-btn"
            onClick={onClose}
            aria-label="Close job details drawer"
            data-testid="btn-drawer-close"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>

        <div className="drawer-body">
          {dropTargetDate && (
            <div className="drawer-drop-banner" role="status" data-testid="drawer-drop-banner">
              <Calendar size={14} aria-hidden="true" />
              <span>
                Dropped onto <strong>{dropTargetDate}</strong>. Review the time below and click{' '}
                <strong>{job.status === 'APPROVED' ? 'Save Schedule' : 'Approve & Schedule'}</strong>{' '}
                to persist.
              </span>
            </div>
          )}

          {displayError && (
            <div role="alert" className="queue-action-error" data-testid="drawer-error">
              <span>{displayError}</span>
              <button
                type="button"
                className="queue-dismiss-btn"
                aria-label="Dismiss drawer error"
                onClick={() => {
                  setLocalValidationError(null);
                  onDismissError();
                }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {noticeMessage && !displayError && (
            <div role="status" aria-live="polite" className="queue-action-notice" data-testid="drawer-notice">
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>{noticeMessage}</span>
            </div>
          )}

          <div className="drawer-status-card">
            <div className="drawer-badge-row">
              {(() => {
                const accountBadge = classifyJobAccountLabel(job, accountsById);
                return (
                  <>
                    <span
                      className={`ig-account-chip ig-account-chip--${accountBadge.kind}`}
                      title={accountBadge.tooltip}
                      data-testid="drawer-account-badge"
                    >
                      {accountBadge.status && (
                        <span
                          className={`ig-status-dot ig-status-dot--sm ig-status-dot--${getHealthStatusTone(
                            accountBadge.status,
                          )}`}
                        />
                      )}
                      {accountBadge.label}
                    </span>
                    <span
                      className={`ig-format-chip${
                        getFormatChipVariant(job.mediaFormat) === 'story'
                          ? ' ig-format-chip--story'
                          : getFormatChipVariant(job.mediaFormat) === 'reel'
                            ? ' ig-format-chip--reel'
                            : ''
                      }`}
                      data-testid="drawer-format-badge"
                    >
                      {job.mediaFormat || 'CAROUSEL'}
                    </span>
                    {reelDurationLabel && (
                      <span className="reel-meta-chip" data-testid="drawer-reel-duration">
                        {reelDurationLabel}
                      </span>
                    )}
                    {reelSizeLabel && (
                      <span className="reel-meta-chip" data-testid="drawer-reel-size">
                        {reelSizeLabel}
                      </span>
                    )}
                    {job.sourceJobId && (
                      <button
                        type="button"
                        className="lineage-chip"
                        data-testid="drawer-source-lineage"
                        title={`Repurposed from job ${job.sourceJobId}`}
                        onClick={() => onSelectSourceJob?.(job.sourceJobId!)}
                      >
                        Source deck: {formatShortSourceJobId(job.sourceJobId)}
                      </button>
                    )}
                  </>
                );
              })()}
              <span
                className={`queue-status-badge queue-status-badge--${rawTone}`}
                data-testid="drawer-raw-status"
              >
                {getStatusLabel(job.status)}
              </span>
              {derivedScheduled && (
                <span
                  className="cal-timeline-status ev-scheduled"
                  data-testid="drawer-derived-scheduled"
                >
                  Derived: {categoryLabel}*
                </span>
              )}
              <span className={`queue-dryrun-badge ${job.dryRun ? 'is-dry-run' : 'is-live'}`}>
                {job.dryRun ? 'DRY RUN' : 'LIVE'}
              </span>
            </div>
            {derivedScheduled && (
              <p className="drawer-rule-note" data-testid="drawer-scheduled-rule">
                <strong>Derived Scheduled rule:</strong> Shown as <code>Scheduled*</code> on the
                calendar because raw <code>JobStatus</code> is <code>APPROVED</code> and{' '}
                <code>scheduledAt</code> is set (<code>{formatScheduledAt(job.scheduledAt)}</code>).
              </p>
            )}
          </div>

          {isReel && (
            <section className="drawer-section drawer-video-section" aria-label="Reel video preview">
              <div className="drawer-section-head">
                <span className="drawer-section-label">Reel Preview (9:16)</span>
                {job.audioTrackId && (
                  <span className="reel-meta-chip">Audio: {job.audioTrackId}</span>
                )}
              </div>
              {safeVideoUrl ? (
                <div className="drawer-video-wrap">
                  <video
                    controls
                    preload="metadata"
                    src={safeVideoUrl}
                    poster={safeCoverUrl ?? undefined}
                    className="drawer-video-player"
                    data-testid="drawer-reel-video"
                  />
                </div>
              ) : (
                <p className="drawer-readonly-note" data-testid="drawer-reel-video-unavailable">
                  {isInFlight
                    ? 'Rendering 9:16 MP4 via video-renderer…'
                    : 'No valid public HTTPS video URL available for inline preview.'}
                </p>
              )}
            </section>
          )}

          <div className="drawer-preview-row">
            <div className="drawer-thumb">
              {thumbnailUrl && !brokenThumb ? (
                <img
                  src={thumbnailUrl}
                  alt={`Slide 1 preview for ${job.topic || job.jobId}`}
                  className="queue-thumb-img"
                  onError={() => setBrokenThumb(true)}
                />
              ) : (
                <div className="queue-thumb-placeholder">
                  <ImageOff size={16} aria-hidden="true" />
                  <span>No HTTPS</span>
                </div>
              )}
            </div>

            <dl className="drawer-meta-list">
              <div>
                <dt>
                  <Clock size={11} aria-hidden="true" />
                  Scheduled At ({getBrowserTimeZoneShortLabel()})
                </dt>
                <dd>{formatScheduledAt(job.scheduledAt)}</dd>
              </div>
              {job.createdAt && (
                <div>
                  <dt>Created At</dt>
                  <dd>{formatScheduledAt(job.createdAt)}</dd>
                </div>
              )}
              {isReel ? (
                <>
                  {reelDurationLabel && (
                    <div>
                      <dt>Duration</dt>
                      <dd>{reelDurationLabel}</dd>
                    </div>
                  )}
                  {reelSizeLabel && (
                    <div>
                      <dt>File Size</dt>
                      <dd>{reelSizeLabel}</dd>
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <dt>Slides</dt>
                  <dd>{job.imageUrls.length}</dd>
                </div>
              )}
              {job.instagramMediaId && (
                <div>
                  <dt>Media ID</dt>
                  <dd className="queue-meta-mono">{job.instagramMediaId}</dd>
                </div>
              )}
            </dl>
          </div>

          {(hasQaScore || qaNotes || safePdfUrl) && (
            <section className="drawer-section" aria-label="Visual QA details">
              <div className="drawer-section-head">
                <span className="drawer-section-label">Quality Assurance</span>
                {hasQaScore && qaTone && (
                  <span
                    className={`queue-qa-badge queue-qa-badge--${qaTone}`}
                    data-testid="drawer-qa-score"
                  >
                    QA {job.qaScore} · {getQaScoreLabel(job.qaScore as number)}
                  </span>
                )}
              </div>
              {qaNotes && (
                <p className="drawer-qa-notes" data-testid="drawer-qa-notes">
                  {qaNotes}
                </p>
              )}
              {safePdfUrl && (
                <a
                  href={safePdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="queue-pdf-link"
                >
                  <FileText size={13} aria-hidden="true" />
                  <span>View PDF</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </a>
              )}
            </section>
          )}

          {job.errorMessage && (
            <div className="queue-job-error-box" data-testid="drawer-job-error">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>{job.errorMessage}</span>
            </div>
          )}

          {reschedulable ? (
            <form
              className="drawer-section drawer-schedule-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <label htmlFor={scheduleInputId} className="drawer-section-label">
                {job.status === 'APPROVED' ? 'Reschedule Date & Time' : 'Schedule & Approve'}
              </label>
              <div className="drawer-preset-chips" role="group" aria-label="Quick schedule presets">
                {presets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`drawer-preset-chip${
                      scheduleDraft === preset.value ? ' is-active' : ''
                    }`}
                    disabled={isBusy}
                    data-testid={`preset-chip-${preset.id}`}
                    onClick={() => {
                      setScheduleDraft(preset.value);
                      setLocalValidationError(null);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <input
                id={scheduleInputId}
                type="datetime-local"
                className="channel-handle-input form-input-compact queue-datetime-input"
                value={scheduleDraft}
                disabled={isBusy}
                data-testid="drawer-schedule-input"
                onChange={(e) => {
                  setScheduleDraft(e.target.value);
                  setLocalValidationError(null);
                }}
              />
              {job.scheduledAt && (
                <button
                  type="button"
                  className="drawer-reset-time-btn"
                  disabled={isBusy}
                  onClick={() => {
                    setScheduleDraft(toDatetimeLocalValue(job.scheduledAt));
                    setLocalValidationError(null);
                  }}
                >
                  Revert to saved ({formatScheduledAt(job.scheduledAt)})
                </button>
              )}
              <button
                type="submit"
                className="btn btn-primary btn-sm drawer-save-btn"
                disabled={isBusy}
                aria-busy={isSavingSchedule}
                data-testid="btn-drawer-save-schedule"
              >
                {isSavingSchedule ? (
                  <>
                    <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                    Saving…
                  </>
                ) : (
                  <>
                    <Save size={14} aria-hidden="true" />
                    {job.status === 'APPROVED'
                      ? 'Save Schedule'
                      : scheduleDraft.trim()
                        ? 'Approve & Schedule'
                        : 'Approve Immediately'}
                  </>
                )}
              </button>
            </form>
          ) : (
            <section className="drawer-section">
              <p className="drawer-readonly-note">
                {job.status === 'PUBLISHED'
                  ? 'This carousel is already published and cannot be rescheduled.'
                  : isInFlight
                    ? 'Rescheduling is unavailable while this job is processing.'
                    : job.status === 'PUBLISH_FAILED'
                      ? 'Use Retry below to move this job back to APPROVED before rescheduling.'
                      : 'Generation/render failed jobs cannot be scheduled.'}
              </p>
            </section>
          )}

          {job.status === 'PUBLISH_FAILED' && (
            <section className="drawer-section drawer-retry-box">
              <span className="drawer-section-label">Publish Recovery</span>
              <label className="queue-reset-toggle">
                <input
                  type="checkbox"
                  checked={resetContainer}
                  disabled={isBusy}
                  onChange={(e) => onToggleResetContainer(e.target.checked)}
                />
                <span>Reset Container ID on retry</span>
              </label>
              <button
                type="button"
                className="btn btn-sm queue-retry-btn"
                disabled={isBusy}
                aria-busy={isRetrying}
                data-testid="btn-drawer-retry"
                onClick={() => onRetry(job)}
              >
                {isRetrying ? (
                  <>
                    <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                    Retrying…
                  </>
                ) : (
                  <>
                    <RotateCcw size={14} aria-hidden="true" />
                    Retry Publish
                  </>
                )}
              </button>
            </section>
          )}

          {(onUnschedule || onRequestDelete) && (
            <section
              className="drawer-section drawer-danger-zone"
              aria-label="Manage and danger zone"
              data-testid="drawer-danger-zone"
            >
              <span className="drawer-section-label">Manage Job</span>
              <div className="drawer-manage-actions">
                {onUnschedule && unschedulable && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isBusy}
                    aria-busy={isUnscheduling}
                    data-testid="btn-drawer-unschedule"
                    onClick={() => onUnschedule(job)}
                  >
                    {isUnscheduling ? (
                      <>
                        <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                        Unscheduling…
                      </>
                    ) : (
                      <>
                        <Undo2 size={14} aria-hidden="true" />
                        Unschedule
                      </>
                    )}
                  </button>
                )}

                {onRequestDelete && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    disabled={!deletable || isBusy}
                    aria-busy={isDeleting}
                    title={deleteDisabledReason ?? 'Delete this job from the Publish Queue'}
                    data-testid="btn-drawer-delete"
                    onClick={() => onRequestDelete(job)}
                  >
                    {isDeleting ? (
                      <>
                        <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                        {isCancelDelete ? 'Cancelling…' : 'Deleting…'}
                      </>
                    ) : (
                      <>
                        <Trash2 size={14} aria-hidden="true" />
                        {isCancelDelete ? 'Cancel & Delete' : 'Delete Job'}
                      </>
                    )}
                  </button>
                )}
              </div>
              {unschedulable && onUnschedule && (
                <p className="drawer-manage-note">
                  Unschedule moves this job back to <code>COMPLETED</code> and clears{' '}
                  <code>scheduledAt</code> so it will not publish automatically.
                </p>
              )}
              {deleteDisabledReason && onRequestDelete && (
                <p className="drawer-manage-note" data-testid="drawer-delete-disabled-reason">
                  {deleteDisabledReason}
                </p>
              )}
            </section>
          )}
        </div>

        <div className="drawer-foot">
          {job.status === 'APPROVED' && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={isBusy}
              aria-busy={isPublishing}
              data-testid="btn-drawer-publish-now"
              onClick={() => onPublishNow(job)}
            >
              {isPublishing ? (
                <>
                  <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                  Publishing…
                </>
              ) : (
                <>
                  <Send size={14} aria-hidden="true" />
                  Publish Now
                </>
              )}
            </button>
          )}

          {onOpenRepurpose && canRepurposeJob(job) && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={!hasCarouselJson || isBusy}
              data-testid="btn-drawer-repurpose"
              onClick={() => onOpenRepurpose(job)}
              title={
                hasCarouselJson
                  ? 'Repurpose this deck into a Story (9:16), Feed Single JPEG, or Reel (9:16)'
                  : 'No saved carousel JSON available to repurpose'
              }
            >
              <Repeat2 size={14} aria-hidden="true" />
              Repurpose…
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm queue-reopen-btn"
            disabled={!hasCarouselJson || isReopening}
            aria-busy={isReopening}
            data-testid="btn-drawer-reopen"
            onClick={() => onReopenInStudio(job)}
            title={
              hasCarouselJson
                ? "Import this job's carousel JSON into Classic Studio"
                : 'No saved carousel JSON available to reopen in Studio'
            }
          >
            {isReopening ? (
              <>
                <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                Opening…
              </>
            ) : (
              <>
                <FolderOpen size={14} aria-hidden="true" />
                Reopen in Studio
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}
