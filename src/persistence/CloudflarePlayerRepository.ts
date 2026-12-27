import type { PlayerRepository, PlayerState, ResourceItemId } from '../types/contracts';
import { PERSISTENCE_SCHEMA_VERSION } from './RemoteDatabasePlayerRepository';

export interface ShopTransactionResult {
  ok: boolean;
  state?: PlayerState;
  gpDelta?: number;
  message?: string;
  error?: string;
  status?: number;
}

export class SessionRevokedError extends Error {
  public constructor(message = 'Sua conta foi aberta em outro dispositivo.') {
    super(message);
    this.name = 'SessionRevokedError';
  }
}

export class SessionIdleExpiredError extends Error {
  public constructor(
    message = 'Sua sessão foi encerrada após 35 minutos de inatividade. Entre novamente para continuar sua aventura.',
  ) {
    super(message);
    this.name = 'SessionIdleExpiredError';
  }
}

export class StateConflictError extends Error {
  public constructor(
    message = 'O progresso foi atualizado em outro dispositivo. Recarregue para sincronizar.',
  ) {
    super(message);
    this.name = 'StateConflictError';
  }
}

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
  idleExpiresAt?: number;
  serverNowMs?: number;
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
const PENDING_LOGOUT_STORAGE_KEY = 'sm-old-lobby:pending-logout:v1';

class NonRetryableSaveError extends Error {}

export interface CloudflareRepositoryOptions {
  apiBaseUrl?: string;
  maxSaveRetries?: number;
  retryDelayMs?: number;
}

/**
 * Authentication & persistence repository for Cloudflare Workers + D1 SQLite.
 * Uses `/api/player/state` (D1) as the sole source of truth for player state.
 * Only the client session credential token is stored in `localStorage`.
 */
export class CloudflarePlayerRepository implements PlayerRepository {
  private readonly apiBaseUrl: string;
  private readonly maxSaveRetries: number;
  private readonly retryDelayMs: number;
  private sessionToken: string | null = null;
  private currentUser: AuthUser | null = null;
  private backendReachable: boolean | null = null;
  private sessionEpoch = 0;

  public constructor(options: CloudflareRepositoryOptions = {}) {
    const rawRetries = options.maxSaveRetries;
    this.maxSaveRetries =
      typeof rawRetries === 'number' && Number.isFinite(rawRetries) && rawRetries >= 0
        ? Math.floor(rawRetries)
        : 2;
    const rawDelay = options.retryDelayMs;
    this.retryDelayMs =
      typeof rawDelay === 'number' && Number.isFinite(rawDelay) && rawDelay >= 0
        ? rawDelay
        : 150;

    const envBase =
      typeof import.meta !== 'undefined' &&
      (import.meta as { env?: Record<string, string | undefined> }).env
        ?.VITE_API_BASE_URL;
    const rawBase =
      typeof options.apiBaseUrl === 'string'
        ? options.apiBaseUrl
        : typeof envBase === 'string'
          ? envBase
          : '';
    this.apiBaseUrl = rawBase.replace(/\/+$/, '');
    this.sessionToken = this.readStoredToken();
  }

  public getCurrentUser(): AuthUser | null {
    return this.currentUser;
  }

