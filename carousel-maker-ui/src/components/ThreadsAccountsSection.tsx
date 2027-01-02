import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Badge, Button, Skeleton, Stack, TextInput } from '@mantine/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  PlugZap,
  Plus,
  Trash2,
  Unplug,
  WifiOff,
} from 'lucide-react';
import { InstaApiError } from '../services/instaApi';
import {
  THREADS_ACCOUNTS_QUERY_KEY,
  createThreadsAccount,
  deleteThreadsAccount,
  fetchThreadsAccounts,
  fetchThreadsPublishingLimit,
  updateThreadsAccount,
  type ThreadsAccount,
} from '../services/threadsApi';
import {
  formatLocalDate,
  getBrowserTimeZoneShortLabel,
} from '../utils/dateTime';
import {
  buildPatchMetadataPayload,
  buildRotateTokenPayload,
  formatAccountHandle,
  getHealthStatusTone,
  parseDatetimeInputToIso,
  toIsoDatetimeInput,
} from '../utils/instagramAccountHelpers';

const classifyThreadsError = (err: unknown, context: 'create' | 'patch' | 'delete') => {
  if (err instanceof InstaApiError) {
    if (err.status === 503) {
      return 'Token encryption is not configured on insta-api (HTTP 503). Set THREADS_TOKEN_ENCRYPTION_KEY (Base64 32-byte key) and retry.';
    }
    if (err.status === 409 && context === 'create') {
      return err.message || 'A Threads account with this Threads User ID already exists.';
    }
    if (err.status === 409 && context === 'delete') {
      return 'Cannot delete this Threads account while referenced by a Brand Kit, job, or Auto-Queue schedule. Disconnect it instead.';
    }
    return err.message;
  }
  return err instanceof Error ? err.message : 'Unexpected Threads account error.';
};

function ThreadsQuotaBadge({ accountId, enabled }: { accountId: string; enabled: boolean }) {
  const quotaQuery = useQuery({
    queryKey: ['threads-publishing-limit', accountId],
    queryFn: () => fetchThreadsPublishingLimit(accountId),
    enabled,
    staleTime: 60_000,
    retry: false,
  });

  if (!enabled) {
    return null;
  }
  if (quotaQuery.isLoading) {
    return (
      <Badge size="xs" variant="light" color="gray" data-testid={`threads-quota-${accountId}`}>
        Quota…
      </Badge>
    );
  }
  if (quotaQuery.isError || !quotaQuery.data) {
    return (
      <Badge size="xs" variant="light" color="gray" data-testid={`threads-quota-${accountId}`}>
        Quota unavailable
      </Badge>
    );
  }
  const { quotaUsage, quotaTotal, durationSeconds } = quotaQuery.data;
  const remaining = Math.max(quotaTotal - quotaUsage, 0);
  const windowHours = Math.max(1, Math.round(durationSeconds / 3600));
  const warnThreshold = Math.min(25, Math.ceil(quotaTotal * 0.1));
  const color = remaining === 0 ? 'red' : remaining <= warnThreshold ? 'yellow' : 'teal';
  return (
    <Badge
      size="xs"
      variant="light"
      color={color}
      data-testid={`threads-quota-${accountId}`}
      title={`${quotaUsage} used of ${quotaTotal} in ${windowHours}h`}
    >
      {remaining}/{quotaTotal} left ({windowHours}h)
    </Badge>
  );
}

export interface ThreadsAccountsSectionProps {
  isOpen: boolean;
}

