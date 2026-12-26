import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  approveCarouselJob,
  fetchCarouselJobs,
  getInstaApiBaseUrl,
  publishCarouselJobNow,
  retryCarouselJob,
  submitCarouselJob,
  type CarouselJob,
  type JobStatusEvent,
} from '../services/instaApi';
import { useJobEvents } from '../hooks/useJobEvents';
import {
  classifyPublishOutcome,
  formatScheduledAt,
  getHttpsThumbnailUrl,
  getQaScoreLabel,
  getQaScoreTone,
  getSafePdfUrl,
  getStatusLabel,
  getStatusTone,
  isInFlightJobStatus,
  toDatetimeLocalValue,
  type QueueActionFeedback,
} from '../utils/queueHelpers';
import { reopenJobInStudio } from '../utils/reopenJobInStudio';

const QUEUE_QUERY_KEY = ['carousel-jobs'] as const;

type QueueActionKind = 'approve' | 'publish-now' | 'retry';

const ACTION_PENDING_LABELS: Readonly<Record<QueueActionKind, string>> = {
  approve: 'Approving…',
  'publish-now': 'Publishing…',
  retry: 'Retrying…',
};

const PILLAR_SUGGESTIONS = ['Go Bites', 'System Design', 'DevOps & Cloud', 'AI Engineering'] as const;
const TONE_OPTIONS = [
  { value: 'educational', label: 'Educational' },
  { value: 'punchy', label: 'Punchy' },
  { value: 'deep-dive', label: 'Deep Dive' },
  { value: 'contrarian', label: 'Contrarian' },
] as const;

const shortId = (id: string): string => (id.length > 12 ? `${id.slice(0, 8)}…` : id);

