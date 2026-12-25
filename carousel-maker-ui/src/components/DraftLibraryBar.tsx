import { useEffect, useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  FolderOpen,
  Loader2,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import type { CarouselDraft } from '../utils/draftStore';
import type { DraftLibraryErrorState } from '../hooks/useDraftLibrary';

export interface DraftLibraryBarProps {
  drafts: CarouselDraft[];
  activeDraft: CarouselDraft | null;
  isDirty: boolean;
  isLoading: boolean;
  isSaving: boolean;
  storeError: DraftLibraryErrorState | null;
  isCorrupt: boolean;
  statusNotice: string | null;
  hasJsonError: boolean;
  hasValidData: boolean;
  defaultDraftName: string;
  onSave: () => Promise<void>;
  onSaveAsNew: (name: string) => Promise<void>;
  onOpenDraft: (draft: CarouselDraft) => Promise<boolean> | boolean;
  onRefresh: () => Promise<unknown>;
  onResetCorruptStore: () => Promise<boolean>;
  onDismissError: () => void;
}

const formatUpdatedAt = (iso: string): string => {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function DraftLibraryBar({
  drafts,
  activeDraft,
  isDirty,
  isLoading,
  isSaving,
  storeError,
  isCorrupt,
  statusNotice,
  hasJsonError,
  hasValidData,
  defaultDraftName,
  onSave,
  onSaveAsNew,
  onOpenDraft,
  onRefresh,
  onResetCorruptStore,
  onDismissError,
}: DraftLibraryBarProps) {
  const saveTitleId = useId();
  const saveNameInputId = useId();
  const openTitleId = useId();

  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isOpenModalOpen, setIsOpenModalOpen] = useState(false);
  const [draftNameInput, setDraftNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const saveDisabled = hasJsonError || !hasValidData || isSaving;

  useEffect(() => {
    if (!isSaveModalOpen && !isOpenModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsSaveModalOpen(false);
        setIsOpenModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpenModalOpen, isSaveModalOpen, isSaving]);

  const openSaveDialog = () => {
    setDraftNameInput(activeDraft ? `${activeDraft.name}` : defaultDraftName);
    setNameError(null);
    setModalError(null);
    setIsSaveModalOpen(true);
  };

  const handleSaveClick = () => {
    if (saveDisabled) return;
    if (activeDraft) {
      void onSave().catch(() => {
        // Error surfaced in storeError banner
      });
    } else {
      openSaveDialog();
    }
  };

  const handleSaveAsNewSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draftNameInput.trim();
    if (!trimmed) {
      setNameError('Enter a draft name before saving.');
      return;
    }
    setNameError(null);
    setModalError(null);
    try {
      await onSaveAsNew(trimmed);
      setIsSaveModalOpen(false);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to save draft.');
    }
  };

  const handleOpenLibraryClick = () => {
    setIsOpenModalOpen(true);
    void onRefresh();
  };

  const handleResetStoreClick = () => {
    if (
      window.confirm(
        'Reset the IndexedDB Draft Library? This clears unreadable saved drafts. Your current on-screen canvas will stay intact.',
      )
    ) {
      void onResetCorruptStore();
    }
  };

  const handlePickDraft = async (draft: CarouselDraft) => {
    const opened = await onOpenDraft(draft);
    if (opened) {
      setIsOpenModalOpen(false);
    }
  };

  return (
    <section className="draft-library-card" aria-label="Saved Drafts Library">
      <div className="draft-library-header">
        <span className="section-title">Saved Drafts</span>
        <span className="draft-count-badge" title="Drafts stored locally in IndexedDB">
          {drafts.length} {drafts.length === 1 ? 'draft' : 'drafts'}
        </span>
      </div>

      <div className="draft-active-row">
        {activeDraft ? (
          <>
            <span className={`draft-source-pill draft-source-pill--${activeDraft.source}`}>
              {activeDraft.source}
            </span>
            <span className="draft-active-name" title={activeDraft.name}>
              {activeDraft.name}
            </span>
            {isDirty && <span className="draft-dirty-pill">Unsaved</span>}
          </>
        ) : (
          <span className="draft-active-empty">
            {isDirty ? 'Unsaved workspace changes' : 'No saved draft active'}
          </span>
        )}
      </div>

      <div className="draft-actions-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={handleSaveClick}
          disabled={saveDisabled}
          aria-busy={isSaving}
          title={activeDraft ? `Update "${activeDraft.name}"` : 'Save as a new draft'}
        >
          {isSaving ? (
            <Loader2 size={13} className="auto-icon-spin" aria-hidden="true" />
          ) : (
            <Save size={13} aria-hidden="true" />
          )}
          <span>Save</span>
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={openSaveDialog}
          disabled={saveDisabled}
        >
          <FilePlus2 size={13} aria-hidden="true" />
          <span>Save as New</span>
        </button>

        <button
          type="button"
          className="btn btn-sm"
          onClick={handleOpenLibraryClick}
        >
          <FolderOpen size={13} aria-hidden="true" />
          <span>Open</span>
        </button>
      </div>

      {hasJsonError && (
        <p className="draft-hint-text" role="status">
          Fix or auto-repair JSON before saving a draft.
        </p>
      )}

      {statusNotice && !storeError && (
        <div className="draft-notice-box" role="status" aria-live="polite">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {storeError && (
        <div className="draft-error-box" role="alert">
          <div className="draft-error-row">
            <AlertTriangle size={14} aria-hidden="true" />
            <span>{storeError.message}</span>
          </div>
          <div className="draft-error-actions">
            {isCorrupt && (
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                onClick={handleResetStoreClick}
                disabled={isSaving}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset Draft Store
              </button>
            )}
            <button
              type="button"
              className="btn btn-sm"
              onClick={onDismissError}
              aria-label="Dismiss draft error"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {isSaveModalOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSaving) {
                setIsSaveModalOpen(false);
              }
            }}
          >
            <div
              className="publish-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={saveTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={saveTitleId} className="publish-modal-title">
                    {activeDraft ? 'Save as New Draft' : 'Save Draft'}
                  </h2>
                  <p className="publish-modal-subtitle">
                    Stored locally in your browser&apos;s <code>IndexedDB</code> — shared across Classic Studio and Auto-Generate.
                  </p>
                </div>
                <button
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsSaveModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close save draft dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <form className="publish-modal-form" onSubmit={(e) => void handleSaveAsNewSubmit(e)} noValidate>
                {(modalError || nameError) && (
                  <div className="publish-error-box" role="alert">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{modalError || nameError}</span>
                  </div>
                )}

                <div className="publish-field">
                  <label htmlFor={saveNameInputId} className="publish-label">
                    Draft Name <span className="publish-required">*</span>
                  </label>
                  <input
                    id={saveNameInputId}
                    type="text"
                    className="channel-handle-input"
                    value={draftNameInput}
                    onChange={(e) => {
                      setDraftNameInput(e.target.value);
                      if (nameError) setNameError(null);
                    }}
                    placeholder="e.g. Cobra CLI Deep Dive"
                    disabled={isSaving}
                    autoFocus
                  />
                </div>

                <div className="publish-modal-footer">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setIsSaveModalOpen(false)}
                    disabled={isSaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={isSaving}
                    aria-busy={isSaving}
                  >
                    {isSaving ? (
                      <>
                        <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                        Saving…
                      </>
                    ) : (
                      <>
                        <Save size={14} aria-hidden="true" />
                        {activeDraft ? 'Save as New' : 'Save Draft'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}

      {isOpenModalOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsOpenModalOpen(false);
              }
            }}
          >
            <div
              className="publish-modal draft-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={openTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={openTitleId} className="publish-modal-title">
                    Open Saved Draft
                  </h2>
                  <p className="publish-modal-subtitle">
                    Local <code>IndexedDB</code> library sorted by most recently updated.
                  </p>
                </div>
                <button
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsOpenModalOpen(false)}
                  aria-label="Close open draft dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {storeError && (
                <div className="draft-error-box" role="alert">
                  <div className="draft-error-row">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{storeError.message}</span>
                  </div>
                  {isCorrupt && (
                    <div className="draft-error-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        onClick={handleResetStoreClick}
                        disabled={isSaving}
                      >
                        <RotateCcw size={12} aria-hidden="true" />
                        Reset Draft Store
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isLoading ? (
                <div className="draft-empty-box" role="status">
                  <Loader2 size={18} className="auto-icon-spin" aria-hidden="true" />
                  <div>Loading saved drafts…</div>
                </div>
              ) : drafts.length === 0 ? (
                <div className="draft-empty-box">
                  No saved drafts yet. Click <strong>Save</strong> to keep your current carousel locally.
                </div>
              ) : (
                <div className="draft-list" role="list" aria-label="Saved drafts">
                  {drafts.map((draft) => {
                    const isActive = activeDraft?.id === draft.id;
                    return (
                      <div
                        key={draft.id}
                        role="listitem"
                        className={`draft-list-item ${isActive ? 'is-active' : ''}`}
                        data-draft-id={draft.id}
                      >
                        <div className="draft-list-meta">
                          <div className="draft-list-title-row">
                            <span className="draft-list-name">{draft.name}</span>
                            <span className={`draft-source-pill draft-source-pill--${draft.source}`}>
                              {draft.source}
                            </span>
                            {isActive && <span className="draft-count-badge">Active</span>}
                          </div>
                          <div className="draft-list-sub">
                            <span>{draft.topic}</span>
                            <span>{draft.aspectRatio}</span>
                            {draft.pillar && <span>{draft.pillar}</span>}
                            {draft.tone && <span>{draft.tone}</span>}
                            <span>Updated {formatUpdatedAt(draft.updatedAt)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => void handlePickDraft(draft)}
                        >
                          Open
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="publish-modal-footer">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setIsOpenModalOpen(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
