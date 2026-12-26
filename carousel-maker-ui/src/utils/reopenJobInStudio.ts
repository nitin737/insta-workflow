import {
  validateGeneratedCarouselPayload,
  type GeneratedCarouselPayload,
} from '../services/instaApi.ts';
import { DEFAULT_BRAND_KIT_ID } from './brandKitStore.ts';
import {
  DEFAULT_DRAFT_HANDLE,
  DEFAULT_DRAFT_HEADER_THEME,
  importCarouselDraft,
  type CarouselDraft,
  type DraftRepository,
} from './draftStore.ts';
import { getDefaultSyncedDraftRepository } from './workspaceSync.ts';
import type { CarouselJob } from './queueHelpers.ts';
import { DEFAULT_ASPECT_RATIO, parseAspectRatio, type AspectRatio } from './slideHelpers.ts';

export const CLASSIC_ACTIVE_DRAFT_STORAGE_KEY = 'carousel-maker-ui:activeDraftId';
export const CLASSIC_JSON_INPUT_STORAGE_KEY = 'carousel-maker-ui:jsonInput';
export const CLASSIC_HANDLE_STORAGE_KEY = 'carousel-maker-ui:handle';
export const CLASSIC_HEADER_THEME_STORAGE_KEY = 'carousel-maker-ui:headerTheme';
export const CLASSIC_ASPECT_RATIO_STORAGE_KEY = 'carousel-maker-ui:aspectRatio';
export const CLASSIC_CUSTOM_FILENAME_STORAGE_KEY = 'carousel-maker-ui:customFileName';
export const CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY = 'carousel-maker-ui:activeBrandKitId';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type CarouselJsonInspection =
  | { state: 'missing'; error: string }
  | { state: 'invalid'; error: string }
  | { state: 'valid'; payload: GeneratedCarouselPayload };

export type ReopenJobInStudioResult =
  | { ok: true; draft: CarouselDraft }
  | {
      ok: false;
      code: 'MISSING_JSON' | 'INVALID_JSON' | 'IMPORT_FAILED';
      error: string;
    };

export interface ReopenJobInStudioOptions {
  repository?: DraftRepository;
  storage?: StorageLike | null;
  navigate?: (path: string) => void;
  aspectRatio?: AspectRatio;
  handle?: string;
  headerTheme?: string;
  customFileName?: string;
  brandKitId?: string | null;
}

const getDefaultStorage = (): StorageLike | null => {
  try {
    return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
  } catch {
    return null;
  }
};

const safeReadStorage = (storage: StorageLike | null, key: string): string | null => {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
};

/**
 * Parses and validates a backend job's serialized `carouselJson` without
 * mutating any draft store or localStorage state.
 */
