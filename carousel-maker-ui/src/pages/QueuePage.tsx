import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  ImageOff,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  approveCarouselJob,
  fetchCarouselJobs,
  getInstaApiBaseUrl,
  publishCarouselJobNow,
  retryCarouselJob,
  type CarouselJob,
} from '../services/instaApi';
import {
  classifyPublishOutcome,
  formatScheduledAt,
  getHttpsThumbnailUrl,
  getStatusLabel,
  getStatusTone,
  toDatetimeLocalValue,
  type QueueActionFeedback,
} from '../utils/queueHelpers';

const QUEUE_QUERY_KEY = ['carousel-jobs'] as const;

type QueueActionKind = 'approve' | 'publish-now' | 'retry';

const ACTION_PENDING_LABELS: Readonly<Record<QueueActionKind, string>> = {
  approve: 'Approving…',
  'publish-now': 'Publishing…',
  retry: 'Retrying…',
};

const shortId = (id: string): string => (id.length > 12 ? `${id.slice(0, 8)}…` : id);

export default function QueuePage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const highlightedJobId = searchParams.get('jobId')?.trim() || null;
  const apiBaseUrl = getInstaApiBaseUrl();

  const [pendingActions, setPendingActions] = useState<Record<string, QueueActionKind>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [actionNotices, setActionNotices] = useState<Record<string, string>>({});
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, string>>({});
  const [resetContainerFlags, setResetContainerFlags] = useState<Record<string, boolean>>({});
  const [brokenThumbnails, setBrokenThumbnails] = useState<Record<string, true>>({});

  // Synchronous guard so rapid double-clicks cannot fire duplicate POSTs before React re-renders
  const inFlightJobsRef = useRef<Set<string>>(new Set());

  const {
    data: jobs,
    error: queryError,
    isLoading,
    isFetching,
    refetch,
  } = useQuery<CarouselJob[], Error>({
    queryKey: QUEUE_QUERY_KEY,
    queryFn: ({ signal }) => fetchCarouselJobs({ signal }),
  });

  const jobList = jobs ?? [];
  const loadErrorMessage = queryError ? queryError.message || 'Failed to load queue jobs.' : null;

  const counts = jobList.reduce(
    (acc, job) => {
      acc.total += 1;
      if (job.status === 'COMPLETED') acc.awaitingApproval += 1;
      if (job.status === 'APPROVED') acc.approved += 1;
      if (job.status === 'PUBLISHED') acc.published += 1;
      if (job.status === 'FAILED' || job.status === 'PUBLISH_FAILED') acc.failed += 1;
      return acc;
    },
    { total: 0, awaitingApproval: 0, approved: 0, published: 0, failed: 0 },
  );

  const globalDryRun = jobList.length > 0 ? jobList[0].dryRun : null;

  const clearActionError = (jobId: string) => {
    setActionErrors((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  };

  const clearActionNotice = (jobId: string) => {
    setActionNotices((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  };

  const runJobAction = async (
    jobId: string,
    kind: QueueActionKind,
    execute: () => Promise<CarouselJob>,
    resolveFeedback: (updated: CarouselJob) => QueueActionFeedback,
    onSuccessCleanup?: () => void,
  ) => {
    if (inFlightJobsRef.current.has(jobId)) {
      return;
    }

    inFlightJobsRef.current.add(jobId);
    setPendingActions((prev) => ({ ...prev, [jobId]: kind }));
    clearActionError(jobId);
    clearActionNotice(jobId);

    try {
      const updated = await execute();
      queryClient.setQueryData<CarouselJob[]>(QUEUE_QUERY_KEY, (current) => {
        if (!current) return [updated];
        const exists = current.some((item) => item.jobId === updated.jobId);
        if (!exists) return [updated, ...current];
        return current.map((item) => (item.jobId === updated.jobId ? updated : item));
      });
      onSuccessCleanup?.();
      const feedback = resolveFeedback(updated);
      if (feedback.kind === 'error') {
        setActionErrors((prev) => ({ ...prev, [jobId]: feedback.text }));
      } else {
        setActionNotices((prev) => ({ ...prev, [jobId]: feedback.text }));
      }
      await queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to ${kind} job.`;
      setActionErrors((prev) => ({ ...prev, [jobId]: message }));
    } finally {
      inFlightJobsRef.current.delete(jobId);
      setPendingActions((prev) => {
        if (!(jobId in prev)) return prev;
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
    }
  };

  const handleApprove = (job: CarouselJob) => {
    const rawSchedule =
      job.jobId in scheduleDrafts ? scheduleDrafts[job.jobId] : toDatetimeLocalValue(job.scheduledAt);
    void runJobAction(
      job.jobId,
      'approve',
      () => approveCarouselJob(job.jobId, rawSchedule.trim() ? rawSchedule : null),
      (updated) => ({
        kind: 'notice',
        text: updated.scheduledAt
          ? `Approved and scheduled for ${formatScheduledAt(updated.scheduledAt)}.`
          : 'Approved for immediate publishing.',
      }),
      () => {
        setScheduleDrafts((prev) => {
          if (!(job.jobId in prev)) return prev;
          const next = { ...prev };
          delete next[job.jobId];
          return next;
        });
      },
    );
  };

  const handlePublishNow = (job: CarouselJob) => {
    void runJobAction(
      job.jobId,
      'publish-now',
      () => publishCarouselJobNow(job.jobId),
      classifyPublishOutcome,
    );
  };

  const handleRetry = (job: CarouselJob) => {
    const resetContainer = Boolean(resetContainerFlags[job.jobId]);
    void runJobAction(
      job.jobId,
      'retry',
      () => retryCarouselJob(job.jobId, { resetContainer }),
      () => ({
        kind: 'notice',
        text: resetContainer
          ? 'Queued for retry with container reset.'
          : 'Queued for retry (resuming saved container if present).',
      }),
      () => {
        setResetContainerFlags((prev) => {
          if (!(job.jobId in prev)) return prev;
          const next = { ...prev };
          delete next[job.jobId];
          return next;
        });
      },
    );
  };

  return (
    <div className="queue-page-shell">
      <header className="queue-page-header">
        <div className="logo-container">
          <div className="logo-badge queue-logo-badge">QUEUE</div>
          <h1 className="app-title">Publish &amp; Schedule Queue</h1>
        </div>

        <div className="header-actions queue-header-actions">
          <code className="queue-api-chip" title="Configured insta-api base URL">
            {apiBaseUrl}
          </code>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw size={14} className={isFetching ? 'auto-icon-spin' : ''} aria-hidden="true" />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      <main className="queue-main">
        <section className="queue-summary-bar" aria-label="Queue summary">
          <div className="queue-stat-card">
            <span className="queue-stat-label">Total Jobs</span>
            <span className="queue-stat-value">{counts.total}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Awaiting Approval</span>
            <span className="queue-stat-value queue-stat-warning">{counts.awaitingApproval}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Approved</span>
            <span className="queue-stat-value queue-stat-info">{counts.approved}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Published</span>
            <span className="queue-stat-value queue-stat-success">{counts.published}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Failed</span>
            <span className="queue-stat-value queue-stat-danger">{counts.failed}</span>
          </div>
          {globalDryRun !== null && (
            <div
              className={`queue-mode-pill ${globalDryRun ? 'queue-mode-dry-run' : 'queue-mode-live'}`}
              title={
                globalDryRun
                  ? 'instagram.dry-run=true — media_publish is disabled'
                  : 'instagram.dry-run=false — publishing is live'
              }
            >
              {globalDryRun ? 'DRY RUN MODE' : 'LIVE MODE'}
            </div>
          )}
        </section>

        {loadErrorMessage && (
          <div role="alert" className="alert-banner queue-banner">
            <span className="queue-banner-text">
              <AlertTriangle size={16} aria-hidden="true" />
              {jobList.length > 0
                ? `Could not refresh queue: ${loadErrorMessage}`
                : loadErrorMessage}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void refetch()}
              disabled={isFetching}
            >
              Retry Load
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="queue-state-box" role="status" aria-live="polite">
            <Loader2 size={24} className="auto-icon-spin queue-state-icon" aria-hidden="true" />
            <p className="queue-state-title">Loading carousel jobs…</p>
            <p className="queue-state-desc">Fetching recent jobs from {apiBaseUrl}/api/v1/carousels</p>
          </div>
        ) : jobList.length === 0 && !loadErrorMessage ? (
          <div className="queue-state-box">
            <div className="auto-empty-badge">insta-api • /api/v1/carousels</div>
            <h2 className="queue-state-title">No carousel jobs yet</h2>
            <p className="queue-state-desc">
              Generate or upload a carousel to review, schedule, and publish it from this queue.
            </p>
          </div>
        ) : jobList.length > 0 ? (
          <div className="queue-job-list" aria-label="Carousel jobs">
            {jobList.map((job) => {
              const thumbnailUrl = getHttpsThumbnailUrl(job.imageUrls);
              const thumbKey = thumbnailUrl ? `${job.jobId}:${thumbnailUrl}` : '';
              const showThumbnail = Boolean(thumbnailUrl && !brokenThumbnails[thumbKey]);
              const tone = getStatusTone(job.status);
              const pendingAction = pendingActions[job.jobId];
              const isBusy = Boolean(pendingAction);
              const rowError = actionErrors[job.jobId];
              const rowNotice = actionNotices[job.jobId];
              const scheduleValue =
                job.jobId in scheduleDrafts
                  ? scheduleDrafts[job.jobId]
                  : toDatetimeLocalValue(job.scheduledAt);
              const resetContainer = Boolean(resetContainerFlags[job.jobId]);

              return (
                <article
                  key={job.jobId}
                  className={`queue-job-card queue-job-card--${tone}${
                    highlightedJobId === job.jobId ? ' queue-job-card--highlighted' : ''
                  }`}
                  data-job-id={job.jobId}
                  data-status={job.status}
                  data-highlighted={highlightedJobId === job.jobId ? 'true' : undefined}
                >
                  <div className="queue-thumb-frame">
                    {showThumbnail && thumbnailUrl ? (
                      <img
                        src={thumbnailUrl}
                        alt={`Slide 1 preview for ${job.topic || job.jobId}`}
                        className="queue-thumb-img"
                        loading="lazy"
                        onError={() =>
                          setBrokenThumbnails((prev) => ({ ...prev, [thumbKey]: true }))
                        }
                      />
                    ) : (
                      <div className="queue-thumb-placeholder" title="No valid public HTTPS thumbnail URL">
                        <ImageOff size={20} aria-hidden="true" />
                        <span>No HTTPS preview</span>
                      </div>
                    )}
                  </div>

                  <div className="queue-job-body">
                    <div className="queue-job-top">
                      <div className="queue-job-title-block">
                        <h2 className="queue-job-topic">{job.topic || 'Untitled carousel'}</h2>
                        <span className="queue-job-id" title={job.jobId}>
                          ID: {shortId(job.jobId)}
                        </span>
                      </div>

                      <div className="queue-badges">
                        <span className={`queue-status-badge queue-status-badge--${tone}`}>
                          {getStatusLabel(job.status)}
                        </span>
                        <span
                          className={`queue-dryrun-badge ${job.dryRun ? 'is-dry-run' : 'is-live'}`}
                        >
                          {job.dryRun ? 'DRY RUN' : 'LIVE'}
                        </span>
                      </div>
                    </div>

                    <dl className="queue-meta-grid">
                      <div className="queue-meta-item">
                        <dt>
                          <Clock size={12} aria-hidden="true" />
                          Scheduled At
                        </dt>
                        <dd>{formatScheduledAt(job.scheduledAt)}</dd>
                      </div>

                      <div className="queue-meta-item">
                        <dt>Instagram Media ID</dt>
                        <dd className="queue-meta-mono">
                          {job.instagramMediaId ? job.instagramMediaId : '—'}
                        </dd>
                      </div>

                      {job.instagramContainerId && (
                        <div className="queue-meta-item">
                          <dt>Container ID</dt>
                          <dd className="queue-meta-mono">{job.instagramContainerId}</dd>
                        </div>
                      )}

                      {job.imageUrls.length > 0 && (
                        <div className="queue-meta-item">
                          <dt>Slides</dt>
                          <dd>{job.imageUrls.length}</dd>
                        </div>
                      )}
                    </dl>

                    {job.errorMessage && (
                      <div className="queue-job-error-box">
                        <AlertTriangle size={14} aria-hidden="true" />
                        <span>{job.errorMessage}</span>
                      </div>
                    )}

                    {rowError && (
                      <div role="alert" className="queue-action-error">
                        <span>{rowError}</span>
                        <button
                          type="button"
                          className="queue-dismiss-btn"
                          onClick={() => clearActionError(job.jobId)}
                          aria-label={`Dismiss error for ${job.topic || job.jobId}`}
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}

                    {rowNotice && !rowError && (
                      <div role="status" aria-live="polite" className="queue-action-notice">
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>{rowNotice}</span>
                      </div>
                    )}

                    <div className="queue-job-actions">
                      {job.status === 'COMPLETED' && (
                        <form
                          className="queue-approve-form"
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleApprove(job);
                          }}
                        >
                          <label className="queue-schedule-label">
                            <Calendar size={13} aria-hidden="true" />
                            <span className="sr-only">
                              Schedule date and time for {job.topic || job.jobId}
                            </span>
                            <input
                              type="datetime-local"
                              className="queue-schedule-input"
                              value={scheduleValue}
                              disabled={isBusy}
                              onChange={(e) =>
                                setScheduleDrafts((prev) => ({
                                  ...prev,
                                  [job.jobId]: e.target.value,
                                }))
                              }
                            />
                          </label>
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={isBusy}
                            aria-busy={pendingAction === 'approve'}
                          >
                            {pendingAction === 'approve' ? (
                              <>
                                <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                                {ACTION_PENDING_LABELS.approve}
                              </>
                            ) : (
                              <>
                                <CheckCircle2 size={14} aria-hidden="true" />
                                {scheduleValue.trim() ? 'Approve & Schedule' : 'Approve'}
                              </>
                            )}
                          </button>
                        </form>
                      )}

                      {job.status === 'APPROVED' && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={isBusy}
                          aria-busy={pendingAction === 'publish-now'}
                          onClick={() => handlePublishNow(job)}
                        >
                          {pendingAction === 'publish-now' ? (
                            <>
                              <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                              {ACTION_PENDING_LABELS['publish-now']}
                            </>
                          ) : (
                            <>
                              <Send size={14} aria-hidden="true" />
                              Publish Now
                            </>
                          )}
                        </button>
                      )}

                      {job.status === 'PUBLISH_FAILED' && (
                        <div className="queue-retry-group">
                          <label className="queue-reset-toggle">
                            <input
                              type="checkbox"
                              checked={resetContainer}
                              disabled={isBusy}
                              onChange={(e) =>
                                setResetContainerFlags((prev) => ({
                                  ...prev,
                                  [job.jobId]: e.target.checked,
                                }))
                              }
                            />
                            <span>Reset Container</span>
                          </label>
                          <button
                            type="button"
                            className="btn btn-sm queue-retry-btn"
                            disabled={isBusy}
                            aria-busy={pendingAction === 'retry'}
                            onClick={() => handleRetry(job)}
                          >
                            {pendingAction === 'retry' ? (
                              <>
                                <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                                {ACTION_PENDING_LABELS.retry}
                              </>
                            ) : (
                              <>
                                <RotateCcw size={14} aria-hidden="true" />
                                Retry
                              </>
                            )}
                          </button>
                        </div>
                      )}

                      {job.status === 'PUBLISHED' && (
                        <span className="queue-readonly-hint queue-readonly-hint--success">
                          <CheckCircle2 size={13} aria-hidden="true" />
                          Live on Instagram
                        </span>
                      )}

                      {(job.status === 'PENDING' ||
                        job.status === 'GENERATING' ||
                        job.status === 'RENDERING' ||
                        job.status === 'PUBLISHING') && (
                        <span className="queue-readonly-hint">
                          <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
                          Processing…
                        </span>
                      )}

                      {job.status === 'FAILED' && (
                        <span className="queue-readonly-hint queue-readonly-hint--danger">
                          Generation/render failed
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </main>
    </div>
  );
}
