import { useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Send,
  X,
} from 'lucide-react';
import {
  InstaApiError,
  MAX_UPLOAD_SLIDES,
  getInstaApiBaseUrl,
  uploadCarouselSlides,
  type CarouselJob,
} from '../services/instaApi';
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
  type LintWarning,
} from '../utils/publishLinter';
import { getBrowserTimeZoneShortLabel } from '../utils/dateTime';
import {
  getFormatChipVariant,
  getStatusLabel,
  getStatusTone,
  normalizeScheduledAtInput,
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
  const titleId = useId();
  const topicInputId = useId();
  const captionInputId = useId();
  const hashtagsInputId = useId();
  const scheduleInputId = useId();
  const approveCheckboxId = useId();
  const routeAccountSelectId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [topic, setTopic] = useState(defaultTopic);
  const [caption, setCaption] = useState(defaultCaption);
  const [hashtags, setHashtags] = useState(defaultHashtags);
  const [scheduledAt, setScheduledAt] = useState('');
  const [approveImmediately, setApproveImmediately] = useState(false);
  const [explicitAccountId, setExplicitAccountId] = useState('');
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CarouselJob | null>(null);

  const route = resolvePublishRoute({
    brandKit: activeBrandKit,
    explicitAccountId: explicitAccountId || null,
    accounts,
  });

  const inFlightRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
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

  const openModal = () => {
    setTopic(defaultTopic.trim());
    setCaption(defaultCaption);
    setHashtags(defaultHashtags);
    setScheduledAt('');
    setApproveImmediately(false);
    setExplicitAccountId('');
    setPhase('idle');
    setError(null);
    setResult(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    if (inFlightRef.current) return;
    setIsOpen(false);
  };

  useDialogFocus({
    isOpen,
    dialogRef,
    initialFocusRef: closeBtnRef,
    onEscape: closeModal,
  });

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
      <button
        type="button"
        className={buttonClassName}
        onClick={openModal}
        disabled={disabled}
      >
        <Send size={15} aria-hidden="true" />
        <span>Publish / Schedule to Instagram</span>
        {lintWarnings.length > 0 && (
          <span
            className="publish-btn-warn-badge"
            data-testid="publish-btn-lint-badge"
            title={lintWarnings.map((w) => w.message).join('\n')}
          >
            <AlertTriangle size={12} aria-hidden="true" />
            <span>{lintWarnings.length}</span>
          </span>
        )}
      </button>

      {isOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                closeModal();
              }
            }}
          >
          <div
            ref={dialogRef}
            tabIndex={-1}
            className="publish-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
          >
            <div className="publish-modal-header">
              <div>
                <h2 id={titleId} className="publish-modal-title">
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
              <button
                ref={closeBtnRef}
                type="button"
                className="publish-modal-close"
                onClick={closeModal}
                disabled={isBusy}
                aria-label="Close publish dialog"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {result ? (
              <div className="publish-modal-success" role="status" aria-live="polite">
                <div className="publish-success-banner">
                  <CheckCircle2 size={20} aria-hidden="true" />
                  <div>
                    <div className="publish-success-title">
                      Uploaded {result.imageUrls.length}{' '}
                      {result.imageUrls.length === 1 ? 'slide' : 'slides'} to Publish Queue
                    </div>
                    <div className="publish-success-meta">
                      Job ID: <code>{result.jobId}</code>
                    </div>
                  </div>
                </div>

                <div className="publish-success-badges">
                  <span className={`queue-status-badge queue-status-badge--${getStatusTone(result.status)}`}>
                    {getStatusLabel(result.status)}
                  </span>
                  <span className={`queue-dryrun-badge ${result.dryRun ? 'is-dry-run' : 'is-live'}`}>
                    {result.dryRun ? 'DRY RUN' : 'LIVE'}
                  </span>
                  <span className="publish-spec-pill">
                    {effectiveAspectRatio} • {dimensionsLabel}
                  </span>
                </div>

                {hasNonHttpsUrls && (
                  <div className="publish-warning-box" role="alert">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      Stored image URLs are not public <code>https://</code> URLs. Enable{' '}
                      <code>USE_CLOUDINARY=true</code> on <code>insta-api</code> before publishing
                      to Instagram.
                    </span>
                  </div>
                )}

                <div className="publish-modal-footer">
                  <button type="button" className="btn" onClick={closeModal}>
                    Stay in Studio
                  </button>
                  <Link
                    to={`/queue?jobId=${encodeURIComponent(result.jobId)}`}
                    className="btn btn-primary"
                    onClick={closeModal}
                  >
                    <span>Open in Publish Queue</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <form className="publish-modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
                {exceedsUploadCap && (
                  <div
                    role="alert"
                    className="publish-warning-box"
                    data-testid="upload-cap-warning"
                  >
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      This deck has <strong>{totalSlides} slides</strong>, exceeding Instagram&apos;s{' '}
                      <strong>{MAX_UPLOAD_SLIDES}-slide</strong> direct upload limit. Remove{' '}
                      {totalSlides - MAX_UPLOAD_SLIDES}{' '}
                      {totalSlides - MAX_UPLOAD_SLIDES === 1 ? 'slide' : 'slides'} or export as
                      ZIP/PDF instead — your deck stays intact.
                    </span>
                  </div>
                )}

                {modalLintWarnings.length > 0 && (
                  <div
                    role="status"
                    className="publish-warning-box publish-lint-box"
                    data-testid="publish-lint-warnings"
                  >
                    <AlertTriangle size={16} aria-hidden="true" />
                    <div className="publish-lint-content">
                      <strong>
                        Pre-publish checks ({formatLintSummaryLabel(modalLintWarnings)} — advisory,
                        does not block publishing)
                      </strong>
                      <ul className="publish-lint-list">
                        {modalLintWarnings.map((warning, idx) => (
                          <li key={`${warning.ruleId}-${warning.slideNumber ?? 'deck'}-${idx}`}>
                            {warning.message}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {error && (
                  <div role="alert" className="publish-error-box">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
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
                      <label htmlFor={routeAccountSelectId} className="publish-label">
                        Instagram Account (optional)
                      </label>
                      <select
                        id={routeAccountSelectId}
                        className="channel-handle-input channel-handle-input--select form-input-compact"
                        value={explicitAccountId}
                        onChange={(e) => setExplicitAccountId(e.target.value)}
                        disabled={isBusy}
                        data-testid="select-publish-ig-account"
                      >
                        <option value="">
                          {route.isBuiltInKit
                            ? 'Legacy global env account'
                            : 'None (unlinked — fails closed)'}
                        </option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {formatAccountHandle(acc.handle, acc.id)}
                            {acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {route.warning && (
                    <div className="ig-route-warning-box" role="alert">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>
                        {route.warning}{' '}
                        <button
                          type="button"
                          className="ig-kit-manage-link"
                          onClick={() =>
                            openAccountsModal({
                              rotateAccountId: route.resolvedAccount?.id ?? null,
                            })
                          }
                        >
                          Manage accounts
                        </button>
                      </span>
                    </div>
                  )}
                </div>

                <div className="publish-field">
                  <label htmlFor={topicInputId} className="publish-label">
                    Topic <span className="publish-required">*</span>
                  </label>
                  <input
                    id={topicInputId}
                    type="text"
                    className="channel-handle-input"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={isBusy}
                    placeholder="e.g. spf13/cobra"
                    required
                  />
                </div>

                {isStory && (
                  <div className="publish-warning-box" role="status" data-testid="publish-story-oq3-notice">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      Instagram Stories API constraint: Captions and interactive stickers (link,
                      poll, question, music) are not supported. Put your headline and CTA directly
                      inside the safe zone.
                    </span>
                  </div>
                )}

                {!isStory && (
                  <>
                    <div className="publish-field">
                      <label htmlFor={captionInputId} className="publish-label">
                        Caption
                      </label>
                      <textarea
                        id={captionInputId}
                        className="publish-textarea"
                        rows={4}
                        value={caption}
                        onChange={(e) => setCaption(e.target.value)}
                        disabled={isBusy}
                        placeholder="Instagram post caption…"
                      />
                    </div>

                    <div className="publish-field">
                      <label htmlFor={hashtagsInputId} className="publish-label">
                        Hashtags
                      </label>
                      <input
                        id={hashtagsInputId}
                        type="text"
                        className="channel-handle-input"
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
                    <label htmlFor={scheduleInputId} className="publish-label">
                      <Calendar size={13} aria-hidden="true" />
                      Schedule At ({getBrowserTimeZoneShortLabel()}, optional)
                    </label>
                    <input
                      id={scheduleInputId}
                      type="datetime-local"
                      className="channel-handle-input publish-datetime-input"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      disabled={isBusy}
                    />
                  </div>
                </div>

                <label htmlFor={approveCheckboxId} className="publish-checkbox-row">
                  <input
                    id={approveCheckboxId}
                    type="checkbox"
                    checked={approveImmediately}
                    onChange={(e) => setApproveImmediately(e.target.checked)}
                    disabled={isBusy}
                  />
                  <span>Approve immediately (skip manual review in queue)</span>
                </label>

                <div className="publish-modal-footer">
                  <button type="button" className="btn" onClick={closeModal} disabled={isBusy}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isBusy || exceedsUploadCap}
                    aria-busy={isBusy}
                  >
                    {isBusy ? (
                      <>
                        <Loader2 size={15} className="auto-icon-spin" aria-hidden="true" />
                        <span>
                          {phase === 'capturing'
                            ? isStaticSingleFrame
                              ? 'Capturing JPEG…'
                              : `Capturing ${totalSlides} slides…`
                            : 'Uploading to Queue…'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Send size={15} aria-hidden="true" />
                        <span>Capture &amp; Upload to Queue</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
          document.body,
        )}
    </>
  );
}
