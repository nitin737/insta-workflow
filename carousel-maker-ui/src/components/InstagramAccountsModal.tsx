import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  PlugZap,
  Plus,
  ShieldCheck,
  Trash2,
  Unplug,
  WifiOff,
  X,
} from 'lucide-react';
import {
  InstaApiError,
  createInstagramAccount,
  deleteInstagramAccount,
  updateInstagramAccount,
  type InstagramAccount,
} from '../services/instaApi';
import {
  formatLocalDate,
  getBrowserTimeZoneShortLabel,
} from '../utils/dateTime';
import {
  INSTAGRAM_ACCOUNTS_QUERY_KEY,
  buildPatchMetadataPayload,
  buildRotateTokenPayload,
  formatAccountHandle,
  getHealthBadgeLabel,
  getHealthStatusTone,
  parseDatetimeInputToIso,
  toIsoDatetimeInput,
} from '../utils/instagramAccountHelpers';

export interface InstagramAccountsModalProps {
  isOpen: boolean;
  initialRotateAccountId?: string | null;
  accounts: InstagramAccount[];
  isLoading: boolean;
  isError: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const classifyErrorBanner = (err: unknown, context: 'create' | 'patch' | 'delete') => {
  if (err instanceof InstaApiError) {
    if (err.status === 503) {
      return {
        status: 503 as const,
        message:
          'Token encryption is not configured on insta-api (HTTP 503). Set INSTAGRAM_TOKEN_ENCRYPTION_KEY (Base64 32-byte key) and retry.',
      };
    }
    if (err.status === 409 && context === 'create') {
      return {
        status: 409 as const,
        message:
          err.message ||
          'An Instagram account with this IG User ID already exists. Update the existing account instead.',
      };
    }
    if (err.status === 409 && context === 'delete') {
      return {
        status: 409 as const,
        message:
          'Cannot delete this account while Brand Kits or jobs reference it. Disconnect it instead to revoke its token and keep job history.',
      };
    }
    if (err.code === 'NETWORK' || err.code === 'TIMEOUT') {
      return {
        status: 0,
        message: `${err.message} Local drafts and Brand Kits remain intact.`,
      };
    }
    return {
      status: err.status ?? 400,
      message: err.message,
    };
  }
  return {
    status: 400,
    message: err instanceof Error ? err.message : 'Unexpected account operation error.',
  };
};

export default function InstagramAccountsModal({
  isOpen,
  initialRotateAccountId = null,
  accounts,
  isLoading,
  isError,
  loadError,
  onRetryLoad,
  onClose,
}: InstagramAccountsModalProps) {
  const queryClient = useQueryClient();
  const titleId = useId();
  const addUserIdInputId = useId();
  const addHandleInputId = useId();
  const addDisplayNameInputId = useId();
  const addTokenInputId = useId();
  const addExpiryInputId = useId();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const rotateTokenInputRef = useRef<HTMLInputElement | null>(null);
  const accountsRef = useRef<InstagramAccount[]>(accounts);
  useEffect(() => {
    accountsRef.current = accounts;
  }, [accounts]);

  // Add account form state (token is strictly ephemeral React state — never stored anywhere)
  const [showAddForm, setShowAddForm] = useState(false);
  const [addIgUserId, setAddIgUserId] = useState('');
  const [addHandle, setAddHandle] = useState('');
  const [addDisplayName, setAddDisplayName] = useState('');
  const [addToken, setAddToken] = useState('');
  const [addShowToken, setAddShowToken] = useState(false);
  const [addExpiresAt, setAddExpiresAt] = useState('');
  const [addError, setAddError] = useState<{ status: number; message: string } | null>(null);

  // Per-row inline sub-form state
  const [rotateAccountId, setRotateAccountId] = useState<string | null>(null);
  const [rotateToken, setRotateToken] = useState('');
  const [rotateShowToken, setRotateShowToken] = useState(false);
  const [rotateExpiresAt, setRotateExpiresAt] = useState('');

  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [editHandle, setEditHandle] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, { status: number; message: string }>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const clearAddTokenState = useCallback(() => {
    setAddToken('');
    setAddShowToken(false);
  }, []);

  const clearRotateState = useCallback(() => {
    setRotateAccountId(null);
    setRotateToken('');
    setRotateShowToken(false);
    setRotateExpiresAt('');
  }, []);

  const clearAllEphemeralState = useCallback(() => {
    setShowAddForm(false);
    clearAddTokenState();
    setAddError(null);
    clearRotateState();
    setEditAccountId(null);
    setConfirmDeleteId(null);
    setRowErrors({});
  }, [clearAddTokenState, clearRotateState]);

  const handleClose = useCallback(() => {
    clearAllEphemeralState();
    onClose();
  }, [clearAllEphemeralState, onClose]);

  // Clear ephemeral token fields on unmount (INV-3)
  useEffect(() => {
    return () => {
      setAddToken('');
      setRotateToken('');
      setAddShowToken(false);
      setRotateShowToken(false);
    };
  }, []);

  // Reset or deep-link Rotate Token whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStatusNotice(null);
    setRowErrors({});
    setAddError(null);
    setConfirmDeleteId(null);
    setEditAccountId(null);

    if (initialRotateAccountId) {
      const target = accountsRef.current.find((acc) => acc.id === initialRotateAccountId);
      setShowAddForm(false);
      clearAddTokenState();
      setRotateAccountId(initialRotateAccountId);
      setRotateToken('');
      setRotateShowToken(false);
      setRotateExpiresAt(target ? toIsoDatetimeInput(target.tokenExpiresAt) : '');
    } else {
      clearRotateState();
    }
  }, [isOpen, initialRotateAccountId, clearAddTokenState, clearRotateState]);

  // Focus management & Escape handling
  useEffect(() => {
    if (!isOpen) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const timer = window.setTimeout(() => {
      if (initialRotateAccountId && rotateTokenInputRef.current) {
        rotateTokenInputRef.current.focus();
      } else {
        closeBtnRef.current?.focus();
      }
    }, 0);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (confirmDeleteId) {
          setConfirmDeleteId(null);
          return;
        }
        if (rotateAccountId) {
          clearRotateState();
          return;
        }
        if (editAccountId) {
          setEditAccountId(null);
          return;
        }
        if (showAddForm) {
          setShowAddForm(false);
          clearAddTokenState();
          setAddError(null);
          return;
        }
        handleClose();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;
      event.stopPropagation();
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

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown, true);
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [
    isOpen,
    initialRotateAccountId,
    confirmDeleteId,
    rotateAccountId,
    editAccountId,
    showAddForm,
    clearAddTokenState,
    clearRotateState,
    handleClose,
  ]);

  const invalidateAccounts = async () => {
    await queryClient.invalidateQueries({ queryKey: INSTAGRAM_ACCOUNTS_QUERY_KEY });
  };

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createInstagramAccount>[0]) =>
      createInstagramAccount(payload),
    onSuccess: async (created) => {
      // Clear ephemeral token immediately on success (INV-3)
      clearAddTokenState();
      setAddIgUserId('');
      setAddHandle('');
      setAddDisplayName('');
      setAddExpiresAt('');
      setAddError(null);
      setShowAddForm(false);
      setStatusNotice(`${formatAccountHandle(created.handle)} connected and encrypted server-side.`);
      await invalidateAccounts();
    },
    onError: (err) => {
      // Retain non-secret fields AND ephemeral password input on 503 for immediate retry
      const classified = classifyErrorBanner(err, 'create');
      setAddError(classified);
    },
  });

  const patchMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof updateInstagramAccount>[1];
      kind: 'rotate' | 'edit' | 'disconnect';
    }) => updateInstagramAccount(id, payload),
    onSuccess: async (updated, vars) => {
      setRowErrors((prev) => {
        if (!(vars.id in prev)) return prev;
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      if (vars.kind === 'rotate') {
        clearRotateState();
        setStatusNotice(`Rotated token for ${formatAccountHandle(updated.handle)}.`);
      } else if (vars.kind === 'edit') {
        setEditAccountId(null);
        setStatusNotice(`Updated ${formatAccountHandle(updated.handle)}.`);
      } else {
        setConfirmDeleteId(null);
        setStatusNotice(
          `${formatAccountHandle(updated.handle)} disconnected. Stored token cleared; job history preserved.`,
        );
      }
      await invalidateAccounts();
    },
    onError: (err, vars) => {
      // Retain ephemeral token on 503 so operator can retry immediately
      setRowErrors((prev) => ({
        ...prev,
        [vars.id]: classifyErrorBanner(err, 'patch'),
      }));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteInstagramAccount(id),
    onSuccess: async (_, id) => {
      setConfirmDeleteId(null);
      setRowErrors((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setStatusNotice('Instagram account deleted.');
      await invalidateAccounts();
    },
    onError: (err, id) => {
      setConfirmDeleteId(null);
      setRowErrors((prev) => ({
        ...prev,
        [id]: classifyErrorBanner(err, 'delete'),
      }));
    },
  });

  const handleOpenAddForm = () => {
    clearRotateState();
    setEditAccountId(null);
    setConfirmDeleteId(null);
    setAddError(null);
    setStatusNotice(null);
    setShowAddForm(true);
  };

  const handleCancelAddForm = () => {
    setShowAddForm(false);
    clearAddTokenState();
    setAddError(null);
  };

  const handleSubmitAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAddError(null);
    let tokenExpiresAt: string | undefined;
    try {
      const parsed = addExpiresAt.trim() ? parseDatetimeInputToIso(addExpiresAt) : null;
      tokenExpiresAt = parsed ?? undefined;
    } catch (err) {
      setAddError({
        status: 400,
        message: err instanceof Error ? err.message : 'Invalid token expiry timestamp.',
      });
      return;
    }
    createMutation.mutate({
      igUserId: addIgUserId,
      handle: addHandle,
      displayName: addDisplayName || undefined,
      accessToken: addToken,
      tokenExpiresAt,
    });
  };

  const openRotateForAccount = (account: InstagramAccount) => {
    setShowAddForm(false);
    clearAddTokenState();
    setEditAccountId(null);
    setConfirmDeleteId(null);
    setStatusNotice(null);
    setRowErrors((prev) => {
      if (!(account.id in prev)) return prev;
      const next = { ...prev };
      delete next[account.id];
      return next;
    });
    setRotateAccountId(account.id);
    setRotateToken('');
    setRotateShowToken(false);
    setRotateExpiresAt(toIsoDatetimeInput(account.tokenExpiresAt));
    window.setTimeout(() => rotateTokenInputRef.current?.focus(), 0);
  };

  const openEditForAccount = (account: InstagramAccount) => {
    setShowAddForm(false);
    clearAddTokenState();
    clearRotateState();
    setConfirmDeleteId(null);
    setStatusNotice(null);
    setEditAccountId(account.id);
    setEditHandle(account.handle);
    setEditDisplayName(account.displayName ?? '');
    setEditExpiresAt(toIsoDatetimeInput(account.tokenExpiresAt));
  };

  const handleSubmitRotate = (event: FormEvent<HTMLFormElement>, account: InstagramAccount) => {
    event.preventDefault();
    try {
      const payload = buildRotateTokenPayload(account, rotateToken, rotateExpiresAt);
      patchMutation.mutate({ id: account.id, payload, kind: 'rotate' });
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [account.id]: {
          status: 400,
          message: err instanceof Error ? err.message : 'Invalid rotation input.',
        },
      }));
    }
  };

  const handleSubmitEdit = (event: FormEvent<HTMLFormElement>, account: InstagramAccount) => {
    event.preventDefault();
    try {
      const payload = buildPatchMetadataPayload(account, {
        handle: editHandle,
        displayName: editDisplayName,
        tokenExpiresAt: editExpiresAt,
      });
      if (Object.keys(payload).length === 0) {
        setEditAccountId(null);
        return;
      }
      patchMutation.mutate({ id: account.id, payload, kind: 'edit' });
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [account.id]: {
          status: 400,
          message: err instanceof Error ? err.message : 'Invalid account metadata.',
        },
      }));
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="publish-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="publish-modal ig-accounts-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="instagram-accounts-modal"
      >
        <div className="publish-modal-header">
          <div>
            <h2 id={titleId} className="publish-modal-title">
              Instagram Accounts
            </h2>
            <p className="publish-modal-subtitle">
              Tokens are encrypted on the server and never saved in this browser.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="publish-modal-close"
            onClick={handleClose}
            aria-label="Close Instagram accounts dialog"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="ig-accounts-body">
          <div className="ig-accounts-toolbar">
            <span className="ig-accounts-toolbar-meta">
              {isLoading
                ? 'Loading accounts…'
                : `${accounts.length} connected ${accounts.length === 1 ? 'account' : 'accounts'}`}
            </span>
            {!isLoading && accounts.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleOpenAddForm}
                data-testid="btn-add-ig-account"
              >
                <Plus size={14} aria-hidden="true" />
                Add Instagram Account
              </button>
            )}
          </div>

          {statusNotice && (
            <div className="draft-notice-box" role="status" aria-live="polite">
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>{statusNotice}</span>
            </div>
          )}

          {isError && (
            <div className="publish-error-box" role="alert">
              <WifiOff size={15} aria-hidden="true" />
              <div>
                <div>
                  {loadError || 'Could not reach insta-api /api/v1/instagram-accounts.'} Local
                  drafts and Brand Kits remain intact.
                </div>
                <div className="ig-error-actions">
                  <button type="button" className="btn btn-sm" onClick={onRetryLoad}>
                    Retry
                  </button>
                </div>
              </div>
            </div>
          )}

          {showAddForm && (
            <form
              className="ig-subform"
              onSubmit={handleSubmitAdd}
              data-testid="ig-add-account-form"
              noValidate
            >
              <span className="ig-subform-title">Connect New Instagram Account</span>
              {addError && (
                <div className="publish-error-box" role="alert" data-testid="ig-add-error">
                  <AlertTriangle size={15} aria-hidden="true" />
                  <span>{addError.message}</span>
                </div>
              )}

              <div className="form-row-2">
                <div className="publish-field">
                  <label htmlFor={addUserIdInputId} className="publish-label">
                    IG User ID <span className="publish-required">*</span>
                  </label>
                  <input
                    id={addUserIdInputId}
                    type="text"
                    className="channel-handle-input form-input-compact"
                    value={addIgUserId}
                    onChange={(e) => setAddIgUserId(e.target.value)}
                    placeholder="17841400123456789"
                    disabled={createMutation.isPending}
                    required
                  />
                </div>
                <div className="publish-field">
                  <label htmlFor={addHandleInputId} className="publish-label">
                    Handle <span className="publish-required">*</span>
                  </label>
                  <input
                    id={addHandleInputId}
                    type="text"
                    className="channel-handle-input form-input-compact"
                    value={addHandle}
                    onChange={(e) => setAddHandle(e.target.value)}
                    placeholder="@go.bites"
                    disabled={createMutation.isPending}
                    required
                  />
                </div>
              </div>

              <div className="form-row-2">
                <div className="publish-field">
                  <label htmlFor={addDisplayNameInputId} className="publish-label">
                    Display Name (optional)
                  </label>
                  <input
                    id={addDisplayNameInputId}
                    type="text"
                    className="channel-handle-input form-input-compact"
                    value={addDisplayName}
                    onChange={(e) => setAddDisplayName(e.target.value)}
                    placeholder="Go Bites Studio"
                    disabled={createMutation.isPending}
                  />
                </div>
                <div className="publish-field">
                  <label htmlFor={addExpiryInputId} className="publish-label">
                    Token Expires At ({getBrowserTimeZoneShortLabel()}, optional)
                  </label>
                  <input
                    id={addExpiryInputId}
                    type="datetime-local"
                    className="channel-handle-input form-input-compact publish-datetime-input"
                    value={addExpiresAt}
                    onChange={(e) => setAddExpiresAt(e.target.value)}
                    disabled={createMutation.isPending}
                  />
                </div>
              </div>

              <div className="publish-field">
                <label htmlFor={addTokenInputId} className="publish-label">
                  Access Token (write-only) <span className="publish-required">*</span>
                </label>
                <div className="ig-token-input-row">
                  <input
                    id={addTokenInputId}
                    type={addShowToken ? 'text' : 'password'}
                    autoComplete="new-password"
                    spellCheck={false}
                    className="channel-handle-input form-input-compact"
                    value={addToken}
                    onChange={(e) => setAddToken(e.target.value)}
                    onBlur={() => setAddShowToken(false)}
                    placeholder="Paste long-lived Meta access token"
                    disabled={createMutation.isPending}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setAddShowToken((prev) => !prev)}
                    aria-label={addShowToken ? 'Hide access token' : 'Show access token'}
                  >
                    {addShowToken ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  </button>
                </div>
                <span className="ig-token-helper">
                  Encrypted on the server. Never stored in this browser.
                </span>
              </div>

              <div className="publish-modal-footer">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleCancelAddForm}
                  disabled={createMutation.isPending}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={createMutation.isPending}
                  data-testid="btn-save-ig-account"
                >
                  {createMutation.isPending ? (
                    <>
                      <Loader2 size={14} className="auto-icon-spin" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    'Save Account'
                  )}
                </button>
              </div>
            </form>
          )}

          {isLoading ? (
            <div className="brand-kit-skeleton-stack" aria-busy="true" role="status">
              <div className="brand-kit-skeleton brand-kit-skeleton--card" />
              <div className="brand-kit-skeleton brand-kit-skeleton--card" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="ig-empty-card" data-testid="ig-accounts-empty">
              <p>
                <strong>No Instagram accounts connected yet.</strong> Connect one or more Instagram
                Business/Creator accounts to bind Brand Kits and route publishing and analytics
                independently with zero server restart.
              </p>
              {!showAddForm && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleOpenAddForm}
                  data-testid="btn-add-ig-account"
                >
                  <Plus size={14} aria-hidden="true" />
                  Add Instagram Account
                </button>
              )}
            </div>
          ) : (
            <div className="ig-account-list" role="list" aria-label="Connected Instagram accounts">
              {accounts.map((account) => {
                const tone = getHealthStatusTone(account.status);
                const badgeLabel = getHealthBadgeLabel(account);
                const rowError = rowErrors[account.id];
                const isRotating = rotateAccountId === account.id;
                const isEditing = editAccountId === account.id;
                const isConfirmingDelete = confirmDeleteId === account.id;
                const isRowMutating =
                  (patchMutation.isPending && patchMutation.variables?.id === account.id) ||
                  (deleteMutation.isPending && deleteMutation.variables === account.id);

                return (
                  <article
                    key={account.id}
                    role="listitem"
                    className="ig-account-card"
                    data-testid={`ig-account-row-${account.id}`}
                  >
                    <div className="ig-account-card-head">
                      <div className="ig-account-identity">
                        <div className="ig-account-handle-row">
                          <span className="ig-account-handle">
                            {formatAccountHandle(account.handle, account.id)}
                          </span>
                          <span className={`ig-health-badge ig-health-badge--${tone}`}>
                            <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                            {badgeLabel}
                          </span>
                        </div>
                        {account.displayName && (
                          <span className="ig-account-display-name">{account.displayName}</span>
                        )}
                        <div className="ig-account-meta-row">
                          <span>IG ID: {account.igUserId}</span>
                          <span>
                            Token: {account.tokenConfigured ? 'Configured' : 'Not configured'}
                          </span>
                          <span>
                            Expires:{' '}
                            {account.tokenExpiresAt
                              ? `${formatLocalDate(account.tokenExpiresAt)} (${getBrowserTimeZoneShortLabel()})`
                              : 'Not set'}
                          </span>
                        </div>
                      </div>

                      <div className="ig-account-actions">
                        {account.status !== 'DISCONNECTED' && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isRowMutating}
                            onClick={() => openRotateForAccount(account)}
                          >
                            <KeyRound size={12} aria-hidden="true" />
                            Rotate token
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={isRowMutating}
                          onClick={() => openEditForAccount(account)}
                        >
                          <Pencil size={12} aria-hidden="true" />
                          Edit
                        </button>
                        {account.status !== 'DISCONNECTED' ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isRowMutating}
                            onClick={() =>
                              patchMutation.mutate({
                                id: account.id,
                                payload: { disconnected: true },
                                kind: 'disconnect',
                              })
                            }
                          >
                            <Unplug size={12} aria-hidden="true" />
                            Disconnect
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={isRowMutating}
                            onClick={() => openRotateForAccount(account)}
                          >
                            <PlugZap size={12} aria-hidden="true" />
                            Reconnect
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-danger-outline"
                          disabled={isRowMutating}
                          onClick={() => {
                            setRowErrors((prev) => {
                              if (!(account.id in prev)) return prev;
                              const next = { ...prev };
                              delete next[account.id];
                              return next;
                            });
                            setConfirmDeleteId(isConfirmingDelete ? null : account.id);
                          }}
                        >
                          <Trash2 size={12} aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </div>

                    {isConfirmingDelete && (
                      <div className="draft-confirm-bar" role="alert">
                        <span>
                          Delete <strong>{formatAccountHandle(account.handle)}</strong>? No linked
                          Brand Kits or jobs may reference it.
                        </span>
                        <div className="draft-confirm-actions">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isRowMutating}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger-outline"
                            onClick={() => deleteMutation.mutate(account.id)}
                            disabled={isRowMutating}
                            data-testid="btn-confirm-delete-ig"
                          >
                            {deleteMutation.isPending ? 'Deleting…' : 'Confirm Delete'}
                          </button>
                        </div>
                      </div>
                    )}

                    {rowError && (
                      <div className="publish-error-box" role="alert">
                        <AlertTriangle size={15} aria-hidden="true" />
                        <div>
                          <div>{rowError.message}</div>
                          <div className="ig-error-actions">
                            {rowError.status === 409 && account.status !== 'DISCONNECTED' && (
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                disabled={isRowMutating}
                                onClick={() =>
                                  patchMutation.mutate({
                                    id: account.id,
                                    payload: { disconnected: true },
                                    kind: 'disconnect',
                                  })
                                }
                              >
                                Disconnect instead
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() =>
                                setRowErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[account.id];
                                  return next;
                                })
                              }
                            >
                              Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {isRotating && (
                      <form
                        className="ig-subform"
                        onSubmit={(e) => handleSubmitRotate(e, account)}
                        noValidate
                      >
                        <span className="ig-subform-title">
                          {account.status === 'DISCONNECTED'
                            ? `Reconnect ${formatAccountHandle(account.handle)}`
                            : `Rotate Token for ${formatAccountHandle(account.handle)}`}
                        </span>
                        <div className="publish-field">
                          <label className="publish-label" htmlFor={`rotate-token-${account.id}`}>
                            New Access Token (write-only){' '}
                            <span className="publish-required">*</span>
                          </label>
                          <div className="ig-token-input-row">
                            <input
                              ref={rotateTokenInputRef}
                              id={`rotate-token-${account.id}`}
                              type={rotateShowToken ? 'text' : 'password'}
                              autoComplete="new-password"
                              spellCheck={false}
                              className="channel-handle-input form-input-compact"
                              value={rotateToken}
                              onChange={(e) => setRotateToken(e.target.value)}
                              onBlur={() => setRotateShowToken(false)}
                              placeholder="Paste new long-lived Meta access token"
                              disabled={isRowMutating}
                              required
                            />
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => setRotateShowToken((prev) => !prev)}
                              aria-label={
                                rotateShowToken ? 'Hide access token' : 'Show access token'
                              }
                            >
                              {rotateShowToken ? (
                                <EyeOff size={14} aria-hidden="true" />
                              ) : (
                                <Eye size={14} aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                        <div className="publish-field">
                          <label className="publish-label" htmlFor={`rotate-exp-${account.id}`}>
                            Token Expires At ({getBrowserTimeZoneShortLabel()}, optional)
                          </label>
                          <input
                            id={`rotate-exp-${account.id}`}
                            type="datetime-local"
                            className="channel-handle-input form-input-compact publish-datetime-input"
                            value={rotateExpiresAt}
                            onChange={(e) => setRotateExpiresAt(e.target.value)}
                            disabled={isRowMutating}
                          />
                        </div>
                        <div className="publish-modal-footer">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={clearRotateState}
                            disabled={isRowMutating}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={isRowMutating}
                          >
                            {isRowMutating ? 'Saving…' : 'Save New Token'}
                          </button>
                        </div>
                      </form>
                    )}

                    {isEditing && (
                      <form
                        className="ig-subform"
                        onSubmit={(e) => handleSubmitEdit(e, account)}
                        noValidate
                      >
                        <span className="ig-subform-title">
                          Edit Metadata for {formatAccountHandle(account.handle)}
                        </span>
                        <div className="form-row-2">
                          <div className="publish-field">
                            <label className="publish-label" htmlFor={`edit-handle-${account.id}`}>
                              Handle
                            </label>
                            <input
                              id={`edit-handle-${account.id}`}
                              type="text"
                              className="channel-handle-input form-input-compact"
                              value={editHandle}
                              onChange={(e) => setEditHandle(e.target.value)}
                              disabled={isRowMutating}
                            />
                          </div>
                          <div className="publish-field">
                            <label className="publish-label" htmlFor={`edit-name-${account.id}`}>
                              Display Name (leave empty to clear)
                            </label>
                            <input
                              id={`edit-name-${account.id}`}
                              type="text"
                              className="channel-handle-input form-input-compact"
                              value={editDisplayName}
                              onChange={(e) => setEditDisplayName(e.target.value)}
                              disabled={isRowMutating}
                            />
                          </div>
                        </div>
                        <div className="publish-field">
                          <label className="publish-label" htmlFor={`edit-exp-${account.id}`}>
                            Token Expires At ({getBrowserTimeZoneShortLabel()}, leave empty to clear)
                          </label>
                          <input
                            id={`edit-exp-${account.id}`}
                            type="datetime-local"
                            className="channel-handle-input form-input-compact publish-datetime-input"
                            value={editExpiresAt}
                            onChange={(e) => setEditExpiresAt(e.target.value)}
                            disabled={isRowMutating}
                          />
                        </div>
                        <div className="publish-modal-footer">
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setEditAccountId(null)}
                            disabled={isRowMutating}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="btn btn-primary btn-sm"
                            disabled={isRowMutating}
                          >
                            {isRowMutating ? 'Saving…' : 'Save Changes'}
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="ig-boundary-footer">
            <span>
              <ShieldCheck size={12} aria-hidden="true" style={{ marginRight: 5, verticalAlign: '-2px' }} />
              Browser boundary: Only account IDs &amp; handles are held in memory — zero tokens in
              localStorage or IndexedDB.
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
