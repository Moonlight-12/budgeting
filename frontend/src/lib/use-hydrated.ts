import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * False during server render and hydration, true afterwards. Use it to gate
 * output that depends on the browser (today's date, time zone, localStorage)
 * so the first client render matches the server HTML.
 */
export function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}
