import { useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { AlertTriangle, Code2, Loader2, Minimize2, Plus, RefreshCw, SlidersHorizontal, Sparkles, Trash2, Wrench } from 'lucide-react';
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
        <button type="button" className="btn btn-sm form-add-btn" onClick={onAdd}>
          <Plus size={12} aria-hidden="true" />
          {addLabel}
        </button>
      </div>
      {hint && <p className="caption-field-hint">{hint}</p>}
      {items.length === 0 ? (
        <p className="form-empty-list">No items yet.</p>
      ) : (
        <div className="form-list-rows">
          {items.map((item, idx) => (
            <div key={idx} className="form-list-row">
              <input
                type={inputType}
                id={`${idBase}-${idx}`}
                aria-label={`${label} ${idx + 1}`}
                className="channel-handle-input form-input-compact"
                value={item}
                onChange={(e) => onChange(idx, e.target.value)}
                placeholder={placeholder}
                autoComplete="off"
              />
              <button
                type="button"
                className="btn btn-sm form-remove-btn"
                onClick={() => onRemove(idx)}
                aria-label={`Remove ${label} ${idx + 1}`}
                title="Remove"
              >
                <Trash2 size={13} aria-hidden="true" />
              </button>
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
  const tabCount = isVariableDeck ? deckSlides.length : SLIDE_TABS.length;
  const safeLegacyTab = Math.min(Math.max(1, activeSlideTab), SLIDE_TABS.length) as SlideNumber;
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

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (tabCount === 0) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      const nextNum = ((index + 1) % tabCount) + 1;
      onActiveSlideTabChange(nextNum);
      document.getElementById(fieldId(`slide-tab-${nextNum}`))?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      const prevNum = ((index - 1 + tabCount) % tabCount) + 1;
      onActiveSlideTabChange(prevNum);
      document.getElementById(fieldId(`slide-tab-${prevNum}`))?.focus();
    }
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
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-owner')}>Owner</label>
            <input
              id={fieldId('s1-owner')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'owner')}
              onChange={(e) => setText('slide1', 'owner', e.target.value)}
              placeholder="spf13"
              autoComplete="off"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-repo')}>Repo</label>
            <input
              id={fieldId('s1-repo')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'repo')}
              onChange={(e) => setText('slide1', 'repo', e.target.value)}
              placeholder="cobra"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-bigTitle')}>Big Title</label>
            <input
              id={fieldId('s1-bigTitle')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'bigTitle')}
              onChange={(e) => setText('slide1', 'bigTitle', e.target.value)}
              placeholder="Cobra"
              autoComplete="off"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-stars')}>Stars</label>
            <input
              id={fieldId('s1-stars')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'stars')}
              onChange={(e) => setText('slide1', 'stars', e.target.value)}
              placeholder="44.1k"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s1-highlightedText')}>Highlighted Language</label>
          <input
            id={fieldId('s1-highlightedText')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s1, 'highlightedText')}
            onChange={(e) => setText('slide1', 'highlightedText', e.target.value)}
            placeholder="Go (golang)"
            autoComplete="off"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s1-description')}>Description</label>
          <textarea
            id={fieldId('s1-description')}
            rows={2}
            className="channel-handle-input form-textarea-compact"
            value={getStringField(s1, 'description')}
            onChange={(e) => setText('slide1', 'description', e.target.value)}
            placeholder="A Commander for modern Go CLI applications."
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s1-about')}>About</label>
          <textarea
            id={fieldId('s1-about')}
            rows={2}
            className="channel-handle-input form-textarea-compact"
            value={getStringField(s1, 'about')}
            onChange={(e) => setText('slide1', 'about', e.target.value)}
            placeholder="Short summary shown beneath description."
          />
        </div>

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
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-watchers')}>Watchers</label>
            <input
              id={fieldId('s1-watchers')}
              type="number"
              min="0"
              step="1"
              className="channel-handle-input form-input-compact"
              value={getNumberFieldInput(s1, 'watchers')}
              onChange={(e) => setNumber('slide1', 'watchers', e)}
              placeholder="364"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-forks')}>Forks</label>
            <input
              id={fieldId('s1-forks')}
              type="number"
              min="0"
              step="1"
              className="channel-handle-input form-input-compact"
              value={getNumberFieldInput(s1, 'forks')}
              onChange={(e) => setNumber('slide1', 'forks', e)}
              placeholder="3154"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-contributorsCount')}>Contribs</label>
            <input
              id={fieldId('s1-contributorsCount')}
              type="number"
              min="0"
              step="1"
              className="channel-handle-input form-input-compact"
              value={getNumberFieldInput(s1, 'contributorsCount')}
              onChange={(e) => setNumber('slide1', 'contributorsCount', e)}
              placeholder="280"
            />
          </div>
        </div>

        <div className="form-row-3">
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-latestRelease')}>Release</label>
            <input
              id={fieldId('s1-latestRelease')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'latestRelease')}
              onChange={(e) => setText('slide1', 'latestRelease', e.target.value)}
              placeholder="v1.10.2"
              autoComplete="off"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-license')}>License</label>
            <input
              id={fieldId('s1-license')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'license')}
              onChange={(e) => setText('slide1', 'license', e.target.value)}
              placeholder="Apache-2.0"
              autoComplete="off"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-activity')}>Activity</label>
            <input
              id={fieldId('s1-activity')}
              type="text"
              className="channel-handle-input form-input-compact"
              value={getStringField(s1, 'activity')}
              onChange={(e) => setText('slide1', 'activity', e.target.value)}
              placeholder="Active"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="form-row-2">
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-langGoPct')}>Primary Lang %</label>
            <input
              id={fieldId('s1-langGoPct')}
              type="number"
              min="0"
              max="100"
              step="0.1"
              className="channel-handle-input form-input-compact"
              value={getNumberFieldInput(s1, 'langGoPct')}
              onChange={(e) => setNumber('slide1', 'langGoPct', e)}
              placeholder="98.7"
            />
          </div>
          <div className="form-field">
            <label className="caption-field-label" htmlFor={fieldId('s1-langOtherPct')}>Other Lang %</label>
            <input
              id={fieldId('s1-langOtherPct')}
              type="number"
              min="0"
              max="100"
              step="0.1"
              className="channel-handle-input form-input-compact"
              value={getNumberFieldInput(s1, 'langOtherPct')}
              onChange={(e) => setNumber('slide1', 'langOtherPct', e)}
              placeholder="1.3"
            />
          </div>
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

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s1-bg')}>Background Image Path</label>
          <input
            id={fieldId('s1-bg')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s1, 'backgroundImage')}
            onChange={(e) => setText('slide1', 'backgroundImage', e.target.value)}
            placeholder="/slide1-bg.jpg"
            autoComplete="off"
          />
        </div>
      </div>
    );
  };

  const renderSlide2Form = () => {
    const s2 = getSlideObject(data, 'slide2');
    const features = getStringList(s2, 'features');

    return (
      <div className="form-fields-stack">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s2-headline')}>Headline</label>
          <input
            id={fieldId('s2-headline')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s2, 'headline')}
            onChange={(e) => setText('slide2', 'headline', e.target.value)}
            placeholder="Solve CLI Boilerplate with Zero Friction."
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s2-pain')}>The Pain</label>
          <textarea
            id={fieldId('s2-pain')}
            rows={3}
            className="channel-handle-input form-textarea-compact"
            value={getStringField(s2, 'pain')}
            onChange={(e) => setText('slide2', 'pain', e.target.value)}
            placeholder="Describe the developer pain point…"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s2-cure')}>The Cure</label>
          <textarea
            id={fieldId('s2-cure')}
            rows={3}
            className="channel-handle-input form-textarea-compact"
            value={getStringField(s2, 'cure')}
            onChange={(e) => setText('slide2', 'cure', e.target.value)}
            placeholder="Describe how the library solves it…"
          />
        </div>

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

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s2-bg')}>Background Image Path</label>
          <input
            id={fieldId('s2-bg')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s2, 'backgroundImage')}
            onChange={(e) => setText('slide2', 'backgroundImage', e.target.value)}
            placeholder="/background.png"
            autoComplete="off"
          />
        </div>
      </div>
    );
  };

  const renderSlide3Form = () => {
    const s3 = getSlideObject(data, 'slide3');

    return (
      <div className="form-fields-stack">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s3-headline')}>Headline</label>
          <input
            id={fieldId('s3-headline')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s3, 'headline')}
            onChange={(e) => setText('slide3', 'headline', e.target.value)}
            placeholder="Standard Library—But Smarter."
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s3-beforeCode')}>Before Code (Manual)</label>
          <textarea
            id={fieldId('s3-beforeCode')}
            rows={5}
            spellCheck={false}
            className="channel-handle-input form-code-textarea"
            value={getStringField(s3, 'beforeCode')}
            onChange={(e) => setText('slide3', 'beforeCode', e.target.value)}
            placeholder="// Before snippet"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s3-afterCode')}>After Code (With Library)</label>
          <textarea
            id={fieldId('s3-afterCode')}
            rows={5}
            spellCheck={false}
            className="channel-handle-input form-code-textarea"
            value={getStringField(s3, 'afterCode')}
            onChange={(e) => setText('slide3', 'afterCode', e.target.value)}
            placeholder="// After snippet"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s3-takeaway')}>Takeaway</label>
          <textarea
            id={fieldId('s3-takeaway')}
            rows={2}
            className="channel-handle-input form-textarea-compact"
            value={getStringField(s3, 'takeaway')}
            onChange={(e) => setText('slide3', 'takeaway', e.target.value)}
            placeholder="Key developer experience insight…"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s3-bg')}>Background Image Path</label>
          <input
            id={fieldId('s3-bg')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s3, 'backgroundImage')}
            onChange={(e) => setText('slide3', 'backgroundImage', e.target.value)}
            placeholder="/background.png"
            autoComplete="off"
          />
        </div>
      </div>
    );
  };

  const renderSlide4Form = () => {
    const s4 = getSlideObject(data, 'slide4');
    const points = getObjectList<Slide4Point>(s4, 'points');

    return (
      <div className="form-fields-stack">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s4-headline')}>Headline</label>
          <input
            id={fieldId('s4-headline')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s4, 'headline')}
            onChange={(e) => setText('slide4', 'headline', e.target.value)}
            placeholder="Designed for Real-World Go Projects."
          />
        </div>

        <div className="form-list-section">
          <div className="panel-label-row">
            <span className="caption-field-label">Points</span>
            <button
              type="button"
              className="btn btn-sm form-add-btn"
              onClick={() =>
                onDataChange(addSlideListItem< 'slide4', Slide4Point>(data, 'slide4', 'points', { title: '', desc: '' }))
              }
            >
              <Plus size={12} aria-hidden="true" />
              Add Point
            </button>
          </div>
          {points.length === 0 ? (
            <p className="form-empty-list">No points yet.</p>
          ) : (
            <div className="form-card-list">
              {points.map((pt, idx) => (
                <div key={idx} className="form-item-card">
                  <div className="form-item-card-header">
                    <span className="form-item-index">Point {idx + 1}</span>
                    <button
                      type="button"
                      className="btn btn-sm form-remove-btn"
                      onClick={() => onDataChange(removeSlideListItem(data, 'slide4', 'points', idx))}
                      aria-label={`Remove point ${idx + 1}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    id={fieldId(`s4-point-title-${idx}`)}
                    aria-label={`Point ${idx + 1} title`}
                    type="text"
                    className="channel-handle-input form-input-compact"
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
                  <textarea
                    id={fieldId(`s4-point-desc-${idx}`)}
                    aria-label={`Point ${idx + 1} description`}
                    rows={2}
                    className="channel-handle-input form-textarea-compact"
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

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s4-bg')}>Background Image Path</label>
          <input
            id={fieldId('s4-bg')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s4, 'backgroundImage')}
            onChange={(e) => setText('slide4', 'backgroundImage', e.target.value)}
            placeholder="/background.png"
            autoComplete="off"
          />
        </div>
      </div>
    );
  };

  const renderSlide5Form = () => {
    const s5 = getSlideObject(data, 'slide5');
    const resources = getObjectList<Slide5Resource>(s5, 'resources');
    const ctas = getObjectList<Slide5Cta>(s5, 'ctas');

    return (
      <div className="form-fields-stack">
        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s5-headline')}>Headline</label>
          <input
            id={fieldId('s5-headline')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s5, 'headline')}
            onChange={(e) => setText('slide5', 'headline', e.target.value)}
            placeholder="Add This to Your Go.mod Today."
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s5-quickstart')}>Quickstart Command</label>
          <input
            id={fieldId('s5-quickstart')}
            type="text"
            spellCheck={false}
            className="channel-handle-input form-input-compact"
            value={getStringField(s5, 'quickstart')}
            onChange={(e) => setText('slide5', 'quickstart', e.target.value)}
            placeholder="go get github.com/spf13/cobra@latest"
            autoComplete="off"
          />
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s5-minimalSetup')}>Minimal Setup Snippet</label>
          <textarea
            id={fieldId('s5-minimalSetup')}
            rows={5}
            spellCheck={false}
            className="channel-handle-input form-code-textarea"
            value={getStringField(s5, 'minimalSetup')}
            onChange={(e) => setText('slide5', 'minimalSetup', e.target.value)}
            placeholder="import ..."
          />
        </div>

        <div className="form-list-section">
          <div className="panel-label-row">
            <span className="caption-field-label">Resources</span>
            <button
              type="button"
              className="btn btn-sm form-add-btn"
              onClick={() =>
                onDataChange(
                  addSlideListItem<'slide5', Slide5Resource>(data, 'slide5', 'resources', {
                    label: '',
                    url: '',
                  }),
                )
              }
            >
              <Plus size={12} aria-hidden="true" />
              Add Resource
            </button>
          </div>
          {resources.length === 0 ? (
            <p className="form-empty-list">No resources yet.</p>
          ) : (
            <div className="form-card-list">
              {resources.map((res, idx) => (
                <div key={idx} className="form-item-card">
                  <div className="form-item-card-header">
                    <span className="form-item-index">Resource {idx + 1}</span>
                    <button
                      type="button"
                      className="btn btn-sm form-remove-btn"
                      onClick={() => onDataChange(removeSlideListItem(data, 'slide5', 'resources', idx))}
                      aria-label={`Remove resource ${idx + 1}`}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="form-row-2">
                    <input
                      id={fieldId(`s5-res-label-${idx}`)}
                      aria-label={`Resource ${idx + 1} label`}
                      type="text"
                      className="channel-handle-input form-input-compact"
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
                    <input
                      id={fieldId(`s5-res-url-${idx}`)}
                      aria-label={`Resource ${idx + 1} URL`}
                      type="text"
                      className="channel-handle-input form-input-compact"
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
            <button
              type="button"
              className="btn btn-sm form-add-btn"
              onClick={() =>
                onDataChange(
                  addSlideListItem<'slide5', Slide5Cta>(data, 'slide5', 'ctas', {
                    icon: '⭐',
                    text: '',
                  }),
                )
              }
            >
              <Plus size={12} aria-hidden="true" />
              Add CTA
            </button>
          </div>
          {ctas.length === 0 ? (
            <p className="form-empty-list">No CTAs yet.</p>
          ) : (
            <div className="form-card-list">
              {ctas.map((cta, idx) => (
                <div key={idx} className="form-list-row form-cta-row">
                  <input
                    id={fieldId(`s5-cta-icon-${idx}`)}
                    aria-label={`CTA ${idx + 1} icon`}
                    type="text"
                    className="channel-handle-input form-input-compact form-cta-icon-input"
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
                  <input
                    id={fieldId(`s5-cta-text-${idx}`)}
                    aria-label={`CTA ${idx + 1} text`}
                    type="text"
                    className="channel-handle-input form-input-compact"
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
                  <button
                    type="button"
                    className="btn btn-sm form-remove-btn"
                    onClick={() => onDataChange(removeSlideListItem(data, 'slide5', 'ctas', idx))}
                    aria-label={`Remove CTA ${idx + 1}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="form-field">
          <label className="caption-field-label" htmlFor={fieldId('s5-bg')}>Background Image Path</label>
          <input
            id={fieldId('s5-bg')}
            type="text"
            className="channel-handle-input form-input-compact"
            value={getStringField(s5, 'backgroundImage')}
            onChange={(e) => setText('slide5', 'backgroundImage', e.target.value)}
            placeholder="/background.png"
            autoComplete="off"
          />
        </div>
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
            <span
              className="slide-strip-lint-badge"
              role="status"
              data-testid="editor-lint-summary"
              title={lintWarnings.map((w) => w.message).join('\n')}
            >
              <AlertTriangle size={11} aria-hidden="true" />
              <span>{formatLintSummaryLabel(lintWarnings)}</span>
            </span>
          )}
          {headerActions}
        </div>
      </div>

      <div className="view-mode-selector editor-mode-toggle" role="group" aria-label="Editor mode">
        <button
          type="button"
          className={`btn-toggle editor-mode-btn ${editorMode === 'form' ? 'active' : ''}`}
          aria-pressed={editorMode === 'form'}
          onClick={() => handleModeSelect('form')}
        >
          <SlidersHorizontal size={13} aria-hidden="true" />
          Form
        </button>
        <button
          type="button"
          className={`btn-toggle editor-mode-btn ${editorMode === 'json' ? 'active' : ''}`}
          aria-pressed={editorMode === 'json'}
          onClick={() => handleModeSelect('json')}
        >
          <Code2 size={13} aria-hidden="true" />
          Raw JSON
        </button>
      </div>

      {editorMode === 'form' ? (
        <div className="form-editor-shell">
          <div
            className={`slide-form-tabs ${isVariableDeck ? 'slide-form-tabs--variable' : ''}`}
            role="tablist"
            aria-label="Slide tabs"
          >
            {isVariableDeck
              ? deckSlides.map((block, idx) => {
                  const num = idx + 1;
                  const meta = SLIDE_BLOCK_META[block.type];
                  const isActive = safeVariableIndex === idx;
                  const tabWarnings = getWarningsForSlide(lintWarnings, num);
                  return (
                    <button
                      key={block.id ?? `${block.type}-${idx}`}
                      id={fieldId(`slide-tab-${num}`)}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={fieldId(`slide-tabpanel-${num}`)}
                      tabIndex={isActive ? 0 : -1}
                      className={`slide-form-tab ${isActive ? 'active' : ''} ${tabWarnings.length > 0 ? 'has-warning' : ''}`}
                      title={`Slide ${num}: ${meta.label} (${block.type})${tabWarnings.length > 0 ? ` — ${tabWarnings.map((w) => w.message).join('; ')}` : ''}`}
                      onClick={() => onActiveSlideTabChange(num)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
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
                    </button>
                  );
                })
              : SLIDE_TABS.map((tab, idx) => {
                  const tabWarnings = getWarningsForSlide(lintWarnings, tab.num);
                  return (
                    <button
                      key={tab.num}
                      id={fieldId(`slide-tab-${tab.num}`)}
                      type="button"
                      role="tab"
                      aria-selected={safeLegacyTab === tab.num}
                      aria-controls={fieldId(`slide-tabpanel-${tab.num}`)}
                      tabIndex={safeLegacyTab === tab.num ? 0 : -1}
                      className={`slide-form-tab ${safeLegacyTab === tab.num ? 'active' : ''} ${tabWarnings.length > 0 ? 'has-warning' : ''}`}
                      title={`Slide ${tab.num}: ${tab.label}${tabWarnings.length > 0 ? ` — ${tabWarnings.map((w) => w.message).join('; ')}` : ''}`}
                      onClick={() => onActiveSlideTabChange(tab.num)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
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
                    </button>
                  );
                })}
          </div>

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
              <div
                className="editor-lint-warning-box"
                role="status"
                data-testid="editor-slide-lint-warnings"
              >
                <AlertTriangle size={13} aria-hidden="true" />
                <ul className="editor-lint-warning-list">
                  {activeSlideWarnings.map((warning, idx) => (
                    <li key={`${warning.ruleId}-${warning.slideNumber ?? 'deck'}-${idx}`}>
                      {warning.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {onReviseActiveSlide && (
              <div className="slide-ai-toolbar" data-testid="slide-ai-toolbar">
                <input
                  id={fieldId('slide-ai-instruction')}
                  type="text"
                  className="channel-handle-input form-input-compact"
                  value={aiInstruction}
                  maxLength={SLIDE_AI_MAX_INSTRUCTION_CHARS}
                  onChange={(e) => setAiInstruction(e.target.value)}
                  placeholder="Optional guidance (e.g. sharper hook, fewer lines)…"
                  aria-label="Optional slide revision instruction"
                  disabled={isRevisingSlide || Boolean(effectiveError)}
                />
                <div className="slide-ai-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    data-testid="btn-regenerate-slide"
                    disabled={isRevisingSlide || Boolean(effectiveError) || (isVariableDeck ? !activeBlock : false)}
                    onClick={() => void onReviseActiveSlide('REGENERATE', aiInstruction.trim() || undefined)}
                  >
                    {isRevisingSlide && slideRevisionMode === 'REGENERATE' ? (
                      <Loader2 size={12} className="spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw size={12} aria-hidden="true" />
                    )}
                    Regenerate this slide
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    data-testid="btn-shorten-slide"
                    disabled={isRevisingSlide || Boolean(effectiveError) || (isVariableDeck ? !activeBlock : false)}
                    onClick={() => void onReviseActiveSlide('SHORTEN', aiInstruction.trim() || undefined)}
                  >
                    {isRevisingSlide && slideRevisionMode === 'SHORTEN' ? (
                      <Loader2 size={12} className="spin" aria-hidden="true" />
                    ) : (
                      <Minimize2 size={12} aria-hidden="true" />
                    )}
                    Shorten to fit
                  </button>
                </div>
                {slideRevisionError && (
                  <div
                    role="alert"
                    className="slide-ai-error-banner"
                    data-testid="slide-ai-error"
                  >
                    <span>{slideRevisionError}</span>
                    {onDismissSlideRevisionError && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={onDismissSlideRevisionError}
                        aria-label="Dismiss slide revision error"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                )}
                {slideRevisionWarnings.length > 0 && (
                  <div
                    role="status"
                    className="editor-lint-warning-box"
                    data-testid="slide-ai-warnings"
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    <ul className="editor-lint-warning-list">
                      {slideRevisionWarnings.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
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
          <label className="sr-only" htmlFor={jsonTextareaId}>
            Slide Data (JSON)
          </label>
          <textarea
            id={jsonTextareaId}
            className={`textarea-json ${effectiveError ? 'has-error' : ''}`}
            spellCheck={false}
            value={jsonInput}
            onChange={handleRawJsonChange}
            placeholder={jsonPlaceholder}
            aria-invalid={Boolean(effectiveError)}
          />
          {effectiveError && (
            <div role="alert" className="json-error-box">
              {switchBlockedMessage && <strong>{switchBlockedMessage}</strong>}
              <span>Error: {effectiveError}</span>
              <button type="button" className="btn btn-sm" onClick={handleRepairClick}>
                <Wrench size={12} aria-hidden="true" />
                Auto-Repair JSON
              </button>
            </div>
          )}
        </div>
      )}

      {copyError && <div role="alert" className="copy-error-text">{copyError}</div>}
    </div>
  );
}
