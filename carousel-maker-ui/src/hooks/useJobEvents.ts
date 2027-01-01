import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  fetchCarouselJobById,
  subscribeToJobEvents,
  type CarouselJob,
  type JobStatusEvent,
} from '../services/instaApi';
import { isInFlightJobStatus, isTerminalSseStatus } from '../utils/queueHelpers';

export type JobStreamState = 'live' | 'fallback' | 'closed';

export interface LiveJobProgress {
  message: string;
  timestamp: string;
}

export interface UseJobEventsOptions {
  jobs: readonly CarouselJob[];
  onStatusEvent: (event: JobStatusEvent) => void;
  onJobHydrated: (job: CarouselJob) => void;
  onTerminalStatus?: (event: JobStatusEvent) => void;
  onJobDeleted?: (jobId: string) => void;
  enabled?: boolean;
}

export const useJobEvents = ({
  jobs,
  onStatusEvent,
  onJobHydrated,
  onTerminalStatus,
  onJobDeleted,
  enabled = true,
}: UseJobEventsOptions) => {
  const subscriptionsRef = useRef<Map<string, () => void>>(new Map());
  const fallbackIdsRef = useRef<Set<string>>(new Set());
  const fallbackControllersRef = useRef<Map<string, AbortController>>(new Map());
  const callbacksRef = useRef({ onStatusEvent, onJobHydrated, onTerminalStatus, onJobDeleted });

  useEffect(() => {
    callbacksRef.current = { onStatusEvent, onJobHydrated, onTerminalStatus, onJobDeleted };
  }, [onJobDeleted, onJobHydrated, onStatusEvent, onTerminalStatus]);

  const [streamStates, setStreamStates] = useState<Record<string, JobStreamState>>({});
  const [liveMessages, setLiveMessages] = useState<Record<string, LiveJobProgress>>({});
  const [fallbackErrors, setFallbackErrors] = useState<Record<string, string>>({});
  const [retryTick, setRetryTick] = useState(0);

  const inFlightKey = useMemo(
    () =>
      jobs
        .filter((job) => isInFlightJobStatus(job.status))
        .map((job) => job.jobId)
        .sort()
        .join(','),
    [jobs],
  );

  const abortFallbackFetch = useCallback((jobId: string) => {
    const controller = fallbackControllersRef.current.get(jobId);
    if (controller) {
      controller.abort();
      fallbackControllersRef.current.delete(jobId);
    }
  }, []);

  const retryStream = useCallback(
    (jobId: string) => {
      abortFallbackFetch(jobId);
      fallbackIdsRef.current.delete(jobId);
      const existing = subscriptionsRef.current.get(jobId);
      if (existing) {
        existing();
        subscriptionsRef.current.delete(jobId);
      }
      setFallbackErrors((prev) => {
        if (!(jobId in prev)) return prev;
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
      setStreamStates((prev) => {
        if (!(jobId in prev)) return prev;
        const next = { ...prev };
        delete next[jobId];
        return next;
      });
      setRetryTick((prev) => prev + 1);
    },
    [abortFallbackFetch],
  );

  useEffect(() => {
    const subs = subscriptionsRef.current;
    const fallbacks = fallbackIdsRef.current;
    const controllers = fallbackControllersRef.current;

    if (!enabled) {
      for (const unsub of subs.values()) unsub();
      subs.clear();
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
      fallbacks.clear();
      return;
    }

    const activeIds = new Set(inFlightKey ? inFlightKey.split(',') : []);

    // Tear down subscriptions & stale fallback states for jobs no longer in-flight
    for (const [id, unsub] of subs.entries()) {
      if (!activeIds.has(id)) {
        unsub();
        subs.delete(id);
      }
    }
    const staleFallbackIds: string[] = [];
    for (const id of fallbacks) {
      if (!activeIds.has(id)) {
        fallbacks.delete(id);
        abortFallbackFetch(id);
        staleFallbackIds.push(id);
      }
    }
    if (staleFallbackIds.length > 0) {
      setFallbackErrors((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const id of staleFallbackIds) {
          if (id in next) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    for (const jobId of activeIds) {
      if (subs.has(jobId) || fallbacks.has(jobId)) continue;

      setStreamStates((prev) => (prev[jobId] === 'live' ? prev : { ...prev, [jobId]: 'live' }));
      setFallbackErrors((prev) => {
        if (!(jobId in prev)) return prev;
        const next = { ...prev };
        delete next[jobId];
        return next;
      });

      const unsub = subscribeToJobEvents(jobId, {
        onStatus: (event) => {
          setLiveMessages((prev) => ({
            ...prev,
            [event.jobId]: { message: event.message, timestamp: event.timestamp },
          }));
          callbacksRef.current.onStatusEvent(event);
          if (isTerminalSseStatus(event.status)) {
            subs.delete(event.jobId);
            fallbacks.delete(event.jobId);
            abortFallbackFetch(event.jobId);
            setStreamStates((prev) => ({ ...prev, [event.jobId]: 'closed' }));
            setFallbackErrors((prev) => {
              if (!(event.jobId in prev)) return prev;
              const next = { ...prev };
              delete next[event.jobId];
              return next;
            });
            callbacksRef.current.onTerminalStatus?.(event);
          }
        },
        onDeleted: (deletedJobId) => {
          subs.delete(deletedJobId);
          fallbacks.delete(deletedJobId);
          abortFallbackFetch(deletedJobId);
          setStreamStates((prev) => ({ ...prev, [deletedJobId]: 'closed' }));
          setFallbackErrors((prev) => {
            if (!(deletedJobId in prev)) return prev;
            const next = { ...prev };
            delete next[deletedJobId];
            return next;
          });
          callbacksRef.current.onJobDeleted?.(deletedJobId);
        },
        onError: () => {
          subs.delete(jobId);
          fallbacks.add(jobId);
          abortFallbackFetch(jobId);

          const controller = new AbortController();
          controllers.set(jobId, controller);

          setStreamStates((prev) => ({ ...prev, [jobId]: 'fallback' }));
          setFallbackErrors((prev) => ({
            ...prev,
            [jobId]: 'Live stream interrupted — refreshing via HTTP…',
          }));

          void fetchCarouselJobById(jobId, { signal: controller.signal })
            .then((fresh) => {
              if (controller.signal.aborted || controllers.get(jobId) !== controller) return;
              controllers.delete(jobId);
              callbacksRef.current.onJobHydrated(fresh);
              if (isTerminalSseStatus(fresh.status)) {
                fallbacks.delete(jobId);
                setStreamStates((prev) => ({ ...prev, [jobId]: 'closed' }));
                setFallbackErrors((prev) => {
                  if (!(jobId in prev)) return prev;
                  const next = { ...prev };
                  delete next[jobId];
                  return next;
                });
              } else {
                setFallbackErrors((prev) => ({
                  ...prev,
                  [jobId]: 'Live stream interrupted — refreshed via HTTP.',
                }));
              }
            })
            .catch(() => {
              if (controller.signal.aborted || controllers.get(jobId) !== controller) return;
              controllers.delete(jobId);
              setFallbackErrors((prev) => ({
                ...prev,
                [jobId]: 'Live stream interrupted and fallback refresh failed.',
              }));
            });
        },
      });

      subs.set(jobId, unsub);
    }
  }, [abortFallbackFetch, enabled, inFlightKey, retryTick]);

  useEffect(() => {
    const subs = subscriptionsRef.current;
    const fallbacks = fallbackIdsRef.current;
    const controllers = fallbackControllersRef.current;
    return () => {
      for (const unsub of subs.values()) {
        unsub();
      }
      subs.clear();
      for (const controller of controllers.values()) {
        controller.abort();
      }
      controllers.clear();
      fallbacks.clear();
    };
  }, []);

  return {
    streamStates,
    liveMessages,
    fallbackErrors,
    retryStream,
  };
};
