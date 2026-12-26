import type { CarouselData } from '../types/carousel.ts';
import {
  DEFAULT_ASPECT_RATIO,
  parseAspectRatio,
  type AspectRatio,
} from './slideHelpers.ts';

export const DRAFT_SCHEMA_VERSION = 1 as const;
export const DRAFTS_DB_NAME = 'carousel-maker-ui-drafts';
export const DRAFTS_DB_VERSION = 1;
export const DRAFTS_STORE_NAME = 'drafts';
export const DEFAULT_DRAFT_HANDLE = '@golang_verse';
export const DEFAULT_DRAFT_HEADER_THEME = 'classic';

export type DraftSource = 'classic' | 'auto' | 'imported';

export interface CarouselDraft {
  version: typeof DRAFT_SCHEMA_VERSION;
  id: string;
  name: string;
  source: DraftSource;
  topic: string;
  pillar?: string;
  tone?: string;
  aspectRatio: AspectRatio;
  handle: string;
  headerTheme: string;
  customFileName?: string;
  /** Reserved nullable slot for reusable brand kits (E02). */
  brandKitId: string | null;
  data: CarouselData;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDraftInput {
  name: string;
  source: DraftSource;
  topic?: string;
  pillar?: string;
  tone?: string;
  aspectRatio?: AspectRatio;
  handle?: string;
  headerTheme?: string;
  customFileName?: string;
  brandKitId?: string | null;
  data: CarouselData;
}

export interface UpdateDraftInput {
  name?: string;
  topic?: string;
  pillar?: string;
  tone?: string;
  /** When true, keeps existing pillar/tone if omitted in the update payload. */
  preserveTaxonomyIfOmitted?: boolean;
  aspectRatio?: AspectRatio;
  handle?: string;
  headerTheme?: string;
  customFileName?: string;
  brandKitId?: string | null;
  data?: CarouselData;
}

export interface ImportCarouselDraftInput {
  data: CarouselData;
  name?: string;
  topic?: string;
  pillar?: string;
  tone?: string;
  aspectRatio?: AspectRatio;
  handle?: string;
  headerTheme?: string;
  customFileName?: string;
  brandKitId?: string | null;
  slides?: unknown[];
}

export interface DraftWorkspaceSnapshot {
  data: CarouselData;
  aspectRatio: AspectRatio;
  handle: string;
  headerTheme: string;
  customFileName?: string;
  pillar?: string;
  tone?: string;
}

export type DraftErrorCode =
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'UNAVAILABLE'
  | 'CORRUPT'
  | 'QUOTA'
  | 'WRITE_FAILED';

export class DraftStoreError extends Error {
  readonly code: DraftErrorCode;
  readonly cause?: unknown;

  constructor(code: DraftErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = 'DraftStoreError';
    this.code = code;
    this.cause = cause;
  }
}

export interface DraftRepository {
  list(): Promise<CarouselDraft[]>;
  get(id: string): Promise<CarouselDraft | null>;
  create(input: CreateDraftInput): Promise<CarouselDraft>;
  update(id: string, input: UpdateDraftInput): Promise<CarouselDraft>;
  duplicate(id: string): Promise<CarouselDraft>;
  delete(id: string): Promise<void>;
  /** Optional raw record upsert preserving server/client timestamps for sync. */
  putRaw?(record: CarouselDraft): Promise<void>;
  /** Explicit destructive reset intended only for corrupt-store recovery. */
  clearAll(): Promise<void>;
}

const VALID_SOURCES = new Set<DraftSource>(['classic', 'auto', 'imported']);

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const cloneJsonValue = <T>(value: T): T => {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch (err: unknown) {
    throw new DraftStoreError(
      'VALIDATION',
      'Draft data contains values that cannot be serialized as JSON.',
      err,
    );
  }
};

const canonicalizeForSignature = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonicalizeForSignature);
  }
  if (isPlainObject(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeForSignature(entry);
      }
    }
    return sorted;
  }
  return value;
};

