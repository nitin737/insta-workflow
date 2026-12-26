import { DEFAULT_BRAND_KIT_ID, type BrandKit } from './brandKitStore.ts';
import type { CarouselJob } from './queueHelpers.ts';

export type InstagramAccountStatus =
  | 'ACTIVE'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'DISCONNECTED';

export const INSTAGRAM_ACCOUNT_STATUSES: readonly InstagramAccountStatus[] = [
  'ACTIVE',
  'EXPIRING_SOON',
  'EXPIRED',
  'DISCONNECTED',
];

export const INSTAGRAM_ACCOUNTS_QUERY_KEY = ['instagram-accounts'] as const;

export interface InstagramAccount {
  id: string;
  tenantId: number;
  igUserId: string;
  handle: string;
  displayName: string | null;
  status: InstagramAccountStatus;
  tokenExpiresAt: string | null;
  tokenUpdatedAt: string | null;
  tokenConfigured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInstagramAccountPayload {
  igUserId: string;
  handle: string;
  displayName?: string;
  accessToken: string;
  tokenExpiresAt?: string;
}

export interface PatchInstagramAccountPayload {
  handle?: string;
  displayName?: string | null;
  accessToken?: string;
  tokenExpiresAt?: string | null;
  disconnected?: boolean;
}

export interface AccountMetadataDraft {
  handle: string;
  displayName: string;
  tokenExpiresAt: string;
}

const MS_PER_DAY = 86_400_000;

export const isKnownInstagramAccountStatus = (
  value: unknown,
): value is InstagramAccountStatus =>
  typeof value === 'string' &&
  (INSTAGRAM_ACCOUNT_STATUSES as readonly string[]).includes(value);

export const normalizeInstagramHandle = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
};

export const formatAccountHandle = (handle: string | null | undefined, id?: string): string => {
  const cleaned = typeof handle === 'string' ? handle.trim() : '';
  if (cleaned) return cleaned.startsWith('@') ? cleaned : `@${cleaned}`;
  if (id) return `Account ${id.slice(0, 8)}`;
  return 'Instagram account';
};

export const formatExpiryCountdown = (
  tokenExpiresAt: string | null | undefined,
  nowMs: number = Date.now(),
): string | null => {
  if (!tokenExpiresAt || !tokenExpiresAt.trim()) return null;
  const expiresMs = Date.parse(tokenExpiresAt);
  if (!Number.isFinite(expiresMs)) return null;
  const diffMs = expiresMs - nowMs;
  if (diffMs < 0) return 'Expired';
  const days = Math.ceil(diffMs / MS_PER_DAY);
  if (diffMs < MS_PER_DAY) return '< 24h left';
  return `${days}d left`;
};

export const getHealthBadgeLabel = (
  account: Pick<InstagramAccount, 'status' | 'tokenExpiresAt'>,
  nowMs: number = Date.now(),
): string => {
  switch (account.status) {
    case 'ACTIVE':
      return 'ACTIVE';
    case 'EXPIRING_SOON': {
      const countdown = formatExpiryCountdown(account.tokenExpiresAt, nowMs);
      if (countdown === '< 24h left') return 'EXPIRING SOON · < 24h';
      if (countdown && countdown.endsWith('d left')) {
        return `EXPIRING SOON · ${countdown.replace(' left', '')}`;
      }
      return 'EXPIRING SOON';
    }
    case 'EXPIRED':
      return 'EXPIRED';
    case 'DISCONNECTED':
    default:
      return 'DISCONNECTED';
  }
};

export const getHealthStatusTone = (
  status: InstagramAccountStatus | null | undefined,
): 'success' | 'warning' | 'danger' | 'neutral' => {
  switch (status) {
    case 'ACTIVE':
      return 'success';
    case 'EXPIRING_SOON':
      return 'warning';
    case 'EXPIRED':
      return 'danger';
    case 'DISCONNECTED':
    default:
      return 'neutral';
  }
};

export const computeWorstAccountStatus = (
  accounts: readonly Pick<InstagramAccount, 'status'>[],
): InstagramAccountStatus | null => {
  if (accounts.length === 0) return null;
  if (accounts.some((acc) => acc.status === 'EXPIRED')) return 'EXPIRED';
  if (accounts.some((acc) => acc.status === 'EXPIRING_SOON')) return 'EXPIRING_SOON';
  if (accounts.some((acc) => acc.status === 'ACTIVE')) return 'ACTIVE';
  return 'DISCONNECTED';
};

export const splitAlertAccounts = <T extends Pick<InstagramAccount, 'status'>>(
  accounts: readonly T[],
): { expired: T[]; expiringSoon: T[] } => {
  const expired: T[] = [];
  const expiringSoon: T[] = [];
  for (const account of accounts) {
    if (account.status === 'EXPIRED') expired.push(account);
    else if (account.status === 'EXPIRING_SOON') expiringSoon.push(account);
  }
  return { expired, expiringSoon };
};

