import type { PlayerRepository, PlayerState } from '../types/contracts';
import { BrowserPlayerRepository } from './BrowserPlayerRepository';

export interface AuthUser {
  id: string;
  username: string;
  githubLogin?: string | null;
  avatarUrl?: string | null;
}

export interface AuthResult {
  ok: boolean;
  user?: AuthUser;
  state?: PlayerState;
  error?: string;
}

export interface GithubDeviceStartResult {
  ok: boolean;
  deviceCode?: string;
  userCode?: string;
  verificationUri?: string;
  expiresIn?: number;
  interval?: number;
  error?: string;
}

export interface GithubDevicePollResult {
  ok: boolean;
  status: 'pending' | 'slow_down' | 'ok' | 'error';
  interval?: number;
  user?: AuthUser;
  state?: PlayerState;
  error?: string;
}

const TOKEN_STORAGE_KEY = 'sm-old-lobby:session-token:v1';

/**
 * Hybrid persistence & authentication repository for Cloudflare Workers + D1 SQLite.
 * - Authenticated accounts use D1 (`/api/player/state`) as the single source of truth
 *   so item quantities never diverge between browser storage and the database.
 * - Unauthenticated Guest mode & static GitHub Pages hosting use `BrowserPlayerRepository`.
 */
class NonRetryableSaveError extends Error {}

export interface CloudflareRepositoryOptions {
  localRepo?: BrowserPlayerRepository;
  apiBaseUrl?: string;
  maxSaveRetries?: number;
  retryDelayMs?: number;
}

export class CloudflarePlayerRepository implements PlayerRepository {
  private readonly localRepo: BrowserPlayerRepository;
  private readonly apiBaseUrl: string;
  private readonly maxSaveRetries: number;
  private readonly retryDelayMs: number;
  private sessionToken: string | null = null;
  private currentUser: AuthUser | null = null;
  private backendReachable: boolean | null = null;
  private sessionEpoch = 0;

  public constructor(
    localRepoOrOptions:
      | BrowserPlayerRepository
      | CloudflareRepositoryOptions = new BrowserPlayerRepository(),
    apiBaseUrl?: string,
  ) {
    if (localRepoOrOptions instanceof BrowserPlayerRepository) {
      this.localRepo = localRepoOrOptions;
      this.maxSaveRetries = 2;
      this.retryDelayMs = 150;
    } else {
      this.localRepo = localRepoOrOptions.localRepo ?? new BrowserPlayerRepository();
      apiBaseUrl = localRepoOrOptions.apiBaseUrl ?? apiBaseUrl;
      const rawRetries = localRepoOrOptions.maxSaveRetries;
      this.maxSaveRetries =
        typeof rawRetries === 'number' && Number.isFinite(rawRetries) && rawRetries >= 0
          ? Math.floor(rawRetries)
          : 2;
      const rawDelay = localRepoOrOptions.retryDelayMs;
      this.retryDelayMs =
        typeof rawDelay === 'number' && Number.isFinite(rawDelay) && rawDelay >= 0
          ? rawDelay
          : 150;
    }
    const envBase =
      typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env
        ?.VITE_API_BASE_URL;
    const rawBase =
      typeof apiBaseUrl === 'string'
        ? apiBaseUrl
        : typeof envBase === 'string'
          ? envBase
          : '';
    this.apiBaseUrl = rawBase.replace(/\/+$/, '');
    this.sessionToken = this.readStoredToken();
  }

  public getCurrentUser(): AuthUser | null {
    return this.currentUser;
  }

  public isAuthenticated(): boolean {
    return this.currentUser !== null;
  }

  public isBackendAvailable(): boolean {
    return this.backendReachable === true;
  }

