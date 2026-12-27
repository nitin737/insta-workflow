import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  Repeat2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  fetchReelAudioTracks,
  repurposeCarouselJob,
  type AudioTrack,
  type CarouselJob,
} from '../services/instaApi';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import { useInstaApiStatus } from '../hooks/useInstaApiStatus';
import { formatAccountHandle } from '../utils/instagramAccountHelpers';
import {
  extractRepurposeSlideTiles,
  formatShortSourceJobId,
} from '../utils/queueHelpers';
import {
  DEFAULT_REEL_DURATION_SECONDS,
  MAX_REEL_DURATION_SECONDS,
  MIN_REEL_DURATION_SECONDS,
  clampReelDurationSeconds,
  type AspectRatio,
} from '../utils/slideHelpers';

interface RepurposeModalProps {
  sourceJob: CarouselJob | null;
  isOpen: boolean;
  onClose: () => void;
  onRepurposed?: (created: CarouselJob) => void;
}

type TargetKey = 'STORY' | 'SINGLE_IMAGE' | 'REEL';

interface TargetStatus {
  state: 'idle' | 'running' | 'ok' | 'error';
  createdJob?: CarouselJob;
  error?: string;
}

const INITIAL_STATUS: Record<TargetKey, TargetStatus> = {
  STORY: { state: 'idle' },
  SINGLE_IMAGE: { state: 'idle' },
  REEL: { state: 'idle' },
};

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export default function RepurposeModal({
  sourceJob,
  isOpen,
  onClose,
  onRepurposed,
}: RepurposeModalProps) {
  const queryClient = useQueryClient();
  const { accounts } = useInstagramAccounts();
  const { isApiOffline } = useInstaApiStatus();
  const titleId = useId();
  const accountSelectId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const inFlightRef = useRef(false);

  const [selectedSlideIndex, setSelectedSlideIndex] = useState(1);
  const [singleAspect, setSingleAspect] = useState<'4:5' | '1:1'>('4:5');
  const [reelDurationSeconds, setReelDurationSeconds] = useState(DEFAULT_REEL_DURATION_SECONDS);
  const [reelDurationDraft, setReelDurationDraft] = useState(String(DEFAULT_REEL_DURATION_SECONDS));
  const [reelAudioTrackId, setReelAudioTrackId] = useState('none');
  const [reelIncludeOutro, setReelIncludeOutro] = useState(true);
  const [overrideAccountId, setOverrideAccountId] = useState('');
  const [statuses, setStatuses] = useState<Record<TargetKey, TargetStatus>>(INITIAL_STATUS);
  const [isRunning, setIsRunning] = useState(false);

  const audioTracksQuery = useQuery<AudioTrack[], Error>({
    queryKey: ['reel-audio-tracks'],
    queryFn: ({ signal }) => fetchReelAudioTracks({ signal }),
    enabled: isOpen,
    retry: false,
    staleTime: 60_000,
  });

  const effectiveReelAudioTrackId =
    !audioTracksQuery.isError &&
    audioTracksQuery.data?.some((track) => track.id === reelAudioTrackId)
      ? reelAudioTrackId
      : 'none';

  const slideTiles = useMemo(
    () => extractRepurposeSlideTiles(sourceJob?.carouselJson),
    [sourceJob?.carouselJson],
  );

  useEffect(() => {
    if (!isOpen) return;
    setSelectedSlideIndex(1);
    setSingleAspect('4:5');
    setReelDurationSeconds(DEFAULT_REEL_DURATION_SECONDS);
    setReelDurationDraft(String(DEFAULT_REEL_DURATION_SECONDS));
    setReelAudioTrackId('none');
    setReelIncludeOutro(true);
    setOverrideAccountId('');
    setStatuses(INITIAL_STATUS);
    setIsRunning(false);
    inFlightRef.current = false;
  }, [isOpen, sourceJob?.jobId]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !inFlightRef.current) {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey) {
        if (!active || active === first || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen || !sourceJob) {
    return null;
  }

  const runTarget = async (target: TargetKey): Promise<boolean> => {
    setStatuses((prev) => ({
      ...prev,
      [target]: { state: 'running' },
    }));
    const aspectRatio: AspectRatio = target === 'SINGLE_IMAGE' ? singleAspect : '9:16';
    try {
      const created =
        target === 'REEL'
          ? await repurposeCarouselJob(sourceJob.jobId, {
              targetFormat: 'REEL',
              aspectRatio: '9:16',
              targetDurationSeconds: clampReelDurationSeconds(
                reelDurationDraft.trim() === ''
                  ? DEFAULT_REEL_DURATION_SECONDS
                  : reelDurationSeconds,
              ),
              audioTrackId: effectiveReelAudioTrackId,
              includeOutro: reelIncludeOutro,
              instagramAccountId: overrideAccountId || undefined,
            })
          : await repurposeCarouselJob(sourceJob.jobId, {
              targetFormat: target,
              aspectRatio,
              slideIndex: selectedSlideIndex,
              instagramAccountId: overrideAccountId || undefined,
            });
      setStatuses((prev) => ({
        ...prev,
        [target]: { state: 'ok', createdJob: created },
      }));
      onRepurposed?.(created);
      void queryClient.invalidateQueries({ queryKey: ['carousel-jobs'] });
      return true;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `Failed to repurpose as ${target}.`;
      setStatuses((prev) => ({
        ...prev,
        [target]: { state: 'error', error: message },
      }));
      return false;
    }
  };

  const handleRunTargets = async (targets: readonly TargetKey[]) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsRunning(true);
    try {
      for (const target of targets) {
        // Never duplicate an already succeeded target on retry or repeat click
        if (statuses[target].state === 'ok') continue;
        await runTarget(target);
      }
    } finally {
      inFlightRef.current = false;
      setIsRunning(false);
    }
  };

  const hasAnyStatus =
    statuses.STORY.state !== 'idle' ||
    statuses.SINGLE_IMAGE.state !== 'idle' ||
    statuses.REEL.state !== 'idle';

  const sourceShort = formatShortSourceJobId(sourceJob.jobId);

  return createPortal(
    <div
      className="publish-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !inFlightRef.current) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="publish-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="repurpose-modal"
      >
        <div className="publish-modal-header">
          <div>
            <h2 id={titleId} className="publish-modal-title">
              <Repeat2 size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />
              Repurpose Deck {sourceShort}
            </h2>
            <p className="publish-modal-subtitle">
              Create linked Story (<code>9:16</code>), Feed Single (<code>{singleAspect}</code>), or Reel (<code>9:16</code>) jobs from{' '}
              <strong>{sourceJob.topic || 'Untitled carousel'}</strong>.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="publish-modal-close"
            onClick={onClose}
            disabled={isRunning}
            aria-label="Close repurpose dialog"
            data-testid="btn-repurpose-close"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="publish-field">
          <span className="publish-label">Source Slide</span>
          {slideTiles.length === 0 ? (
            <div className="publish-warning-box" role="status">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>Source deck has no saved slides to repurpose.</span>
            </div>
          ) : (
            <div className="repurpose-slide-grid" role="radiogroup" aria-label="Select source slide">
              {slideTiles.map((tile) => {
                const selected = selectedSlideIndex === tile.index;
                return (
                  <button
                    key={tile.index}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={isRunning}
                    data-testid={`repurpose-slide-tile-${tile.index}`}
                    className={`repurpose-slide-tile${selected ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedSlideIndex(tile.index);
                      setStatuses(INITIAL_STATUS);
                    }}
                  >
                    <span className="repurpose-slide-tile-num">{tile.label}</span>
                    <span className="repurpose-slide-tile-sub">{tile.subtitle}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="repurpose-aspect-row">
          <span className="publish-label">Feed Single Aspect</span>
          <div className="view-mode-selector" role="group" aria-label="Single Image aspect ratio">
            <button
              type="button"
              className={`btn-toggle${singleAspect === '4:5' ? ' active' : ''}`}
              aria-pressed={singleAspect === '4:5'}
              disabled={isRunning}
              data-testid="repurpose-aspect-4-5"
              onClick={() => {
                setSingleAspect('4:5');
                setStatuses((prev) => ({ ...prev, SINGLE_IMAGE: { state: 'idle' } }));
              }}
            >
              4:5 (1080×1350)
            </button>
            <button
              type="button"
              className={`btn-toggle${singleAspect === '1:1' ? ' active' : ''}`}
              aria-pressed={singleAspect === '1:1'}
              disabled={isRunning}
              data-testid="repurpose-aspect-1-1"
              onClick={() => {
                setSingleAspect('1:1');
                setStatuses((prev) => ({ ...prev, SINGLE_IMAGE: { state: 'idle' } }));
              }}
            >
              1:1 (1080×1080)
            </button>
          </div>
        </div>

        <div className="repurpose-reel-options" data-testid="repurpose-reel-options">
          <div className="repurpose-reel-options-grid">
            <label className="publish-label" htmlFor={`${titleId}-reel-dur`}>
              Reel Duration ({MIN_REEL_DURATION_SECONDS}–{MAX_REEL_DURATION_SECONDS}s)
              <input
                id={`${titleId}-reel-dur`}
                type="number"
                min={MIN_REEL_DURATION_SECONDS}
                max={MAX_REEL_DURATION_SECONDS}
                className="channel-handle-input form-input-compact"
                value={reelDurationDraft}
                disabled={isRunning}
                data-testid="repurpose-reel-duration"
                onChange={(e) => {
                  setReelDurationDraft(e.target.value);
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    setReelDurationSeconds(parsed);
                  }
                  setStatuses((prev) => ({ ...prev, REEL: { state: 'idle' } }));
                }}
                onBlur={() => {
                  const clamped = clampReelDurationSeconds(
                    reelDurationDraft.trim() === ''
                      ? DEFAULT_REEL_DURATION_SECONDS
                      : reelDurationDraft,
                  );
                  setReelDurationSeconds(clamped);
                  setReelDurationDraft(String(clamped));
                }}
              />
            </label>
            <label className="publish-label" htmlFor={`${titleId}-reel-audio`}>
              Reel Audio Track
              <select
                id={`${titleId}-reel-audio`}
                className="channel-handle-input channel-handle-input--select form-input-compact"
                value={effectiveReelAudioTrackId}
                disabled={isRunning || audioTracksQuery.isLoading}
                data-testid="repurpose-reel-audio"
                onChange={(e) => {
                  setReelAudioTrackId(e.target.value);
                  setStatuses((prev) => ({ ...prev, REEL: { state: 'idle' } }));
                }}
              >
                <option value="none">Silent (No Audio)</option>
                {(audioTracksQuery.data ?? []).map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="queue-reset-toggle">
            <input
              type="checkbox"
              checked={reelIncludeOutro}
              disabled={isRunning}
              onChange={(e) => {
                setReelIncludeOutro(e.target.checked);
                setStatuses((prev) => ({ ...prev, REEL: { state: 'idle' } }));
              }}
            />
            <span>Include 2.5s Brand Kit outro card</span>
          </label>
          {audioTracksQuery.isError && (
            <p className="drawer-readonly-note" data-testid="repurpose-reel-audio-unavailable">
              Audio catalog unavailable — Reel repurpose will use silent stereo AAC.
            </p>
          )}
        </div>

        <div className="publish-field">
          <label htmlFor={accountSelectId} className="publish-label">
            Target Instagram Account (optional override)
          </label>
          <select
            id={accountSelectId}
            className="channel-handle-input channel-handle-input--select form-input-compact"
            value={overrideAccountId}
            disabled={isRunning}
            onChange={(e) => {
              setOverrideAccountId(e.target.value);
              setStatuses(INITIAL_STATUS);
            }}
            data-testid="repurpose-account-select"
          >
            <option value="">Inherit from source deck</option>
            {accounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {formatAccountHandle(acc.handle, acc.id)}
                {acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}
              </option>
            ))}
          </select>
        </div>

        {isApiOffline && (
          <div className="publish-warning-box" role="alert" data-testid="repurpose-offline-banner">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>
              Backend API is offline. Repurposing is disabled until connectivity returns; your
              local drafts and Brand Kits remain intact.
            </span>
          </div>
        )}

        <div className="publish-warning-box" role="status">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>
            Instagram Stories API constraint: Captions and interactive stickers (link, poll,
            question, music) are not supported. Put your headline and CTA directly inside the safe
            zone.
          </span>
        </div>

        {hasAnyStatus && (
          <div className="repurpose-results-list" aria-live="polite" data-testid="repurpose-results">
            {(['STORY', 'SINGLE_IMAGE', 'REEL'] as const).map((target) => {
              const st = statuses[target];
              if (st.state === 'idle') return null;
              const resolvedLabelAspect =
                st.state === 'ok' && st.createdJob?.aspectRatio
                  ? st.createdJob.aspectRatio
                  : singleAspect;
              const label =
                target === 'STORY'
                  ? 'Story (9:16)'
                  : target === 'REEL'
                    ? 'Reel (9:16)'
                    : `Feed Single (${resolvedLabelAspect})`;
              return (
                <div
                  key={target}
                  role={st.state === 'error' ? 'alert' : 'status'}
                  className={`repurpose-result-row${
                    st.state === 'ok' ? ' is-ok' : st.state === 'error' ? ' is-error' : ''
                  }`}
                  data-testid={`repurpose-result-${target.toLowerCase()}`}
                >
                  <div className="repurpose-result-left">
                    <span>
                      {st.state === 'running' && (
                        <Loader2 size={13} className="auto-icon-spin" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
                      )}
                      {st.state === 'ok' && (
                        <CheckCircle2 size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
                      )}
                      {st.state === 'error' && (
                        <AlertTriangle size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 6 }} aria-hidden="true" />
                      )}
                      <strong>{label}</strong>
                      {st.state === 'ok'
                        ? target === 'REEL'
                          ? ' — [QUEUED 202]'
                          : ' — [OK]'
                        : st.state === 'running'
                          ? ' — creating…'
                          : ' — Failed'}
                    </span>
                    {st.state === 'ok' && st.createdJob && (
                      <span className="repurpose-result-detail">
                        {target === 'REEL' ? 'Queued' : 'Created'} {formatShortSourceJobId(st.createdJob.jobId)} · sourceJobId: {sourceShort}
                      </span>
                    )}
                    {st.state === 'error' && st.error && (
                      <span className="repurpose-result-detail">{st.error}</span>
                    )}
                  </div>
                  {st.state === 'error' && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={isRunning || isApiOffline}
                      data-testid={`btn-repurpose-retry-${target.toLowerCase()}`}
                      onClick={() => void handleRunTargets([target])}
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      Retry
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="repurpose-action-grid">
          <button
            type="button"
            className="btn btn-sm"
            disabled={isRunning || isApiOffline || slideTiles.length === 0 || statuses.STORY.state === 'ok'}
            data-testid="btn-repurpose-story"
            onClick={() => void handleRunTargets(['STORY'])}
          >
            Story (9:16)
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={
              isRunning || isApiOffline || slideTiles.length === 0 || statuses.SINGLE_IMAGE.state === 'ok'
            }
            data-testid="btn-repurpose-single"
            onClick={() => void handleRunTargets(['SINGLE_IMAGE'])}
          >
            Feed Single ({singleAspect})
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={
              isRunning || isApiOffline || slideTiles.length === 0 || statuses.REEL.state === 'ok'
            }
            data-testid="btn-repurpose-reel"
            onClick={() => void handleRunTargets(['REEL'])}
          >
            <Film size={14} aria-hidden="true" />
            Reel (9:16)
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={
              isRunning ||
              isApiOffline ||
              slideTiles.length === 0 ||
              (statuses.STORY.state === 'ok' && statuses.SINGLE_IMAGE.state === 'ok')
            }
            data-testid="btn-repurpose-batch"
            onClick={() => void handleRunTargets(['STORY', 'SINGLE_IMAGE'])}
          >
            {isRunning ? (
              <>
                <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                Repurposing…
              </>
            ) : (
              <>
                <Sparkles size={14} aria-hidden="true" />
                Story + Feed Single (Batch)
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
