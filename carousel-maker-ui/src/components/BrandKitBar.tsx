import { useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ActionIcon, Alert, Button, Checkbox, ColorInput, Modal, NativeSelect, Skeleton, Stack, TextInput } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { THREADS_ACCOUNTS_QUERY_KEY, fetchThreadsAccounts } from '../services/threadsApi';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Layers,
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
  threadsAccountId: string;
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
  threadsAccountId: kit.threadsAccountId ?? '',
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
  const threadsAccountSelectId = useId();
  const ctaId = useId();
  const defaultId = useId();
  const { accounts, accountsById, openAccountsModal } = useInstagramAccounts();
  const threadsAccountsQuery = useQuery({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: () => fetchThreadsAccounts(),
    staleTime: 60_000,
    retry: false,
  });
  const threadsAccounts = useMemo(
    () => threadsAccountsQuery.data ?? [],
    [threadsAccountsQuery.data],
  );
  const threadsAccountsById = useMemo(
    () => new Map(threadsAccounts.map((acc) => [acc.id, acc])),
    [threadsAccounts],
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [editingKitId, setEditingKitId] = useState<string | null>(null);
  const [form, setForm] = useState<KitFormState>(() => toFormState(DEFAULT_BRAND_KIT));
  const [formError, setFormError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const manageTriggerRef = useRef<HTMLButtonElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const isBuiltIn = activeKit.id === DEFAULT_BRAND_KIT_ID;
  const contrast = useMemo(
    () => evaluateContrastAa(form.accent, form.bgHex),
    [form.accent, form.bgHex],
  );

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
      threadsAccountId: form.threadsAccountId.trim() ? form.threadsAccountId.trim() : null,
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
              <Button
                size="xs"
                variant="default"
                onClick={onRetryApi}
                disabled={isCheckingApi}
              >
                {isCheckingApi ? 'Checking…' : 'Retry'}
              </Button>
            )}
            {onDismissApiOffline && (
              <Button size="xs" variant="default" onClick={onDismissApiOffline}>
                Dismiss
              </Button>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <Stack gap="xs" role="status" aria-label="Loading local Brand Kits">
          <Skeleton height={44} radius="sm" />
          <Skeleton height={34} radius="sm" />
        </Stack>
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
            <NativeSelect
              id={selectId}
              aria-label="Active Brand Kit"
              size="xs"
              value={activeKit.id}
              disabled={isLoading || isSaving}
              onChange={(e) => onSelectKit(e.target.value)}
              data={[
                { value: DEFAULT_BRAND_KIT_ID, label: 'Go-AI Tech Neon (Built-in)' },
                ...kits.map((kit) => ({
                  value: kit.id,
                  label: `${kit.name} (${kit.handle})`,
                })),
              ]}
            />
          </div>

          {kits.length === 0 && (
            <div className="brand-kit-empty-state" data-testid="brand-kit-empty-state">
              <span>
                <strong>No custom Brand Kits saved yet.</strong> Studio falls back to{' '}
                <strong>Go-AI Tech Neon</strong>.
              </span>
              <Button
                size="xs"
                variant="filled"
                onClick={openCreateModal}
                disabled={isSaving}
                leftSection={<Plus size={12} aria-hidden="true" />}
              >
                Create your first Brand Kit
              </Button>
            </div>
          )}
        </>
      )}

      <div className="brand-kit-actions-row">
        {kits.length > 0 && (
          <Button
            size="xs"
            variant="filled"
            onClick={openCreateModal}
            disabled={isSaving}
            leftSection={<Plus size={13} aria-hidden="true" />}
          >
            New Kit
          </Button>
        )}
        <Button
          size="xs"
          variant="default"
          onClick={() => openEditModalForKit(activeKit)}
          disabled={isSaving || isLoading}
          leftSection={<Pencil size={12} aria-hidden="true" />}
        >
          {isBuiltIn ? 'Customize' : 'Edit'}
        </Button>
        <Button
          ref={manageTriggerRef}
          size="xs"
          variant="default"
          onClick={openManageModal}
          disabled={isSaving}
          leftSection={<Layers size={12} aria-hidden="true" />}
        >
          Manage
        </Button>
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
              <Button
                size="xs"
                variant="outline"
                color="red"
                onClick={() => void onResetCorruptStore()}
                disabled={isSaving}
                leftSection={<RotateCcw size={12} aria-hidden="true" />}
              >
                Reset Brand Kits
              </Button>
            )}
            <Button size="xs" variant="default" onClick={onDismissError}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <Modal
        opened={isManageModalOpen}
        onClose={() => {
          if (isSaving) return;
          if (confirmDeleteId) {
            setConfirmDeleteId(null);
            return;
          }
          setIsManageModalOpen(false);
        }}
        centered
        size="lg"
        zIndex={1100}
        closeOnClickOutside={!isSaving}
        closeOnEscape={!isSaving}
        withCloseButton={false}
        classNames={{
          content: 'publish-modal brand-kit-manage-modal',
        }}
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
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  onClick={() => setIsManageModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close manage brand kits dialog"
                  data-autofocus
                >
                  <X size={18} aria-hidden="true" />
                </ActionIcon>
              </div>

              <div className="publish-modal-form">
                {modalError && modalError !== storeError?.message && (
                  <div className="draft-error-box" role="alert">
                    <div className="draft-error-row">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>{modalError}</span>
                    </div>
                    <div className="draft-error-actions">
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => setModalError(null)}
                      >
                        Dismiss
                      </Button>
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
                        <Button
                          size="xs"
                          variant="outline"
                          color="red"
                          onClick={() => void onResetCorruptStore()}
                          disabled={isSaving}
                          leftSection={<RotateCcw size={12} aria-hidden="true" />}
                        >
                          Reset Brand Kits
                        </Button>
                      )}
                      <Button size="xs" variant="default" onClick={onDismissError}>
                        Dismiss
                      </Button>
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
                  <Stack gap="xs" role="status" aria-label="Loading Brand Kits">
                    <Skeleton height={68} radius="sm" />
                    <Skeleton height={68} radius="sm" />
                  </Stack>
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
                            <Button
                              size="xs"
                              variant="default"
                              onClick={() => onSelectKit(DEFAULT_BRAND_KIT_ID)}
                              disabled={isSaving}
                              leftSection={<Check size={12} aria-hidden="true" />}
                            >
                              Apply
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="default"
                            onClick={() => openEditModalForKit(DEFAULT_BRAND_KIT)}
                            disabled={isSaving}
                            leftSection={<Pencil size={12} aria-hidden="true" />}
                          >
                            Customize
                          </Button>
                          <Button
                            size="xs"
                            variant="default"
                            onClick={() => void handleDuplicate(DEFAULT_BRAND_KIT_ID)}
                            disabled={isSaving}
                            leftSection={<Copy size={12} aria-hidden="true" />}
                          >
                            Duplicate
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            color="red"
                            disabled
                            title="Built-in starter kit cannot be deleted."
                            leftSection={<Trash2 size={12} aria-hidden="true" />}
                          >
                            Delete
                          </Button>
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
                        <Button
                          size="xs"
                          variant="filled"
                          onClick={openCreateModal}
                          disabled={isSaving}
                          leftSection={<Plus size={13} aria-hidden="true" />}
                        >
                          Create your first Brand Kit
                        </Button>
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
                                  <Button
                                    size="xs"
                                    variant="default"
                                    onClick={() => onSelectKit(kit.id)}
                                    disabled={isSaving}
                                    leftSection={<Check size={12} aria-hidden="true" />}
                                  >
                                    Apply
                                  </Button>
                                )}
                                <Button
                                  size="xs"
                                  variant="default"
                                  onClick={() => openEditModalForKit(kit)}
                                  disabled={isSaving}
                                  leftSection={<Pencil size={12} aria-hidden="true" />}
                                >
                                  Edit
                                </Button>
                                <Button
                                  size="xs"
                                  variant="default"
                                  onClick={() => void handleDuplicate(kit.id)}
                                  disabled={isSaving}
                                  leftSection={<Copy size={12} aria-hidden="true" />}
                                >
                                  Duplicate
                                </Button>
                                <Button
                                  size="xs"
                                  variant="outline"
                                  color="red"
                                  leftSection={<Trash2 size={12} aria-hidden="true" />}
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
                                  Delete
                                </Button>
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
                                  <Button
                                    size="xs"
                                    variant="default"
                                    onClick={() => setConfirmDeleteId(null)}
                                    disabled={isSaving}
                                  >
                                    Cancel
                                  </Button>
                                  <Button
                                    size="xs"
                                    variant="outline"
                                    color="red"
                                    onClick={() => void handleConfirmDelete(kit.id)}
                                    disabled={isSaving}
                                  >
                                    {isSaving ? 'Deleting…' : 'Confirm Delete'}
                                  </Button>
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
                  <Button
                    size="sm"
                    variant="default"
                    onClick={openCreateModal}
                    disabled={isSaving}
                    leftSection={<Plus size={14} aria-hidden="true" />}
                  >
                    New Brand Kit
                  </Button>
                  <Button
                    size="sm"
                    variant="filled"
                    onClick={() => setIsManageModalOpen(false)}
                    disabled={isSaving}
                  >
                    Done
                  </Button>
                </div>
              </div>
      </Modal>

      <Modal
        opened={isModalOpen}
        onClose={() => {
          if (!isSaving) setIsModalOpen(false);
        }}
        centered
        size="xl"
        zIndex={1150}
        closeOnClickOutside={!isSaving}
        closeOnEscape={!isSaving}
        withCloseButton={false}
        classNames={{
          content: 'publish-modal brand-kit-modal',
        }}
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
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSaving}
                  aria-label="Close brand kit dialog"
                  data-autofocus
                >
                  <X size={18} aria-hidden="true" />
                </ActionIcon>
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
                    <TextInput
                      ref={nameInputRef}
                      id={nameId}
                      label="Kit Name"
                      required
                      size="xs"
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
                    <TextInput
                      id={handleId}
                      label="Handle"
                      size="xs"
                      value={form.handle}
                      onChange={(e) => setForm((prev) => ({ ...prev, handle: e.target.value }))}
                      placeholder="@neural.systems"
                      disabled={isSaving}
                    />
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="publish-field">
                    <TextInput
                      id={initialsId}
                      label="Initials"
                      size="xs"
                      maxLength={4}
                      value={form.initials}
                      onChange={(e) => setForm((prev) => ({ ...prev, initials: e.target.value }))}
                      placeholder="NL"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="publish-field">
                    <TextInput
                      id={ctaId}
                      label="Default Footer CTA"
                      size="xs"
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
                  <ColorInput
                    id={accentId}
                    label="Primary Accent"
                    size="xs"
                    value={form.accent}
                    onChange={(val) =>
                      setForm((prev) => ({ ...prev, accent: val.toUpperCase() }))
                    }
                    swatches={['#00ADD8', '#22D3EE', '#5E6AD2', '#C2410C', '#1D4ED8', '#0F766E']}
                  />
                  <ColorInput
                    id={secondaryId}
                    label="Secondary Accent"
                    size="xs"
                    value={form.secondaryAccent}
                    onChange={(val) =>
                      setForm((prev) => ({ ...prev, secondaryAccent: val.toUpperCase() }))
                    }
                    swatches={['#8B5CF6', '#A78BFA', '#34D399', '#FBBF24']}
                  />
                  <ColorInput
                    id={bgId}
                    label="Slide Background"
                    size="xs"
                    value={form.bgHex}
                    onChange={(val) =>
                      setForm((prev) => ({ ...prev, bgHex: val.toUpperCase() }))
                    }
                    swatches={['#0B0F19', '#0C0E12', '#F5F3EE', '#111827']}
                  />
                  <ColorInput
                    id={surfaceId}
                    label="Card Surface"
                    size="xs"
                    value={form.surfaceHex}
                    onChange={(val) =>
                      setForm((prev) => ({ ...prev, surfaceHex: val.toUpperCase() }))
                    }
                    swatches={['#1E293B', '#111827', '#13161C', '#FFFFFF']}
                  />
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
                    <NativeSelect
                      id={bgStyleId}
                      label="Background Style"
                      size="xs"
                      value={form.bgStyle}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, bgStyle: e.target.value as BrandBgStyle }))
                      }
                      data={BG_STYLE_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
                  </div>

                  <div className="publish-field">
                    <NativeSelect
                      id={fontPairId}
                      label="Font Pairing"
                      size="xs"
                      value={form.fontPair}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, fontPair: e.target.value as BrandFontPair }))
                      }
                      data={FONT_PAIR_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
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
                  <NativeSelect
                    id={igAccountId}
                    size="xs"
                    value={form.instagramAccountId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, instagramAccountId: e.target.value }))
                    }
                    disabled={isSaving}
                    data-testid="select-brandkit-ig-account"
                    data={[
                      { value: '', label: 'None (unlinked)' },
                      ...(form.instagramAccountId && !accountsById.has(form.instagramAccountId)
                        ? [
                            {
                              value: form.instagramAccountId,
                              label: `Linked account (${form.instagramAccountId.slice(0, 8)}) · offline/unavailable`,
                            },
                          ]
                        : []),
                      ...accounts.map((acc) => ({
                        value: acc.id,
                        label: `${formatAccountHandle(acc.handle, acc.id)}${acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}`,
                      })),
                    ]}
                  />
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
                        <Alert
                          variant="light"
                          color="yellow"
                          icon={<AlertTriangle size={14} aria-hidden="true" />}
                          role="alert"
                        >
                          This account cannot publish right now ({selected.status}). Rotate its
                          token before approving jobs.
                        </Alert>
                      );
                    }
                    return null;
                  })()}
                </div>

                <div className="publish-field">
                  <NativeSelect
                    id={threadsAccountSelectId}
                    label="Linked Threads Account (optional)"
                    size="xs"
                    value={form.threadsAccountId}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, threadsAccountId: e.target.value }))
                    }
                    disabled={isSaving}
                    data-testid="select-brandkit-threads-account"
                    data={[
                      { value: '', label: 'None (unlinked)' },
                      ...(form.threadsAccountId && !threadsAccountsById.has(form.threadsAccountId)
                        ? [
                            {
                              value: form.threadsAccountId,
                              label: `Linked Threads (${form.threadsAccountId.slice(0, 8)}) · offline/unavailable`,
                            },
                          ]
                        : []),
                      ...threadsAccounts.map((acc) => ({
                        value: acc.id,
                        label: `${formatAccountHandle(acc.handle, acc.id)}${acc.status !== 'ACTIVE' ? ` (${acc.status.replace('_', ' ')})` : ''}`,
                      })),
                    ]}
                  />
                  <span className="ig-token-helper">
                    Default Threads account used when cross-posting jobs using this Brand Kit.
                  </span>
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
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => setForm((prev) => ({ ...prev, logoDataUrl: '' }))}
                      >
                        Remove Logo
                      </Button>
                    )}
                  </div>
                </div>

                <Checkbox
                  id={defaultId}
                  size="xs"
                  label="Use as default kit when drafts have no attached brand"
                  checked={form.isDefault}
                  onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
                />

                <div className="publish-modal-footer">
                  <Button
                    size="sm"
                    variant="default"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="filled"
                    disabled={isSaving}
                    aria-busy={isSaving}
                    loading={isSaving}
                    leftSection={!isSaving ? <Save size={14} aria-hidden="true" /> : undefined}
                  >
                    {isSaving ? 'Saving…' : editingKitId ? 'Save Changes' : 'Save Brand Kit'}
                  </Button>
                </div>
              </form>
      </Modal>
    </section>
  );
}
