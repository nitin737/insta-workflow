import { useState, type DragEvent } from 'react';
import { AlertTriangle, Clock, GripVertical, Layers } from 'lucide-react';
import {
  canRescheduleJob,
  extractJobTimeLabel,
  formatDayHeading,
  formatReelDuration,
  formatShortSourceJobId,
  formatVideoSize,
  getDerivedQueueCategory,
  getDerivedQueueCategoryLabel,
  getFormatChipVariant,
  getMonthGridDays,
  getQaScoreTone,
  getStatusLabel,
  groupJobsByDateKey,
  isDerivedScheduled,
  isReelJob,
  type CarouselJob,
  type QueueViewMode,
  type WeekDateRange,
} from '../utils/queueHelpers';
import {
  classifyJobAccountLabel,
  getHealthStatusTone,
  type InstagramAccount,
} from '../utils/instagramAccountHelpers';

const WEEKDAYS_MON_SUN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const CAROUSEL_JOB_DRAG_MIME = 'application/x-carousel-job-id';

interface QueueCalendarViewsProps {
  viewMode: Exclude<QueueViewMode, 'list'>;
  jobs: readonly CarouselJob[];
  year: number;
  month: number;
  weekRange: WeekDateRange;
  todayKey: string;
  highlightedJobId: string | null;
  accountsById?: ReadonlyMap<string, InstagramAccount>;
  onSelectJob: (job: CarouselJob) => void;
  onDropJobOnDate: (job: CarouselJob, targetDateKey: string) => void;
}

const getEventAriaLabel = (job: CarouselJob): string => {
  const category = getDerivedQueueCategory(job);
  const categoryLabel = getDerivedQueueCategoryLabel(category);
  const { label } = extractJobTimeLabel(job);
  return `${job.topic || 'Untitled carousel'} — ${categoryLabel} (${getStatusLabel(job.status)}), ${label}`;
};

