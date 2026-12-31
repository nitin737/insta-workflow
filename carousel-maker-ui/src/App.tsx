import { useState, useEffect, useCallback, useMemo, useRef, type ChangeEvent, type TouchEvent } from 'react';
import { jsonrepair } from 'jsonrepair';
import ConfirmDialog from './components/ConfirmDialog';

// Constants & Types
import { presets } from './constants/presets';
import { generateSystemPrompt } from './constants/prompt';
import type { CarouselData } from './types/carousel';

// Helpers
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
} from './utils/exportCarousel';
import {
  DEFAULT_EDITOR_MODE,
  parseEditorMode,
  parseStrictCarouselObject,
  type EditorMode,
} from './utils/slideFormHelpers';

import {
  DEFAULT_ASPECT_RATIO,
  formatSlideDimensions,
  getSlideDimensions,
  parseAspectRatio,
  type AspectRatio,
} from './utils/slideHelpers';
import { lintCarouselBeforePublish } from './utils/publishLinter';
import {
  createCaptionVariants,
  createSlideRevision,
  type CaptionVariant,
  type SlideRevisionMode,
} from './services/instaApi';
import {
  applyRevisedSlideBlock,
  formatVariantHashtagsInput,
  mergeRevisedSlideFields,
  resolveActiveSlideTarget,
  resolveNeighborContext,
  resolveSlideTopic,
} from './utils/slideAiHelpers';

// Subcomponents
import Header from './components/Header';
import EditorPanel from './components/EditorPanel';
import ErrorBoundary from './components/ErrorBoundary';
import AspectRatioToggle from './components/AspectRatioToggle';
import BrandKitBar from './components/BrandKitBar';
import PublishToInstagramAction from './components/PublishToInstagramAction';
import DraftLibraryBar from './components/DraftLibraryBar';
import SlideStripBar from './components/SlideStripBar';
import SsrPreviewModal from './components/SsrPreviewModal';
import { useBrandKits } from './hooks/useBrandKits';
import { useDraftLibrary } from './hooks/useDraftLibrary';
import { useInstaApiStatus } from './hooks/useInstaApiStatus';
import { DEFAULT_BRAND_KIT, DEFAULT_BRAND_KIT_ID, type BrandKit } from './utils/brandKitStore';
import {
  computeDraftSignature,
  deriveDefaultDraftName,
  type CarouselDraft,
  type DraftWorkspaceSnapshot,
} from './utils/draftStore';

// Slides
import Slide1 from './components/Slides/Slide1';
import Slide2 from './components/Slides/Slide2';
import Slide3 from './components/Slides/Slide3';
import Slide4 from './components/Slides/Slide4';
import Slide5 from './components/Slides/Slide5';
import SlideBlockRenderer from './components/Slides/SlideBlockRenderer';
import {
  SAMPLE_VARIABLE_DECK_6_SLIDES,
  SLIDE_BLOCK_META,
  SLIDE_BLOCK_TYPES,
  appendSlideBlock,
  deleteSlideBlockAt,
  duplicateSlideBlockAt,
  hasVariableSlides,
  moveSlideBlock,
  resolveDeckSlides,
} from './utils/slideBlockAdapter';

const STORAGE_KEYS = {
  handle: 'carousel-maker-ui:handle',
  headerTheme: 'carousel-maker-ui:headerTheme',
  customFileName: 'carousel-maker-ui:customFileName',
  selectedPreset: 'carousel-maker-ui:selectedPreset',
  jsonInput: 'carousel-maker-ui:jsonInput',
  aspectRatio: 'carousel-maker-ui:aspectRatio',
  editorMode: 'carousel-maker-ui:editorMode',
  activeDraftId: 'carousel-maker-ui:activeDraftId',
  activeBrandKitId: 'carousel-maker-ui:activeBrandKitId',
} as const;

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

const typedPresets: Record<string, CarouselData> = {
  ...presets,
  variable_6_slide: SAMPLE_VARIABLE_DECK_6_SLIDES,
};

const PRESET_OPTIONS = Object.entries(typedPresets).map(([key, preset]) => {
  if (key === 'variable_6_slide') {
    return {
      key,
      label: 'RiverFlow — Variable Deck (6 Slides + Diagram)',
    };
  }
  const title = preset.slide1?.bigTitle || key;
  const shortDesc = preset.slide1?.repo ? `${preset.slide1.owner}/${preset.slide1.repo}` : '';
  return {
    key,
    label: shortDesc ? `${title} — ${shortDesc}` : title,
  };
});