export const computeDraftSignature = (snapshot: DraftWorkspaceSnapshot): string => {
  const normalized: Record<string, unknown> = {
    data: snapshot.data,
    aspectRatio: parseAspectRatio(snapshot.aspectRatio),
    handle: snapshot.handle,
    headerTheme: snapshot.headerTheme,
    customFileName: snapshot.customFileName?.trim() || '',
  };
  const pillar = snapshot.pillar?.trim() ?? '';
  const tone = snapshot.tone?.trim() ?? '';
  if (pillar) {
    normalized.pillar = pillar;
  }
  if (tone) {
    normalized.tone = tone;
  }
  return JSON.stringify(canonicalizeForSignature(normalized));
};

export const normalizeDraftName = (raw: unknown): string => {
  if (typeof raw !== 'string') {
    throw new DraftStoreError('VALIDATION', 'Draft name must be text.');
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new DraftStoreError('VALIDATION', 'Enter a draft name before saving.');
  }
  return trimmed;
};

export const validateCarouselDataPayload = (raw: unknown): CarouselData => {
  if (!isPlainObject(raw)) {
    throw new DraftStoreError('VALIDATION', 'Draft carousel data must be a JSON object.');
  }
  return cloneJsonValue(raw) as CarouselData;
};

export const deriveDraftTopic = (
  data: CarouselData | null | undefined,
  explicitTopic?: string,
): string => {
  if (typeof explicitTopic === 'string' && explicitTopic.trim()) {
    return explicitTopic.trim();
  }
  if (typeof data?.topic === 'string' && data.topic.trim()) {
    return data.topic.trim();
  }
  const owner = typeof data?.slide1?.owner === 'string' ? data.slide1.owner.trim() : '';
  const repo = typeof data?.slide1?.repo === 'string' ? data.slide1.repo.trim() : '';
  if (owner && repo) {
    return `${owner}/${repo}`;
  }
  if (repo) {
    return repo;
  }
  const bigTitle = typeof data?.slide1?.bigTitle === 'string' ? data.slide1.bigTitle.trim() : '';
  return bigTitle || 'Untitled carousel';
};

export const deriveDefaultDraftName = (params: {
  data?: CarouselData | null;
  topic?: string;
  fallback?: string;
}): string => {
  const derived = deriveDraftTopic(params.data, params.topic);
  if (derived !== 'Untitled carousel') {
    return derived;
  }
  const fallback = params.fallback?.trim();
  return fallback || 'Untitled carousel';
};

const generateDraftId = (): string => {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
};

const normalizeOptionalText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

export const buildNewDraftRecord = (
  input: CreateDraftInput,
  options: { idFactory?: () => string; nowFactory?: () => string } = {},
): CarouselDraft => {
  const name = normalizeDraftName(input.name);
  if (!VALID_SOURCES.has(input.source)) {
    throw new DraftStoreError('VALIDATION', `Unsupported draft source: ${String(input.source)}.`);
  }
  const data = validateCarouselDataPayload(input.data);
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();
  const id = (options.idFactory ?? generateDraftId)();

  const record: CarouselDraft = {
    version: DRAFT_SCHEMA_VERSION,
    id,
    name,
    source: input.source,
    topic: deriveDraftTopic(data, input.topic),
    aspectRatio: parseAspectRatio(input.aspectRatio ?? DEFAULT_ASPECT_RATIO),
    handle: typeof input.handle === 'string' ? input.handle : DEFAULT_DRAFT_HANDLE,
    headerTheme:
      typeof input.headerTheme === 'string' && input.headerTheme.trim()
        ? input.headerTheme.trim()
        : DEFAULT_DRAFT_HEADER_THEME,
    brandKitId: typeof input.brandKitId === 'string' && input.brandKitId.trim() ? input.brandKitId.trim() : null,
    data,
    createdAt: now,
    updatedAt: now,
  };

  const pillar = normalizeOptionalText(input.pillar);
  const tone = normalizeOptionalText(input.tone);
  const customFileName = normalizeOptionalText(input.customFileName);
  if (pillar !== undefined) record.pillar = pillar;
  if (tone !== undefined) record.tone = tone;
  if (customFileName !== undefined) record.customFileName = customFileName;

  return record;
};