export const inspectJobCarouselJson = (
  carouselJson: string | null | undefined,
): CarouselJsonInspection => {
  if (typeof carouselJson !== 'string' || !carouselJson.trim()) {
    return {
      state: 'missing',
      error: 'This job has no saved carousel JSON to reopen in Studio.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(carouselJson);
  } catch {
    return {
      state: 'invalid',
      error: 'Saved carousel JSON is malformed and could not be parsed.',
    };
  }

  try {
    const payload = validateGeneratedCarouselPayload(parsed);
    return { state: 'valid', payload };
  } catch (err: unknown) {
    return {
      state: 'invalid',
      error:
        err instanceof Error
          ? err.message
          : 'Saved carousel JSON does not match a supported slide schema.',
    };
  }
};

/**
 * Shared reopen workflow consumed by `/queue` (E04) and the calendar job drawer (E05):
 * 1. Parses & validates `job.carouselJson` (legacy `slide1`–`slide5` or variable `slides[]`).
 * 2. Saves it into `DraftRepository` via `importCarouselDraft` (`source: 'imported'`).
 * 3. Points Classic Studio's active draft ID & JSON input in `localStorage` to the imported draft.
 * 4. Navigates to `/`.
 */
export const reopenJobInStudio = async (
  job: Pick<CarouselJob, 'jobId' | 'topic' | 'carouselJson'>,
  options: ReopenJobInStudioOptions = {},
): Promise<ReopenJobInStudioResult> => {
  const inspection = inspectJobCarouselJson(job.carouselJson);
  if (inspection.state === 'missing') {
    return { ok: false, code: 'MISSING_JSON', error: inspection.error };
  }
  if (inspection.state === 'invalid') {
    return { ok: false, code: 'INVALID_JSON', error: inspection.error };
  }

  const repository = options.repository ?? getDefaultSyncedDraftRepository();
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;

  const storedAspect = safeReadStorage(storage, CLASSIC_ASPECT_RATIO_STORAGE_KEY);
  const storedHandle = safeReadStorage(storage, CLASSIC_HANDLE_STORAGE_KEY);
  const storedTheme = safeReadStorage(storage, CLASSIC_HEADER_THEME_STORAGE_KEY);
  const storedBrandKitId = safeReadStorage(storage, CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY);

  const aspectRatio =
    options.aspectRatio ?? parseAspectRatio(storedAspect ?? DEFAULT_ASPECT_RATIO);
  const handle = options.handle ?? storedHandle ?? DEFAULT_DRAFT_HANDLE;
  const headerTheme = options.headerTheme ?? (storedTheme?.trim() || DEFAULT_DRAFT_HEADER_THEME);
  // Treat customFileName as per-carousel metadata so reopened jobs never inherit an unrelated export name.
  const customFileName = options.customFileName;
  const normalizedStoredKitId = storedBrandKitId?.trim() || '';
  const brandKitId =
    options.brandKitId !== undefined
      ? options.brandKitId && options.brandKitId !== DEFAULT_BRAND_KIT_ID
        ? options.brandKitId.trim() || null
        : null
      : normalizedStoredKitId && normalizedStoredKitId !== DEFAULT_BRAND_KIT_ID
        ? normalizedStoredKitId
        : null;

  let draft: CarouselDraft;
  try {
    draft = await importCarouselDraft(repository, {
      data: inspection.payload,
      topic: job.topic?.trim() || undefined,
      aspectRatio,
      handle,
      headerTheme,
      customFileName,
      brandKitId,
    });
  } catch (err: unknown) {
    return {
      ok: false,
      code: 'IMPORT_FAILED',
      error:
        err instanceof Error
          ? err.message
          : 'Could not save the imported carousel draft in IndexedDB.',
    };
  }

  if (storage) {
    const writes: Array<[string, string]> = [
      [CLASSIC_JSON_INPUT_STORAGE_KEY, JSON.stringify(draft.data, null, 2)],
      [CLASSIC_ACTIVE_DRAFT_STORAGE_KEY, draft.id],
      [CLASSIC_CUSTOM_FILENAME_STORAGE_KEY, options.customFileName ?? ''],
    ];
    if (options.aspectRatio !== undefined) {
      writes.push([CLASSIC_ASPECT_RATIO_STORAGE_KEY, aspectRatio]);
    }
    if (options.handle !== undefined) {
      writes.push([CLASSIC_HANDLE_STORAGE_KEY, handle]);
    }
    if (options.headerTheme !== undefined) {
      writes.push([CLASSIC_HEADER_THEME_STORAGE_KEY, headerTheme]);
    }
    if (options.brandKitId !== undefined) {
      writes.push([CLASSIC_ACTIVE_BRAND_KIT_STORAGE_KEY, brandKitId ?? DEFAULT_BRAND_KIT_ID]);
    }

    const previousValues = new Map<string, string | null>();
    for (const [key] of writes) {
      previousValues.set(key, safeReadStorage(storage, key));
    }

    const writtenKeys: string[] = [];
    try {
      for (const [key, value] of writes) {
        storage.setItem(key, value);
        writtenKeys.push(key);
      }
    } catch (err: unknown) {
      for (let i = writtenKeys.length - 1; i >= 0; i--) {
        const key = writtenKeys[i];
        const prev = previousValues.get(key) ?? null;
        try {
          if (prev === null) {
            storage.removeItem?.(key);
          } else {
            storage.setItem(key, prev);
          }
        } catch {
          // Best-effort rollback of already-written keys
        }
      }
      return {
        ok: false,
        code: 'IMPORT_FAILED',
        error:
          err instanceof Error
            ? `Draft "${draft.name}" was saved, but Studio workspace storage failed: ${err.message}`
            : `Draft "${draft.name}" was saved, but Studio workspace storage could not be updated.`,
      };
    }
  }

  options.navigate?.('/');
  return { ok: true, draft };
};
