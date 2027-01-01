import { useState, type ChangeEvent, type ReactNode } from 'react';
import { ActionIcon, Alert, Badge, Button, SegmentedControl, Tabs, Textarea, TextInput, Tooltip } from '@mantine/core';
import { AlertTriangle, Code2, Minimize2, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, Wrench } from 'lucide-react';
import type {
  BentoGridSlideBlock,
  CarouselData,
  DiagramSlideBlock,
  HookStatSlideBlock,
  Slide4Point,
  Slide5Cta,
  Slide5Resource,
  SlideBlock,
  SlideBlockType,
  StepCodeSlideBlock,
  VsTableSlideBlock,
} from '../types/carousel';
import {
  SLIDE_BLOCK_META,
  hasVariableSlides,
  resolveDeckSlides,
  updateSlideBlockAt,
} from '../utils/slideBlockAdapter';
import {
  formatLintSummaryLabel,
  getWarningsForSlide,
  type LintWarning,
} from '../utils/publishLinter';
import { SLIDE_AI_MAX_INSTRUCTION_CHARS } from '../utils/slideAiHelpers';
import type { SlideRevisionMode } from '../services/instaApi';
import DiagramSlideForm from './DiagramSlideForm';
import StepCodeSlideForm from './StepCodeSlideForm';
import VsTableSlideForm from './VsTableSlideForm';
import HookStatSlideForm from './HookStatSlideForm';
import BentoGridSlideForm from './BentoGridSlideForm';
import {
  SLIDE_TABS,
  addSlideListItem,
  getNumberFieldInput,
  getObjectList,
  getSlideObject,
  getStringField,
  getStringList,
  parseOptionalNumber,
  removeSlideListItem,
  updateSlideField,
  updateSlideObjectListItem,
  updateSlideStringListItem,
  validateSwitchToFormMode,
  type EditorMode,
  type SlideKey,
  type SlideNumber,
} from '../utils/slideFormHelpers';

interface TabbedSlideEditorProps {
  idPrefix: string;
  jsonTextareaId: string;
  editorMode: EditorMode;
  onEditorModeChange: (mode: EditorMode) => void;
  activeSlideTab: number;
  onActiveSlideTabChange: (slide: number) => void;
  data: CarouselData | null;
  onDataChange: (next: CarouselData) => void;
  jsonInput: string;
  onJsonInputChange: (e: ChangeEvent<HTMLTextAreaElement>) => void;
  onRepairJson: () => void;
  jsonError: string | null;
  jsonPlaceholder?: string;
  headerActions?: ReactNode;
  copyError?: string | null;
  lintWarnings?: readonly LintWarning[];
  onReviseActiveSlide?: (mode: SlideRevisionMode, instruction?: string) => Promise<void>;
  isRevisingSlide?: boolean;
  slideRevisionMode?: SlideRevisionMode | null;
  slideRevisionError?: string | null;
  slideRevisionWarnings?: readonly string[];
  onDismissSlideRevisionError?: () => void;
}

interface StringListEditorProps {
  idBase: string;
  label: string;
  items: string[];
  placeholder: string;
  addLabel: string;
  inputType?: 'text' | 'url';
  hint?: string;
  onAdd: () => void;
  onChange: (index: number, value: string) => void;
  onRemove: (index: number) => void;
}

