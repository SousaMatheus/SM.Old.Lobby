import {
  EMOTE_LIST,
  type EmoteId,
  type LobbyChatMessage,
  type LobbyClientMessage,
  type LobbyServerMessage,
  type RadioSyncState,
  type RemotePlayerPresence,
  type WorldFire,
} from '../src/types/contracts';

const FIRE_TTL_MS = 120_000;
const MAX_ACTIVE_FIRES = 24;
const MAX_CHAT_HISTORY = 40;
const EMOTE_COOLDOWN_MS = 600;
const VALID_EMOTES: ReadonlySet<string> = new Set<EmoteId>(EMOTE_LIST.map((e) => e.id));
const RADIO_EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);
const RADIO_STATION_ID = 'oakbridge-lofi-fm';
const STORAGE_KEY_FIRES = 'fires';
const STORAGE_KEY_RECENT_CHAT = 'recentChat';

function sanitizeStatusText(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed ? trimmed : undefined;
}

export interface HibernatableWebSocketLike {
  readyState?: number;
  send(message: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: unknown): void;
  deserializeAttachment(): unknown;
}

export interface DurableObjectStorageLike {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete?(key: string): Promise<boolean>;
  setAlarm?(scheduledTime: number): Promise<void>;
  getAlarm?(): Promise<number | null>;
}

export interface DurableObjectStateLike {
  acceptWebSocket(ws: HibernatableWebSocketLike, tags?: string[]): void;
  getWebSockets(tag?: string): HibernatableWebSocketLike[];
  storage: DurableObjectStorageLike;
}

export interface DurableObjectIdLike {
  toString(): string;
}

export interface DurableObjectStubLike {
  fetch(request: Request): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): DurableObjectIdLike;
  get(id: DurableObjectIdLike): DurableObjectStubLike;
}

interface SocketAttachment {
  player: RemotePlayerPresence;
  lastEmoteAt?: number;
}

interface WebSocketPairConstructor {
  new (): { 0: HibernatableWebSocketLike; 1: HibernatableWebSocketLike };
}

function getWebSocketPairConstructor(): WebSocketPairConstructor | null {
  const ctor = (globalThis as { WebSocketPair?: WebSocketPairConstructor })
    .WebSocketPair;
  return typeof ctor === 'function' ? ctor : null;
}

function getRadioSyncState(nowMs = Date.now()): RadioSyncState {
  return {
    stationId: RADIO_STATION_ID,
    trackIndex: 0,
    epochMs: RADIO_EPOCH_MS,
    serverNowMs: nowMs,
  };
}

function decodeMessageText(message: string | ArrayBuffer): string | null {
  if (typeof message === 'string') {
    return message;
  }
  if (message instanceof ArrayBuffer) {
    return new TextDecoder().decode(message);
  }
  return null;
}

function readAttachment(ws: HibernatableWebSocketLike): SocketAttachment | null {
  try {
    const raw = ws.deserializeAttachment() as SocketAttachment | null | undefined;
    if (raw && raw.player && typeof raw.player.id === 'string') {
      return raw;
    }
  } catch {
    // Ignore invalid/missing attachments
  }
  return null;
}

function sendJson(ws: HibernatableWebSocketLike, payload: LobbyServerMessage): void {
  try {
    ws.send(JSON.stringify(payload));
  } catch {
    // Ignore sends to already-closed sockets
  }
}

/**
 * Free SQLite-backed Cloudflare Durable Object managing a single real-time lobby room.
 *
 * Uses the WebSocket Hibernation API (`acceptWebSocket`, `webSocketMessage`,
 * `webSocketClose`, `webSocketError`, `serializeAttachment` / `deserializeAttachment`)
 * so idle rooms hibernate at zero compute cost while preserving active fires and chat.
 */
export class LobbyRoom {
  private readonly ctx: DurableObjectStateLike;
  private loadingPromise: Promise<void> | null = null;
  private readonly fires = new Map<string, WorldFire>();
  private recentChat: LobbyChatMessage[] = [];

