'use client';

const CHUNK_RELOAD_TS_KEY = 'ncert_plus_version_reload_ts';
const RELOAD_COOLDOWN_MS = 15_000;

const VERSION_ERROR_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [\w-]+ failed/i,
  /Loading CSS chunk [\w-]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Cannot read properties of undefined \(reading '(call|default)'\)/i,
  /Unexpected token '<'/i,
  /Failed to find Server Action/i,
  /Failed to execute '(insertBefore|removeChild)' on 'Node'/i,
];

/**
 * Detects runtime errors caused by a browser/PWA holding stale JS/CSS chunks
 * or an outdated build manifest right after a new app version is published.
 */
export function isVersionOrChunkError(error: unknown): boolean {
  if (!error) return false;
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : String(error);

  const combined = `${name} ${message}`;
  return VERSION_ERROR_PATTERNS.some((pattern) => pattern.test(combined));
}

/**
 * Clears Service Worker caches and nudges any registered SW to check for the
 * newly deployed build before reloading, bounded by a short timeout so UI never stalls.
 */
export async function clearStaleAppCaches(): Promise<void> {
  if (typeof window === 'undefined') return;

  const tasks: Promise<unknown>[] = [];

  if ('caches' in window) {
    tasks.push(
      window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((key) => window.caches.delete(key))))
        .catch(() => undefined),
    );
  }

  if ('serviceWorker' in navigator) {
    tasks.push(
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) =>
          Promise.all(
            regs.map((reg) => {
              if (reg.waiting) {
                try {
                  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                } catch {
                  // Ignore postMessage failure
                }
              }
              return reg.update().catch(() => undefined);
            }),
          ),
        )
        .catch(() => undefined),
    );
  }

  await Promise.race([
    Promise.allSettled(tasks),
    new Promise((resolve) => setTimeout(resolve, 450)),
  ]);
}

/**
 * Seamlessly reloads the page ONCE (15-second cooldown guard) when a new app
 * deployment invalidates cached chunks. Returns true if a reload was initiated.
 */
export async function triggerSeamlessVersionReload(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_TS_KEY);
    const lastTs = raw ? Number(raw) : 0;
    if (lastTs && Date.now() - lastTs < RELOAD_COOLDOWN_MS) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_TS_KEY, String(Date.now()));
  } catch {
    // Proceed even if sessionStorage is unavailable
  }

  await clearStaleAppCaches();
  window.location.reload();
  return true;
}

/**
 * Forces a clean reload initiated explicitly by the user (e.g. clicking "Refresh").
 */
export async function forceCleanWorkspaceReload(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(CHUNK_RELOAD_TS_KEY);
  } catch {
    // Ignore storage access errors
  }
  await clearStaleAppCaches();
  window.location.reload();
}
