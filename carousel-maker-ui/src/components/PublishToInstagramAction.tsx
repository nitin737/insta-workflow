import { useId, useRef, useState, type FormEvent } from 'react';
import { ActionIcon, Alert, Badge, Button, Checkbox, Modal, NativeSelect, Textarea, TextInput } from '@mantine/core';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Send,
  X,
} from 'lucide-react';
import {
  DEFAULT_PILLAR,
  DEFAULT_TONE,
  InstaApiError,
  MAX_UPLOAD_SLIDES,
  getInstaApiBaseUrl,
  uploadCarouselSlides,
  type CarouselJob,
} from '../services/instaApi';
import PillarCombobox from './PillarCombobox';
import {
  DISCOVERY_PILLAR_SUGGESTIONS,
  buildToneSelectOptions,
} from '../utils/insightsHelpers';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import type { BrandKit } from '../utils/brandKitStore';
import {
  formatAccountHandle,
  getHealthBadgeLabel,
  getHealthStatusTone,
  resolvePublishRoute,
} from '../utils/instagramAccountHelpers';
import {
  TOTAL_SLIDES,
  buildSlideJpegFileName,
  captureSlideJpegBlob,
  captureSlidePngBlobs,
  parseHashtagsInput,
  type CaptureSlideJpegOptions,
  type CaptureSlidePngBlobsOptions,
  type CapturedSlidePng,
} from '../utils/exportCarousel';
import type { SlideBlock } from '../types/carousel';
import {
  formatLintSummaryLabel,
  lintCarouselBeforePublish,
  lintThreadsText,
  type LintWarning,
} from '../utils/publishLinter';
import { publishJobToThreads } from '../services/threadsApi';
import { getBrowserTimeZoneShortLabel } from '../utils/dateTime';
import {
  getFormatChipVariant,
  getStatusLabel,
  getStatusTone,
  normalizeScheduledAtInput,
  statusToneToMantineColor,
} from '../utils/queueHelpers';
import {
  formatSlideDimensions,
  getSlideDimensions,
  type AspectRatio,
  type MediaFormat,
} from '../utils/slideHelpers';

export interface PublishToInstagramActionProps {
  defaultTopic: string;
  defaultCaption: string;
  defaultHashtags: string;
  defaultPillar?: string;
  defaultTone?: string;
  aspectRatio: AspectRatio;
  mediaFormat?: MediaFormat;
  slideIndex?: number;
  backgroundColor?: string;
  baseFileName: string;
  activeBrandKit?: BrandKit | null;
  disabled?: boolean;
  totalSlides?: number;
  slides?: readonly SlideBlock[];
  overflowBySlide?: Record<number, boolean>;
  lintWarnings?: readonly LintWarning[];
  buttonClassName?: string;
  captureBlobsFn?: (options: CaptureSlidePngBlobsOptions) => Promise<CapturedSlidePng[]>;
  captureJpegFn?: (options: CaptureSlideJpegOptions) => Promise<Blob>;
  uploadFn?: typeof uploadCarouselSlides;
}

type UploadPhase = 'idle' | 'capturing' | 'uploading';

const areAllUrlsHttps = (urls: readonly string[]): boolean =>
  urls.length > 0 && urls.every((url) => typeof url === 'string' && url.trim().toLowerCase().startsWith('https://'));