  constructor(ctx: DurableObjectStateLike, _env?: unknown) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }

    const WebSocketPairCtor = getWebSocketPairConstructor();
    if (!WebSocketPairCtor) {
      return new Response('WebSocketPair runtime API unavailable.', { status: 500 });
    }

    const pair = new WebSocketPairCtor();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    } as ResponseInit & { webSocket: HibernatableWebSocketLike });
  }

  async webSocketMessage(
    ws: HibernatableWebSocketLike,
    message: string | ArrayBuffer,
  ): Promise<void> {
    await this.ensureLoaded();

    const text = decodeMessageText(message);
    if (!text) {
      return;
    }

    let msg: LobbyClientMessage;
    try {
      msg = JSON.parse(text) as LobbyClientMessage;
    } catch {
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      return;
    }

    const now = Date.now();
    await this.pruneExpiredFires(now);

    if (msg.type === 'join' && msg.player && typeof msg.player.id === 'string') {
      const player: RemotePlayerPresence = {
        ...msg.player,
        combatLevel: 3,
        statusText: sanitizeStatusText(msg.player.statusText),
        lastSeenAt: now,
      };
      ws.serializeAttachment({ player } satisfies SocketAttachment);

      sendJson(ws, {
        type: 'welcome',
        selfId: player.id,
        players: this.collectPlayers(),
        fires: Array.from(this.fires.values()),
        radio: getRadioSyncState(now),
        recentChat: this.recentChat,
      });

      this.broadcast({ type: 'player_joined', player }, ws);
      return;
    }

    const attachment = readAttachment(ws);
    if (!attachment) {
      return;
    }
    const existing = attachment.player;

    if (msg.type === 'state_update') {
      const hasStatusField = Object.prototype.hasOwnProperty.call(msg, 'statusText');
      const updated: RemotePlayerPresence = {
        ...existing,
        position: msg.position ?? existing.position,
        activeAction: msg.activeAction ?? existing.activeAction,
        loadout: msg.loadout ?? existing.loadout,
        statusText: hasStatusField
          ? sanitizeStatusText(msg.statusText)
          : existing.statusText,
        combatLevel: 3,
        lastSeenAt: now,
      };
      ws.serializeAttachment({
        ...attachment,
        player: updated,
      } satisfies SocketAttachment);
      this.broadcast({ type: 'player_updated', player: updated }, ws);
      return;
    }

    if (msg.type === 'emote' && typeof msg.emoteId === 'string') {
      if (!VALID_EMOTES.has(msg.emoteId)) {
        return;
      }
      const lastEmoteAt = attachment.lastEmoteAt ?? 0;
      if (now - lastEmoteAt < EMOTE_COOLDOWN_MS) {
        return;
      }
      ws.serializeAttachment({
        ...attachment,
        lastEmoteAt: now,
      } satisfies SocketAttachment);
      this.broadcast({
        type: 'player_emote',
        playerId: existing.id,
        emoteId: msg.emoteId as EmoteId,
        timestamp: now,
      });
      return;
    }

    if (msg.type === 'chat' && typeof msg.text === 'string') {
      const chatText = msg.text.trim().slice(0, 160);
      if (!chatText) {
        return;
      }
      const chatMessage: LobbyChatMessage = {
        id: `msg-${now}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: existing.id,
        username: existing.loadout?.username ?? 'Skiller',
        combatLevel: 3,
        text: chatText,
        timestamp: now,
      };
      this.recentChat.push(chatMessage);
      if (this.recentChat.length > MAX_CHAT_HISTORY) {
        this.recentChat = this.recentChat.slice(-MAX_CHAT_HISTORY);
      }
      await this.ctx.storage.put(STORAGE_KEY_RECENT_CHAT, this.recentChat);
      this.broadcast({ type: 'chat_broadcast', message: chatMessage });
      return;
    }

    if (
      msg.type === 'light_fire' &&
      typeof msg.x === 'number' &&
      Number.isFinite(msg.x) &&
      typeof msg.z === 'number' &&
      Number.isFinite(msg.z)
    ) {
      const fire: WorldFire = {
        id: `fire-${now}-${Math.random().toString(36).slice(2, 6)}`,
        x: msg.x,
        z: msg.z,
        litBy: existing.loadout?.username ?? 'Skiller',
        createdAt: now,
        expiresAt: now + FIRE_TTL_MS,
      };
      this.fires.set(fire.id, fire);
      while (this.fires.size > MAX_ACTIVE_FIRES) {
        const oldestKey = this.fires.keys().next().value;
        if (!oldestKey) {
          break;
        }
        this.fires.delete(oldestKey);
        this.broadcast({ type: 'fire_expired', fireId: oldestKey });
      }
      await this.ctx.storage.put(STORAGE_KEY_FIRES, Array.from(this.fires.values()));
      await this.scheduleNextFireAlarm();
      this.broadcast({ type: 'fire_lit', fire });
      return;
    }

    if (msg.type === 'ping' && typeof msg.clientNowMs === 'number') {
      sendJson(ws, {
        type: 'pong',
        clientNowMs: msg.clientNowMs,
        serverNowMs: now,
      });
    }
  }

  async webSocketClose(
    ws: HibernatableWebSocketLike,
    code = 1000,
    reason = 'Closing',
    _wasClean = true,
  ): Promise<void> {
    this.handleSocketDisconnect(ws);
    try {
      ws.close(code, reason);
    } catch {
      // Socket may already be closed by the peer
    }
  }

  async webSocketError(ws: HibernatableWebSocketLike, _error?: unknown): Promise<void> {
    this.handleSocketDisconnect(ws);
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Socket may already be closed
    }
  }

  async alarm(): Promise<void> {
    await this.ensureLoaded();
    const now = Date.now();
    await this.pruneExpiredFires(now);
    await this.scheduleNextFireAlarm();
    this.broadcast({ type: 'radio_sync', radio: getRadioSyncState(now) });
  }

  private handleSocketDisconnect(ws: HibernatableWebSocketLike): void {
    const attachment = readAttachment(ws);
    ws.serializeAttachment(null);
    if (attachment) {
      this.broadcast({ type: 'player_left', playerId: attachment.player.id }, ws);
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (!this.loadingPromise) {
      this.loadingPromise = (async () => {
        const now = Date.now();
        const storedFires = await this.ctx.storage.get<WorldFire[]>(STORAGE_KEY_FIRES);
        if (Array.isArray(storedFires)) {
          for (const fire of storedFires) {
            if (fire && typeof fire.id === 'string' && fire.expiresAt > now) {
              this.fires.set(fire.id, fire);
            }
          }
        }
        const storedChat = await this.ctx.storage.get<LobbyChatMessage[]>(
          STORAGE_KEY_RECENT_CHAT,
        );
        if (Array.isArray(storedChat)) {
          this.recentChat = storedChat.slice(-MAX_CHAT_HISTORY);
        }
      })().catch((err) => {
        this.loadingPromise = null;
        throw err;
      });
    }
    await this.loadingPromise;
  }

  private async pruneExpiredFires(now: number): Promise<void> {
    let changed = false;
    for (const [fireId, fire] of this.fires.entries()) {
      if (fire.expiresAt <= now) {
        this.fires.delete(fireId);
        this.broadcast({ type: 'fire_expired', fireId });
        changed = true;
      }
    }
    if (changed) {
      await this.ctx.storage.put(STORAGE_KEY_FIRES, Array.from(this.fires.values()));
    }
  }

  private async scheduleNextFireAlarm(): Promise<void> {
    if (typeof this.ctx.storage.setAlarm !== 'function') {
      return;
    }
    let nextExpiry: number | null = null;
    for (const fire of this.fires.values()) {
      if (nextExpiry === null || fire.expiresAt < nextExpiry) {
        nextExpiry = fire.expiresAt;
      }
    }
    if (nextExpiry !== null) {
      await this.ctx.storage.setAlarm(nextExpiry);
    }
  }

  private collectPlayers(): RemotePlayerPresence[] {
    const playersById = new Map<string, RemotePlayerPresence>();
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = readAttachment(ws);
      if (attachment) {
        playersById.set(attachment.player.id, attachment.player);
      }
    }
    return Array.from(playersById.values());
  }

  private broadcast(
    payload: LobbyServerMessage,
    excludeSocket?: HibernatableWebSocketLike,
  ): void {
    const encoded = JSON.stringify(payload);
    for (const client of this.ctx.getWebSockets()) {
      if (client === excludeSocket) {
        continue;
      }
      try {
        client.send(encoded);
      } catch {
        // Ignore sends to already-closed sockets
      }
    }
  }
}
