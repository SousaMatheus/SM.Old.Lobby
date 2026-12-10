import type { PlayerRepository, PlayerState } from '../types/contracts';

export const PERSISTENCE_SCHEMA_VERSION = 1;
const DEFAULT_DB_NAME = 'sm-old-lobby-db';
const DEFAULT_STORE_NAME = 'player_state';
const DEFAULT_RECORD_KEY = 'primary_player';
const DEFAULT_LS_KEY = `sm-old-lobby:player:v${PERSISTENCE_SCHEMA_VERSION}`;

export interface PersistedEnvelope {
  schemaVersion: number;
  savedAt: number;
  state: PlayerState;
}

export interface BrowserPlayerRepositoryOptions {
  dbName?: string;
  storeName?: string;
  recordKey?: string;
  localStorageKey?: string;
}

function isValidPlayerState(value: unknown): value is PlayerState {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<PlayerState>;
  return (
    typeof candidate.id === 'string' &&
    candidate.combatLevel === 3 &&
    typeof candidate.loadout === 'object' &&
    candidate.loadout !== null &&
    typeof candidate.skills === 'object' &&
    candidate.skills !== null &&
    typeof candidate.inventory === 'object' &&
    candidate.inventory !== null &&
    typeof candidate.position === 'object' &&
    candidate.position !== null &&
    typeof candidate.activeAction === 'object' &&
    candidate.activeAction !== null
  );
}

function parseEnvelope(raw: unknown): PlayerState | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const envelope = raw as Partial<PersistedEnvelope>;
  if (
    envelope.schemaVersion !== PERSISTENCE_SCHEMA_VERSION ||
    !isValidPlayerState(envelope.state)
  ) {
    return null;
  }
  return envelope.state;
}

export class BrowserPlayerRepository implements PlayerRepository {
  private readonly dbName: string;
  private readonly storeName: string;
  private readonly recordKey: string;
  private readonly localStorageKey: string;

  constructor(options: BrowserPlayerRepositoryOptions = {}) {
    this.dbName = options.dbName ?? DEFAULT_DB_NAME;
    this.storeName = options.storeName ?? DEFAULT_STORE_NAME;
    this.recordKey = options.recordKey ?? DEFAULT_RECORD_KEY;
    this.localStorageKey = options.localStorageKey ?? DEFAULT_LS_KEY;
  }

  async loadPlayer(): Promise<PlayerState | null> {
    const idbEnv = await this.readFromIndexedDB();
    const lsEnv = this.readFromLocalStorage();

    if (idbEnv && lsEnv) {
      const lsSaved = lsEnv.savedAt ?? 0;
      const idbSaved = idbEnv.savedAt ?? 0;
      if (lsSaved !== idbSaved) {
        return lsSaved > idbSaved ? lsEnv.state : idbEnv.state;
      }
      const lsUpdated = lsEnv.state.updatedAt ?? 0;
      const idbUpdated = idbEnv.state.updatedAt ?? 0;
      return lsUpdated > idbUpdated ? lsEnv.state : idbEnv.state;
    }

    return idbEnv?.state ?? lsEnv?.state ?? null;
  }

  async savePlayer(state: PlayerState): Promise<void> {
    const envelope: PersistedEnvelope = {
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: Date.now(),
      state: {
        ...state,
        combatLevel: 3,
        updatedAt: state.updatedAt || Date.now(),
      },
    };

    const wroteIdb = await this.writeToIndexedDB(envelope);
    this.writeToLocalStorage(envelope);

    if (!wroteIdb && !this.hasLocalStorage()) {
      throw new Error('No browser storage backend available to persist PlayerState.');
    }
  }

  exportSnapshot(state: PlayerState): string {
    const envelope: PersistedEnvelope = {
      schemaVersion: PERSISTENCE_SCHEMA_VERSION,
      savedAt: Date.now(),
      state: {
        ...state,
        combatLevel: 3,
      },
    };
    return JSON.stringify(envelope, null, 2);
  }

  importSnapshot(json: string): PlayerState | null {
    try {
      const parsed: unknown = JSON.parse(json);
      return parseEnvelope(parsed);
    } catch {
      return null;
    }
  }

  private hasIndexedDB(): boolean {
    return typeof globalThis.indexedDB !== 'undefined' && globalThis.indexedDB !== null;
  }

  private hasLocalStorage(): boolean {
    try {
      return (
        typeof globalThis.localStorage !== 'undefined' &&
        globalThis.localStorage !== null
      );
    } catch {
      return false;
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = globalThis.indexedDB.open(
        this.dbName,
        PERSISTENCE_SCHEMA_VERSION,
      );

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          db.createObjectStore(this.storeName);
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Failed to open IndexedDB.'));
    });
  }

  private async readFromIndexedDB(): Promise<PersistedEnvelope | null> {
    if (!this.hasIndexedDB()) {
      return null;
    }

    let db: IDBDatabase | null = null;
    try {
      db = await this.openDatabase();
      const raw = await new Promise<unknown>((resolve, reject) => {
        const tx = db!.transaction(this.storeName, 'readonly');
        const store = tx.objectStore(this.storeName);
        const req = store.get(this.recordKey);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () =>
          reject(req.error ?? new Error('Failed to read from IndexedDB.'));
      });
      const state = parseEnvelope(raw);
      return state ? (raw as PersistedEnvelope) : null;
    } catch {
      return null;
    } finally {
      db?.close();
    }
  }

  private async writeToIndexedDB(envelope: PersistedEnvelope): Promise<boolean> {
    if (!this.hasIndexedDB()) {
      return false;
    }

    let db: IDBDatabase | null = null;
    try {
      db = await this.openDatabase();
      await new Promise<void>((resolve, reject) => {
        const tx = db!.transaction(this.storeName, 'readwrite');
        const store = tx.objectStore(this.storeName);
        store.put(envelope, this.recordKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () =>
          reject(tx.error ?? new Error('Failed to write to IndexedDB.'));
      });
      return true;
    } catch {
      return false;
    } finally {
      db?.close();
    }
  }

  private readFromLocalStorage(): PersistedEnvelope | null {
    if (!this.hasLocalStorage()) {
      return null;
    }

    try {
      const serialized = globalThis.localStorage.getItem(this.localStorageKey);
      if (!serialized) {
        return null;
      }
      const parsed: unknown = JSON.parse(serialized);
      const state = parseEnvelope(parsed);
      return state ? (parsed as PersistedEnvelope) : null;
    } catch {
      return null;
    }
  }

  private writeToLocalStorage(envelope: PersistedEnvelope): boolean {
    if (!this.hasLocalStorage()) {
      return false;
    }

    try {
      globalThis.localStorage.setItem(this.localStorageKey, JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }
}
