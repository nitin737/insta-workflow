import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import { useBrandKits } from './useBrandKits';
import { DEFAULT_BRAND_KIT_ID } from '../utils/brandKitStore';
import { getBrowserTimeZone } from '../utils/dateTime';
import { buildCaptionText, parseHashtagsInput } from '../utils/exportCarousel';
import {
  InstaApiError,
  approveCarouselJob,
  type DeckFormat,
} from '../services/instaApi';
import {
  THREADS_ACCOUNTS_QUERY_KEY,
  fetchThreadsAccounts,
  type ThreadsAccount,
} from '../services/threadsApi';
import {
  createAutoQueueTopics,
  deleteAutoQueueTopic,
  fetchAutoQueueSchedules,
  fetchAutoQueueSlots,
  fetchAutoQueueTopics,
  inventAutoQueueTopics,
  patchAutoQueueTopic,
  patchAutoQueueTopicStatus,
  toggleAutoQueueSchedule,
  triggerAutoQueueSchedule,
  upsertAutoQueueSchedule,
  computeTopicOrderSwapPatches,
  type AutoQueueSchedule,
  type AutoQueueSlot,
  type AutoQueueTopic,
  type InventedTopicItem,
  type PatchAutoQueueTopicPayload,
} from '../services/autoQueueApi';
import {
  ALL_AUTO_QUEUE_DECK_FORMATS,
  AUTO_QUEUE_LAYOUT_STORAGE_KEY,
  DEFAULT_AUTO_QUEUE_GENERATE_AT,
  DEFAULT_AUTO_QUEUE_SLOT_TIMES,
  DEFAULT_AUTO_QUEUE_TIMEZONE,
  DEFAULT_ROTATION,
  applyBaselineEnabledToggle,
  applyEnabledToggleToScheduleList,
  buildBroadcastMatrixRows,
  computePendingStockCounts,
  createRotationEntryId,
  formatDayGroupLabel,
  isErrorAutoQueueSlot,
  isInFlightAutoQueueSlot,
  isScheduleDraftDirty,
  isValidSlotTime,
  parseAutoQueueInboxLayout,
  parseBulkTopicLines,
  parseSlotTimesInput,
  stripRotationEditorIds,
  toRotationEditorEntries,
  validateRotationEntries,
  type AutoQueueInboxLayout,
  type AutoQueueTopicStatus,
  type RotationEditorEntry,
  type ScheduleDraftSnapshot,
} from '../utils/autoQueueHelpers';
import {
  DEFAULT_INBOX_FILTERS,
  computeInboxStatusCounts,
  createDefaultDateWindow,
  filterInboxSlots,
  formatDateWindowLabel,
  getTodayYmdInZone,
  hasActiveInboxFilters,
  isOverdueAwaitingSlot,
  shiftDateWindow,
  type AutoQueueDateWindow,
  type AutoQueueWindowSpan,
  type InboxFiltersState,
} from '../utils/autoQueueInboxHelpers';
import {
  formatBroadcastGridCornerLabel,
  getTimeZoneShortLabel,
  isValidTimeZone,
  resolveSlotTimezone,
  type AutoQueueUrlPatch,
  type AutoQueueUrlState,
} from '../utils/autoQueueTimezoneHelpers';
import { useAutoQueueInsights } from './useAutoQueueInsights';

export const AUTO_QUEUE_SCHEDULES_KEY = ['auto-queue', 'schedules'] as const;
export const AUTO_QUEUE_SLOTS_KEY = ['auto-queue', 'slots'] as const;
export const AUTO_QUEUE_TOPICS_KEY = ['auto-queue', 'topics'] as const;
export const AUTO_QUEUE_STOCK_TOPICS_KEY = ['auto-queue', 'topics', 'stock'] as const;

export const AUTO_QUEUE_TONE_CHOICES = [
  'educational',
  'punchy',
  'deep-dive',
  'storytelling',
] as const;

const EMPTY_SCHEDULES: AutoQueueSchedule[] = [];
const EMPTY_SLOTS: AutoQueueSlot[] = [];
const EMPTY_TOPICS: AutoQueueTopic[] = [];
const EMPTY_THREADS_ACCOUNTS: ThreadsAccount[] = [];

export type AutoQueueSubTab = 'inbox' | 'backlog' | 'schedule';
export type AutoQueuePendingNav =
  | { type: 'tab'; value: AutoQueueSubTab }
  | { type: 'acct'; value: string }
  | { type: 'schedule-acct'; value: string };

const readStoredInboxLayout = (): AutoQueueInboxLayout => {
  if (typeof window === 'undefined') return 'desk';
  try {
    return parseAutoQueueInboxLayout(window.localStorage.getItem(AUTO_QUEUE_LAYOUT_STORAGE_KEY));
  } catch {
    return 'desk';
  }
};

const createBaselineSnapshot = (schedule: AutoQueueSchedule | null): ScheduleDraftSnapshot => {
  if (schedule) {
    return {
      enabled: schedule.enabled,
      brandKitId: schedule.brandKitId ?? '',
      autoCrossPostToThreads: Boolean(schedule.autoCrossPostToThreads),
      threadsAccountId: schedule.threadsAccountId ?? '',
      timezone: schedule.timezone || DEFAULT_AUTO_QUEUE_TIMEZONE,
      slotTimesText: schedule.slotTimes.join(', '),
      generateAtTime: schedule.generateAtTime || DEFAULT_AUTO_QUEUE_GENERATE_AT,
      rotation: (schedule.rotation.length > 0 ? schedule.rotation : DEFAULT_ROTATION).map((r) => ({
        ...r,
      })),
    };
  }
  return {
    enabled: false,
    brandKitId: '',
    autoCrossPostToThreads: false,
    threadsAccountId: '',
    timezone: DEFAULT_AUTO_QUEUE_TIMEZONE,
    slotTimesText: DEFAULT_AUTO_QUEUE_SLOT_TIMES.join(', '),
    generateAtTime: DEFAULT_AUTO_QUEUE_GENERATE_AT,
    rotation: DEFAULT_ROTATION.map((r) => ({ ...r })),
  };
};

export interface InventModalContext {
  deckFormat: DeckFormat;
  pillar: string;
  tone: string;
  count: number;
  slideCount: number;
  instagramAccountId: string | null;
}

export interface UseAutoQueueControllerOptions {
  initialSubTab?: AutoQueueSubTab;
  initialLayout?: AutoQueueInboxLayout;
  initialAccount?: string;
  initialSlotId?: string | null;
  initialFrom?: string | null;
  initialTo?: string | null;
  urlState?: AutoQueueUrlState;
  onUrlStateChange?: (patch: AutoQueueUrlPatch, opts?: { replace?: boolean }) => void;
}

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const deriveWindowSpan = (from: string, to: string): AutoQueueWindowSpan => {
  const fromMs = Date.parse(`${from}T00:00:00Z`);
  const toMs = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return '10d';
  return Math.round((toMs - fromMs) / 86_400_000) >= 12 ? '14d' : '10d';
};

const createInitialDateWindow = (
  from: string | null | undefined,
  to: string | null | undefined,
  fallbackZone: string,
): AutoQueueDateWindow => {
  if (from && to && YMD_RE.test(from) && YMD_RE.test(to) && from <= to) {
    return { from, to, span: deriveWindowSpan(from, to) };
  }
  return createDefaultDateWindow(getTodayYmdInZone(fallbackZone), '10d');
};

const normalizeUrlState = (state: AutoQueueUrlState): AutoQueueUrlState => ({
  tab: state.tab || 'inbox',
  layout: state.layout === 'grid' ? 'grid' : 'desk',
  account: state.account && state.account.trim() ? state.account.trim() : 'ALL',
  slot: state.slot && state.slot.trim() ? state.slot.trim() : null,
  from: state.from && YMD_RE.test(state.from) ? state.from : null,
  to: state.to && YMD_RE.test(state.to) ? state.to : null,
});

const serializeUrlState = (state: AutoQueueUrlState): string => {
  const norm = normalizeUrlState(state);
  return `${norm.tab}|${norm.layout}|${norm.account}|${norm.slot ?? ''}|${norm.from ?? ''}|${norm.to ?? ''}`;
};