export default function ThreadsAccountsSection({ isOpen }: ThreadsAccountsSectionProps) {
  const queryClient = useQueryClient();
  const addUserIdInputId = useId();
  const addHandleInputId = useId();
  const addDisplayNameInputId = useId();
  const addTokenInputId = useId();
  const addExpiryInputId = useId();

  const accountsQuery = useQuery({
    queryKey: THREADS_ACCOUNTS_QUERY_KEY,
    queryFn: () => fetchThreadsAccounts(),
    enabled: isOpen,
  });

  const accounts = accountsQuery.data ?? [];

  // Strictly ephemeral token state — cleared on close, unmount, and success (INV-3)
  const [showAddForm, setShowAddForm] = useState(false);
  const [addUserId, setAddUserId] = useState('');
  const [addHandle, setAddHandle] = useState('');
  const [addDisplayName, setAddDisplayName] = useState('');
  const [addToken, setAddToken] = useState('');
  const [addShowToken, setAddShowToken] = useState(false);
  const [addExpiresAt, setAddExpiresAt] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [rotateAccountId, setRotateAccountId] = useState<string | null>(null);
  const [rotateToken, setRotateToken] = useState('');
  const [rotateShowToken, setRotateShowToken] = useState(false);
  const [rotateExpiresAt, setRotateExpiresAt] = useState('');

  const [editAccountId, setEditAccountId] = useState<string | null>(null);
  const [editHandle, setEditHandle] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const clearAddToken = useCallback(() => {
    setAddToken('');
    setAddShowToken(false);
  }, []);

  const clearRotate = useCallback(() => {
    setRotateAccountId(null);
    setRotateToken('');
    setRotateShowToken(false);
    setRotateExpiresAt('');
  }, []);

  useEffect(() => {
    return () => {
      setAddToken('');
      setRotateToken('');
      setAddShowToken(false);
      setRotateShowToken(false);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setShowAddForm(false);
      clearAddToken();
      clearRotate();
      setEditAccountId(null);
      setConfirmDeleteId(null);
      setAddError(null);
      setRowErrors({});
    }
  }, [isOpen, clearAddToken, clearRotate]);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: THREADS_ACCOUNTS_QUERY_KEY });

  const createMutation = useMutation({
    mutationFn: (payload: Parameters<typeof createThreadsAccount>[0]) =>
      createThreadsAccount(payload),
    onSuccess: async (created) => {
      clearAddToken();
      setAddUserId('');
      setAddHandle('');
      setAddDisplayName('');
      setAddExpiresAt('');
      setAddError(null);
      setShowAddForm(false);
      setStatusNotice(`${formatAccountHandle(created.handle)} connected and encrypted server-side.`);
      await invalidate();
    },
    onError: (err) => setAddError(classifyThreadsError(err, 'create')),
  });

  const patchMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof updateThreadsAccount>[1];
      kind: 'rotate' | 'edit' | 'disconnect';
    }) => updateThreadsAccount(id, payload),
    onSuccess: async (updated, vars) => {
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      if (vars.kind === 'rotate') {
        clearRotate();
        setStatusNotice(`Rotated Threads token for ${formatAccountHandle(updated.handle)}.`);
      } else if (vars.kind === 'edit') {
        setEditAccountId(null);
        setStatusNotice(`Updated ${formatAccountHandle(updated.handle)}.`);
      } else {
        setStatusNotice(`${formatAccountHandle(updated.handle)} disconnected.`);
      }
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['threads-publishing-limit', vars.id] });
    },
    onError: (err, vars) => {
      setRowErrors((prev) => ({
        ...prev,
        [vars.id]: classifyThreadsError(err, 'patch'),
      }));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteThreadsAccount(id),
    onSuccess: async (_, id) => {
      setConfirmDeleteId(null);
      setRowErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setStatusNotice('Threads account deleted.');
      await invalidate();
      await queryClient.invalidateQueries({ queryKey: ['threads-publishing-limit', id] });
    },
    onError: (err, id) => {
      setConfirmDeleteId(null);
      setRowErrors((prev) => ({
        ...prev,
        [id]: classifyThreadsError(err, 'delete'),
      }));
    },
  });

  const handleSubmitAdd = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddError(null);
    let tokenExpiresAt: string | undefined;
    try {
      const parsed = addExpiresAt.trim() ? parseDatetimeInputToIso(addExpiresAt) : null;
      tokenExpiresAt = parsed ?? undefined;
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Invalid token expiry timestamp.');
      return;
    }
    createMutation.mutate({
      threadsUserId: addUserId,
      handle: addHandle,
      displayName: addDisplayName || undefined,
      accessToken: addToken,
      tokenExpiresAt,
    });
  };

  const handleSubmitRotate = (e: FormEvent<HTMLFormElement>, account: ThreadsAccount) => {
    e.preventDefault();
    try {
      const payload = buildRotateTokenPayload(account, rotateToken, rotateExpiresAt);
      patchMutation.mutate({
        id: account.id,
        payload: { ...payload, disconnected: false },
        kind: 'rotate',
      });
    } catch (err) {
      setRowErrors((prev) => ({
        ...prev,
        [account.id]: err instanceof Error ? err.message : 'Invalid rotation input.',
      }));
    }
  };

  const handleSubmitEdit = (e: FormEvent<HTMLFormElement>, account: ThreadsAccount) => {
    e.preventDefault();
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
        [account.id]: err instanceof Error ? err.message : 'Invalid account metadata.',
      }));
    }
  };

  return (
    <div className="ig-accounts-body" data-testid="threads-accounts-section">
      <div className="ig-accounts-toolbar">
        <span className="ig-accounts-toolbar-meta">
          {accountsQuery.isLoading
            ? 'Loading Threads accounts…'
            : `${accounts.length} connected Threads ${accounts.length === 1 ? 'account' : 'accounts'}`}
        </span>
        {!accountsQuery.isLoading && accounts.length > 0 && (
          <Button
            size="xs"
            variant="filled"
            onClick={() => {
              clearRotate();
              setEditAccountId(null);
              setAddError(null);
              setStatusNotice(null);
              setShowAddForm(true);
            }}
            data-testid="btn-add-threads-account"
            leftSection={<Plus size={14} aria-hidden="true" />}
          >
            Add Threads Account
          </Button>
        )}
      </div>

      {statusNotice && (
        <div className="draft-notice-box" role="status" aria-live="polite">
          <CheckCircle2 size={14} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {accountsQuery.isError && (
        <div className="publish-error-box" role="alert">
          <WifiOff size={15} aria-hidden="true" />
          <div>
            <div>Could not reach insta-api /api/v1/threads-accounts.</div>
            <div className="ig-error-actions">
              <Button size="xs" variant="default" onClick={() => void accountsQuery.refetch()}>
                Retry
              </Button>
            </div>
          </div>
        </div>
      )}

      {showAddForm && (
        <form
          className="ig-subform"
          onSubmit={handleSubmitAdd}
          data-testid="threads-add-account-form"
          noValidate
        >
          <span className="ig-subform-title">Connect New Threads Account</span>
          {addError && (
            <div className="publish-error-box" role="alert" data-testid="threads-add-error">
              <AlertTriangle size={15} aria-hidden="true" />
              <span>{addError}</span>
            </div>
          )}

          <div className="form-row-2">
            <TextInput
              id={addUserIdInputId}
              label="Threads User ID"
              required
              size="xs"
              value={addUserId}
              onChange={(e) => setAddUserId(e.target.value)}
              placeholder="25123456789012345"
              disabled={createMutation.isPending}
            />
            <TextInput
              id={addHandleInputId}
              label="Handle"
              required
              size="xs"
              value={addHandle}
              onChange={(e) => setAddHandle(e.target.value)}
              placeholder="@go.bites"
              disabled={createMutation.isPending}
            />
          </div>

          <div className="form-row-2">
            <TextInput
              id={addDisplayNameInputId}
              label="Display Name (optional)"
              size="xs"
              value={addDisplayName}
              onChange={(e) => setAddDisplayName(e.target.value)}
              placeholder="Go Bites Threads"
              disabled={createMutation.isPending}
            />
            <TextInput
              id={addExpiryInputId}
              type="datetime-local"
              label={`Token Expires At (${getBrowserTimeZoneShortLabel()}, optional)`}
              size="xs"
              value={addExpiresAt}
              onChange={(e) => setAddExpiresAt(e.target.value)}
              disabled={createMutation.isPending}
            />
          </div>

          <div className="publish-field">
            <label htmlFor={addTokenInputId} className="publish-label">
              Threads Access Token (write-only) <span className="publish-required">*</span>
            </label>
            <div className="ig-token-input-row">
              <TextInput
                id={addTokenInputId}
                type={addShowToken ? 'text' : 'password'}
                autoComplete="new-password"
                spellCheck={false}
                size="xs"
                style={{ flex: 1 }}
                value={addToken}
                onChange={(e) => setAddToken(e.target.value)}
                onBlur={() => setAddShowToken(false)}
                placeholder="Paste Meta Threads access token"
                disabled={createMutation.isPending}
                required
              />
              <Button
                size="xs"
                variant="default"
                onClick={() => setAddShowToken((prev) => !prev)}
                aria-label={addShowToken ? 'Hide access token' : 'Show access token'}
              >
                {addShowToken ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
              </Button>
            </div>
            <span className="ig-token-helper">
              Encrypted server-side with THREADS_TOKEN_ENCRYPTION_KEY. Never stored in this browser.
            </span>
          </div>

          <div className="publish-modal-footer">
            <Button
              size="xs"
              variant="default"
              onClick={() => {
                setShowAddForm(false);
                clearAddToken();
                setAddError(null);
              }}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="xs"
              variant="filled"
              disabled={createMutation.isPending}
              loading={createMutation.isPending}
              data-testid="btn-save-threads-account"
            >
              {createMutation.isPending ? 'Saving…' : 'Save Threads Account'}
            </Button>
          </div>
        </form>
      )}

      {accountsQuery.isLoading ? (
        <Stack gap="xs" aria-busy="true" role="status">
          <Skeleton height={68} radius="sm" />
        </Stack>
      ) : accounts.length === 0 ? (
        <div className="ig-empty-card" data-testid="threads-accounts-empty">
          <p>
            <strong>No Threads accounts connected yet.</strong> Add a Threads account to
            cross-post Instagram media and run the standalone text Auto-Queue.
          </p>
          {!showAddForm && (
            <Button
              size="xs"
              variant="filled"
              onClick={() => {
                setAddError(null);
                setShowAddForm(true);
              }}
              data-testid="btn-add-threads-account"
              leftSection={<Plus size={14} aria-hidden="true" />}
            >
              Add Threads Account
            </Button>
          )}
        </div>
      ) : (
        <div className="ig-account-list" role="list" aria-label="Connected Threads accounts">
          {accounts.map((account) => {
            const tone = getHealthStatusTone(account.status);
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
                data-testid={`threads-account-row-${account.id}`}
              >
                <div className="ig-account-card-head">
                  <div className="ig-account-identity">
                    <div className="ig-account-handle-row">
                      <span className="ig-account-handle">
                        {formatAccountHandle(account.handle, account.id)}
                      </span>
                      <span className={`ig-health-badge ig-health-badge--${tone}`}>
                        <span className={`ig-status-dot ig-status-dot--sm ig-status-dot--${tone}`} />
                        {account.status.replace('_', ' ')}
                      </span>
                      <ThreadsQuotaBadge
                        accountId={account.id}
                        enabled={
                          isOpen &&
                          account.status !== 'DISCONNECTED' &&
                          account.status !== 'EXPIRED'
                        }
                      />
                    </div>
                    {account.displayName && (
                      <span className="ig-account-display-name">{account.displayName}</span>
                    )}
                    <div className="ig-account-meta-row">
                      <span>Threads ID: {account.threadsUserId}</span>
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
                      <Button
                        size="xs"
                        variant="default"
                        disabled={isRowMutating}
                        onClick={() => {
                          setShowAddForm(false);
                          setEditAccountId(null);
                          setConfirmDeleteId(null);
                          setRotateAccountId(account.id);
                          setRotateToken('');
                          setRotateExpiresAt(toIsoDatetimeInput(account.tokenExpiresAt));
                        }}
                        leftSection={<KeyRound size={12} aria-hidden="true" />}
                      >
                        Rotate token
                      </Button>
                    )}
                    <Button
                      size="xs"
                      variant="default"
                      disabled={isRowMutating}
                      onClick={() => {
                        setShowAddForm(false);
                        clearRotate();
                        setConfirmDeleteId(null);
                        setEditAccountId(account.id);
                        setEditHandle(account.handle);
                        setEditDisplayName(account.displayName ?? '');
                        setEditExpiresAt(toIsoDatetimeInput(account.tokenExpiresAt));
                      }}
                      leftSection={<Pencil size={12} aria-hidden="true" />}
                    >
                      Edit
                    </Button>
                    {account.status !== 'DISCONNECTED' ? (
                      <Button
                        size="xs"
                        variant="default"
                        disabled={isRowMutating}
                        leftSection={<Unplug size={12} aria-hidden="true" />}
                        onClick={() =>
                          patchMutation.mutate({
                            id: account.id,
                            payload: { disconnected: true },
                            kind: 'disconnect',
                          })
                        }
                      >
                        Disconnect
                      </Button>
                    ) : (
                      <Button
                        size="xs"
                        variant="default"
                        disabled={isRowMutating}
                        onClick={() => {
                          setRotateAccountId(account.id);
                          setRotateToken('');
                          setRotateExpiresAt('');
                        }}
                        leftSection={<PlugZap size={12} aria-hidden="true" />}
                      >
                        Reconnect
                      </Button>
                    )}
                    <Button
                      size="xs"
                      variant="outline"
                      color="red"
                      disabled={isRowMutating}
                      leftSection={<Trash2 size={12} aria-hidden="true" />}
                      onClick={() =>
                        setConfirmDeleteId(isConfirmingDelete ? null : account.id)
                      }
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {isConfirmingDelete && (
                  <div className="draft-confirm-bar" role="alert">
                    <span>
                      Delete <strong>{formatAccountHandle(account.handle)}</strong>? No linked Brand
                      Kits, jobs, or schedules may reference it.
                    </span>
                    <div className="draft-confirm-actions">
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="xs"
                        variant="outline"
                        color="red"
                        onClick={() => deleteMutation.mutate(account.id)}
                      >
                        Confirm Delete
                      </Button>
                    </div>
                  </div>
                )}

                {rowError && (
                  <div className="publish-error-box" role="alert">
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span>{rowError}</span>
                  </div>
                )}

                {isRotating && (
                  <form
                    className="ig-subform"
                    onSubmit={(e) => handleSubmitRotate(e, account)}
                    noValidate
                  >
                    <span className="ig-subform-title">Rotate Threads Token</span>
                    <div className="ig-token-input-row">
                      <TextInput
                        type={rotateShowToken ? 'text' : 'password'}
                        autoComplete="new-password"
                        size="xs"
                        style={{ flex: 1 }}
                        value={rotateToken}
                        onChange={(e) => setRotateToken(e.target.value)}
                        onBlur={() => setRotateShowToken(false)}
                        placeholder="Paste new Threads access token"
                        required
                      />
                      <Button
                        size="xs"
                        variant="default"
                        onClick={() => setRotateShowToken((p) => !p)}
                        aria-label={rotateShowToken ? 'Hide token' : 'Show token'}
                      >
                        {rotateShowToken ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                      </Button>
                    </div>
                    <TextInput
                      type="datetime-local"
                      label={`New Expiry (${getBrowserTimeZoneShortLabel()}, optional)`}
                      size="xs"
                      value={rotateExpiresAt}
                      onChange={(e) => setRotateExpiresAt(e.target.value)}
                    />
                    <div className="publish-modal-footer">
                      <Button size="xs" variant="default" onClick={clearRotate}>
                        Cancel
                      </Button>
                      <Button type="submit" size="xs" loading={isRowMutating}>
                        Save Token
                      </Button>
                    </div>
                  </form>
                )}

                {isEditing && (
                  <form
                    className="ig-subform"
                    onSubmit={(e) => handleSubmitEdit(e, account)}
                    noValidate
                  >
                    <span className="ig-subform-title">Edit Threads Account</span>
                    <div className="form-row-2">
                      <TextInput
                        label="Handle"
                        size="xs"
                        value={editHandle}
                        onChange={(e) => setEditHandle(e.target.value)}
                      />
                      <TextInput
                        label="Display Name"
                        size="xs"
                        value={editDisplayName}
                        onChange={(e) => setEditDisplayName(e.target.value)}
                      />
                    </div>
                    <TextInput
                      type="datetime-local"
                      label={`Token Expires At (${getBrowserTimeZoneShortLabel()})`}
                      size="xs"
                      value={editExpiresAt}
                      onChange={(e) => setEditExpiresAt(e.target.value)}
                    />
                    <div className="publish-modal-footer">
                      <Button size="xs" variant="default" onClick={() => setEditAccountId(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" size="xs" loading={isRowMutating}>
                        Save Changes
                      </Button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
