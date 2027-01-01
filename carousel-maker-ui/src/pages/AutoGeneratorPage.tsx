import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ChangeEvent,
  type FormEvent,
  type TouchEvent,
} from 'react';
import { Tabs } from '@mantine/core';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { jsonrepair } from 'jsonrepair';
import ConfirmDialog from '../components/ConfirmDialog';
import { buildAutoQueueRedirectTarget } from '../utils/autoQueueTimezoneHelpers';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';

// Reused existing components (unmodified)
import AspectRatioToggle from '../components/AspectRatioToggle';
import BrandKitBar from '../components/BrandKitBar';
import DraftLibraryBar from '../components/DraftLibraryBar';
import ErrorBoundary from '../components/ErrorBoundary';
import ExportBundleButtons from '../components/ExportBundleButtons';
import PublishToInstagramAction from '../components/PublishToInstagramAction';
import SlideStripBar from '../components/SlideStripBar';
import TabbedSlideEditor from '../components/TabbedSlideEditor';
import { useBrandKits } from '../hooks/useBrandKits';
import { useDraftLibrary } from '../hooks/useDraftLibrary';
import { useInstaApiStatus } from '../hooks/useInstaApiStatus';
import { DEFAULT_BRAND_KIT, DEFAULT_BRAND_KIT_ID, type BrandKit } from '../utils/brandKitStore';
import {
  computeDraftSignature,
  deriveDefaultDraftName,
  type CarouselDraft,
  type DraftWorkspaceSnapshot,
} from '../utils/draftStore';
import Slide1 from '../components/Slides/Slide1';
import Slide2 from '../components/Slides/Slide2';
import Slide3 from '../components/Slides/Slide3';
import Slide4 from '../components/Slides/Slide4';
import Slide5 from '../components/Slides/Slide5';
import SlideBlockRenderer from '../components/Slides/SlideBlockRenderer';
import {
  SLIDE_BLOCK_META,
  appendSlideBlock,
  deleteSlideBlockAt,
  duplicateSlideBlockAt,
  hasVariableSlides,
  moveSlideBlock,
  resolveDeckSlides,
} from '../utils/slideBlockAdapter';

// Dedicated service & helpers
import {
  DEFAULT_DECK_FORMAT,
  DEFAULT_NON_REPO_SLIDE_COUNT,
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  InstaApiError,
  MAX_DECK_SLIDE_COUNT,
  MIN_DECK_SLIDE_COUNT,
  fetchGeneratedCarouselJson,
  fetchReelAudioTracks,
  formatRetryDuration,
  getInstaApiBaseUrl,
  isAbortError,
  isNonRepoDeckFormat,
  parseDeckFormat,
  parseDeckSlideCount,
  submitCarouselJob,
  type AudioTrack,
  type CarouselJob,
  type DeckFormat,
  type GenerateCarouselJsonParams,
  type GeneratedCarouselPayload,
  type NormalizedGitHubRepo,
} from '../services/instaApi';
import {
  TOTAL_SLIDES,
  buildCaptionText,
  exportCarouselAsPdf,
  exportCarouselAsZip,
  exportSlideElementAsJpeg,
  exportSlideElementAsPng,
  formatHashtags,
  parseHashtagsInput,
  type ExportBundleFormat,
} from '../utils/exportCarousel';
import { lintCarouselBeforePublish } from '../utils/publishLinter';
import {
  DEFAULT_EDITOR_MODE,
  parseEditorMode,
  parseStrictCarouselObject,
  type EditorMode,
} from '../utils/slideFormHelpers';
import {
  GO_PILLAR_SUGGESTIONS,
  applyAutoHandoffToFields,
  buildToneSelectOptions,
  formatAutoHandoffNotice,
  parseAutoHandoffState,
} from '../utils/insightsHelpers';
import PillarCombobox from '../components/PillarCombobox';

import {
  DEFAULT_ASPECT_RATIO,
  DEFAULT_MEDIA_FORMAT,
  DEFAULT_REEL_DURATION_SECONDS,
  MAX_REEL_DURATION_SECONDS,
  MEDIA_FORMAT_OPTIONS,
  MIN_REEL_DURATION_SECONDS,
  clampReelDurationSeconds,
  formatSlideDimensions,
  getSlideDimensions,
  parseAspectRatio,
  parseMediaFormat,
  resolveMediaFormatAspect,
  type AspectRatio,
  type MediaFormat,
} from '../utils/slideHelpers';

const AUTO_STORAGE_KEYS = {
  handle: 'carousel-maker-ui:auto:handle',
  headerTheme: 'carousel-maker-ui:auto:headerTheme',
  customFileName: 'carousel-maker-ui:auto:customFileName',
  repoUrl: 'carousel-maker-ui:auto:repoUrl',
  pillar: 'carousel-maker-ui:auto:pillar',
  tone: 'carousel-maker-ui:auto:tone',
  deckFormat: 'carousel-maker-ui:auto:deckFormat',
  slideCount: 'carousel-maker-ui:auto:slideCount',
  jsonInput: 'carousel-maker-ui:auto:jsonInput',
  aspectRatio: 'carousel-maker-ui:auto:aspectRatio',
  mediaFormat: 'carousel-maker-ui:auto:mediaFormat',
  reelDuration: 'carousel-maker-ui:auto:reelDuration',
  reelAudioTrackId: 'carousel-maker-ui:auto:reelAudioTrackId',
  editorMode: 'carousel-maker-ui:auto:editorMode',
  activeDraftId: 'carousel-maker-ui:auto:activeDraftId',
  activeBrandKitId: 'carousel-maker-ui:auto:activeBrandKitId',
} as const;

const DECK_FORMAT_OPTIONS: ReadonlyArray<{ value: DeckFormat; label: string }> = [
  { value: 'REPO_CARD_LEGACY', label: 'GitHub Repo Card (5 Slides · Legacy)' },
  { value: 'TUTORIAL', label: 'Tutorial (Step-by-Step)' },
  { value: 'COMPARISON', label: 'Comparison (A vs B)' },
  { value: 'DIAGRAM_EXPLAINER', label: 'Diagram Explainer (Architecture)' },
  { value: 'LISTICLE', label: 'Listicle (Tips & Patterns)' },
];

const SLIDE_COUNT_OPTIONS = Array.from(
  { length: MAX_DECK_SLIDE_COUNT - MIN_DECK_SLIDE_COUNT + 1 },
  (_, idx) => MIN_DECK_SLIDE_COUNT + idx,
);

const PILLAR_SUGGESTIONS = [
  'Go Bites',
  'AI Tools',
  'System Design',
  'Open Source',
  'Developer Productivity',
  ...GO_PILLAR_SUGGESTIONS,
] as const;

const TONE_OPTIONS = [
  { value: 'educational', label: 'Educational' },
  { value: 'punchy', label: 'Punchy' },
  { value: 'deep-dive', label: 'Deep Dive' },
  { value: 'storytelling', label: 'Storytelling' },
];

const readStorage = (key: string, fallback: string): string => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};

const writeStorage = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
};

const parseCarouselObject = (raw: string): GeneratedCarouselPayload =>
  parseStrictCarouselObject(raw) as GeneratedCarouselPayload;

interface GenerateMutationResult {
  payload: GeneratedCarouselPayload;
  repo: NormalizedGitHubRepo;
  signal: AbortSignal;
}

