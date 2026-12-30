import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus';
import ConfirmDialog from './ConfirmDialog';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FilePlus2,
  FolderOpen,
  Loader2,
  Pencil,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { filterDrafts, type CarouselDraft } from '../utils/draftStore';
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
  onRenameDraft: (id: string, nextName: string) => Promise<void>;
  onDuplicateDraft: (id: string) => Promise<void>;
  onDeleteDraft: (id: string, name: string) => Promise<void>;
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
  onRenameDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onOpenDraft,
  onRefresh,
  onResetCorruptStore,
  onDismissError,
}: DraftLibraryBarProps) {
  const saveTitleId = useId();
  const saveNameInputId = useId();
  const openTitleId = useId();
  const searchInputId = useId();

  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isOpenModalOpen, setIsOpenModalOpen] = useState(false);
  const [draftNameInput, setDraftNameInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const saveDialogRef = useRef<HTMLDivElement>(null);
  const openDialogRef = useRef<HTMLDivElement>(null);
  const saveNameInputRef = useRef<HTMLInputElement | null>(null);

  const saveDisabled = hasJsonError || !hasValidData || isSaving;
  const visibleDrafts = useMemo(
    () => filterDrafts(drafts, searchQuery),
    [drafts, searchQuery],
  );
  const hasActiveSearch = searchQuery.trim().length > 0;

  useDialogFocus({
    isOpen: isSaveModalOpen,
    dialogRef: saveDialogRef,
    initialFocusRef: saveNameInputRef,
    onEscape: () => {
      if (!isSaving) setIsSaveModalOpen(false);
    },
  });

  useDialogFocus({
    isOpen: isOpenModalOpen,
    dialogRef: openDialogRef,
    onEscape: () => {
      if (isSaving) return;
      if (renamingId) {
        setRenamingId(null);
        setRenameError(null);
        return;
      }
      if (confirmDeleteId) {
        setConfirmDeleteId(null);
        return;
      }
      if (searchQuery && document.activeElement?.id === searchInputId) {
        setSearchQuery('');
        return;
      }
      setIsOpenModalOpen(false);
    },
  });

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
    setSearchQuery('');
    setRenamingId(null);
    setRenameError(null);
    setConfirmDeleteId(null);
    setIsOpenModalOpen(true);
    void onRefresh();
  };

  const handleResetStoreClick = () => {
    setConfirmResetOpen(true);
  };

  const handlePickDraft = async (draft: CarouselDraft) => {
    const opened = await onOpenDraft(draft);
    if (opened) {
      setIsOpenModalOpen(false);
    }
  };

  const startRename = (draft: CarouselDraft) => {
    setConfirmDeleteId(null);
    setRenamingId(draft.id);
    setRenameValue(draft.name);
    setRenameError(null);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameError(null);
  };

  const submitRename = async (e: FormEvent<HTMLFormElement>, draftId: string) => {
    e.preventDefault();
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Draft name cannot be blank.');
      return;
    }
    setRenameError(null);
    try {
      await onRenameDraft(draftId, trimmed);
      setRenamingId(null);
    } catch (err: unknown) {
      setRenameError(err instanceof Error ? err.message : 'Failed to rename draft.');
    }
  };

  const handleDuplicate = async (draftId: string) => {
    setConfirmDeleteId(null);
    setRenamingId(null);
    setRenameError(null);
    try {
      await onDuplicateDraft(draftId);
    } catch {
      // Error surfaced in storeError banner
    }
  };

  const handleConfirmDelete = async (draft: CarouselDraft) => {
    try {
      await onDeleteDraft(draft.id, draft.name);
      setConfirmDeleteId(null);
    } catch {
      // Error surfaced in storeError banner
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

      {!isOpenModalOpen && statusNotice && !storeError && (
        <div className="draft-notice-box" role="status" aria-live="polite">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {!isOpenModalOpen && storeError && (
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
              ref={saveDialogRef}
              tabIndex={-1}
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
                    ref={saveNameInputRef}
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
              if (e.target === e.currentTarget && !isSaving) {
                setIsOpenModalOpen(false);
              }
            }}
          >
            <div
              ref={openDialogRef}
              tabIndex={-1}
              className="publish-modal draft-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={openTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={openTitleId} className="publish-modal-title">
                    Draft Library
                  </h2>
                  <p className="publish-modal-subtitle">
                    Local <code>IndexedDB</code> library sorted by most recently updated.
                  </p>
                </div>
                <button
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsOpenModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close draft library dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {drafts.length > 0 && (
                <div className="draft-search-row">
                  <div className="draft-search-wrap">
                    <Search size={14} className="draft-search-icon" aria-hidden="true" />
                    <label htmlFor={searchInputId} className="sr-only">
                      Search saved drafts
                    </label>
                    <input
                      id={searchInputId}
                      type="search"
                      className="channel-handle-input draft-search-input"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by name, topic, pillar, or tone…"
                      autoComplete="off"
                    />
                    {hasActiveSearch && (
                      <button
                        type="button"
                        className="draft-search-clear"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear draft search"
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <span className="draft-count-badge">
                    {hasActiveSearch
                      ? `${visibleDrafts.length} of ${drafts.length}`
                      : `${drafts.length} ${drafts.length === 1 ? 'draft' : 'drafts'}`}
                  </span>
                </div>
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
                    <AlertTriangle size={15} aria-hidden="true" />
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

              {isLoading ? (
                <div className="draft-empty-box" role="status">
                  <Loader2 size={18} className="auto-icon-spin" aria-hidden="true" />
                  <div>Loading saved drafts…</div>
                </div>
              ) : drafts.length === 0 ? (
                <div className="draft-empty-box">
                  <span>
                    No saved drafts yet. Click <strong>Save</strong> to keep your current carousel locally.
                  </span>
                </div>
              ) : visibleDrafts.length === 0 ? (
                <div className="draft-empty-box">
                  <span>
                    No drafts match &ldquo;{searchQuery.trim()}&rdquo;.
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setSearchQuery('')}
                  >
                    Clear search
                  </button>
                </div>
              ) : (
                <div className="draft-list" role="list" aria-label="Saved drafts">
                  {visibleDrafts.map((draft) => {
                    const isActive = activeDraft?.id === draft.id;
                    const isRenaming = renamingId === draft.id;
                    const isConfirmingDelete = confirmDeleteId === draft.id;

                    return (
                      <div
                        key={draft.id}
                        role="listitem"
                        className={`draft-list-item ${isActive ? 'is-active' : ''}`}
                        data-draft-id={draft.id}
                      >
                        {isRenaming ? (
                          <form
                            className="draft-rename-form"
                            onSubmit={(e) => void submitRename(e, draft.id)}
                            noValidate
                          >
                            <div className="draft-rename-row">
                              <input
                                type="text"
                                className="channel-handle-input draft-rename-input"
                                value={renameValue}
                                onChange={(e) => {
                                  setRenameValue(e.target.value);
                                  if (renameError) setRenameError(null);
                                }}
                                aria-label={`New name for ${draft.name}`}
                                disabled={isSaving}
                                autoFocus
                              />
                              <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={isSaving}
                              >
                                <Check size={13} aria-hidden="true" />
                                Save
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={cancelRename}
                                disabled={isSaving}
                              >
                                Cancel
                              </button>
                            </div>
                            {renameError && (
                              <span className="draft-inline-error" role="alert">
                                {renameError}
                              </span>
                            )}
                          </form>
                        ) : (
                          <div className="draft-list-item-main">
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

                            <div className="draft-list-item-actions">
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => void handlePickDraft(draft)}
                                disabled={isSaving}
                                aria-label={`Open ${draft.name}`}
                              >
                                Open
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => startRename(draft)}
                                disabled={isSaving}
                                aria-label={`Rename ${draft.name}`}
                                title="Rename draft"
                              >
                                <Pencil size={12} aria-hidden="true" />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => void handleDuplicate(draft.id)}
                                disabled={isSaving}
                                aria-label={`Duplicate ${draft.name}`}
                                title="Duplicate draft"
                              >
                                <Copy size={12} aria-hidden="true" />
                                <span>Duplicate</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger-outline"
                                onClick={() => {
                                  setRenamingId(null);
                                  setRenameError(null);
                                  setConfirmDeleteId(draft.id);
                                }}
                                disabled={isSaving}
                                aria-label={`Delete ${draft.name}`}
                                title="Delete draft"
                              >
                                <Trash2 size={12} aria-hidden="true" />
                                <span>Delete</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {isConfirmingDelete && (
                          <div className="draft-confirm-bar" role="alert">
                            <span>
                              Delete &ldquo;{draft.name}&rdquo;?
                              {isActive ? ' Your on-screen canvas will stay intact.' : ''}
                            </span>
                            <div className="draft-confirm-actions">
                              <button
                                type="button"
                                className="btn btn-sm btn-danger-outline"
                                onClick={() => void handleConfirmDelete(draft)}
                                disabled={isSaving}
                              >
                                Confirm Delete
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={isSaving}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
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
                  disabled={isSaving}
                >
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <ConfirmDialog
        isOpen={confirmResetOpen}
        title="Reset Draft Library?"
        message="This clears unreadable saved drafts from IndexedDB. Your current on-screen canvas will stay intact."
        confirmLabel="Reset Library"
        tone="danger"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          void onResetCorruptStore();
        }}
      />
    </section>
  );
}
