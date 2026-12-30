import type { ChangeEvent, ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import type { CarouselData } from '../types/carousel';
import type { LintWarning } from '../utils/publishLinter';
import type { EditorMode } from '../utils/slideFormHelpers';
import TabbedSlideEditor from './TabbedSlideEditor';

interface PresetOption {
  key: string;
  label: string;
}

interface EditorPanelProps {
  copyPromptToClipboard: () => void;
  isPromptCopied: boolean;
  copyError: string | null;
  handle: string;
  setHandle: (handle: string) => void;
  repoLink: string;
  setRepoLink: (repoLink: string) => void;
  presetOptions: PresetOption[];
  selectedPreset: string;
  handlePresetChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  onResetPreset: () => void;
  headerTheme: string;
  setHeaderTheme: (theme: string) => void;
  editorMode: EditorMode;
  onEditorModeChange: (mode: EditorMode) => void;
  activeSlideTab: number;
  onActiveSlideTabChange: (slide: number) => void;
  data: CarouselData;
  onDataChange: (next: CarouselData) => void;
  jsonInput: string;
  handleJsonInputChange: (e: ChangeEvent<HTMLTextAreaElement>) => void;
  onRepairJson: () => void;
  jsonError: string | null;
  customFileName: string;
  setCustomFileName: (name: string) => void;
  caption: string;
  onCaptionChange: (value: string) => void;
  hashtagsText: string;
  onHashtagsChange: (value: string) => void;
  onCopyCaption: () => void;
  isCaptionCopied: boolean;
  captionCopyError: string | null;
  hasCaptionContent: boolean;
  lintWarnings?: readonly LintWarning[];
  draftLibrarySlot?: ReactNode;
  brandKitSlot?: ReactNode;
}

export default function EditorPanel({
  copyPromptToClipboard,
  isPromptCopied,
  copyError,
  handle,
  setHandle,
  repoLink,
  setRepoLink,
  presetOptions,
  selectedPreset,
  handlePresetChange,
  onResetPreset,
  headerTheme,
  setHeaderTheme,
  editorMode,
  onEditorModeChange,
  activeSlideTab,
  onActiveSlideTabChange,
  data,
  onDataChange,
  jsonInput,
  handleJsonInputChange,
  onRepairJson,
  jsonError,
  customFileName,
  setCustomFileName,
  caption,
  onCaptionChange,
  hashtagsText,
  onHashtagsChange,
  onCopyCaption,
  isCaptionCopied,
  captionCopyError,
  hasCaptionContent,
  lintWarnings,
  draftLibrarySlot,
  brandKitSlot,
}: EditorPanelProps) {
  return (
    <aside className="editor-panel" aria-label="Carousel Editor">
      {draftLibrarySlot}
      {brandKitSlot}

      <div className="panel-section">
        <label className="section-title" htmlFor="handle-input">Developer Handle</label>
        <input
          type="text"
          id="handle-input"
          className="channel-handle-input"
          value={handle}
          onChange={(e) => setHandle(e.target.value)}
          placeholder="@golang_verse…"
          autoComplete="off"
        />
      </div>

      <div className="highlight-box">
        <label className="section-title" htmlFor="repo-link-input">Target GitHub Repo or Topic</label>
        <div className="input-row">
          <input
            type="text"
            id="repo-link-input"
            className="channel-handle-input"
            value={repoLink}
            onChange={(e) => setRepoLink(e.target.value)}
            placeholder="e.g. github.com/spf13/cobra"
            autoComplete="off"
          />
          <button
            type="button"
            className="btn"
            onClick={copyPromptToClipboard}
            style={{ whiteSpace: 'nowrap' }}
          >
            <span aria-hidden="true">{isPromptCopied ? '✅' : '📋'}</span> {isPromptCopied ? 'Copied!' : 'Copy'}
          </button>
        </div>
        {copyError && <div role="alert" className="copy-error-text">{copyError}</div>}
      </div>

      <div className="panel-section">
        <div className="panel-label-row">
          <label className="section-title" htmlFor="preset-select">Select Preset</label>
          <button type="button" className="btn btn-sm" onClick={onResetPreset}>
            Reset
          </button>
        </div>
        <select
          id="preset-select"
          className="channel-handle-input channel-handle-input--select"
          value={selectedPreset}
          onChange={handlePresetChange}
        >
          {presetOptions.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className="panel-section">
        <label className="section-title" htmlFor="header-theme-select">Header Theme Style</label>
        <select
          id="header-theme-select"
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
        <label className="section-title" htmlFor="filename-input">Custom Export Filename (Optional)</label>
        <input
          type="text"
          id="filename-input"
          className="channel-handle-input"
          value={customFileName}
          onChange={(e) => setCustomFileName(e.target.value)}
          placeholder="e.g. my_awesome_carousel"
          autoComplete="off"
        />
      </div>

      <TabbedSlideEditor
        idPrefix="studio"
        jsonTextareaId="json-input"
        editorMode={editorMode}
        onEditorModeChange={onEditorModeChange}
        activeSlideTab={activeSlideTab}
        onActiveSlideTabChange={onActiveSlideTabChange}
        data={data}
        onDataChange={onDataChange}
        jsonInput={jsonInput}
        onJsonInputChange={handleJsonInputChange}
        onRepairJson={onRepairJson}
        jsonError={jsonError}
        lintWarnings={lintWarnings}
      />

      <div className="caption-editor-card">
        <div className="panel-label-row">
          <span className="section-title">Caption &amp; Hashtags</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onCopyCaption}
            disabled={!hasCaptionContent}
          >
            {isCaptionCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            {isCaptionCopied ? 'Copied!' : 'Copy Post Text'}
          </button>
        </div>

        <label className="caption-field-label" htmlFor="caption-input">Caption</label>
        <textarea
          id="caption-input"
          className="channel-handle-input caption-textarea"
          rows={3}
          value={caption}
          onChange={(e) => onCaptionChange(e.target.value)}
          placeholder="Write your post caption…"
          disabled={Boolean(jsonError)}
        />

        <label className="caption-field-label" htmlFor="hashtags-input">Hashtags</label>
        <input
          type="text"
          id="hashtags-input"
          className="channel-handle-input"
          value={hashtagsText}
          onChange={(e) => onHashtagsChange(e.target.value)}
          placeholder="golang cli developer"
          autoComplete="off"
          disabled={Boolean(jsonError)}
          aria-describedby="hashtags-hint"
        />
        <p id="hashtags-hint" className="caption-field-hint">
          {jsonError
            ? 'Fix JSON errors above to edit caption & hashtags.'
            : 'Space or comma separated; # is added automatically in copy & caption.txt.'}
        </p>
        {captionCopyError && <div role="alert" className="copy-error-text">{captionCopyError}</div>}
      </div>

      <div className="help-banner">
        <strong>Pro-Tip Workflow:</strong>
        <ol>
          <li>Click <code>Copy</code> next to the target repo input.</li>
          <li>Paste it into Gemini and ask it to write about your library.</li>
          <li>Paste Gemini's JSON output above.</li>
          <li>Preview, customize, and click <code>Export ZIP</code> or <code>Export PDF</code>!</li>
        </ol>
      </div>

      <div className="editor-footer">
        Go-AI Design System — version alpha
      </div>
    </aside>
  );
}
