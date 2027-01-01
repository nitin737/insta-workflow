import { useRef, useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Group,
  Modal,
  Skeleton,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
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

const formatSlideWarningText = (message: string, slideNumber?: number): string => {
  if (slideNumber === undefined) return message;
  const prefix = new RegExp(`^Slide\\s+${slideNumber}\\s+`, 'i');
  const trimmed = message.replace(prefix, '').trim();
  if (!trimmed) return message;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
};

const renderWarningTooltipContent = (
  warnings: readonly LintWarning[],
  groupBySlide: boolean,
) => {
  if (!groupBySlide) {
    return (
      <Stack gap={4} p={2}>
        {warnings.map((w, i) => (
          <Text key={`${w.ruleId}-${i}`} size="xs" lh={1.35}>
            • {formatSlideWarningText(w.message, w.slideNumber)}
          </Text>
        ))}
      </Stack>
    );
  }

  const bySlide = new Map<number, LintWarning[]>();
  const general: LintWarning[] = [];

  for (const w of warnings) {
    if (typeof w.slideNumber === 'number') {
      const list = bySlide.get(w.slideNumber);
      if (list) list.push(w);
      else bySlide.set(w.slideNumber, [w]);
    } else {
      general.push(w);
    }
  }

  const sortedSlides = Array.from(bySlide.entries()).sort(([a], [b]) => a - b);

  return (
    <Stack gap={8} p={4}>
      {sortedSlides.map(([slideNum, items]) => (
        <Box key={slideNum}>
          <Text size="xs" fw={700} mb={2}>
            Slide {slideNum}
          </Text>
          <Stack gap={2} pl={10}>
            {items.map((w, i) => (
              <Text key={`${w.ruleId}-${i}`} size="xs" lh={1.35}>
                • {formatSlideWarningText(w.message, slideNum)}
              </Text>
            ))}
          </Stack>
        </Box>
      ))}
      {general.length > 0 && (
        <Box>
          {sortedSlides.length > 0 && (
            <Text size="xs" fw={700} mb={2}>
              Deck
            </Text>
          )}
          <Stack gap={2} pl={sortedSlides.length > 0 ? 10 : 0}>
            {general.map((w, i) => (
              <Text key={`${w.ruleId}-${i}`} size="xs" lh={1.35}>
                • {w.message}
              </Text>
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
};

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
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const isSingleSlide = slides.length <= 1;
  const exceedsUploadCap = slides.length > MAX_UPLOAD_SLIDES;
  const mutationsDisabled = isLoading || Boolean(jsonError);
  const disabledReason = jsonError
    ? 'Fix or auto-repair JSON before editing deck order.'
    : undefined;

  const handlePickType = (type: SlideBlockType) => {
    if (mutationsDisabled) return;
    onAddSlide(type);
    setIsAddOpen(false);
  };

  return (
    <section className="slide-strip-bar" aria-label="Deck slide sequence">
      <Group justify="space-between" align="center" gap="xs" wrap="wrap">
        <Group gap="xs" align="center">
          <Text size="xs" fw={700} c="dimmed" tt="uppercase">
            Deck Strip
          </Text>
          <Badge variant="default" size="sm" data-testid="slide-strip-count">
            {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
          </Badge>
          {lintWarnings.length > 0 && (
            <Tooltip
              label={renderWarningTooltipContent(lintWarnings, true)}
              multiline
              maw={360}
              withArrow
            >
              <Badge
                color="yellow"
                variant="light"
                size="sm"
                leftSection={<AlertTriangle size={11} aria-hidden="true" />}
                role="status"
                data-testid="slide-strip-lint-summary"
              >
                {formatLintSummaryLabel(lintWarnings)}
              </Badge>
            </Tooltip>
          )}
        </Group>
        <Button
          ref={addTriggerRef}
          size="xs"
          onClick={() => setIsAddOpen(true)}
          disabled={mutationsDisabled}
          title={disabledReason}
          leftSection={<Plus size={13} aria-hidden="true" />}
          data-testid="btn-add-slide"
        >
          Add Slide
        </Button>
      </Group>

      {jsonError && (
        <Alert
          color="red"
          variant="light"
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          role="alert"
          data-testid="slide-strip-json-error"
        >
          Invalid JSON — keeping your last valid deck intact. Fix or auto-repair JSON before
          editing, exporting, or uploading.
        </Alert>
      )}

      {exceedsUploadCap && (
        <Alert
          color="yellow"
          variant="light"
          icon={<AlertTriangle size={14} aria-hidden="true" />}
          role="status"
          data-testid="slide-strip-upload-cap"
        >
          {slides.length} slides — ZIP/PDF exports include all {slides.length} slides, while direct
          Instagram upload is capped at {MAX_UPLOAD_SLIDES} slides.
        </Alert>
      )}

      {isLoading ? (
        <Skeleton height={56} radius="sm" role="status" aria-label="Loading deck slides" />
      ) : slides.length === 0 ? (
        <div className="slide-strip-empty" data-testid="slide-strip-empty">
          <span>No slides in this deck yet. Add your first SlideBlock to start composing.</span>
          <Button
            size="xs"
            onClick={() => setIsAddOpen(true)}
            disabled={mutationsDisabled}
            title={disabledReason}
            leftSection={<Plus size={12} aria-hidden="true" />}
          >
            Add first slide
          </Button>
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
                    <Tooltip
                      label={renderWarningTooltipContent(slideWarnings, false)}
                      multiline
                      maw={320}
                      withArrow
                    >
                      <Badge
                        size="xs"
                        variant="light"
                        color="yellow"
                        leftSection={<AlertTriangle size={10} aria-hidden="true" />}
                        role="status"
                        data-testid={`slide-strip-warning-${num}`}
                        aria-label={slideWarnings.map((w) => w.message).join('; ')}
                      >
                        {hasOverflowWarning ? 'OVF' : slideWarnings.length}
                      </Badge>
                    </Tooltip>
                  )}
                </div>

                <div className="slide-strip-item-actions">
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="gray"
                    aria-label={`Move slide ${num} left`}
                    title={disabledReason ?? 'Move left'}
                    disabled={mutationsDisabled || idx === 0}
                    onClick={() => onMoveSlide(idx, idx - 1)}
                  >
                    <ChevronLeft size={12} aria-hidden="true" />
                  </ActionIcon>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="gray"
                    aria-label={`Move slide ${num} right`}
                    title={disabledReason ?? 'Move right'}
                    disabled={mutationsDisabled || idx === slides.length - 1}
                    onClick={() => onMoveSlide(idx, idx + 1)}
                  >
                    <ChevronRight size={12} aria-hidden="true" />
                  </ActionIcon>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="gray"
                    aria-label={`Duplicate slide ${num}`}
                    title={disabledReason ?? 'Duplicate slide'}
                    disabled={mutationsDisabled}
                    onClick={() => onDuplicateSlide(idx)}
                  >
                    <Copy size={11} aria-hidden="true" />
                  </ActionIcon>
                  <ActionIcon
                    size="xs"
                    variant="subtle"
                    color="red"
                    aria-label={`Delete slide ${num}`}
                    title={
                      disabledReason ??
                      (isSingleSlide ? 'At least one slide must remain.' : 'Delete slide')
                    }
                    disabled={mutationsDisabled || isSingleSlide}
                    onClick={() => onDeleteSlide(idx)}
                  >
                    <Trash2 size={11} aria-hidden="true" />
                  </ActionIcon>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        opened={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        centered
        size="lg"
        zIndex={1100}
        withCloseButton={false}
        classNames={{
          content: 'publish-modal add-slide-modal',
        }}
      >
        <div className="publish-modal-header">
          <div>
            <h2 className="publish-modal-title">Add Slide</h2>
            <p className="publish-modal-subtitle">
              Choose any of the {SLIDE_BLOCK_TYPES.length} slide layouts to append to your deck.
            </p>
          </div>
          <ActionIcon
            variant="subtle"
            color="gray"
            onClick={() => setIsAddOpen(false)}
            aria-label="Close add slide dialog"
            data-autofocus
          >
            <X size={18} aria-hidden="true" />
          </ActionIcon>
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
      </Modal>
    </section>
  );
}
