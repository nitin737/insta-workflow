import { useState, useEffect, useCallback, type ChangeEvent } from 'react';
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

const parseCarouselJson = (raw: string): CarouselData => {
  const repaired = jsonrepair(raw);
  const parsed: unknown = JSON.parse(repaired);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Root JSON value must be an object.');
  }
  return parsed as CarouselData;
};

const sanitizeFilePart = (value: string): string =>
  value.replace(/[/\\?%*:|"<>\s]+/g, '_').toLowerCase();

const typedPresets: Record<string, CarouselData> = presets;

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
        return parseCarouselJson(saved);
      } catch {
        return presets.cobra;
      }
    }
    return presets.cobra;
  });

  const [isPromptCopied, setIsPromptCopied] = useState(false);
  const [handle, setHandle] = useState<string>(() => readStorage(STORAGE_KEYS.handle, '@golang_verse'));
  const [repoLink, setRepoLink] = useState('');
  const [headerTheme, setHeaderTheme] = useState<string>(() => readStorage(STORAGE_KEYS.headerTheme, 'classic'));
  const [isScalingActive, setIsScalingActive] = useState(true);
  const [viewMode, setViewMode] = useState<'grid' | 'simulator'>('grid');
  const [activeSlide, setActiveSlide] = useState(1);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [customFileName, setCustomFileName] = useState<string>(() => readStorage(STORAGE_KEYS.customFileName, ''));
  const [isExporting, setIsExporting] = useState(false);
  const [isExported, setIsExported] = useState(false);

  // Persist user preferences and draft JSON
  useEffect(() => writeStorage(STORAGE_KEYS.handle, handle), [handle]);
  useEffect(() => writeStorage(STORAGE_KEYS.headerTheme, headerTheme), [headerTheme]);
  useEffect(() => writeStorage(STORAGE_KEYS.customFileName, customFileName), [customFileName]);
  useEffect(() => writeStorage(STORAGE_KEYS.selectedPreset, selectedPreset), [selectedPreset]);
  useEffect(() => writeStorage(STORAGE_KEYS.jsonInput, jsonInput), [jsonInput]);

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
      const parsed = parseCarouselJson(value);
      setData(parsed);
      setJsonError(null);
    } catch (err: unknown) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON.');
    }
  };

  const handlePresetChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const presetKey = e.target.value;
    setSelectedPreset(presetKey);
    const presetData = typedPresets[presetKey];
    if (presetData) {
      setJsonInput(JSON.stringify(presetData, null, 2));
      setData(presetData);
      setJsonError(null);
    }
  };

  const toggleScaling = () => {
    setIsScalingActive((prev) => !prev);
  };

  const copyPromptToClipboard = () => {
    const textToCopy = generateSystemPrompt(repoLink);
    navigator.clipboard.writeText(textToCopy).then(() => {
      setIsPromptCopied(true);
      setTimeout(() => setIsPromptCopied(false), 2000);
    }).catch((err: unknown) => {
      console.error('Failed to copy text:', err);
    });
  };

  const exportSlideByIndex = useCallback(async (slideIndex: number): Promise<boolean> => {
    const id = `slide-${slideIndex}`;
    const el = document.getElementById(id);
    if (!el) return false;

    const wrapper = el.parentElement;
    const hadFocused = wrapper?.classList.contains('focused') ?? false;
    wrapper?.classList.remove('focused');

    try {
      const canvas = await html2canvas(el, {
        scale: 1,
        useCORS: true,
        backgroundColor: '#0B0F19',
        width: 1080,
        height: 1080,
        onclone: (clonedDoc) => {
          const clonedEl = clonedDoc.getElementById(id);
          if (clonedEl?.parentElement) {
            clonedEl.parentElement.classList.add('actual-size');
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
    } finally {
      if (hadFocused && wrapper) {
        wrapper.classList.add('focused');
      }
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
        // Brief pause between downloads to reduce browser throttling
        await new Promise((resolve) => setTimeout(resolve, 150));
      }

      if (completedCount === TOTAL_SLIDES) {
        setIsExported(true);
        setTimeout(() => setIsExported(false), 2000);
      }
    } finally {
      setIsExporting(false);
    }
  }, [exportSlideByIndex, isExporting]);

  return (
    <>
      <Header
        exportAllSlides={exportAllSlides}
        isExporting={isExporting}
        isExported={isExported}
      />

      <div className="main-container">
        <EditorPanel
          copyPromptToClipboard={copyPromptToClipboard}
          isPromptCopied={isPromptCopied}
          handle={handle}
          setHandle={setHandle}
          repoLink={repoLink}
          setRepoLink={setRepoLink}
          selectedPreset={selectedPreset}
          handlePresetChange={handlePresetChange}
          headerTheme={headerTheme}
          setHeaderTheme={setHeaderTheme}
          jsonInput={jsonInput}
          handleJsonInputChange={handleJsonInputChange}
          jsonError={jsonError}
          customFileName={customFileName}
          setCustomFileName={setCustomFileName}
        />

        <div className="preview-area">
          {exportError && (
            <div
              role="alert"
              style={{
                width: '100%',
                maxWidth: '1200px',
                padding: '12px 16px',
                borderRadius: '8px',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                color: '#fecaca',
                fontFamily: 'var(--font-mono)',
                fontSize: '0.85rem',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span>{exportError}</span>
              <button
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
                className={`btn-toggle ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => setViewMode('grid')}
              >
                Grid View
              </button>
              <button
                className={`btn-toggle ${viewMode === 'simulator' ? 'active' : ''}`}
                onClick={() => setViewMode('simulator')}
              >
                Instagram Swiper
              </button>
            </div>

            <div className="view-controls" style={{ gap: '12px' }}>
              <select
                id="download-single-select"
                className="btn"
                aria-label="Download single slide"
                disabled={isExporting}
                style={{
                  backgroundColor: 'var(--color-secondary)',
                  color: 'var(--color-neutral-bright)',
                  fontFamily: 'var(--font-headings)',
                  padding: '8px 12px',
                  cursor: isExporting ? 'not-allowed' : 'pointer',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 'var(--rounded-sm)',
                  fontSize: '0.9rem',
                }}
                onChange={(e) => {
                  if (e.target.value) {
                    exportSingleSlide(parseInt(e.target.value, 10));
                    e.target.value = '';
                  }
                }}
              >
                <option value="">📥 Download Single Slide (PNG)…</option>
                <option value="1">Slide 1 (GitHub Repo Card)</option>
                <option value="2">Slide 2 (Problem &amp; Solution)</option>
                <option value="3">Slide 3 (Simplicity: Before / After)</option>
                <option value="4">Slide 4 (Integration Highlights)</option>
                <option value="5">Slide 5 (Get Started &amp; CTAs)</option>
              </select>
              <button className="btn btn-sm" id="btn-scale-toggle" onClick={toggleScaling}>
                {isScalingActive ? (
                  <><span>🔍</span> Toggle Actual Size (1080x1080)</>
                ) : (
                  <><span>📱</span> Toggle Fit to Screen</>
                )}
              </button>
            </div>
          </div>

          {viewMode === 'simulator' ? (
            <div className="simulator-navigation">
              <button
                className="btn-nav"
                disabled={activeSlide === 1}
                onClick={() => setActiveSlide((prev) => Math.max(1, prev - 1))}
              >
                <span>←</span> Prev Slide
              </button>
              <span className="simulator-indicator">
                Slide {activeSlide} of {TOTAL_SLIDES}
              </span>
              <button
                className="btn-nav"
                disabled={activeSlide === TOTAL_SLIDES}
                onClick={() => setActiveSlide((prev) => Math.min(TOTAL_SLIDES, prev + 1))}
              >
                Next Slide <span>→</span>
              </button>
            </div>
          ) : null}

          <ErrorBoundary key={jsonInput}>
            <div className={`carousel-grid ${viewMode === 'simulator' ? 'simulator-layout' : 'grid-layout'}`} id="carousel-container">
              <div className={`slide-slot ${viewMode === 'simulator' && activeSlide !== 1 ? 'hidden-slide' : ''}`}>
                <Slide1
                  slideData={data.slide1}
                  headerTheme={headerTheme}
                  handle={handle}
                  isScalingActive={isScalingActive}
                  exportSingleSlide={exportSingleSlide}
                />
              </div>

              <div className={`slide-slot ${viewMode === 'simulator' && activeSlide !== 2 ? 'hidden-slide' : ''}`}>
                <Slide2
                  slideData={data.slide2}
                  handle={handle}
                  isScalingActive={isScalingActive}
                  exportSingleSlide={exportSingleSlide}
                />
              </div>

              <div className={`slide-slot ${viewMode === 'simulator' && activeSlide !== 3 ? 'hidden-slide' : ''}`}>
                <Slide3
                  slideData={data.slide3}
                  handle={handle}
                  isScalingActive={isScalingActive}
                  exportSingleSlide={exportSingleSlide}
                />
              </div>

              <div className={`slide-slot ${viewMode === 'simulator' && activeSlide !== 4 ? 'hidden-slide' : ''}`}>
                <Slide4
                  slideData={data.slide4}
                  handle={handle}
                  isScalingActive={isScalingActive}
                  exportSingleSlide={exportSingleSlide}
                />
              </div>

              <div className={`slide-slot ${viewMode === 'simulator' && activeSlide !== 5 ? 'hidden-slide' : ''}`}>
                <Slide5
                  slideData={data.slide5}
                  handle={handle}
                  isScalingActive={isScalingActive}
                  exportSingleSlide={exportSingleSlide}
                />
              </div>
            </div>
          </ErrorBoundary>
        </div>
      </div>
    </>
  );
}