export default function AutoGeneratorPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const shouldRedirectToAutoQueue = searchParams.get('tab') === 'auto-queue';
  const handledHandoffKeyRef = useRef<string | null>(null);

  const [repoUrl, setRepoUrl] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.repoUrl, ''));
  const [pillar, setPillar] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.pillar, DEFAULT_PILLAR));
  const [tone, setTone] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.tone, DEFAULT_TONE));
  const [deckFormat, setDeckFormat] = useState<DeckFormat>(() =>
    parseDeckFormat(readStorage(AUTO_STORAGE_KEYS.deckFormat, DEFAULT_DECK_FORMAT)),
  );
  const [slideCount, setSlideCount] = useState<number>(() =>
    parseDeckSlideCount(readStorage(AUTO_STORAGE_KEYS.slideCount, String(DEFAULT_NON_REPO_SLIDE_COUNT))),
  );
  const toneOptions = useMemo(() => buildToneSelectOptions(tone, TONE_OPTIONS), [tone]);
  const isNonRepoFormat = isNonRepoDeckFormat(deckFormat);
  const [handle, setHandle] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.handle, '@golang_verse'));
  const [headerTheme, setHeaderTheme] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.headerTheme, 'classic'));
  const [mediaFormat, setMediaFormat] = useState<MediaFormat>(() =>
    parseMediaFormat(readStorage(AUTO_STORAGE_KEYS.mediaFormat, DEFAULT_MEDIA_FORMAT)),
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() => {
    const initialFormat = parseMediaFormat(readStorage(AUTO_STORAGE_KEYS.mediaFormat, DEFAULT_MEDIA_FORMAT));
    const initialRatio = parseAspectRatio(readStorage(AUTO_STORAGE_KEYS.aspectRatio, DEFAULT_ASPECT_RATIO));
    return resolveMediaFormatAspect(initialFormat, initialRatio);
  });
  const [showSafeZone, setShowSafeZone] = useState<boolean>(() => {
    const initialFormat = parseMediaFormat(readStorage(AUTO_STORAGE_KEYS.mediaFormat, DEFAULT_MEDIA_FORMAT));
    const initialRatio = parseAspectRatio(readStorage(AUTO_STORAGE_KEYS.aspectRatio, DEFAULT_ASPECT_RATIO));
    return resolveMediaFormatAspect(initialFormat, initialRatio) === '9:16';
  });
  const [customFileName, setCustomFileName] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.customFileName, ''));
  const [reelDurationSeconds, setReelDurationSeconds] = useState<number>(() =>
    clampReelDurationSeconds(readStorage(AUTO_STORAGE_KEYS.reelDuration, String(DEFAULT_REEL_DURATION_SECONDS))),
  );
  const [reelDurationDraft, setReelDurationDraft] = useState<string>(() =>
    String(clampReelDurationSeconds(readStorage(AUTO_STORAGE_KEYS.reelDuration, String(DEFAULT_REEL_DURATION_SECONDS)))),
  );
  const [reelAudioTrackId, setReelAudioTrackId] = useState<string>(() =>
    readStorage(AUTO_STORAGE_KEYS.reelAudioTrackId, 'none'),
  );
  const [reelQueueResult, setReelQueueResult] = useState<CarouselJob | null>(null);
  const [reelQueueError, setReelQueueError] = useState<string | null>(null);
  const [isQueueingReel, setIsQueueingReel] = useState(false);

  const [jsonInput, setJsonInput] = useState<string>(() => readStorage(AUTO_STORAGE_KEYS.jsonInput, ''));
  const [data, setData] = useState<GeneratedCarouselPayload | null>(() => {
    const saved = readStorage(AUTO_STORAGE_KEYS.jsonInput, '');
    if (!saved.trim()) return null;
    try {
      return parseCarouselObject(saved);
    } catch {
      return null;
    }
  });

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(() => {
    const saved = readStorage(AUTO_STORAGE_KEYS.jsonInput, '');
    if (!saved.trim()) return null;
    try {
      parseCarouselObject(saved);
      return null;
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Invalid JSON.';
    }
  });
  const [editorMode, setEditorMode] = useState<EditorMode>(() => {
    const saved = readStorage(AUTO_STORAGE_KEYS.jsonInput, '');
    if (saved.trim()) {
      try {
        parseCarouselObject(saved);
      } catch {
        return 'json';
      }
    }
    return parseEditorMode(readStorage(AUTO_STORAGE_KEYS.editorMode, DEFAULT_EDITOR_MODE));
  });
  const [activeSlideTab, setActiveSlideTab] = useState<number>(1);

  const [isJsonCopied, setIsJsonCopied] = useState(false);
  const [isCaptionCopied, setIsCaptionCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const [isScalingActive, setIsScalingActive] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'simulator'>('grid');
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [activeSlide, setActiveSlide] = useState(1);

  const [exportingFormat, setExportingFormat] = useState<ExportBundleFormat | null>(null);
  const [exportedFormat, setExportedFormat] = useState<ExportBundleFormat | null>(null);
  const [isSingleExporting, setIsSingleExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [overflowBySlide, setOverflowBySlide] = useState<Record<number, boolean>>({});

  const handleOverflowChange = useCallback((slideNumber: number, isOverflowing: boolean) => {
    setOverflowBySlide((prev) => {
      if (Boolean(prev[slideNumber]) === isOverflowing) return prev;
      if (!isOverflowing) {
        const next = { ...prev };
        delete next[slideNumber];
        return next;
      }
      return { ...prev, [slideNumber]: true };
    });
  }, []);

  const isExporting = exportingFormat !== null || isSingleExporting;
  const exportedTimerRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestJsonInputRef = useRef(jsonInput);
  const touchStartX = useRef<number | null>(null);
  const apiBaseUrl = getInstaApiBaseUrl();

  const draftLibrary = useDraftLibrary({
    routeSource: 'auto',
    activeDraftStorageKey: AUTO_STORAGE_KEYS.activeDraftId,
  });

  const brandKits = useBrandKits({
    activeKitStorageKey: AUTO_STORAGE_KEYS.activeBrandKitId,
    draftBrandKitId: draftLibrary.activeDraft ? draftLibrary.activeDraft.brandKitId : undefined,
  });

  const instaApiStatus = useInstaApiStatus();

  const currentSnapshot = useMemo<DraftWorkspaceSnapshot | null>(() => {
    if (!data) return null;
    return {
      data,
      aspectRatio,
      handle,
      headerTheme,
      customFileName,
      pillar,
      tone,
    };
  }, [aspectRatio, customFileName, data, handle, headerTheme, pillar, tone]);

  const isDirty = useMemo(() => {
    if (jsonError) return true;
    if (!currentSnapshot) return Boolean(jsonInput.trim() || draftLibrary.activeDraft);
    if (draftLibrary.activeDraft) {
      return (
        computeDraftSignature(currentSnapshot) !==
        computeDraftSignature({
          data: draftLibrary.activeDraft.data,
          aspectRatio: draftLibrary.activeDraft.aspectRatio,
          handle: draftLibrary.activeDraft.handle,
          headerTheme: draftLibrary.activeDraft.headerTheme,
          customFileName: draftLibrary.activeDraft.customFileName,
          pillar: draftLibrary.activeDraft.pillar,
          tone: draftLibrary.activeDraft.tone,
        })
      );
    }
    return Boolean(jsonInput.trim());
  }, [currentSnapshot, draftLibrary.activeDraft, jsonError, jsonInput]);

  useEffect(() => {
    return () => {
      if (exportedTimerRef.current !== null) {
        window.clearTimeout(exportedTimerRef.current);
      }
    };
  }, []);

  const generateMutation = useMutation<GenerateMutationResult, Error, GenerateCarouselJsonParams>({
    mutationFn: async (params) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const { payload, repo } = await fetchGeneratedCarouselJson(params, {
        signal: controller.signal,
      });

      return { payload, repo, signal: controller.signal };
    },
    onSuccess: ({ payload, repo, signal }, variables) => {
      if (signal.aborted) return;

      const formatted = JSON.stringify(payload, null, 2);
      latestJsonInputRef.current = formatted;
      writeStorage(AUTO_STORAGE_KEYS.jsonInput, formatted);
      setJsonInput(formatted);
      setData(payload);
      setJsonError(null);
      setActiveSlide(1);
      setActiveSlideTab(1);
      const generatedCount = hasVariableSlides(payload) ? resolveDeckSlides(payload).length : TOTAL_SLIDES;
      const usedFormat = variables.deckFormat;
      setStatusMessage(
        isNonRepoDeckFormat(usedFormat)
          ? `Generated ${generatedCount}-slide ${usedFormat} deck for ${repo.topic}.`
          : `Generated slide data for ${repo.topic}.`,
      );
      setMobileTab('preview');
      draftLibrary.clearActiveDraft();
    },
    onSettled: () => {
      abortControllerRef.current = null;
    },
  });

  const isGenerating = generateMutation.isPending;
  const rawMutationError = generateMutation.error;
  const apiError =
    rawMutationError && !isAbortError(rawMutationError)
      ? rawMutationError.message || 'Failed to generate carousel JSON.'
      : null;
  const apiErrorCode =
    rawMutationError instanceof InstaApiError ? rawMutationError.code : null;
  const quotaDetails =
    rawMutationError instanceof InstaApiError ? rawMutationError.quotaDetails ?? null : null;
  const [retryCountdownSeconds, setRetryCountdownSeconds] = useState<number | null>(null);

  useEffect(() => {
    const initial = quotaDetails?.retryAfterSeconds;
    if (initial === undefined || initial <= 0) {
      setRetryCountdownSeconds(null);
      return;
    }
    setRetryCountdownSeconds(Math.ceil(initial));
    const intervalId = window.setInterval(() => {
      setRetryCountdownSeconds((prev) => {
        if (prev === null || prev <= 1) {
          window.clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [quotaDetails]);

  useEffect(() => {
    latestJsonInputRef.current = jsonInput;
  }, [jsonInput]);

  // Apply non-destructive handoff from /insights without overwriting slide JSON, active draft, or brand kit
  useEffect(() => {
    const handoff = parseAutoHandoffState(location.state);
    if (!handoff) {
      return;
    }
    if (handledHandoffKeyRef.current === location.key) {
      return;
    }
    handledHandoffKeyRef.current = location.key;

    const result = applyAutoHandoffToFields({ repoUrl, pillar, tone }, handoff);
    if (result.appliedFields.includes('repoUrl')) {
      setRepoUrl(result.repoUrl);
      writeStorage(AUTO_STORAGE_KEYS.repoUrl, result.repoUrl);
    }
    if (result.appliedFields.includes('pillar')) {
      setPillar(result.pillar);
      writeStorage(AUTO_STORAGE_KEYS.pillar, result.pillar);
    }
    if (result.appliedFields.includes('tone')) {
      setTone(result.tone);
      writeStorage(AUTO_STORAGE_KEYS.tone, result.tone);
    }

    const notice = formatAutoHandoffNotice(result.appliedFields, result);
    if (notice) {
      setStatusMessage(notice);
    }

    navigate(location.pathname, { replace: true, state: null });
  }, [location.key, location.pathname, location.state, navigate, pillar, repoUrl, tone]);

  // Persist Auto-Generate page state separately from Classic Studio
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.handle, handle), [handle]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.headerTheme, headerTheme), [headerTheme]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.customFileName, customFileName), [customFileName]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.repoUrl, repoUrl), [repoUrl]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.pillar, pillar), [pillar]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.tone, tone), [tone]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.deckFormat, deckFormat), [deckFormat]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.slideCount, String(slideCount)), [slideCount]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.aspectRatio, aspectRatio), [aspectRatio]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.mediaFormat, mediaFormat), [mediaFormat]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.reelDuration, String(reelDurationSeconds)), [reelDurationSeconds]);
  useEffect(() => writeStorage(AUTO_STORAGE_KEYS.reelAudioTrackId, reelAudioTrackId), [reelAudioTrackId]);

  const audioTracksQuery = useQuery<AudioTrack[], Error>({
    queryKey: ['reel-audio-tracks'],
    queryFn: ({ signal }) => fetchReelAudioTracks({ signal }),
    enabled: mediaFormat === 'REEL',
    retry: false,
    staleTime: 60_000,
  });

  const effectiveReelAudioTrackId =
    !audioTracksQuery.isError &&
      audioTracksQuery.data?.some((track) => track.id === reelAudioTrackId)
      ? reelAudioTrackId
      : 'none';

  const handleMediaFormatChange = (nextFormat: MediaFormat) => {
    setMediaFormat(nextFormat);
    setReelQueueError(null);
    const nextAspect = resolveMediaFormatAspect(nextFormat, aspectRatio);
    setAspectRatio(nextAspect);
    if (nextAspect === '9:16') {
      setShowSafeZone(true);
    }
  };

  const handleAspectRatioChange = (nextRatio: AspectRatio) => {
    if (mediaFormat === 'STORY' || mediaFormat === 'REEL') {
      setAspectRatio('9:16');
      setShowSafeZone(true);
      return;
    }
    setAspectRatio(nextRatio);
    if (nextRatio === '9:16') {
      setShowSafeZone(true);
    }
  };

  const handleQueueReel = async () => {
    if (isQueueingReel) return;
    setReelQueueError(null);
    setReelQueueResult(null);
    const topic = repoUrl.trim();
    if (!topic) {
      setReelQueueError('Enter a topic brief before queueing a Reel.');
      return;
    }
    const clampedDuration = clampReelDurationSeconds(
      reelDurationDraft.trim() === '' ? DEFAULT_REEL_DURATION_SECONDS : reelDurationDraft,
    );
    setReelDurationSeconds(clampedDuration);
    setReelDurationDraft(String(clampedDuration));
    const activeKitId =
      brandKits.activeKit.id === DEFAULT_BRAND_KIT_ID ? null : brandKits.activeKit.id;
    setIsQueueingReel(true);
    try {
      const queued = await submitCarouselJob({
        topic,
        pillar: pillar.trim() || DEFAULT_PILLAR,
        tone: tone.trim() || DEFAULT_TONE,
        brandKitId: activeKitId,
        mediaFormat: 'REEL',
        aspectRatio: '9:16',
        targetDurationSeconds: clampedDuration,
        audioTrackId: effectiveReelAudioTrackId,
      });
      setReelQueueResult(queued);
    } catch (err: unknown) {
      setReelQueueError(err instanceof Error ? err.message : 'Failed to queue Reel job.');
    } finally {
      setIsQueueingReel(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeStorage(AUTO_STORAGE_KEYS.jsonInput, jsonInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [jsonInput]);

  // Flush the latest draft on unmount so quick route switches never drop edits
  useEffect(() => {
    return () => {
      writeStorage(AUTO_STORAGE_KEYS.jsonInput, latestJsonInputRef.current);
      abortControllerRef.current?.abort();
    };
  }, []);

  const deckSlides = useMemo(
    () => (data && hasVariableSlides(data) ? resolveDeckSlides(data) : null),
    [data],
  );
  const stripSlides = useMemo(
    () => (data ? (deckSlides ?? resolveDeckSlides(data)) : []),
    [data, deckSlides],
  );
  const effectiveTotalSlides = deckSlides ? deckSlides.length : TOTAL_SLIDES;
  const effectiveActiveSlide = Math.min(Math.max(1, activeSlide), effectiveTotalSlides);

  const applyDeckMutation = (nextData: GeneratedCarouselPayload, nextIndex: number) => {
    if (jsonError) return;
    setData(nextData);
    const formatted = JSON.stringify(nextData, null, 2);
    latestJsonInputRef.current = formatted;
    setJsonInput(formatted);
    setJsonError(null);
    setActiveSlide(nextIndex + 1);
    setActiveSlideTab(nextIndex + 1);
  };

  const handleSelectStripSlide = (slideNumber: number) => {
    setActiveSlide(slideNumber);
    setActiveSlideTab(slideNumber);
  };

  const handleAddSlide = (type: Parameters<typeof appendSlideBlock>[1]) => {
    if (!data) return;
    const { data: nextData, nextIndex } = appendSlideBlock(data, type);
    applyDeckMutation(nextData as GeneratedCarouselPayload, nextIndex);
  };

  const handleDuplicateSlide = (index: number) => {
    if (!data) return;
    const { data: nextData, nextIndex } = duplicateSlideBlockAt(data, index);
    applyDeckMutation(nextData as GeneratedCarouselPayload, nextIndex);
  };

  const handleDeleteSlide = (index: number) => {
    if (!data || stripSlides.length <= 1) return;
    const { data: nextData, nextIndex } = deleteSlideBlockAt(data, index);
    applyDeckMutation(nextData as GeneratedCarouselPayload, nextIndex);
  };

  const handleMoveSlide = (fromIndex: number, toIndex: number) => {
    if (!data) return;
    const { data: nextData, nextIndex } = moveSlideBlock(data, fromIndex, toIndex);
    applyDeckMutation(nextData as GeneratedCarouselPayload, nextIndex);
  };

  // Keyboard navigation in Instagram Swiper mode
  useEffect(() => {
    if (viewMode !== 'simulator' || !data) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setActiveSlide((prev) => Math.max(1, Math.min(prev, effectiveTotalSlides) - 1));
      } else if (e.key === 'ArrowRight') {
        setActiveSlide((prev) => Math.min(effectiveTotalSlides, prev + 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveTotalSlides, viewMode, data]);

  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
    onCancel?: () => void;
  } | null>(null);
  const confirmResolverRef = useRef<((ok: boolean) => void) | null>(null);

  const requestConfirm = useCallback(
    (title: string, message: string, confirmLabel = 'Replace'): Promise<boolean> =>
      new Promise((resolve) => {
        confirmResolverRef.current = resolve;
        setPendingConfirm({
          title,
          message,
          confirmLabel,
          onConfirm: () => {
            confirmResolverRef.current = null;
            setPendingConfirm(null);
            resolve(true);
          },
          onCancel: () => {
            confirmResolverRef.current = null;
            setPendingConfirm(null);
            resolve(false);
          },
        });
      }),
    [],
  );

  const runGenerate = () => {
    setStatusMessage(null);
    generateMutation.mutate(
      isNonRepoFormat
        ? {
          repoInput: repoUrl,
          pillar,
          tone,
          deckFormat,
          slideCount,
        }
        : {
          repoInput: repoUrl,
          pillar,
          tone,
        },
    );
  };

  const handleGenerate = (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    if (!isDirty) {
      runGenerate();
      return;
    }
    setPendingConfirm({
      title: 'Replace unsaved changes?',
      message: 'Replace your current unsaved slide changes with newly generated JSON?',
      confirmLabel: 'Generate & Replace',
      onConfirm: () => {
        setPendingConfirm(null);
        runGenerate();
      },
    });
  };

  const handleCancelGenerate = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    generateMutation.reset();
    setStatusMessage('Generation cancelled.');
  };

  const handleEditorModeChange = (mode: EditorMode) => {
    setEditorMode(mode);
    writeStorage(AUTO_STORAGE_KEYS.editorMode, mode);
  };

  const handleDataChange = (nextData: GeneratedCarouselPayload) => {
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
    setJsonError(null);
  };

  const handleJsonInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setJsonInput(value);
    if (!value.trim()) {
      setData(null);
      setJsonError(null);
      return;
    }
    try {
      const parsed = parseCarouselObject(value);
      const nextCount = hasVariableSlides(parsed) ? resolveDeckSlides(parsed).length : TOTAL_SLIDES;
      setData(parsed);
      setJsonError(null);
      setActiveSlide((prev) => Math.min(Math.max(1, prev), nextCount));
      setActiveSlideTab((prev) => Math.min(Math.max(1, prev), nextCount));
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  const handleRepairJson = () => {
    try {
      const repaired = jsonrepair(jsonInput);
      const parsed = parseCarouselObject(repaired);
      const nextCount = hasVariableSlides(parsed) ? resolveDeckSlides(parsed).length : TOTAL_SLIDES;
      setJsonInput(JSON.stringify(parsed, null, 2));
      setData(parsed);
      setJsonError(null);
      setActiveSlide((prev) => Math.min(Math.max(1, prev), nextCount));
      setActiveSlideTab((prev) => Math.min(Math.max(1, prev), nextCount));
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? `Repair failed: ${err.message}` : 'Unable to repair JSON.');
    }
  };

  const handleClearJson = () => {
    if (!jsonInput.trim()) return;
    const message = isDirty
      ? 'Discard your unsaved changes and clear the slide content and preview?'
      : 'Clear the generated slide content and preview?';
    setPendingConfirm({
      title: isDirty ? 'Discard unsaved changes?' : 'Clear slide content?',
      message,
      confirmLabel: 'Clear Content',
      onConfirm: () => {
        setPendingConfirm(null);
        latestJsonInputRef.current = '';
        writeStorage(AUTO_STORAGE_KEYS.jsonInput, '');
        setJsonInput('');
        setData(null);
        setJsonError(null);
        setStatusMessage(null);
        draftLibrary.clearActiveDraft();
        generateMutation.reset();
      },
    });
  };

  const handleOpenDraft = async (draft: CarouselDraft): Promise<boolean> => {
    if (
      isDirty &&
      !(await requestConfirm(
        'Replace unsaved changes?',
        'Replace your current unsaved changes with this saved draft?',
        'Load Draft',
      ))
    ) {
      return false;
    }
    const loaded = await draftLibrary.openDraftById(draft.id);
    if (!loaded) return false;
    const formatted = JSON.stringify(loaded.data, null, 2);
    latestJsonInputRef.current = formatted;
    writeStorage(AUTO_STORAGE_KEYS.jsonInput, formatted);
    setData(loaded.data as GeneratedCarouselPayload);
    setJsonInput(formatted);
    const nextRatio = resolveMediaFormatAspect(mediaFormat, loaded.aspectRatio);
    setAspectRatio(nextRatio);
    if (nextRatio === '9:16') {
      setShowSafeZone(true);
    }
    setHandle(loaded.handle);
    setHeaderTheme(loaded.headerTheme);
    setCustomFileName(loaded.customFileName ?? '');
    setPillar(loaded.pillar ?? '');
    setTone(loaded.tone ?? '');
    brandKits.selectKitId(loaded.brandKitId ?? DEFAULT_BRAND_KIT_ID);
    if (loaded.topic && loaded.topic !== 'Untitled carousel') {
      setRepoUrl(loaded.topic);
    }
    setJsonError(null);
    setActiveSlide(1);
    setActiveSlideTab(1);
    setStatusMessage(`Opened saved draft "${loaded.name}".`);
    setMobileTab('preview');
    return true;
  };

  const handleSaveActiveDraft = async () => {
    if (jsonError || !currentSnapshot) return;
    await draftLibrary.updateActiveDraft(
      currentSnapshot,
      brandKits.activeKit.id === DEFAULT_BRAND_KIT_ID ? null : brandKits.activeKit.id,
    );
  };

  const handleSaveAsNewDraft = async (name: string) => {
    if (jsonError || !currentSnapshot) return;
    await draftLibrary.createNewDraft(
      name,
      currentSnapshot,
      brandKits.activeKit.id === DEFAULT_BRAND_KIT_ID ? null : brandKits.activeKit.id,
    );
  };

  const handleSelectBrandKit = async (kitId: string) => {
    const storedKitId = kitId === DEFAULT_BRAND_KIT_ID ? null : kitId;
    if (draftLibrary.activeDraft) {
      const attached = await draftLibrary.attachBrandKitToActiveDraft(storedKitId);
      if (!attached) return;
    }
    brandKits.selectKitId(kitId);
    const chosen: BrandKit | undefined =
      kitId === DEFAULT_BRAND_KIT_ID
        ? undefined
        : brandKits.kits.find((item) => item.id === kitId);
    setHandle(chosen ? chosen.handle : DEFAULT_BRAND_KIT.handle);
  };

  const copyText = (text: string, onSuccess: () => void) => {
    setCopyError(null);
    if (!navigator.clipboard?.writeText) {
      setCopyError('Clipboard API is unavailable in this browser context.');
      return;
    }
    navigator.clipboard.writeText(text).then(onSuccess).catch((err: unknown) => {
      console.error('Failed to copy text:', err);
      setCopyError('Could not copy to clipboard. Check browser permissions.');
    });
  };

  const handleCopyJson = () => {
    if (!jsonInput.trim()) return;
    copyText(jsonInput, () => {
      setIsJsonCopied(true);
      window.setTimeout(() => setIsJsonCopied(false), 2000);
    });
  };

  const safeCaption = typeof data?.caption === 'string' ? data.caption.trim() : '';

  const formattedHashtags = formatHashtags(data?.hashtags);

  const activeOverflowBySlide = useMemo(() => {
    const pruned: Record<number, boolean> = {};
    for (const [key, isOverflowing] of Object.entries(overflowBySlide)) {
      const slideNumber = Number(key);
      if (
        isOverflowing === true &&
        Number.isInteger(slideNumber) &&
        slideNumber >= 1 &&
        slideNumber <= effectiveTotalSlides
      ) {
        pruned[slideNumber] = true;
      }
    }
    return pruned;
  }, [effectiveTotalSlides, overflowBySlide]);

  const lintWarnings = useMemo(() => {
    if (!data) return [];
    const effectiveFormat = mediaFormat === 'REEL' ? 'REEL' : mediaFormat;
    return lintCarouselBeforePublish({
      mediaFormat: effectiveFormat,
      caption: effectiveFormat === 'STORY' ? '' : safeCaption,
      hashtags: effectiveFormat === 'STORY' ? [] : parseHashtagsInput(formattedHashtags),
      slides: stripSlides,
      overflowBySlide: activeOverflowBySlide,
    });
  }, [activeOverflowBySlide, data, formattedHashtags, mediaFormat, safeCaption, stripSlides]);

  const handleCopyCaption = () => {
    const postText = buildCaptionText(data?.caption, data?.hashtags);
    if (!postText) return;
    copyText(postText, () => {
      setIsCaptionCopied(true);
      window.setTimeout(() => setIsCaptionCopied(false), 2000);
    });
  };

  const resolveBaseFileName = useCallback((): string => {
    if (customFileName.trim()) return customFileName.trim();
    const heroSlide = deckSlides?.find((b) => b.type === 'REPO_HERO');
    return data?.slide1?.repo || heroSlide?.repo || data?.topic || 'carousel';
  }, [customFileName, data?.slide1?.repo, data?.topic, deckSlides]);

  const { width: slideWidth, height: slideHeight } = getSlideDimensions(aspectRatio);

  const exportSingleSlide = useCallback((slideIndex: number) => {
    if (isExporting || !data) return;
    setExportError(null);
    setIsSingleExporting(true);
    void exportSlideElementAsPng({
      slideIndex,
      baseFileName: resolveBaseFileName(),
      width: slideWidth,
      height: slideHeight,
      backgroundColor: brandKits.activeTokens.bgHex,
    })
      .catch((err: unknown) => {
        console.error(`Error exporting slide ${slideIndex}`, err);
        const message = err instanceof Error ? err.message : `Failed to export slide ${slideIndex}.`;
        setExportError(message);
      })
      .finally(() => {
        setIsSingleExporting(false);
      });
  }, [brandKits.activeTokens.bgHex, data, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

  const exportSingleSlideJpeg = useCallback((slideIndex: number) => {
    if (isExporting || !data) return;
    setExportError(null);
    setIsSingleExporting(true);
    void exportSlideElementAsJpeg({
      slideIndex,
      baseFileName: resolveBaseFileName(),
      width: slideWidth,
      height: slideHeight,
      backgroundColor: brandKits.activeTokens.bgHex,
    })
      .catch((err: unknown) => {
        console.error(`Error exporting JPEG slide ${slideIndex}`, err);
        const message = err instanceof Error ? err.message : `Failed to export slide ${slideIndex} as JPEG.`;
        setExportError(message);
      })
      .finally(() => {
        setIsSingleExporting(false);
      });
  }, [brandKits.activeTokens.bgHex, data, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

  const handleExportBundle = useCallback(async (format: ExportBundleFormat) => {
    if (isExporting || !data) return;
    setExportError(null);
    setExportedFormat(null);
    setExportingFormat(format);

    try {
      if (format === 'zip') {
        await exportCarouselAsZip({
          baseFileName: resolveBaseFileName(),
          caption: data.caption,
          hashtags: data.hashtags,
          totalSlides: effectiveTotalSlides,
          width: slideWidth,
          height: slideHeight,
          backgroundColor: brandKits.activeTokens.bgHex,
        });
      } else {
        await exportCarouselAsPdf({
          baseFileName: resolveBaseFileName(),
          totalSlides: effectiveTotalSlides,
          width: slideWidth,
          height: slideHeight,
          backgroundColor: brandKits.activeTokens.bgHex,
        });
      }

      setExportedFormat(format);
      if (exportedTimerRef.current !== null) {
        window.clearTimeout(exportedTimerRef.current);
      }
      exportedTimerRef.current = window.setTimeout(() => {
        setExportedFormat(null);
        exportedTimerRef.current = null;
      }, 2000);
    } catch (err: unknown) {
      console.error(`Error exporting ${format.toUpperCase()} bundle`, err);
      const message = err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()} bundle.`;
      setExportError(message);
    } finally {
      setExportingFormat(null);
    }
  }, [brandKits.activeTokens.bgHex, data, effectiveTotalSlides, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (viewMode !== 'simulator') return;
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (viewMode !== 'simulator' || touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX === 'number') {
      const deltaX = endX - touchStartX.current;
      if (deltaX < -50) {
        setActiveSlide((prev) => Math.min(effectiveTotalSlides, prev + 1));
      } else if (deltaX > 50) {
        setActiveSlide((prev) => Math.max(1, Math.min(prev, effectiveTotalSlides) - 1));
      }
    }
    touchStartX.current = null;
  };

  const isSlideHidden = (num: number) => viewMode === 'simulator' && effectiveActiveSlide !== num;

  const heroSlide = deckSlides?.find((b) => b.type === 'REPO_HERO');
  const defaultPublishTopic =
    data?.topic ||
    (data?.slide1?.owner && data?.slide1?.repo
      ? `${data.slide1.owner}/${data.slide1.repo}`
      : '') ||
    (heroSlide?.owner && heroSlide?.repo
      ? `${heroSlide.owner}/${heroSlide.repo}`
      : '') ||
    repoUrl.trim() ||
    'carousel';

  if (shouldRedirectToAutoQueue) {
    return <Navigate to={buildAutoQueueRedirectTarget(searchParams)} replace />;
  }

  return (
    <div className="auto-page-shell">
      <header className="auto-page-header">
        <div className="logo-container">
          <div className="logo-badge auto-logo-badge">AUTO-GEN</div>
          <div className="auto-page-heading">
            <p className="auto-page-eyebrow">AI WORKSPACE</p>
            <h1 className="app-title">Auto Carousel Generator</h1>
            <p className="auto-page-subtitle">
              Turn a repository or topic into a ready-to-review carousel.
            </p>
            <Link
              to="/auto-queue"
              className="aq-inline-route-link"
              data-testid="link-manage-auto-queue"
            >
              Manage daily schedule in Auto-Queue →
            </Link>
          </div>
        </div>

        <div className="header-actions">
          <PublishToInstagramAction
            defaultTopic={defaultPublishTopic}
            defaultCaption={mediaFormat === 'STORY' ? '' : safeCaption}
            defaultHashtags={mediaFormat === 'STORY' ? '' : formattedHashtags}
            aspectRatio={aspectRatio}
            mediaFormat={mediaFormat === 'REEL' ? 'CAROUSEL' : mediaFormat}
            slideIndex={effectiveActiveSlide}
            totalSlides={effectiveTotalSlides}
            slides={stripSlides}
            overflowBySlide={activeOverflowBySlide}
            lintWarnings={lintWarnings}
            backgroundColor={brandKits.activeTokens.bgHex}
            baseFileName={resolveBaseFileName()}
            activeBrandKit={brandKits.activeKit}
            disabled={mediaFormat === 'REEL' || !data || isExporting || Boolean(jsonError)}
          />
          <ExportBundleButtons
            onExportBundle={handleExportBundle}
            exportingFormat={exportingFormat}
            exportedFormat={exportedFormat}
            disabled={!data || isSingleExporting}
          />
        </div>
      </header>

      <Tabs
        value={mobileTab}
        onChange={(val) => {
          if (val) setMobileTab(val as 'editor' | 'preview');
        }}
        className="mobile-tabs"
      >
        <Tabs.List grow aria-label="Auto generator view">
          <Tabs.Tab value="editor">Generator</Tabs.Tab>
          <Tabs.Tab value="preview">Preview</Tabs.Tab>
        </Tabs.List>
      </Tabs>

      <div className="main-container" data-mobile-tab={mobileTab}>
        <aside className="editor-panel" aria-label="Auto Carousel Generator Controls">
          <form
            className="auto-generator-card"
            onSubmit={
              mediaFormat === 'REEL'
                ? (e) => {
                  e.preventDefault();
                  void handleQueueReel();
                }
                : handleGenerate
            }
            noValidate
          >
            <div className="auto-form-intro">
              <span className="auto-form-kicker">NEW CAROUSEL</span>
              <strong>Build it in three quick steps</strong>
              <p>Choose the output, describe the source, then generate.</p>
            </div>

            <section className="auto-form-step">
              <div className="auto-form-step-heading">
                <span className="auto-step-number">1</span>
                <div>
                  <h2>Choose your format</h2>
                  <p>Set the canvas and deck shape for this post.</p>
                </div>
              </div>
              <div className="panel-section">
                <span className="section-title">Media Format</span>
                <div className="media-format-pills" role="radiogroup" aria-label="Media format">
                  {MEDIA_FORMAT_OPTIONS.map((opt) => {
                    const isActive = mediaFormat === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        data-testid={`media-format-${opt.value.toLowerCase()}`}
                        className={`media-format-pill${isActive ? ' is-active' : ''}${opt.value === 'STORY'
                            ? ' is-story'
                            : opt.value === 'REEL'
                              ? ' is-reel'
                              : ''
                          }`}
                        onClick={() => handleMediaFormatChange(opt.value)}
                      >
                        <span className="media-format-pill-label">{opt.label}</span>
                        <span className="media-format-pill-desc">{opt.description}</span>
                      </button>
                    );
                  })}
                </div>
                {mediaFormat === 'STORY' && (
                  <div className="publish-warning-box" role="status" data-testid="auto-story-oq3-notice">
                    <span>
                      Instagram Stories API constraint: Captions and interactive stickers (link,
                      poll, question, music) are not supported. Put your headline and CTA directly
                      inside the safe zone.
                    </span>
                  </div>
                )}
                {mediaFormat === 'REEL' && (
                  <div className="reel-controls-panel" data-testid="auto-reel-controls">
                    <div className="auto-options-grid">
                      <div className="panel-section">
                        <label className="section-title" htmlFor="auto-reel-duration-input">
                          Duration ({MIN_REEL_DURATION_SECONDS}–{MAX_REEL_DURATION_SECONDS}s)
                        </label>
                        <input
                          id="auto-reel-duration-input"
                          type="number"
                          min={MIN_REEL_DURATION_SECONDS}
                          max={MAX_REEL_DURATION_SECONDS}
                          step={1}
                          className="channel-handle-input"
                          value={reelDurationDraft}
                          data-testid="auto-reel-duration-input"
                          onChange={(e) => {
                            setReelDurationDraft(e.target.value);
                            const parsed = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(parsed)) {
                              setReelDurationSeconds(parsed);
                            }
                          }}
                          onBlur={() => {
                            const clamped = clampReelDurationSeconds(
                              reelDurationDraft.trim() === ''
                                ? DEFAULT_REEL_DURATION_SECONDS
                                : reelDurationDraft,
                            );
                            setReelDurationSeconds(clamped);
                            setReelDurationDraft(String(clamped));
                          }}
                        />
                      </div>
                      <div className="panel-section">
                        <label className="section-title" htmlFor="auto-reel-audio-select">
                          Audio Track
                        </label>
                        <select
                          id="auto-reel-audio-select"
                          className="channel-handle-input channel-handle-input--select"
                          value={effectiveReelAudioTrackId}
                          disabled={audioTracksQuery.isLoading}
                          data-testid="auto-reel-audio-select"
                          onChange={(e) => setReelAudioTrackId(e.target.value)}
                        >
                          <option value="none">Silent (No Audio)</option>
                          {(audioTracksQuery.data ?? []).map((track) => (
                            <option key={track.id} value={track.id}>
                              {track.label}
                              {track.durationSeconds > 0
                                ? ` (${track.durationSeconds.toFixed(0)}s)`
                                : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <p className="auto-field-hint" data-testid="auto-reel-aspect-lock">
                      Aspect ratio locked to <code>9:16</code> (<code>1080×1920</code> H.264/AAC MP4).
                    </p>
                    {audioTracksQuery.isError && (
                      <div
                        className="publish-warning-box"
                        role="status"
                        data-testid="auto-reel-audio-unavailable"
                      >
                        <AlertTriangle size={14} aria-hidden="true" />
                        <span>
                          Audio track catalog unavailable ({audioTracksQuery.error.message}). Local
                          drafts and Brand Kits remain intact — you can still queue a silent Reel.
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="auto-form-step">
              <div className="auto-form-step-heading">
                <span className="auto-step-number">2</span>
                <div>
                  <h2>Describe the source</h2>
                  <p>Use a GitHub repository or a short topic brief.</p>
                </div>
              </div>
              <div className={isNonRepoFormat ? 'auto-options-grid' : 'panel-section'}>
                <div className="panel-section">
                  <label className="section-title" htmlFor="auto-deck-format-select">Deck Format</label>
                  <select
                    id="auto-deck-format-select"
                    className="channel-handle-input channel-handle-input--select"
                    value={deckFormat}
                    onChange={(e) => {
                      const nextFormat = parseDeckFormat(e.target.value);
                      setDeckFormat(nextFormat);
                      if (isNonRepoDeckFormat(nextFormat)) {
                        setSlideCount((prev) =>
                          Number.isInteger(prev) && prev >= MIN_DECK_SLIDE_COUNT && prev <= MAX_DECK_SLIDE_COUNT
                            ? prev
                            : DEFAULT_NON_REPO_SLIDE_COUNT,
                        );
                      }
                      if (generateMutation.error) {
                        generateMutation.reset();
                      }
                    }}
                  >
                    {DECK_FORMAT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                {isNonRepoFormat && (
                  <div className="panel-section">
                    <label className="section-title" htmlFor="auto-slide-count-select">Target Slides</label>
                    <select
                      id="auto-slide-count-select"
                      className="channel-handle-input channel-handle-input--select"
                      value={String(slideCount)}
                      onChange={(e) => {
                        setSlideCount(parseDeckSlideCount(e.target.value));
                        if (generateMutation.error) {
                          generateMutation.reset();
                        }
                      }}
                    >
                      {SLIDE_COUNT_OPTIONS.map((count) => (
                        <option key={count} value={String(count)}>
                          {count} Slides
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <label className="section-title auto-section-accent" htmlFor="auto-repo-url-input">
                {isNonRepoFormat || mediaFormat === 'REEL' ? 'Topic Brief' : 'GitHub Repository URL'}
              </label>
              <input
                type="text"
                id="auto-repo-url-input"
                className={`channel-handle-input ${apiErrorCode === 'VALIDATION' ? 'auto-input-error' : ''}`}
                value={repoUrl}
                onChange={(e) => {
                  setRepoUrl(e.target.value);
                  if (generateMutation.error) {
                    generateMutation.reset();
                  }
                }}
                placeholder={
                  isNonRepoFormat || mediaFormat === 'REEL'
                    ? 'e.g. Event-driven retries in Go'
                    : 'https://github.com/spf13/cobra'
                }
                autoComplete="off"
                aria-describedby="auto-repo-hint"
                aria-invalid={apiErrorCode === 'VALIDATION'}
              />
              <p id="auto-repo-hint" className="auto-field-hint">
                {isNonRepoFormat || mediaFormat === 'REEL' ? (
                  <>Enter any free-text topic brief — no GitHub URL required.</>
                ) : (
                  <>Accepts full GitHub URLs or <code>owner/repo</code> shorthand.</>
                )}
              </p>

              <div className="auto-options-grid">
                <div className="panel-section">
                  <label className="section-title" htmlFor="auto-pillar-input">Pillar</label>
                  <PillarCombobox
                    id="auto-pillar-input"
                    className="channel-handle-input"
                    value={pillar}
                    options={PILLAR_SUGGESTIONS}
                    onChange={setPillar}
                    placeholder="Go Bites"
                  />
                </div>

                <div className="panel-section">
                  <label className="section-title" htmlFor="auto-tone-select">Tone</label>
                  <select
                    id="auto-tone-select"
                    className="channel-handle-input channel-handle-input--select"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                  >
                    <option value="">Default (Educational)</option>
                    {toneOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            <section className="auto-form-step auto-form-step--action">
              <div className="auto-form-step-heading">
                <span className="auto-step-number">3</span>
                <div>
                  <h2>Generate and review</h2>
                  <p>Your generated slide data will appear in the preview.</p>
                </div>
              </div>
              <div className="auto-action-row">
                {mediaFormat === 'REEL' ? (
                  <button
                    type="submit"
                    id="btn-queue-reel"
                    data-testid="btn-queue-reel"
                    className="btn btn-primary auto-generate-btn"
                    disabled={isQueueingReel}
                    aria-busy={isQueueingReel}
                  >
                    {isQueueingReel ? (
                      <>
                        <Loader2 size={16} className="auto-icon-spin" aria-hidden="true" />
                        Queueing Reel…
                      </>
                    ) : (
                      <>
                        <Film size={16} aria-hidden="true" />
                        Queue Reel (Async)
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="submit"
                    id="btn-generate-json"
                    className="btn btn-primary auto-generate-btn"
                    disabled={isGenerating}
                    aria-busy={isGenerating}
                  >
                    {isGenerating ? (
                      <>
                        <Loader2 size={16} className="auto-icon-spin" aria-hidden="true" />
                        Generating…
                      </>
                    ) : (
                      <>
                        <Sparkles size={16} aria-hidden="true" />
                        Generate JSON
                      </>
                    )}
                  </button>
                )}
                {isGenerating && mediaFormat !== 'REEL' && (
                  <button
                    type="button"
                    id="btn-cancel-generate"
                    className="btn"
                    onClick={handleCancelGenerate}
                  >
                    <X size={14} aria-hidden="true" />
                    Cancel
                  </button>
                )}
              </div>
            </section>

            {mediaFormat === 'REEL' && reelQueueError && (
              <div role="alert" className="auto-status-error" data-testid="auto-reel-queue-error">
                {reelQueueError}
              </div>
            )}
            {mediaFormat === 'REEL' && reelQueueResult && !reelQueueError && (
              <div
                role="status"
                aria-live="polite"
                className="auto-status-ok"
                data-testid="auto-reel-queue-success"
              >
                Queued Reel job <code>#{reelQueueResult.jobId.slice(0, 8)}</code> (9:16,{' '}
                {reelQueueResult.audioTrackId || 'none'}).{' '}
                <Link to={`/queue?jobId=${encodeURIComponent(reelQueueResult.jobId)}`}>
                  Open in Queue →
                </Link>
              </div>
            )}

            {apiError && (
              <div role="alert" className="auto-status-error" data-testid="auto-api-error">
                <div>
                  {apiError}
                  {(data || draftLibrary.activeDraft) && (
                    <> Existing drafts, Brand Kits, and slide edits remain intact.</>
                  )}
                </div>
                {quotaDetails && (
                  <div className="auto-quota-meta" data-testid="auto-quota-details">
                    {quotaDetails.model && (
                      <span className="auto-quota-chip">Model: {quotaDetails.model}</span>
                    )}
                    {quotaDetails.limit !== undefined && (
                      <span className="auto-quota-chip">Limit: {quotaDetails.limit}</span>
                    )}
                    {(retryCountdownSeconds !== null || quotaDetails.retryIn) && (
                      <span className="auto-quota-chip">
                        {retryCountdownSeconds !== null
                          ? retryCountdownSeconds > 0
                            ? `Retry in: ${formatRetryDuration(retryCountdownSeconds)}`
                            : 'Ready to retry'
                          : `Retry in: ${quotaDetails.retryIn}`}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
            {statusMessage && !apiError && (
              <div role="status" aria-live="polite" className="auto-status-ok">
                {statusMessage}
              </div>
            )}
          </form>

          <div className="panel-section">
            <label className="section-title" htmlFor="auto-handle-input">Developer Handle</label>
            <input
              type="text"
              id="auto-handle-input"
              className="channel-handle-input"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="@golang_verse…"
              autoComplete="off"
            />
          </div>

          <div className="panel-section">
            <label className="section-title" htmlFor="auto-header-theme-select">Header Theme Style</label>
            <select
              id="auto-header-theme-select"
              className="channel-handle-input channel-handle-input--select"
              value={headerTheme}
              onChange={(e) => setHeaderTheme(e.target.value)}
            >
              <option value="classic">Classic Dark Pill</option>
              <option value="cyber-glass">Cyber-Glass Floating Island</option>
              <option value="terminal">Command-Line Prompt</option>
              <option value="brutalist">Neo-Brutalist Border</option>
              <option value="minimal-nav">Minimalist IDE Navbar</option>
            </select>
          </div>

          <div className="panel-section">
            <label className="section-title" htmlFor="auto-filename-input">Custom Export Filename (Optional)</label>
            <input
              type="text"
              id="auto-filename-input"
              className="channel-handle-input"
              value={customFileName}
              onChange={(e) => setCustomFileName(e.target.value)}
              placeholder="e.g. cobra_carousel"
              autoComplete="off"
            />
          </div>

          <div className="editor-footer">
            Connected API: <code className="auto-api-badge">{apiBaseUrl}</code>
          </div>
        </aside>

        <main className="preview-area">
          {exportError && (
            <div role="alert" className="alert-banner">
              <span>{exportError}</span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setExportError(null)}
                aria-label="Dismiss export error"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="preview-header">
            <div className="preview-title">
              {!data
                ? 'Slides Preview'
                : deckSlides
                  ? `Slides Preview (${effectiveTotalSlides} Slides · Variable Deck)`
                  : 'Slides Preview (5 Slide System)'}
            </div>

            <div className="view-mode-selector">
              <button
                type="button"
                className={`btn-toggle ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                Grid View
              </button>
              <button
                type="button"
                className={`btn-toggle ${viewMode === 'simulator' ? 'active' : ''}`}
                onClick={() => setViewMode('simulator')}
              >
                Instagram Swiper
              </button>
            </div>

            <AspectRatioToggle
              value={aspectRatio}
              onChange={handleAspectRatioChange}
              disabled={isExporting}
              allowedRatios={
                mediaFormat === 'STORY' || mediaFormat === 'REEL'
                  ? ['9:16']
                  : mediaFormat === 'SINGLE_IMAGE'
                    ? ['1:1', '4:5']
                    : ['1:1', '4:5', '9:16']
              }
              lockedRatio={mediaFormat === 'STORY' || mediaFormat === 'REEL' ? '9:16' : null}
            />

            {aspectRatio === '9:16' && (
              <button
                type="button"
                className={`btn btn-sm btn-safe-zone${showSafeZone ? ' is-active' : ''}`}
                aria-pressed={showSafeZone}
                data-testid="auto-btn-toggle-safe-zone"
                title="Toggle 250px Story safe-zone guides (always stripped on export)"
                onClick={() => setShowSafeZone((prev) => !prev)}
              >
                {showSafeZone ? 'Safe Zone: ON' : 'Safe Zone: OFF'}
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              data-testid="auto-btn-export-jpeg"
              disabled={isExporting || !data}
              onClick={() => exportSingleSlideJpeg(effectiveActiveSlide)}
              title="Export active slide as sRGB JPEG (<= 8 MB, chrome-free)"
            >
              Export JPEG
            </button>

            <div className="view-controls">
              <select
                id="auto-download-single-select"
                className="btn-select"
                aria-label="Download single slide"
                disabled={isExporting || !data}
                onChange={(e) => {
                  if (e.target.value) {
                    exportSingleSlide(parseInt(e.target.value, 10));
                    e.target.value = '';
                  }
                }}
              >
                <option value="">Download Single Slide (PNG)…</option>
                {deckSlides ? (
                  deckSlides.map((block, idx) => (
                    <option key={block.id ?? `${block.type}-${idx}`} value={String(idx + 1)}>
                      Slide {idx + 1} ({SLIDE_BLOCK_META[block.type].label})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="1">Slide 1 (GitHub Repo Card)</option>
                    <option value="2">Slide 2 (Problem &amp; Solution)</option>
                    <option value="3">Slide 3 (Simplicity: Before / After)</option>
                    <option value="4">Slide 4 (Integration Highlights)</option>
                    <option value="5">Slide 5 (Get Started &amp; CTAs)</option>
                  </>
                )}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setIsScalingActive((prev) => !prev)}
                disabled={!data}
              >
                {isScalingActive
                  ? `Toggle Actual Size (${formatSlideDimensions(aspectRatio)})`
                  : 'Toggle Fit to Screen'}
              </button>
            </div>
          </div>

          <section className="auto-review-grid" aria-label="Generated content review">
            <div className="auto-library-panel">
              <div className="auto-library-panel-heading">
                <span className="section-title">Project Context</span>
                <p>Restore a draft or apply a saved Brand Kit before finalizing.</p>
              </div>
              <DraftLibraryBar
                drafts={draftLibrary.drafts}
                activeDraft={draftLibrary.activeDraft}
                isDirty={isDirty}
                isLoading={draftLibrary.isLoading}
                isSaving={draftLibrary.isSaving}
                storeError={draftLibrary.storeError}
                isCorrupt={draftLibrary.isCorrupt}
                statusNotice={draftLibrary.statusNotice}
                hasJsonError={Boolean(jsonError)}
                hasValidData={Boolean(data) && !jsonError}
                defaultDraftName={deriveDefaultDraftName({
                  data,
                  topic: repoUrl.trim() || undefined,
                  fallback: 'Auto Carousel',
                })}
                onSave={handleSaveActiveDraft}
                onSaveAsNew={handleSaveAsNewDraft}
                onRenameDraft={async (id, name) => {
                  await draftLibrary.renameDraft(id, name);
                }}
                onDuplicateDraft={async (id) => {
                  await draftLibrary.duplicateDraft(id);
                }}
                onDeleteDraft={draftLibrary.deleteDraft}
                onOpenDraft={handleOpenDraft}
                onRefresh={draftLibrary.refreshDrafts}
                onResetCorruptStore={draftLibrary.resetCorruptStore}
                onDismissError={draftLibrary.clearStoreError}
              />

              <BrandKitBar
                kits={brandKits.kits}
                activeKit={brandKits.activeKit}
                isLoading={brandKits.isLoading}
                isSaving={brandKits.isSaving}
                storeError={brandKits.storeError}
                isCorrupt={brandKits.isCorrupt}
                statusNotice={brandKits.statusNotice}
                apiOffline={instaApiStatus.isApiOffline}
                isCheckingApi={instaApiStatus.isCheckingApi}
                onRetryApi={() => void instaApiStatus.recheckApi()}
                onDismissApiOffline={instaApiStatus.dismissApiOffline}
                onSelectKit={(id) => void handleSelectBrandKit(id)}
                onCreateKit={async (input) => {
                  const created = await brandKits.createKit(input);
                  if (draftLibrary.activeDraft) {
                    const attached = await draftLibrary.attachBrandKitToActiveDraft(created.id);
                    if (attached) setHandle(created.handle);
                  } else {
                    setHandle(created.handle);
                  }
                  return created;
                }}
                onUpdateKit={async (id, input) => {
                  const updated = await brandKits.updateKit(id, input);
                  setHandle(updated.handle);
                  return updated;
                }}
                onDuplicateKit={brandKits.duplicateKit}
                onDeleteKit={async (id) => {
                  const result = await brandKits.deleteKit(id);
                  if (draftLibrary.activeDraft?.brandKitId === result.deletedId) {
                    await draftLibrary.attachBrandKitToActiveDraft(
                      result.nextActiveKitId === DEFAULT_BRAND_KIT_ID ? null : result.nextActiveKitId,
                    );
                  }
                  if (brandKits.activeKit.id === result.deletedId) {
                    setHandle(result.nextActiveKit.handle);
                  }
                  return result;
                }}
                onResetCorruptStore={brandKits.resetCorruptStore}
                onDismissError={brandKits.clearStoreError}
              />
            </div>

            <div className="auto-slide-content-panel">
              <TabbedSlideEditor
                idPrefix="auto"
                jsonTextareaId="auto-json-input"
                editorMode={editorMode}
                onEditorModeChange={handleEditorModeChange}
                activeSlideTab={activeSlideTab}
                onActiveSlideTabChange={setActiveSlideTab}
                data={data}
                onDataChange={handleDataChange}
                jsonInput={jsonInput}
                onJsonInputChange={handleJsonInputChange}
                onRepairJson={handleRepairJson}
                jsonError={jsonError}
                jsonPlaceholder="Click Generate JSON above or paste slide JSON here…"
                copyError={copyError}
                lintWarnings={lintWarnings}
                headerActions={
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleCopyJson}
                      disabled={!jsonInput.trim()}
                    >
                      {isJsonCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                      {isJsonCopied ? 'Copied!' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={handleClearJson}
                      disabled={!jsonInput.trim()}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      Clear
                    </button>
                  </>
                }
              />
            </div>

            {(safeCaption || formattedHashtags) && (
              <div className="auto-meta-card auto-caption-panel">
                <div className="panel-label-row">
                  <div>
                    <span className="section-title">Caption &amp; Hashtags</span>
                    <p>Ready-to-post copy for the generated carousel.</p>
                  </div>
                  <button type="button" className="btn btn-sm" onClick={handleCopyCaption}>
                    {isCaptionCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                    {isCaptionCopied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                {safeCaption && <p className="auto-caption-text">{safeCaption}</p>}
                {formattedHashtags && <p className="auto-hashtags-text">{formattedHashtags}</p>}
              </div>
            )}
          </section>

          {!data ? (
            <div className="auto-empty-state">
              <div className="auto-empty-badge">insta-api • /api/v1/carousels/json</div>
              <h2 className="auto-empty-title">Ready to generate your carousel</h2>
              <p className="auto-empty-desc">
                {isNonRepoFormat ? (
                  <>
                    Enter a topic brief in the Generator panel, choose a target slide count, and click{' '}
                    <strong>Generate JSON</strong>. The generated <code>SlideBlock[]</code> deck will populate{' '}
                    <strong>Slide Content</strong> and the reorderable <strong>Deck Strip</strong> here.
                  </>
                ) : (
                  <>
                    Enter a GitHub repository URL in the Generator panel and click{' '}
                    <strong>Generate JSON</strong>. The generated payload will automatically populate{' '}
                    <strong>Slide Content</strong> (<strong>Form</strong> / <strong>Raw JSON</strong>) and render all 5 slides here.
                  </>
                )}
              </p>
            </div>
          ) : (
            <>
              <SlideStripBar
                slides={stripSlides}
                activeSlideIndex={Math.min(
                  Math.max(0, (viewMode === 'simulator' ? effectiveActiveSlide : activeSlideTab) - 1),
                  Math.max(0, stripSlides.length - 1),
                )}
                isLoading={draftLibrary.isLoading}
                jsonError={jsonError}
                lintWarnings={lintWarnings}
                onSelectSlide={handleSelectStripSlide}
                onAddSlide={handleAddSlide}
                onDuplicateSlide={handleDuplicateSlide}
                onDeleteSlide={handleDeleteSlide}
                onMoveSlide={handleMoveSlide}
              />

              {viewMode === 'simulator' && (
                <div className="simulator-navigation">
                  <button
                    type="button"
                    className="btn-nav"
                    disabled={effectiveActiveSlide === 1}
                    onClick={() => setActiveSlide((prev) => Math.max(1, Math.min(prev, effectiveTotalSlides) - 1))}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    Prev
                  </button>
                  <div className="simulator-center">
                    <span className="simulator-indicator">
                      Slide {effectiveActiveSlide} of {effectiveTotalSlides}
                    </span>
                    <div className="simulator-dots" role="tablist" aria-label="Slide selector">
                      {Array.from({ length: effectiveTotalSlides }, (_, idx) => {
                        const num = idx + 1;
                        return (
                          <button
                            key={num}
                            type="button"
                            role="tab"
                            aria-selected={effectiveActiveSlide === num}
                            aria-label={`Go to slide ${num}`}
                            className={`simulator-dot ${effectiveActiveSlide === num ? 'active' : ''}`}
                            onClick={() => setActiveSlide(num)}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-nav"
                    disabled={effectiveActiveSlide === effectiveTotalSlides}
                    onClick={() => setActiveSlide((prev) => Math.min(effectiveTotalSlides, prev + 1))}
                  >
                    Next
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              )}

              <ErrorBoundary resetKey={data}>
                <div
                  className={`carousel-grid ${viewMode === 'simulator' ? 'simulator-layout' : ''} ${!isScalingActive ? 'actual-size-grid' : ''}`}
                  id="auto-carousel-container"
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                >
                  {deckSlides ? (
                    deckSlides.map((block, idx) => {
                      const num = idx + 1;
                      return (
                        <div
                          key={block.id ?? `${block.type}-${idx}`}
                          className={`slide-slot ${isSlideHidden(num) ? 'hidden-slide' : ''}`}
                          aria-hidden={isSlideHidden(num) || undefined}
                          inert={isSlideHidden(num)}
                        >
                          <SlideBlockRenderer
                            block={block}
                            slideNumber={num}
                            totalSlides={effectiveTotalSlides}
                            headerTheme={headerTheme}
                            handle={handle}
                            isScalingActive={isScalingActive}
                            aspectRatio={aspectRatio}
                            showSafeZone={showSafeZone}
                            brandTokens={brandKits.activeTokens}
                            isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                            exportSingleSlide={exportSingleSlide}
                            onOverflowChange={handleOverflowChange}
                          />
                        </div>
                      );
                    })
                  ) : (
                    <>
                      <div
                        className={`slide-slot ${isSlideHidden(1) ? 'hidden-slide' : ''}`}
                        aria-hidden={isSlideHidden(1) || undefined}
                        inert={isSlideHidden(1)}
                      >
                        <Slide1
                          slideData={data.slide1}
                          headerTheme={headerTheme}
                          handle={handle}
                          isScalingActive={isScalingActive}
                          aspectRatio={aspectRatio}
                          showSafeZone={showSafeZone}
                          brandTokens={brandKits.activeTokens}
                          isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                          exportSingleSlide={exportSingleSlide}
                          onOverflowChange={handleOverflowChange}
                        />
                      </div>

                      <div
                        className={`slide-slot ${isSlideHidden(2) ? 'hidden-slide' : ''}`}
                        aria-hidden={isSlideHidden(2) || undefined}
                        inert={isSlideHidden(2)}
                      >
                        <Slide2
                          slideData={data.slide2}
                          handle={handle}
                          isScalingActive={isScalingActive}
                          aspectRatio={aspectRatio}
                          showSafeZone={showSafeZone}
                          brandTokens={brandKits.activeTokens}
                          isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                          exportSingleSlide={exportSingleSlide}
                          onOverflowChange={handleOverflowChange}
                        />
                      </div>

                      <div
                        className={`slide-slot ${isSlideHidden(3) ? 'hidden-slide' : ''}`}
                        aria-hidden={isSlideHidden(3) || undefined}
                        inert={isSlideHidden(3)}
                      >
                        <Slide3
                          slideData={data.slide3}
                          handle={handle}
                          isScalingActive={isScalingActive}
                          aspectRatio={aspectRatio}
                          showSafeZone={showSafeZone}
                          brandTokens={brandKits.activeTokens}
                          isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                          exportSingleSlide={exportSingleSlide}
                          onOverflowChange={handleOverflowChange}
                        />
                      </div>

                      <div
                        className={`slide-slot ${isSlideHidden(4) ? 'hidden-slide' : ''}`}
                        aria-hidden={isSlideHidden(4) || undefined}
                        inert={isSlideHidden(4)}
                      >
                        <Slide4
                          slideData={data.slide4}
                          handle={handle}
                          isScalingActive={isScalingActive}
                          aspectRatio={aspectRatio}
                          showSafeZone={showSafeZone}
                          brandTokens={brandKits.activeTokens}
                          isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                          exportSingleSlide={exportSingleSlide}
                          onOverflowChange={handleOverflowChange}
                        />
                      </div>

                      <div
                        className={`slide-slot ${isSlideHidden(5) ? 'hidden-slide' : ''}`}
                        aria-hidden={isSlideHidden(5) || undefined}
                        inert={isSlideHidden(5)}
                      >
                        <Slide5
                          slideData={data.slide5}
                          handle={handle}
                          isScalingActive={isScalingActive}
                          aspectRatio={aspectRatio}
                          showSafeZone={showSafeZone}
                          brandTokens={brandKits.activeTokens}
                          isCustomBrandKit={brandKits.activeKit.id !== DEFAULT_BRAND_KIT_ID}
                          exportSingleSlide={exportSingleSlide}
                          onOverflowChange={handleOverflowChange}
                        />
                      </div>
                    </>
                  )}
                </div>
              </ErrorBoundary>
            </>
          )}
        </main>
      </div>
      <ConfirmDialog
        isOpen={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        message={pendingConfirm?.message ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        tone="danger"
        onConfirm={() => pendingConfirm?.onConfirm()}
        onCancel={() => {
          if (pendingConfirm?.onCancel) {
            pendingConfirm.onCancel();
          } else {
            confirmResolverRef.current?.(false);
            confirmResolverRef.current = null;
            setPendingConfirm(null);
          }
        }}
      />
    </div>
  );
}
