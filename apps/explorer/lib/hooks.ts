"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface Async<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Fetches once (and again every `pollMs` when set); keeps the previous data while refreshing. */
export function useAsync<T>(fetcher: () => Promise<T>, deps: unknown[], pollMs?: number): Async<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  const alive = useRef(true);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    alive.current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      try {
        const data = await fetcher();
        if (alive.current) setState({ data, error: null, loading: false });
      } catch (error) {
        if (alive.current) setState((prev) => ({ data: prev.data, error: error instanceof Error ? error.message : String(error), loading: false }));
      } finally {
        if (alive.current && pollMs) timer = setTimeout(run, document.visibilityState === "hidden" ? pollMs * 4 : pollMs);
      }
    };
    void run();
    return () => {
      alive.current = false;
      if (timer) clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, pollMs]);

  return { ...state, reload };
}

/** Cursor pagination: accumulates pages, exposes loadMore. */
export function usePaged<T>(fetcher: (cursor: string | null) => Promise<{ items: T[]; nextCursor: string | null; total?: number }>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [total, setTotal] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const generation = useRef(0);

  const load = useCallback(
    async (next: string | null, replace: boolean) => {
      const gen = ++generation.current;
      setLoading(true);
      try {
        const page = await fetcher(next);
        if (gen !== generation.current) return;
        setItems((prev) => (replace ? page.items : [...prev, ...page.items]));
        setCursor(page.nextCursor);
        setDone(page.nextCursor === null);
        if (page.total !== undefined) setTotal(page.total);
        setError(null);
      } catch (e) {
        if (gen !== generation.current) return;
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (gen === generation.current) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    deps,
  );

  useEffect(() => {
    setItems([]);
    setCursor(null);
    setDone(false);
    void load(null, true);
  }, [load]);

  return { items, total, loading, error, done, loadMore: () => (cursor ? load(cursor, false) : undefined), reload: () => load(null, true) };
}

export function useNow(intervalMs = 10_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
