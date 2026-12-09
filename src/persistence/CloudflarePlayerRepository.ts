import type { PlayerRepository, PlayerState } from '../types/contracts';
import { BrowserPlayerRepository } from './BrowserPlayerRepository';

export interface AuthUser {
  id: string;
  username: string;
}

export interface AuthResult {
  ok: boolean;
  user?: AuthUser;
  error?: string;
}

const TOKEN_STORAGE_KEY = 'sm-old-lobby:session-token:v1';

/**
 * Hybrid persistence & authentication repository for Cloudflare Workers + D1 SQLite.
 * - Uses same-origin `/api/*` when hosted on Cloudflare Workers, or `VITE_API_BASE_URL` if set.
 * - Always mirrors locally via `BrowserPlayerRepository` (IndexedDB + localStorage) so
 *   static GitHub Pages hosting and Guest mode work seamlessly with zero console errors.
 */
export class CloudflarePlayerRepository implements PlayerRepository {
  private readonly localRepo: BrowserPlayerRepository;
  private readonly apiBaseUrl: string;
  private sessionToken: string | null = null;
  private currentUser: AuthUser | null = null;
  private backendReachable: boolean | null = null;

  public constructor(localRepo = new BrowserPlayerRepository(), apiBaseUrl?: string) {
    this.localRepo = localRepo;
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
        error?: string;
      };

      if (!res.ok || !data.user) {
        return { ok: false, error: data.error ?? 'Failed to register account.' };
      }

      if (data.token) {
        this.storeToken(data.token);
      }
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

  public async logout(): Promise<void> {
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
      try {
        const res = await fetch(this.apiUrl('/api/player/state'), {
          method: 'GET',
          credentials: 'include',
          headers: this.buildHeaders(),
        });
        if (res.ok) {
          const data = (await res.json()) as { state?: PlayerState | null };
          if (data.state) {
            await this.localRepo.savePlayer(data.state);
            return data.state;
          }
        }
      } catch {
        // Fall back to local cache
      }
    }
    return this.localRepo.loadPlayer();
  }

  public async savePlayer(state: PlayerState): Promise<void> {
    await this.localRepo.savePlayer(state);

    if (this.currentUser) {
      try {
        await fetch(this.apiUrl('/api/player/state'), {
          method: 'PUT',
          credentials: 'include',
          headers: this.buildHeaders(),
          body: JSON.stringify({ state }),
        });
      } catch {
        // Local mirror already persisted safely
      }
    }
  }

  public exportSnapshot(state: PlayerState): string {
    return this.localRepo.exportSnapshot(state);
  }
}