export default function QueuePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const highlightedJobId = searchParams.get('jobId')?.trim() || null;
  const apiBaseUrl = getInstaApiBaseUrl();

  const topicInputId = useId();
  const pillarInputId = useId();
  const toneSelectId = useId();
  const targetDateInputId = useId();
  const templateInputId = useId();

  const [pendingActions, setPendingActions] = useState<Record<string, QueueActionKind>>({});
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [actionNotices, setActionNotices] = useState<Record<string, string>>({});
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, string>>({});
  const [resetContainerFlags, setResetContainerFlags] = useState<Record<string, boolean>>({});
  const [brokenThumbnails, setBrokenThumbnails] = useState<Record<string, true>>({});
  const [reopeningJobs, setReopeningJobs] = useState<Record<string, true>>({});

  // New async generation job form state (E04-REQ-01)
  const [newTopic, setNewTopic] = useState('');
  const [newPillar, setNewPillar] = useState(DEFAULT_PILLAR);
  const [newTone, setNewTone] = useState(DEFAULT_TONE);
  const [newTargetDate, setNewTargetDate] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [isSubmittingJob, setIsSubmittingJob] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  // Synchronous guard so rapid double-clicks cannot fire duplicate POSTs before React re-renders
  const inFlightJobsRef = useRef<Set<string>>(new Set());
  const isSubmittingJobRef = useRef(false);
  const reopeningJobsRef = useRef<Set<string>>(new Set());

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

  const handleStatusEvent = useCallback(
    (event: JobStatusEvent) => {
      queryClient.setQueryData<CarouselJob[]>(QUEUE_QUERY_KEY, (current) => {
        if (!current) return current;
        return current.map((item) =>
          item.jobId === event.jobId
            ? {
                ...item,
                status: event.status,
                errorMessage:
                  (event.status === 'FAILED' || event.status === 'PUBLISH_FAILED') && event.message
                    ? event.message
                    : item.errorMessage,
              }
            : item,
        );
      });
    },
    [queryClient],
  );

  const handleJobHydrated = useCallback(
    (fresh: CarouselJob) => {
      queryClient.setQueryData<CarouselJob[]>(QUEUE_QUERY_KEY, (current) => {
        if (!current) return [fresh];
        const exists = current.some((item) => item.jobId === fresh.jobId);
        if (!exists) return [fresh, ...current];
        return current.map((item) => (item.jobId === fresh.jobId ? fresh : item));
      });
    },
    [queryClient],
  );

  const handleTerminalStatus = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY });
  }, [queryClient]);

  const { streamStates, liveMessages, fallbackErrors, retryStream } = useJobEvents({
    jobs: jobList,
    onStatusEvent: handleStatusEvent,
    onJobHydrated: handleJobHydrated,
    onTerminalStatus: handleTerminalStatus,
  });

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

  const handleSubmitNewJob = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmittingJobRef.current || isSubmittingJob) return;

    setSubmitError(null);
    setSubmitNotice(null);

    if (!newTopic.trim()) {
      setSubmitError('Topic is required to queue a generation job.');
      return;
    }
    if (!newPillar.trim()) {
      setSubmitError('Pillar is required to queue a generation job.');
      return;
    }
    if (!newTone.trim()) {
      setSubmitError('Tone is required to queue a generation job.');
      return;
    }

    isSubmittingJobRef.current = true;
    setIsSubmittingJob(true);
    try {
      const created = await submitCarouselJob({
        topic: newTopic,
        pillar: newPillar,
        tone: newTone,
        targetDate: newTargetDate || null,
        templateName: newTemplateName || null,
      });
      queryClient.setQueryData<CarouselJob[]>(QUEUE_QUERY_KEY, (current) => {
        if (!current) return [created];
        return [created, ...current.filter((item) => item.jobId !== created.jobId)];
      });
      setNewTopic('');
      setNewTargetDate('');
      setSubmitNotice(
        `Queued job ${shortId(created.jobId)} for "${created.topic}" — streaming live status.`,
      );
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to queue generation job.');
    } finally {
      isSubmittingJobRef.current = false;
      setIsSubmittingJob(false);
    }
  };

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

  const handleReopenInStudio = async (job: CarouselJob) => {
    if (reopeningJobsRef.current.has(job.jobId)) {
      return;
    }

    reopeningJobsRef.current.add(job.jobId);
    setReopeningJobs((prev) => ({ ...prev, [job.jobId]: true }));
    clearActionError(job.jobId);
    clearActionNotice(job.jobId);

    try {
      const result = await reopenJobInStudio(job, { navigate });
      if (!result.ok) {
        setActionErrors((prev) => ({ ...prev, [job.jobId]: result.error }));
      }
    } finally {
      reopeningJobsRef.current.delete(job.jobId);
      setReopeningJobs((prev) => {
        if (!(job.jobId in prev)) return prev;
        const next = { ...prev };
        delete next[job.jobId];
        return next;
      });
    }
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

        <section className="queue-new-job-card" aria-label="New Generation Job">
          <div className="queue-new-job-header">
            <div>
              <h2 className="queue-new-job-title">
                <Sparkles size={14} aria-hidden="true" />
                New Generation Job
              </h2>
              <p className="queue-new-job-sub">
                Submits an async <code>POST /api/v1/carousels</code> job and streams live SSE updates.
              </p>
            </div>
          </div>

          <form className="queue-new-job-form" onSubmit={(e) => void handleSubmitNewJob(e)} noValidate>
            <div className="queue-new-job-grid">
              <div className="queue-form-field queue-form-field--wide">
                <label htmlFor={topicInputId} className="queue-form-label">
                  Topic <span className="publish-required">*</span>
                </label>
                <input
                  id={topicInputId}
                  type="text"
                  className="channel-handle-input form-input-compact"
                  value={newTopic}
                  onChange={(e) => {
                    setNewTopic(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="https://github.com/spf13/cobra or Go Channels"
                  disabled={isSubmittingJob}
                />
              </div>

              <div className="queue-form-field">
                <label htmlFor={pillarInputId} className="queue-form-label">
                  Pillar <span className="publish-required">*</span>
                </label>
                <input
                  id={pillarInputId}
                  type="text"
                  list="queue-pillar-options"
                  className="channel-handle-input form-input-compact"
                  value={newPillar}
                  onChange={(e) => {
                    setNewPillar(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="Go Bites"
                  disabled={isSubmittingJob}
                />
                <datalist id="queue-pillar-options">
                  {PILLAR_SUGGESTIONS.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>

              <div className="queue-form-field">
                <label htmlFor={toneSelectId} className="queue-form-label">
                  Tone <span className="publish-required">*</span>
                </label>
                <select
                  id={toneSelectId}
                  className="channel-handle-input channel-handle-input--select form-input-compact"
                  value={newTone}
                  onChange={(e) => {
                    setNewTone(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={isSubmittingJob}
                >
                  {TONE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="queue-form-field">
                <label htmlFor={targetDateInputId} className="queue-form-label">
                  Target Date (optional)
                </label>
                <input
                  id={targetDateInputId}
                  type="datetime-local"
                  className="channel-handle-input form-input-compact queue-datetime-input"
                  value={newTargetDate}
                  onChange={(e) => {
                    setNewTargetDate(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={isSubmittingJob}
                />
              </div>

              <div className="queue-form-field">
                <label htmlFor={templateInputId} className="queue-form-label">
                  Template (optional)
                </label>
                <input
                  id={templateInputId}
                  type="text"
                  className="channel-handle-input form-input-compact"
                  value={newTemplateName}
                  onChange={(e) => {
                    setNewTemplateName(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="v1"
                  disabled={isSubmittingJob}
                />
              </div>

              <div className="queue-form-submit-wrap">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm queue-submit-job-btn"
                  disabled={isSubmittingJob}
                  aria-busy={isSubmittingJob}
                  data-testid="btn-queue-new-job"
                >
                  {isSubmittingJob ? (
                    <>
                      <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                      Queueing…
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} aria-hidden="true" />
                      Queue Job
                    </>
                  )}
                </button>
              </div>
            </div>

            {submitError && (
              <div role="alert" className="queue-action-error" data-testid="queue-submit-error">
                <span>{submitError}</span>
                <button
                  type="button"
                  className="queue-dismiss-btn"
                  onClick={() => setSubmitError(null)}
                  aria-label="Dismiss job submission error"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            )}

            {submitNotice && !submitError && (
              <div role="status" aria-live="polite" className="queue-action-notice">
                <CheckCircle2 size={14} aria-hidden="true" />
                <span>{submitNotice}</span>
              </div>
            )}
          </form>
        </section>

        {loadErrorMessage && (
          <div role="alert" className="alert-banner queue-banner" data-testid="queue-load-error">
            <span className="queue-banner-text">
              <WifiOff size={16} aria-hidden="true" />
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
          <div className="queue-skeleton-list" role="status" aria-label="Loading carousel jobs">
            <div className="queue-skeleton-card" />
            <div className="queue-skeleton-card" />
          </div>
        ) : jobList.length === 0 && !loadErrorMessage ? (
          <div className="queue-state-box" data-testid="queue-empty-state">
            <div className="auto-empty-badge">insta-api • /api/v1/carousels</div>
            <h2 className="queue-state-title">No carousel jobs yet</h2>
            <p className="queue-state-desc">
              Use <strong>New Generation Job</strong> above or upload from Studio to review,
              schedule, and publish carousels from this queue.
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
              const streamState = streamStates[job.jobId];
              const liveProgress = liveMessages[job.jobId];
              const fallbackError = fallbackErrors[job.jobId];
              const isInFlight = isInFlightJobStatus(job.status);
              const isReopening = Boolean(reopeningJobs[job.jobId]);
              const hasQaScore = typeof job.qaScore === 'number' && Number.isFinite(job.qaScore);
              const qaTone = hasQaScore ? getQaScoreTone(job.qaScore as number) : null;
              const qaNotesText =
                typeof job.qaNotes === 'string' && job.qaNotes.trim().length > 0
                  ? job.qaNotes.trim()
                  : null;
              const safePdfUrl = getSafePdfUrl(job.pdfUrl);
              const hasCarouselJson =
                typeof job.carouselJson === 'string' && job.carouselJson.trim().length > 0;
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
                        {isInFlight && streamState === 'live' && (
                          <span className="queue-sse-pill queue-sse-pill--live" data-testid="sse-live-pill">
                            <Radio size={11} aria-hidden="true" />
                            SSE LIVE
                          </span>
                        )}
                        {hasQaScore && qaTone && (
                          <span
                            className={`queue-qa-badge queue-qa-badge--${qaTone}`}
                            data-testid="qa-score-badge"
                            title={`Visual QA score: ${job.qaScore}/100`}
                          >
                            QA {job.qaScore} · {getQaScoreLabel(job.qaScore as number)}
                          </span>
                        )}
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

                    {isInFlight && liveProgress?.message && (
                      <div className="queue-live-progress" role="status" aria-live="polite" data-testid="sse-progress-line">
                        <Loader2 size={12} className="auto-icon-spin" aria-hidden="true" />
                        <span>{liveProgress.message}</span>
                      </div>
                    )}

                    {isInFlight && fallbackError && (
                      <div className="queue-sse-fallback" role="status" data-testid="sse-fallback-banner">
                        <span className="queue-banner-text">
                          <AlertTriangle size={13} aria-hidden="true" />
                          <span>{fallbackError}</span>
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => retryStream(job.jobId)}
                        >
                          Retry Live
                        </button>
                      </div>
                    )}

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

                    {(qaNotesText || safePdfUrl) && (
                      <div className="queue-qa-row" data-testid="qa-inspection-row">
                        {qaNotesText && (
                          <p className="queue-qa-notes" data-testid="qa-notes">
                            <span className="queue-qa-notes-label">QA Notes:</span> {qaNotesText}
                          </p>
                        )}
                        {safePdfUrl && (
                          <a
                            href={safePdfUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="queue-pdf-link"
                            data-testid="pdf-link"
                          >
                            <FileText size={13} aria-hidden="true" />
                            <span>View PDF</span>
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    )}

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

                      {isInFlight && (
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

                      <button
                        type="button"
                        className="btn btn-sm queue-reopen-btn"
                        disabled={!hasCarouselJson || isReopening}
                        aria-busy={isReopening}
                        data-testid="btn-reopen-in-studio"
                        title={
                          hasCarouselJson
                            ? "Import this job's carousel JSON into Classic Studio as an editable draft"
                            : 'No saved carousel JSON available to reopen in Studio'
                        }
                        onClick={() => void handleReopenInStudio(job)}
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
