import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Group, SegmentedControl } from '@mantine/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  FolderOpen,
  GanttChart,
  ImageOff,
  List,
  Loader2,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import { useBrandKits } from '../hooks/useBrandKits';
import { DEFAULT_BRAND_KIT_ID } from '../utils/brandKitStore';
import {
  classifyJobAccountLabel,
  formatAccountHandle,
  getHealthStatusTone,
  matchesLegacyGlobalFilter,
  resolvePublishRoute,
} from '../utils/instagramAccountHelpers';
import {
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  InstaApiError,
  approveCarouselJob,
  bulkDeleteCarouselJobs,
  deleteCarouselJob,
  fetchCarouselJobById,
  fetchCarouselJobs,
  getInstaApiBaseUrl,
  publishCarouselJobNow,
  retryCarouselJob,
  submitCarouselJob,
  unapproveCarouselJob,
  type CarouselJob,
  type JobStatusEvent,
} from '../services/instaApi';
import { useJobEvents } from '../hooks/useJobEvents';
import ConfirmDialog from '../components/ConfirmDialog';
import QueueCalendarViews, { QueueCalendarSkeleton } from '../components/QueueCalendarViews';
import QueueJobDrawer from '../components/QueueJobDrawer';
import RepurposeModal from '../components/RepurposeModal';
import { getBrowserTimeZoneShortLabel } from '../utils/dateTime';
import { GO_PILLAR_SUGGESTIONS } from '../utils/insightsHelpers';
import PillarCombobox from '../components/PillarCombobox';
import {
  buildDroppedScheduleValue,
  canDeleteJob,
  classifyPublishOutcome,
  computeQueueFilterCounts,
  executeRescheduleWithRollback,
  formatReelDuration,
  formatScheduledAt,
  formatShortSourceJobId,
  formatVideoSize,
  getFormatChipVariant,
  getHttpsThumbnailUrl,
  getHttpsVideoUrl,
  getMonthGridRange,
  getMonthRange,
  getQaScoreLabel,
  getQaScoreTone,
  getSafePdfUrl,
  getStatusLabel,
  getStatusTone,
  getWeekRange,
  getWeekStartKey,
  isInFlightGenerationStatus,
  isInFlightJobStatus,
  isReelJob,
  matchesQueueFilter,
  requiresDeleteContainerAck,
  resolveJobCalendarAnchor,
  shiftDateKey,
  shiftMonth,
  toDatetimeLocalValue,
  toLocalDateKey,
  type QueueActionFeedback,
  type QueueFilterKey,
  type QueueViewMode,
} from '../utils/queueHelpers';
import { reopenJobInStudio } from '../utils/reopenJobInStudio';

const QUEUE_QUERY_KEY_PREFIX = ['carousel-jobs'] as const;
const AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX = ['auto-queue-slots'] as const;

type QueueActionKind = 'approve' | 'publish-now' | 'retry' | 'unschedule' | 'delete';

const FILTER_PILLS: ReadonlyArray<{ key: QueueFilterKey; label: string; title?: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'AWAITING', label: 'Awaiting', title: 'COMPLETED and in-flight jobs' },
  { key: 'APPROVED', label: 'Approved', title: 'APPROVED jobs without a scheduledAt timestamp' },
  {
    key: 'SCHEDULED',
    label: 'Scheduled*',
    title: 'Derived client-side: status === APPROVED && scheduledAt != null',
  },
  { key: 'PUBLISHED', label: 'Published' },
  { key: 'FAILED', label: 'Failed', title: 'FAILED and PUBLISH_FAILED jobs' },
];

const VIEW_MODES: ReadonlyArray<{ key: QueueViewMode; label: string }> = [
  { key: 'month', label: 'Month' },
  { key: 'week', label: 'Week' },
  { key: 'timeline', label: 'Timeline' },
  { key: 'list', label: 'List' },
];

const ACTION_PENDING_LABELS: Readonly<Record<QueueActionKind, string>> = {
  approve: 'Approving…',
  'publish-now': 'Publishing…',
  retry: 'Retrying…',
  unschedule: 'Unscheduling…',
  delete: 'Deleting…',
};