function StringListEditor({
  idBase,
  label,
  items,
  placeholder,
  addLabel,
  inputType = 'text',
  hint,
  onAdd,
  onChange,
  onRemove,
}: StringListEditorProps) {
  return (
    <div className="form-list-section">
      <div className="panel-label-row">
        <span className="caption-field-label">{label}</span>
        <Button
          size="xs"
          variant="default"
          onClick={onAdd}
          leftSection={<Plus size={12} aria-hidden="true" />}
        >
          {addLabel}
        </Button>
      </div>
      {hint && <p className="caption-field-hint">{hint}</p>}
      {items.length === 0 ? (
        <p className="form-empty-list">No items yet.</p>
      ) : (
        <div className="form-list-rows">
          {items.map((item, idx) => (
            <div key={idx} className="form-list-row">
              <TextInput
                type={inputType}
                id={`${idBase}-${idx}`}
                aria-label={`${label} ${idx + 1}`}
                size="xs"
                style={{ flex: 1 }}
                value={item}
                onChange={(e) => onChange(idx, e.target.value)}
                placeholder={placeholder}
                autoComplete="off"
              />
              <ActionIcon
                size="sm"
                variant="subtle"
                color="red"
                onClick={() => onRemove(idx)}
                aria-label={`Remove ${label} ${idx + 1}`}
                title="Remove"
              >
                <Trash2 size={13} aria-hidden="true" />
              </ActionIcon>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function TabbedSlideEditor({
  idPrefix,
  jsonTextareaId,
  editorMode,
  onEditorModeChange,
  activeSlideTab,
  onActiveSlideTabChange,
  data: rawData,
  onDataChange: onRawDataChange,
  jsonInput,
  onJsonInputChange,
  onRepairJson,
  jsonError,
  jsonPlaceholder,
  headerActions,
  copyError,
  lintWarnings = [],
  onReviseActiveSlide,
  isRevisingSlide = false,
  slideRevisionMode = null,
  slideRevisionError = null,
  slideRevisionWarnings = [],
  onDismissSlideRevisionError,
}: TabbedSlideEditorProps) {
  const [aiInstruction, setAiInstruction] = useState('');
  const [blockedSnapshot, setBlockedSnapshot] = useState<{
    input: string;
    error: string | null;
    message: string;
  } | null>(null);

  const activeBlockedSnapshot =
    blockedSnapshot !== null && blockedSnapshot.input === jsonInput ? blockedSnapshot : null;
  const effectiveError = jsonError ?? activeBlockedSnapshot?.error ?? null;
  const switchBlockedMessage = activeBlockedSnapshot?.message ?? null;
  const isVariableDeck = hasVariableSlides(rawData);
  const deckSlides = isVariableDeck ? resolveDeckSlides(rawData) : [];
  const safeVariableIndex = isVariableDeck
    ? Math.min(Math.max(0, activeSlideTab - 1), Math.max(0, deckSlides.length - 1))
    : 0;
  const activeBlock: SlideBlock | null = isVariableDeck ? (deckSlides[safeVariableIndex] ?? null) : null;
  const blockTypeToLegacyKey: Partial<Record<SlideBlockType, SlideKey>> = {
    REPO_HERO: 'slide1',
    PAIN_CURE: 'slide2',
    CODE_DIFF: 'slide3',
    DEEP_DIVE_GRID: 'slide4',
    QUICKSTART_CTA: 'slide5',
  };
  const activeLegacyKey = activeBlock ? blockTypeToLegacyKey[activeBlock.type] : undefined;
  const stripBlockType = (block: SlideBlock): Record<string, unknown> => {
    const { type: _omit, ...rest } = block as SlideBlock & Record<string, unknown>;
    void _omit;
    return rest;
  };
  const data: CarouselData | null =
    isVariableDeck && activeBlock && activeLegacyKey
      ? ({ [activeLegacyKey]: stripBlockType(activeBlock) } as CarouselData)
      : rawData;
  const onDataChange = (nextMapped: CarouselData) => {
    if (isVariableDeck && activeBlock && activeLegacyKey) {
      const nextPayload = nextMapped[activeLegacyKey];
      const mergedBlock = {
        ...(nextPayload && typeof nextPayload === 'object' ? nextPayload : {}),
        type: activeBlock.type,
      } as SlideBlock;
      onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, mergedBlock));
      return;
    }
    onRawDataChange(nextMapped);
  };
  const safeLegacyTab = Math.min(Math.max(1, activeSlideTab), SLIDE_TABS.length) as SlideNumber;
  const activeTabNum = isVariableDeck ? safeVariableIndex + 1 : safeLegacyTab;
  const activeDisplaySlideNumber = isVariableDeck ? safeVariableIndex + 1 : safeLegacyTab;
  const activeSlideWarnings = getWarningsForSlide(lintWarnings, activeDisplaySlideNumber);
  const currentTab = SLIDE_TABS[safeLegacyTab - 1] ?? SLIDE_TABS[0];
  const fieldId = (name: string) => `${idPrefix}-${name}`;

  const handleModeSelect = (nextMode: EditorMode) => {
    if (nextMode === editorMode) return;
    if (nextMode === 'form') {
      const check = validateSwitchToFormMode(jsonInput, jsonError);
      if (!check.allowed) {
        setBlockedSnapshot({
          input: jsonInput,
          error: check.error,
          message: 'Fix or auto-repair JSON before switching to Form mode.',
        });
        return;
      }
    }
    setBlockedSnapshot(null);
    onEditorModeChange(nextMode);
  };

  const setText = (slideKey: SlideKey, field: string, value: string) => {
    onDataChange(updateSlideField(data, slideKey, field, value));
  };

  const setNumber = (slideKey: SlideKey, field: string, e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.validity.badInput) {
      return;
    }
    const raw = e.target.value;
    if (!raw.trim()) {
      onDataChange(updateSlideField(data, slideKey, field, undefined));
      return;
    }
    const parsed = parseOptionalNumber(raw);
    if (parsed !== undefined) {
      onDataChange(updateSlideField(data, slideKey, field, parsed));
    }
  };

  const handleRepairClick = () => {
    setBlockedSnapshot(null);
    onRepairJson();
  };

  const handleRawJsonChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setBlockedSnapshot(null);
    onJsonInputChange(e);
  };

  const renderSlide1Form = () => {
    const s1 = getSlideObject(data, 'slide1');
    const tags = getStringList(s1, 'tags');
    const avatars = getStringList(s1, 'contributorAvatars');

    return (
      <div className="form-fields-stack">
        <div className="form-row-2">
          <TextInput
            id={fieldId('s1-owner')}
            label="Owner"
            size="xs"
            value={getStringField(s1, 'owner')}
            onChange={(e) => setText('slide1', 'owner', e.target.value)}
            placeholder="spf13"
            autoComplete="off"
          />
          <TextInput
            id={fieldId('s1-repo')}
            label="Repo"
            size="xs"
            value={getStringField(s1, 'repo')}
            onChange={(e) => setText('slide1', 'repo', e.target.value)}
            placeholder="cobra"
            autoComplete="off"
          />
        </div>

        <div className="form-row-2">
          <TextInput
            id={fieldId('s1-bigTitle')}
            label="Big Title"
            size="xs"
            value={getStringField(s1, 'bigTitle')}
            onChange={(e) => setText('slide1', 'bigTitle', e.target.value)}
            placeholder="Cobra"
            autoComplete="off"
          />
          <TextInput
            id={fieldId('s1-stars')}
            label="Stars"
            size="xs"
            value={getStringField(s1, 'stars')}
            onChange={(e) => setText('slide1', 'stars', e.target.value)}
            placeholder="44.1k"
            autoComplete="off"
          />
        </div>

        <TextInput
          id={fieldId('s1-highlightedText')}
          label="Highlighted Language"
          size="xs"
          value={getStringField(s1, 'highlightedText')}
          onChange={(e) => setText('slide1', 'highlightedText', e.target.value)}
          placeholder="Go (golang)"
          autoComplete="off"
        />

        <Textarea
          id={fieldId('s1-description')}
          label="Description"
          size="xs"
          rows={2}
          value={getStringField(s1, 'description')}
          onChange={(e) => setText('slide1', 'description', e.target.value)}
          placeholder="A Commander for modern Go CLI applications."
        />

        <Textarea
          id={fieldId('s1-about')}
          label="About"
          size="xs"
          rows={2}
          value={getStringField(s1, 'about')}
          onChange={(e) => setText('slide1', 'about', e.target.value)}
          placeholder="Short summary shown beneath description."
        />

        <StringListEditor
          idBase={fieldId('s1-tag')}
          label="Tags"
          items={tags}
          placeholder="golang"
          addLabel="Add Tag"
          hint="First 6 tags are displayed on Slide 1."
          onAdd={() => onDataChange(addSlideListItem(data, 'slide1', 'tags', ''))}
          onChange={(idx, value) =>
            onDataChange(updateSlideStringListItem(data, 'slide1', 'tags', idx, value))
          }
          onRemove={(idx) => onDataChange(removeSlideListItem(data, 'slide1', 'tags', idx))}
        />

        <div className="form-row-3">
          <TextInput
            id={fieldId('s1-watchers')}
            label="Watchers"
            type="number"
            min="0"
            step="1"
            size="xs"
            value={getNumberFieldInput(s1, 'watchers')}
            onChange={(e) => setNumber('slide1', 'watchers', e)}
            placeholder="364"
          />
          <TextInput
            id={fieldId('s1-forks')}
            label="Forks"
            type="number"
            min="0"
            step="1"
            size="xs"
            value={getNumberFieldInput(s1, 'forks')}
            onChange={(e) => setNumber('slide1', 'forks', e)}
            placeholder="3154"
          />
          <TextInput
            id={fieldId('s1-contributorsCount')}
            label="Contribs"
            type="number"
            min="0"
            step="1"
            size="xs"
            value={getNumberFieldInput(s1, 'contributorsCount')}
            onChange={(e) => setNumber('slide1', 'contributorsCount', e)}
            placeholder="280"
          />
        </div>

        <div className="form-row-3">
          <TextInput
            id={fieldId('s1-latestRelease')}
            label="Release"
            size="xs"
            value={getStringField(s1, 'latestRelease')}
            onChange={(e) => setText('slide1', 'latestRelease', e.target.value)}
            placeholder="v1.10.2"
            autoComplete="off"
          />
          <TextInput
            id={fieldId('s1-license')}
            label="License"
            size="xs"
            value={getStringField(s1, 'license')}
            onChange={(e) => setText('slide1', 'license', e.target.value)}
            placeholder="Apache-2.0"
            autoComplete="off"
          />
          <TextInput
            id={fieldId('s1-activity')}
            label="Activity"
            size="xs"
            value={getStringField(s1, 'activity')}
            onChange={(e) => setText('slide1', 'activity', e.target.value)}
            placeholder="Active"
            autoComplete="off"
          />
        </div>

        <div className="form-row-2">
          <TextInput
            id={fieldId('s1-langGoPct')}
            label="Primary Lang %"
            type="number"
            min="0"
            max="100"
            step="0.1"
            size="xs"
            value={getNumberFieldInput(s1, 'langGoPct')}
            onChange={(e) => setNumber('slide1', 'langGoPct', e)}
            placeholder="98.7"
          />
          <TextInput
            id={fieldId('s1-langOtherPct')}
            label="Other Lang %"
            type="number"
            min="0"
            max="100"
            step="0.1"
            size="xs"
            value={getNumberFieldInput(s1, 'langOtherPct')}
            onChange={(e) => setNumber('slide1', 'langOtherPct', e)}
            placeholder="1.3"
          />
        </div>

        <StringListEditor
          idBase={fieldId('s1-avatar')}
          label="Contributor Avatars"
          items={avatars}
          placeholder="https://avatars.githubusercontent.com/..."
          addLabel="Add Avatar"
          inputType="url"
          hint="HTTP/HTTPS URLs; up to 4 slots display on Slide 1."
          onAdd={() => onDataChange(addSlideListItem(data, 'slide1', 'contributorAvatars', ''))}
          onChange={(idx, value) =>
            onDataChange(updateSlideStringListItem(data, 'slide1', 'contributorAvatars', idx, value))
          }
          onRemove={(idx) =>
            onDataChange(removeSlideListItem(data, 'slide1', 'contributorAvatars', idx))
          }
        />

        <TextInput
          id={fieldId('s1-bg')}
          label="Background Image Path"
          size="xs"
          value={getStringField(s1, 'backgroundImage')}
          onChange={(e) => setText('slide1', 'backgroundImage', e.target.value)}
          placeholder="/slide1-bg.jpg"
          autoComplete="off"
        />
      </div>
    );
  };

  const renderSlide2Form = () => {
    const s2 = getSlideObject(data, 'slide2');
    const features = getStringList(s2, 'features');

    return (
      <div className="form-fields-stack">
        <TextInput
          id={fieldId('s2-headline')}
          label="Headline"
          size="xs"
          value={getStringField(s2, 'headline')}
          onChange={(e) => setText('slide2', 'headline', e.target.value)}
          placeholder="Solve CLI Boilerplate with Zero Friction."
        />

        <Textarea
          id={fieldId('s2-pain')}
          label="The Pain"
          size="xs"
          rows={3}
          value={getStringField(s2, 'pain')}
          onChange={(e) => setText('slide2', 'pain', e.target.value)}
          placeholder="Describe the developer pain point…"
        />

        <Textarea
          id={fieldId('s2-cure')}
          label="The Cure"
          size="xs"
          rows={3}
          value={getStringField(s2, 'cure')}
          onChange={(e) => setText('slide2', 'cure', e.target.value)}
          placeholder="Describe how the library solves it…"
        />

        <StringListEditor
          idBase={fieldId('s2-feature')}
          label="Features"
          items={features}
          placeholder="Type-Safe: Leverages Go compiler checks."
          addLabel="Add Feature"
          onAdd={() => onDataChange(addSlideListItem(data, 'slide2', 'features', ''))}
          onChange={(idx, value) =>
            onDataChange(updateSlideStringListItem(data, 'slide2', 'features', idx, value))
          }
          onRemove={(idx) => onDataChange(removeSlideListItem(data, 'slide2', 'features', idx))}
        />

        <TextInput
          id={fieldId('s2-bg')}
          label="Background Image Path"
          size="xs"
          value={getStringField(s2, 'backgroundImage')}
          onChange={(e) => setText('slide2', 'backgroundImage', e.target.value)}
          placeholder="/background.png"
          autoComplete="off"
        />
      </div>
    );
  };

  const renderSlide3Form = () => {
    const s3 = getSlideObject(data, 'slide3');

    return (
      <div className="form-fields-stack">
        <TextInput
          id={fieldId('s3-headline')}
          label="Headline"
          size="xs"
          value={getStringField(s3, 'headline')}
          onChange={(e) => setText('slide3', 'headline', e.target.value)}
          placeholder="Standard Library—But Smarter."
        />

        <Textarea
          id={fieldId('s3-beforeCode')}
          label="Before Code (Manual)"
          size="xs"
          rows={5}
          spellCheck={false}
          classNames={{ input: 'form-code-textarea' }}
          value={getStringField(s3, 'beforeCode')}
          onChange={(e) => setText('slide3', 'beforeCode', e.target.value)}
          placeholder="// Before snippet"
        />

        <Textarea
          id={fieldId('s3-afterCode')}
          label="After Code (With Library)"
          size="xs"
          rows={5}
          spellCheck={false}
          classNames={{ input: 'form-code-textarea' }}
          value={getStringField(s3, 'afterCode')}
          onChange={(e) => setText('slide3', 'afterCode', e.target.value)}
          placeholder="// After snippet"
        />

        <Textarea
          id={fieldId('s3-takeaway')}
          label="Takeaway"
          size="xs"
          rows={2}
          value={getStringField(s3, 'takeaway')}
          onChange={(e) => setText('slide3', 'takeaway', e.target.value)}
          placeholder="Key developer experience insight…"
        />

        <TextInput
          id={fieldId('s3-bg')}
          label="Background Image Path"
          size="xs"
          value={getStringField(s3, 'backgroundImage')}
          onChange={(e) => setText('slide3', 'backgroundImage', e.target.value)}
          placeholder="/background.png"
          autoComplete="off"
        />
      </div>
    );
  };

  const renderSlide4Form = () => {
    const s4 = getSlideObject(data, 'slide4');
    const points = getObjectList<Slide4Point>(s4, 'points');

    return (
      <div className="form-fields-stack">
        <TextInput
          id={fieldId('s4-headline')}
          label="Headline"
          size="xs"
          value={getStringField(s4, 'headline')}
          onChange={(e) => setText('slide4', 'headline', e.target.value)}
          placeholder="Designed for Real-World Go Projects."
        />

        <div className="form-list-section">
          <div className="panel-label-row">
            <span className="caption-field-label">Points</span>
            <Button
              size="xs"
              variant="default"
              leftSection={<Plus size={12} aria-hidden="true" />}
              onClick={() =>
                onDataChange(addSlideListItem< 'slide4', Slide4Point>(data, 'slide4', 'points', { title: '', desc: '' }))
              }
            >
              Add Point
            </Button>
          </div>
          {points.length === 0 ? (
            <p className="form-empty-list">No points yet.</p>
          ) : (
            <div className="form-card-list">
              {points.map((pt, idx) => (
                <div key={idx} className="form-item-card">
                  <div className="form-item-card-header">
                    <span className="form-item-index">Point {idx + 1}</span>
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="red"
                      onClick={() => onDataChange(removeSlideListItem(data, 'slide4', 'points', idx))}
                      aria-label={`Remove point ${idx + 1}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </ActionIcon>
                  </div>
                  <TextInput
                    id={fieldId(`s4-point-title-${idx}`)}
                    aria-label={`Point ${idx + 1} title`}
                    size="xs"
                    value={typeof pt.title === 'string' ? pt.title : ''}
                    onChange={(e) =>
                      onDataChange(
                        updateSlideObjectListItem<'slide4', Slide4Point>(data, 'slide4', 'points', idx, {
                          title: e.target.value,
                        }),
                      )
                    }
                    placeholder="Title"
                  />
                  <Textarea
                    id={fieldId(`s4-point-desc-${idx}`)}
                    aria-label={`Point ${idx + 1} description`}
                    size="xs"
                    rows={2}
                    value={typeof pt.desc === 'string' ? pt.desc : ''}
                    onChange={(e) =>
                      onDataChange(
                        updateSlideObjectListItem<'slide4', Slide4Point>(data, 'slide4', 'points', idx, {
                          desc: e.target.value,
                        }),
                      )
                    }
                    placeholder="Description"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <TextInput
          id={fieldId('s4-bg')}
          label="Background Image Path"
          size="xs"
          value={getStringField(s4, 'backgroundImage')}
          onChange={(e) => setText('slide4', 'backgroundImage', e.target.value)}
          placeholder="/background.png"
          autoComplete="off"
        />
      </div>
    );
  };

  const renderSlide5Form = () => {
    const s5 = getSlideObject(data, 'slide5');
    const resources = getObjectList<Slide5Resource>(s5, 'resources');
    const ctas = getObjectList<Slide5Cta>(s5, 'ctas');

    return (
      <div className="form-fields-stack">
        <TextInput
          id={fieldId('s5-headline')}
          label="Headline"
          size="xs"
          value={getStringField(s5, 'headline')}
          onChange={(e) => setText('slide5', 'headline', e.target.value)}
          placeholder="Add This to Your Go.mod Today."
        />

        <TextInput
          id={fieldId('s5-quickstart')}
          label="Quickstart Command"
          size="xs"
          spellCheck={false}
          value={getStringField(s5, 'quickstart')}
          onChange={(e) => setText('slide5', 'quickstart', e.target.value)}
          placeholder="go get github.com/spf13/cobra@latest"
          autoComplete="off"
        />

        <Textarea
          id={fieldId('s5-minimalSetup')}
          label="Minimal Setup Snippet"
          size="xs"
          rows={5}
          spellCheck={false}
          classNames={{ input: 'form-code-textarea' }}
          value={getStringField(s5, 'minimalSetup')}
          onChange={(e) => setText('slide5', 'minimalSetup', e.target.value)}
          placeholder="import ..."
        />

        <div className="form-list-section">
          <div className="panel-label-row">
            <span className="caption-field-label">Resources</span>
            <Button
              size="xs"
              variant="default"
              leftSection={<Plus size={12} aria-hidden="true" />}
              onClick={() =>
                onDataChange(
                  addSlideListItem<'slide5', Slide5Resource>(data, 'slide5', 'resources', {
                    label: '',
                    url: '',
                  }),
                )
              }
            >
              Add Resource
            </Button>
          </div>
          {resources.length === 0 ? (
            <p className="form-empty-list">No resources yet.</p>
          ) : (
            <div className="form-card-list">
              {resources.map((res, idx) => (
                <div key={idx} className="form-item-card">
                  <div className="form-item-card-header">
                    <span className="form-item-index">Resource {idx + 1}</span>
                    <ActionIcon
                      size="sm"
                      variant="subtle"
                      color="red"
                      onClick={() => onDataChange(removeSlideListItem(data, 'slide5', 'resources', idx))}
                      aria-label={`Remove resource ${idx + 1}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </ActionIcon>
                  </div>
                  <div className="form-row-2">
                    <TextInput
                      id={fieldId(`s5-res-label-${idx}`)}
                      aria-label={`Resource ${idx + 1} label`}
                      size="xs"
                      value={typeof res.label === 'string' ? res.label : ''}
                      onChange={(e) =>
                        onDataChange(
                          updateSlideObjectListItem<'slide5', Slide5Resource>(
                            data,
                            'slide5',
                            'resources',
                            idx,
                            { label: e.target.value },
                          ),
                        )
                      }
                      placeholder="Docs"
                    />
                    <TextInput
                      id={fieldId(`s5-res-url-${idx}`)}
                      aria-label={`Resource ${idx + 1} URL`}
                      size="xs"
                      value={typeof res.url === 'string' ? res.url : ''}
                      onChange={(e) =>
                        onDataChange(
                          updateSlideObjectListItem<'slide5', Slide5Resource>(
                            data,
                            'slide5',
                            'resources',
                            idx,
                            { url: e.target.value },
                          ),
                        )
                      }
                      placeholder="cobra.dev"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="form-list-section">
          <div className="panel-label-row">
            <span className="caption-field-label">CTAs</span>
            <Button
              size="xs"
              variant="default"
              leftSection={<Plus size={12} aria-hidden="true" />}
              onClick={() =>
                onDataChange(
                  addSlideListItem<'slide5', Slide5Cta>(data, 'slide5', 'ctas', {
                    icon: '⭐',
                    text: '',
                  }),
                )
              }
            >
              Add CTA
            </Button>
          </div>
          {ctas.length === 0 ? (
            <p className="form-empty-list">No CTAs yet.</p>
          ) : (
            <div className="form-card-list">
              {ctas.map((cta, idx) => (
                <div key={idx} className="form-list-row form-cta-row">
                  <TextInput
                    id={fieldId(`s5-cta-icon-${idx}`)}
                    aria-label={`CTA ${idx + 1} icon`}
                    size="xs"
                    style={{ width: 52 }}
                    value={typeof cta.icon === 'string' ? cta.icon : ''}
                    onChange={(e) =>
                      onDataChange(
                        updateSlideObjectListItem<'slide5', Slide5Cta>(data, 'slide5', 'ctas', idx, {
                          icon: e.target.value,
                        }),
                      )
                    }
                    placeholder="⭐"
                  />
                  <TextInput
                    id={fieldId(`s5-cta-text-${idx}`)}
                    aria-label={`CTA ${idx + 1} text`}
                    size="xs"
                    style={{ flex: 1 }}
                    value={typeof cta.text === 'string' ? cta.text : ''}
                    onChange={(e) =>
                      onDataChange(
                        updateSlideObjectListItem<'slide5', Slide5Cta>(data, 'slide5', 'ctas', idx, {
                          text: e.target.value,
                        }),
                      )
                    }
                    placeholder="Save this post for later."
                  />
                  <ActionIcon
                    size="sm"
                    variant="subtle"
                    color="red"
                    onClick={() => onDataChange(removeSlideListItem(data, 'slide5', 'ctas', idx))}
                    aria-label={`Remove CTA ${idx + 1}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </ActionIcon>
                </div>
              ))}
            </div>
          )}
        </div>

        <TextInput
          id={fieldId('s5-bg')}
          label="Background Image Path"
          size="xs"
          value={getStringField(s5, 'backgroundImage')}
          onChange={(e) => setText('slide5', 'backgroundImage', e.target.value)}
          placeholder="/background.png"
          autoComplete="off"
        />
      </div>
    );
  };

  const renderActiveSlideForm = () => {
    if (isVariableDeck && activeBlock) {
      switch (activeBlock.type) {
        case 'REPO_HERO':
          return renderSlide1Form();
        case 'PAIN_CURE':
          return renderSlide2Form();
        case 'CODE_DIFF':
          return renderSlide3Form();
        case 'DEEP_DIVE_GRID':
          return renderSlide4Form();
        case 'BENTO_GRID':
          return (
            <BentoGridSlideForm
              idPrefix={idPrefix}
              block={activeBlock as BentoGridSlideBlock}
              onChange={(nextBlock) =>
                onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, nextBlock))
              }
            />
          );
        case 'DIAGRAM':
          return (
            <DiagramSlideForm
              idPrefix={idPrefix}
              block={activeBlock as DiagramSlideBlock}
              onChange={(nextBlock) =>
                onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, nextBlock))
              }
            />
          );
        case 'QUICKSTART_CTA':
          return renderSlide5Form();
        case 'STEP_CODE':
          return (
            <StepCodeSlideForm
              idPrefix={idPrefix}
              block={activeBlock as StepCodeSlideBlock}
              onChange={(nextBlock) =>
                onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, nextBlock))
              }
            />
          );
        case 'VS_TABLE':
          return (
            <VsTableSlideForm
              idPrefix={idPrefix}
              block={activeBlock as VsTableSlideBlock}
              onChange={(nextBlock) =>
                onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, nextBlock))
              }
            />
          );
        case 'HOOK_STAT':
          return (
            <HookStatSlideForm
              idPrefix={idPrefix}
              block={activeBlock as HookStatSlideBlock}
              onChange={(nextBlock) =>
                onRawDataChange(updateSlideBlockAt(rawData, safeVariableIndex, nextBlock))
              }
            />
          );
      }
    }
    switch (safeLegacyTab) {
      case 1:
        return renderSlide1Form();
      case 2:
        return renderSlide2Form();
      case 3:
        return renderSlide3Form();
      case 4:
        return renderSlide4Form();
      case 5:
        return renderSlide5Form();
    }
  };

  return (
    <div className="panel-section tabbed-slide-editor">
      <div className="panel-label-row tabbed-editor-header">
        <span className="section-title">Slide Content</span>
        <div className="auto-inline-actions">
          {effectiveError && <span className="json-warning-text">Invalid JSON</span>}
          {!effectiveError && lintWarnings.length > 0 && (
            <Tooltip
              label={lintWarnings.map((w) => w.message).join(' • ')}
              multiline
              maw={340}
            >
              <Badge
                size="xs"
                variant="light"
                color="yellow"
                leftSection={<AlertTriangle size={11} aria-hidden="true" />}
                role="status"
                data-testid="editor-lint-summary"
              >
                {formatLintSummaryLabel(lintWarnings)}
              </Badge>
            </Tooltip>
          )}
          {headerActions}
        </div>
      </div>

      <SegmentedControl
        size="xs"
        fullWidth
        value={editorMode}
        onChange={(val) => handleModeSelect(val as EditorMode)}
        aria-label="Editor mode"
        className="editor-mode-toggle"
        data={[
          {
            value: 'form',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <SlidersHorizontal size={13} aria-hidden="true" />
                Form
              </span>
            ),
          },
          {
            value: 'json',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Code2 size={13} aria-hidden="true" />
                Raw JSON
              </span>
            ),
          },
        ]}
      />

      {editorMode === 'form' ? (
        <div className="form-editor-shell">
          <Tabs
            value={String(activeTabNum)}
            onChange={(val) => {
              if (val) onActiveSlideTabChange(Number(val));
            }}
            variant="pills"
          >
            <Tabs.List
              className={`slide-form-tabs ${isVariableDeck ? 'slide-form-tabs--variable' : ''}`}
              aria-label="Slide tabs"
            >
              {isVariableDeck
                ? deckSlides.map((block, idx) => {
                    const num = idx + 1;
                    const meta = SLIDE_BLOCK_META[block.type];
                    const isActive = safeVariableIndex === idx;
                    const tabWarnings = getWarningsForSlide(lintWarnings, num);
                    return (
                      <Tabs.Tab
                        key={block.id ?? `${block.type}-${idx}`}
                        value={String(num)}
                        id={fieldId(`slide-tab-${num}`)}
                        aria-controls={fieldId(`slide-tabpanel-${num}`)}
                        className={`slide-form-tab ${isActive ? 'active' : ''} ${tabWarnings.length > 0 ? 'has-warning' : ''}`}
                        title={`Slide ${num}: ${meta.label} (${block.type})${tabWarnings.length > 0 ? ` — ${tabWarnings.map((w) => w.message).join('; ')}` : ''}`}
                      >
                        <span>S{num} · {meta.shortLabel}</span>
                        {tabWarnings.length > 0 && (
                          <>
                            <span className="slide-form-tab-warn-dot" aria-hidden="true" />
                            <span className="sr-only">
                              {' '}({formatLintSummaryLabel(tabWarnings)})
                            </span>
                          </>
                        )}
                      </Tabs.Tab>
                    );
                  })
                : SLIDE_TABS.map((tab) => {
                    const tabWarnings = getWarningsForSlide(lintWarnings, tab.num);
                    return (
                      <Tabs.Tab
                        key={tab.num}
                        value={String(tab.num)}
                        id={fieldId(`slide-tab-${tab.num}`)}
                        aria-controls={fieldId(`slide-tabpanel-${tab.num}`)}
                        className={`slide-form-tab ${safeLegacyTab === tab.num ? 'active' : ''} ${tabWarnings.length > 0 ? 'has-warning' : ''}`}
                        title={`Slide ${tab.num}: ${tab.label}${tabWarnings.length > 0 ? ` — ${tabWarnings.map((w) => w.message).join('; ')}` : ''}`}
                      >
                        <span>{tab.shortLabel}</span>
                        {tabWarnings.length > 0 && (
                          <>
                            <span className="slide-form-tab-warn-dot" aria-hidden="true" />
                            <span className="sr-only">
                              {' '}({formatLintSummaryLabel(tabWarnings)})
                            </span>
                          </>
                        )}
                      </Tabs.Tab>
                    );
                  })}
            </Tabs.List>
          </Tabs>

          <div
            id={fieldId(`slide-tabpanel-${isVariableDeck ? safeVariableIndex + 1 : safeLegacyTab}`)}
            role="tabpanel"
            aria-labelledby={fieldId(`slide-tab-${isVariableDeck ? safeVariableIndex + 1 : safeLegacyTab}`)}
            className="slide-form-panel"
          >
            <div className="slide-form-panel-title">
              {isVariableDeck && activeBlock ? (
                <>
                  Slide {safeVariableIndex + 1} — {SLIDE_BLOCK_META[activeBlock.type].label}
                  <span className="slide-type-pill">{activeBlock.type}</span>
                </>
              ) : (
                <>
                  Slide {currentTab.num} — {currentTab.label}
                </>
              )}
            </div>
            {activeSlideWarnings.length > 0 && (
              <Alert
                variant="light"
                color="yellow"
                icon={<AlertTriangle size={14} aria-hidden="true" />}
                role="status"
                data-testid="editor-slide-lint-warnings"
              >
                <ul className="editor-lint-warning-list">
                  {activeSlideWarnings.map((warning, idx) => (
                    <li key={`${warning.ruleId}-${warning.slideNumber ?? 'deck'}-${idx}`}>
                      {warning.message}
                    </li>
                  ))}
                </ul>
              </Alert>
            )}
            {onReviseActiveSlide && (
              <div className="slide-ai-toolbar" data-testid="slide-ai-toolbar">
                <TextInput
                  id={fieldId('slide-ai-instruction')}
                  size="xs"
                  value={aiInstruction}
                  maxLength={SLIDE_AI_MAX_INSTRUCTION_CHARS}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  placeholder="Optional guidance (e.g. sharper hook, fewer lines)…"
                  aria-label="Optional slide revision instruction"
                  disabled={isRevisingSlide || Boolean(effectiveError)}
                />
                <div className="slide-ai-actions">
                  <Button
                    size="xs"
                    variant="default"
                    data-testid="btn-regenerate-slide"
                    disabled={isRevisingSlide || Boolean(effectiveError) || (isVariableDeck ? !activeBlock : false)}
                    loading={isRevisingSlide && slideRevisionMode === 'REGENERATE'}
                    leftSection={!(isRevisingSlide && slideRevisionMode === 'REGENERATE') ? <RefreshCw size={12} aria-hidden="true" /> : undefined}
                    onClick={() => void onReviseActiveSlide('REGENERATE', aiInstruction.trim() || undefined)}
                  >
                    Regenerate this slide
                  </Button>
                  <Button
                    size="xs"
                    variant="default"
                    data-testid="btn-shorten-slide"
                    disabled={isRevisingSlide || Boolean(effectiveError) || (isVariableDeck ? !activeBlock : false)}
                    loading={isRevisingSlide && slideRevisionMode === 'SHORTEN'}
                    leftSection={!(isRevisingSlide && slideRevisionMode === 'SHORTEN') ? <Minimize2 size={12} aria-hidden="true" /> : undefined}
                    onClick={() => void onReviseActiveSlide('SHORTEN', aiInstruction.trim() || undefined)}
                  >
                    Shorten to fit
                  </Button>
                </div>
                {slideRevisionError && (
                  <Alert
                    variant="light"
                    color="red"
                    role="alert"
                    data-testid="slide-ai-error"
                    withCloseButton={Boolean(onDismissSlideRevisionError)}
                    onClose={onDismissSlideRevisionError}
                    closeButtonLabel="Dismiss slide revision error"
                  >
                    {slideRevisionError}
                  </Alert>
                )}
                {slideRevisionWarnings.length > 0 && (
                  <Alert
                    variant="light"
                    color="yellow"
                    icon={<Sparkles size={14} aria-hidden="true" />}
                    role="status"
                    data-testid="slide-ai-warnings"
                  >
                    <ul className="editor-lint-warning-list">
                      {slideRevisionWarnings.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </Alert>
                )}
              </div>
            )}
            {rawData === null && (
              <p className="caption-field-hint">
                Generate JSON above or edit any field below to start building slides.
              </p>
            )}
            {renderActiveSlideForm()}
          </div>
        </div>
      ) : (
        <div className="raw-json-panel">
          <Textarea
            id={jsonTextareaId}
            aria-label="Slide Data (JSON)"
            classNames={{ input: `textarea-json ${effectiveError ? 'has-error' : ''}` }}
            spellCheck={false}
            value={jsonInput}
            onChange={handleRawJsonChange}
            placeholder={jsonPlaceholder}
            aria-invalid={Boolean(effectiveError)}
          />
          {effectiveError && (
            <Alert color="red" variant="light" icon={<AlertTriangle size={14} aria-hidden="true" />}>
              <div className="json-error-box-inner">
                {switchBlockedMessage && <strong>{switchBlockedMessage}</strong>}
                <span>Error: {effectiveError}</span>
                <Button
                  size="xs"
                  variant="default"
                  onClick={handleRepairClick}
                  leftSection={<Wrench size={12} aria-hidden="true" />}
                >
                  Auto-Repair JSON
                </Button>
              </div>
            </Alert>
          )}
        </div>
      )}

      {copyError && (
        <Alert color="red" variant="light" mt="xs">
          {copyError}
        </Alert>
      )}
    </div>
  );
}
