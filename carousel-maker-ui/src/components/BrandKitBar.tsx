import { useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Layers,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useInstagramAccounts } from '../context/InstagramAccountsContext';
import {
  formatAccountHandle,
  getHealthStatusTone,
} from '../utils/instagramAccountHelpers';
import {
  BG_STYLE_OPTIONS,
  DEFAULT_BRAND_KIT,
  DEFAULT_BRAND_KIT_ID,
  FONT_PAIR_OPTIONS,
  MAX_BRAND_LOGO_DATA_URL_BYTES,
  THEME_PRESET_OPTIONS,
  deriveBrandInitials,
  computeContrastRatio,
  evaluateContrastAa,
  getThemePresetOption,
  validateLogoDataUrl,
  type BrandBgStyle,
  type BrandFontPair,
  type BrandKit,
  type BrandThemePreset,
  type CreateBrandKitInput,
  type UpdateBrandKitInput,
} from '../utils/brandKitStore';
import type { BrandKitErrorState } from '../hooks/useBrandKits';

const getAvatarInk = (accentHex: string): string => {
  const darkRatio = computeContrastRatio('#0b0f19', accentHex) ?? 0;
  const lightRatio = computeContrastRatio('#f8fafc', accentHex) ?? 0;
  return darkRatio >= lightRatio ? '#0b0f19' : '#f8fafc';
};

export interface BrandKitBarProps {
  kits: BrandKit[];
  activeKit: BrandKit;
  isLoading: boolean;
  isSaving: boolean;
  storeError: BrandKitErrorState | null;
  isCorrupt: boolean;
  statusNotice: string | null;
  apiOffline?: boolean;
  isCheckingApi?: boolean;
  onRetryApi?: () => void;
  onDismissApiOffline?: () => void;
  onSelectKit: (kitId: string) => void;
  onCreateKit: (input: CreateBrandKitInput) => Promise<BrandKit>;
  onUpdateKit: (id: string, input: UpdateBrandKitInput) => Promise<BrandKit>;
  onDuplicateKit: (id: string) => Promise<BrandKit>;
  onDeleteKit: (
    id: string,
  ) => Promise<{ deletedId: string; nextActiveKitId: string; nextActiveKit: BrandKit }>;
  onResetCorruptStore: () => Promise<boolean>;
  onDismissError: () => void;
}

interface KitFormState {
  name: string;
  handle: string;
  initials: string;
  logoDataUrl: string;
  accent: string;
  secondaryAccent: string;
  bgHex: string;
  surfaceHex: string;
  bgStyle: BrandBgStyle;
  fontPair: BrandFontPair;
  themePreset: BrandThemePreset;
  ctaFooter: string;
  instagramAccountId: string;
  isDefault: boolean;
}

const toFormState = (kit: BrandKit): KitFormState => ({
  name: kit.name,
  handle: kit.handle,
  initials: kit.initials,
  logoDataUrl: kit.logoDataUrl ?? '',
  accent: kit.accent,
  secondaryAccent: kit.secondaryAccent,
  bgHex: kit.bgHex,
  surfaceHex: kit.surfaceHex,
  bgStyle: kit.bgStyle,
  fontPair: kit.fontPair,
  themePreset: kit.themePreset ?? 'obsidian-bento',
  ctaFooter: kit.ctaFooter,
  instagramAccountId: kit.instagramAccountId ?? '',
  isDefault: kit.isDefault,
});