const mergeUrlState = (current: AutoQueueUrlState, patch: AutoQueueUrlPatch): AutoQueueUrlState =>
  normalizeUrlState({
    tab: patch.tab !== undefined ? (patch.tab ?? 'inbox') : current.tab,
    layout: patch.layout !== undefined ? (patch.layout ?? 'desk') : current.layout,
    account: patch.account !== undefined ? (patch.account ?? 'ALL') : current.account,
    slot: patch.slot !== undefined ? patch.slot : current.slot,
    from: patch.from !== undefined ? patch.from : current.from,
    to: patch.to !== undefined ? patch.to : current.to,
  });

export function useAutoQueueController(options: UseAutoQueueControllerOptions = {}) {
  const queryClient = useQueryClient();
  const {
    accounts,
    isLoading: accountsLoading,
    isError: accountsError,
    openAccountsModal,
  } = useInstagramAccounts();
  const brandKits = useBrandKits({ activeKitStorageKey: 'carousel-maker-ui:auto:activeBrandKitId' });
  const browserTimeZone = useMemo(() => getBrowserTimeZone(), []);
  const initialZone = useMemo(
    () => (browserTimeZone && isValidTimeZone(browserTimeZone) ? browserTimeZone : DEFAULT_AUTO_QUEUE_TIMEZONE),
    [browserTimeZone],
  );

  const initTab: AutoQueueSubTab = options.urlState?.tab ?? options.initialSubTab ?? 'inbox';
  const initLayout: AutoQueueInboxLayout =
    options.urlState?.layout ?? options.initialLayout ?? readStoredInboxLayout();
  const initAccount: string =
    options.urlState?.account ?? options.initialAccount ?? 'ALL';
  const initSlotId: string | null =
    options.urlState?.slot ?? options.initialSlotId ?? null;
  const initFrom: string | null =
    options.urlState?.from ?? options.initialFrom ?? null;
  const initTo: string | null =
    options.urlState?.to ?? options.initialTo ?? null;

  // Navigation & viewport
  const [subTab, setSubTab] = useState<AutoQueueSubTab>(initTab);
  const [inboxLayout, setInboxLayout] = useState<AutoQueueInboxLayout>(initLayout);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 900px)').matches : false,
  );
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [gridDrawerOpen, setGridDrawerOpen] = useState(
    () => initLayout === 'grid' && Boolean(initSlotId),
  );

  // Filters, date window & selection
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [slotFilterAccount, setSlotFilterAccount] = useState<string>(initAccount);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(initSlotId);
  const [dateWindow, setDateWindow] = useState<AutoQueueDateWindow>(() =>
    createInitialDateWindow(initFrom, initTo, initialZone),
  );
  const [inboxFilters, setInboxFilters] = useState<InboxFiltersState>(DEFAULT_INBOX_FILTERS);
  const [slideIdx, setSlideIdx] = useState(0);
  const [topicStatusFilter, setTopicStatusFilter] = useState<AutoQueueTopicStatus | ''>('PENDING');
  const [topicFormatFilter, setTopicFormatFilter] = useState<DeckFormat | ''>('');

  // Keep URL sync event-driven and loop-free
  const onUrlStateChangeRef = useRef(options.onUrlStateChange);
  onUrlStateChangeRef.current = options.onUrlStateChange;
  const currentUrlStateRef = useRef<AutoQueueUrlState>(
    normalizeUrlState({
      tab: initTab,
      layout: initLayout,
      account: initAccount,
      slot: initSlotId,
      from: initFrom,
      to: initTo,
    }),
  );
  const lastHandledUrlKeyRef = useRef<string>(serializeUrlState(currentUrlStateRef.current));
  const pendingUrlStateRef = useRef<AutoQueueUrlState | null>(null);
  const inventRequestIdRef = useRef(0);

  const emitUrlPatch = useCallback(
    (patch: AutoQueueUrlPatch, opts?: { replace?: boolean }) => {
      const next = mergeUrlState(currentUrlStateRef.current, patch);
      currentUrlStateRef.current = next;
      lastHandledUrlKeyRef.current = serializeUrlState(next);
      onUrlStateChangeRef.current?.(patch, opts);
    },
    [],
  );

  // Schedule editor form state (explicit baseline snapshot prevents toggle/refetch wipes)
  const [baselineSnapshot, setBaselineSnapshot] = useState<ScheduleDraftSnapshot>(() =>
    createBaselineSnapshot(null),
  );
  const [enabled, setEnabled] = useState(false);
  const [brandKitId, setBrandKitId] = useState('');
  const [autoCrossPostToThreads, setAutoCrossPostToThreads] = useState(false);
  const [threadsAccountId, setThreadsAccountId] = useState('');
  const [timezone, setTimezone] = useState(DEFAULT_AUTO_QUEUE_TIMEZONE);
  const [slotTimesText, setSlotTimesText] = useState(DEFAULT_AUTO_QUEUE_SLOT_TIMES.join(', '));
  const [generateAtTime, setGenerateAtTime] = useState(DEFAULT_AUTO_QUEUE_GENERATE_AT);
  const [rotation, setRotation] = useState<RotationEditorEntry[]>(() =>
    toRotationEditorEntries(DEFAULT_ROTATION),
  );
  const [pendingNav, setPendingNav] = useState<AutoQueuePendingNav | null>(null);
  const hydratedAccountRef = useRef<string>('');
  const hydratedScheduleIdRef = useRef<string | null>(null);

  // Backlog add & Gemini invent state
  const [bulkTopicsText, setBulkTopicsText] = useState('');
  const [newTopicFormat, setNewTopicFormat] = useState<DeckFormat>('TUTORIAL');
  const [newTopicPillar, setNewTopicPillar] = useState('Go Bites');
  const [newTopicTone, setNewTopicTone] = useState('educational');
  const [newTopicSlideCount, setNewTopicSlideCount] = useState(6);
  const [newTopicAccountScope, setNewTopicAccountScope] = useState<string>('SHARED');
  const [inventCount, setInventCount] = useState(2);

  // Gemini preview-before-save modal state (persist: false)
  const [inventModalOpen, setInventModalOpen] = useState(false);
  const [inventModalItems, setInventModalItems] = useState<InventedTopicItem[]>([]);
  const [inventModalContext, setInventModalContext] = useState<InventModalContext | null>(null);
  const [inventModalError, setInventModalError] = useState<string | null>(null);
  const [isSavingInventedTopics, setIsSavingInventedTopics] = useState(false);

  // Inline confirms (never window.confirm)
  const [confirmSkipSlotId, setConfirmSkipSlotId] = useState<string | null>(null);
  const [confirmDeleteTopicId, setConfirmDeleteTopicId] = useState<string | null>(null);

  // Feedback, quota countdown & pending guards
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackErrorCode, setFeedbackErrorCode] = useState<string | null>(null);
  const [feedbackQuotaMeta, setFeedbackQuotaMeta] = useState<string[]>([]);
  const [retryCountdownSeconds, setRetryCountdownSeconds] = useState(0);
  const [quotaBannerActive, setQuotaBannerActive] = useState(false);
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);
  const [copiedSlotId, setCopiedSlotId] = useState<string | null>(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [isTriggering, setIsTriggering] = useState(false);
  const [busyTriggerCells, setBusyTriggerCells] = useState<Record<string, boolean>>({});
  const [isAddingTopics, setIsAddingTopics] = useState(false);
  const [isInventingTopics, setIsInventingTopics] = useState(false);
  const [busySlotIds, setBusySlotIds] = useState<Record<string, string>>({});

  // Invalidate any in-flight Gemini invent preview request on unmount
  useEffect(() => {
    return () => {
      inventRequestIdRef.current += 1;
    };
  }, []);

  // Track mobile breakpoint for detail sheet behavior
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 900px)');
    const onChange = (event: MediaQueryListEvent) => {
      setIsMobileViewport(event.matches);
      if (!event.matches) setMobileSheetOpen(false);
    };
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Live Gemini 429 countdown ticker
  useEffect(() => {
    if (retryCountdownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setRetryCountdownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryCountdownSeconds]);

  const schedulesQuery = useQuery({
    queryKey: AUTO_QUEUE_SCHEDULES_KEY,
    queryFn: ({ signal }) => fetchAutoQueueSchedules({ signal }),
  });

  const threadsAccountsQuery = useQuery({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: ({ signal }) => fetchThreadsAccounts({ signal }),
    retry: false,
  });

  const schedules = schedulesQuery.data ?? EMPTY_SCHEDULES;
  const threadsAccounts = threadsAccountsQuery.data ?? EMPTY_THREADS_ACCOUNTS;

  const activeQueryTimeZone = useMemo(() => {
    if (slotFilterAccount !== 'ALL') {
      const schedTz = schedules
        .find((s) => s.instagramAccountId === slotFilterAccount)
        ?.timezone?.trim();
      if (schedTz && isValidTimeZone(schedTz)) return schedTz;
    }
    const firstEnabledTz = schedules
      .find((s) => s.enabled && isValidTimeZone(s.timezone))
      ?.timezone?.trim();
    if (firstEnabledTz) return firstEnabledTz;
    const firstAnyTz = schedules.find((s) => isValidTimeZone(s.timezone))?.timezone?.trim();
    if (firstAnyTz) return firstAnyTz;
    if (browserTimeZone && isValidTimeZone(browserTimeZone)) return browserTimeZone;
    return DEFAULT_AUTO_QUEUE_TIMEZONE;
  }, [browserTimeZone, schedules, slotFilterAccount]);

  const scheduleZoneLabel = useMemo(
    () => getTimeZoneShortLabel(activeQueryTimeZone),
    [activeQueryTimeZone],
  );
  const todayYmd = useMemo(
    () => getTodayYmdInZone(activeQueryTimeZone),
    [activeQueryTimeZone],
  );
  const windowLabel = useMemo(() => formatDateWindowLabel(dateWindow), [dateWindow]);

  const slotsQuery = useQuery({
    queryKey: [
      ...AUTO_QUEUE_SLOTS_KEY,
      slotFilterAccount,
      dateWindow.from,
      dateWindow.to,
      activeQueryTimeZone,
    ],
    queryFn: ({ signal }) =>
      fetchAutoQueueSlots(
        {
          from: dateWindow.from,
          to: dateWindow.to,
          tz: activeQueryTimeZone,
          instagramAccountId: slotFilterAccount === 'ALL' ? null : slotFilterAccount,
        },
        { signal },
      ),
    refetchInterval: (query) =>
      (query.state.data ?? []).some(isInFlightAutoQueueSlot) ? 10_000 : 30_000,
  });

  // Dedicated unfiltered PENDING stock query (isolated from Topic Backlog filters)
  const stockTopicsQuery = useQuery({
    queryKey: [...AUTO_QUEUE_STOCK_TOPICS_KEY, slotFilterAccount],
    queryFn: ({ signal }) =>
      fetchAutoQueueTopics(
        {
          status: 'PENDING',
          instagramAccountId: slotFilterAccount === 'ALL' ? null : slotFilterAccount,
        },
        { signal },
      ),
  });

  const topicsQuery = useQuery({
    queryKey: [...AUTO_QUEUE_TOPICS_KEY, topicStatusFilter, topicFormatFilter, slotFilterAccount],
    queryFn: ({ signal }) =>
      fetchAutoQueueTopics(
        {
          status: topicStatusFilter,
          deckFormat: topicFormatFilter,
          instagramAccountId: slotFilterAccount === 'ALL' ? null : slotFilterAccount,
        },
        { signal },
      ),
  });

  // Insights winning-pillar advisory (best-effort, fails silently)
  const insightsAccountId =
    subTab === 'schedule'
      ? selectedAccountId || null
      : slotFilterAccount !== 'ALL'
        ? slotFilterAccount
        : null;
  const insights = useAutoQueueInsights(insightsAccountId);

  useEffect(() => {
    if (accountsLoading || accountsError) return;
    if (slotFilterAccount !== 'ALL' && !accounts.some((acc) => acc.id === slotFilterAccount)) {
      setSlotFilterAccount('ALL');
      emitUrlPatch({ account: null }, { replace: true });
    }
    if (!selectedAccountId || !accounts.some((acc) => acc.id === selectedAccountId)) {
      const fallbackId = accounts[0]?.id ?? '';
      if (fallbackId !== selectedAccountId) {
        setSelectedAccountId(fallbackId);
      }
    }
  }, [accounts, accountsError, accountsLoading, emitUrlPatch, selectedAccountId, slotFilterAccount]);

  const slots = slotsQuery.data ?? EMPTY_SLOTS;
  const topics = topicsQuery.data ?? EMPTY_TOPICS;
  const stockTopics = stockTopicsQuery.data ?? EMPTY_TOPICS;

  const activeSchedule = useMemo(
    () => schedules.find((s) => s.instagramAccountId === selectedAccountId) ?? null,
    [schedules, selectedAccountId],
  );

  const hydrateFromSnapshot = useCallback((snapshot: ScheduleDraftSnapshot) => {
    setBaselineSnapshot(snapshot);
    setEnabled(snapshot.enabled);
    setBrandKitId(snapshot.brandKitId);
    setAutoCrossPostToThreads(Boolean(snapshot.autoCrossPostToThreads));
    setThreadsAccountId(snapshot.threadsAccountId ?? '');
    setTimezone(snapshot.timezone);
    setSlotTimesText(snapshot.slotTimesText);
    setGenerateAtTime(snapshot.generateAtTime);
    setRotation(toRotationEditorEntries(snapshot.rotation));
  }, []);

  const currentDraft = useMemo<ScheduleDraftSnapshot>(
    () => ({
      enabled,
      brandKitId,
      autoCrossPostToThreads,
      threadsAccountId,
      timezone,
      slotTimesText,
      generateAtTime,
      rotation: stripRotationEditorIds(rotation),
    }),
    [
      enabled,
      brandKitId,
      autoCrossPostToThreads,
      threadsAccountId,
      timezone,
      slotTimesText,
      generateAtTime,
      rotation,
    ],
  );

  const schedDirty =
    Boolean(selectedAccountId) && isScheduleDraftDirty(currentDraft, baselineSnapshot);

  // Only hydrate draft/baseline on account switch or initial schedule load when clean
  useEffect(() => {
    if (!selectedAccountId) return;
    const scheduleId = activeSchedule?.id ?? null;
    if (hydratedAccountRef.current !== selectedAccountId) {
      hydratedAccountRef.current = selectedAccountId;
      hydratedScheduleIdRef.current = scheduleId;
      hydrateFromSnapshot(createBaselineSnapshot(activeSchedule));
      return;
    }
    if (scheduleId && hydratedScheduleIdRef.current === null && !schedDirty) {
      hydratedScheduleIdRef.current = scheduleId;
      hydrateFromSnapshot(createBaselineSnapshot(activeSchedule));
    }
  }, [activeSchedule, hydrateFromSnapshot, schedDirty, selectedAccountId]);

  const compatibleBrandKits = useMemo(
    () =>
      brandKits.kits.filter(
        (kit) =>
          kit.id !== DEFAULT_BRAND_KIT_ID &&
          (!kit.instagramAccountId || kit.instagramAccountId === selectedAccountId),
      ),
    [brandKits.kits, selectedAccountId],
  );

  const accountById = useMemo(() => {
    const map = new Map<string, (typeof accounts)[number]>();
    for (const acc of accounts) map.set(acc.id, acc);
    return map;
  }, [accounts]);

  const scheduleByAccountId = useMemo(() => {
    const map = new Map<string, (typeof schedules)[number]>();
    for (const sched of schedules) map.set(sched.instagramAccountId, sched);
    return map;
  }, [schedules]);

  const brandKitNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const kit of brandKits.kits) map.set(kit.id, kit.name);
    return map;
  }, [brandKits.kits]);

  const applyExternalUrlState = useCallback(
    (normalized: AutoQueueUrlState) => {
      if (normalized.tab !== subTab) {
        setSubTab(normalized.tab);
        setMobileSheetOpen(false);
      }
      if (normalized.layout !== inboxLayout) {
        setInboxLayout(normalized.layout);
        setMobileSheetOpen(false);
      }
      if (normalized.account !== slotFilterAccount) {
        setSlotFilterAccount(normalized.account);
      }
      if (normalized.slot !== selectedSlotId) {
        setSelectedSlotId(normalized.slot);
        setSlideIdx(0);
        setConfirmSkipSlotId(null);
      }
      if (normalized.tab !== 'inbox') {
        setGridDrawerOpen(false);
      } else if (normalized.layout === 'grid' && normalized.slot) {
        setGridDrawerOpen(true);
      } else if (!normalized.slot) {
        setGridDrawerOpen(false);
      }

      if (normalized.from && normalized.to && normalized.from <= normalized.to) {
        setDateWindow((prev) =>
          prev.from === normalized.from && prev.to === normalized.to
            ? prev
            : {
                from: normalized.from!,
                to: normalized.to!,
                span: deriveWindowSpan(normalized.from!, normalized.to!),
              },
        );
      } else if (!normalized.from && !normalized.to) {
        const def = createDefaultDateWindow(todayYmd, '10d');
        setDateWindow((prev) =>
          prev.from === def.from && prev.to === def.to && prev.span === def.span ? prev : def,
        );
      }
    },
    [inboxLayout, selectedSlotId, slotFilterAccount, subTab, todayYmd],
  );

  // External URL changes (browser Back/Forward) without stomping dirty schedule edits
  useEffect(() => {
    if (!options.urlState) return;
    const normalized = normalizeUrlState(options.urlState);
    const key = serializeUrlState(normalized);
    if (key === lastHandledUrlKeyRef.current) return;

    if (subTab === 'schedule' && schedDirty && normalized.tab !== 'schedule') {
      if (
        pendingUrlStateRef.current &&
        serializeUrlState(pendingUrlStateRef.current) === key
      ) {
        return;
      }
      pendingUrlStateRef.current = normalized;
      setPendingNav({ type: 'tab', value: normalized.tab });
      return;
    }

    pendingUrlStateRef.current = null;
    lastHandledUrlKeyRef.current = key;
    currentUrlStateRef.current = normalized;
    setPendingNav(null);
    applyExternalUrlState(normalized);
  }, [applyExternalUrlState, options.urlState, schedDirty, subTab]);

  const visibleAccounts = useMemo(
    () =>
      slotFilterAccount === 'ALL'
        ? accounts
        : accounts.filter((acc) => acc.id === slotFilterAccount),
    [accounts, slotFilterAccount],
  );

  // Story 3 inbox filters
  const isInboxFiltered = useMemo(() => hasActiveInboxFilters(inboxFilters), [inboxFilters]);
  const inboxStatusCounts = useMemo(() => computeInboxStatusCounts(slots), [slots]);
  const filteredSlots = useMemo(
    () => filterInboxSlots(slots, inboxFilters, accountById),
    [accountById, inboxFilters, slots],
  );
  const availableDeckFormats = useMemo(() => {
    const set = new Set<string>(ALL_AUTO_QUEUE_DECK_FORMATS);
    for (const s of slots) {
      if (s.deckFormat) set.add(s.deckFormat);
    }
    return Array.from(set);
  }, [slots]);

  const clearInboxFilters = useCallback(() => {
    setInboxFilters(DEFAULT_INBOX_FILTERS);
  }, []);

  const visibleSchedulesForCorner = useMemo(() => {
    if (slotFilterAccount !== 'ALL') {
      const sched = scheduleByAccountId.get(slotFilterAccount);
      return sched ? [sched] : [];
    }
    return schedules;
  }, [scheduleByAccountId, schedules, slotFilterAccount]);

  const broadcastCornerLabel = useMemo(
    () => formatBroadcastGridCornerLabel(visibleSchedulesForCorner),
    [visibleSchedulesForCorner],
  );

  const broadcastRows = useMemo(
    () =>
      buildBroadcastMatrixRows(
        filteredSlots,
        isInboxFiltered ? [] : schedules,
        visibleAccounts.map((acc) => acc.id),
        activeQueryTimeZone,
      ),
    [activeQueryTimeZone, filteredSlots, isInboxFiltered, schedules, visibleAccounts],
  );

  // Derived metrics & stock
  const stockCounts = useMemo(
    () => computePendingStockCounts(stockTopics, slotFilterAccount),
    [stockTopics, slotFilterAccount],
  );

  const lowFormats = useMemo(
    () => stockCounts.filter((item) => item.deckFormat !== 'REPO_CARD_LEGACY' && item.count === 0),
    [stockCounts],
  );

  const firstLowFormat = lowFormats[0]?.deckFormat ?? null;
  const awaitingCount = useMemo(
    () => slots.filter((s) => s.job?.status === 'COMPLETED').length,
    [slots],
  );
  const overdueCount = useMemo(
    () => slots.filter((s) => isOverdueAwaitingSlot(s)).length,
    [slots],
  );
  const scheduledApprovedCount = useMemo(
    () => slots.filter((s) => s.job?.status === 'APPROVED').length,
    [slots],
  );
  const blockedCount = useMemo(
    () => slots.filter((s) => isErrorAutoQueueSlot(s)).length,
    [slots],
  );
  const inFlightCount = useMemo(
    () => slots.filter((s) => isInFlightAutoQueueSlot(s)).length,
    [slots],
  );
  const enabledSchedulesCount = useMemo(
    () => schedules.filter((s) => s.enabled).length,
    [schedules],
  );

  // Selected slot sync (prefers filtered list when filters are active)
  const selectedSlot = useMemo<AutoQueueSlot | null>(() => {
    const pool = filteredSlots;
    if (pool.length === 0) return null;
    if (selectedSlotId) {
      const found = pool.find((s) => s.id === selectedSlotId);
      if (found) return found;
    }
    return pool[0];
  }, [filteredSlots, selectedSlotId]);

  useEffect(() => {
    if (selectedSlot && selectedSlot.id !== selectedSlotId) {
      setSelectedSlotId(selectedSlot.id);
      setSlideIdx(0);
    } else if (!selectedSlot && selectedSlotId !== null && !slotsQuery.isLoading) {
      setSelectedSlotId(null);
      setSlideIdx(0);
    }
  }, [selectedSlot, selectedSlotId, slotsQuery.isLoading]);

  // Day-grouped slots in active schedule timezone
  const slotsByDay = useMemo(() => {
    const groups: Array<{ label: string; items: AutoQueueSlot[] }> = [];
    const indexByLabel = new Map<string, number>();
    for (const slot of filteredSlots) {
      const label = formatDayGroupLabel(slot.scheduledAt, activeQueryTimeZone);
      const existingIdx = indexByLabel.get(label);
      if (existingIdx !== undefined) {
        groups[existingIdx].items.push(slot);
      } else {
        indexByLabel.set(label, groups.length);
        groups.push({ label, items: [slot] });
      }
    }
    return groups;
  }, [activeQueryTimeZone, filteredSlots]);

  const invalidateAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SCHEDULES_KEY });
    void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_KEY });
    void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_TOPICS_KEY });
    void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_STOCK_TOPICS_KEY });
  }, [queryClient]);

  const clearFeedback = useCallback(() => {
    setFeedbackError(null);
    setFeedbackErrorCode(null);
    setFeedbackQuotaMeta([]);
    setQuotaBannerActive(false);
    setFeedbackNotice(null);
  }, []);

  const dismissError = useCallback(() => {
    setFeedbackError(null);
    setFeedbackErrorCode(null);
    setFeedbackQuotaMeta([]);
    setQuotaBannerActive(false);
  }, []);

  const dismissNotice = useCallback(() => {
    setFeedbackNotice(null);
  }, []);

  const reportError = useCallback((err: unknown, fallback: string) => {
    setFeedbackNotice(null);
    if (err instanceof InstaApiError) {
      setFeedbackError(err.message);
      setFeedbackErrorCode(err.errorCode ?? null);
      if (err.quotaDetails) {
        const parts: string[] = [];
        if (err.quotaDetails.model) parts.push(`MODEL: ${err.quotaDetails.model}`);
        if (err.quotaDetails.limit !== undefined) parts.push(`LIMIT: ${err.quotaDetails.limit}`);
        if (err.quotaDetails.retryAfterSeconds !== undefined && err.quotaDetails.retryAfterSeconds > 0) {
          setRetryCountdownSeconds(Math.ceil(err.quotaDetails.retryAfterSeconds));
          setQuotaBannerActive(true);
        } else if (err.quotaDetails.retryIn) {
          parts.push(`RETRY IN: ${err.quotaDetails.retryIn}`);
          setQuotaBannerActive(true);
        } else if (err.status === 429 || err.errorCode === 'AI_QUOTA_EXCEEDED') {
          setQuotaBannerActive(true);
        }
        setFeedbackQuotaMeta(parts);
      } else {
        setFeedbackQuotaMeta([]);
        setQuotaBannerActive(err.status === 429 || err.errorCode === 'AI_QUOTA_EXCEEDED');
      }
      return;
    }
    setFeedbackErrorCode(null);
    setFeedbackQuotaMeta([]);
    setQuotaBannerActive(false);
    setFeedbackError(err instanceof Error ? err.message : fallback);
  }, []);

  const runSlotAction = useCallback(
    async (
      slot: AutoQueueSlot,
      label: string,
      fn: () => Promise<unknown>,
      okMsg: string,
    ): Promise<boolean> => {
      clearFeedback();
      setBusySlotIds((prev) => ({ ...prev, [slot.id]: label }));
      try {
        await fn();
        setFeedbackNotice(okMsg);
        invalidateAll();
        return true;
      } catch (err) {
        reportError(err, `Failed to ${label.toLowerCase()} slot.`);
        return false;
      } finally {
        setBusySlotIds((prev) => {
          const next = { ...prev };
          delete next[slot.id];
          return next;
        });
      }
    },
    [clearFeedback, invalidateAll, reportError],
  );

  const handleChangeSlotFilterAccount = useCallback(
    (nextAccount: string) => {
      setSlotFilterAccount(nextAccount);
      emitUrlPatch({ account: nextAccount === 'ALL' ? null : nextAccount });
    },
    [emitUrlPatch],
  );

  const handleShiftDateWindow = useCallback(
    (direction: -1 | 1) => {
      setDateWindow((prev) => {
        const next = shiftDateWindow(prev, direction);
        emitUrlPatch({ from: next.from, to: next.to });
        return next;
      });
    },
    [emitUrlPatch],
  );

  const handleResetDateWindowToday = useCallback(() => {
    setDateWindow((prev) => {
      const next = createDefaultDateWindow(todayYmd, prev.span);
      emitUrlPatch(
        prev.span === '10d' ? { from: null, to: null } : { from: next.from, to: next.to },
      );
      return next;
    });
  }, [emitUrlPatch, todayYmd]);

  const handleChangeDateWindowSpan = useCallback(
    (span: AutoQueueWindowSpan) => {
      const next = createDefaultDateWindow(todayYmd, span);
      setDateWindow(next);
      emitUrlPatch(
        span === '10d' ? { from: null, to: null } : { from: next.from, to: next.to },
      );
    },
    [emitUrlPatch, todayYmd],
  );

  const handleApproveSlot = useCallback(
    (slot: AutoQueueSlot) => {
      if (!slot.job) return;
      const overdue = isOverdueAwaitingSlot(slot);
      const slotTz = resolveSlotTimezone(slot, scheduleByAccountId, activeQueryTimeZone);
      const tzLabel = getTimeZoneShortLabel(slotTz, slot.scheduledAt);
      const jobId = slot.job.jobId;
      void runSlotAction(
        slot,
        'Approving',
        () => approveCarouselJob(jobId, null),
        overdue
          ? 'Approved — overdue slot will publish immediately on next tick.'
          : `Approved — queued to publish at scheduled ${tzLabel} time.`,
      );
    },
    [activeQueryTimeZone, runSlotAction, scheduleByAccountId],
  );

  const closeMobileSheet = useCallback(() => {
    setMobileSheetOpen(false);
    emitUrlPatch({ slot: null }, { replace: true });
  }, [emitUrlPatch]);

  const closeGridDrawer = useCallback(() => {
    setGridDrawerOpen(false);
    emitUrlPatch({ slot: null }, { replace: true });
  }, [emitUrlPatch]);

  const setInboxLayoutSafely = useCallback(
    (next: AutoQueueInboxLayout) => {
      setInboxLayout(next);
      setMobileSheetOpen(false);
      setGridDrawerOpen(false);
      emitUrlPatch({ layout: next === 'desk' ? null : next, slot: null });
      try {
        window.localStorage.setItem(AUTO_QUEUE_LAYOUT_STORAGE_KEY, next);
      } catch {
        // Ignore storage quota / privacy mode errors
      }
    },
    [emitUrlPatch],
  );

  const selectDeskSlot = useCallback(
    (slotId: string) => {
      setSelectedSlotId(slotId);
      setSlideIdx(0);
      setConfirmSkipSlotId(null);
      emitUrlPatch({ slot: slotId });
      if (isMobileViewport) setMobileSheetOpen(true);
    },
    [emitUrlPatch, isMobileViewport],
  );

  const openGridSlotDrawer = useCallback(
    (slotId: string) => {
      setSelectedSlotId(slotId);
      setSlideIdx(0);
      setConfirmSkipSlotId(null);
      setGridDrawerOpen(true);
      emitUrlPatch({ slot: slotId });
    },
    [emitUrlPatch],
  );

  // Keyboard triage: J/K or ArrowDown/ArrowUp (slot), ArrowLeft/ArrowRight (slide), A (approve).
  // Escape dismissal & focus trapping live in useDialogFocus inside ReviewDesk/BroadcastGrid.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable ||
        target?.closest('[role="dialog"]') ||
        target?.closest('[role="tablist"]')
      ) {
        return;
      }
      if (subTab !== 'inbox' || filteredSlots.length === 0) return;
      if (inboxLayout === 'grid' && !gridDrawerOpen) return;

      const idx = selectedSlot
        ? Math.max(0, filteredSlots.findIndex((s) => s.id === selectedSlot.id))
        : 0;
      const cur = filteredSlots[idx];

      if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = filteredSlots[Math.min(filteredSlots.length - 1, idx + 1)];
        setSelectedSlotId(next.id);
        setSlideIdx(0);
        setConfirmSkipSlotId(null);
      } else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = filteredSlots[Math.max(0, idx - 1)];
        setSelectedSlotId(prev.id);
        setSlideIdx(0);
        setConfirmSkipSlotId(null);
      } else if (e.key === 'ArrowRight' && cur?.job?.imageUrls?.length) {
        setSlideIdx((prev) => Math.min((cur.job?.imageUrls.length ?? 1) - 1, prev + 1));
      } else if (e.key === 'ArrowLeft' && cur?.job?.imageUrls?.length) {
        setSlideIdx((prev) => Math.max(0, prev - 1));
      } else if (
        (e.key === 'a' || e.key === 'A') &&
        cur?.job?.status === 'COMPLETED' &&
        !isErrorAutoQueueSlot(cur) &&
        !busySlotIds[cur.id]
      ) {
        e.preventDefault();
        handleApproveSlot(cur);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busySlotIds, filteredSlots, gridDrawerOpen, handleApproveSlot, inboxLayout, selectedSlot, subTab]);

  // Navigation guards for unsaved schedule edits
  const requestSubTab = useCallback(
    (nextTab: AutoQueueSubTab): boolean => {
      if (subTab === 'schedule' && schedDirty && nextTab !== 'schedule') {
        pendingUrlStateRef.current = null;
        setPendingNav({ type: 'tab', value: nextTab });
        return false;
      }
      pendingUrlStateRef.current = null;
      setPendingNav(null);
      setSubTab(nextTab);
      setMobileSheetOpen(false);
      setGridDrawerOpen(false);
      emitUrlPatch({ tab: nextTab === 'inbox' ? null : nextTab });
      return true;
    },
    [emitUrlPatch, schedDirty, subTab],
  );

  const requestSelectAccount = useCallback(
    (accountId: string) => {
      if (schedDirty && accountId !== selectedAccountId) {
        pendingUrlStateRef.current = null;
        setPendingNav({ type: 'acct', value: accountId });
        return;
      }
      pendingUrlStateRef.current = null;
      setPendingNav(null);
      setSelectedAccountId(accountId);
    },
    [schedDirty, selectedAccountId],
  );

  const requestOpenAccountSchedule = useCallback(
    (accountId: string) => {
      if (schedDirty && accountId !== selectedAccountId) {
        pendingUrlStateRef.current = null;
        setPendingNav({ type: 'schedule-acct', value: accountId });
        return;
      }
      pendingUrlStateRef.current = null;
      setPendingNav(null);
      setSelectedAccountId(accountId);
      setSubTab('schedule');
      setMobileSheetOpen(false);
      setGridDrawerOpen(false);
      emitUrlPatch({ tab: 'schedule', slot: null });
    },
    [emitUrlPatch, schedDirty, selectedAccountId],
  );

  const discardAndProceed = useCallback(() => {
    const nav = pendingNav;
    const pendingUrl = pendingUrlStateRef.current;
    pendingUrlStateRef.current = null;
    setPendingNav(null);
    hydrateFromSnapshot(baselineSnapshot);
    if (pendingUrl) {
      lastHandledUrlKeyRef.current = serializeUrlState(pendingUrl);
      currentUrlStateRef.current = pendingUrl;
      applyExternalUrlState(pendingUrl);
      return;
    }
    if (nav?.type === 'tab') {
      setSubTab(nav.value);
      setMobileSheetOpen(false);
      setGridDrawerOpen(false);
      emitUrlPatch({ tab: nav.value === 'inbox' ? null : nav.value });
    } else if (nav?.type === 'acct') {
      setSelectedAccountId(nav.value);
    } else if (nav?.type === 'schedule-acct') {
      setSelectedAccountId(nav.value);
      setSubTab('schedule');
      setMobileSheetOpen(false);
      setGridDrawerOpen(false);
      emitUrlPatch({ tab: 'schedule', slot: null });
    }
  }, [applyExternalUrlState, baselineSnapshot, emitUrlPatch, hydrateFromSnapshot, pendingNav]);

  const cancelPendingNav = useCallback(() => {
    const hadPendingUrl = pendingUrlStateRef.current !== null;
    pendingUrlStateRef.current = null;
    setPendingNav(null);
    if (hadPendingUrl) {
      const restore = currentUrlStateRef.current;
      emitUrlPatch(
        {
          tab: restore.tab === 'inbox' ? null : restore.tab,
          layout: restore.layout === 'desk' ? null : restore.layout,
          account: restore.account === 'ALL' ? null : restore.account,
          slot: restore.slot,
          from: restore.from,
          to: restore.to,
        },
        { replace: true },
      );
    } else if (subTab === 'schedule' && currentUrlStateRef.current.tab !== 'schedule') {
      emitUrlPatch({ tab: 'schedule' }, { replace: true });
    }
  }, [emitUrlPatch, subTab]);

  const jumpToBacklog = useCallback(
    (format: DeckFormat | '') => {
      setTopicStatusFilter('PENDING');
      setTopicFormatFilter(format);
      if (format) setNewTopicFormat(format);
      requestSubTab('backlog');
    },
    [requestSubTab],
  );

  const handleSaveSchedule = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      clearFeedback();
      if (!selectedAccountId) {
        setFeedbackError('Connect and select an Instagram account first.');
        return;
      }
      const parsedSlots = parseSlotTimesInput(slotTimesText);
      if (parsedSlots.length === 0 || parsedSlots.some((t) => !isValidSlotTime(t))) {
        setFeedbackError('Slot times must use 24-hour HH:mm format (for example: 09:00, 18:00).');
        return;
      }
      if (!isValidSlotTime(generateAtTime)) {
        setFeedbackError(
          'Night-before generate time must use 24-hour HH:mm format (for example: 20:00).',
        );
        return;
      }
      const resolvedTimezone = timezone.trim() || DEFAULT_AUTO_QUEUE_TIMEZONE;
      if (!isValidTimeZone(resolvedTimezone)) {
        setFeedbackError(
          `Invalid timezone "${resolvedTimezone}". Enter a valid IANA timezone (for example: Asia/Kolkata or America/New_York).`,
        );
        return;
      }
      const cleanRotation = stripRotationEditorIds(rotation);
      const rotationErr = validateRotationEntries(cleanRotation);
      if (rotationErr) {
        setFeedbackError(rotationErr);
        return;
      }

      setIsSavingSchedule(true);
      try {
        const saved = await upsertAutoQueueSchedule(selectedAccountId, {
          brandKitId: brandKitId.trim() || null,
          enabled,
          autoCrossPostToThreads,
          threadsAccountId: autoCrossPostToThreads ? threadsAccountId.trim() || null : null,
          timezone: resolvedTimezone,
          slotTimes: parsedSlots,
          generateAtTime: generateAtTime.trim(),
          rotation: cleanRotation,
        });
        queryClient.setQueryData<AutoQueueSchedule[]>(AUTO_QUEUE_SCHEDULES_KEY, (prev) => {
          const list = prev ?? [];
          const exists = list.some((s) => s.instagramAccountId === saved.instagramAccountId);
          return exists
            ? list.map((s) => (s.instagramAccountId === saved.instagramAccountId ? saved : s))
            : [...list, saved];
        });
        hydratedScheduleIdRef.current = saved.id;
        setBaselineSnapshot(createBaselineSnapshot(saved));
        setSlotTimesText(saved.slotTimes.join(', '));
        setGenerateAtTime(saved.generateAtTime);
        setTimezone(saved.timezone);
        setBrandKitId(saved.brandKitId ?? '');
        setAutoCrossPostToThreads(Boolean(saved.autoCrossPostToThreads));
        setThreadsAccountId(saved.threadsAccountId ?? '');
        setEnabled(saved.enabled);
        setFeedbackNotice('Saved Planner schedule.');
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_SLOTS_KEY });
      } catch (err) {
        reportError(err, 'Failed to save schedule.');
      } finally {
        setIsSavingSchedule(false);
      }
    },
    [
      autoCrossPostToThreads,
      brandKitId,
      clearFeedback,
      enabled,
      generateAtTime,
      queryClient,
      reportError,
      rotation,
      selectedAccountId,
      slotTimesText,
      threadsAccountId,
      timezone,
    ],
  );

  // Dirty-safe enabled toggle: updates only the baseline enabled boolean and cache entry
  const handleQuickToggleEnabled = useCallback(
    async (next: boolean) => {
      const previousEnabled = enabled;
      setEnabled(next);
      if (!activeSchedule) return;
      clearFeedback();

      const accountId = activeSchedule.instagramAccountId;
      setBaselineSnapshot((prev) => applyBaselineEnabledToggle(prev, next));
      queryClient.setQueryData<AutoQueueSchedule[]>(AUTO_QUEUE_SCHEDULES_KEY, (prev) =>
        prev ? applyEnabledToggleToScheduleList(prev, accountId, next) : prev,
      );

      try {
        const updated = await toggleAutoQueueSchedule(accountId, next);
        queryClient.setQueryData<AutoQueueSchedule[]>(AUTO_QUEUE_SCHEDULES_KEY, (prev) =>
          prev
            ? prev.map((s) => (s.instagramAccountId === accountId ? { ...s, ...updated } : s))
            : [updated],
        );
        if (hydratedAccountRef.current === accountId) {
          setBaselineSnapshot((prev) => applyBaselineEnabledToggle(prev, updated.enabled));
          setEnabled(updated.enabled);
        }
        setFeedbackNotice(updated.enabled ? 'Schedule enabled.' : 'Schedule paused.');
      } catch (err) {
        if (hydratedAccountRef.current === accountId) {
          setEnabled(previousEnabled);
          setBaselineSnapshot((prev) => applyBaselineEnabledToggle(prev, previousEnabled));
        }
        queryClient.setQueryData<AutoQueueSchedule[]>(AUTO_QUEUE_SCHEDULES_KEY, (prev) =>
          prev ? applyEnabledToggleToScheduleList(prev, accountId, previousEnabled) : prev,
        );
        reportError(err, 'Failed to toggle schedule.');
      }
    },
    [activeSchedule, clearFeedback, enabled, queryClient, reportError],
  );

  const handleTriggerTomorrow = useCallback(async () => {
    const targetAccountId =
      slotFilterAccount !== 'ALL' ? slotFilterAccount : selectedAccountId || accounts[0]?.id || '';
    if (!targetAccountId) {
      setFeedbackError('Connect an Instagram account and save a schedule first.');
      return;
    }
    clearFeedback();
    setIsTriggering(true);
    try {
      const generated = await triggerAutoQueueSchedule(targetAccountId);
      setFeedbackNotice(
        `Triggered ${generated.length} slot(s) for tomorrow (idempotent — existing slots preserved).`,
      );
      invalidateAll();
    } catch (err) {
      reportError(err, 'Failed to trigger schedule.');
    } finally {
      setIsTriggering(false);
    }
  }, [accounts, clearFeedback, invalidateAll, reportError, selectedAccountId, slotFilterAccount]);

  const handleRunAllTomorrow = useCallback(async () => {
    const targets = schedules.filter(
      (s) => slotFilterAccount === 'ALL' || s.instagramAccountId === slotFilterAccount,
    );
    if (targets.length === 0) {
      setFeedbackError('Save at least one account schedule first.');
      return;
    }
    clearFeedback();
    setIsTriggering(true);
    let totalSlots = 0;
    const failedHandles: string[] = [];
    let lastError: unknown = null;
    try {
      for (const sched of targets) {
        try {
          const generated = await triggerAutoQueueSchedule(sched.instagramAccountId);
          totalSlots += generated.length;
        } catch (err) {
          lastError = err;
          failedHandles.push(
            accountById.get(sched.instagramAccountId)?.handle ||
              sched.instagramAccountId.slice(0, 8),
          );
        }
      }
      if (failedHandles.length > 0 && lastError) {
        reportError(
          lastError,
          `Triggered ${totalSlots} slot(s), but failed for: ${failedHandles.join(', ')}.`,
        );
      } else {
        setFeedbackNotice(
          `Triggered ${totalSlots} slot(s) across ${targets.length} account(s) for tomorrow (idempotent).`,
        );
      }
      invalidateAll();
    } finally {
      setIsTriggering(false);
    }
  }, [accountById, clearFeedback, invalidateAll, reportError, schedules, slotFilterAccount]);

  const handleTriggerAccountForDate = useCallback(
    async (accountId: string, dateKey: string, cellKey: string) => {
      clearFeedback();
      setBusyTriggerCells((prev) => ({ ...prev, [cellKey]: true }));
      try {
        const generated = await triggerAutoQueueSchedule(accountId, dateKey);
        const handle = accountById.get(accountId)?.handle || accountId.slice(0, 8);
        setFeedbackNotice(
          `Triggered ${generated.length} slot(s) for ${handle} on ${dateKey} (idempotent).`,
        );
        invalidateAll();
      } catch (err) {
        reportError(err, `Failed to trigger slots for ${dateKey}.`);
      } finally {
        setBusyTriggerCells((prev) => {
          const next = { ...prev };
          delete next[cellKey];
          return next;
        });
      }
    },
    [accountById, clearFeedback, invalidateAll, reportError],
  );

  const handleAddTopics = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      clearFeedback();
      const lines = parseBulkTopicLines(bulkTopicsText);
      if (lines.length === 0) {
        setFeedbackError('Paste at least 1 topic brief (one per line).');
        return;
      }
      const scopedAccountId = newTopicAccountScope === 'SHARED' ? null : newTopicAccountScope;
      setIsAddingTopics(true);
      try {
        const created = await createAutoQueueTopics({
          items: lines.map((topic) => ({ topic })),
          instagramAccountId: scopedAccountId,
          pillar: newTopicPillar.trim() || 'Go Bites',
          tone: newTopicTone,
          deckFormat: newTopicFormat,
          slideCount: newTopicFormat === 'REPO_CARD_LEGACY' ? 5 : newTopicSlideCount,
        });
        setBulkTopicsText('');
        setFeedbackNotice(`Added ${created.length} unique topic(s) to backlog.`);
        invalidateAll();
      } catch (err) {
        reportError(err, 'Failed to add topics.');
      } finally {
        setIsAddingTopics(false);
      }
    },
    [
      bulkTopicsText,
      clearFeedback,
      invalidateAll,
      newTopicAccountScope,
      newTopicFormat,
      newTopicPillar,
      newTopicSlideCount,
      newTopicTone,
      reportError,
    ],
  );

  const runInventPreview = useCallback(
    async (ctx: InventModalContext) => {
      const requestId = inventRequestIdRef.current + 1;
      inventRequestIdRef.current = requestId;
      setInventModalContext(ctx);
      setInventModalOpen(true);
      setInventModalError(null);

      if (retryCountdownSeconds > 0) {
        setInventModalError('Gemini quota reached. Wait for the countdown to finish before retrying.');
        setIsInventingTopics(false);
        return;
      }

      clearFeedback();
      setIsInventingTopics(true);
      try {
        const items = await inventAutoQueueTopics({
          deckFormat: ctx.deckFormat,
          pillar: ctx.pillar,
          tone: ctx.tone,
          count: ctx.count,
          slideCount: ctx.slideCount,
          instagramAccountId: ctx.instagramAccountId,
          persist: false,
        });
        if (requestId !== inventRequestIdRef.current) return;
        setInventModalItems(items);
      } catch (err) {
        if (requestId !== inventRequestIdRef.current) return;
        reportError(err, 'Failed to invent topics with Gemini.');
        setInventModalError(
          err instanceof Error ? err.message : 'Failed to invent topics with Gemini.',
        );
      } finally {
        if (requestId === inventRequestIdRef.current) {
          setIsInventingTopics(false);
        }
      }
    },
    [clearFeedback, reportError, retryCountdownSeconds],
  );

  const handleInventTopics = useCallback(
    async (deckFormat: DeckFormat = newTopicFormat, count: number = inventCount) => {
      const scopedAccountId =
        newTopicAccountScope === 'SHARED'
          ? slotFilterAccount === 'ALL'
            ? null
            : slotFilterAccount
          : newTopicAccountScope;
      const safeCount = Math.min(10, Math.max(1, count));
      const ctx: InventModalContext = {
        deckFormat,
        pillar:
          newTopicPillar.trim() ||
          (deckFormat === 'DIAGRAM_EXPLAINER' ? 'System Design' : 'Go Bites'),
        tone: newTopicTone,
        count: safeCount,
        slideCount: deckFormat === 'REPO_CARD_LEGACY' ? 5 : newTopicSlideCount,
        instagramAccountId: scopedAccountId,
      };
      setInventModalItems([]);
      await runInventPreview(ctx);
    },
    [
      inventCount,
      newTopicAccountScope,
      newTopicFormat,
      newTopicPillar,
      newTopicSlideCount,
      newTopicTone,
      runInventPreview,
      slotFilterAccount,
    ],
  );

  const handleRegenerateInventedTopics = useCallback(async () => {
    if (!inventModalContext) return;
    await runInventPreview(inventModalContext);
  }, [inventModalContext, runInventPreview]);

  const handleCloseInventModal = useCallback(() => {
    if (isSavingInventedTopics) return;
    inventRequestIdRef.current += 1;
    setIsInventingTopics(false);
    setInventModalOpen(false);
    setInventModalItems([]);
    setInventModalError(null);
  }, [isSavingInventedTopics]);

  const handleSaveSelectedInventedTopics = useCallback(
    async (selectedItems: InventedTopicItem[]) => {
      if (selectedItems.length === 0) return;
      clearFeedback();
      setInventModalError(null);
      setIsSavingInventedTopics(true);
      try {
        const created = await createAutoQueueTopics({
          items: selectedItems.map((item) => ({
            topic: item.topic.trim(),
            pillar: item.pillar || inventModalContext?.pillar || 'Go Bites',
            tone: item.tone || inventModalContext?.tone || 'educational',
            deckFormat: item.deckFormat,
            slideCount: item.deckFormat === 'REPO_CARD_LEGACY' ? 5 : item.slideCount,
            instagramAccountId: inventModalContext?.instagramAccountId ?? null,
          })),
          instagramAccountId: inventModalContext?.instagramAccountId ?? null,
          pillar: inventModalContext?.pillar ?? newTopicPillar,
          tone: inventModalContext?.tone ?? newTopicTone,
          deckFormat: inventModalContext?.deckFormat ?? newTopicFormat,
          slideCount: inventModalContext?.slideCount ?? newTopicSlideCount,
        });
        setInventModalOpen(false);
        setInventModalItems([]);
        setInventModalError(null);
        setFeedbackNotice(`Saved ${created.length} selected Gemini topic(s) to backlog.`);
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_TOPICS_KEY });
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_STOCK_TOPICS_KEY });
      } catch (err) {
        reportError(err, 'Failed to save selected topics.');
        setInventModalError(
          err instanceof Error ? err.message : 'Failed to save selected topics.',
        );
      } finally {
        setIsSavingInventedTopics(false);
      }
    },
    [
      clearFeedback,
      inventModalContext,
      newTopicFormat,
      newTopicPillar,
      newTopicSlideCount,
      newTopicTone,
      queryClient,
      reportError,
    ],
  );

  const handleUpdateTopic = useCallback(
    async (topicId: string, patch: PatchAutoQueueTopicPayload) => {
      clearFeedback();
      try {
        await patchAutoQueueTopic(topicId, patch);
        setFeedbackNotice('Topic updated.');
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_TOPICS_KEY });
        void queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_STOCK_TOPICS_KEY });
      } catch (err) {
        reportError(err, 'Failed to update topic.');
        throw err;
      }
    },
    [clearFeedback, queryClient, reportError],
  );

  const handleReorderTopic = useCallback(
    async (topicId: string, direction: -1 | 1) => {
      const pendingTopics = topics.filter((item) => item.status === 'PENDING');
      const idx = pendingTopics.findIndex((item) => item.id === topicId);
      if (idx < 0) return;
      const patches = computeTopicOrderSwapPatches(pendingTopics, idx, direction);
      if (!patches || patches.length === 0) return;
      clearFeedback();
      try {
        for (const patch of patches) {
          await patchAutoQueueTopic(patch.topicId, { sortOrder: patch.sortOrder });
        }
      } catch (err) {
        reportError(err, 'Failed to reorder topic.');
      } finally {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_TOPICS_KEY }),
          queryClient.invalidateQueries({ queryKey: AUTO_QUEUE_STOCK_TOPICS_KEY }),
        ]);
      }
    },
    [clearFeedback, queryClient, reportError, topics],
  );

  const handleApplyRecommendedPillarToRotation = useCallback(
    (pillar: string) => {
      const trimmed = pillar.trim();
      if (!trimmed || rotation.length === 0) return;
      const rawCursor = activeSchedule?.rotationCursor ?? 0;
      const targetIdx = rawCursor >= 0 && rawCursor < rotation.length ? rawCursor : 0;
      setRotation((prev) =>
        prev.map((item, i) => (i === targetIdx ? { ...item, pillar: trimmed } : item)),
      );
      setFeedbackNotice(`Applied Analytics pick "${trimmed}" to rotation step #${targetIdx + 1}.`);
    },
    [activeSchedule?.rotationCursor, rotation.length],
  );

  const handleRestoreTopic = useCallback(
    (topicId: string) => {
      void patchAutoQueueTopicStatus(topicId, 'PENDING')
        .then(invalidateAll)
        .catch((err) => reportError(err, 'Failed to restore topic.'));
    },
    [invalidateAll, reportError],
  );

  const handleDeleteTopic = useCallback(
    (topicId: string) => {
      setConfirmDeleteTopicId(null);
      void deleteAutoQueueTopic(topicId)
        .then(() => {
          setFeedbackNotice('Topic deleted.');
          invalidateAll();
        })
        .catch((err) => reportError(err, 'Failed to delete topic.'));
    },
    [invalidateAll, reportError],
  );

  const handleCopyCaption = useCallback(async (slot: AutoQueueSlot) => {
    const job = slot.job;
    if (!job) return;
    const text = buildCaptionText(job.caption ?? '', parseHashtagsInput(job.hashtags ?? ''));
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSlotId(slot.id);
      setFeedbackNotice('Copied caption + formatted #hashtags to clipboard.');
      window.setTimeout(() => {
        setCopiedSlotId((prev) => (prev === slot.id ? null : prev));
      }, 2000);
    } catch {
      setFeedbackError('Clipboard access denied — copy the caption manually.');
    }
  }, []);

  const addRotationStep = useCallback(() => {
    setRotation((prev) => [
      ...prev,
      {
        id: createRotationEntryId(),
        pillar: 'Go Bites',
        tone: 'educational',
        deckFormat: 'TUTORIAL',
        slideCount: 6,
      },
    ]);
  }, []);

  const updateRotation = useCallback((index: number, patch: Partial<Omit<RotationEditorEntry, 'id'>>) => {
    setRotation((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }, []);

  const moveRotation = useCallback((index: number, delta: number) => {
    setRotation((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }, []);

  const removeRotation = useCallback((index: number) => {
    setRotation((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }, []);

  const isQuotaBlocked = retryCountdownSeconds > 0;
  const triggerTargetAccountId =
    slotFilterAccount !== 'ALL' ? slotFilterAccount : selectedAccountId || accounts[0]?.id || '';
  const canTriggerSelectedAccount = Boolean(
    triggerTargetAccountId && scheduleByAccountId.has(triggerTargetAccountId),
  );
  const useMultiRunAll =
    inboxLayout === 'grid' && slotFilterAccount === 'ALL' && schedules.length > 1;
  const canRunToolbarTrigger = useMultiRunAll ? schedules.length > 0 : canTriggerSelectedAccount;

  return {
    // Context & env
    accounts,
    openAccountsModal,
    browserTimeZone,
    activeQueryTimeZone,
    scheduleZoneLabel,
    todayYmd,
    windowLabel,
    broadcastCornerLabel,
    accountById,
    scheduleByAccountId,
    brandKitNameById,
    compatibleBrandKits,
    visibleAccounts,

    // Queries & derived collections
    schedulesQuery,
    slotsQuery,
    topicsQuery,
    schedules,
    slots,
    filteredSlots,
    topics,
    broadcastRows,
    slotsByDay,
    stockCounts,
    lowFormats,
    firstLowFormat,
    activeSchedule,
    selectedSlot,
    recommendedPillar: insights.recommendedPillar,

    // Metrics
    awaitingCount,
    overdueCount,
    scheduledApprovedCount,
    blockedCount,
    inFlightCount,
    enabledSchedulesCount,

    // Navigation & layout
    subTab,
    inboxLayout,
    isMobileViewport,
    mobileSheetOpen,
    gridDrawerOpen,
    requestSubTab,
    setInboxLayoutSafely,
    requestSelectAccount,
    requestOpenAccountSchedule,
    pendingNav,
    discardAndProceed,
    cancelPendingNav,
    jumpToBacklog,
    selectDeskSlot,
    openGridSlotDrawer,
    closeGridDrawer,
    closeMobileSheet,

    // Filters, date window & selection
    selectedAccountId,
    slotFilterAccount,
    setSlotFilterAccount: handleChangeSlotFilterAccount,
    dateWindow,
    handleShiftDateWindow,
    handleResetDateWindowToday,
    handleChangeDateWindowSpan,
    inboxFilters,
    setInboxFilters,
    inboxStatusCounts,
    isInboxFiltered,
    availableDeckFormats,
    clearInboxFilters,
    selectedSlotId,
    slideIdx,
    setSlideIdx,
    topicStatusFilter,
    setTopicStatusFilter,
    topicFormatFilter,
    setTopicFormatFilter,

    // Schedule editor
    enabled,
    brandKitId,
    setBrandKitId,
    threadsAccounts,
    autoCrossPostToThreads,
    setAutoCrossPostToThreads,
    threadsAccountId,
    setThreadsAccountId,
    timezone,
    setTimezone,
    slotTimesText,
    setSlotTimesText,
    generateAtTime,
    setGenerateAtTime,
    rotation,
    schedDirty,
    isSavingSchedule,
    handleSaveSchedule,
    handleQuickToggleEnabled,
    addRotationStep,
    updateRotation,
    moveRotation,
    removeRotation,
    handleApplyRecommendedPillarToRotation,

    // Backlog, Gemini preview modal & Insights
    bulkTopicsText,
    setBulkTopicsText,
    newTopicFormat,
    setNewTopicFormat,
    newTopicPillar,
    setNewTopicPillar,
    newTopicTone,
    setNewTopicTone,
    newTopicSlideCount,
    setNewTopicSlideCount,
    newTopicAccountScope,
    setNewTopicAccountScope,
    inventCount,
    setInventCount,
    isAddingTopics,
    isInventingTopics,
    inventModalOpen,
    inventModalItems,
    inventModalContext,
    inventModalError,
    isSavingInventedTopics,
    handleCloseInventModal,
    handleRegenerateInventedTopics,
    handleSaveSelectedInventedTopics,
    handleAddTopics,
    handleInventTopics,
    handleUpdateTopic,
    handleReorderTopic,
    handleRestoreTopic,
    handleDeleteTopic,

    // Slot & toolbar actions
    isTriggering,
    busyTriggerCells,
    busySlotIds,
    copiedSlotId,
    canTriggerSelectedAccount,
    useMultiRunAll,
    canRunToolbarTrigger,
    runSlotAction,
    handleApproveSlot,
    handleTriggerTomorrow,
    handleRunAllTomorrow,
    handleTriggerAccountForDate,
    handleCopyCaption,

    // Inline confirms
    confirmSkipSlotId,
    setConfirmSkipSlotId,
    confirmDeleteTopicId,
    setConfirmDeleteTopicId,

    // Feedback & quota
    feedbackError,
    feedbackErrorCode,
    feedbackQuotaMeta,
    retryCountdownSeconds,
    quotaBannerActive,
    isQuotaBlocked,
    feedbackNotice,
    dismissError,
    dismissNotice,
    reportError,
    invalidateAll,
  };
}

export type AutoQueueController = ReturnType<typeof useAutoQueueController>;