const PILLAR_SUGGESTIONS = [
  'Go Bites',
  'System Design',
  'DevOps & Cloud',
  'AI Engineering',
  ...GO_PILLAR_SUGGESTIONS,
] as const;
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
  const highlightedJobIdFromUrl = searchParams.get('jobId')?.trim() || null;
  const apiBaseUrl = getInstaApiBaseUrl();

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today), [today]);

  const [viewMode, setViewMode] = useState<QueueViewMode>(() =>
    highlightedJobIdFromUrl ? 'list' : 'month',
  );
  const [statusFilter, setStatusFilter] = useState<QueueFilterKey>('ALL');
  const [accountFilter, setAccountFilter] = useState<string>('ALL'); // 'ALL' | 'LEGACY' | <account UUID>
  const [calYear, setCalYear] = useState<number>(() => today.getFullYear());
  const {
    accounts,
    accountsById,
    isLoading: isAccountsLoading,
    isError: isAccountsError,
    openAccountsModal,
  } = useInstagramAccounts();
  const brandKits = useBrandKits({ activeKitStorageKey: 'carousel-maker-ui:activeBrandKitId' });
  const [calMonth, setCalMonth] = useState<number>(() => today.getMonth());
  const [weekStartKey, setWeekStartKey] = useState<string>(() => getWeekStartKey(todayKey));
  const [focusedJobId, setFocusedJobId] = useState<string | null>(highlightedJobIdFromUrl);
  const highlightedJobId = focusedJobId ?? highlightedJobIdFromUrl;

  // Slide-over drawer state (Story 5.2 — E05-REQ-06, E05-REQ-07)
  const [drawerJobId, setDrawerJobId] = useState<string | null>(null);
  const [drawerJobSnapshot, setDrawerJobSnapshot] = useState<CarouselJob | null>(null);
  const [drawerScheduleOverride, setDrawerScheduleOverride] = useState<string | null>(null);
  const [drawerDropTargetDate, setDrawerDropTargetDate] = useState<string | null>(null);
  const [repurposeSourceJob, setRepurposeSourceJob] = useState<CarouselJob | null>(null);
  const [deleteTargetJob, setDeleteTargetJob] = useState<CarouselJob | null>(null);
  const [queueBannerNotice, setQueueBannerNotice] = useState<string | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(() => new Set());
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [queueBannerError, setQueueBannerError] = useState<string | null>(null);

  const monthRange = useMemo(() => getMonthRange(calYear, calMonth), [calYear, calMonth]);
  const monthGridRange = useMemo(() => getMonthGridRange(calYear, calMonth), [calYear, calMonth]);
  const weekRange = useMemo(() => getWeekRange(weekStartKey, todayKey), [weekStartKey, todayKey]);
  const activeRange =
    viewMode === 'week'
      ? weekRange
      : viewMode === 'month'
        ? monthGridRange
        : monthRange;
  const backendAccountFilter =
    accountFilter !== 'ALL' && accountFilter !== 'LEGACY' ? accountFilter : null;
  const activeQueryKey = useMemo(
    () =>
      [...QUEUE_QUERY_KEY_PREFIX, activeRange.from, activeRange.to, backendAccountFilter ?? 'ALL'] as const,
    [activeRange.from, activeRange.to, backendAccountFilter],
  );

  // Auto-reset account filter if the selected account is removed from the registry (including last account)
  useEffect(() => {
    if (
      backendAccountFilter &&
      !isAccountsLoading &&
      !isAccountsError &&
      !accountsById.has(backendAccountFilter)
    ) {
      setAccountFilter('ALL');
    }
  }, [backendAccountFilter, isAccountsLoading, isAccountsError, accountsById]);

  const topicInputId = useId();
  const pillarInputId = useId();
  const toneSelectId = useId();
  const targetDateInputId = useId();
  const templateInputId = useId();
  const brandKitSelectId = useId();
  const igAccountSelectId = useId();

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
  const [newBrandKitId, setNewBrandKitId] = useState('');
  const [newExplicitAccountId, setNewExplicitAccountId] = useState('');
  const [isSubmittingJob, setIsSubmittingJob] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);

  // Synchronous guard so rapid double-clicks cannot fire duplicate POSTs before React re-renders
  const inFlightJobsRef = useRef<Set<string>>(new Set());
  const isSubmittingJobRef = useRef(false);
  const reopeningJobsRef = useRef<Set<string>>(new Set());
  const resolvedDeepLinkRef = useRef<string | null>(null);
  const pendingDrawerSourceIdRef = useRef<string | null>(null);

  const {
    data: jobs,
    error: queryError,
    isLoading,
    isFetching,
    refetch,
  } = useQuery<CarouselJob[], Error>({
    queryKey: activeQueryKey,
    queryFn: ({ signal }) =>
      fetchCarouselJobs({
        from: activeRange.from,
        to: activeRange.to,
        instagramAccountId: backendAccountFilter,
        signal,
      }),
  });

  const jobList = useMemo(() => jobs ?? [], [jobs]);
  const loadErrorMessage = queryError ? queryError.message || 'Failed to load queue jobs.' : null;

  const isDeepLinkMissing =
    Boolean(highlightedJobIdFromUrl) &&
    !isLoading &&
    !loadErrorMessage &&
    resolvedDeepLinkRef.current !== highlightedJobIdFromUrl &&
    !jobList.some((item) => item.jobId === highlightedJobIdFromUrl);

  const { data: deepLinkJob, isError: isDeepLinkError } = useQuery<CarouselJob, Error>({
    queryKey: ['carousel-job-deeplink', highlightedJobIdFromUrl],
    queryFn: ({ signal }) => fetchCarouselJobById(highlightedJobIdFromUrl!, { signal }),
    enabled: isDeepLinkMissing,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  useEffect(() => {
    if (!highlightedJobIdFromUrl) {
      return;
    }
    if (resolvedDeepLinkRef.current === highlightedJobIdFromUrl) {
      return;
    }
    if (jobList.some((item) => item.jobId === highlightedJobIdFromUrl)) {
      resolvedDeepLinkRef.current = highlightedJobIdFromUrl;
      setFocusedJobId(highlightedJobIdFromUrl);
      return;
    }
    if (isDeepLinkError) {
      resolvedDeepLinkRef.current = highlightedJobIdFromUrl;
      return;
    }
    if (!deepLinkJob || deepLinkJob.jobId !== highlightedJobIdFromUrl) {
      return;
    }
    resolvedDeepLinkRef.current = highlightedJobIdFromUrl;
    const anchor = resolveJobCalendarAnchor(deepLinkJob);
    if (anchor) {
      setCalYear(anchor.year);
      setCalMonth(anchor.month);
      setWeekStartKey(anchor.weekStartKey);
    }
    setFocusedJobId(deepLinkJob.jobId);
    if (pendingDrawerSourceIdRef.current === deepLinkJob.jobId) {
      pendingDrawerSourceIdRef.current = null;
      setDrawerJobId(deepLinkJob.jobId);
      setDrawerJobSnapshot(deepLinkJob);
      setDrawerDropTargetDate(null);
      setDrawerScheduleOverride(null);
    }
  }, [highlightedJobIdFromUrl, isDeepLinkError, jobList, deepLinkJob]);

  const handleStatusEvent = useCallback(
    (event: JobStatusEvent) => {
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) => {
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
    [activeQueryKey, queryClient],
  );

  const handleJobHydrated = useCallback(
    (fresh: CarouselJob) => {
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) => {
        if (!current) return [fresh];
        const exists = current.some((item) => item.jobId === fresh.jobId);
        if (!exists) return [fresh, ...current];
        return current.map((item) => (item.jobId === fresh.jobId ? fresh : item));
      });
    },
    [activeQueryKey, queryClient],
  );

  const handleTerminalStatus = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
  }, [queryClient]);

  const handleJobDeleted = useCallback(
    (deletedId: string) => {
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) =>
        current ? current.filter((item) => item.jobId !== deletedId) : current,
      );
      setDrawerJobId((prev) => {
        if (prev === deletedId) {
          setDrawerJobSnapshot(null);
          setDrawerDropTargetDate(null);
          setDrawerScheduleOverride(null);
          return null;
        }
        return prev;
      });
      setSelectedJobIds((prev) => {
        if (!prev.has(deletedId)) return prev;
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      setQueueBannerNotice('A queued job was deleted in another session.');
      void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
      void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX });
    },
    [activeQueryKey, queryClient],
  );

  const { streamStates, liveMessages, fallbackErrors, retryStream } = useJobEvents({
    jobs: jobList,
    onStatusEvent: handleStatusEvent,
    onJobHydrated: handleJobHydrated,
    onTerminalStatus: handleTerminalStatus,
    onJobDeleted: handleJobDeleted,
  });

  const accountScopedJobs = useMemo(
    () =>
      accountFilter === 'LEGACY'
        ? jobList.filter((job) => matchesLegacyGlobalFilter(job))
        : jobList,
    [jobList, accountFilter],
  );
  const counts = useMemo(() => computeQueueFilterCounts(accountScopedJobs), [accountScopedJobs]);
  const filteredJobs = useMemo(
    () => accountScopedJobs.filter((job) => matchesQueueFilter(job, statusFilter)),
    [accountScopedJobs, statusFilter],
  );

  const deletableVisibleFailedIds = useMemo(
    () =>
      filteredJobs
        .filter((job) => job.status === 'FAILED' || job.status === 'PUBLISH_FAILED')
        .map((job) => job.jobId),
    [filteredJobs],
  );

  const selectedVisibleJobs = useMemo(
    () => filteredJobs.filter((job) => selectedJobIds.has(job.jobId) && canDeleteJob(job)),
    [filteredJobs, selectedJobIds],
  );

  const selectedApprovedCount = useMemo(
    () => selectedVisibleJobs.filter((job) => job.status === 'APPROVED').length,
    [selectedVisibleJobs],
  );

  const toggleSelectJob = (jobId: string) => {
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  const handleSelectFailed = () => {
    setSelectedJobIds(new Set(deletableVisibleFailedIds));
  };

  const handleClearSelection = () => {
    setSelectedJobIds(new Set());
  };

  const handleConfirmBulkDelete = async () => {
    if (isBulkDeleting || selectedVisibleJobs.length === 0) return;
    const ids = selectedVisibleJobs.map((job) => job.jobId).slice(0, 50);
    setIsBulkDeleting(true);
    setQueueBannerError(null);
    setQueueBannerNotice(null);
    try {
      const result = await bulkDeleteCarouselJobs(ids);
      const deletedSet = new Set(result.deletedIds);
      if (deletedSet.size > 0) {
        queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) =>
          current ? current.filter((item) => !deletedSet.has(item.jobId)) : current,
        );
        if (drawerJobId && deletedSet.has(drawerJobId)) {
          closeJobDrawer();
        }
      }
      setSelectedJobIds(new Set());
      setBulkConfirmOpen(false);
      if (result.skipped.length > 0) {
        setQueueBannerNotice(
          `Deleted ${result.deletedIds.length} job(s); skipped ${result.skipped.length} job(s).`,
        );
        setQueueBannerError(
          `Skipped: ${result.skipped
            .slice(0, 3)
            .map((s) => `${shortId(s.jobId)} (${s.status ?? 'missing'})`)
            .join(', ')}${result.skipped.length > 3 ? '…' : ''}`,
        );
      } else {
        setQueueBannerNotice(`Deleted ${result.deletedIds.length} job(s).`);
      }
      void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
      void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX });
    } catch (err: unknown) {
      setBulkConfirmOpen(false);
      setQueueBannerError(err instanceof Error ? err.message : 'Bulk delete failed.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const selectedNewBrandKit = useMemo(
    () =>
      newBrandKitId && newBrandKitId !== DEFAULT_BRAND_KIT_ID
        ? brandKits.kits.find((k) => k.id === newBrandKitId) ?? null
        : null,
    [brandKits.kits, newBrandKitId],
  );
  const newJobRoute = useMemo(
    () =>
      resolvePublishRoute({
        brandKit: selectedNewBrandKit,
        explicitAccountId: newExplicitAccountId || null,
        accounts,
      }),
    [selectedNewBrandKit, newExplicitAccountId, accounts],
  );

  const isViewingCurrentRange =
    viewMode === 'week'
      ? weekStartKey === getWeekStartKey(todayKey)
      : calYear === today.getFullYear() && calMonth === today.getMonth();

  const handlePrevRange = () => {
    if (viewMode === 'week') {
      setWeekStartKey((prev) => shiftDateKey(prev, -7));
    } else {
      const shifted = shiftMonth(calYear, calMonth, -1);
      setCalYear(shifted.year);
      setCalMonth(shifted.month);
    }
  };

  const handleNextRange = () => {
    if (viewMode === 'week') {
      setWeekStartKey((prev) => shiftDateKey(prev, 7));
    } else {
      const shifted = shiftMonth(calYear, calMonth, 1);
      setCalYear(shifted.year);
      setCalMonth(shifted.month);
    }
  };

  const handleJumpToday = () => {
    setCalYear(today.getFullYear());
    setCalMonth(today.getMonth());
    setWeekStartKey(getWeekStartKey(todayKey));
  };

  const clearActionError = useCallback((jobId: string) => {
    setActionErrors((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  }, []);

  const clearActionNotice = useCallback((jobId: string) => {
    setActionNotices((prev) => {
      if (!(jobId in prev)) return prev;
      const next = { ...prev };
      delete next[jobId];
      return next;
    });
  }, []);

  const openJobDrawer = useCallback(
    (job: CarouselJob, droppedDateKey?: string) => {
      setFocusedJobId(job.jobId);
      setDrawerJobId(job.jobId);
      setDrawerJobSnapshot(job);
      clearActionError(job.jobId);
      clearActionNotice(job.jobId);
      if (droppedDateKey) {
        setDrawerDropTargetDate(droppedDateKey);
        setDrawerScheduleOverride(buildDroppedScheduleValue(droppedDateKey, job.scheduledAt));
      } else {
        setDrawerDropTargetDate(null);
        setDrawerScheduleOverride(null);
      }
    },
    [clearActionError, clearActionNotice],
  );

  const closeJobDrawer = useCallback(() => {
    setDrawerJobId(null);
    setDrawerJobSnapshot(null);
    setDrawerDropTargetDate(null);
    setDrawerScheduleOverride(null);
  }, []);

  const handleSelectCalendarJob = (job: CarouselJob) => {
    openJobDrawer(job);
  };

  const handleSelectSourceJob = (sourceJobId: string) => {
    const existing = jobList.find((item) => item.jobId === sourceJobId);
    if (existing) {
      pendingDrawerSourceIdRef.current = null;
      openJobDrawer(existing);
      return;
    }
    pendingDrawerSourceIdRef.current = sourceJobId;
    resolvedDeepLinkRef.current = null;
    setFocusedJobId(sourceJobId);
    navigate(`/queue?jobId=${encodeURIComponent(sourceJobId)}`);
  };

  const handleDropJobOnDate = (job: CarouselJob, targetDateKey: string) => {
    openJobDrawer(job, targetDateKey);
  };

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
        brandKitId: newJobRoute.brandKitIdToSend,
        instagramAccountId: newJobRoute.instagramAccountIdToSend,
        mediaFormat: 'CAROUSEL',
      });
      const matchesActiveAccountFilter =
        (!backendAccountFilter || created.instagramAccountId === backendAccountFilter) &&
        (accountFilter !== 'LEGACY' || matchesLegacyGlobalFilter(created));
      if (matchesActiveAccountFilter) {
        queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) => {
          if (!current) return [created];
          return [created, ...current.filter((item) => item.jobId !== created.jobId)];
        });
      }
      void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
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

  // clearActionError & clearActionNotice defined above openJobDrawer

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
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) => {
        if (!current) return [updated];
        const exists = current.some((item) => item.jobId === updated.jobId);
        if (!exists) return [updated, ...current];
        return current.map((item) => (item.jobId === updated.jobId ? updated : item));
      });
      setDrawerJobSnapshot((prev) => (prev && prev.jobId === updated.jobId ? updated : prev));
      onSuccessCleanup?.();
      const feedback = resolveFeedback(updated);
      if (feedback.kind === 'error') {
        setActionErrors((prev) => ({ ...prev, [jobId]: feedback.text }));
      } else {
        setActionNotices((prev) => ({ ...prev, [jobId]: feedback.text }));
      }
      await queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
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

  const handleDrawerSaveSchedule = async (job: CarouselJob, scheduleValue: string) => {
    if (inFlightJobsRef.current.has(job.jobId)) {
      return;
    }

    inFlightJobsRef.current.add(job.jobId);
    setPendingActions((prev) => ({ ...prev, [job.jobId]: 'approve' }));
    clearActionError(job.jobId);
    clearActionNotice(job.jobId);

    try {
      const outcome = await executeRescheduleWithRollback(jobList, job.jobId, () =>
        approveCarouselJob(job.jobId, scheduleValue.trim() ? scheduleValue : null),
      );
      if (!outcome.ok) {
        // Leave React Query cache untouched so the job stays in its previous calendar slot
        setActionErrors((prev) => ({ ...prev, [job.jobId]: outcome.error }));
        return;
      }

      const updated = outcome.job;
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, outcome.jobs);
      setDrawerJobSnapshot(updated);
      setDrawerDropTargetDate(null);
      setDrawerScheduleOverride(null);
      setActionNotices((prev) => ({
        ...prev,
        [job.jobId]: updated.scheduledAt
          ? `${job.status === 'APPROVED' ? 'Rescheduled' : 'Approved and scheduled'} for ${formatScheduledAt(updated.scheduledAt)}.`
          : 'Approved for immediate publishing.',
      }));
      await queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
    } finally {
      inFlightJobsRef.current.delete(job.jobId);
      setPendingActions((prev) => {
        if (!(job.jobId in prev)) return prev;
        const next = { ...prev };
        delete next[job.jobId];
        return next;
      });
    }
  };

  const activeDrawerJob = drawerJobId
    ? jobList.find((item) => item.jobId === drawerJobId) ?? drawerJobSnapshot
    : null;

  const drawerInitialSchedule = activeDrawerJob
    ? drawerScheduleOverride ?? toDatetimeLocalValue(activeDrawerJob.scheduledAt)
    : '';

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

  const handleUnschedule = (job: CarouselJob) => {
    void runJobAction(
      job.jobId,
      'unschedule',
      () => unapproveCarouselJob(job.jobId, { clearSchedule: true }),
      () => ({
        kind: 'notice',
        text: 'Unscheduled and moved back to Awaiting (COMPLETED).',
      }),
      () => {
        setScheduleDrafts((prev) => {
          if (!(job.jobId in prev)) return prev;
          const next = { ...prev };
          delete next[job.jobId];
          return next;
        });
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX });
      },
    );
  };

  const handleRequestDelete = (job: CarouselJob) => {
    setDeleteTargetJob(job);
  };

  const handleCancelDelete = () => {
    if (deleteTargetJob && pendingActions[deleteTargetJob.jobId] === 'delete') {
      return;
    }
    setDeleteTargetJob(null);
  };

  const handleConfirmDelete = async () => {
    const target = deleteTargetJob;
    if (!target || inFlightJobsRef.current.has(target.jobId)) {
      return;
    }

    const targetId = target.jobId;
    const topicLabel = target.topic || shortId(targetId);
    inFlightJobsRef.current.add(targetId);
    setPendingActions((prev) => ({ ...prev, [targetId]: 'delete' }));
    clearActionError(targetId);
    clearActionNotice(targetId);

    try {
      await deleteCarouselJob(targetId);
      queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) =>
        current ? current.filter((item) => item.jobId !== targetId) : current,
      );
      if (drawerJobId === targetId) {
        closeJobDrawer();
      }
      if (focusedJobId === targetId) {
        setFocusedJobId(null);
      }
      setDeleteTargetJob(null);
      setQueueBannerNotice(`Deleted job "${topicLabel}".`);
      void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
      void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX });
    } catch (err: unknown) {
      if (err instanceof InstaApiError && err.status === 404) {
        queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) =>
          current ? current.filter((item) => item.jobId !== targetId) : current,
        );
        if (drawerJobId === targetId) {
          closeJobDrawer();
        }
        setDeleteTargetJob(null);
        setQueueBannerNotice(`Job "${topicLabel}" was already deleted — queue refreshed.`);
        void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_QUERY_KEY_PREFIX });
      } else {
        const message = err instanceof Error ? err.message : 'Failed to delete job.';
        setActionErrors((prev) => ({ ...prev, [targetId]: message }));
        setDeleteTargetJob(null);
        if (err instanceof InstaApiError && err.status === 409) {
          void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
        }
      }
    } finally {
      inFlightJobsRef.current.delete(targetId);
      setPendingActions((prev) => {
        if (!(targetId in prev)) return prev;
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
    }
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
            onClick={() => openAccountsModal()}
            data-testid="btn-queue-manage-accounts"
          >
            <Users size={14} aria-hidden="true" />
            Manage accounts
          </button>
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
            <span className="queue-stat-value">{counts.ALL}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Awaiting</span>
            <span className="queue-stat-value queue-stat-warning">{counts.AWAITING}</span>
          </div>
          <div className="queue-stat-card" title="APPROVED without scheduledAt">
            <span className="queue-stat-label">Approved</span>
            <span className="queue-stat-value queue-stat-info">{counts.APPROVED}</span>
          </div>
          <div
            className="queue-stat-card"
            title="Derived client-side: status === APPROVED && scheduledAt != null"
          >
            <span className="queue-stat-label">Scheduled*</span>
            <span className="queue-stat-value queue-stat-scheduled">{counts.SCHEDULED}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Published</span>
            <span className="queue-stat-value queue-stat-success">{counts.PUBLISHED}</span>
          </div>
          <div className="queue-stat-card">
            <span className="queue-stat-label">Failed</span>
            <span className="queue-stat-value queue-stat-danger">{counts.FAILED}</span>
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

        {queueBannerError && (
          <div
            role="alert"
            className="queue-action-error queue-global-notice"
            data-testid="queue-banner-error"
            style={{ width: '100%', maxWidth: 1200 }}
          >
            <span>{queueBannerError}</span>
            <button
              type="button"
              className="queue-dismiss-btn"
              onClick={() => setQueueBannerError(null)}
              aria-label="Dismiss error"
              style={{ marginLeft: 'auto' }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {queueBannerNotice && (
          <div
            role="status"
            aria-live="polite"
            className="queue-action-notice queue-global-notice"
            data-testid="queue-banner-notice"
            style={{ width: '100%', maxWidth: 1200 }}
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            <span>{queueBannerNotice}</span>
            <button
              type="button"
              className="queue-dismiss-btn"
              onClick={() => setQueueBannerNotice(null)}
              aria-label="Dismiss notification"
              style={{ marginLeft: 'auto' }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <section className="queue-new-job-card" aria-label="New Generation Job">
          <div className="queue-new-job-header">
            <div>
              <h2 className="queue-new-job-title">
                <Sparkles size={14} aria-hidden="true" />
                New Generation Job
              </h2>
              <p className="queue-new-job-sub">
                Queue a new deck and track live generation progress below.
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
                <PillarCombobox
                  id={pillarInputId}
                  className="channel-handle-input form-input-compact"
                  value={newPillar}
                  options={PILLAR_SUGGESTIONS}
                  onChange={(nextValue) => {
                    setNewPillar(nextValue);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="Go Bites"
                  disabled={isSubmittingJob}
                />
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
                  Target Date ({getBrowserTimeZoneShortLabel()}, optional)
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

              <div className="queue-form-field">
                <label htmlFor={brandKitSelectId} className="queue-form-label">
                  Brand Kit (optional)
                </label>
                <select
                  id={brandKitSelectId}
                  className="channel-handle-input channel-handle-input--select form-input-compact"
                  value={newBrandKitId}
                  onChange={(e) => {
                    setNewBrandKitId(e.target.value);
                    setNewExplicitAccountId('');
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={isSubmittingJob}
                  data-testid="select-queue-brand-kit"
                >
                  <option value="">None (legacy global)</option>
                  {brandKits.kits.map((kit) => (
                    <option key={kit.id} value={kit.id}>
                      {kit.name} ({kit.handle})
                    </option>
                  ))}
                </select>
              </div>

              <div className="queue-form-field">
                <label htmlFor={igAccountSelectId} className="queue-form-label">
                  Instagram Account {newJobRoute.isLockedByBrandKit ? '(locked by kit)' : '(optional)'}
                </label>
                <select
                  id={igAccountSelectId}
                  className="channel-handle-input channel-handle-input--select form-input-compact"
                  value={
                    newJobRoute.isLockedByBrandKit
                      ? newJobRoute.instagramAccountIdToSend ?? ''
                      : newExplicitAccountId
                  }
                  onChange={(e) => {
                    setNewExplicitAccountId(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  disabled={isSubmittingJob || newJobRoute.isLockedByBrandKit}
                  data-testid="select-queue-ig-account"
                >
                  {!newJobRoute.isLockedByBrandKit && (
                    <option value="">
                      {selectedNewBrandKit ? 'None (unlinked — fails closed)' : 'Legacy global (env)'}
                    </option>
                  )}
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {formatAccountHandle(acc.handle, acc.id)}
                      {acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="queue-form-submit-wrap" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="ig-format-chip" title="New queued jobs are generated as multi-slide carousels.">
                  Format: CAROUSEL
                </span>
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

            {newJobRoute.warning && (
              <div className="ig-route-warning-box" role="alert" style={{ marginTop: 8 }}>
                <AlertTriangle size={14} aria-hidden="true" />
                <span>{newJobRoute.warning}</span>
              </div>
            )}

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

        <section className="queue-calendar-controls" aria-label="Calendar filters and range navigation">
          <div className="queue-filter-bar" role="group" aria-label="Filter jobs by status">
            {FILTER_PILLS.map((pill) => {
              const isActive = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  className={`queue-filter-pill${isActive ? ' is-active' : ''}${
                    pill.key === 'SCHEDULED' ? ' is-scheduled' : ''
                  }`}
                  aria-pressed={isActive}
                  title={pill.title}
                  data-testid={`filter-pill-${pill.key.toLowerCase()}`}
                  onClick={() => setStatusFilter(pill.key)}
                >
                  <span>{pill.label}</span>
                  <span className="queue-filter-cnt">{counts[pill.key]}</span>
                </button>
              );
            })}
          </div>

          <div className="ig-account-filter-row" role="group" aria-label="Filter jobs by Instagram account">
            <span className="ig-account-filter-label">Account:</span>
            <div className="ig-account-filter-pills">
              <button
                type="button"
                className={`queue-filter-pill${accountFilter === 'ALL' ? ' is-active' : ''}`}
                aria-pressed={accountFilter === 'ALL'}
                data-testid="queue-account-filter-all"
                onClick={() => setAccountFilter('ALL')}
              >
                All
              </button>
              {accounts.map((acc) => {
                const isActive = accountFilter === acc.id;
                const tone = getHealthStatusTone(acc.status);
                return (
                  <button
                    key={acc.id}
                    type="button"
                    className={`queue-filter-pill${isActive ? ' is-active' : ''}`}
                    aria-pressed={isActive}
                    title={`${formatAccountHandle(acc.handle)} (${acc.status})`}
                    data-testid={`queue-account-filter-${acc.id}`}
                    onClick={() => setAccountFilter(acc.id)}
                  >
                    <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                    <span>{formatAccountHandle(acc.handle, acc.id)}</span>
                  </button>
                );
              })}
              <span className="ig-account-filter-sep" aria-hidden="true" />
              <button
                type="button"
                className={`queue-filter-pill${accountFilter === 'LEGACY' ? ' is-active' : ''}`}
                aria-pressed={accountFilter === 'LEGACY'}
                title="Client-side filter over loaded range: jobs with neither brandKitId nor instagramAccountId"
                data-testid="queue-account-filter-legacy"
                onClick={() => setAccountFilter('LEGACY')}
              >
                Legacy global*
              </button>
            </div>
          </div>

          <div className="queue-range-toolbar">
            <div className="queue-range-nav">
              <button
                type="button"
                className="btn btn-sm queue-nav-btn"
                onClick={handlePrevRange}
                aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
                data-testid="btn-range-prev"
              >
                <ChevronLeft size={15} aria-hidden="true" />
                Prev
              </button>
              <span className="queue-range-title" data-testid="queue-range-title">
                {activeRange.label}
              </span>
              <button
                type="button"
                className="btn btn-sm queue-nav-btn"
                onClick={handleNextRange}
                aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
                data-testid="btn-range-next"
              >
                Next
                <ChevronRight size={15} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleJumpToday}
                disabled={isViewingCurrentRange}
                data-testid="btn-range-today"
              >
                Today
              </button>
            </div>

            <SegmentedControl
              size="xs"
              value={viewMode}
              onChange={(val) => setViewMode(val as QueueViewMode)}
              aria-label="Queue view mode"
              data={VIEW_MODES.map((mode) => {
                const Icon =
                  mode.key === 'month'
                    ? CalendarDays
                    : mode.key === 'week'
                      ? Calendar
                      : mode.key === 'timeline'
                        ? GanttChart
                        : List;
                return {
                  value: mode.key,
                  label: (
                    <span
                      data-testid={`view-btn-${mode.key}`}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <Icon size={14} aria-hidden="true" />
                      <span>{mode.label}</span>
                    </span>
                  ),
                };
              })}
            />
          </div>

          <p className="queue-derived-note">
            <span>
              <strong>*Scheduled</strong> shows approved posts that have a publish time set.
            </span>
            <span className="queue-range-bounds">
              Range: <code>{activeRange.from}</code> → <code>{activeRange.to}</code>
            </span>
          </p>
        </section>

        {loadErrorMessage && (
          <Alert
            color="red"
            variant="light"
            icon={<WifiOff size={16} aria-hidden="true" />}
            role="alert"
            data-testid="queue-load-error"
            mb="md"
          >
            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <span>
                {jobList.length > 0
                  ? `Could not refresh queue: ${loadErrorMessage}`
                  : loadErrorMessage}{' '}
                Local drafts and Brand Kits remain intact.
              </span>
              <Button
                size="xs"
                variant="default"
                onClick={() => void refetch()}
                disabled={isFetching}
              >
                Retry Load
              </Button>
            </Group>
          </Alert>
        )}

        {isLoading ? (
          <QueueCalendarSkeleton viewMode={viewMode} />
        ) : filteredJobs.length === 0 && !loadErrorMessage ? (
          <div className="queue-state-box" data-testid="queue-empty-state">
            <div className="auto-empty-badge">insta-api • {activeRange.label}</div>
            <h2 className="queue-state-title">
              {jobList.length === 0
                ? `No carousel jobs in ${activeRange.label}`
                : `No ${statusFilter.toLowerCase()} jobs in ${activeRange.label}`}
            </h2>
            <p className="queue-state-desc">
              {jobList.length === 0
                ? 'Paginate to another month or week, jump back to Today, or queue a new generation job above.'
                : 'Try clearing the active status filter or jumping to another date range.'}
            </p>
            <div className="queue-empty-actions">
              {accountFilter !== 'ALL' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  data-testid="btn-show-all-accounts"
                  onClick={() => setAccountFilter('ALL')}
                >
                  Show All Accounts
                </button>
              )}
              {statusFilter !== 'ALL' && (
                <button
                  type="button"
                  className="btn btn-sm"
                  data-testid="btn-reset-filters"
                  onClick={() => setStatusFilter('ALL')}
                >
                  Reset Filters
                </button>
              )}
              {!isViewingCurrentRange && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  data-testid="btn-empty-jump-today"
                  onClick={handleJumpToday}
                >
                  Jump to Today
                </button>
              )}
            </div>
          </div>
        ) : filteredJobs.length > 0 && viewMode !== 'list' ? (
          <div className="queue-calendar-surface">
            <QueueCalendarViews
              viewMode={viewMode}
              jobs={filteredJobs}
              year={calYear}
              month={calMonth}
              weekRange={weekRange}
              todayKey={todayKey}
              highlightedJobId={highlightedJobId}
              accountsById={accountsById}
              onSelectJob={handleSelectCalendarJob}
              onDropJobOnDate={handleDropJobOnDate}
            />
          </div>
        ) : filteredJobs.length > 0 ? (
          <div className="queue-job-list" aria-label="Carousel jobs">
            <div className="queue-bulk-bar" role="region" aria-label="Bulk job actions" data-testid="queue-bulk-bar">
              <div className="queue-bulk-meta">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={deletableVisibleFailedIds.length === 0 || isBulkDeleting}
                  data-testid="btn-select-failed"
                  onClick={handleSelectFailed}
                >
                  Select failed ({deletableVisibleFailedIds.length})
                </button>
                {selectedVisibleJobs.length > 0 && (
                  <span className="queue-bulk-count" data-testid="queue-bulk-count">
                    {selectedVisibleJobs.length} selected
                  </span>
                )}
              </div>
              {selectedVisibleJobs.length > 0 && (
                <div className="queue-bulk-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isBulkDeleting}
                    onClick={handleClearSelection}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    disabled={isBulkDeleting}
                    data-testid="btn-bulk-delete"
                    onClick={() => setBulkConfirmOpen(true)}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete Selected ({Math.min(selectedVisibleJobs.length, 50)})
                  </button>
                </div>
              )}
            </div>

            {filteredJobs.map((job) => {
              const isReel = isReelJob(job);
              const reelDurationLabel = isReel ? formatReelDuration(job.durationSeconds) : null;
              const reelSizeLabel = isReel ? formatVideoSize(job.videoSizeBytes) : null;
              const safePosterUrl = isReel ? getHttpsVideoUrl(job.coverUrl) : null;
              const thumbnailUrl = safePosterUrl ?? getHttpsThumbnailUrl(job.imageUrls);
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
                        <label
                          className="queue-card-select"
                          title={
                            canDeleteJob(job)
                              ? `Select ${job.topic || job.jobId}`
                              : `Cannot bulk delete ${job.status} job`
                          }
                        >
                          <input
                            type="checkbox"
                            checked={selectedJobIds.has(job.jobId)}
                            disabled={!canDeleteJob(job) || isBulkDeleting}
                            aria-label={`Select job ${job.topic || job.jobId}`}
                            data-testid="checkbox-select-job"
                            onChange={() => toggleSelectJob(job.jobId)}
                          />
                        </label>
                        <button
                          type="button"
                          className="queue-job-title-trigger"
                          data-testid="btn-open-job-drawer"
                          onClick={() => openJobDrawer(job)}
                        >
                          <h2 className="queue-job-topic">{job.topic || 'Untitled carousel'}</h2>
                        </button>
                        <span className="queue-job-id" title={job.jobId}>
                          ID: {shortId(job.jobId)}
                        </span>
                      </div>

                      <div className="queue-badges">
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
                              {reelDurationLabel && (
                                <span className="reel-meta-chip" data-testid="card-reel-duration">
                                  {reelDurationLabel}
                                </span>
                              )}
                              {reelSizeLabel && (
                                <span className="reel-meta-chip" data-testid="card-reel-size">
                                  {reelSizeLabel}
                                </span>
                              )}
                              {job.sourceJobId && (
                                <button
                                  type="button"
                                  className="lineage-chip"
                                  data-testid="card-source-lineage"
                                  title={`Repurposed from job ${job.sourceJobId}`}
                                  onClick={() => handleSelectSourceJob(job.sourceJobId!)}
                                >
                                  Source deck: {formatShortSourceJobId(job.sourceJobId)}
                                </button>
                              )}
                            </>
                          );
                        })()}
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
                        className="btn btn-sm"
                        data-testid="btn-row-details"
                        onClick={() => openJobDrawer(job)}
                      >
                        Details
                      </button>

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

                      {canDeleteJob(job) && job.status !== 'APPROVED' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline queue-delete-btn"
                          disabled={isBusy}
                          aria-label={`${isInFlightGenerationStatus(job.status) ? 'Cancel and delete' : 'Delete'} job ${job.topic || job.jobId}`}
                          data-testid="btn-row-delete"
                          onClick={() => handleRequestDelete(job)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                          {isInFlightGenerationStatus(job.status) ? 'Cancel & Delete' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </main>

      <QueueJobDrawer
        job={activeDrawerJob}
        initialScheduleValue={drawerInitialSchedule}
        dropTargetDate={drawerDropTargetDate}
        isSavingSchedule={Boolean(activeDrawerJob && pendingActions[activeDrawerJob.jobId] === 'approve')}
        isRetrying={Boolean(activeDrawerJob && pendingActions[activeDrawerJob.jobId] === 'retry')}
        isPublishing={Boolean(activeDrawerJob && pendingActions[activeDrawerJob.jobId] === 'publish-now')}
        isUnscheduling={Boolean(activeDrawerJob && pendingActions[activeDrawerJob.jobId] === 'unschedule')}
        isDeleting={Boolean(activeDrawerJob && pendingActions[activeDrawerJob.jobId] === 'delete')}
        isReopening={Boolean(activeDrawerJob && reopeningJobs[activeDrawerJob.jobId])}
        resetContainer={Boolean(activeDrawerJob && resetContainerFlags[activeDrawerJob.jobId])}
        errorMessage={activeDrawerJob ? actionErrors[activeDrawerJob.jobId] ?? null : null}
        noticeMessage={activeDrawerJob ? actionNotices[activeDrawerJob.jobId] ?? null : null}
        onClose={closeJobDrawer}
        onDismissError={() => {
          if (activeDrawerJob) clearActionError(activeDrawerJob.jobId);
        }}
        onToggleResetContainer={(checked) => {
          if (!activeDrawerJob) return;
          setResetContainerFlags((prev) => ({
            ...prev,
            [activeDrawerJob.jobId]: checked,
          }));
        }}
        onSaveSchedule={(targetJob, value) => void handleDrawerSaveSchedule(targetJob, value)}
        onRetry={handleRetry}
        onPublishNow={handlePublishNow}
        onUnschedule={handleUnschedule}
        onRequestDelete={handleRequestDelete}
        onReopenInStudio={(targetJob) => void handleReopenInStudio(targetJob)}
        onOpenRepurpose={(targetJob) => setRepurposeSourceJob(targetJob)}
        onSelectSourceJob={handleSelectSourceJob}
        suspendKeyboard={repurposeSourceJob !== null || deleteTargetJob !== null || bulkConfirmOpen}
      />

      <ConfirmDialog
        isOpen={deleteTargetJob !== null}
        title={
          deleteTargetJob && isInFlightGenerationStatus(deleteTargetJob.status)
            ? 'Cancel & delete job?'
            : 'Delete job?'
        }
        message={
          deleteTargetJob
            ? deleteTargetJob && isInFlightGenerationStatus(deleteTargetJob.status)
              ? `Cancel generation and permanently delete "${deleteTargetJob.topic || shortId(deleteTargetJob.jobId)}"?`
              : `Permanently delete "${deleteTargetJob.topic || shortId(deleteTargetJob.jobId)}" from the Publish Queue?`
            : ''
        }
        confirmLabel={
          deleteTargetJob && isInFlightGenerationStatus(deleteTargetJob.status)
            ? 'Cancel & Delete'
            : 'Delete Job'
        }
        busyConfirmLabel={
          deleteTargetJob && isInFlightGenerationStatus(deleteTargetJob.status)
            ? 'Cancelling…'
            : 'Deleting…'
        }
        cancelLabel="Cancel"
        tone="danger"
        isBusy={Boolean(deleteTargetJob && pendingActions[deleteTargetJob.jobId] === 'delete')}
        requireAckLabel={
          deleteTargetJob && requiresDeleteContainerAck(deleteTargetJob)
            ? 'I verified this post is not live on Instagram'
            : undefined
        }
        details={
          deleteTargetJob ? (
            <>
              <div>
                <strong>Status:</strong> {getStatusLabel(deleteTargetJob.status)}
                {deleteTargetJob.scheduledAt
                  ? ` · Scheduled ${formatScheduledAt(deleteTargetJob.scheduledAt)}`
                  : ''}
              </div>
              {isInFlightGenerationStatus(deleteTargetJob.status) && (
                <div>In-flight AI/rendering work stops cooperatively and will not publish or create a completed job.</div>
              )}
              {deleteTargetJob.status === 'APPROVED' && (
                <div>Deleting this approved job cancels any pending automatic publish. To pause or edit instead, cancel and click Unschedule.</div>
              )}
              {requiresDeleteContainerAck(deleteTargetJob) && (
                <div>
                  Saved container ID: <code>{deleteTargetJob.instagramContainerId}</code>. Deleting this record does not remove any post already on Instagram.
                </div>
              )}
              <div>
                Any repurposed Stories, Single Images, or Reels will be kept. If linked to an Auto-Queue slot, that slot will be marked SKIPPED.
              </div>
            </>
          ) : undefined
        }
        onConfirm={() => void handleConfirmDelete()}
        onCancel={handleCancelDelete}
      />

      <ConfirmDialog
        isOpen={bulkConfirmOpen}
        title={`Delete ${Math.min(selectedVisibleJobs.length, 50)} selected job(s)?`}
        message="Permanently remove the selected jobs from the Publish Queue. Protected jobs (PUBLISHING, PUBLISHED) are skipped automatically."
        confirmLabel={`Delete ${Math.min(selectedVisibleJobs.length, 50)} Job(s)`}
        busyConfirmLabel="Deleting…"
        cancelLabel="Cancel"
        tone="danger"
        isBusy={isBulkDeleting}
        details={
          <>
            {selectedApprovedCount > 0 && (
              <div>
                <strong>Warning:</strong> Includes {selectedApprovedCount} APPROVED job(s) — deleting them cancels automatic publishing.
              </div>
            )}
            {selectedVisibleJobs.length > 50 && (
              <div>Only the first 50 selected jobs will be deleted in this request.</div>
            )}
            <div>
              Linked Auto-Queue slots will be marked SKIPPED. Repurposed child items will be kept.
            </div>
          </>
        }
        onConfirm={() => void handleConfirmBulkDelete()}
        onCancel={() => {
          if (!isBulkDeleting) setBulkConfirmOpen(false);
        }}
      />

      <RepurposeModal
        sourceJob={repurposeSourceJob}
        isOpen={repurposeSourceJob !== null}
        onClose={() => setRepurposeSourceJob(null)}
        onRepurposed={(created) => {
          queryClient.setQueryData<CarouselJob[]>(activeQueryKey, (current) => {
            if (!current) return [created];
            return [created, ...current.filter((item) => item.jobId !== created.jobId)];
          });
          void queryClient.invalidateQueries({ queryKey: QUEUE_QUERY_KEY_PREFIX });
        }}
      />
    </div>
  );
}
