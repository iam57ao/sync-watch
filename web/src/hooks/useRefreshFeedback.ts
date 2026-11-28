import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Manages manual refresh visual feedback with a minimum 360ms spin and 1.6s confirmation state,
 * while avoiding artificial delay on programmatic/initial loads.
 * Return `false` or throw from `loader` to suppress the "refreshed" confirmation state on failure.
 */
export function useRefreshFeedback(loader: (manual: boolean) => Promise<boolean | void>) {
  const [refreshing, setRefreshing] = useState(false);
  const [justRefreshed, setJustRefreshed] = useState(false);

  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const refreshingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const run = useCallback(async (manual = false) => {
    if (manual && refreshingRef.current) return;

    if (manual) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      refreshingRef.current = true;
      setJustRefreshed(false);
      setRefreshing(true);
    }

    try {
      const [result] = await Promise.all([
        loaderRef.current(manual),
        manual ? new Promise<void>((resolve) => window.setTimeout(resolve, 360)) : Promise.resolve(),
      ]);
      if (!mountedRef.current) return;
      if (manual && result !== false) {
        setJustRefreshed(true);
        timerRef.current = window.setTimeout(() => {
          if (mountedRef.current) {
            setJustRefreshed(false);
          }
          timerRef.current = null;
        }, 1600);
      }
    } finally {
      if (manual) {
        refreshingRef.current = false;
      }
      if (mountedRef.current) {
        setRefreshing(false);
      }
    }
  }, []);

  return { refreshing, justRefreshed, run };
}