export const applyDraftUpdate = (
  existing: CarouselDraft,
  input: UpdateDraftInput,
  options: { nowFactory?: () => string } = {},
): CarouselDraft => {
  const nextData = input.data !== undefined ? validateCarouselDataPayload(input.data) : cloneJsonValue(existing.data);
  const nextName = input.name !== undefined ? normalizeDraftName(input.name) : existing.name;
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();

  const nextTopic = (() => {
    if (input.topic !== undefined) {
      return deriveDraftTopic(nextData, input.topic);
    }
    if (input.data !== undefined) {
      const derivedFromData = deriveDraftTopic(nextData);
      return derivedFromData !== 'Untitled carousel' ? derivedFromData : existing.topic;
    }
    return existing.topic;
  })();

  const updated: CarouselDraft = {
    ...existing,
    version: DRAFT_SCHEMA_VERSION,
    name: nextName,
    topic: nextTopic,
    aspectRatio:
      input.aspectRatio !== undefined
        ? parseAspectRatio(input.aspectRatio)
        : existing.aspectRatio,
    handle: input.handle !== undefined ? input.handle : existing.handle,
    headerTheme:
      input.headerTheme !== undefined
        ? input.headerTheme.trim() || DEFAULT_DRAFT_HEADER_THEME
        : existing.headerTheme,
    brandKitId:
      input.brandKitId !== undefined
        ? typeof input.brandKitId === 'string' && input.brandKitId.trim()
          ? input.brandKitId.trim()
          : null
        : existing.brandKitId,
    data: nextData,
    updatedAt: now,
  };

  if (input.pillar !== undefined) {
    const pillar = normalizeOptionalText(input.pillar);
    if (pillar !== undefined) {
      updated.pillar = pillar;
    } else {
      delete updated.pillar;
    }
  } else if (input.preserveTaxonomyIfOmitted && existing.pillar !== undefined) {
    updated.pillar = existing.pillar;
  }

  if (input.tone !== undefined) {
    const tone = normalizeOptionalText(input.tone);
    if (tone !== undefined) {
      updated.tone = tone;
    } else {
      delete updated.tone;
    }
  } else if (input.preserveTaxonomyIfOmitted && existing.tone !== undefined) {
    updated.tone = existing.tone;
  }

  if (input.customFileName !== undefined) {
    const customFileName = normalizeOptionalText(input.customFileName);
    if (customFileName !== undefined) {
      updated.customFileName = customFileName;
    } else {
      delete updated.customFileName;
    }
  }

  return updated;
};

export const validateCarouselDraftRecord = (raw: unknown): CarouselDraft => {
  if (!isPlainObject(raw)) {
    throw new DraftStoreError('CORRUPT', 'Saved draft store contains a malformed non-object record.');
  }

  if (raw.version !== DRAFT_SCHEMA_VERSION) {
    throw new DraftStoreError(
      'CORRUPT',
      `Saved draft record has unsupported schema version (${String(raw.version)}).`,
    );
  }

  if (typeof raw.id !== 'string' || !raw.id.trim()) {
    throw new DraftStoreError('CORRUPT', 'Saved draft record is missing a valid id.');
  }

  if (typeof raw.name !== 'string' || !raw.name.trim()) {
    throw new DraftStoreError('CORRUPT', 'Saved draft record is missing a valid name.');
  }

  if (typeof raw.source !== 'string' || !VALID_SOURCES.has(raw.source as DraftSource)) {
    throw new DraftStoreError('CORRUPT', 'Saved draft record has an invalid source.');
  }

  if (raw.aspectRatio !== '1:1' && raw.aspectRatio !== '4:5') {
    throw new DraftStoreError('CORRUPT', 'Saved draft record has an invalid aspectRatio.');
  }

  if (typeof raw.handle !== 'string' || typeof raw.headerTheme !== 'string') {
    throw new DraftStoreError('CORRUPT', 'Saved draft record is missing handle or headerTheme.');
  }

  if (raw.brandKitId !== null && raw.brandKitId !== undefined && typeof raw.brandKitId !== 'string') {
    throw new DraftStoreError('CORRUPT', 'Saved draft record has an invalid brandKitId.');
  }

  if (!isPlainObject(raw.data)) {
    throw new DraftStoreError('CORRUPT', 'Saved draft record contains invalid carousel data.');
  }

  if (typeof raw.createdAt !== 'string' || typeof raw.updatedAt !== 'string') {
    throw new DraftStoreError('CORRUPT', 'Saved draft record is missing valid timestamps.');
  }

  if (raw.topic !== undefined && typeof raw.topic !== 'string') {
    throw new DraftStoreError('CORRUPT', 'Saved draft record has an invalid topic.');
  }

  const record: CarouselDraft = {
    version: DRAFT_SCHEMA_VERSION,
    id: raw.id,
    name: raw.name,
    source: raw.source as DraftSource,
    topic: typeof raw.topic === 'string' ? raw.topic : deriveDraftTopic(raw.data as CarouselData),
    aspectRatio: raw.aspectRatio,
    handle: raw.handle,
    headerTheme: raw.headerTheme,
    brandKitId: typeof raw.brandKitId === 'string' ? raw.brandKitId : null,
    data: cloneJsonValue(raw.data) as CarouselData,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };

  if (typeof raw.pillar === 'string' && raw.pillar.trim()) record.pillar = raw.pillar;
  if (typeof raw.tone === 'string' && raw.tone.trim()) record.tone = raw.tone;
  if (typeof raw.customFileName === 'string' && raw.customFileName.trim()) {
    record.customFileName = raw.customFileName;
  }

  return record;
};

