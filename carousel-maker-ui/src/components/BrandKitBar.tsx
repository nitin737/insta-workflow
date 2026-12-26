import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Upload,
  X,
} from 'lucide-react';
import {
  BG_STYLE_OPTIONS,
  DEFAULT_BRAND_KIT,
  DEFAULT_BRAND_KIT_ID,
  FONT_PAIR_OPTIONS,
  MAX_BRAND_LOGO_DATA_URL_BYTES,
  deriveBrandInitials,
  validateLogoDataUrl,
  type BrandBgStyle,
  type BrandFontPair,
  type BrandKit,
  type CreateBrandKitInput,
  type UpdateBrandKitInput,
} from '../utils/brandKitStore';
import type { BrandKitErrorState } from '../hooks/useBrandKits';

export interface BrandKitBarProps {
  kits: BrandKit[];
  activeKit: BrandKit;
  isLoading: boolean;
  isSaving: boolean;
  storeError: BrandKitErrorState | null;
  isCorrupt: boolean;
  statusNotice: string | null;
  onSelectKit: (kitId: string) => void;
  onCreateKit: (input: CreateBrandKitInput) => Promise<BrandKit>;
  onUpdateKit: (id: string, input: UpdateBrandKitInput) => Promise<BrandKit>;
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
  ctaFooter: string;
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
  ctaFooter: kit.ctaFooter,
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
  onSelectKit,
  onCreateKit,
  onUpdateKit,
  onResetCorruptStore,
  onDismissError,
}: BrandKitBarProps) {
  const selectId = useId();
  const modalTitleId = useId();
  const nameId = useId();
  const handleId = useId();
  const initialsId = useId();
  const accentId = useId();
  const secondaryId = useId();
  const bgId = useId();
  const surfaceId = useId();
  const bgStyleId = useId();
  const fontPairId = useId();
  const ctaId = useId();
  const defaultId = useId();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingKitId, setEditingKitId] = useState<string | null>(null);
  const [form, setForm] = useState<KitFormState>(() => toFormState(DEFAULT_BRAND_KIT));
  const [formError, setFormError] = useState<string | null>(null);

  const isBuiltIn = activeKit.id === DEFAULT_BRAND_KIT_ID;

  useEffect(() => {
    if (!isModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, isSaving]);

  const openCreateModal = () => {
    setEditingKitId(null);
    setForm({
      ...toFormState(activeKit),
      name: '',
      isDefault: false,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = () => {
    if (isBuiltIn) {
      // Fork built-in Go-AI Tech Neon into a new editable custom kit
      setEditingKitId(null);
      setForm({
        ...toFormState(DEFAULT_BRAND_KIT),
        name: 'Go-AI Tech Neon (Custom)',
        isDefault: true,
      });
    } else {
      setEditingKitId(activeKit.id);
      setForm(toFormState(activeKit));
    }
    setFormError(null);
    setIsModalOpen(true);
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
      ctaFooter: form.ctaFooter.trim() || DEFAULT_BRAND_KIT.ctaFooter,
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

  return (
    <section className="brand-kit-card" aria-label="Reusable Brand Kits">
      <div className="brand-kit-header">
        <span className="section-title">
          <Palette size={12} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-1px' }} />
          Brand Kit
        </span>
        <span className="draft-count-badge">
          {kits.length === 0 ? 'Default' : `${kits.length} saved`}
        </span>
      </div>

      <div className="brand-kit-active-preview">
        <div
          className="brand-kit-avatar"
          style={{
            background: `linear-gradient(135deg, ${activeKit.accent}, ${activeKit.secondaryAccent})`,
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

      <div className="brand-kit-actions-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={openCreateModal}
          disabled={isSaving}
        >
          <Plus size={13} aria-hidden="true" />
          <span>New Kit</span>
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={openEditModal}
          disabled={isSaving}
        >
          <Pencil size={12} aria-hidden="true" />
          <span>{isBuiltIn ? 'Customize' : 'Edit Kit'}</span>
        </button>
      </div>

      {!isModalOpen && statusNotice && !storeError && (
        <div className="draft-notice-box" role="status" aria-live="polite">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {!isModalOpen && storeError && (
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
                    Stored locally in <code>IndexedDB</code>; applies strictly to slide frames and exports.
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
                      autoFocus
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
                      maxLength={3}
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
                        onChange={(e) => setForm((prev) => ({ ...prev, accent: e.target.value.toUpperCase() }))}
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
                        value={/^#[0-9A-Fa-f]{6}$/.test(form.secondaryAccent) ? form.secondaryAccent : '#8B5CF6'}
                        onChange={(e) => setForm((prev) => ({ ...prev, secondaryAccent: e.target.value.toUpperCase() }))}
                        aria-label="Pick secondary accent color"
                      />
                      <input
                        id={secondaryId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.secondaryAccent}
                        onChange={(e) => setForm((prev) => ({ ...prev, secondaryAccent: e.target.value }))}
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
                        onChange={(e) => setForm((prev) => ({ ...prev, bgHex: e.target.value.toUpperCase() }))}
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
                        value={/^#[0-9A-Fa-f]{6}$/.test(form.surfaceHex) ? form.surfaceHex : '#1E293B'}
                        onChange={(e) => setForm((prev) => ({ ...prev, surfaceHex: e.target.value.toUpperCase() }))}
                        aria-label="Pick card surface color"
                      />
                      <input
                        id={surfaceId}
                        type="text"
                        className="channel-handle-input form-input-compact"
                        value={form.surfaceHex}
                        onChange={(e) => setForm((prev) => ({ ...prev, surfaceHex: e.target.value }))}
                      />
                    </div>
                  </div>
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
                      onChange={(e) => setForm((prev) => ({ ...prev, bgStyle: e.target.value as BrandBgStyle }))}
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
                      onChange={(e) => setForm((prev) => ({ ...prev, fontPair: e.target.value as BrandFontPair }))}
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
                  <span className="publish-label">Logo Image (optional, PNG/JPEG/WebP/GIF, max 512 KB)</span>
                  <div className="brand-kit-logo-row">
                    <label className="btn btn-sm brand-kit-file-label">
                      <Upload size={13} aria-hidden="true" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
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
