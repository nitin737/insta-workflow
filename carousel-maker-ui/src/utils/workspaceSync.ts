import { getInstaApiBaseUrl, InstaApiError } from '../services/instaApi.ts';
import {
  getDefaultBrandKitRepository,
  type BrandKit,
  type BrandKitRepository,
} from './brandKitStore.ts';
import {
  getDefaultDraftRepository,
  type CarouselDraft,
  type DraftRepository,
} from './draftStore.ts';

export const DEFAULT_SYNC_TIMEOUT_MS = 10_000;

export interface WorkspaceSyncOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface WorkspaceSyncResult {
  status: 'synced' | 'offline';
  pulled: number;
  pushed: number;
  error?: string;
}

const getFetchImpl = (override?: typeof fetch): typeof fetch => override ?? fetch;

const parseTimestampMs = (iso: string | undefined): number => {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
};

const readErrorEnvelope = async (response: Response): Promise<string> => {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (body && typeof body.error === 'string' && body.error.trim().length > 0) {
      return body.error.trim();
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `Request failed with HTTP ${response.status}.`;
};

const fetchWithTimeout = async (
  url: string,
  init: RequestInit,
  options: WorkspaceSyncOptions,
): Promise<Response> => {
  const fetchFn = getFetchImpl(options.fetchImpl);
  const timeoutMs = options.timeoutMs ?? DEFAULT_SYNC_TIMEOUT_MS;
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  options.signal?.addEventListener('abort', forwardAbort, { once: true });

  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (timedOut) {
      throw new InstaApiError(`Sync request timed out after ${timeoutMs}ms.`, 'TIMEOUT');
    }
    throw new InstaApiError(
      err instanceof Error ? err.message : 'Network error reaching insta-api.',
      'NETWORK',
    );
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', forwardAbort);
  }
};

export const fetchRemoteDrafts = async (
  options: WorkspaceSyncOptions = {},
): Promise<CarouselDraft[]> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(`${baseUrl}/api/v1/drafts`, { method: 'GET' }, options);
  if (!response.ok) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new InstaApiError('Expected drafts array from /api/v1/drafts.', 'INVALID_RESPONSE');
  }
  return payload as CarouselDraft[];
};

export const upsertRemoteDraft = async (
  draft: CarouselDraft,
  options: WorkspaceSyncOptions = {},
): Promise<CarouselDraft> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(
    `${baseUrl}/api/v1/drafts/${encodeURIComponent(draft.id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    },
    options,
  );
  if (!response.ok) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
  return (await response.json()) as CarouselDraft;
};

export const deleteRemoteDraft = async (
  id: string,
  options: WorkspaceSyncOptions = {},
): Promise<void> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(
    `${baseUrl}/api/v1/drafts/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    options,
  );
  if (!response.ok && response.status !== 404) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
};

export const fetchRemoteBrandKits = async (
  options: WorkspaceSyncOptions = {},
): Promise<BrandKit[]> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(
    `${baseUrl}/api/v1/brand-kits`,
    { method: 'GET' },
    options,
  );
  if (!response.ok) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) {
    throw new InstaApiError(
      'Expected brand kits array from /api/v1/brand-kits.',
      'INVALID_RESPONSE',
    );
  }
  return payload as BrandKit[];
};

export const upsertRemoteBrandKit = async (
  kit: BrandKit,
  options: WorkspaceSyncOptions = {},
): Promise<BrandKit> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(
    `${baseUrl}/api/v1/brand-kits/${encodeURIComponent(kit.id)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(kit),
    },
    options,
  );
  if (!response.ok) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
  return (await response.json()) as BrandKit;
};

export const deleteRemoteBrandKit = async (
  id: string,
  options: WorkspaceSyncOptions = {},
): Promise<void> => {
  const baseUrl = getInstaApiBaseUrl(options.baseUrl);
  const response = await fetchWithTimeout(
    `${baseUrl}/api/v1/brand-kits/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    options,
  );
  if (!response.ok && response.status !== 404) {
    throw new InstaApiError(await readErrorEnvelope(response), 'HTTP', response.status);
  }
};

export interface SyncStorageAdapter<T extends { id: string; updatedAt: string }> {
  listLocal: () => Promise<T[]>;
  putLocal: (item: T) => Promise<void>;
  listRemote: (options: WorkspaceSyncOptions) => Promise<T[]>;
  putRemote: (item: T, options: WorkspaceSyncOptions) => Promise<T>;
}

/**
 * Non-destructive last-write-wins merge by `id` + `updatedAt`.
 * When `insta-api` is unreachable or fails, local IndexedDB records stay untouched (`INV-5`).
 */
export const syncEntitiesLastWriteWins = async <T extends { id: string; updatedAt: string }>(
  adapter: SyncStorageAdapter<T>,
  options: WorkspaceSyncOptions = {},
): Promise<WorkspaceSyncResult> => {
  let remoteItems: T[];
  try {
    remoteItems = await adapter.listRemote(options);
  } catch (err) {
    return {
      status: 'offline',
      pulled: 0,
      pushed: 0,
      error: err instanceof Error ? err.message : 'Unable to reach insta-api.',
    };
  }

  const localItems = await adapter.listLocal();
  const localById = new Map(localItems.map((item) => [item.id, item]));
  const remoteById = new Map(remoteItems.map((item) => [item.id, item]));

  let pulled = 0;
  let pushed = 0;

  try {
    for (const remote of remoteItems) {
      const local = localById.get(remote.id);
      if (!local || parseTimestampMs(remote.updatedAt) > parseTimestampMs(local.updatedAt)) {
        await adapter.putLocal(remote);
        pulled += 1;
      }
    }

    for (const local of localItems) {
      const remote = remoteById.get(local.id);
      if (!remote || parseTimestampMs(local.updatedAt) > parseTimestampMs(remote.updatedAt)) {
        await adapter.putRemote(local, options);
        pushed += 1;
      }
    }
  } catch (err) {
    return {
      status: 'offline',
      pulled,
      pushed,
      error: err instanceof Error ? err.message : 'Sync interrupted.',
    };
  }

  return { status: 'synced', pulled, pushed };
};