export function QueueCalendarSkeleton({ viewMode }: { viewMode: QueueViewMode }) {
  if (viewMode === 'month') {
    return (
      <div
        className="cal-month-grid cal-skeleton-wrap"
        role="status"
        aria-label="Loading monthly calendar"
        data-testid="queue-loading-skeleton"
      >
        {WEEKDAYS_MON_SUN.map((day) => (
          <div key={day} className="cal-weekday">
            {day}
          </div>
        ))}
        {Array.from({ length: 35 }).map((_, idx) => (
          <div key={idx} className="cal-cell cal-cell--skeleton">
            <div className="cal-skel-bar cal-skel-bar--day" />
            {idx % 3 === 0 && <div className="cal-skel-bar cal-skel-bar--event" />}
            {idx % 5 === 1 && <div className="cal-skel-bar cal-skel-bar--event-sm" />}
          </div>
        ))}
      </div>
    );
  }

  if (viewMode === 'week') {
    return (
      <div
        className="cal-week-grid cal-skeleton-wrap"
        role="status"
        aria-label="Loading weekly calendar"
        data-testid="queue-loading-skeleton"
      >
        {WEEKDAYS_MON_SUN.map((day) => (
          <div key={day} className="week-col">
            <div className="week-col-head">
              <span>{day}</span>
              <div className="cal-skel-bar cal-skel-bar--day" />
            </div>
            <div className="cal-skel-bar cal-skel-bar--week-card" />
            <div className="cal-skel-bar cal-skel-bar--week-card" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className="queue-skeleton-list"
      role="status"
      aria-label="Loading carousel jobs"
      data-testid="queue-loading-skeleton"
    >
      <div className="queue-skeleton-card" />
      <div className="queue-skeleton-card" />
    </div>
  );
}

export default function QueueCalendarViews({
  viewMode,
  jobs,
  year,
  month,
  weekRange,
  todayKey,
  highlightedJobId,
  accountsById = new Map<string, InstagramAccount>(),
  onSelectJob,
  onDropJobOnDate,
}: QueueCalendarViewsProps) {
  const [draggedJobId, setDraggedJobId] = useState<string | null>(null);
  const [dropTargetDateKey, setDropTargetDateKey] = useState<string | null>(null);
  const jobsByDate = groupJobsByDateKey(jobs);

  const handleDragStart = (e: DragEvent<HTMLButtonElement>, job: CarouselJob) => {
    if (!canRescheduleJob(job)) {
      e.preventDefault();
      return;
    }
    setDraggedJobId(job.jobId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(CAROUSEL_JOB_DRAG_MIME, job.jobId);
    e.dataTransfer.setData('text/plain', job.jobId);
  };

  const handleDragEnd = () => {
    setDraggedJobId(null);
    setDropTargetDateKey(null);
  };

  const handleDragOver = (e: DragEvent<HTMLElement>, dateKey: string) => {
    const hasCarouselMime = e.dataTransfer.types.includes(CAROUSEL_JOB_DRAG_MIME);
    if (!draggedJobId && !hasCarouselMime) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTargetDateKey !== dateKey) {
      setDropTargetDateKey(dateKey);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>, dateKey: string) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    if (dropTargetDateKey === dateKey) {
      setDropTargetDateKey(null);
    }
  };

  const handleDrop = (e: DragEvent<HTMLElement>, dateKey: string) => {
    const hasCarouselMime = e.dataTransfer.types.includes(CAROUSEL_JOB_DRAG_MIME);
    const mimePayload = hasCarouselMime
      ? e.dataTransfer.getData(CAROUSEL_JOB_DRAG_MIME).trim()
      : '';
    const droppedId = draggedJobId || mimePayload;
    if (!droppedId) return;
    e.preventDefault();
    setDraggedJobId(null);
    setDropTargetDateKey(null);
    const job = jobs.find((item) => item.jobId === droppedId);
    if (!job || !canRescheduleJob(job)) return;
    onDropJobOnDate(job, dateKey);
  };

  if (viewMode === 'month') {
    const cells = getMonthGridDays(year, month, todayKey);
    return (
      <div className="cal-scroll-container" data-testid="queue-month-view">
        <div className="cal-month-grid" role="grid" aria-label="Monthly content calendar">
          {WEEKDAYS_MON_SUN.map((day) => (
            <div key={day} className="cal-weekday" role="columnheader">
              {day}
            </div>
          ))}

          {cells.map((cell) => {
            const cellJobs = jobsByDate.get(cell.dateKey) ?? [];
            const isDropTarget = dropTargetDateKey === cell.dateKey;
            return (
              <div
                key={cell.dateKey}
                className={`cal-cell${cell.isOutside ? ' is-outside' : ''}${
                  cell.isToday ? ' is-today' : ''
                }${isDropTarget ? ' is-drop-target' : ''}`}
                data-date-key={cell.dateKey}
                role="gridcell"
                onDragOver={(e) => handleDragOver(e, cell.dateKey)}
                onDragLeave={(e) => handleDragLeave(e, cell.dateKey)}
                onDrop={(e) => handleDrop(e, cell.dateKey)}
              >
                <div className="cal-day-num">
                  <span>{cell.day}</span>
                  {cellJobs.length > 0 && (
                    <span className="cal-day-count" title={`${cellJobs.length} job(s)`}>
                      {cellJobs.length}
                    </span>
                  )}
                </div>

                {cellJobs.map((job) => {
                  const category = getDerivedQueueCategory(job);
                  const { label } = extractJobTimeLabel(job);
                  const isHighlighted = highlightedJobId === job.jobId;
                  const draggable = canRescheduleJob(job);
                  const isDragging = draggedJobId === job.jobId;
                  const accountBadge = classifyJobAccountLabel(job, accountsById);
                  return (
                    <button
                      key={job.jobId}
                      type="button"
                      draggable={draggable}
                      onDragStart={(e) => handleDragStart(e, job)}
                      onDragEnd={handleDragEnd}
                      className={`cal-event ev-${category}${
                        isHighlighted ? ' is-highlighted' : ''
                      }${draggable ? ' is-draggable' : ''}${isDragging ? ' is-dragging' : ''}`}
                      data-job-id={job.jobId}
                      data-category={category}
                      aria-label={getEventAriaLabel(job)}
                      title={`${job.topic || 'Untitled'} • ${accountBadge.label} • ${job.mediaFormat || 'CAROUSEL'}${
                        job.sourceJobId ? ` • from ${formatShortSourceJobId(job.sourceJobId)}` : ''
                      } • ${getDerivedQueueCategoryLabel(category)}${
                        isDerivedScheduled(job) ? ' (APPROVED + scheduledAt)' : ''
                      }${draggable ? ' • Drag to another day to reschedule' : ''}`}
                      onClick={() => onSelectJob(job)}
                    >
                      <span className="cal-event-time-row">
                        <span className="cal-event-time">{label}</span>
                        {draggable && (
                          <GripVertical
                            size={10}
                            className="cal-event-grip"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="ig-cal-account-prefix">
                        {accountBadge.status && (
                          <span
                            className={`ig-status-dot ig-status-dot--sm ig-status-dot--${getHealthStatusTone(
                              accountBadge.status,
                            )}`}
                          />
                        )}
                        {accountBadge.shortLabel}
                      </span>
                      <span
                        className={`ig-format-chip ig-format-chip--compact${
                          getFormatChipVariant(job.mediaFormat) === 'story'
                            ? ' ig-format-chip--story'
                            : getFormatChipVariant(job.mediaFormat) === 'reel'
                              ? ' ig-format-chip--reel'
                              : ''
                        }`}
                      >
                        {job.mediaFormat || 'CAROUSEL'}
                        {isReelJob(job) && formatReelDuration(job.durationSeconds)
                          ? ` · ${formatReelDuration(job.durationSeconds)}`
                          : ''}
                      </span>
                      <span className="cal-event-title">{job.topic || 'Untitled carousel'}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (viewMode === 'week') {
    return (
      <div className="cal-week-grid" data-testid="queue-week-view">
        {weekRange.days.map((day) => {
          const dayJobs = jobsByDate.get(day.dateKey) ?? [];
          const isDropTarget = dropTargetDateKey === day.dateKey;
          return (
            <section
              key={day.dateKey}
              className={`week-col${day.isToday ? ' is-today' : ''}${
                isDropTarget ? ' is-drop-target' : ''
              }`}
              data-date-key={day.dateKey}
              aria-label={`${day.weekday} ${day.monthShort} ${day.dayNum}`}
              onDragOver={(e) => handleDragOver(e, day.dateKey)}
              onDragLeave={(e) => handleDragLeave(e, day.dateKey)}
              onDrop={(e) => handleDrop(e, day.dateKey)}
            >
              <header className="week-col-head">
                <span className="week-col-weekday">{day.weekday}</span>
                <span className={`week-col-date${day.isToday ? ' is-today-pill' : ''}`}>
                  {day.monthShort} {day.dayNum}
                </span>
              </header>

              {dayJobs.length === 0 ? (
                <p className="week-col-empty">{isDropTarget ? 'Drop to reschedule' : 'No posts'}</p>
              ) : (
                dayJobs.map((job) => {
                  const category = getDerivedQueueCategory(job);
                  const { label } = extractJobTimeLabel(job);
                  const isHighlighted = highlightedJobId === job.jobId;
                  const derivedScheduled = isDerivedScheduled(job);
                  const draggable = canRescheduleJob(job);
                  const isDragging = draggedJobId === job.jobId;
                  const accountBadge = classifyJobAccountLabel(job, accountsById);
                  return (
                    <button
                      key={job.jobId}
                      type="button"
                      draggable={draggable}
                      onDragStart={(e) => handleDragStart(e, job)}
                      onDragEnd={handleDragEnd}
                      className={`cal-event cal-event--week ev-${category}${
                        isHighlighted ? ' is-highlighted' : ''
                      }${draggable ? ' is-draggable' : ''}${isDragging ? ' is-dragging' : ''}`}
                      data-job-id={job.jobId}
                      data-category={category}
                      aria-label={getEventAriaLabel(job)}
                      title={`${job.topic || 'Untitled'} • ${accountBadge.label} • ${job.mediaFormat || 'CAROUSEL'}${
                        job.sourceJobId ? ` • from ${formatShortSourceJobId(job.sourceJobId)}` : ''
                      }${
                        draggable
                          ? ' • Click for details or drag to another day to reschedule'
                          : ' • Click for details'
                      }`}
                      onClick={() => onSelectJob(job)}
                    >
                      <span className="cal-event-meta-row">
                        <span className="cal-event-time">{label}</span>
                        <span className="cal-event-badge">
                          {getDerivedQueueCategoryLabel(category)}
                          {derivedScheduled ? '*' : ''}
                        </span>
                      </span>
                      <span className="ig-cal-account-prefix">
                        {accountBadge.status && (
                          <span
                            className={`ig-status-dot ig-status-dot--sm ig-status-dot--${getHealthStatusTone(
                              accountBadge.status,
                            )}`}
                          />
                        )}
                        {accountBadge.shortLabel}
                      </span>
                      <span
                        className={`ig-format-chip ig-format-chip--compact${
                          getFormatChipVariant(job.mediaFormat) === 'story'
                            ? ' ig-format-chip--story'
                            : getFormatChipVariant(job.mediaFormat) === 'reel'
                              ? ' ig-format-chip--reel'
                              : ''
                        }`}
                      >
                        {job.mediaFormat || 'CAROUSEL'}
                        {isReelJob(job) && formatReelDuration(job.durationSeconds)
                          ? ` · ${formatReelDuration(job.durationSeconds)}`
                          : ''}
                      </span>
                      <span className="cal-event-title cal-event-title--wrap">
                        {job.topic || 'Untitled carousel'}
                      </span>
                      {typeof job.qaScore === 'number' && Number.isFinite(job.qaScore) && (
                        <span className={`cal-event-qa is-${getQaScoreTone(job.qaScore)}`}>
                          QA {job.qaScore}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </section>
          );
        })}
      </div>
    );
  }

  // Timeline view
  const orderedDays = Array.from(jobsByDate.keys()).sort((a, b) => a.localeCompare(b));
  return (
    <div className="cal-timeline" data-testid="queue-timeline-view">
      {orderedDays.map((dateKey) => {
        const dayJobs = jobsByDate.get(dateKey) ?? [];
        const isToday = dateKey === todayKey;
        return (
          <section key={dateKey} className="cal-timeline-group" data-date-key={dateKey}>
            <header className="cal-timeline-day-head">
              <span className={`cal-timeline-day-label${isToday ? ' is-today' : ''}`}>
                {formatDayHeading(dateKey)}
                {isToday && <span className="cal-timeline-today-tag">Today</span>}
              </span>
              <span className="cal-timeline-day-count">{dayJobs.length}</span>
            </header>

            <div className="cal-timeline-items">
              {dayJobs.map((job) => {
                const category = getDerivedQueueCategory(job);
                const categoryLabel = getDerivedQueueCategoryLabel(category);
                const { label } = extractJobTimeLabel(job);
                const derivedScheduled = isDerivedScheduled(job);
                const isHighlighted = highlightedJobId === job.jobId;
                return (
                  <button
                    key={job.jobId}
                    type="button"
                    className={`cal-timeline-card ev-${category}${
                      isHighlighted ? ' is-highlighted' : ''
                    }`}
                    data-job-id={job.jobId}
                    data-category={category}
                    aria-label={getEventAriaLabel(job)}
                    onClick={() => onSelectJob(job)}
                  >
                    <div className="cal-timeline-card-left">
                      <span className="cal-timeline-time">
                        <Clock size={12} aria-hidden="true" />
                        {label}
                      </span>
                      <span className="cal-timeline-topic">{job.topic || 'Untitled carousel'}</span>
                      {job.errorMessage && (
                        <span className="cal-timeline-error">
                          <AlertTriangle size={12} aria-hidden="true" />
                          {job.errorMessage}
                        </span>
                      )}
                    </div>

                    <div className="cal-timeline-card-right">
                      {(() => {
                        const accountBadge = classifyJobAccountLabel(job, accountsById);
                        return (
                          <>
                            <span
                              className={`ig-account-chip ig-account-chip--${accountBadge.kind}`}
                              title={accountBadge.tooltip}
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
                            >
                              {job.mediaFormat || 'CAROUSEL'}
                            </span>
                            {isReelJob(job) && formatReelDuration(job.durationSeconds) && (
                              <span className="reel-meta-chip">
                                {formatReelDuration(job.durationSeconds)}
                              </span>
                            )}
                            {isReelJob(job) && formatVideoSize(job.videoSizeBytes) && (
                              <span className="reel-meta-chip">
                                {formatVideoSize(job.videoSizeBytes)}
                              </span>
                            )}
                            {job.sourceJobId && (
                              <span
                                className="reel-meta-chip"
                                title={`Repurposed from job ${job.sourceJobId}`}
                              >
                                from {formatShortSourceJobId(job.sourceJobId)}
                              </span>
                            )}
                          </>
                        );
                      })()}
                      {job.imageUrls.length > 0 && (
                        <span className="cal-timeline-chip">
                          <Layers size={11} aria-hidden="true" />
                          {job.imageUrls.length}
                        </span>
                      )}
                      {typeof job.qaScore === 'number' && Number.isFinite(job.qaScore) && (
                        <span className={`queue-qa-badge queue-qa-badge--${getQaScoreTone(job.qaScore)}`}>
                          QA {job.qaScore}
                        </span>
                      )}
                      <span className={`cal-timeline-status ev-${category}`}>
                        {categoryLabel}
                        {derivedScheduled ? '*' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