  public getSessionToken(): string | null {
    return this.sessionToken;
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

  private hasPendingLogout(): boolean {
    try {
      return (
        typeof window !== 'undefined' &&
        Boolean(window.localStorage?.getItem(PENDING_LOGOUT_STORAGE_KEY))
      );
    } catch {
      return false;
    }
  }

  private setPendingLogout(pending: boolean): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (pending) {
          window.localStorage.setItem(PENDING_LOGOUT_STORAGE_KEY, '1');
        } else {
          window.localStorage.removeItem(PENDING_LOGOUT_STORAGE_KEY);
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public async checkSession(): Promise<AuthUser | null> {
    if (this.hasPendingLogout()) {
      try {
        const res = await fetch(this.apiUrl('/api/auth/logout'), {
          method: 'POST',
          credentials: 'include',
          headers: this.buildHeaders(),
        });
        if (res.ok) {
          this.setPendingLogout(false);
        }
      } catch {
        // Keep pending logout flag until server confirms or user explicitly logs in
      }
      this.storeToken(null);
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
        this.currentUser = null;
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
            'Cloudflare Worker backend is not connected on this host. Please try again later or deploy with wrangler.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        state?: PlayerState;
        error?: string;
        idleExpiresAt?: number;
        serverNowMs?: number;
      };

      if (!res.ok || !data.user) {
        return { ok: false, error: data.error ?? 'Failed to register account.' };
      }

      this.setPendingLogout(false);
      if (data.token) {
        this.storeToken(data.token);
      }
      this.sessionEpoch += 1;
      this.currentUser = data.user;
      return {
        ok: true,
        user: data.user,
        state: data.state,
        idleExpiresAt: data.idleExpiresAt,
        serverNowMs: data.serverNowMs,
      };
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
            'Cloudflare Worker backend is not connected on this host. Please try again later or deploy with wrangler.',
        };
      }

      this.backendReachable = true;
      const data = (await res.json()) as {
        user?: AuthUser;
        token?: string;
        error?: string;
        idleExpiresAt?: number;
        serverNowMs?: number;
      };

      if (!res.ok || !data.user) {
        return { ok: false, error: data.error ?? 'Invalid username or password.' };
      }

      this.setPendingLogout(false);
      if (data.token) {
        this.storeToken(data.token);
      }
      this.sessionEpoch += 1;
      this.currentUser = data.user;
      return {
        ok: true,
        user: data.user,
        idleExpiresAt: data.idleExpiresAt,
        serverNowMs: data.serverNowMs,
      };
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

      this.setPendingLogout(false);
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

  public async reportActivity(): Promise<{
    ok: boolean;
    idleExpired?: boolean;
    idleExpiresAt?: number;
    serverNowMs?: number;
  }> {
    if (!this.currentUser || !this.backendReachable) {
      return { ok: false };
    }
    try {
      const res = await fetch(this.apiUrl('/api/session/activity'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
      });
      if (res.status === 401) {
        let code: string | undefined;
        try {
          const body = (await res.json()) as { code?: string };
          code = body.code;
        } catch {
          // Ignore non-JSON body
        }
        return { ok: false, idleExpired: code === 'session_idle_expired' };
      }
      if (!res.ok) {
        return { ok: false };
      }
      const data = (await res.json()) as {
        idleExpiresAt?: number;
        serverNowMs?: number;
      };
      return {
        ok: true,
        idleExpiresAt: data.idleExpiresAt,
        serverNowMs: data.serverNowMs,
      };
    } catch {
      return { ok: false };
    }
  }

  public async logout(): Promise<void> {
    this.sessionEpoch += 1;
    let confirmedByServer = false;
    try {
      if (this.backendReachable) {
        const res = await fetch(this.apiUrl('/api/auth/logout'), {
          signal: AbortSignal.timeout(5000),
          method: 'POST',
          credentials: 'include',
          headers: this.buildHeaders(),
        });
        confirmedByServer = res.ok;
      }
    } catch {
      // Network error on logout — record offline logout intent so reload cannot auto-restore
    } finally {
      if (confirmedByServer) {
        this.setPendingLogout(false);
      } else if (this.currentUser || this.sessionToken) {
        this.setPendingLogout(true);
      }
      this.storeToken(null);
      this.currentUser = null;
    }
  }

  public async loadPlayer(): Promise<PlayerState | null> {
    if (!this.currentUser) {
      throw new Error('Authentication required to load account state.');
    }

    const res = await fetch(this.apiUrl('/api/player/state'), {
      method: 'GET',
      credentials: 'include',
      headers: this.buildHeaders(),
    });
    if (!res.ok) {
      if (res.status === 401) {
        let code: string | undefined;
        let message = 'Session expired or invalid.';
        try {
          const errData = (await res.json()) as { error?: string; code?: string };
          code = errData.code;
          if (errData.error) message = errData.error;
        } catch {
          // Ignore non-JSON
        }
        if (code === 'session_idle_expired') {
          throw new SessionIdleExpiredError(message);
        }
        throw new SessionRevokedError(message);
      }
      throw new Error(`Failed to load account state (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { state?: PlayerState | null };
    return data.state ?? null;
  }

  public async savePlayer(state: PlayerState): Promise<void> {
    if (!this.currentUser) {
      throw new Error('Authentication required to save account state.');
    }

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
        let code: string | undefined;
        try {
          const data = (await res.json()) as { error?: string; code?: string };
          if (data.error) {
            message = data.error;
          }
          code = data.code;
        } catch {
          // Ignore non-JSON error body
        }

        // Do not retry deterministic 4xx client/validation rejections
        if (res.status === 401) {
          if (code === 'session_idle_expired') {
            throw new SessionIdleExpiredError(message);
          }
          throw new SessionRevokedError(message);
        }
        if (res.status === 409) {
          throw new StateConflictError(message);
        }
        if (res.status >= 400 && res.status < 500) {
          throw new NonRetryableSaveError(message);
        }

        lastError = new Error(message);
      } catch (err) {
        if (
          err instanceof SessionIdleExpiredError ||
          err instanceof SessionRevokedError ||
          err instanceof StateConflictError
        ) {
          throw err;
        }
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

  public savePlayerKeepalive(state: PlayerState): void {
    if (!this.currentUser) {
      return;
    }
    try {
      void fetch(this.apiUrl('/api/player/state'), {
        method: 'PUT',
        credentials: 'include',
        keepalive: true,
        headers: this.buildHeaders(),
        body: JSON.stringify({ state }),
      }).catch(() => {
        // Best-effort keepalive flush during tab hide/close
      });
    } catch {
      // Ignore fetch/network errors on page unload
    }
  }

  public async sellResource(
    itemId: ResourceItemId,
    quantity: number | 'all',
  ): Promise<ShopTransactionResult> {
    if (!this.currentUser) {
      return { ok: false, error: 'Faça login para negociar com Gideon.' };
    }
    try {
      const res = await fetch(this.apiUrl('/api/shop/sell'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ itemId, quantity }),
      });
      const data = (await res.json()) as {
        state?: PlayerState;
        gpDelta?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.state) {
        return {
          ok: false,
          status: res.status,
          error: data.error ?? 'Falha ao vender recurso.',
        };
      }
      return {
        ok: true,
        status: res.status,
        state: data.state,
        gpDelta: data.gpDelta,
        message: data.message,
      };
    } catch {
      return { ok: false, error: 'Erro de conexão ao vender recurso.' };
    }
  }

  public async sellAllResources(): Promise<ShopTransactionResult> {
    if (!this.currentUser) {
      return { ok: false, error: 'Faça login para negociar com Gideon.' };
    }
    try {
      const res = await fetch(this.apiUrl('/api/shop/sell'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ sellAll: true }),
      });
      const data = (await res.json()) as {
        state?: PlayerState;
        gpDelta?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.state) {
        return {
          ok: false,
          status: res.status,
          error: data.error ?? 'Falha ao vender recursos.',
        };
      }
      return {
        ok: true,
        status: res.status,
        state: data.state,
        gpDelta: data.gpDelta,
        message: data.message,
      };
    } catch {
      return { ok: false, error: 'Erro de conexão ao vender recursos.' };
    }
  }

  public async buyShopItem(
    shopItemId: string,
    autoEquip = true,
  ): Promise<ShopTransactionResult> {
    if (!this.currentUser) {
      return { ok: false, error: 'Faça login para comprar equipamentos.' };
    }
    try {
      const res = await fetch(this.apiUrl('/api/shop/buy'), {
        method: 'POST',
        credentials: 'include',
        headers: this.buildHeaders(),
        body: JSON.stringify({ shopItemId, autoEquip }),
      });
      const data = (await res.json()) as {
        state?: PlayerState;
        gpDelta?: number;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.state) {
        return {
          ok: false,
          status: res.status,
          error: data.error ?? 'Falha ao comprar item.',
        };
      }
      return {
        ok: true,
        status: res.status,
        state: data.state,
        gpDelta: data.gpDelta,
        message: data.message,
      };
    } catch {
      return { ok: false, error: 'Erro de conexão ao comprar item.' };
    }
  }

  public exportSnapshot(state: PlayerState): string {
    return JSON.stringify(
      {
        schemaVersion: PERSISTENCE_SCHEMA_VERSION,
        savedAt: Date.now(),
        state: {
          ...state,
          combatLevel: 3,
        },
      },
      null,
      2,
    );
  }
}
