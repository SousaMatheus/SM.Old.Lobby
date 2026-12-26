export interface VersionPayload {
  version: string;
  timestamp?: string | null;
}

export interface VersionWatcherOptions {
  onUpdateAvailable: (newVersion: string) => void;
  endpoint?: string;
  pollIntervalMs?: number;
  fetchImpl?: typeof fetch;
}

export interface VersionWatcherHandle {
  stop: () => void;
}

const DEFAULT_ENDPOINT = '/api/version';
const DEFAULT_POLL_INTERVAL_MS = 60_000;

async function fetchVersion(
  fetchImpl: typeof fetch,
  endpoint: string,
): Promise<string | null> {
  try {
    const response = await fetchImpl(endpoint, { cache: 'no-store' });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<VersionPayload>;
    if (typeof data.version !== 'string') return null;
    const trimmed = data.version.trim();
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * Polls `/api/version` to detect newly deployed Worker versions without
 * disrupting the player's current session. Silently no-ops when running
 * locally without the Worker API, on fetch failures, or when version is `'dev'`.
 */
export function startVersionWatcher(
  options: VersionWatcherOptions,
): VersionWatcherHandle {
  const endpoint = options.endpoint ?? DEFAULT_ENDPOINT;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);

  let stopped = false;
  let notified = false;
  let inFlight = false;
  let initialVersion: string | null = null;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let visibilityAttached = false;

  const stop = (): void => {
    stopped = true;
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
    if (visibilityAttached && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      visibilityAttached = false;
    }
  };

  const checkForUpdate = async (): Promise<void> => {
    if (stopped || notified || inFlight || !fetchImpl || initialVersion === null) {
      return;
    }
    inFlight = true;
    try {
      const nextVersion = await fetchVersion(fetchImpl, endpoint);
      if (stopped || notified || nextVersion === null || nextVersion === 'dev') {
        return;
      }
      if (nextVersion !== initialVersion) {
        notified = true;
        stop();
        options.onUpdateAvailable(nextVersion);
      }
    } finally {
      inFlight = false;
    }
  };

  const handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && !document.hidden) {
      void checkForUpdate();
    }
  };

  if (fetchImpl) {
    void (async () => {
      const version = await fetchVersion(fetchImpl, endpoint);
      if (stopped || version === null || version === 'dev') {
        return;
      }
      initialVersion = version;
      intervalId = setInterval(() => {
        void checkForUpdate();
      }, pollIntervalMs);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
        visibilityAttached = true;
      }
    })();
  }

  return { stop };
}
