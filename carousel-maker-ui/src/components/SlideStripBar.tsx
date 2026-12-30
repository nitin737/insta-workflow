import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { SlideBlock, SlideBlockType } from '../types/carousel';
import {
  formatLintSummaryLabel,
  getWarningsForSlide,
  type LintWarning,
} from '../utils/publishLinter';
import { SLIDE_BLOCK_META, SLIDE_BLOCK_TYPES } from '../utils/slideBlockAdapter';
import { MAX_UPLOAD_SLIDES } from '../services/instaApi';

const DRAG_MIME_TYPE = 'application/x-slide-strip-index';

export interface SlideStripBarProps {
  slides: SlideBlock[];
  activeSlideIndex: number;
  isLoading?: boolean;
  jsonError?: string | null;
  lintWarnings?: readonly LintWarning[];
  onSelectSlide: (slideNumber: number) => void;
  onAddSlide: (type: SlideBlockType) => void;
  onDuplicateSlide: (index: number) => void;
  onDeleteSlide: (index: number) => void;
  onMoveSlide: (fromIndex: number, toIndex: number) => void;
}

export default function SlideStripBar({
  slides,
  activeSlideIndex,
  isLoading = false,
  jsonError = null,
  lintWarnings = [],
  onSelectSlide,
  onAddSlide,
  onDuplicateSlide,
  onDeleteSlide,
  onMoveSlide,
}: SlideStripBarProps) {
  const modalTitleId = useId();
  const modalRef = useRef<HTMLDivElement | null>(null);
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const isSingleSlide = slides.length <= 1;
  const exceedsUploadCap = slides.length > MAX_UPLOAD_SLIDES;
  const mutationsDisabled = isLoading || Boolean(jsonError);
  const disabledReason = jsonError
    ? 'Fix or auto-repair JSON before editing deck order.'
    : undefined;

  useEffect(() => {
    if (isAddOpen) {
      wasOpenRef.current = true;
      closeBtnRef.current?.focus();
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setIsAddOpen(false);
          return;
        }
        if (e.key === 'Tab' && modalRef.current) {
          const focusables = Array.from(
            modalRef.current.querySelectorAll<HTMLElement>(
              'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      addTriggerRef.current?.focus();
    }
    return undefined;
  }, [isAddOpen]);

  const handlePickType = (type: SlideBlockType) => {
    if (mutationsDisabled) return;
    onAddSlide(type);
    setIsAddOpen(false);
  };

  return (
    <section className="slide-strip-bar" aria-label="Deck slide sequence">
      <div className="slide-strip-header">
        <div className="slide-strip-meta">
          <span className="section-title">Deck Strip</span>
          <span className="draft-count-badge" data-testid="slide-strip-count">
            {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
          </span>
          {lintWarnings.length > 0 && (
            <span
              className="slide-strip-lint-badge"
              role="status"
              data-testid="slide-strip-lint-summary"
              title={lintWarnings.map((w) => w.message).join('\n')}
            >
              <AlertTriangle size={11} aria-hidden="true" />
              <span>{formatLintSummaryLabel(lintWarnings)}</span>
            </span>
          )}
        </div>
        <button
          ref={addTriggerRef}
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setIsAddOpen(true)}
          disabled={mutationsDisabled}
          title={disabledReason}
          data-testid="btn-add-slide"
        >
          <Plus size={13} aria-hidden="true" />
          <span>Add Slide</span>
        </button>
      </div>

      {jsonError && (
        <div className="slide-strip-warning" role="alert" data-testid="slide-strip-json-error">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            Invalid JSON — keeping your last valid deck intact. Fix or auto-repair JSON before
            editing, exporting, or uploading.
          </span>
        </div>
      )}

      {exceedsUploadCap && (
        <div className="slide-strip-warning" role="status" data-testid="slide-strip-upload-cap">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            {slides.length} slides — ZIP/PDF exports include all {slides.length} slides, while
            direct Instagram upload is capped at {MAX_UPLOAD_SLIDES} slides.
          </span>
        </div>
      )}

      {isLoading ? (
        <div className="brand-kit-skeleton-stack" role="status" aria-label="Loading deck slides">
          <div className="brand-kit-skeleton" />
        </div>
      ) : slides.length === 0 ? (
        <div className="slide-strip-empty" data-testid="slide-strip-empty">
          <span>No slides in this deck yet. Add your first SlideBlock to start composing.</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setIsAddOpen(true)}
            disabled={mutationsDisabled}
            title={disabledReason}
          >
            <Plus size={12} aria-hidden="true" />
            <span>Add first slide</span>
          </button>
        </div>
      ) : (
        <div className="slide-strip-scroll" role="list" aria-label="Reorderable slides">
          {slides.map((block, idx) => {
            const num = idx + 1;
            const meta = SLIDE_BLOCK_META[block.type];
            const isActive = activeSlideIndex === idx;
            const slideWarnings = getWarningsForSlide(lintWarnings, num);
            const hasOverflowWarning = slideWarnings.some((w) => w.ruleId === 'SLIDE_OVERFLOW');
            const isDragging = draggingIndex === idx;
            const isDragOver =
              dragOverIndex === idx && draggingIndex !== null && draggingIndex !== idx;

            return (
              <div
                key={block.id ?? `${block.type}-${idx}`}
                role="listitem"
                data-slide-index={idx}
                data-slide-type={block.type}
                draggable={!mutationsDisabled}
                onDragStart={(e) => {
                  if (mutationsDisabled) {
                    e.preventDefault();
                    return;
                  }
                  setDraggingIndex(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData(DRAG_MIME_TYPE, String(idx));
                }}
                onDragOver={(e) => {
                  if (mutationsDisabled || draggingIndex === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverIndex !== idx) setDragOverIndex(idx);
                }}
                onDragLeave={(e) => {
                  if (
                    !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                    dragOverIndex === idx
                  ) {
                    setDragOverIndex(null);
                  }
                }}
                onDrop={(e) => {
                  if (mutationsDisabled) return;
                  e.preventDefault();
                  const fromRaw = e.dataTransfer.getData(DRAG_MIME_TYPE);
                  const validRaw = /^\d+$/.test(fromRaw) ? Number(fromRaw) : null;
                  const parsedFrom = validRaw ?? draggingIndex;
                  setDraggingIndex(null);
                  setDragOverIndex(null);
                  if (
                    parsedFrom !== null &&
                    Number.isInteger(parsedFrom) &&
                    parsedFrom >= 0 &&
                    parsedFrom < slides.length &&
                    parsedFrom !== idx
                  ) {
                    onMoveSlide(parsedFrom, idx);
                  }
                }}
                onDragEnd={() => {
                  setDraggingIndex(null);
                  setDragOverIndex(null);
                }}
                className={`slide-strip-item ${isActive ? 'is-active' : ''} ${slideWarnings.length > 0 ? 'has-warning' : ''} ${isDragging ? 'is-dragging' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
              >
                <div className="slide-strip-select-row">
                  <span className="slide-strip-drag-handle" aria-hidden="true" title="Drag to reorder">
                    <GripVertical size={13} />
                  </span>
                  <button
                    type="button"
                    className="slide-strip-select-btn"
                    onClick={() => onSelectSlide(num)}
                    aria-current={isActive ? 'true' : undefined}
                    title={`Select Slide ${num}: ${meta.label}`}
                  >
                    <span>S{num}</span>
                    <span>·</span>
                    <span>{meta.shortLabel}</span>
                  </button>
                  {slideWarnings.length > 0 && (
                    <span
                      className="slide-strip-item-warning"
                      role="status"
                      data-testid={`slide-strip-warning-${num}`}
                      title={slideWarnings.map((w) => w.message).join('\n')}
                      aria-label={slideWarnings.map((w) => w.message).join('; ')}
                    >
                      <AlertTriangle size={11} aria-hidden="true" />
                      <span>{hasOverflowWarning ? 'Overflow' : slideWarnings.length}</span>
                    </span>
                  )}
                </div>

                <div className="slide-strip-item-actions">
                  <button
                    type="button"
                    className="slide-strip-icon-btn"
                    aria-label={`Move slide ${num} left`}
                    title={disabledReason ?? 'Move left'}
                    disabled={mutationsDisabled || idx === 0}
                    onClick={() => onMoveSlide(idx, idx - 1)}
                  >
                    <ChevronLeft size={12} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="slide-strip-icon-btn"
                    aria-label={`Move slide ${num} right`}
                    title={disabledReason ?? 'Move right'}
                    disabled={mutationsDisabled || idx === slides.length - 1}
                    onClick={() => onMoveSlide(idx, idx + 1)}
                  >
                    <ChevronRight size={12} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="slide-strip-icon-btn"
                    aria-label={`Duplicate slide ${num}`}
                    title={disabledReason ?? 'Duplicate slide'}
                    disabled={mutationsDisabled}
                    onClick={() => onDuplicateSlide(idx)}
                  >
                    <Copy size={11} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="slide-strip-icon-btn slide-strip-icon-btn--danger"
                    aria-label={`Delete slide ${num}`}
                    title={
                      disabledReason ??
                      (isSingleSlide ? 'At least one slide must remain.' : 'Delete slide')
                    }
                    disabled={mutationsDisabled || isSingleSlide}
                    onClick={() => onDeleteSlide(idx)}
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {isAddOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsAddOpen(false);
            }}
          >
            <div
              ref={modalRef}
              className="publish-modal add-slide-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={modalTitleId} className="publish-modal-title">
                    Add Slide
                  </h2>
                  <p className="publish-modal-subtitle">
                    Choose any of the {SLIDE_BLOCK_TYPES.length} slide layouts to append to your deck.
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsAddOpen(false)}
                  aria-label="Close add slide dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="publish-modal-form">
                <div className="add-slide-grid">
                  {SLIDE_BLOCK_TYPES.map((type) => {
                    const meta = SLIDE_BLOCK_META[type];
                    return (
                      <button
                        key={type}
                        type="button"
                        className="add-slide-option"
                        data-add-slide-type={type}
                        onClick={() => handlePickType(type)}
                      >
                        <div className="add-slide-option-title">
                          <span>{meta.label}</span>
                          <span className="draft-source-pill">{type}</span>
                        </div>
                        <span className="add-slide-option-desc">{meta.description}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
