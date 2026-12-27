import { useEffect, useRef } from "react";

/**
 * Calls `leave` once the component is really gone. StrictMode takes effects out and puts them straight back,
 * which must not abort a reply; so it waits a tick to see.
 */
export function useLeaving(leave: () => void, back?: () => void) {
  const latest = useRef({ leave, back });
  latest.current = { leave, back };
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    latest.current.back?.();
    return () => {
      here.current = false;
      queueMicrotask(() => {
        if (!here.current) latest.current.leave();
      });
    };
  }, []);
}