export const toIsoDatetimeInput = (iso: string | null | undefined): string => {
  if (!iso || !iso.trim()) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toISOString().slice(0, 16);
};

const NAIVE_DATETIME_LOCAL_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/;

export const parseDatetimeInputToIso = (raw: string): string | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = NAIVE_DATETIME_LOCAL_RE.test(trimmed) ? `${trimmed}Z` : trimmed;
  const parsed = Date.parse(candidate);
  if (!Number.isFinite(parsed)) {
    throw new Error('Token expiry must be a valid ISO date/time.');
  }
  return new Date(parsed).toISOString();
};

const normalizeOptionalText = (raw: string | null | undefined): string | null => {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const sameInstant = (a: string | null | undefined, b: string | null | undefined): boolean => {
  if (!a && !b) return true;
  if (!a || !b) return false;
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (Number.isFinite(msA) && Number.isFinite(msB)) {
    return msA === msB;
  }
  return a === b;
};

/**
 * Builds a minimal PATCH payload honoring JsonNode omitted-vs-null semantics:
 * - Omitted keys stay unchanged on the server.
 * - Explicit `null` is sent only when clearing `displayName` or `tokenExpiresAt`.
 * - Never sends `disconnected: true` alongside `accessToken`.
 */
export const buildPatchMetadataPayload = (
  original: Pick<InstagramAccount, 'handle' | 'displayName' | 'tokenExpiresAt'>,
  draft: AccountMetadataDraft,
): PatchInstagramAccountPayload => {
  const payload: PatchInstagramAccountPayload = {};

  const nextHandle = draft.handle.trim();
  if (nextHandle && nextHandle !== original.handle) {
    payload.handle = nextHandle;
  }

  const nextDisplayName = normalizeOptionalText(draft.displayName);
  const origDisplayName = normalizeOptionalText(original.displayName);
  if (nextDisplayName !== origDisplayName) {
    payload.displayName = nextDisplayName;
  }

  const trimmedExpiry = draft.tokenExpiresAt.trim();
  const originalExpiryInput = toIsoDatetimeInput(original.tokenExpiresAt);
  if (trimmedExpiry !== originalExpiryInput) {
    const nextExpiry = trimmedExpiry ? parseDatetimeInputToIso(trimmedExpiry) : null;
    const origExpiry = normalizeOptionalText(original.tokenExpiresAt);
    if (!sameInstant(nextExpiry, origExpiry)) {
      payload.tokenExpiresAt = nextExpiry;
    }
  }

  return payload;
};

export const buildRotateTokenPayload = (
  original: Pick<InstagramAccount, 'tokenExpiresAt'>,
  accessToken: string,
  tokenExpiresAtInput: string,
): PatchInstagramAccountPayload => {
  const trimmedToken = accessToken.trim();
  if (!trimmedToken) {
    throw new Error('Access token is required to rotate credentials.');
  }

  const payload: PatchInstagramAccountPayload = {
    accessToken: trimmedToken,
  };

  const trimmedExpiry = tokenExpiresAtInput.trim();
  const originalExpiryInput = toIsoDatetimeInput(original.tokenExpiresAt);
  if (trimmedExpiry !== originalExpiryInput) {
    if (trimmedExpiry) {
      const nextExpiry = parseDatetimeInputToIso(trimmedExpiry);
      if (!sameInstant(nextExpiry, original.tokenExpiresAt)) {
        payload.tokenExpiresAt = nextExpiry;
      }
    } else if (original.tokenExpiresAt) {
      // Clearing expiry explicitly only when the operator cleared the input
      payload.tokenExpiresAt = null;
    }
  }

  return payload;
};

export interface JobAccountBadge {
  kind: 'linked' | 'unlinked-kit' | 'legacy';
  label: string;
  shortLabel: string;
  status: InstagramAccountStatus | null;
  tooltip: string;
}

export const matchesLegacyGlobalFilter = (
  job: Pick<CarouselJob, 'instagramAccountId' | 'brandKitId'>,
): boolean => !job.instagramAccountId && !job.brandKitId;

export const classifyJobAccountLabel = (
  job: Pick<CarouselJob, 'instagramAccountId' | 'brandKitId'>,
  accountsById: ReadonlyMap<string, InstagramAccount>,
): JobAccountBadge => {
  if (job.instagramAccountId) {
    const matched = accountsById.get(job.instagramAccountId);
    const label = matched
      ? formatAccountHandle(matched.handle, matched.id)
      : `Account ${job.instagramAccountId.slice(0, 8)}`;
    return {
      kind: 'linked',
      label,
      shortLabel: label,
      status: matched?.status ?? null,
      tooltip: matched
        ? `${label} (${matched.status})`
        : `Account ID ${job.instagramAccountId}`,
    };
  }

  if (job.brandKitId) {
    return {
      kind: 'unlinked-kit',
      label: 'Unlinked kit',
      shortLabel: 'Unlinked',
      status: null,
      tooltip: 'Brand Kit has no Instagram account — publish fails closed with PUBLISH_FAILED',
    };
  }

  return {
    kind: 'legacy',
    label: 'Legacy global',
    shortLabel: 'Legacy',
    status: null,
    tooltip: 'Uses global INSTAGRAM_USER_ID / INSTAGRAM_ACCESS_TOKEN',
  };
};

export interface ResolvedPublishRoute {
  brandKitIdToSend: string | undefined;
  instagramAccountIdToSend: string | undefined;
  mediaFormat: 'CAROUSEL';
  isBuiltInKit: boolean;
  isLockedByBrandKit: boolean;
  resolvedAccount: InstagramAccount | null;
  displayLabel: string;
  warning: string | null;
  isUnlinkedCustomKit: boolean;
}

export const resolvePublishRoute = (params: {
  brandKit: Pick<BrandKit, 'id' | 'name' | 'instagramAccountId'> | null | undefined;
  explicitAccountId?: string | null;
  accounts: readonly InstagramAccount[];
}): ResolvedPublishRoute => {
  const { brandKit, explicitAccountId, accounts } = params;
  const isBuiltInKit = !brandKit || brandKit.id === DEFAULT_BRAND_KIT_ID;
  const brandKitIdToSend = isBuiltInKit ? undefined : brandKit.id;
  const kitAccountId = !isBuiltInKit && brandKit?.instagramAccountId ? brandKit.instagramAccountId : null;
  const isLockedByBrandKit = Boolean(kitAccountId);

  const effectiveAccountId = kitAccountId ?? (explicitAccountId?.trim() || null);
  const resolvedAccount = effectiveAccountId
    ? accounts.find((acc) => acc.id === effectiveAccountId) ?? null
    : null;

  let warning: string | null = null;
  let isUnlinkedCustomKit = false;

  if (effectiveAccountId) {
    if (resolvedAccount?.status === 'EXPIRED') {
      warning = `${formatAccountHandle(resolvedAccount.handle)} token has expired. Job will save, but publishing fails with PUBLISH_FAILED until you rotate its token.`;
    } else if (resolvedAccount?.status === 'DISCONNECTED') {
      warning = `${formatAccountHandle(resolvedAccount.handle)} is disconnected. Job will save, but publishing fails with PUBLISH_FAILED until you reconnect it.`;
    } else if (!resolvedAccount) {
      warning = `Linked account (${effectiveAccountId.slice(0, 8)}…) is unavailable in the loaded registry. Verify connection before publishing.`;
    }
  } else if (!isBuiltInKit) {
    isUnlinkedCustomKit = true;
    warning =
      'Unlinked kit — select an account or link this kit first; publishing without an account fails closed with PUBLISH_FAILED.';
  }

  const displayLabel = resolvedAccount
    ? formatAccountHandle(resolvedAccount.handle, resolvedAccount.id)
    : effectiveAccountId
      ? `Account ${effectiveAccountId.slice(0, 8)}`
      : isBuiltInKit
        ? 'Legacy global env account'
        : 'Unlinked kit (no account)';

  return {
    brandKitIdToSend,
    instagramAccountIdToSend: effectiveAccountId ?? undefined,
    mediaFormat: 'CAROUSEL',
    isBuiltInKit,
    isLockedByBrandKit,
    resolvedAccount,
    displayLabel,
    warning,
    isUnlinkedCustomKit,
  };
};

export const isForbiddenCredentialKey = (key: string): boolean => {
  const normalized = key.toLowerCase();
  return (
    normalized === 'accesstoken' ||
    normalized === 'access_token' ||
    normalized === 'encryptedaccesstoken' ||
    normalized === 'encrypted_access_token' ||
    normalized === 'appsecret' ||
    normalized === 'app_secret' ||
    normalized === 'encryptionkey' ||
    normalized === 'encryption_key' ||
    normalized === 'tokenhint' ||
    normalized === 'token_hint'
  );
};

export const containsForbiddenCredentialKeys = (value: unknown): boolean => {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some((item) => containsForbiddenCredentialKeys(item));
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (isForbiddenCredentialKey(k)) return true;
    if (v && typeof v === 'object' && containsForbiddenCredentialKeys(v)) return true;
  }
  return false;
};
