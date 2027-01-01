import type { ChangeEvent, ReactNode } from 'react';
import {
  Alert,
  Button,
  Group,
  NativeSelect,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core';
import { Check, Copy, Sparkles } from 'lucide-react';
import type { CarouselData } from '../types/carousel';
import type { CaptionVariant, SlideRevisionMode } from '../services/instaApi';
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
  onReviseActiveSlide?: (mode: SlideRevisionMode, instruction?: string) => Promise<void>;
  isRevisingSlide?: boolean;
  slideRevisionMode?: SlideRevisionMode | null;
  slideRevisionError?: string | null;
  slideRevisionWarnings?: readonly string[];
  onDismissSlideRevisionError?: () => void;
  onGenerateCaptionVariants?: () => Promise<void>;
  isGeneratingCaptionVariants?: boolean;
  captionVariants?: readonly CaptionVariant[];
  captionVariantsError?: string | null;
  onApplyCaptionVariant?: (variant: CaptionVariant) => void;
  onDismissCaptionVariants?: () => void;
  onDismissCaptionVariantsError?: () => void;
  draftLibrarySlot?: ReactNode;
  brandKitSlot?: ReactNode;
}

const HEADER_THEME_OPTIONS = [
  { value: 'classic', label: 'Classic Dark Pill' },
  { value: 'cyber-glass', label: 'Cyber-Glass Floating Island' },
  { value: 'terminal', label: 'Command-Line Prompt' },
  { value: 'brutalist', label: 'Neo-Brutalist Border' },
  { value: 'minimal-nav', label: 'Minimalist IDE Navbar' },
];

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
  onReviseActiveSlide,
  isRevisingSlide,
  slideRevisionMode,
  slideRevisionError,
  slideRevisionWarnings,
  onDismissSlideRevisionError,
  onGenerateCaptionVariants,
  isGeneratingCaptionVariants = false,
  captionVariants = [],
  captionVariantsError = null,
  onApplyCaptionVariant,
  onDismissCaptionVariants,
  onDismissCaptionVariantsError,
  draftLibrarySlot,
  brandKitSlot,
}: EditorPanelProps) {
  return (
    <aside className="editor-panel" aria-label="Carousel Editor">
      {draftLibrarySlot}
      {brandKitSlot}

      <div className="panel-section">
        <TextInput
          id="handle-input"
          label="Developer Handle"
          size="xs"
          value={handle}
          onChange={(e) => setHandle(e.currentTarget.value)}
          placeholder="@golang_verse…"
          autoComplete="off"
        />
      </div>

      <div className="highlight-box">
        <Text component="label" size="xs" fw={600} htmlFor="repo-link-input" mb={4} display="block">
          Target GitHub Repo or Topic
        </Text>
        <Group gap="xs" wrap="nowrap" align="flex-end">
          <TextInput
            id="repo-link-input"
            size="xs"
            style={{ flex: 1 }}
            value={repoLink}
            onChange={(e) => setRepoLink(e.currentTarget.value)}
            placeholder="e.g. github.com/spf13/cobra"
            autoComplete="off"
          />
          <Button
            size="xs"
            variant="default"
            onClick={copyPromptToClipboard}
            leftSection={isPromptCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          >
            {isPromptCopied ? 'Copied!' : 'Copy'}
          </Button>
        </Group>
        {copyError && (
          <Text role="alert" size="xs" c="red" mt={4}>
            {copyError}
          </Text>
        )}
      </div>

      <div className="panel-section">
        <Group justify="space-between" align="center" mb={4}>
          <Text component="label" size="xs" fw={600} htmlFor="preset-select">
            Select Preset
          </Text>
          <Button size="xs" variant="subtle" onClick={onResetPreset}>
            Reset
          </Button>
        </Group>
        <NativeSelect
          id="preset-select"
          size="xs"
          value={selectedPreset}
          onChange={handlePresetChange}
          data={presetOptions.map((option) => ({
            value: option.key,
            label: option.label,
          }))}
        />
      </div>

      <div className="panel-section">
        <Select
          id="header-theme-select"
          label="Header Theme Style"
          size="xs"
          allowDeselect={false}
          value={headerTheme}
          data={HEADER_THEME_OPTIONS}
          onChange={(val) => {
            if (val) setHeaderTheme(val);
          }}
        />
      </div>

      <div className="panel-section">
        <TextInput
          id="filename-input"
          label="Custom Export Filename (Optional)"
          size="xs"
          value={customFileName}
          onChange={(e) => setCustomFileName(e.currentTarget.value)}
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
        onReviseActiveSlide={onReviseActiveSlide}
        isRevisingSlide={isRevisingSlide}
        slideRevisionMode={slideRevisionMode}
        slideRevisionError={slideRevisionError}
        slideRevisionWarnings={slideRevisionWarnings}
        onDismissSlideRevisionError={onDismissSlideRevisionError}
      />

      <div className="caption-editor-card">
        <Stack gap="xs">
          <Group justify="space-between" align="center">
            <Text size="xs" fw={600} tt="uppercase">
              Caption &amp; Hashtags
            </Text>
            <Button
              size="xs"
              variant="default"
              onClick={onCopyCaption}
              disabled={!hasCaptionContent}
              leftSection={isCaptionCopied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
            >
              {isCaptionCopied ? 'Copied!' : 'Copy'}
            </Button>
          </Group>

          <Textarea
            id="caption-input"
            label="Caption"
            size="xs"
            autosize
            minRows={3}
            value={caption}
            onChange={(e) => onCaptionChange(e.currentTarget.value)}
            placeholder="Write your post caption…"
            disabled={Boolean(jsonError)}
          />

          <TextInput
            id="hashtags-input"
            label="Hashtags"
            size="xs"
            value={hashtagsText}
            onChange={(e) => onHashtagsChange(e.currentTarget.value)}
            placeholder="golang cli developer"
            autoComplete="off"
            disabled={Boolean(jsonError)}
            description={
              jsonError
                ? 'Fix JSON errors above to edit caption & hashtags.'
                : 'Space or comma separated; # is added automatically in copy & caption.txt.'
            }
          />
          {captionCopyError && (
            <Text role="alert" size="xs" c="red">
              {captionCopyError}
            </Text>
          )}

          {onGenerateCaptionVariants && (
            <div className="caption-variants-panel" data-testid="caption-variants-section">
              <Button
                size="xs"
                variant="light"
                data-testid="btn-generate-caption-variants"
                loading={isGeneratingCaptionVariants}
                disabled={Boolean(jsonError)}
                leftSection={<Sparkles size={12} aria-hidden="true" />}
                onClick={() => void onGenerateCaptionVariants()}
              >
                Generate 3 caption/hook variants
              </Button>

              {captionVariantsError && (
                <Alert
                  color="red"
                  variant="light"
                  withCloseButton={Boolean(onDismissCaptionVariantsError)}
                  onClose={onDismissCaptionVariantsError}
                  closeButtonLabel="Dismiss caption variants error"
                  data-testid="caption-variants-error"
                  mt="xs"
                >
                  {captionVariantsError}
                </Alert>
              )}

              {captionVariants.length > 0 && (
                <>
                  <div className="caption-variants-header">
                    <span>Choose a variant ({captionVariants.length})</span>
                    {onDismissCaptionVariants && (
                      <Button size="xs" variant="subtle" onClick={onDismissCaptionVariants}>
                        Clear
                      </Button>
                    )}
                  </div>
                  {captionVariants.map((variant, idx) => (
                    <div
                      key={`${variant.angle}-${idx}`}
                      className="caption-variant-card"
                      data-testid={`caption-variant-${idx}`}
                    >
                      <div className="caption-variant-top">
                        <span className="caption-variant-angle">{variant.angle}</span>
                        {onApplyCaptionVariant && (
                          <Button
                            size="xs"
                            variant="default"
                            data-testid={`btn-apply-caption-variant-${idx}`}
                            disabled={Boolean(jsonError)}
                            onClick={() => onApplyCaptionVariant(variant)}
                          >
                            Apply
                          </Button>
                        )}
                      </div>
                      <p className="caption-variant-hook">{variant.hook}</p>
                      <p className="caption-variant-caption">{variant.caption}</p>
                      <p className="caption-variant-tags">
                        {variant.hashtags.map((tag) => `#${tag.replace(/^#+/, '')}`).join(' ')}
                      </p>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </Stack>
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
