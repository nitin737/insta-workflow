import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DraftStoreError,
  sortDraftsByUpdatedDesc,
  type CarouselDraft,
  type DraftErrorCode,
  type DraftRepository,
  type DraftSource,
  type DraftWorkspaceSnapshot,
} from '../utils/draftStore';
import { getDefaultSyncedDraftRepository, syncDefaultDrafts } from '../utils/workspaceSync';

export interface UseDraftLibraryOptions {
  routeSource: Exclude<DraftSource, 'imported'>;
  activeDraftStorageKey: string;
  repository?: DraftRepository;
}

export interface DraftLibraryErrorState {
  code: DraftErrorCode;
  message: string;
}

const readActiveId = (key: string): string | null => {
  try {
    const val = localStorage.getItem(key);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
};

const writeActiveId = (key: string, id: string | null): void => {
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

const toErrorState = (err: unknown): DraftLibraryErrorState => {
  if (err instanceof DraftStoreError) {
    return { code: err.code, message: err.message };
  }
  return {
    code: 'WRITE_FAILED',
    message: err instanceof Error ? err.message : 'Unexpected draft storage error.',
  };
};

export const useDraftLibrary = ({
  routeSource,
  activeDraftStorageKey,
  repository,
}: UseDraftLibraryOptions) => {
  const repo = repository ?? getDefaultSyncedDraftRepository();
  const isDefaultRepo = !repository;

  const [drafts, setDrafts] = useState<CarouselDraft[]>([]);
  const [activeDraft, setActiveDraft] = useState<CarouselDraft | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [storeError, setStoreError] = useState<DraftLibraryErrorState | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const noticeTimerRef = useRef<number | null>(null);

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

  const refreshDrafts = useCallback(async (): Promise<CarouselDraft[] | null> => {
    setIsLoading(true);
    try {
      const list = await repo.list();
      setDrafts(list);
      setStoreError(null);
      setActiveDraft((prev) => {
        const targetId = prev?.id ?? readActiveId(activeDraftStorageKey);
        if (!targetId) return null;
        const match = list.find((item) => item.id === targetId) ?? null;
        if (!match) {
          writeActiveId(activeDraftStorageKey, null);
        }
        return match;
      });
      return list;
    } catch (err: unknown) {
      setStoreError(toErrorState(err));
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [activeDraftStorageKey, repo]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await refreshDrafts();
      if (!isDefaultRepo || cancelled) return;
      const result = await syncDefaultDrafts();
      if (!cancelled && result.status === 'synced' && result.pulled > 0) {
        await refreshDrafts();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDefaultRepo, refreshDrafts]);

  const setActiveDraftPointer = useCallback(
    (draft: CarouselDraft | null) => {
      setActiveDraft(draft);
      writeActiveId(activeDraftStorageKey, draft?.id ?? null);
    },
    [activeDraftStorageKey],
  );

  const updateActiveDraft = useCallback(
    async (snapshot: DraftWorkspaceSnapshot, brandKitId?: string | null): Promise<CarouselDraft> => {
      if (!activeDraft) {
        throw new DraftStoreError('NOT_FOUND', 'No active draft selected to update.');
      }
      setIsSaving(true);
      setStoreError(null);
      try {
        const updated = await repo.update(activeDraft.id, {
          data: snapshot.data,
          aspectRatio: snapshot.aspectRatio,
          handle: snapshot.handle,
          headerTheme: snapshot.headerTheme,
          customFileName: snapshot.customFileName ?? '',
          brandKitId: brandKitId !== undefined ? brandKitId : activeDraft.brandKitId,
          pillar: routeSource === 'auto' ? snapshot.pillar : undefined,
          tone: routeSource === 'auto' ? snapshot.tone : undefined,
          preserveTaxonomyIfOmitted: routeSource === 'classic',
        });
        setActiveDraftPointer(updated);
        setDrafts((prev) => {
          const exists = prev.some((item) => item.id === updated.id);
          const next = exists
            ? prev.map((item) => (item.id === updated.id ? updated : item))
            : [updated, ...prev];
          return sortDraftsByUpdatedDesc(next);
        });
        showNotice(`Saved "${updated.name}".`);
        try {
          const list = await repo.list();
          setDrafts(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return updated;
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        setStoreError(mapped);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [activeDraft, repo, routeSource, setActiveDraftPointer, showNotice],
  );

  const attachBrandKitToActiveDraft = useCallback(
    async (brandKitId: string | null): Promise<CarouselDraft | null> => {
      if (!activeDraft) return null;
      setStoreError(null);
      try {
        const updated = await repo.update(activeDraft.id, { brandKitId });
        setActiveDraftPointer(updated);
        setDrafts((prev) =>
          sortDraftsByUpdatedDesc(prev.map((item) => (item.id === updated.id ? updated : item))),
        );
        return updated;
      } catch (err: unknown) {
        setStoreError(toErrorState(err));
        return null;
      }
    },
    [activeDraft, repo, setActiveDraftPointer],
  );

  const createNewDraft = useCallback(
    async (name: string, snapshot: DraftWorkspaceSnapshot, brandKitId?: string | null): Promise<CarouselDraft> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const created = await repo.create({
          name,
          source: routeSource,
          pillar: snapshot.pillar,
          tone: snapshot.tone,
          aspectRatio: snapshot.aspectRatio,
          handle: snapshot.handle,
          headerTheme: snapshot.headerTheme,
          customFileName: snapshot.customFileName,
          brandKitId: brandKitId !== undefined ? brandKitId : activeDraft?.brandKitId ?? null,
          data: snapshot.data,
        });
        setActiveDraftPointer(created);
        setDrafts((prev) => sortDraftsByUpdatedDesc([created, ...prev.filter((item) => item.id !== created.id)]));
        showNotice(`Saved new draft "${created.name}".`);
        try {
          const list = await repo.list();
          setDrafts(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return created;
      } catch (err: unknown) {
        const mapped = toErrorState(err);
        setStoreError(mapped);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [activeDraft?.brandKitId, repo, routeSource, setActiveDraftPointer, showNotice],
  );

  const openDraftById = useCallback(
    async (id: string): Promise<CarouselDraft | null> => {
      setStoreError(null);
      try {
        const found = await repo.get(id);
        if (!found) {
          setStoreError({
            code: 'NOT_FOUND',
            message: 'That draft no longer exists in IndexedDB.',
          });
          await refreshDrafts();
          return null;
        }
        setActiveDraftPointer(found);
        showNotice(`Opened "${found.name}".`);
        return found;
      } catch (err: unknown) {
        setStoreError(toErrorState(err));
        return null;
      }
    },
    [refreshDrafts, repo, setActiveDraftPointer, showNotice],
  );

  const renameDraft = useCallback(
    async (id: string, nextName: string): Promise<CarouselDraft> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const updated = await repo.update(id, { name: nextName });
        setDrafts((prev) => {
          const next = prev.map((item) => (item.id === updated.id ? updated : item));
          return sortDraftsByUpdatedDesc(next);
        });
        if (activeDraft?.id === updated.id) {
          setActiveDraftPointer(updated);
        }
        showNotice(`Renamed draft to "${updated.name}".`);
        try {
          const list = await repo.list();
          setDrafts(list);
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
    [activeDraft?.id, repo, setActiveDraftPointer, showNotice],
  );

  const duplicateDraft = useCallback(
    async (id: string): Promise<CarouselDraft> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        const copy = await repo.duplicate(id);
        setDrafts((prev) =>
          sortDraftsByUpdatedDesc([copy, ...prev.filter((item) => item.id !== copy.id)]),
        );
        showNotice(`Duplicated as "${copy.name}".`);
        try {
          const list = await repo.list();
          setDrafts(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
        return copy;
      } catch (err: unknown) {
        setStoreError(toErrorState(err));
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [repo, showNotice],
  );

  const deleteDraft = useCallback(
    async (id: string, name?: string): Promise<void> => {
      setIsSaving(true);
      setStoreError(null);
      try {
        await repo.delete(id);
        setDrafts((prev) => prev.filter((item) => item.id !== id));
        if (activeDraft?.id === id) {
          setActiveDraftPointer(null);
        }
        showNotice(name ? `Deleted "${name}".` : 'Deleted draft.');
        try {
          const list = await repo.list();
          setDrafts(list);
        } catch (refreshErr: unknown) {
          setStoreError(toErrorState(refreshErr));
        }
      } catch (err: unknown) {
        setStoreError(toErrorState(err));
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [activeDraft?.id, repo, setActiveDraftPointer, showNotice],
  );

  const resetCorruptStore = useCallback(async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      await repo.clearAll();
      setActiveDraftPointer(null);
      setDrafts([]);
      setStoreError(null);
      showNotice('Draft store reset cleanly.');
      return true;
    } catch (err: unknown) {
      setStoreError(toErrorState(err));
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [repo, setActiveDraftPointer, showNotice]);

  return {
    drafts,
    activeDraft,
    isLoading,
    isSaving,
    storeError,
    isCorrupt: storeError?.code === 'CORRUPT',
    statusNotice,
    clearStoreError: () => setStoreError(null),
    refreshDrafts,
    updateActiveDraft,
    createNewDraft,
    attachBrandKitToActiveDraft,
    renameDraft,
    duplicateDraft,
    deleteDraft,
    openDraftById,
    resetCorruptStore,
    clearActiveDraft: () => setActiveDraftPointer(null),
  };
};
