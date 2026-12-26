import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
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
import {
  TOTAL_SLIDES,
  captureSlidePngBlobs,
  type CaptureSlidePngBlobsOptions,
  type CapturedSlidePng,
} from '../utils/exportCarousel';
import {
  getStatusLabel,
  getStatusTone,
  normalizeScheduledAtInput,
} from '../utils/queueHelpers';
import {
  formatSlideDimensions,
  getSlideDimensions,
  type AspectRatio,
} from '../utils/slideHelpers';

export interface PublishToInstagramActionProps {
  defaultTopic: string;
  defaultCaption: string;
  defaultHashtags: string;
  aspectRatio: AspectRatio;
  backgroundColor?: string;
  baseFileName: string;
  disabled?: boolean;
  totalSlides?: number;
  buttonClassName?: string;
  captureBlobsFn?: (options: CaptureSlidePngBlobsOptions) => Promise<CapturedSlidePng[]>;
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
  backgroundColor,
  baseFileName,
  disabled = false,
  totalSlides = TOTAL_SLIDES,
  buttonClassName = 'btn btn-publish',
  captureBlobsFn = captureSlidePngBlobs,
  uploadFn = uploadCarouselSlides,
}: PublishToInstagramActionProps) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const topicInputId = useId();
  const captionInputId = useId();
  const hashtagsInputId = useId();
  const scheduleInputId = useId();
  const approveCheckboxId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [topic, setTopic] = useState(defaultTopic);
  const [caption, setCaption] = useState(defaultCaption);
  const [hashtags, setHashtags] = useState(defaultHashtags);
  const [scheduledAt, setScheduledAt] = useState('');
  const [approveImmediately, setApproveImmediately] = useState(false);
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CarouselJob | null>(null);

  const inFlightRef = useRef(false);
  const isBusy = phase !== 'idle';
  const exceedsUploadCap = totalSlides > MAX_UPLOAD_SLIDES;
  const dimensionsLabel = formatSlideDimensions(aspectRatio);
  const apiBaseUrl = getInstaApiBaseUrl();

  const openModal = () => {
    setTopic(defaultTopic.trim());
    setCaption(defaultCaption);
    setHashtags(defaultHashtags);
    setScheduledAt('');
    setApproveImmediately(false);
    setPhase('idle');
    setError(null);
    setResult(null);
    setIsOpen(true);
  };

  const closeModal = () => {
    if (inFlightRef.current) return;
    setIsOpen(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inFlightRef.current) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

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
    const { width, height } = getSlideDimensions(aspectRatio);

    try {
      setPhase('capturing');
      const capturedSlides = await captureBlobsFn({
        baseFileName: baseFileName.trim() || cleanTopic,
        totalSlides,
        width,
        height,
        backgroundColor,
      });

      setPhase('uploading');
      const createdJob = await uploadFn({
        files: capturedSlides.map((slide) => ({
          blob: slide.blob,
          fileName: slide.fileName,
        })),
        topic: cleanTopic,
        caption,
        hashtags,
        scheduledAt: normalizedSchedule,
        approveImmediately,
      });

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
                  Captures {totalSlides} PNG slides at{' '}
                  <span className="publish-spec-pill">
                    {aspectRatio} • {dimensionsLabel}
                  </span>{' '}
                  and sends them to <code>{apiBaseUrl}</code>.
                </p>
              </div>
              <button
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
                    {aspectRatio} • {dimensionsLabel}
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

                {error && (
                  <div role="alert" className="publish-error-box">
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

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

                <div className="publish-row">
                  <div className="publish-field publish-field--grow">
                    <label htmlFor={scheduleInputId} className="publish-label">
                      <Calendar size={13} aria-hidden="true" />
                      Schedule At (optional)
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
                            ? `Capturing ${totalSlides} slides…`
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