export const sortDraftsByUpdatedDesc = (drafts: readonly CarouselDraft[]): CarouselDraft[] =>
  drafts.slice().sort((a, b) => {
    const timeDiff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (Number.isFinite(timeDiff) && timeDiff !== 0) {
      return timeDiff;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

export const filterDrafts = (
  drafts: readonly CarouselDraft[],
  rawQuery: string,
): CarouselDraft[] => {
  const sorted = sortDraftsByUpdatedDesc(drafts);
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return sorted;
  }
  return sorted.filter((draft) => {
    const haystack = [
      draft.name,
      draft.topic,
      draft.pillar ?? '',
      draft.tone ?? '',
    ];
    return haystack.some((field) => field.toLowerCase().includes(query));
  });
};

export const buildDuplicatedDraftRecord = (
  source: CarouselDraft,
  options: { idFactory?: () => string; nowFactory?: () => string } = {},
): CarouselDraft => {
  const now = (options.nowFactory ?? (() => new Date().toISOString()))();
  const id = (options.idFactory ?? generateDraftId)();
  return {
    ...source,
    version: DRAFT_SCHEMA_VERSION,
    id,
    name: `${source.name} (Copy)`,
    data: cloneJsonValue(source.data),
    createdAt: now,
    updatedAt: now,
  };
};

export const mapDraftStorageError = (err: unknown, context: 'read' | 'write' | 'open'): DraftStoreError => {
  if (err instanceof DraftStoreError) {
    return err;
  }

  const name =
    err && typeof err === 'object' && 'name' in err && typeof err.name === 'string'
      ? err.name
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'number'
      ? err.code
      : null;
  const message = err instanceof Error ? err.message : String(err ?? 'Unknown storage error');

  if (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    /quota/i.test(message)
  ) {
    return new DraftStoreError(
      'QUOTA',
      'Browser storage quota exceeded. Free up space or delete old drafts; your current canvas is safe.',
      err,
    );
  }

  if (context === 'open' || name === 'SecurityError' || name === 'InvalidStateError') {
    return new DraftStoreError(
      'UNAVAILABLE',
      `IndexedDB draft storage is unavailable (${message}). Your current canvas is still intact.`,
      err,
    );
  }

  if (context === 'read') {
    return new DraftStoreError(
      'CORRUPT',
      `Could not read saved drafts from IndexedDB (${message}).`,
      err,
    );
  }

  return new DraftStoreError(
    'WRITE_FAILED',
    `Could not save draft to IndexedDB (${message}). Previously saved drafts and your current canvas are intact.`,
    err,
  );
};

/**
 * Shared async import contract consumed by E04 when reopening backend job payloads
 * in Studio as editable drafts.
 */
export const importCarouselDraft = async (
  repository: DraftRepository,
  input: ImportCarouselDraftInput,
): Promise<CarouselDraft> => {
  const baseData = validateCarouselDataPayload(input.data);
  if (input.slides !== undefined) {
    if (!Array.isArray(input.slides)) {
      throw new DraftStoreError('VALIDATION', 'Imported slides payload must be an array.');
    }
    baseData.slides = cloneJsonValue(input.slides) as CarouselData['slides'];
  }

  const topic = deriveDraftTopic(baseData, input.topic);
  const name =
    typeof input.name === 'string' && input.name.trim()
      ? input.name.trim()
      : deriveDefaultDraftName({ data: baseData, topic, fallback: 'Imported Carousel' });

  return repository.create({
    name,
    source: 'imported',
    topic,
    pillar: input.pillar,
    tone: input.tone,
    aspectRatio: input.aspectRatio ?? DEFAULT_ASPECT_RATIO,
    handle: input.handle ?? DEFAULT_DRAFT_HANDLE,
    headerTheme: input.headerTheme ?? DEFAULT_DRAFT_HEADER_THEME,
    customFileName: input.customFileName,
    brandKitId: input.brandKitId ?? null,
    data: baseData,
  });
};

export interface InMemoryDraftRepositoryOptions {
  /** Shared backing map to simulate reloads across separate repository instances. */
  backingStore?: Map<string, unknown>;
  initialRecords?: unknown[];
  idFactory?: () => string;
  nowFactory?: () => string;
  unavailableError?: unknown;
  throwOnWrite?: unknown;
}

export const createInMemoryDraftRepository = (
  options: InMemoryDraftRepositoryOptions = {},
): DraftRepository => {
  const store = options.backingStore ?? new Map<string, unknown>();
  if (options.initialRecords) {
    for (let i = 0; i < options.initialRecords.length; i++) {
      const item = options.initialRecords[i];
      const key =
        isPlainObject(item) && typeof item.id === 'string' && item.id.trim()
          ? item.id
          : `corrupt_${i}`;
      store.set(key, item);
    }
  }

  const ensureAvailable = () => {
    if (options.unavailableError !== undefined) {
      throw mapDraftStorageError(options.unavailableError, 'open');
    }
  };

  const ensureWritable = () => {
    if (options.throwOnWrite !== undefined) {
      throw mapDraftStorageError(options.throwOnWrite, 'write');
    }
  };

  return {
    async list() {
      ensureAvailable();
      const drafts: CarouselDraft[] = [];
      for (const raw of store.values()) {
        drafts.push(validateCarouselDraftRecord(raw));
      }
      return sortDraftsByUpdatedDesc(drafts);
    },

    async get(id: string) {
      ensureAvailable();
      if (!store.has(id)) return null;
      return validateCarouselDraftRecord(store.get(id));
    },

    async create(input: CreateDraftInput) {
      ensureAvailable();
      const record = buildNewDraftRecord(input, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(record.id, cloneJsonValue(record));
      return cloneJsonValue(record);
    },

    async update(id: string, input: UpdateDraftInput) {
      ensureAvailable();
      if (!store.has(id)) {
        throw new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`);
      }
      const existing = validateCarouselDraftRecord(store.get(id));
      const updated = applyDraftUpdate(existing, input, {
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(id, cloneJsonValue(updated));
      return cloneJsonValue(updated);
    },

    async duplicate(id: string) {
      ensureAvailable();
      if (!store.has(id)) {
        throw new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`);
      }
      const source = validateCarouselDraftRecord(store.get(id));
      const copy = buildDuplicatedDraftRecord(source, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      ensureWritable();
      store.set(copy.id, cloneJsonValue(copy));
      return cloneJsonValue(copy);
    },

    async delete(id: string) {
      ensureAvailable();
      if (!store.has(id)) {
        throw new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`);
      }
      ensureWritable();
      store.delete(id);
    },

    async clearAll() {
      ensureAvailable();
      ensureWritable();
      store.clear();
    },
  };
};

export interface IndexedDbDraftRepositoryOptions {
  dbName?: string;
  storeName?: string;
  idbFactory?: IDBFactory | null;
  idFactory?: () => string;
  nowFactory?: () => string;
}

const openDraftsDatabase = (
  idbFactory: IDBFactory,
  dbName: string,
  storeName: string,
): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = idbFactory.open(dbName, DRAFTS_DB_VERSION);
    } catch (err: unknown) {
      reject(mapDraftStorageError(err, 'open'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) {
        db.createObjectStore(storeName, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(mapDraftStorageError(request.error, 'open'));
    request.onblocked = () =>
      reject(
        new DraftStoreError(
          'UNAVAILABLE',
          'IndexedDB draft storage is blocked by another tab. Close other tabs and retry.',
        ),
      );
  });

export const createIndexedDbDraftRepository = (
  options: IndexedDbDraftRepositoryOptions = {},
): DraftRepository => {
  const dbName = options.dbName ?? DRAFTS_DB_NAME;
  const storeName = options.storeName ?? DRAFTS_STORE_NAME;
  const getFactory = (): IDBFactory => {
    if (options.idbFactory === null) {
      throw new DraftStoreError(
        'UNAVAILABLE',
        'IndexedDB is unavailable in this browser context. Your current canvas is still intact.',
      );
    }
    const resolved =
      options.idbFactory ?? (typeof globalThis.indexedDB !== 'undefined' ? globalThis.indexedDB : undefined);
    if (!resolved) {
      throw new DraftStoreError(
        'UNAVAILABLE',
        'IndexedDB is unavailable in this browser context. Your current canvas is still intact.',
      );
    }
    return resolved;
  };

  let dbPromise: Promise<IDBDatabase> | null = null;
  const resetDbCache = () => {
    dbPromise = null;
  };
  const getDb = async (): Promise<IDBDatabase> => {
    const factory = getFactory();
    if (!dbPromise) {
      dbPromise = openDraftsDatabase(factory, dbName, storeName)
        .then((db) => {
          db.onversionchange = () => {
            resetDbCache();
            try {
              db.close();
            } catch {
              // Ignore close errors during version change
            }
          };
          db.onclose = () => {
            resetDbCache();
          };
          return db;
        })
        .catch((err) => {
          resetDbCache();
          throw err;
        });
    }
    return dbPromise;
  };

  const runRead = async <T>(fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeName, 'readonly');
      } catch (err: unknown) {
        reject(mapDraftStorageError(err, 'open'));
        return;
      }

      let req: IDBRequest<T>;
      try {
        req = fn(tx.objectStore(storeName));
      } catch (err: unknown) {
        reject(mapDraftStorageError(err, 'read'));
        return;
      }

      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(mapDraftStorageError(req.error, 'read'));
      tx.onabort = () => reject(mapDraftStorageError(tx.error ?? req.error, 'read'));
    });
  };

  const runWrite = async (fn: (store: IDBObjectStore) => void): Promise<void> => {
    const db = await getDb();
    return new Promise((resolve, reject) => {
      let tx: IDBTransaction;
      try {
        tx = db.transaction(storeName, 'readwrite');
      } catch (err: unknown) {
        reject(mapDraftStorageError(err, 'open'));
        return;
      }

      let settled = false;
      const fail = (err: unknown) => {
        if (settled) return;
        settled = true;
        reject(mapDraftStorageError(err, 'write'));
      };

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      tx.onerror = () => fail(tx.error);
      tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'));

      try {
        fn(tx.objectStore(storeName));
      } catch (err: unknown) {
        try {
          tx.abort();
        } catch {
          // Ignore abort errors after synchronous failure
        }
        fail(err);
      }
    });
  };

  return {
    async list() {
      const rawItems = await runRead<unknown[]>((store) => store.getAll());
      if (!Array.isArray(rawItems)) {
        throw new DraftStoreError('CORRUPT', 'Saved draft store returned an unexpected structure.');
      }
      const validated = rawItems.map((item) => validateCarouselDraftRecord(item));
      return sortDraftsByUpdatedDesc(validated);
    },

    async get(id: string) {
      const raw = await runRead<unknown>((store) => store.get(id));
      if (raw === undefined || raw === null) {
        return null;
      }
      return validateCarouselDraftRecord(raw);
    },

    async create(input: CreateDraftInput) {
      const record = buildNewDraftRecord(input, {
        idFactory: options.idFactory,
        nowFactory: options.nowFactory,
      });
      await runWrite((store) => {
        store.add(record);
      });
      return cloneJsonValue(record);
    },

    async update(id: string, input: UpdateDraftInput) {
      const db = await getDb();
      return new Promise<CarouselDraft>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapDraftStorageError(err, 'open'));
          return;
        }

        let settled = false;
        let updatedRecord: CarouselDraft | null = null;

        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapDraftStorageError(err, context));
        };

        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          if (!updatedRecord) {
            reject(new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`));
            return;
          }
          resolve(cloneJsonValue(updatedRecord));
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getReq: IDBRequest<unknown>;
        try {
          store = tx.objectStore(storeName);
          getReq = store.get(id);
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors after synchronous failure
          }
          fail(err, 'write');
          return;
        }

        getReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getReq.error, 'read');
        };

        getReq.onsuccess = () => {
          const raw = getReq.result;
          if (raw === undefined || raw === null) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`));
            return;
          }

          try {
            const existing = validateCarouselDraftRecord(raw);
            updatedRecord = applyDraftUpdate(existing, input, {
              nowFactory: options.nowFactory,
            });
            store.put(updatedRecord);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, err instanceof DraftStoreError && err.code === 'CORRUPT' ? 'read' : 'write');
          }
        };
      });
    },

    async duplicate(id: string) {
      const db = await getDb();
      return new Promise<CarouselDraft>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapDraftStorageError(err, 'open'));
          return;
        }

        let settled = false;
        let copyRecord: CarouselDraft | null = null;

        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapDraftStorageError(err, context));
        };

        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          if (!copyRecord) {
            reject(new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`));
            return;
          }
          resolve(cloneJsonValue(copyRecord));
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getReq: IDBRequest<unknown>;
        try {
          store = tx.objectStore(storeName);
          getReq = store.get(id);
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors after synchronous failure
          }
          fail(err, 'write');
          return;
        }

        getReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getReq.error, 'read');
        };

        getReq.onsuccess = () => {
          const raw = getReq.result;
          if (raw === undefined || raw === null) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`));
            return;
          }

          try {
            const source = validateCarouselDraftRecord(raw);
            copyRecord = buildDuplicatedDraftRecord(source, {
              idFactory: options.idFactory,
              nowFactory: options.nowFactory,
            });
            store.add(copyRecord);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, err instanceof DraftStoreError && err.code === 'CORRUPT' ? 'read' : 'write');
          }
        };
      });
    },

    async delete(id: string) {
      const db = await getDb();
      return new Promise<void>((resolve, reject) => {
        let tx: IDBTransaction;
        try {
          tx = db.transaction(storeName, 'readwrite');
        } catch (err: unknown) {
          reject(mapDraftStorageError(err, 'open'));
          return;
        }

        let settled = false;
        const fail = (err: unknown, context: 'read' | 'write' = 'write') => {
          if (settled) return;
          settled = true;
          reject(mapDraftStorageError(err, context));
        };

        tx.oncomplete = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        tx.onerror = () => fail(tx.error, 'write');
        tx.onabort = () => fail(tx.error ?? new Error('Transaction aborted.'), 'write');

        let store: IDBObjectStore;
        let getReq: IDBRequest<unknown>;
        try {
          store = tx.objectStore(storeName);
          getReq = store.get(id);
        } catch (err: unknown) {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors after synchronous failure
          }
          fail(err, 'write');
          return;
        }

        getReq.onerror = () => {
          try {
            tx.abort();
          } catch {
            // Ignore abort errors
          }
          fail(getReq.error, 'read');
        };

        getReq.onsuccess = () => {
          if (getReq.result === undefined || getReq.result === null) {
            settled = true;
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            reject(new DraftStoreError('NOT_FOUND', `Draft "${id}" was not found.`));
            return;
          }
          try {
            store.delete(id);
          } catch (err: unknown) {
            try {
              tx.abort();
            } catch {
              // Ignore abort errors
            }
            fail(err, 'write');
          }
        };
      });
    },

    async putRaw(record) {
      await runWrite((store) => {
        store.put(record);
      });
    },

    async clearAll() {
      await runWrite((store) => {
        store.clear();
      });
    },
  };
};

let defaultRepository: DraftRepository | null = null;

export const getDefaultDraftRepository = (): DraftRepository => {
  if (!defaultRepository) {
    defaultRepository = createIndexedDbDraftRepository();
  }
  return defaultRepository;
};
