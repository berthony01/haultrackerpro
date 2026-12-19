import { lazy, type ComponentType } from 'react';

/**
 * Shared stale-chunk recovery for every lazy-loaded surface.
 *
 * Root cause (Dec 19 2026): the driver dashboard lazy-loads its tabs
 * (Opportunities included) with plain React.lazy, while only a few
 * top-level routes used a one-shot chunk retry. A tab left open across
 * a deploy holds old chunk filenames; the first click on Opportunities
 * then fails to fetch a chunk that no longer exists and the error
 * boundary shows "Something went wrong" until a manual reload.
 *
 * Recovery, in order:
 *  1. Retry the import once after a short delay (transient network).
 *  2. If it still fails with a chunk-load error, reload the page once
 *     so the browser picks up the current build, keeping the Suspense
 *     fallback up while it reloads.
 *  3. Never loop: the reload is gated by a sessionStorage timestamp.
 *     A second failure inside the guard window is thrown to the error
 *     boundary instead of reloading again. A successful load clears
 *     the guard, so a later deploy in the same tab can recover again.
 * Non-chunk errors are never retried or reloaded; they throw as before.
 */

const RELOAD_GUARD_MS = 120_000;
const RETRY_DELAY_MS = 350;

export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  const name = typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name ?? '') : '';
  if (name === 'ChunkLoadError') return true;
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return /loading chunk|failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|unable to preload css/i.test(
    message,
  );
}

interface ChunkRetryDeps {
  reload: () => void;
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  delay: (ms: number) => Promise<void>;
  now: () => number;
}

function defaultDeps(): ChunkRetryDeps {
  let storage: ChunkRetryDeps['storage'] = null;
  try {
    storage = window.sessionStorage;
  } catch {
    storage = null;
  }
  return {
    reload: () => window.location.reload(),
    storage,
    delay: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
  };
}

export async function loadWithChunkRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  key: string,
  deps: ChunkRetryDeps = defaultDeps(),
): Promise<{ default: T }> {
  const flag = `lwr:${key}`;
  const clearGuard = () => {
    try {
      deps.storage?.removeItem(flag);
    } catch {
      /* storage unavailable: nothing to clear */
    }
  };

  try {
    const mod = await factory();
    clearGuard();
    return mod;
  } catch (firstErr) {
    if (!isChunkLoadError(firstErr)) throw firstErr;
    await deps.delay(RETRY_DELAY_MS);
    try {
      const mod = await factory();
      clearGuard();
      return mod;
    } catch (secondErr) {
      if (!isChunkLoadError(secondErr)) throw secondErr;
      // Stale chunk: one guarded reload to pick up the current build.
      // Without storage we cannot prove we have not already reloaded,
      // so fail closed to the error boundary (which offers Reload).
      if (!deps.storage) throw secondErr;
      let lastReload = 0;
      try {
        lastReload = Number(deps.storage.getItem(flag)) || 0;
        if (deps.now() - lastReload < RELOAD_GUARD_MS) throw secondErr;
        deps.storage.setItem(flag, String(deps.now()));
      } catch (guardErr) {
        if (guardErr === secondErr) throw secondErr;
        throw secondErr;
      }
      deps.reload();
      // Never resolves: Suspense keeps the fallback up during reload.
      return new Promise<{ default: T }>(() => {});
    }
  }
}

export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  key: string,
) {
  return lazy(() => loadWithChunkRetry(factory, key));
}