export const createSyncedDraftRepository = (
  localRepo: DraftRepository,
  putLocalRaw: (draft: CarouselDraft) => Promise<void>,
  syncOptions: WorkspaceSyncOptions = {},
): { repository: DraftRepository; syncNow: () => Promise<WorkspaceSyncResult> } => {
  const fireAndForget = (task: Promise<unknown>) => {
    void task.catch(() => {
      // Offline-first (INV-5): local IndexedDB write already succeeded.
    });
  };

  const repository: DraftRepository = {
    list: () => localRepo.list(),
    get: (id) => localRepo.get(id),
    async create(input) {
      const created = await localRepo.create(input);
      fireAndForget(upsertRemoteDraft(created, syncOptions));
      return created;
    },
    async update(id, input) {
      const updated = await localRepo.update(id, input);
      fireAndForget(upsertRemoteDraft(updated, syncOptions));
      return updated;
    },
    async duplicate(id) {
      const copy = await localRepo.duplicate(id);
      fireAndForget(upsertRemoteDraft(copy, syncOptions));
      return copy;
    },
    async delete(id) {
      await localRepo.delete(id);
      fireAndForget(deleteRemoteDraft(id, syncOptions));
    },
    clearAll: () => localRepo.clearAll(),
  };

  const syncNow = () =>
    syncEntitiesLastWriteWins<CarouselDraft>(
      {
        listLocal: () => localRepo.list(),
        putLocal: putLocalRaw,
        listRemote: fetchRemoteDrafts,
        putRemote: upsertRemoteDraft,
      },
      syncOptions,
    );

  return { repository, syncNow };
};

export const createSyncedBrandKitRepository = (
  localRepo: BrandKitRepository,
  putLocalRaw: (kit: BrandKit) => Promise<void>,
  syncOptions: WorkspaceSyncOptions = {},
): { repository: BrandKitRepository; syncNow: () => Promise<WorkspaceSyncResult> } => {
  const fireAndForget = (task: Promise<unknown>) => {
    void task.catch(() => {
      // Offline-first (INV-5): local IndexedDB write already succeeded.
    });
  };

  const repository: BrandKitRepository = {
    list: () => localRepo.list(),
    get: (id) => localRepo.get(id),
    async create(input) {
      const created = await localRepo.create(input);
      fireAndForget(upsertRemoteBrandKit(created, syncOptions));
      return created;
    },
    async update(id, input) {
      const updated = await localRepo.update(id, input);
      fireAndForget(upsertRemoteBrandKit(updated, syncOptions));
      return updated;
    },
    async duplicate(id) {
      const copy = await localRepo.duplicate(id);
      fireAndForget(upsertRemoteBrandKit(copy, syncOptions));
      return copy;
    },
    async delete(id) {
      await localRepo.delete(id);
      fireAndForget(deleteRemoteBrandKit(id, syncOptions));
    },
    clearAll: () => localRepo.clearAll(),
  };

  const syncNow = () =>
    syncEntitiesLastWriteWins<BrandKit>(
      {
        listLocal: () => localRepo.list(),
        putLocal: putLocalRaw,
        listRemote: fetchRemoteBrandKits,
        putRemote: upsertRemoteBrandKit,
      },
      syncOptions,
    );

  return { repository, syncNow };
};

let defaultSyncedDraftBundle: {
  repository: DraftRepository;
  syncNow: () => Promise<WorkspaceSyncResult>;
} | null = null;

export const getDefaultSyncedDraftRepository = (): DraftRepository => {
  if (!defaultSyncedDraftBundle) {
    const localRepo = getDefaultDraftRepository();
    defaultSyncedDraftBundle = createSyncedDraftRepository(
      localRepo,
      (draft) => (localRepo.putRaw ? localRepo.putRaw(draft) : Promise.resolve()),
    );
  }
  return defaultSyncedDraftBundle.repository;
};

export const syncDefaultDrafts = (): Promise<WorkspaceSyncResult> => {
  getDefaultSyncedDraftRepository();
  return defaultSyncedDraftBundle!.syncNow();
};

let defaultSyncedBrandKitBundle: {
  repository: BrandKitRepository;
  syncNow: () => Promise<WorkspaceSyncResult>;
} | null = null;

export const getDefaultSyncedBrandKitRepository = (): BrandKitRepository => {
  if (!defaultSyncedBrandKitBundle) {
    const localRepo = getDefaultBrandKitRepository();
    defaultSyncedBrandKitBundle = createSyncedBrandKitRepository(
      localRepo,
      (kit) => (localRepo.putRaw ? localRepo.putRaw(kit) : Promise.resolve()),
    );
  }
  return defaultSyncedBrandKitBundle.repository;
};

export const syncDefaultBrandKits = (): Promise<WorkspaceSyncResult> => {
  getDefaultSyncedBrandKitRepository();
  return defaultSyncedBrandKitBundle!.syncNow();
};