export default function PublishToInstagramAction({
  defaultTopic,
  defaultCaption,
  defaultHashtags,
  defaultPillar = DEFAULT_PILLAR,
  defaultTone = DEFAULT_TONE,
  aspectRatio,
  mediaFormat = 'CAROUSEL',
  slideIndex = 1,
  backgroundColor,
  baseFileName,
  activeBrandKit = null,
  disabled = false,
  totalSlides = TOTAL_SLIDES,
  slides,
  overflowBySlide = {},
  lintWarnings = [],
  buttonClassName = 'btn btn-publish',
  captureBlobsFn = captureSlidePngBlobs,
  captureJpegFn = captureSlideJpegBlob,
  uploadFn = uploadCarouselSlides,
}: PublishToInstagramActionProps) {
  const queryClient = useQueryClient();
  const { accounts, openAccountsModal } = useInstagramAccounts();
  const topicInputId = useId();
  const pillarInputId = useId();
  const toneSelectId = useId();
  const captionInputId = useId();
  const hashtagsInputId = useId();
  const scheduleInputId = useId();
  const approveCheckboxId = useId();
  const routeAccountSelectId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [topic, setTopic] = useState(defaultTopic);
  const [pillar, setPillar] = useState(defaultPillar);
  const [tone, setTone] = useState(defaultTone);
  const [caption, setCaption] = useState(defaultCaption);
  const [hashtags, setHashtags] = useState(defaultHashtags);
  const [scheduledAt, setScheduledAt] = useState('');
  const [approveImmediately, setApproveImmediately] = useState(false);
  const [explicitAccountId, setExplicitAccountId] = useState('');
  const [alsoPublishThreads, setAlsoPublishThreads] = useState(false);
  const [threadsText, setThreadsText] = useState('');
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [threadsFeedback, setThreadsFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [result, setResult] = useState<CarouselJob | null>(null);

  const route = resolvePublishRoute({
    brandKit: activeBrandKit,
    explicitAccountId: explicitAccountId || null,
    accounts,
  });

  const inFlightRef = useRef(false);
  const isBusy = phase !== 'idle';
  const isStaticSingleFrame = mediaFormat === 'SINGLE_IMAGE' || mediaFormat === 'STORY';
  const isStory = mediaFormat === 'STORY';
  const exceedsUploadCap = !isStaticSingleFrame && totalSlides > MAX_UPLOAD_SLIDES;
  const effectiveAspectRatio: AspectRatio = isStory ? '9:16' : aspectRatio;
  const dimensionsLabel = formatSlideDimensions(effectiveAspectRatio);
  const apiBaseUrl = getInstaApiBaseUrl();
  const modalLintWarnings: readonly LintWarning[] =
    isOpen && Array.isArray(slides)
      ? lintCarouselBeforePublish({
          mediaFormat,
          caption: isStory ? '' : caption,
          hashtags: isStory ? [] : parseHashtagsInput(hashtags),
          slides: [...slides],
          overflowBySlide,
        })
      : lintWarnings;

  const threadsLint = lintThreadsText(threadsText, { requireNonBlank: false });
  const threadsBlocked = alsoPublishThreads && !isStory && !threadsLint.isValid;

  const openModal = () => {
    setTopic(defaultTopic.trim());
    setPillar(defaultPillar.trim() || DEFAULT_PILLAR);
    setTone(defaultTone.trim() || DEFAULT_TONE);
    setCaption(defaultCaption);
    setHashtags(defaultHashtags);
    setScheduledAt('');
    setApproveImmediately(false);
    setExplicitAccountId('');
    setAlsoPublishThreads(false);
    setThreadsText('');
    setPhase('idle');
    setError(null);
    setThreadsFeedback(null);
    setResult(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    if (inFlightRef.current) return;
    setIsOpen(false);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inFlightRef.current) return;

    setError(null);

    if (exceedsUploadCap) {
      setError(
        `Direct upload is limited to ${MAX_UPLOAD_SLIDES} slides (deck has ${totalSlides}). Remove extra slides or export ZIP/PDF instead.`,
      );
      return;
    }

    if (threadsBlocked) {
      setError(threadsLint.issues.map((i) => i.message).join(' '));
      return;
    }

    const cleanTopic = topic.trim();
    if (!cleanTopic) {
      setError('Topic is required before uploading to Instagram.');
      return;
    }

    let normalizedSchedule: string | null = null;
    if (scheduledAt.trim()) {
      try {
        normalizedSchedule = normalizeScheduledAtInput(scheduledAt);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Invalid schedule timestamp.');
        return;
      }
    }

    inFlightRef.current = true;
    const { width, height } = getSlideDimensions(effectiveAspectRatio);

    try {
      setPhase('capturing');
      let createdJob: CarouselJob;
      if (isStaticSingleFrame) {
        const jpegBlob = await captureJpegFn({
          slideIndex,
          width,
          height,
          backgroundColor,
        });
        setPhase('uploading');
        createdJob = await uploadFn({
          files: [
            {
              blob: jpegBlob,
              fileName: buildSlideJpegFileName(baseFileName.trim() || cleanTopic, slideIndex),
            },
          ],
          topic: cleanTopic,
          pillar: pillar.trim() || undefined,
          tone: tone.trim() || undefined,
          caption: isStory ? undefined : caption,
          hashtags: isStory ? undefined : hashtags,
          scheduledAt: normalizedSchedule,
          approveImmediately,
          brandKitId: route.brandKitIdToSend,
          instagramAccountId: route.instagramAccountIdToSend,
          mediaFormat,
          aspectRatio: effectiveAspectRatio,
        });
      } else {
        const capturedSlides = await captureBlobsFn({
          baseFileName: baseFileName.trim() || cleanTopic,
          totalSlides,
          width,
          height,
          backgroundColor,
        });

        setPhase('uploading');
        createdJob = await uploadFn({
          files: capturedSlides.map((slide) => ({
            blob: slide.blob,
            fileName: slide.fileName,
          })),
          topic: cleanTopic,
          pillar: pillar.trim() || undefined,
          tone: tone.trim() || undefined,
          caption,
          hashtags,
          scheduledAt: normalizedSchedule,
          approveImmediately,
          brandKitId: route.brandKitIdToSend,
          instagramAccountId: route.instagramAccountIdToSend,
          mediaFormat: 'CAROUSEL',
        });
      }

      setResult(createdJob);
      void queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] });

      if (alsoPublishThreads && !isStory) {
        const deferPublish = !approveImmediately || Boolean(normalizedSchedule);
        try {
          const threadsRes = await publishJobToThreads(createdJob.jobId, {
            threadsAccountId: activeBrandKit?.threadsAccountId ?? null,
            text: threadsText.trim() || null,
            queueOnly: deferPublish,
            markPending: approveImmediately && Boolean(normalizedSchedule),
          });
          setThreadsFeedback({
            kind: threadsRes.threadsStatus === 'PUBLISH_FAILED' ? 'err' : 'ok',
            text: deferPublish
              ? approveImmediately
                ? 'Threads cross-post queued for the scheduled time.'
                : 'Threads cross-post attached — approve the job in Queue to publish.'
              : threadsRes.threadsDryRun
                ? 'Threads dry-run validated payload (threads_publish skipped).'
                : `Threads status: ${threadsRes.threadsStatus ?? 'PENDING'}.`,
          });
          void queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] });
        } catch (threadsErr: unknown) {
          setThreadsFeedback({
            kind: 'err',
            text: `Instagram upload succeeded, but Threads queueing failed: ${
              threadsErr instanceof Error ? threadsErr.message : 'Unexpected error.'
            } Open in Queue to retry Threads without re-uploading.`,
          });
        }
      }
    } catch (err: unknown) {
      if (err instanceof InstaApiError || err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unexpected error while capturing or uploading slides.');
      }
    } finally {
      inFlightRef.current = false;
      setPhase('idle');
    }
  };

  const hasNonHttpsUrls = result ? !areAllUrlsHttps(result.imageUrls) : false;

  return (
    <>
      <Button
        size="xs"
        variant="filled"
        className={buttonClassName}
        onClick={openModal}
        disabled={disabled}
        leftSection={<Send size={15} aria-hidden="true" />}
        rightSection={
          lintWarnings.length > 0 ? (
            <span
              className="publish-btn-warn-badge"
              data-testid="publish-btn-lint-badge"
              title={lintWarnings.map((w) => w.message).join('\n')}
            >
              <AlertTriangle size={12} aria-hidden="true" />
              <span>{lintWarnings.length}</span>
            </span>
          ) : undefined
        }
      >
        Publish / Schedule to Instagram
      </Button>

      <Modal
        opened={isOpen}
        onClose={closeModal}
        centered
        size="lg"
        zIndex={1100}
        closeOnClickOutside={!isBusy}
        closeOnEscape={!isBusy}
        withCloseButton={false}
        classNames={{
          content: 'publish-modal',
        }}
      >
            <div className="publish-modal-header">
              <div>
                <h2 className="publish-modal-title">
                  Publish / Schedule to Instagram
                </h2>
                <p className="publish-modal-subtitle">
                  {isStaticSingleFrame ? (
                    <>
                      Captures 1 sRGB JPEG (slide {slideIndex}, &le; 8 MB) at{' '}
                      <span className="publish-spec-pill">
                        {effectiveAspectRatio} • {dimensionsLabel}
                      </span>{' '}
                      and sends it to <code>{apiBaseUrl}</code>.
                    </>
                  ) : (
                    <>
                      Captures {totalSlides} PNG slides at{' '}
                      <span className="publish-spec-pill">
                        {effectiveAspectRatio} • {dimensionsLabel}
                      </span>{' '}
                      and sends them to <code>{apiBaseUrl}</code>.
                    </>
                  )}
                </p>
              </div>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={closeModal}
                disabled={isBusy}
                aria-label="Close publish dialog"
                data-autofocus
              >
                <X size={18} aria-hidden="true" />
              </ActionIcon>
            </div>

            {result ? (
              <div className="publish-modal-success" role="status" aria-live="polite">
                <div className="publish-success-banner">
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <div>
                    <div className="publish-success-title">
                      Uploaded {result.imageUrls.length}{' '}
                      {result.imageUrls.length === 1 ? 'slide' : 'slides'} to Queue
                    </div>
                    <div className="publish-success-meta">
                      Job ID: <code>{result.jobId}</code>
                    </div>
                  </div>
                </div>

                <div className="publish-success-badges">
                  <Badge size="xs" variant="light" color={statusToneToMantineColor(getStatusTone(result.status))}>
                    {getStatusLabel(result.status)}
                  </Badge>
                  <span className={`queue-dryrun-badge ${result.dryRun ? 'is-dry-run' : 'is-live'}`}>
                    {result.dryRun ? 'DRY RUN' : 'LIVE'}
                  </span>
                  <span className="publish-spec-pill">
                    {effectiveAspectRatio} • {dimensionsLabel}
                  </span>
                </div>

                {hasNonHttpsUrls && (
                  <Alert
                    variant="light"
                    color="yellow"
                    icon={<AlertTriangle size={16} aria-hidden="true" />}
                    role="alert"
                  >
                    Stored image URLs are not public <code>https://</code> URLs. Enable{' '}
                    <code>USE_CLOUDINARY=true</code> on <code>insta-api</code> before publishing
                    to Instagram.
                  </Alert>
                )}

                {threadsFeedback && (
                  <Alert
                    variant="light"
                    color={threadsFeedback.kind === 'err' ? 'yellow' : 'teal'}
                    icon={
                      threadsFeedback.kind === 'err' ? (
                        <AlertTriangle size={16} aria-hidden="true" />
                      ) : (
                        <CheckCircle2 size={16} aria-hidden="true" />
                      )
                    }
                    role={threadsFeedback.kind === 'err' ? 'alert' : 'status'}
                    data-testid="publish-threads-feedback"
                  >
                    {threadsFeedback.text}
                  </Alert>
                )}

                <div className="publish-modal-footer">
                  <Button variant="default" size="sm" onClick={closeModal}>
                    Stay in Editor
                  </Button>
                  <Button
                    component={Link}
                    to={`/queue?jobId=${encodeURIComponent(result.jobId)}`}
                    variant="filled"
                    size="sm"
                    onClick={closeModal}
                    rightSection={<ArrowRight size={15} aria-hidden="true" />}
                  >
                    Open in Queue
                  </Button>
                </div>
              </div>
            ) : (
              <form className="publish-modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
                {exceedsUploadCap && (
                  <Alert
                    variant="light"
                    color="yellow"
                    icon={<AlertTriangle size={16} aria-hidden="true" />}
                    role="alert"
                    data-testid="upload-cap-warning"
                  >
                    This deck has <strong>{totalSlides} slides</strong>, exceeding Instagram&apos;s{' '}
                    <strong>{MAX_UPLOAD_SLIDES}-slide</strong> direct upload limit. Remove{' '}
                    {totalSlides - MAX_UPLOAD_SLIDES}{' '}
                    {totalSlides - MAX_UPLOAD_SLIDES === 1 ? 'slide' : 'slides'} or export as
                    ZIP/PDF instead — your deck stays intact.
                  </Alert>
                )}

                {modalLintWarnings.length > 0 && (
                  <Alert
                    variant="light"
                    color="yellow"
                    icon={<AlertTriangle size={16} aria-hidden="true" />}
                    role="status"
                    title={`Pre-publish checks (${formatLintSummaryLabel(modalLintWarnings)} — advisory, does not block publishing)`}
                    data-testid="publish-lint-warnings"
                  >
                    <ul className="publish-lint-list">
                      {modalLintWarnings.map((warning, idx) => (
                        <li key={`${warning.ruleId}-${warning.slideNumber ?? 'deck'}-${idx}`}>
                          {warning.message}
                        </li>
                      ))}
                    </ul>
                  </Alert>
                )}

                {error && (
                  <Alert
                    variant="light"
                    color="red"
                    icon={<AlertTriangle size={16} aria-hidden="true" />}
                    role="alert"
                  >
                    {error}
                  </Alert>
                )}

                <div className="ig-route-summary" data-testid="publish-route-summary">
                  <div className="ig-route-summary-top">
                    <span className="ig-route-label">Publishing Route</span>
                    <span
                      className={`ig-format-chip${
                        getFormatChipVariant(mediaFormat) === 'story' ? ' ig-format-chip--story' : ''
                      }`}
                    >
                      {mediaFormat}
                    </span>
                  </div>
                  <div className="ig-route-value">
                    <span>
                      <strong>{activeBrandKit?.name ?? 'Go-AI Tech Neon'}</strong> →{' '}
                      <strong>{route.displayLabel}</strong>
                    </span>
                    {route.resolvedAccount && (
                      <span
                        className={`ig-health-badge ig-health-badge--${getHealthStatusTone(
                          route.resolvedAccount.status,
                        )}`}
                      >
                        <span
                          className={`ig-status-dot ig-status-dot--sm ig-status-dot--${getHealthStatusTone(
                            route.resolvedAccount.status,
                          )}`}
                        />
                        {getHealthBadgeLabel(route.resolvedAccount)}
                      </span>
                    )}
                    {route.isLockedByBrandKit && (
                      <span className="ig-token-helper">(Routed by Brand Kit)</span>
                    )}
                  </div>
                  {!route.isLockedByBrandKit && (
                    <div className="publish-field">
                      <NativeSelect
                        id={routeAccountSelectId}
                        label="Instagram Account (optional)"
                        size="xs"
                        value={explicitAccountId}
                        onChange={(e) => setExplicitAccountId(e.target.value)}
                        disabled={isBusy}
                        data-testid="select-publish-ig-account"
                        data={[
                          {
                            value: '',
                            label: route.isBuiltInKit
                              ? 'Legacy global env account'
                              : 'None (unlinked — fails closed)',
                          },
                          ...accounts.map((acc) => ({
                            value: acc.id,
                            label: `${formatAccountHandle(acc.handle, acc.id)}${acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}`,
                          })),
                        ]}
                      />
                    </div>
                  )}
                  {route.warning && (
                    <Alert
                      variant="light"
                      color="yellow"
                      icon={<AlertTriangle size={14} aria-hidden="true" />}
                      role="alert"
                    >
                      {route.warning}{' '}
                      <Button
                        variant="subtle"
                        size="compact-xs"
                        onClick={() =>
                          openAccountsModal({
                            rotateAccountId: route.resolvedAccount?.id ?? null,
                          })
                        }
                      >
                        Manage accounts
                      </Button>
                    </Alert>
                  )}
                </div>

                <div className="publish-field">
                  <TextInput
                    id={topicInputId}
                    label="Topic"
                    required
                    size="xs"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={isBusy}
                    placeholder="e.g. spf13/cobra"
                  />
                </div>

                <div className="publish-row">
                  <div className="publish-field publish-field--grow">
                    <label
                      htmlFor={pillarInputId}
                      style={{
                        display: 'block',
                        fontSize: 'var(--mantine-font-size-xs)',
                        fontWeight: 500,
                        marginBottom: 4,
                      }}
                    >
                      Pillar
                    </label>
                    <PillarCombobox
                      id={pillarInputId}
                      value={pillar}
                      options={DISCOVERY_PILLAR_SUGGESTIONS}
                      onChange={setPillar}
                      placeholder={DEFAULT_PILLAR}
                      className=""
                      disabled={isBusy}
                      zIndex={1200}
                    />
                  </div>
                  <div className="publish-field publish-field--grow">
                    <NativeSelect
                      id={toneSelectId}
                      label="Tone"
                      size="xs"
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      disabled={isBusy}
                      data={buildToneSelectOptions(tone)}
                    />
                  </div>
                </div>

                {isStory && (
                  <Alert
                    variant="light"
                    color="yellow"
                    icon={<AlertTriangle size={16} aria-hidden="true" />}
                    role="status"
                    data-testid="publish-story-oq3-notice"
                  >
                    Instagram Stories API constraint: Captions and interactive stickers (link,
                    poll, question, music) are not supported. Put your headline and CTA directly
                    inside the safe zone.
                  </Alert>
                )}

                {!isStory && (
                  <>
                    <div className="publish-field">
                      <Textarea
                        id={captionInputId}
                        label="Caption"
                        size="xs"
                        rows={4}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        disabled={isBusy}
                        placeholder="Instagram post caption…"
                      />
                    </div>

                    <div className="publish-field">
                      <TextInput
                        id={hashtagsInputId}
                        label="Hashtags"
                        size="xs"
                        value={hashtags}
                        onChange={(e) => setHashtags(e.target.value)}
                        disabled={isBusy}
                        placeholder="#golang #cli #opensource"
                      />
                    </div>
                  </>
                )}

                <div className="publish-row">
                  <div className="publish-field publish-field--grow">
                    <TextInput
                      id={scheduleInputId}
                      type="datetime-local"
                      label={
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <Calendar size={13} aria-hidden="true" />
                          <span>Schedule At ({getBrowserTimeZoneShortLabel()}, optional)</span>
                        </span>
                      }
                      size="xs"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      disabled={isBusy}
                    />
                  </div>
                </div>

                <Checkbox
                  id={approveCheckboxId}
                  size="xs"
                  label="Approve immediately (skip manual review in queue)"
                  checked={approveImmediately}
                  onChange={(e) => setApproveImmediately(e.target.checked)}
                  disabled={isBusy}
                />

                <div className="publish-field" data-testid="publish-threads-section">
                  <Checkbox
                    size="xs"
                    label="Also publish to Threads"
                    checked={!isStory && alsoPublishThreads}
                    disabled={isBusy || isStory}
                    onChange={(e) => setAlsoPublishThreads(e.currentTarget.checked)}
                    data-testid="toggle-publish-threads"
                  />
                  {isStory ? (
                    <span className="ig-token-helper">
                      STORY (9:16) format is not supported on Meta Threads.
                    </span>
                  ) : alsoPublishThreads ? (
                    <>
                      <Textarea
                        size="xs"
                        rows={3}
                        label={`Threads Text Override (${threadsLint.charCount} / ${threadsLint.maxChars} · ${threadsLint.uniqueUrlCount}/${threadsLint.maxUrls} URLs)`}
                        value={threadsText}
                        disabled={isBusy}
                        onChange={(e) => setThreadsText(e.currentTarget.value)}
                        placeholder="Optional — leave blank to derive <= 500-char summary from Instagram caption"
                        error={!threadsLint.isValid ? threadsLint.issues.map((i) => i.message).join(' ') : undefined}
                        data-testid="input-publish-threads-text"
                      />
                    </>
                  ) : null}
                </div>

                <div className="publish-modal-footer">
                  <Button variant="default" size="sm" onClick={closeModal} disabled={isBusy}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="filled"
                    size="sm"
                    disabled={isBusy || exceedsUploadCap || threadsBlocked}
                    aria-busy={isBusy}
                    loading={isBusy}
                    leftSection={!isBusy ? <Send size={15} aria-hidden="true" /> : undefined}
                  >
                    {isBusy
                      ? phase === 'capturing'
                        ? isStaticSingleFrame
                          ? 'Capturing JPEG…'
                          : `Capturing ${totalSlides} slides…`
                        : 'Uploading to Queue…'
                      : 'Capture & Upload to Queue'}
                  </Button>
                </div>
              </form>
            )}
      </Modal>
    </>
  );
}
