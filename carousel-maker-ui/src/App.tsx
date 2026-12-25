import { useState, useEffect, useCallback, useMemo, useRef, type ChangeEvent, type TouchEvent } from 'react';
import html2canvas from 'html2canvas';
import { jsonrepair } from 'jsonrepair';

// Constants & Types
import { presets } from './constants/presets';
import { generateSystemPrompt } from './constants/prompt';
import type { CarouselData } from './types/carousel';

// Subcomponents
import Header from './components/Header';
import EditorPanel from './components/EditorPanel';
import ErrorBoundary from './components/ErrorBoundary';

// Slides
import Slide1 from './components/Slides/Slide1';
import Slide2 from './components/Slides/Slide2';
import Slide3 from './components/Slides/Slide3';
import Slide4 from './components/Slides/Slide4';
import Slide5 from './components/Slides/Slide5';

const STORAGE_KEYS = {
  handle: 'carousel-maker-ui:handle',
  headerTheme: 'carousel-maker-ui:headerTheme',
  customFileName: 'carousel-maker-ui:customFileName',
  selectedPreset: 'carousel-maker-ui:selectedPreset',
  jsonInput: 'carousel-maker-ui:jsonInput',
} as const;

const TOTAL_SLIDES = 5;

const getFormattedDate = (): string => {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
};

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

const parseStrictCarouselJson = (raw: string): CarouselData => {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Root JSON value must be an object.');
  }
  return parsed as CarouselData;
};