export default function BrandKitBar({
  kits,
  activeKit,
  isLoading,
  isSaving,
  storeError,
  isCorrupt,
  statusNotice,
  apiOffline = false,
  isCheckingApi = false,
  onRetryApi,
  onDismissApiOffline,
  onSelectKit,
  onCreateKit,
  onUpdateKit,
  onDuplicateKit,
  onDeleteKit,
  onResetCorruptStore,
  onDismissError,
}: BrandKitBarProps) {
  const selectId = useId();
  const modalTitleId = useId();
  const manageTitleId = useId();
  const nameId = useId();
  const handleId = useId();
  const initialsId = useId();
  const accentId = useId();
  const secondaryId = useId();
  const bgId = useId();
  const surfaceId = useId();
  const bgStyleId = useId();
  const fontPairId = useId();
  const igAccountId = useId();
  const ctaId = useId();
  const defaultId = useId();
  const { accounts, accountsById, openAccountsModal } = useInstagramAccounts();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [editingKitId, setEditingKitId] = useState<string | null>(null);
  const [form, setForm] = useState<KitFormState>(() => toFormState(DEFAULT_BRAND_KIT));
  const [formError, setFormError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const manageTriggerRef = useRef<HTMLButtonElement | null>(null);
  const manageCloseRef = useRef<HTMLButtonElement | null>(null);
  const manageDialogRef = useRef<HTMLDivElement>(null);
  const editDialogRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const isBuiltIn = activeKit.id === DEFAULT_BRAND_KIT_ID;
  const contrast = useMemo(
    () => evaluateContrastAa(form.accent, form.bgHex),
    [form.accent, form.bgHex],
  );

  useDialogFocus({
    isOpen: isManageModalOpen,
    dialogRef: manageDialogRef,
    initialFocusRef: manageCloseRef,
    onEscape: () => {
      if (isSaving) return;
      if (confirmDeleteId) {
        setConfirmDeleteId(null);
        return;
      }
      setIsManageModalOpen(false);
    },
  });

  useDialogFocus({
    isOpen: isModalOpen,
    dialogRef: editDialogRef,
    initialFocusRef: nameInputRef,
    onEscape: () => {
      if (!isSaving) setIsModalOpen(false);
    },
  });

  const openCreateModal = () => {
    setEditingKitId(null);
    setForm({
      ...toFormState(activeKit),
      name: '',
      isDefault: false,
    });
    setFormError(null);
    setIsManageModalOpen(false);
    setIsModalOpen(true);
  };

  const openEditModalForKit = (kit: BrandKit) => {
    if (kit.id === DEFAULT_BRAND_KIT_ID) {
      setEditingKitId(null);
      setForm({
        ...toFormState(DEFAULT_BRAND_KIT),
        name: 'Go-AI Tech Neon (Custom)',
        isDefault: true,
      });
    } else {
      setEditingKitId(kit.id);
      setForm(toFormState(kit));
    }
    setFormError(null);
    setIsManageModalOpen(false);
    setIsModalOpen(true);
  };

  const openManageModal = () => {
    setModalError(null);
    setConfirmDeleteId(null);
    setIsManageModalOpen(true);
  };

  const handleDuplicate = async (kitId: string) => {
    setModalError(null);
    try {
      await onDuplicateKit(kitId);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to duplicate Brand Kit.');
    }
  };

  const handleConfirmDelete = async (kitId: string) => {
    setModalError(null);
    try {
      await onDeleteKit(kitId);
      setConfirmDeleteId(null);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Failed to delete Brand Kit.');
    }
  };

  const handleLogoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BRAND_LOGO_DATA_URL_BYTES) {
      setFormError('Logo image exceeds the 512 KB local size cap. Choose a smaller image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      try {
        const validated = validateLogoDataUrl(result);
        setForm((prev) => ({ ...prev, logoDataUrl: validated ?? '' }));
        setFormError(null);
      } catch (err: unknown) {
        setFormError(err instanceof Error ? err.message : 'Invalid logo image.');
      }
    };
    reader.onerror = () => {
      setFormError('Could not read the selected image file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError('Enter a Brand Kit name before saving.');
      return;
    }
    setFormError(null);

    const payload: CreateBrandKitInput = {
      name: trimmedName,
      handle: form.handle.trim() || DEFAULT_BRAND_KIT.handle,
      initials: form.initials.trim() || deriveBrandInitials(trimmedName, form.handle),
      logoDataUrl: editingKitId ? form.logoDataUrl.trim() : form.logoDataUrl.trim() || undefined,
      accent: form.accent.trim(),
      secondaryAccent: form.secondaryAccent.trim(),
      bgHex: form.bgHex.trim(),
      surfaceHex: form.surfaceHex.trim(),
      bgStyle: form.bgStyle,
      fontPair: form.fontPair,
      themePreset: form.themePreset,
      ctaFooter: form.ctaFooter.trim() || DEFAULT_BRAND_KIT.ctaFooter,
      instagramAccountId: form.instagramAccountId.trim() ? form.instagramAccountId.trim() : null,
      isDefault: form.isDefault,
    };

    try {
      if (editingKitId) {
        await onUpdateKit(editingKitId, payload);
      } else {
        await onCreateKit(payload);
      }
      setIsModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save Brand Kit.');
    }
  };

  const isAnyModalOpen = isModalOpen || isManageModalOpen;

  return (
    <section className="brand-kit-card" aria-label="Reusable Brand Kits">
      <div className="brand-kit-header">
        <span className="section-title">
          <Palette size={12} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-1px' }} />
          Brand Kit
        </span>
        <span className="draft-count-badge">
          {isLoading ? 'Loading…' : kits.length === 0 ? 'Default' : `${kits.length} saved`}
        </span>
      </div>

      {apiOffline && (
        <div className="brand-kit-offline-banner" role="status" aria-live="polite">
          <div className="draft-error-row">
            <WifiOff size={14} aria-hidden="true" />
            <span>
              <strong>API offline:</strong> <code>insta-api</code> is unreachable. Local Brand Kits
              and drafts remain usable offline.
            </span>
          </div>
          <div className="brand-kit-offline-actions">
            {onRetryApi && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={onRetryApi}
                disabled={isCheckingApi}
              >
                {isCheckingApi ? 'Checking…' : 'Retry'}
              </button>
            )}
            {onDismissApiOffline && (
              <button type="button" className="btn btn-sm" onClick={onDismissApiOffline}>
                Dismiss
              </button>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="brand-kit-skeleton-stack" role="status" aria-label="Loading local Brand Kits">
          <div className="brand-kit-skeleton" />
          <div className="brand-kit-skeleton" style={{ height: 34 }} />
        </div>
      ) : (
        <>
          <div className="brand-kit-active-preview">
            <div
              className="brand-kit-avatar"
              style={{
                background: `linear-gradient(135deg, ${activeKit.accent}, ${activeKit.secondaryAccent})`,
                color: getAvatarInk(activeKit.accent),
              }}
              aria-hidden="true"
            >
              {activeKit.logoDataUrl ? (
                <img src={activeKit.logoDataUrl} alt="" />
              ) : (
                activeKit.initials
              )}
            </div>
            <div className="brand-kit-meta">
              <span className="brand-kit-name" title={activeKit.name}>
                {activeKit.name}
              </span>
              <span className="brand-kit-sub">
                <span className="brand-swatch-dot" style={{ backgroundColor: activeKit.accent }} />
                <span className="brand-swatch-dot" style={{ backgroundColor: activeKit.bgHex }} />
                <span>{activeKit.bgStyle}</span>
              </span>
              {(() => {
                if (isBuiltIn) {
                  return (
                    <button
                      type="button"
                      className="ig-kit-link-chip ig-kit-link-chip--muted"
                      onClick={() => openAccountsModal()}
                    >
                      <Users size={10} aria-hidden="true" />
                      <span>Built-in · Legacy env</span>
                    </button>
                  );
                }
                if (activeKit.instagramAccountId) {
                  const linked = accountsById.get(activeKit.instagramAccountId);
                  const tone = getHealthStatusTone(linked?.status);
                  const label = linked
                    ? formatAccountHandle(linked.handle, linked.id)
                    : `Linked (${activeKit.instagramAccountId.slice(0, 8)})`;
                  return (
                    <button
                      type="button"
                      className="ig-kit-link-chip"
                      onClick={() => openAccountsModal()}
                      title={
                        linked
                          ? `Linked to ${label} (${linked.status})`
                          : `Linked account ${activeKit.instagramAccountId}`
                      }
                    >
                      <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                      <span>{label}</span>
                    </button>
                  );
                }
                return (
                  <button
                    type="button"
                    className="ig-kit-link-chip ig-kit-link-chip--muted"
                    onClick={() => openEditModalForKit(activeKit)}
                  >
                    <span>No IG account linked</span>
                  </button>
                );
              })()}
            </div>
          </div>

          <div className="panel-section">
            <label htmlFor={selectId} className="sr-only">
              Active Brand Kit
            </label>
            <select
              id={selectId}
              className="channel-handle-input channel-handle-input--select form-input-compact"
              value={activeKit.id}
              disabled={isLoading || isSaving}
              onChange={(e) => onSelectKit(e.target.value)}
            >
              <option value={DEFAULT_BRAND_KIT_ID}>Go-AI Tech Neon (Built-in)</option>
              {kits.map((kit) => (
                <option key={kit.id} value={kit.id}>
                  {kit.name} ({kit.handle})
                </option>
              ))}
            </select>
          </div>

          {kits.length === 0 && (
            <div className="brand-kit-empty-state" data-testid="brand-kit-empty-state">
              <span>
                <strong>No custom Brand Kits saved yet.</strong> Studio falls back to{' '}
                <strong>Go-AI Tech Neon</strong>.
              </span>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={openCreateModal}
                disabled={isSaving}
              >
                <Plus size={12} aria-hidden="true" />
                <span>Create your first Brand Kit</span>
              </button>
            </div>
          )}
        </>
      )}

      <div className="brand-kit-actions-row">
        {kits.length > 0 && (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={openCreateModal}
            disabled={isSaving}
          >
            <Plus size={13} aria-hidden="true" />
            <span>New Kit</span>
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => openEditModalForKit(activeKit)}
          disabled={isSaving || isLoading}
        >
          <Pencil size={12} aria-hidden="true" />
          <span>{isBuiltIn ? 'Customize' : 'Edit'}</span>
        </button>
        <button
          ref={manageTriggerRef}
          type="button"
          className="btn btn-sm"
          onClick={openManageModal}
          disabled={isSaving}
        >
          <Layers size={12} aria-hidden="true" />
          <span>Manage</span>
        </button>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
        <button
          type="button"
          className="ig-kit-manage-link"
          onClick={() => openAccountsModal()}
          data-testid="btn-brandkit-manage-accounts"
        >
          <Users size={11} aria-hidden="true" />
          <span>Manage accounts</span>
        </button>
      </div>

      {!isAnyModalOpen && statusNotice && !storeError && (
        <div className="draft-notice-box" role="status" aria-live="polite">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {!isAnyModalOpen && storeError && (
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
                onClick={() => void onResetCorruptStore()}
                disabled={isSaving}
              >
                <RotateCcw size={12} aria-hidden="true" />
                Reset Brand Kits
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onDismissError}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      {isManageModalOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSaving) {
                setIsManageModalOpen(false);
              }
            }}
          >
            <div
              ref={manageDialogRef}
              tabIndex={-1}
              className="publish-modal brand-kit-manage-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={manageTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={manageTitleId} className="publish-modal-title">
                    Manage Brand Kits
                  </h2>
                  <p className="publish-modal-subtitle">
                    Duplicate, switch, edit, or safely remove locally persisted profiles.
                  </p>
                </div>
                <button
                  ref={manageCloseRef}
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsManageModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close manage brand kits dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="publish-modal-form">
                {modalError && modalError !== storeError?.message && (
                  <div className="draft-error-box" role="alert">
                    <div className="draft-error-row">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{modalError}</span>
                    </div>
                    <div className="draft-error-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setModalError(null)}
                      >
                        Dismiss
                      </button>
                    </div>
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
                          onClick={() => void onResetCorruptStore()}
                          disabled={isSaving}
                        >
                          <RotateCcw size={12} aria-hidden="true" />
                          Reset Brand Kits
                        </button>
                      )}
                      <button type="button" className="btn btn-sm" onClick={onDismissError}>
                        Dismiss
                      </button>
                    </div>
                  </div>
                )}

                {statusNotice && !modalError && !storeError && (
                  <div className="draft-notice-box" role="status" aria-live="polite">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>{statusNotice}</span>
                  </div>
                )}

                {isLoading ? (
                  <div className="brand-kit-skeleton-stack" role="status" aria-label="Loading Brand Kits">
                    <div className="brand-kit-skeleton brand-kit-skeleton--card" />
                    <div className="brand-kit-skeleton brand-kit-skeleton--card" />
                  </div>
                ) : (
                  <div className="draft-list" role="list" aria-label="Saved Brand Kits">
                    <div
                      role="listitem"
                      className={`draft-list-item ${activeKit.id === DEFAULT_BRAND_KIT_ID ? 'is-active' : ''}`}
                    >
                      <div className="draft-list-item-main">
                        <div className="brand-kit-active-preview">
                          <div
                            className="brand-kit-avatar"
                            style={{
                              background: `linear-gradient(135deg, ${DEFAULT_BRAND_KIT.accent}, ${DEFAULT_BRAND_KIT.secondaryAccent})`,
                              color: getAvatarInk(DEFAULT_BRAND_KIT.accent),
                            }}
                            aria-hidden="true"
                          >
                            {DEFAULT_BRAND_KIT.initials}
                          </div>
                          <div className="draft-list-meta">
                            <div className="draft-list-title-row">
                              <span className="draft-list-name">{DEFAULT_BRAND_KIT.name}</span>
                              <span className="draft-source-pill draft-source-pill--imported">
                                Built-in
                              </span>
                              {activeKit.id === DEFAULT_BRAND_KIT_ID && (
                                <span className="draft-count-badge">Active</span>
                              )}
                            </div>
                            <span className="brand-kit-sub">
                              <span
                                className="brand-swatch-dot"
                                style={{ backgroundColor: DEFAULT_BRAND_KIT.accent }}
                              />
                              <span
                                className="brand-swatch-dot"
                                style={{ backgroundColor: DEFAULT_BRAND_KIT.bgHex }}
                              />
                              <span>{DEFAULT_BRAND_KIT.handle}</span>
                              <span>·</span>
                              <span>{DEFAULT_BRAND_KIT.bgStyle}</span>
                            </span>
                          </div>
                        </div>

                        <div className="draft-list-item-actions">
                          {activeKit.id !== DEFAULT_BRAND_KIT_ID && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onSelectKit(DEFAULT_BRAND_KIT_ID)}
                              disabled={isSaving}
                            >
                              <Check size={12} aria-hidden="true" />
                              Apply
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openEditModalForKit(DEFAULT_BRAND_KIT)}
                            disabled={isSaving}
                          >
                            <Pencil size={12} aria-hidden="true" />
                            Customize
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleDuplicate(DEFAULT_BRAND_KIT_ID)}
                            disabled={isSaving}
                          >
                            <Copy size={12} aria-hidden="true" />
                            Duplicate
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger-outline"
                            disabled
                            title="Built-in starter kit cannot be deleted."
                          >
                            <Trash2 size={12} aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </div>
                    </div>

                    {kits.length === 0 ? (
                      <div className="draft-empty-box">
                        <span>
                          <strong>No custom Brand Kits saved yet.</strong>
                          <br />
                          Create a reusable kit or duplicate <strong>Go-AI Tech Neon</strong> to
                          customize your handle, palette, fonts, and CTA.
                        </span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={openCreateModal}
                          disabled={isSaving}
                        >
                          <Plus size={13} aria-hidden="true" />
                          Create your first Brand Kit
                        </button>
                      </div>
                    ) : (
                      kits.map((kit) => {
                        const isLastSavedKit = kits.length <= 1;
                        const isConfirming = confirmDeleteId === kit.id;
                        const isActive = activeKit.id === kit.id;
                        return (
                          <div
                            key={kit.id}
                            role="listitem"
                            className={`draft-list-item ${isActive ? 'is-active' : ''}`}
                          >
                            <div className="draft-list-item-main">
                              <div className="brand-kit-active-preview">
                                <div
                                  className="brand-kit-avatar"
                                  style={{
                                    background: `linear-gradient(135deg, ${kit.accent}, ${kit.secondaryAccent})`,
                                    color: getAvatarInk(kit.accent),
                                  }}
                                  aria-hidden="true"
                                >
                                  {kit.logoDataUrl ? <img src={kit.logoDataUrl} alt="" /> : kit.initials}
                                </div>
                                <div className="draft-list-meta">
                                  <div className="draft-list-title-row">
                                    <span className="draft-list-name">{kit.name}</span>
                                    {isActive && <span className="draft-count-badge">Active</span>}
                                    {kit.isDefault && (
                                      <span className="draft-source-pill draft-source-pill--auto">
                                        Default
                                      </span>
                                    )}
                                  </div>
                                  <span className="brand-kit-sub">
                                    <span
                                      className="brand-swatch-dot"
                                      style={{ backgroundColor: kit.accent }}
                                    />
                                    <span
                                      className="brand-swatch-dot"
                                      style={{ backgroundColor: kit.bgHex }}
                                    />
                                    <span>{kit.handle}</span>
                                    <span>·</span>
                                    <span>{kit.bgStyle}</span>
                                    {kit.instagramAccountId ? (
                                      <>
                                        <span>·</span>
                                        <span>
                                          {accountsById.get(kit.instagramAccountId)?.handle ??
                                            `Account ${kit.instagramAccountId.slice(0, 8)}`}
                                        </span>
                                      </>
                                    ) : (
                                      <>
                                        <span>·</span>
                                        <span>Unlinked</span>
                                      </>
                                    )}
                                  </span>
                                </div>
                              </div>

                              <div className="draft-list-item-actions">
                                {!isActive && (
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() => onSelectKit(kit.id)}
                                    disabled={isSaving}
                                  >
                                    <Check size={12} aria-hidden="true" />
                                    Apply
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => openEditModalForKit(kit)}
                                  disabled={isSaving}
                                >
                                  <Pencil size={12} aria-hidden="true" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={() => void handleDuplicate(kit.id)}
                                  disabled={isSaving}
                                >
                                  <Copy size={12} aria-hidden="true" />
                                  Duplicate
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-danger-outline"
                                  onClick={() => {
                                    setModalError(null);
                                    setConfirmDeleteId(isConfirming ? null : kit.id);
                                  }}
                                  disabled={isSaving || isLastSavedKit}
                                  title={
                                    isLastSavedKit
                                      ? 'At least one saved Brand Kit must remain.'
                                      : `Delete ${kit.name}`
                                  }
                                >
                                  <Trash2 size={12} aria-hidden="true" />
                                  Delete
                                </button>
                              </div>
                            </div>

                            {isLastSavedKit && (
                              <span className="brand-kit-list-guard-note">
                                At least 1 saved Brand Kit must remain — duplicate or create another
                                before deleting this kit.
                              </span>
                            )}

                            {isConfirming && (
                              <div className="draft-confirm-bar" role="alert">
                                <span>
                                  Delete <strong>{kit.name}</strong>? Canvas content will stay
                                  intact.
                                </span>
                                <div className="draft-confirm-actions">
                                  <button
                                    type="button"
                                    className="btn btn-sm"
                                    onClick={() => setConfirmDeleteId(null)}
                                    disabled={isSaving}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-danger-outline"
                                    onClick={() => void handleConfirmDelete(kit.id)}
                                    disabled={isSaving}
                                  >
                                    {isSaving ? 'Deleting…' : 'Confirm Delete'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                <div className="publish-modal-footer">
                  <button
                    type="button"
                    className="btn"
                    onClick={openCreateModal}
                    disabled={isSaving}
                  >
                    <Plus size={14} aria-hidden="true" />
                    New Brand Kit
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setIsManageModalOpen(false)}
                    disabled={isSaving}
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {isModalOpen &&
        createPortal(
          <div
            className="publish-modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isSaving) {
                setIsModalOpen(false);
              }
            }}
          >
            <div
              ref={editDialogRef}
              tabIndex={-1}
              className="publish-modal brand-kit-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby={modalTitleId}
            >
              <div className="publish-modal-header">
                <div>
                  <h2 id={modalTitleId} className="publish-modal-title">
                    {editingKitId ? 'Edit Brand Kit' : 'New Brand Kit'}
                  </h2>
                  <p className="publish-modal-subtitle">
                    Visual tokens sync to <code>IndexedDB</code> + <code>insta-api</code>. Only the
                    account ID link is saved — never access tokens.
                  </p>
                </div>
                <button
                  type="button"
                  className="publish-modal-close"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close brand kit dialog"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <form className="publish-modal-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
                {formError && (
                  <div className="publish-error-box" role="alert">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="form-row-2">
                  <div className="publish-field">
                    <label htmlFor={nameId} className="publish-label">
                      Kit Name <span className="publish-required">*</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      id={nameId}
                      type="text"
                      className="channel-handle-input form-input-compact"
                      value={form.name}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, name: e.target.value }));
                        if (formError) setFormError(null);
                      }}
                      placeholder="e.g. Neural Lab"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="publish-field">
                    <label htmlFor={handleId} className="publish-label">
                      Handle
                    </label>
                    <input
                      id={handleId}
                      type="text"
                      className="channel-handle-input form-input-compact"
                      value={form.handle}
                      onChange={(e) => setForm((prev) => ({ ...prev, handle: e.target.value }))}
                      placeholder="@neural.systems"
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="publish-field">
                    <label htmlFor={initialsId} className="publish-label">
                      Initials
                    </label>
                    <input
                      id={initialsId}
                      type="text"
                      className="channel-handle-input form-input-compact"
                      maxLength={4}
                      value={form.initials}
                      onChange={(e) => setForm((prev) => ({ ...prev, initials: e.target.value }))}
                      placeholder="NL"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="publish-field">
                    <label htmlFor={ctaId} className="publish-label">
                      Default Footer CTA
                    </label>
                    <input
                      id={ctaId}
                      type="text"
                      className="channel-handle-input form-input-compact"
                      value={form.ctaFooter}
                      onChange={(e) => setForm((prev) => ({ ...prev, ctaFooter: e.target.value }))}
                      placeholder="Swipe →"
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div className="publish-field">
                  <span className="publish-label">Editorial Theme Preset</span>
                  <div className="brand-kit-preset-grid" role="radiogroup" aria-label="Editorial Theme Preset">
                    {THEME_PRESET_OPTIONS.map((preset) => {
                      const isSelected = form.themePreset === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          className={`brand-kit-preset-card ${isSelected ? 'is-selected' : ''}`}
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              themePreset: preset.value,
                              bgHex: preset.bgHex,
                              surfaceHex: preset.surfaceHex,
                              accent: preset.accent,
                              secondaryAccent: preset.secondaryAccent,
                              bgStyle: preset.bgStyle,
                              fontPair: preset.fontPair,
                            }))
                          }
                          disabled={isSaving}
                        >
                          <span
                            className="brand-kit-preset-preview"
                            style={{
                              backgroundColor: preset.bgHex,
                              borderColor: preset.borderHex,
                              color: preset.inkHex,
                            }}
                            aria-hidden="true"
                          >
                            <span
                              className="brand-kit-preset-bar"
                              style={{ backgroundColor: preset.accent }}
                            />
                            Aa
                          </span>
                          <span className="brand-kit-preset-name">{preset.label}</span>
                          <span className="brand-kit-preset-desc">{preset.description}</span>
                        </button>
                      );
                    })}
                  </div>
                  {(() => {
                    const activePreset = getThemePresetOption(form.themePreset);
                    if (!activePreset.accentSuggestions) return null;
                    return (
                      <div className="brand-kit-accent-chips" role="group" aria-label="Suggested paper accents">
                        <span className="brand-kit-accent-chips-label">Paper accent:</span>
                        {activePreset.accentSuggestions.map((chip) => (
                          <button
                            key={chip.hex}
                            type="button"
                            className={`brand-kit-accent-chip ${form.accent.toUpperCase() === chip.hex ? 'is-selected' : ''}`}
                            onClick={() => setForm((prev) => ({ ...prev, accent: chip.hex }))}
                            disabled={isSaving}
                          >
                            <span
                              className="brand-swatch-dot"
                              style={{ backgroundColor: chip.hex }}
                              aria-hidden="true"
                            />
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                <div className="brand-kit-color-grid">
                  <div className="publish-field">
                    <label htmlFor={accentId} className="publish-label">
                      Primary Accent
                    </label>
                    <div className="brand-kit-color-field">
                      <input
                        type="color"
                        className="brand-kit-color-picker"
                        value={/^#[0-9A-Fa-f]{6}$/.test(form.accent) ? form.accent : '#00ADD8'}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, accent: e.target.value.toUpperCase() }))
                        }
                        aria-label="Pick primary accent color"
                      />
                      <input
                        id={accentId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.accent}
                        onChange={(e) => setForm((prev) => ({ ...prev, accent: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="publish-field">
                    <label htmlFor={secondaryId} className="publish-label">
                      Secondary Accent
                    </label>
                    <div className="brand-kit-color-field">
                      <input
                        type="color"
                        className="brand-kit-color-picker"
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(form.secondaryAccent)
                            ? form.secondaryAccent
                            : '#8B5CF6'
                        }
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            secondaryAccent: e.target.value.toUpperCase(),
                          }))
                        }
                        aria-label="Pick secondary accent color"
                      />
                      <input
                        id={secondaryId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.secondaryAccent}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, secondaryAccent: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  <div className="publish-field">
                    <label htmlFor={bgId} className="publish-label">
                      Slide Background
                    </label>
                    <div className="brand-kit-color-field">
                      <input
                        type="color"
                        className="brand-kit-color-picker"
                        value={/^#[0-9A-Fa-f]{6}$/.test(form.bgHex) ? form.bgHex : '#0B0F19'}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, bgHex: e.target.value.toUpperCase() }))
                        }
                        aria-label="Pick slide background color"
                      />
                      <input
                        id={bgId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.bgHex}
                        onChange={(e) => setForm((prev) => ({ ...prev, bgHex: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="publish-field">
                    <label htmlFor={surfaceId} className="publish-label">
                      Card Surface
                    </label>
                    <div className="brand-kit-color-field">
                      <input
                        type="color"
                        className="brand-kit-color-picker"
                        value={
                          /^#[0-9A-Fa-f]{6}$/.test(form.surfaceHex) ? form.surfaceHex : '#1E293B'
                        }
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, surfaceHex: e.target.value.toUpperCase() }))
                        }
                        aria-label="Pick card surface color"
                      />
                      <input
                        id={surfaceId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.surfaceHex}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, surfaceHex: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </div>

                <div
                  className="brand-kit-contrast-bar"
                  role="status"
                  aria-live="polite"
                  data-testid="brand-kit-contrast-readout"
                >
                  <div className="brand-kit-contrast-preview">
                    <span
                      className="brand-kit-contrast-swatch"
                      style={{
                        backgroundColor: /^#[0-9A-Fa-f]{6}$/.test(form.bgHex)
                          ? form.bgHex
                          : '#0B0F19',
                        color: /^#[0-9A-Fa-f]{6}$/.test(form.accent) ? form.accent : '#00ADD8',
                      }}
                      aria-hidden="true"
                    >
                      Aa
                    </span>
                    <div className="brand-kit-contrast-copy">
                      <span>Accent vs Background (WCAG AA)</span>
                      <strong>{contrast ? contrast.formattedRatio : 'Enter valid 6-digit hex'}</strong>
                    </div>
                  </div>
                  {contrast && (
                    <span
                      className={`brand-kit-contrast-badge ${
                        contrast.passesAa
                          ? 'brand-kit-contrast-badge--pass'
                          : 'brand-kit-contrast-badge--warn'
                      }`}
                    >
                      {contrast.label}
                    </span>
                  )}
                  {contrast && !contrast.passesAa && (
                    <span className="brand-kit-contrast-tip">
                      Below 4.5:1 — consider brightening Primary Accent or darkening Slide
                      Background for legible slide labels.
                    </span>
                  )}
                </div>

                <div className="form-row-2">
                  <div className="publish-field">
                    <label htmlFor={bgStyleId} className="publish-label">
                      Background Style
                    </label>
                    <select
                      id={bgStyleId}
                      className="channel-handle-input channel-handle-input--select form-input-compact"
                      value={form.bgStyle}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, bgStyle: e.target.value as BrandBgStyle }))
                      }
                    >
                      {BG_STYLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="publish-field">
                    <label htmlFor={fontPairId} className="publish-label">
                      Font Pairing
                    </label>
                    <select
                      id={fontPairId}
                      className="channel-handle-input channel-handle-input--select form-input-compact"
                      value={form.fontPair}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, fontPair: e.target.value as BrandFontPair }))
                      }
                    >
                      {FONT_PAIR_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="publish-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <label htmlFor={igAccountId} className="publish-label">
                      Linked Instagram Account
                    </label>
                    <button
                      type="button"
                      className="ig-kit-manage-link"
                      onClick={() => openAccountsModal()}
                    >
                      <Users size={11} aria-hidden="true" />
                      Manage accounts
                    </button>
                  </div>
                  <select
                    id={igAccountId}
                    className="channel-handle-input channel-handle-input--select form-input-compact"
                    value={form.instagramAccountId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, instagramAccountId: e.target.value }))
                    }
                    disabled={isSaving}
                    data-testid="select-brandkit-ig-account"
                  >
                    <option value="">None (unlinked)</option>
                    {form.instagramAccountId && !accountsById.has(form.instagramAccountId) && (
                      <option value={form.instagramAccountId}>
                        Linked account ({form.instagramAccountId.slice(0, 8)}) · offline/unavailable
                      </option>
                    )}
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {formatAccountHandle(acc.handle, acc.id)}
                        {acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}
                      </option>
                    ))}
                  </select>
                  <span className="ig-token-helper">
                    Applies to new jobs only. Queued and approved jobs keep their snapshotted
                    account.
                  </span>
                  {(() => {
                    const selected = form.instagramAccountId
                      ? accountsById.get(form.instagramAccountId)
                      : null;
                    if (selected && (selected.status === 'EXPIRED' || selected.status === 'DISCONNECTED')) {
                      return (
                        <div className="ig-route-warning-box" role="alert">
                          <AlertTriangle size={14} aria-hidden="true" />
                          <span>
                            This account cannot publish right now ({selected.status}). Rotate its
                            token before approving jobs.
                          </span>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                <div className="publish-field">
                  <span className="publish-label">
                    Logo Image (optional, PNG/JPEG/WebP, max 512 KB)
                  </span>
                  <div className="brand-kit-logo-row">
                    <label className="btn btn-sm brand-kit-file-label">
                      <Upload size={13} aria-hidden="true" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoFileChange}
                        className="sr-only"
                      />
                    </label>
                    {form.logoDataUrl && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                </div>

                <label htmlFor={defaultId} className="publish-checkbox-row">
                  <input
                    id={defaultId}
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
                  />
                  <span>Use as default kit when drafts have no attached brand</span>
                </label>

                <div className="publish-modal-footer">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setIsModalOpen(false)}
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
                        {editingKitId ? 'Save Changes' : 'Save Brand Kit'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
