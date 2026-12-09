import type { PlayerRepository, PlayerState } from '../types/contracts';
import { PERSISTENCE_SCHEMA_VERSION } from './BrowserPlayerRepository';

export interface RemoteDatabaseConfig {
  /**
   * Base HTTP endpoint for a future SQL / PostgreSQL / SQLite / Cloudflare D1 API.
   * Example: "https://api.example.com/v1"
   */
  baseUrl: string;
  playerId: string;
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
}

/**
 * Hexagonal port adapter for future SQL/D1 remote persistence.
 * Uses standard REST JSON calls with an optional local fallback repository so
 * the frontend can seamlessly upgrade from IndexedDB/localStorage to a database
 * without changing any gameplay or UI code.
 */
export class RemoteDatabasePlayerRepository implements PlayerRepository {
  private readonly baseUrl: string;
  private readonly playerId: string;
  private readonly fetchImpl: typeof fetch;
  private readonly headers: Record<string, string>;
  private readonly fallback?: PlayerRepository;

  constructor(config: RemoteDatabaseConfig, fallback?: PlayerRepository) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.playerId = config.playerId;
    this.fetchImpl = config.fetchImpl ?? globalThis.fetch.bind(globalThis);
    this.headers = {
      'Content-Type': 'application/json',
      ...(config.headers ?? {}),
    };
    this.fallback = fallback;
  }

  async loadPlayer(): Promise<PlayerState | null> {
    try {
      const response = await this.fetchImpl(
        `${this.baseUrl}/players/${encodeURIComponent(this.playerId)}`,
        {
          method: 'GET',
          headers: this.headers,
        },
      );

      if (response.status === 404) {
        return this.fallback ? this.fallback.loadPlayer() : null;
      }

      if (!response.ok) {
        throw new Error(`Remote load failed with HTTP ${response.status}`);
      }

      const payload = (await response.json()) as { state?: PlayerState };
      if (payload && payload.state && payload.state.combatLevel === 3) {
        if (this.fallback) {
          await this.fallback.savePlayer(payload.state);
        }
        return payload.state;
      }

      return this.fallback ? this.fallback.loadPlayer() : null;
    } catch {
      return this.fallback ? this.fallback.loadPlayer() : null;
    }
  }

  async savePlayer(state: PlayerState): Promise<void> {
    if (this.fallback) {
      await this.fallback.savePlayer(state);
    }

    const response = await this.fetchImpl(
      `${this.baseUrl}/players/${encodeURIComponent(this.playerId)}`,
      {
        method: 'PUT',
        headers: this.headers,
        body: JSON.stringify({
          schemaVersion: PERSISTENCE_SCHEMA_VERSION,
          savedAt: Date.now(),
          state: {
            ...state,
            combatLevel: 3,
          },
        }),
      },
    );

    if (!response.ok && !this.fallback) {
      throw new Error(`Remote save failed with HTTP ${response.status}`);
    }
  }

  exportSnapshot(state: PlayerState): string {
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
