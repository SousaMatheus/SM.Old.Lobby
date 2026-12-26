import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startVersionWatcher } from '../../src/network';
import type { D1DatabaseLike } from '../../worker/db';
import { handleApiRequest, type WorkerEnv } from '../../worker/index';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeFakeEnv(version?: WorkerEnv['VERSION']): WorkerEnv {
  return {
    DB: {
      prepare: () => {
        throw new Error('DB should not be called by /api/version');
      },
    } as unknown as D1DatabaseLike,
    VERSION: version,
  };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}

describe('GET /api/version', () => {
  it('returns VERSION metadata id and timestamp with Cache-Control: no-store', async () => {
    const req = new Request('https://sm-old-lobby.example/api/version', {
      method: 'GET',
    });
    const res = await handleApiRequest(
      req,
      makeFakeEnv({ id: 'ver-123', timestamp: '2026-12-26T17:00:00Z' }),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      version: 'ver-123',
      timestamp: '2026-12-26T17:00:00Z',
    });
  });

  it('falls back to dev and null timestamp when VERSION binding is absent', async () => {
    const req = new Request('https://sm-old-lobby.example/api/version', {
      method: 'GET',
    });
    const res = await handleApiRequest(req, makeFakeEnv(undefined));

    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      version: 'dev',
      timestamp: null,
    });
  });
});

describe('startVersionWatcher', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('detects a newly deployed version on poll and stops notifying afterward', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v1' }))
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v1' }))
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v2' }))
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v3' }));

    const onUpdateAvailable = vi.fn();
    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 1000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUpdateAvailable).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).toHaveBeenCalledWith('v2');

    // Polling should stop after update notification
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    watcher.stop();
  });

  it('ignores dev version on startup and does not poll', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ version: 'dev' }));
    const onUpdateAvailable = vi.fn();

    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 1000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(5000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).not.toHaveBeenCalled();
    watcher.stop();
  });

  it('gracefully no-ops when initial fetch fails or returns non-OK', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('Offline'));
    const onUpdateAvailable = vi.fn();

    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 1000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(5000);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).not.toHaveBeenCalled();
    watcher.stop();
  });

  it('ignores failed poll fetches and continues checking', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v1' }))
      .mockRejectedValueOnce(new Error('Network blip'))
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v2' }));
    const onUpdateAvailable = vi.fn();

    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 1000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    await vi.advanceTimersByTimeAsync(1000);
    expect(onUpdateAvailable).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1000);
    expect(onUpdateAvailable).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).toHaveBeenCalledWith('v2');
    watcher.stop();
  });

  it('checks for updates on visibilitychange when tab becomes visible', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v1' }))
      .mockResolvedValueOnce(makeJsonResponse({ version: 'v2' }));
    const onUpdateAvailable = vi.fn();

    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 60_000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onUpdateAvailable).toHaveBeenCalledWith('v2');
    watcher.stop();
  });

  it('stops polling and removes visibility listener on stop()', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ version: 'v1' }));
    const onUpdateAvailable = vi.fn();

    const watcher = startVersionWatcher({
      onUpdateAvailable,
      pollIntervalMs: 1000,
      fetchImpl: fetchMock,
    });

    await flushMicrotasks();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    watcher.stop();

    await vi.advanceTimersByTimeAsync(5000);
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onUpdateAvailable).not.toHaveBeenCalled();
  });
});