export default function App() {
  const [selectedPreset, setSelectedPreset] = useState<string>(() => {
    const saved = readStorage(STORAGE_KEYS.selectedPreset, 'cobra');
    return typedPresets[saved] ? saved : 'cobra';
  });

  const [jsonInput, setJsonInput] = useState<string>(() => {
    const saved = readStorage(STORAGE_KEYS.jsonInput, '');
    return saved || JSON.stringify(presets.cobra, null, 2);
  });

  const [data, setData] = useState<CarouselData>(() => {
    const saved = readStorage(STORAGE_KEYS.jsonInput, '');
    if (saved) {
      try {
        return parseStrictCarouselObject(saved);
      } catch {
        return presets.cobra;
      }
    }
    return presets.cobra;
  });

  const [isPromptCopied, setIsPromptCopied] = useState(false);
  const [isCaptionCopied, setIsCaptionCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [captionCopyError, setCaptionCopyError] = useState<string | null>(null);
  const [handle, setHandle] = useState<string>(() => readStorage(STORAGE_KEYS.handle, '@golang_verse'));
  const [repoLink, setRepoLink] = useState('');
  const [headerTheme, setHeaderTheme] = useState<string>(() => readStorage(STORAGE_KEYS.headerTheme, 'classic'));
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(() =>
    parseAspectRatio(readStorage(STORAGE_KEYS.aspectRatio, DEFAULT_ASPECT_RATIO)),
  );
  const [showSafeZone, setShowSafeZone] = useState<boolean>(() =>
    parseAspectRatio(readStorage(STORAGE_KEYS.aspectRatio, DEFAULT_ASPECT_RATIO)) === '9:16',
  );
  const [jsonError, setJsonError] = useState<string | null>(() => {
    const saved = readStorage(STORAGE_KEYS.jsonInput, '');
    if (!saved.trim()) return null;
    try {
      parseStrictCarouselObject(saved);
      return null;
    } catch (err: unknown) {
      return err instanceof Error ? err.message : 'Invalid JSON.';
    }
  });
  const [editorMode, setEditorMode] = useState<EditorMode>(() => {
    const saved = readStorage(STORAGE_KEYS.jsonInput, '');
    if (saved.trim()) {
      try {
        parseStrictCarouselObject(saved);
      } catch {
        return 'json';
      }
    }
    return parseEditorMode(readStorage(STORAGE_KEYS.editorMode, DEFAULT_EDITOR_MODE));
  });
  const [activeSlideTab, setActiveSlideTab] = useState<number>(1);
  const [isScalingActive, setIsScalingActive] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'simulator'>('grid');
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('preview');
  const [activeSlide, setActiveSlide] = useState(1);
  const [exportError, setExportError] = useState<string | null>(null);
  const [customFileName, setCustomFileName] = useState<string>(() => readStorage(STORAGE_KEYS.customFileName, ''));
  const [hashtagsText, setHashtagsText] = useState<string>(() => formatHashtags(data.hashtags));
  const [exportingFormat, setExportingFormat] = useState<ExportBundleFormat | null>(null);
  const [exportedFormat, setExportedFormat] = useState<ExportBundleFormat | null>(null);
  const [isSingleExporting, setIsSingleExporting] = useState(false);
  const [overflowBySlide, setOverflowBySlide] = useState<Record<number, boolean>>({});
  const [isSsrPreviewOpen, setIsSsrPreviewOpen] = useState(false);
  const [isRevisingSlide, setIsRevisingSlide] = useState(false);
  const [slideRevisionMode, setSlideRevisionMode] = useState<SlideRevisionMode | null>(null);
  const [slideRevisionError, setSlideRevisionError] = useState<string | null>(null);
  const [slideRevisionWarnings, setSlideRevisionWarnings] = useState<string[]>([]);
  const [isGeneratingCaptionVariants, setIsGeneratingCaptionVariants] = useState(false);
  const [captionVariants, setCaptionVariants] = useState<CaptionVariant[]>([]);
  const [captionVariantsError, setCaptionVariantsError] = useState<string | null>(null);
  const slideRevisionReqIdRef = useRef(0);
  const captionVariantsReqIdRef = useRef(0);

  const invalidateSlideRevision = useCallback(() => {
    slideRevisionReqIdRef.current += 1;
    setIsRevisingSlide(false);
    setSlideRevisionMode(null);
    setSlideRevisionError(null);
    setSlideRevisionWarnings([]);
  }, []);

  const invalidateCaptionVariants = useCallback(() => {
    captionVariantsReqIdRef.current += 1;
    setIsGeneratingCaptionVariants(false);
    setCaptionVariants([]);
    setCaptionVariantsError(null);
  }, []);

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
  const latestJsonInputRef = useRef(jsonInput);
  const touchStartX = useRef<number | null>(null);

  const draftLibrary = useDraftLibrary({
    routeSource: 'classic',
    activeDraftStorageKey: STORAGE_KEYS.activeDraftId,
  });

  const brandKits = useBrandKits({
    activeKitStorageKey: STORAGE_KEYS.activeBrandKitId,
    draftBrandKitId: draftLibrary.activeDraft ? draftLibrary.activeDraft.brandKitId : undefined,
  });

  const instaApiStatus = useInstaApiStatus();

  useEffect(() => {
    latestJsonInputRef.current = jsonInput;
  }, [jsonInput]);

  useEffect(() => {
    return () => {
      writeStorage(STORAGE_KEYS.jsonInput, latestJsonInputRef.current);
      if (exportedTimerRef.current !== null) {
        window.clearTimeout(exportedTimerRef.current);
      }
    };
  }, []);

  const currentSnapshot = useMemo<DraftWorkspaceSnapshot>(
    () => ({
      data,
      aspectRatio,
      handle,
      headerTheme,
      customFileName,
    }),
    [aspectRatio, customFileName, data, handle, headerTheme],
  );

  const isDirty = useMemo(() => {
    if (jsonError) return true;
    if (draftLibrary.activeDraft) {
      return (
        computeDraftSignature(currentSnapshot) !==
        computeDraftSignature({
          data: draftLibrary.activeDraft.data,
          aspectRatio: draftLibrary.activeDraft.aspectRatio,
          handle: draftLibrary.activeDraft.handle,
          headerTheme: draftLibrary.activeDraft.headerTheme,
          customFileName: draftLibrary.activeDraft.customFileName,
        })
      );
    }
    const presetJson = typedPresets[selectedPreset]
      ? JSON.stringify(typedPresets[selectedPreset], null, 2)
      : '';
    return jsonInput !== presetJson;
  }, [currentSnapshot, draftLibrary.activeDraft, jsonError, jsonInput, selectedPreset]);

  // Persist user preferences
  useEffect(() => writeStorage(STORAGE_KEYS.handle, handle), [handle]);
  useEffect(() => writeStorage(STORAGE_KEYS.headerTheme, headerTheme), [headerTheme]);
  useEffect(() => writeStorage(STORAGE_KEYS.customFileName, customFileName), [customFileName]);
  useEffect(() => writeStorage(STORAGE_KEYS.selectedPreset, selectedPreset), [selectedPreset]);
  useEffect(() => writeStorage(STORAGE_KEYS.aspectRatio, aspectRatio), [aspectRatio]);

  // Debounce draft JSON persistence to avoid thrashing localStorage on every keystroke
  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeStorage(STORAGE_KEYS.jsonInput, jsonInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [jsonInput]);

  const deckSlides = useMemo(
    () => (hasVariableSlides(data) ? resolveDeckSlides(data) : null),
    [data],
  );
  const stripSlides = useMemo(() => deckSlides ?? resolveDeckSlides(data), [data, deckSlides]);
  const isEmptyDeck = stripSlides.length === 0;
  const effectiveTotalSlides = isEmptyDeck ? 0 : deckSlides ? deckSlides.length : TOTAL_SLIDES;
  const effectiveActiveSlide = isEmptyDeck
    ? 1
    : Math.min(Math.max(1, activeSlide), effectiveTotalSlides);

  const applyDeckMutation = (nextData: CarouselData, nextIndex: number) => {
    if (jsonError) return;
    invalidateSlideRevision();
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
    setJsonError(null);
    setActiveSlide(nextIndex + 1);
    setActiveSlideTab(nextIndex + 1);
  };

  const handleSelectStripSlide = (slideNumber: number) => {
    invalidateSlideRevision();
    setActiveSlide(slideNumber);
    setActiveSlideTab(slideNumber);
  };

  const handleAddSlide = (type: Parameters<typeof appendSlideBlock>[1]) => {
    const { data: nextData, nextIndex } = appendSlideBlock(data, type);
    applyDeckMutation(nextData, nextIndex);
  };

  const handleDuplicateSlide = (index: number) => {
    const { data: nextData, nextIndex } = duplicateSlideBlockAt(data, index);
    applyDeckMutation(nextData, nextIndex);
  };

  const handleDeleteSlide = (index: number) => {
    if (stripSlides.length <= 1) return;
    const { data: nextData, nextIndex } = deleteSlideBlockAt(data, index);
    applyDeckMutation(nextData, nextIndex);
  };

  const handleMoveSlide = (fromIndex: number, toIndex: number) => {
    const { data: nextData, nextIndex } = moveSlideBlock(data, fromIndex, toIndex);
    applyDeckMutation(nextData, nextIndex);
  };

  // Keyboard navigation in Instagram Swiper mode
  useEffect(() => {
    if (viewMode !== 'simulator') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setActiveSlide((prev) => Math.max(1, prev - 1));
      } else if (e.key === 'ArrowRight') {
        setActiveSlide((prev) => Math.min(effectiveTotalSlides, prev + 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveTotalSlides, viewMode]);

  const handleEditorModeChange = (mode: EditorMode) => {
    setEditorMode(mode);
    writeStorage(STORAGE_KEYS.editorMode, mode);
  };

  const handleDataChange = (nextData: CarouselData) => {
    invalidateSlideRevision();
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
    setHashtagsText(formatHashtags(nextData.hashtags));
    setJsonError(null);
  };

  const handleJsonInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    invalidateSlideRevision();
    const value = e.target.value;
    setJsonInput(value);
    try {
      const parsed = parseStrictCarouselObject(value);
      const nextCount = hasVariableSlides(parsed) ? resolveDeckSlides(parsed).length : TOTAL_SLIDES;
      setData(parsed);
      setHashtagsText(formatHashtags(parsed.hashtags));
      setJsonError(null);
      setActiveSlide((prev) => Math.min(Math.max(1, prev), nextCount));
      setActiveSlideTab((prev) => Math.min(Math.max(1, prev), nextCount));
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  const handleRepairJson = () => {
    invalidateSlideRevision();
    try {
      const repaired = jsonrepair(jsonInput);
      const parsed = parseStrictCarouselObject(repaired);
      const nextCount = hasVariableSlides(parsed) ? resolveDeckSlides(parsed).length : TOTAL_SLIDES;
      const formatted = JSON.stringify(parsed, null, 2);
      setJsonInput(formatted);
      setData(parsed);
      setHashtagsText(formatHashtags(parsed.hashtags));
      setJsonError(null);
      setActiveSlide((prev) => Math.min(Math.max(1, prev), nextCount));
      setActiveSlideTab((prev) => Math.min(Math.max(1, prev), nextCount));
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? `Repair failed: ${err.message}` : 'Unable to repair JSON.');
    }
  };

  const applyPreset = (presetKey: string) => {
    const presetData = typedPresets[presetKey];
    if (!presetData) return;
    invalidateSlideRevision();
    invalidateCaptionVariants();
    setSelectedPreset(presetKey);
    setJsonInput(JSON.stringify(presetData, null, 2));
    setData(presetData);
    setHashtagsText(formatHashtags(presetData.hashtags));
    setJsonError(null);
    setActiveSlide(1);
    setActiveSlideTab(1);
    draftLibrary.clearActiveDraft();
  };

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
    invalidateSlideRevision();
    invalidateCaptionVariants();
    const formatted = JSON.stringify(loaded.data, null, 2);
    latestJsonInputRef.current = formatted;
    writeStorage(STORAGE_KEYS.jsonInput, formatted);
    setData(loaded.data);
    setJsonInput(formatted);
    setHashtagsText(formatHashtags(loaded.data.hashtags));
    setAspectRatio(loaded.aspectRatio);
    setHandle(loaded.handle);
    setHeaderTheme(loaded.headerTheme);
    setCustomFileName(loaded.customFileName ?? '');
    brandKits.selectKitId(loaded.brandKitId ?? DEFAULT_BRAND_KIT_ID);
    setJsonError(null);
    setActiveSlide(1);
    setActiveSlideTab(1);
    setMobileTab('preview');
    return true;
  };

  const handleSaveActiveDraft = async () => {
    if (jsonError) return;
    await draftLibrary.updateActiveDraft(
      currentSnapshot,
      brandKits.activeKit.id === DEFAULT_BRAND_KIT_ID ? null : brandKits.activeKit.id,
    );
  };

  const handleSaveAsNewDraft = async (name: string) => {
    if (jsonError) return;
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

  const handleCaptionChange = (value: string) => {
    if (jsonError) return;
    invalidateSlideRevision();
    const nextData: CarouselData = { ...data };
    if (value.length > 0) {
      nextData.caption = value;
    } else {
      delete nextData.caption;
    }
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
  };

  const handleHashtagsChange = (value: string) => {
    if (jsonError) return;
    invalidateSlideRevision();
    setHashtagsText(value);
    const parsedTags = parseHashtagsInput(value);
    const nextData: CarouselData = { ...data };
    if (parsedTags.length > 0) {
      nextData.hashtags = parsedTags;
    } else {
      delete nextData.hashtags;
    }
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
  };

  const handleActiveSlideTabChange = (nextTab: number) => {
    invalidateSlideRevision();
    setActiveSlideTab(nextTab);
  };

  const handleReviseActiveSlide = async (mode: SlideRevisionMode, instruction?: string) => {
    if (jsonError) return;
    const target = resolveActiveSlideTarget(data, activeSlideTab);
    if (!target) {
      setSlideRevisionError('No active slide is available to revise.');
      return;
    }
    const reqId = ++slideRevisionReqIdRef.current;
    const targetIndex = target.index;
    const targetType = target.block.type;
    const topic = resolveSlideTopic(data, repoLink);
    const neighborContext = resolveNeighborContext(target.slides, targetIndex);

    setIsRevisingSlide(true);
    setSlideRevisionMode(mode);
    setSlideRevisionError(null);
    setSlideRevisionWarnings([]);

    try {
      const response = await createSlideRevision({
        mode,
        slide: target.block,
        topic,
        instruction,
        neighborContext,
      });
      if (slideRevisionReqIdRef.current !== reqId) return;
      if (response.slide.type !== targetType) {
        setSlideRevisionError(
          `Revision returned mismatched slide type '${response.slide.type}' (expected '${targetType}'). Current slide left unchanged.`,
        );
        return;
      }
      const mergedSlide = mergeRevisedSlideFields(target.block, response.slide);
      const nextData = applyRevisedSlideBlock(data, targetIndex, mergedSlide);
      setData(nextData);
      setJsonInput(JSON.stringify(nextData, null, 2));
      setSlideRevisionWarnings(response.warnings);
    } catch (err: unknown) {
      if (slideRevisionReqIdRef.current !== reqId) return;
      const message = err instanceof Error ? err.message : 'Failed to revise slide.';
      setSlideRevisionError(message);
    } finally {
      if (slideRevisionReqIdRef.current === reqId) {
        setIsRevisingSlide(false);
        setSlideRevisionMode(null);
      }
    }
  };

  const handleGenerateCaptionVariants = async () => {
    if (jsonError) return;
    if (stripSlides.length === 0) {
      setCaptionVariantsError('Add at least one slide before generating caption variants.');
      return;
    }
    const reqId = ++captionVariantsReqIdRef.current;
    const topic = resolveSlideTopic(data, repoLink);
    const currentCaption = typeof data.caption === 'string' && data.caption.trim()
      ? data.caption.trim().slice(0, 2200)
      : undefined;

    setIsGeneratingCaptionVariants(true);
    setCaptionVariantsError(null);

    try {
      const response = await createCaptionVariants({
        topic,
        slides: stripSlides.slice(0, 10),
        currentCaption,
      });
      if (captionVariantsReqIdRef.current !== reqId) return;
      setCaptionVariants(response.variants);
    } catch (err: unknown) {
      if (captionVariantsReqIdRef.current !== reqId) return;
      const message = err instanceof Error ? err.message : 'Failed to generate caption variants.';
      setCaptionVariantsError(message);
    } finally {
      if (captionVariantsReqIdRef.current === reqId) {
        setIsGeneratingCaptionVariants(false);
      }
    }
  };

  const handleApplyCaptionVariant = (variant: CaptionVariant) => {
    if (jsonError) return;
    invalidateSlideRevision();
    const formattedTags = formatVariantHashtagsInput(variant.hashtags);
    const parsedTags = parseHashtagsInput(formattedTags);
    const nextData: CarouselData = { ...data, caption: variant.caption };
    if (parsedTags.length > 0) {
      nextData.hashtags = parsedTags;
    } else {
      delete nextData.hashtags;
    }
    setHashtagsText(formattedTags);
    setData(nextData);
    setJsonInput(JSON.stringify(nextData, null, 2));
    setCaptionVariantsError(null);
  };

  const captionText = typeof data.caption === 'string' ? data.caption : '';
  const combinedPostText = buildCaptionText(data.caption, data.hashtags);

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

  const lintWarnings = useMemo(
    () =>
      lintCarouselBeforePublish({
        mediaFormat: 'CAROUSEL',
        caption: captionText,
        hashtags: parseHashtagsInput(hashtagsText),
        slides: stripSlides,
        overflowBySlide: activeOverflowBySlide,
      }),
    [activeOverflowBySlide, captionText, hashtagsText, stripSlides],
  );

  const handleCopyCaption = () => {
    if (!combinedPostText) return;
    setCaptionCopyError(null);
    if (!navigator.clipboard?.writeText) {
      setCaptionCopyError('Clipboard API is unavailable in this browser context.');
      return;
    }
    navigator.clipboard.writeText(combinedPostText).then(() => {
      setIsCaptionCopied(true);
      window.setTimeout(() => setIsCaptionCopied(false), 2000);
    }).catch((err: unknown) => {
      console.error('Failed to copy caption:', err);
      setCaptionCopyError('Could not copy caption. Check clipboard permissions.');
    });
  };

  const handlePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const presetKey = e.target.value;
    if (!isDirty) {
      applyPreset(presetKey);
      return;
    }
    setPendingConfirm({
      title: 'Switch preset?',
      message: 'Replace your current JSON edits with this preset?',
      confirmLabel: 'Switch Preset',
      onConfirm: () => {
        setPendingConfirm(null);
        applyPreset(presetKey);
      },
    });
  };

  const handleResetPreset = () => {
    if (!isDirty) {
      applyPreset(selectedPreset);
      return;
    }
    setPendingConfirm({
      title: 'Reset to preset defaults?',
      message: 'Reset the editor back to the selected preset defaults?',
      confirmLabel: 'Reset Editor',
      onConfirm: () => {
        setPendingConfirm(null);
        applyPreset(selectedPreset);
      },
    });
  };

  const toggleScaling = () => {
    setIsScalingActive((prev) => !prev);
  };

  const copyPromptToClipboard = () => {
    setCopyError(null);
    const textToCopy = generateSystemPrompt(repoLink);
    if (!navigator.clipboard?.writeText) {
      setCopyError('Clipboard API is unavailable in this browser context.');
      return;
    }
    navigator.clipboard.writeText(textToCopy).then(() => {
      setIsPromptCopied(true);
      window.setTimeout(() => setIsPromptCopied(false), 2000);
    }).catch((err: unknown) => {
      console.error('Failed to copy text:', err);
      setCopyError('Could not copy prompt. Check clipboard permissions.');
    });
  };

  const resolveBaseFileName = useCallback((): string => {
    if (customFileName.trim()) return customFileName.trim();
    const heroSlide = deckSlides?.find((b) => b.type === 'REPO_HERO');
    return data.slide1?.repo || heroSlide?.repo || data.topic || 'carousel';
  }, [customFileName, data.slide1?.repo, data.topic, deckSlides]);

  const { width: slideWidth, height: slideHeight } = getSlideDimensions(aspectRatio);

  const exportSingleSlide = useCallback((slideIndex: number) => {
    if (isExporting) return;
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
  }, [brandKits.activeTokens.bgHex, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

  const handleAspectRatioChange = (nextRatio: AspectRatio) => {
    setAspectRatio(nextRatio);
    if (nextRatio === '9:16') {
      setShowSafeZone(true);
    }
  };

  const exportSingleSlideJpeg = useCallback((slideIndex: number) => {
    if (isExporting) return;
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
  }, [brandKits.activeTokens.bgHex, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

  const handleExportBundle = useCallback(async (format: ExportBundleFormat) => {
    if (isExporting) return;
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
  }, [brandKits.activeTokens.bgHex, data.caption, data.hashtags, effectiveTotalSlides, isExporting, resolveBaseFileName, slideWidth, slideHeight]);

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
        setActiveSlide((prev) => Math.max(1, prev - 1));
      }
    }
    touchStartX.current = null;
  };

  const isSlideHidden = (num: number) => viewMode === 'simulator' && effectiveActiveSlide !== num;

  const heroSlide = deckSlides?.find((b) => b.type === 'REPO_HERO');
  const defaultPublishTopic =
    (data.slide1?.owner && data.slide1?.repo
      ? `${data.slide1.owner}/${data.slide1.repo}`
      : '') ||
    (heroSlide?.owner && heroSlide?.repo ? `${heroSlide.owner}/${heroSlide.repo}` : '') ||
    data.topic ||
    data.slide1?.repo ||
    data.slide1?.bigTitle ||
    heroSlide?.bigTitle ||
    selectedPreset;

  return (
    <>
      <Header
        onExportBundle={handleExportBundle}
        exportingFormat={exportingFormat}
        exportedFormat={exportedFormat}
        disabled={isSingleExporting || isEmptyDeck}
        publishAction={
          <PublishToInstagramAction
            defaultTopic={defaultPublishTopic}
            defaultCaption={captionText}
            defaultHashtags={hashtagsText}
            aspectRatio={aspectRatio}
            totalSlides={effectiveTotalSlides}
            slides={stripSlides}
            overflowBySlide={activeOverflowBySlide}
            lintWarnings={lintWarnings}
            backgroundColor={brandKits.activeTokens.bgHex}
            baseFileName={resolveBaseFileName()}
            activeBrandKit={brandKits.activeKit}
            disabled={isExporting || Boolean(jsonError) || isEmptyDeck}
          />
        }
      />

      <div className="mobile-tabs" role="tablist" aria-label="Workspace view">
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'editor'}
          className={`mobile-tab-btn ${mobileTab === 'editor' ? 'active' : ''}`}
          onClick={() => setMobileTab('editor')}
        >
          Editor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'preview'}
          className={`mobile-tab-btn ${mobileTab === 'preview' ? 'active' : ''}`}
          onClick={() => setMobileTab('preview')}
        >
          Preview
        </button>
      </div>

      <div className="main-container" data-mobile-tab={mobileTab}>
        <EditorPanel
          copyPromptToClipboard={copyPromptToClipboard}
          isPromptCopied={isPromptCopied}
          copyError={copyError}
          handle={handle}
          setHandle={setHandle}
          repoLink={repoLink}
          setRepoLink={setRepoLink}
          presetOptions={PRESET_OPTIONS}
          selectedPreset={selectedPreset}
          handlePresetChange={handlePresetChange}
          onResetPreset={handleResetPreset}
          headerTheme={headerTheme}
          setHeaderTheme={setHeaderTheme}
          editorMode={editorMode}
          onEditorModeChange={handleEditorModeChange}
          activeSlideTab={activeSlideTab}
          onActiveSlideTabChange={handleActiveSlideTabChange}
          data={data}
          onDataChange={handleDataChange}
          jsonInput={jsonInput}
          handleJsonInputChange={handleJsonInputChange}
          onRepairJson={handleRepairJson}
          jsonError={jsonError}
          customFileName={customFileName}
          setCustomFileName={setCustomFileName}
          caption={captionText}
          onCaptionChange={handleCaptionChange}
          hashtagsText={hashtagsText}
          onHashtagsChange={handleHashtagsChange}
          onCopyCaption={handleCopyCaption}
          isCaptionCopied={isCaptionCopied}
          captionCopyError={captionCopyError}
          hasCaptionContent={Boolean(combinedPostText)}
          lintWarnings={lintWarnings}
          onReviseActiveSlide={handleReviseActiveSlide}
          isRevisingSlide={isRevisingSlide}
          slideRevisionMode={slideRevisionMode}
          slideRevisionError={slideRevisionError}
          slideRevisionWarnings={slideRevisionWarnings}
          onDismissSlideRevisionError={() => setSlideRevisionError(null)}
          onGenerateCaptionVariants={handleGenerateCaptionVariants}
          isGeneratingCaptionVariants={isGeneratingCaptionVariants}
          captionVariants={captionVariants}
          captionVariantsError={captionVariantsError}
          onApplyCaptionVariant={handleApplyCaptionVariant}
          onDismissCaptionVariants={() => setCaptionVariants([])}
          onDismissCaptionVariantsError={() => setCaptionVariantsError(null)}
          draftLibrarySlot={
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
              hasValidData={!jsonError}
              defaultDraftName={deriveDefaultDraftName({
                data,
                fallback: selectedPreset,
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
          }
          brandKitSlot={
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
                  if (attached) {
                    setHandle(created.handle);
                  }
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
          }
        />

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
                ✕
              </button>
            </div>
          )}

          <div className="preview-header">
            <div className="preview-title">
              {isEmptyDeck
                ? 'Slides Preview (Empty Deck)'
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
            />

            {aspectRatio === '9:16' && (
              <button
                type="button"
                className={`btn btn-sm btn-safe-zone${showSafeZone ? ' is-active' : ''}`}
                aria-pressed={showSafeZone}
                data-testid="btn-toggle-safe-zone"
                title="Toggle 250px Story safe-zone guides (always stripped on export)"
                onClick={() => setShowSafeZone((prev) => !prev)}
              >
                {showSafeZone ? 'Safe Zone: ON' : 'Safe Zone: OFF'}
              </button>
            )}

            <button
              type="button"
              className="btn btn-sm"
              data-testid="btn-ssr-preview"
              disabled={isEmptyDeck || Boolean(jsonError)}
              onClick={() => setIsSsrPreviewOpen(true)}
              title="Preview actual server SSR HTML inside a sandboxed iframe"
            >
              Preview Actual SSR Render
            </button>

            <button
              type="button"
              className="btn btn-sm"
              data-testid="btn-export-jpeg"
              disabled={isExporting || isEmptyDeck}
              onClick={() => exportSingleSlideJpeg(effectiveActiveSlide)}
              title="Export active slide as sRGB JPEG (<= 8 MB, chrome-free)"
            >
              Export JPEG
            </button>

            <div className="view-controls">
              <select
                id="download-single-select"
                className="btn-select"
                aria-label="Download single slide"
                disabled={isExporting}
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
                    <option key={`${block.type}-${idx}`} value={String(idx + 1)}>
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
              <button type="button" className="btn btn-sm" id="btn-scale-toggle" onClick={toggleScaling}>
                {isScalingActive
                  ? `Toggle Actual Size (${formatSlideDimensions(aspectRatio)})`
                  : 'Toggle Fit to Screen'}
              </button>
            </div>
          </div>

          {viewMode === 'simulator' && (
            <div className="simulator-navigation">
              <button
                type="button"
                className="btn-nav"
                disabled={effectiveActiveSlide === 1}
                onClick={() => setActiveSlide((prev) => Math.max(1, Math.min(prev, effectiveTotalSlides) - 1))}
              >
                ← Prev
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
                Next →
              </button>
            </div>
          )}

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

          <ErrorBoundary resetKey={data}>
            {isEmptyDeck ? (
              <div className="auto-empty-state" data-testid="empty-deck-preview">
                <div className="auto-empty-badge">Variable Deck Composer</div>
                <h2 className="auto-empty-title">Your deck has 0 slides</h2>
                <p className="auto-empty-desc">
                  Use <strong>Add Slide</strong> above to pick any of the {SLIDE_BLOCK_TYPES.length}{' '}
                  slide layouts, or load a preset from the left panel.
                </p>
              </div>
            ) : (
            <div
              className={`carousel-grid ${viewMode === 'simulator' ? 'simulator-layout' : ''} ${!isScalingActive ? 'actual-size-grid' : ''}`}
              id="carousel-container"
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
            )}
          </ErrorBoundary>
        </main>
      </div>
      <SsrPreviewModal
        isOpen={isSsrPreviewOpen}
        onClose={() => setIsSsrPreviewOpen(false)}
        data={data}
        topic={defaultPublishTopic}
        handle={handle}
        aspectRatio={aspectRatio}
        activeSlideNumber={effectiveActiveSlide}
        activeBrandKit={brandKits.activeKit}
      />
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
    </>
  );
}