const sanitizeFilePart = (value: string): string =>
  value.replace(/[/\\?%*:|"<>\s]+/g, '_').toLowerCase();

const typedPresets: Record<string, CarouselData> = presets;

const PRESET_OPTIONS = Object.entries(typedPresets).map(([key, preset]) => {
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
        return parseStrictCarouselJson(saved);
      } catch {
        return presets.cobra;
      }
    }
    return presets.cobra;
  });

  const [isPromptCopied, setIsPromptCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [handle, setHandle] = useState<string>(() => readStorage(STORAGE_KEYS.handle, '@golang_verse'));
  const [repoLink, setRepoLink] = useState('');
  const [headerTheme, setHeaderTheme] = useState<string>(() => readStorage(STORAGE_KEYS.headerTheme, 'classic'));
  const [isScalingActive, setIsScalingActive] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'simulator'>('grid');
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('preview');
  const [activeSlide, setActiveSlide] = useState(1);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [customFileName, setCustomFileName] = useState<string>(() => readStorage(STORAGE_KEYS.customFileName, ''));
  const [isExporting, setIsExporting] = useState(false);
  const [isExported, setIsExported] = useState(false);

  const touchStartX = useRef<number | null>(null);

  const isDirty = useMemo(() => {
    const presetJson = typedPresets[selectedPreset]
      ? JSON.stringify(typedPresets[selectedPreset], null, 2)
      : '';
    return jsonInput !== presetJson;
  }, [jsonInput, selectedPreset]);

  // Persist user preferences
  useEffect(() => writeStorage(STORAGE_KEYS.handle, handle), [handle]);
  useEffect(() => writeStorage(STORAGE_KEYS.headerTheme, headerTheme), [headerTheme]);
  useEffect(() => writeStorage(STORAGE_KEYS.customFileName, customFileName), [customFileName]);
  useEffect(() => writeStorage(STORAGE_KEYS.selectedPreset, selectedPreset), [selectedPreset]);

  // Debounce draft JSON persistence to avoid thrashing localStorage on every keystroke
  useEffect(() => {
    const timer = window.setTimeout(() => {
      writeStorage(STORAGE_KEYS.jsonInput, jsonInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [jsonInput]);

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
        setActiveSlide((prev) => Math.min(TOTAL_SLIDES, prev + 1));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode]);

  const handleJsonInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setJsonInput(value);
    try {
      const parsed = parseStrictCarouselJson(value);
      setData(parsed);
      setJsonError(null);
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  const handleRepairJson = () => {
    try {
      const repaired = jsonrepair(jsonInput);
      const parsed = parseStrictCarouselJson(repaired);
      const formatted = JSON.stringify(parsed, null, 2);
      setJsonInput(formatted);
      setData(parsed);
      setJsonError(null);
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? `Repair failed: ${err.message}` : 'Unable to repair JSON.');
    }
  };

  const applyPreset = (presetKey: string) => {
    const presetData = typedPresets[presetKey];
    if (!presetData) return;
    setSelectedPreset(presetKey);
    setJsonInput(JSON.stringify(presetData, null, 2));
    setData(presetData);
    setJsonError(null);
  };

  const handlePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const presetKey = e.target.value;
    if (isDirty && !window.confirm('Replace your current JSON edits with this preset?')) {
      return;
    }
    applyPreset(presetKey);
  };

  const handleResetPreset = () => {
    if (!isDirty || window.confirm('Reset editor back to the selected preset defaults?')) {
      applyPreset(selectedPreset);
    }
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

  const exportSlideByIndex = useCallback(async (slideIndex: number): Promise<boolean> => {
    const id = `slide-${slideIndex}`;
    const el = document.getElementById(id);
    if (!el) return false;

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      const canvas = await html2canvas(el, {
        scale: 1,
        useCORS: true,
        backgroundColor: '#0B0F19',
        width: 1080,
        height: 1080,
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById(id);
          const clonedWrap = clonedEl?.parentElement;
          const clonedSlot = clonedWrap?.closest('.slide-slot') as HTMLElement | null;
          if (clonedSlot) {
            clonedSlot.classList.remove('hidden-slide');
            clonedSlot.style.position = 'static';
            clonedSlot.style.visibility = 'visible';
          }
          if (clonedWrap) {
            clonedWrap.classList.add('actual-size');
            clonedWrap.style.transform = 'scale(1)';
          }
        },
      });

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;

      const dateStr = getFormattedDate();
      const defaultRepoName = data.slide1?.repo || data.topic || 'carousel';
      const baseName = customFileName.trim()
        ? sanitizeFilePart(customFileName.trim())
        : sanitizeFilePart(defaultRepoName);

      a.download = `${baseName}_slide_${slideIndex}_${dateStr}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch (err: unknown) {
      console.error(`Error exporting slide ${slideIndex}`, err);
      const message = err instanceof Error ? err.message : 'Unknown export error.';
      setExportError(`Failed to export slide ${slideIndex}: ${message}`);
      return false;
    }
  }, [customFileName, data.slide1?.repo, data.topic]);

  const exportSingleSlide = useCallback((slideIndex: number) => {
    if (isExporting) return;
    setExportError(null);
    void exportSlideByIndex(slideIndex);
  }, [exportSlideByIndex, isExporting]);

  const exportAllSlides = useCallback(async () => {
    if (isExporting) return;
    setExportError(null);
    setIsExporting(true);
    let completedCount = 0;

    try {
      for (let slideIndex = 1; slideIndex <= TOTAL_SLIDES; slideIndex++) {
        const ok = await exportSlideByIndex(slideIndex);
        if (ok) completedCount++;
        await new Promise((resolve) => window.setTimeout(resolve, 150));
      }

      if (completedCount === TOTAL_SLIDES) {
        setIsExported(true);
        window.setTimeout(() => setIsExported(false), 2000);
      }
    } finally {
      setIsExporting(false);
    }
  }, [exportSlideByIndex, isExporting]);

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
        setActiveSlide((prev) => Math.min(TOTAL_SLIDES, prev + 1));
      } else if (deltaX > 50) {
        setActiveSlide((prev) => Math.max(1, prev - 1));
      }
    }
    touchStartX.current = null;
  };

  const isSlideHidden = (num: number) => viewMode === 'simulator' && activeSlide !== num;

  return (
    <>
      <Header
        exportAllSlides={exportAllSlides}
        isExporting={isExporting}
        isExported={isExported}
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
          jsonInput={jsonInput}
          handleJsonInputChange={handleJsonInputChange}
          onRepairJson={handleRepairJson}
          jsonError={jsonError}
          customFileName={customFileName}
          setCustomFileName={setCustomFileName}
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
            <div className="preview-title">Slides Preview (5 Slide System)</div>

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
                <option value="1">Slide 1 (GitHub Repo Card)</option>
                <option value="2">Slide 2 (Problem &amp; Solution)</option>
                <option value="3">Slide 3 (Simplicity: Before / After)</option>
                <option value="4">Slide 4 (Integration Highlights)</option>
                <option value="5">Slide 5 (Get Started &amp; CTAs)</option>
              </select>
              <button type="button" className="btn btn-sm" id="btn-scale-toggle" onClick={toggleScaling}>
                {isScalingActive ? 'Toggle Actual Size (1080×1080)' : 'Toggle Fit to Screen'}
              </button>
            </div>
          </div>

          {viewMode === 'simulator' && (
            <div className="simulator-navigation">
              <button
                type="button"
                className="btn-nav"
                disabled={activeSlide === 1}
                onClick={() => setActiveSlide((prev) => Math.max(1, prev - 1))}
              >
                ← Prev
              </button>
              <div className="simulator-center">
                <span className="simulator-indicator">
                  Slide {activeSlide} of {TOTAL_SLIDES}
                </span>
                <div className="simulator-dots" role="tablist" aria-label="Slide selector">
                  {Array.from({ length: TOTAL_SLIDES }, (_, idx) => {
                    const num = idx + 1;
                    return (
                      <button
                        key={num}
                        type="button"
                        role="tab"
                        aria-selected={activeSlide === num}
                        aria-label={`Go to slide ${num}`}
                        className={`simulator-dot ${activeSlide === num ? 'active' : ''}`}
                        onClick={() => setActiveSlide(num)}
                      />
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                className="btn-nav"
                disabled={activeSlide === TOTAL_SLIDES}
                onClick={() => setActiveSlide((prev) => Math.min(TOTAL_SLIDES, prev + 1))}
              >
                Next →
              </button>
            </div>
          )}

          <ErrorBoundary resetKey={data}>
            <div
              className={`carousel-grid ${viewMode === 'simulator' ? 'simulator-layout' : ''} ${!isScalingActive ? 'actual-size-grid' : ''}`}
              id="carousel-container"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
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
                  exportSingleSlide={exportSingleSlide}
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
                  exportSingleSlide={exportSingleSlide}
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
                  exportSingleSlide={exportSingleSlide}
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
                  exportSingleSlide={exportSingleSlide}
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
                  exportSingleSlide={exportSingleSlide}
                />
              </div>
            </div>
          </ErrorBoundary>
        </main>
      </div>
    </>
  );
}
