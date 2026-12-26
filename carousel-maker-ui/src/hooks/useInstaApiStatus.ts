import { useCallback, useEffect, useRef, useState } from 'react';
import { getInstaApiBaseUrl } from '../services/instaApi.ts';

export interface UseInstaApiStatusOptions {
  baseUrl?: string;
  timeoutMs?: number;
  enabled?: boolean;
}

const DEFAULT_HEALTH_TIMEOUT_MS = 3000;

export const probeInstaApiReachable = async (
  options: {
    baseUrl?: string;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
    signal?: AbortSignal;
  } = {},
): Promise<boolean> => {
  if (options.signal?.aborted) {
    return false;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  const fetchFn = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchFn) return true;

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(
    () => controller.abort(),
    options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS,
  );

  const forwardAbort = () => controller.abort();
  options.signal?.addEventListener('abort', forwardAbort);

  try {
    const url = `${getInstaApiBaseUrl(options.baseUrl)}/api/v1/carousels`;
    await fetchFn(url, {
      method: 'GET',
      signal: controller.signal,
    });
    // Any HTTP response means the API host is reachable (even 4xx/5xx auth/server statuses).
    return true;
  } catch {
    return false;
  } finally {
    globalThis.clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', forwardAbort);
  }
};

export const useInstaApiStatus = ({
  baseUrl,
  timeoutMs = DEFAULT_HEALTH_TIMEOUT_MS,
  enabled = true,
}: UseInstaApiStatusOptions = {}) => {
  const [isOffline, setIsOffline] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const activeProbeRef = useRef<AbortController | null>(null);

  const cancelActiveProbe = useCallback(() => {
    if (activeProbeRef.current) {
      activeProbeRef.current.abort();
      activeProbeRef.current = null;
    }
  }, []);

  const checkReachability = useCallback(async () => {
    if (!enabled) return;
    cancelActiveProbe();
    const controller = new AbortController();
    activeProbeRef.current = controller;
    setIsChecking(true);
    try {
      const reachable = await probeInstaApiReachable({
        baseUrl,
        timeoutMs,
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeProbeRef.current !== controller) return;
      setIsOffline(!reachable);
      if (reachable) {
        setIsDismissed(false);
      }
    } finally {
      if (activeProbeRef.current === controller) {
        activeProbeRef.current = null;
        setIsChecking(false);
      }
    }
  }, [baseUrl, cancelActiveProbe, enabled, timeoutMs]);

  useEffect(() => {
    if (!enabled) return;
    void checkReachability();

    const handleOnline = () => {
      void checkReachability();
    };
    const handleOffline = () => {
      cancelActiveProbe();
      setIsChecking(false);
      setIsOffline(true);
      setIsDismissed(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      cancelActiveProbe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [cancelActiveProbe, checkReachability, enabled]);

  return {
    isApiOffline: isOffline && !isDismissed,
    isCheckingApi: isChecking,
    recheckApi: () => {
      setIsDismissed(false);
      return checkReachability();
    },
    dismissApiOffline: () => setIsDismissed(true),
  };
};
