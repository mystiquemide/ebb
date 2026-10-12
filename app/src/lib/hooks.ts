import { useCallback, useEffect, useRef, useState } from "react";
import { friendlyError } from "./errors";

export type Route =
  | { name: "landing" }
  | { name: "new" }
  | { name: "order"; id: string }
  | { name: "orders" }
  | { name: "how" }
  | { name: "notfound" };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, "").replace(/^\//, "");
  if (path === "") return { name: "landing" };
  if (path === "new") return { name: "new" };
  if (path === "orders") return { name: "orders" };
  if (path === "how-it-works") return { name: "how" };
  const m = /^order\/([^/]+)$/.exec(path);
  if (m) {
    try {
      return { name: "order", id: decodeURIComponent(m[1]) };
    } catch {
      return { name: "notfound" };
    }
  }
  return { name: "notfound" };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

/** Sets the browser tab title for the current page. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

export interface Loaded<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/**
 * Runs load() on mount, on reload(), and every pollMs while shouldPoll(data) is true.
 * Keeps the last good data when a later call fails.
 */
export function useLoader<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
  options: { pollMs?: number; shouldPoll?: (data: T | undefined) => boolean } = {},
): Loaded<T> {
  const [state, setState] = useState<{ data: T | undefined; error: string | null; loading: boolean }>({
    data: undefined,
    error: null,
    loading: true,
  });
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const optRef = useRef(options);
  optRef.current = options;
  const dataRef = useRef<T | undefined>(undefined);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let alive = true;
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        const data = await loadRef.current();
        dataRef.current = data;
        if (alive) setState({ data, error: null, loading: false });
      } catch (err) {
        if (alive) setState((s) => ({ ...s, error: friendlyError(err), loading: false }));
      } finally {
        busy = false;
      }
    };
    setState((s) => ({ ...s, loading: true }));
    void run();
    const pollMs = optRef.current.pollMs ?? 0;
    const timer =
      pollMs > 0
        ? window.setInterval(() => {
            const should = optRef.current.shouldPoll;
            if (!should || should(dataRef.current)) void run();
          }, pollMs)
        : undefined;
    return () => {
      alive = false;
      if (timer !== undefined) window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);

  return { data: state.data, error: state.error, loading: state.loading, reload };
}
