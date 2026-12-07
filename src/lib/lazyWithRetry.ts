import { lazy, type ComponentType } from "react";

const RELOAD_KEY = "chunk-reload-at";

/**
 * Wraps React.lazy so that a failed dynamic import (usually a stale chunk after
 * a new deploy) retries once and then force-reloads the page instead of showing
 * a blank screen.
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      // Retry once - transient network hiccup.
      try {
        return await factory();
      } catch {
        const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
        if (Date.now() - last > 10000) {
          sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
          window.location.reload();
          // Keep Suspense pending while the page reloads.
          return await new Promise<{ default: T }>(() => {});
        }
        throw err;
      }
    }
  });
}
