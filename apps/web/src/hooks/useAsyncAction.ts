/**
 * useAsyncAction — wrap an async handler so it auto-disables while in flight.
 *
 * The "feels buggy" pattern this kills: a Save / Publish / Delete button
 * that fires its handler immediately on click, with no `disabled` state
 * during the async call, so double-clicks fire the request twice.
 *
 * Usage
 * -----
 *     const publish = useAsyncAction(() => vm.publishProduct(p, true));
 *
 *     <button
 *       onClick={publish.run}
 *       disabled={publish.busy}
 *     >
 *       {publish.busy ? "Publishing…" : "Publish"}
 *     </button>
 *
 * The hook also auto-cancels updates if the component unmounts mid-flight,
 * so a slow API call can't write into a torn-down React tree.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type AsyncAction<T extends unknown[]> = {
  /** True while the handler is in-flight. Bind to a button's `disabled`. */
  busy: boolean;
  /** Last error thrown by the handler, if any. Cleared on the next run. */
  error: Error | null;
  /** Invoke the handler. Subsequent calls while `busy` are ignored. */
  run: (...args: T) => Promise<void>;
};

export function useAsyncAction<T extends unknown[]>(
  handler: (...args: T) => Promise<unknown>,
): AsyncAction<T> {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  /* Guard against state updates after unmount — long-running handlers can
     resolve after the user has navigated away, and React will warn (or
     worse, throw) if we setState on a torn-down component. */
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  /* Keep the handler ref live so callers can pass a new closure on every
     render (the common pattern with VM actions) without us re-firing or
     stale-closing the latest version. */
  const handlerRef = useRef(handler);
  useEffect(() => { handlerRef.current = handler; }, [handler]);

  const run = useCallback(async (...args: T) => {
    if (!mounted.current) return;
    /* Drop double-clicks while the previous run is still in flight. */
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await handlerRef.current(...args);
    } catch (err) {
      if (mounted.current) setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }, [busy]);

  return { busy, error, run };
}