  private readStoredToken(): string | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
    return null;
  }

  private storeToken(token: string | null): void {
    this.sessionToken = token;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (token) {
          window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
        } else {
          window.localStorage.removeItem(TOKEN_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private buildHeaders(extra: Record<string, string> = {}): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...extra,
    };
    if (this.sessionToken) {
      headers.Authorization = `Bearer ${this.sessionToken}`;
    }
    return headers;
  }

  private apiUrl(path: string): string {
    return `${this.apiBaseUrl}${path}`;
  }

  public async checkSession(): Promise<AuthUser | null> {
    if (
      typeof window !== 'undefined' &&
      window.location.hostname.endsWith('github.io') &&
      !this.apiBaseUrl
    ) {
      // Pure static GitHub Pages without external Worker API configured
      this.backendReachable = false;
      this.currentUser = null;
      return null;
    }

    try {
      const res = await fetch(this.apiUrl('/api/auth/me'), {
        method: 'GET',
        credentials: 'include',
        headers: this.buildHeaders(),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.backendReachable = false;
        return null;
      }

      this.backendReachable = true;
      if (!res.ok) {
        this.currentUser = null;
        return null;
      }

      const data = (await res.json()) as { user?: AuthUser };
      this.currentUser = data.user ?? null;
      return this.currentUser;
    } catch {
      this.backendReachable = false;
      this.currentUser = null;
      return null;
    }
  }

  public async register(
    username: string,
    password: string,
    initialState?: PlayerState,
  ): Promise<AuthResult> {
    try {
      const res = await fetch(this.apiUrl('/api/auth/register'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ username, password, initialState }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.backendReachable = false;
        return {
          ok: false,
          error:
            'Cloudflare Worker backend is not connected on this host. Play as Guest or deploy with wrangler.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        state?: PlayerState;
        error?: string;
      };

      if (!res.ok || !data.user) {
        return { ok: false, error: data.error ?? 'Failed to register account.' };
      }

      if (data.token) {
        this.storeToken(data.token);
      }
      this.sessionEpoch += 1;
      this.currentUser = data.user;
      return { ok: true, user: data.user, state: data.state };
    } catch {
      this.backendReachable = false;
      return {
        ok: false,
        error: 'Could not reach Cloudflare Worker backend.',
      };
    }
  }

  public async login(username: string, password: string): Promise<AuthResult> {
    try {
      const res = await fetch(this.apiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ username, password }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.backendReachable = false;
        return {
          ok: false,
          error:
            'Cloudflare Worker backend is not connected on this host. Play as Guest or deploy with wrangler.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
      };

      if (!res.ok || !data.user) {
        return { ok: false, error: data.error ?? 'Invalid username or password.' };
      }

      if (data.token) {
        this.storeToken(data.token);
      }
      this.sessionEpoch += 1;
      this.currentUser = data.user;
      return { ok: true, user: data.user };
    } catch {
      this.backendReachable = false;
      return {
        ok: false,
        error: 'Could not reach Cloudflare Worker backend.',
      };
    }
  }

  public async startGithubDeviceFlow(): Promise<GithubDeviceStartResult> {
    try {
      const res = await fetch(this.apiUrl('/api/auth/github/start'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.backendReachable = false;
        return {
          ok: false,
          error:
            'Cloudflare Worker backend is not connected on this host. Please try again later or deploy with wrangler.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        deviceCode?: string;
        userCode?: string;
        verificationUri?: string;
        expiresIn?: number;
        interval?: number;
        error?: string;
      };

      if (!res.ok || !data.deviceCode || !data.userCode || !data.verificationUri) {
        return {
          ok: false,
          error: data.error ?? 'Failed to start GitHub Device Flow.',
        };
      }

      return {
        ok: true,
        deviceCode: data.deviceCode,
        userCode: data.userCode,
        verificationUri: data.verificationUri,
        expiresIn: data.expiresIn,
        interval: data.interval,
      };
    } catch {
      this.backendReachable = false;
      return {
        ok: false,
        error: 'Could not reach Cloudflare Worker backend.',
      };
    }
  }

  public async pollGithubDeviceFlow(
    deviceCode: string,
  ): Promise<GithubDevicePollResult> {
    try {
      const res = await fetch(this.apiUrl('/api/auth/github/poll'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ deviceCode }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        this.backendReachable = false;
        return {
          ok: false,
          status: 'error',
          error: 'Cloudflare Worker backend is not connected on this host.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        ok?: boolean;
        status?: 'pending' | 'slow_down' | 'ok' | 'error';
        interval?: number;
        token?: string;
        user?: AuthUser;
        state?: PlayerState;
        error?: string;
      };

      if (data.status === 'pending') {
        return { ok: true, status: 'pending' };
      }

      if (data.status === 'slow_down') {
        return { ok: true, status: 'slow_down', interval: data.interval };
      }

      if (!res.ok || !data.user) {
        return {
          ok: false,
          status: 'error',
          error: data.error ?? 'GitHub authentication failed.',
        };
      }

      if (data.token) {
        this.storeToken(data.token);
      }
      this.sessionEpoch += 1;
      this.currentUser = data.user;
      return {
        ok: true,
        status: 'ok',
        user: data.user,
        state: data.state,
      };
    } catch {
      this.backendReachable = false;
      return {
        ok: false,
        status: 'error',
        error: 'Could not reach Cloudflare Worker backend.',
      };
    }
  }

  public async logout(): Promise<void> {
    this.sessionEpoch += 1;
    try {
      if (this.backendReachable) {
        await fetch(this.apiUrl('/api/auth/logout'), {
          method: 'POST',
          credentials: 'include',
          headers: this.buildHeaders(),
        });
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      this.storeToken(null);
      this.currentUser = null;
    }
  }

  public async loadPlayer(): Promise<PlayerState | null> {
    if (this.currentUser) {
      const res = await fetch(this.apiUrl('/api/player/state'), {
        method: 'GET',
        credentials: 'include',
        headers: this.buildHeaders(),
      });
      if (!res.ok) {
        throw new Error(`Failed to load account state (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as { state?: PlayerState | null };
      return data.state ?? null;
    }
    return this.localRepo.loadPlayer();
  }

  public async savePlayer(state: PlayerState): Promise<void> {
    if (this.currentUser) {
      const startEpoch = this.sessionEpoch;
      let lastError: Error | null = null;
      for (let attempt = 0; attempt <= this.maxSaveRetries; attempt += 1) {
        if (this.sessionEpoch !== startEpoch) {
          throw new Error('Session changed while saving account state.');
        }

        try {
          const res = await fetch(this.apiUrl('/api/player/state'), {
            method: 'PUT',
            credentials: 'include',
            headers: this.buildHeaders(),
            body: JSON.stringify({ state }),
          });
          if (this.sessionEpoch !== startEpoch) {
            throw new Error('Session changed while saving account state.');
          }
          if (res.ok) {
            return;
          }

          let message = `Failed to save account state (HTTP ${res.status}).`;
          try {
            const data = (await res.json()) as { error?: string };
            if (data.error) {
              message = data.error;
            }
          } catch {
            // Ignore non-JSON error body
          }

          // Do not retry deterministic 4xx client/validation rejections
          if (res.status >= 400 && res.status < 500) {
            throw new NonRetryableSaveError(message);
          }

          lastError = new Error(message);
        } catch (err) {
          if (err instanceof NonRetryableSaveError) {
            throw new Error(err.message);
          }
          if (this.sessionEpoch !== startEpoch) {
            throw new Error('Session changed while saving account state.');
          }
          lastError = err instanceof Error ? err : new Error(String(err));
        }

        if (attempt < this.maxSaveRetries && this.retryDelayMs > 0) {
          await new Promise((resolve) =>
            setTimeout(resolve, this.retryDelayMs * (attempt + 1)),
          );
        }
      }

      throw lastError ?? new Error('Failed to save account state.');
    }

    await this.localRepo.savePlayer(state);
  }

  public exportSnapshot(state: PlayerState): string {
    return this.localRepo.exportSnapshot(state);
  }
}
