import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrandKitStoreError,
  DEFAULT_BRAND_KIT,
  extractBrandKitTokens,
  resolveActiveBrandKit,
  sortBrandKits,
  type BrandKit,
  type BrandKitErrorCode,
  type BrandKitRepository,
  type BrandKitTokens,
  type CreateBrandKitInput,
  type UpdateBrandKitInput,
} from '../utils/brandKitStore';
import { getDefaultSyncedBrandKitRepository, syncDefaultBrandKits } from '../utils/workspaceSync';

export interface UseBrandKitsOptions {
  activeKitStorageKey: string;
  draftBrandKitId?: string | null;
  repository?: BrandKitRepository;
}

export interface BrandKitErrorState {
  code: BrandKitErrorCode;
  message: string;
}

const readStoredKitId = (key: string): string | null => {
  try {
    const val = localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
};

const writeStoredKitId = (key: string, id: string | null): void => {
  try {
    if (id) {
      localStorage.setItem(key, id);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore optional pointer storage failures
  }
};

const toErrorState = (err: unknown): BrandKitErrorState => {
  if (err instanceof BrandKitStoreError) {
    return { code: err.code, message: err.message };
  }
  return {
    code: 'WRITE_FAILED',
    message: err instanceof Error ? err.message : 'Unexpected Brand Kit storage error.',
  };
};

export const useBrandKits = ({
  activeKitStorageKey,
  draftBrandKitId,
  repository,
}: UseBrandKitsOptions) => {
  const repo = repository ?? getDefaultSyncedBrandKitRepository();
  const isDefaultRepo = !repository;

  const [kits, setKits] = useState<BrandKit[]>([]);
  const [fallbackKitId, setFallbackKitId] = useState<string | null>(() =>
    readStoredKitId(activeKitStorageKey),
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [storeError, setStoreError] = useState<BrandKitErrorState | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const noticeTimerRef = useRef<number | null>(null);
  const kitsRef = useRef<BrandKit[]>(kits);
  useEffect(() => {
    kitsRef.current = kits;
  }, [kits]);

  const showNotice = useCallback((message: string) => {
    setStatusNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setStatusNotice(null);
      noticeTimerRef.current = null;
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const refreshKits = useCallback(async (): Promise<BrandKit[] | null> => {
    setIsLoading(true);
    try {
      const list = await repo.list();
      setKits(list);
      setStoreError(null);
      return list;
    } catch (err: unknown) {
      setStoreError(toErrorState(err));
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await refreshKits();
      if (!isDefaultRepo || cancelled) return;
      const result = await syncDefaultBrandKits();
      if (!cancelled && result.status === 'synced' && result.pulled > 0) {
        await refreshKits();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDefaultRepo, refreshKits]);

  const effectiveKitId = draftBrandKitId !== undefined ? draftBrandKitId : fallbackKitId;
  const activeKit = useMemo<BrandKit>(
    () => resolveActiveBrandKit(kits, effectiveKitId),
    [effectiveKitId, kits],
  );
  const activeTokens = useMemo<BrandKitTokens>(
    () => extractBrandKitTokens(activeKit),
    [activeKit],
  );

  const selectKitId = useCallback(
    (kitId: string | null) => {
      setFallbackKitId(kitId);
      writeStoredKitId(activeKitStorageKey, kitId);
    },
    [activeKitStorageKey],
  );

  const createKit = useCallback(
    async (input: CreateBrandKitInput): Promise<BrandKit> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const created = await repo.create(input);
        setKits((prev) => sortBrandKits([created, ...prev.filter((item) => item.id !== created.id)]));
        selectKitId(created.id);
        showNotice(`Saved Brand Kit "${created.name}".`);
        try {
          const list = await repo.list();
          setKits(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return created;
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        if (mapped.code !== 'VALIDATION') {
          setStoreError(mapped);
        }
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [repo, selectKitId, showNotice],
  );

  const updateKit = useCallback(
    async (id: string, input: UpdateBrandKitInput): Promise<BrandKit> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const updated = await repo.update(id, input);
        setKits((prev) => sortBrandKits(prev.map((item) => (item.id === updated.id ? updated : item))));
        selectKitId(updated.id);
        showNotice(`Updated Brand Kit "${updated.name}".`);
        try {
          const list = await repo.list();
          setKits(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return updated;
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        if (mapped.code !== 'VALIDATION') {
          setStoreError(mapped);
        }
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [repo, selectKitId, showNotice],
  );

  const duplicateKit = useCallback(
    async (id: string): Promise<BrandKit> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const copy = await repo.duplicate(id);
        setKits((prev) => sortBrandKits([copy, ...prev.filter((item) => item.id !== copy.id)]));
        showNotice(`Duplicated Brand Kit "${copy.name}".`);
        try {
          const list = await repo.list();
          setKits(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return copy;
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        if (mapped.code !== 'VALIDATION') {
          setStoreError(mapped);
        }
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [repo, showNotice],
  );

  const deleteKit = useCallback(
    async (
      id: string,
    ): Promise<{ deletedId: string; nextActiveKitId: string; nextActiveKit: BrandKit }> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        await repo.delete(id);
        let remaining = sortBrandKits(kitsRef.current.filter((item) => item.id !== id));
        setKits(remaining);
        try {
          remaining = await repo.list();
          setKits(remaining);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        const nextKit =
          remaining.find((item) => item.isDefault) ?? remaining[0] ?? DEFAULT_BRAND_KIT;
        if (activeKit.id === id || effectiveKitId === id) {
          selectKitId(nextKit.id);
        }
        showNotice('Deleted Brand Kit from local storage.');
        return { deletedId: id, nextActiveKitId: nextKit.id, nextActiveKit: nextKit };
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        if (mapped.code !== 'VALIDATION') {
          setStoreError(mapped);
        }
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [activeKit.id, effectiveKitId, repo, selectKitId, showNotice],
  );

  const resetCorruptStore = useCallback(async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      await repo.clearAll();
      setKits([]);
      selectKitId(DEFAULT_BRAND_KIT.id);
      setStoreError(null);
      showNotice('Brand Kit store reset to Go-AI Tech Neon.');
      return true;
    } catch (err: unknown) {
      setStoreError(toErrorState(err));
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [repo, selectKitId, showNotice]);

  return {
    kits,
    activeKit,
    activeTokens,
    isLoading,
    isSaving,
    storeError,
    isCorrupt: storeError?.code === 'CORRUPT',
    statusNotice,
    clearStoreError: () => setStoreError(null),
    refreshKits,
    selectKitId,
    createKit,
    updateKit,
    duplicateKit,
    deleteKit,
    resetCorruptStore,
  };
};
