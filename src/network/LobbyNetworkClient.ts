import type {
  CharacterLoadout,
  EmoteId,
  LobbyChatMessage,
  LobbyClientMessage,
  LobbyServerMessage,
  PlayerActiveAction,
  PlayerPosition,
  RadioSyncState,
  RemotePlayerPresence,
  WorldFire,
} from '../types/contracts';

export type NetworkConnectionStatus =
  'offline' | 'connecting' | 'connected' | 'reconnecting';

export interface LobbyNetworkCallbacks {
  onStatusChange?: (status: NetworkConnectionStatus) => void;
  onWelcome?: (payload: {
    selfId: string;
    players: RemotePlayerPresence[];
    fires: WorldFire[];
    radio: RadioSyncState;
    recentChat: LobbyChatMessage[];
  }) => void;
  onPlayerJoined?: (player: RemotePlayerPresence) => void;
  onPlayerUpdated?: (player: RemotePlayerPresence) => void;
  onPlayerLeft?: (playerId: string) => void;
  onChatMessage?: (message: LobbyChatMessage) => void;
  onPlayerEmote?: (payload: {
    playerId: string;
    emoteId: EmoteId;
    timestamp: number;
  }) => void;
  onFireLit?: (fire: WorldFire) => void;
  onFireExpired?: (fireId: string) => void;
  onRadioSync?: (radio: RadioSyncState) => void;
  onSessionReplaced?: (reason: string) => void;
  onSessionIdleExpired?: (reason: string) => void;
}

export const WS_CLOSE_SESSION_REPLACED = 4009;
export const WS_CLOSE_SESSION_IDLE = 4010;

export interface LobbyNetworkClientOptions {
  url?: string;
  reconnectDelayMs?: number;
  maxReconnectAttempts?: number;
  callbacks?: LobbyNetworkCallbacks;
}

const DEFAULT_LOCAL_WS_URL = 'ws://localhost:8787';
const DEFAULT_ROOM_NAME = 'oakbridge';

function isLocalHostname(hostname: string): boolean {
  return (
    !hostname ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  );
}

/**
 * Resolves the default lobby WebSocket endpoint:
 * - On non-localhost HTTP(S) origins (e.g. `*.workers.dev` or a custom domain),
 *   connects same-origin to `ws(s)://<host>/ws/oakbridge` (Durable Object room).
 * - On localhost or non-browser environments, falls back to `ws://localhost:8787`.
 */
export function resolveDefaultLobbyWsUrl(): string {
  if (typeof window === 'undefined' || !window.location) {
    return DEFAULT_LOCAL_WS_URL;
  }
  const { protocol, hostname, host } = window.location;
  if ((protocol === 'http:' || protocol === 'https:') && !isLocalHostname(hostname)) {
    const wsProtocol = protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${host}/ws/${DEFAULT_ROOM_NAME}`;
  }
  return DEFAULT_LOCAL_WS_URL;
}

/**
 * Lightweight WebSocket client with seamless offline fallback.
 * Connects to Cloudflare Durable Objects in production or a local `ws` server
 * in development, degrading silently into `'offline'` mode without throwing or
 * blocking single-player skilling when unreachable.
 */
export class LobbyNetworkClient {
  private readonly url: string;
  private readonly reconnectDelayMs: number;
  private readonly maxReconnectAttempts: number;
  private readonly callbacks: LobbyNetworkCallbacks;

  private socket: WebSocket | null = null;
  private status: NetworkConnectionStatus = 'offline';
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private selfPresence: RemotePlayerPresence | null = null;
  private sessionToken: string | null = null;
  private sessionReplacedNotified = false;
  private manuallyDisconnected = false;

  private readonly remotePlayers = new Map<string, RemotePlayerPresence>();
  private readonly activeFires = new Map<string, WorldFire>();
  private radioState: RadioSyncState | null = null;

  constructor(options: LobbyNetworkClientOptions = {}) {
    this.url = options.url ?? resolveDefaultLobbyWsUrl();
    this.reconnectDelayMs = options.reconnectDelayMs ?? 3000;
    this.maxReconnectAttempts = options.maxReconnectAttempts ?? 3;
    this.callbacks = options.callbacks ?? {};
  }

  getStatus(): NetworkConnectionStatus {
    return this.status;
  }

  getRemotePlayers(): RemotePlayerPresence[] {
    return Array.from(this.remotePlayers.values());
  }

  getActiveFires(): WorldFire[] {
    return Array.from(this.activeFires.values());
  }

  getRadioState(): RadioSyncState | null {
    return this.radioState;
  }

  connect(initialPresence: RemotePlayerPresence, sessionToken?: string | null): void {
    this.selfPresence = { ...initialPresence, combatLevel: 3 };
    this.sessionToken = sessionToken?.trim() || null;
    this.sessionReplacedNotified = false;
    this.manuallyDisconnected = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  disconnect(): void {
    this.manuallyDisconnected = true;
    this.clearReconnectTimer();
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.remotePlayers.clear();
    this.setStatus('offline');
  }

  sendStateUpdate(
    position: PlayerPosition,
    activeAction: PlayerActiveAction,
    loadout: CharacterLoadout,
    statusText?: string,
  ): void {
    const cleanStatus = statusText?.trim().slice(0, 24) || undefined;
    if (this.selfPresence) {
      this.selfPresence = {
        ...this.selfPresence,
        position,
        activeAction,
        loadout,
        statusText: cleanStatus,
        lastSeenAt: Date.now(),
      };
    }

    this.sendMessage({
      type: 'state_update',
      position,
      activeAction,
      loadout,
      ...(statusText !== undefined ? { statusText: cleanStatus ?? '' } : {}),
    });
  }

  sendEmote(emoteId: EmoteId): void {
    if (this.status === 'connected') {
      this.sendMessage({ type: 'emote', emoteId });
      return;
    }
    if (!this.selfPresence) {
      return;
    }
    this.callbacks.onPlayerEmote?.({
      playerId: this.selfPresence.id,
      emoteId,
      timestamp: Date.now(),
    });
  }

  sendChat(text: string): LobbyChatMessage | null {
    const trimmed = text.trim().slice(0, 160);
    if (!trimmed) {
      return null;
    }

    if (this.status === 'connected') {
      this.sendMessage({ type: 'chat', text: trimmed });
      return null;
    }

    // Offline fallback: return local chat bubble message immediately
    if (!this.selfPresence) {
      return null;
    }
    const localMessage: LobbyChatMessage = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderId: this.selfPresence.id,
      username: this.selfPresence.loadout.username,
      combatLevel: 3,
      text: trimmed,
      timestamp: Date.now(),
    };
    this.callbacks.onChatMessage?.(localMessage);
    return localMessage;
  }

  sendLightFire(x: number, z: number): WorldFire | null {
    if (this.status === 'connected') {
      this.sendMessage({ type: 'light_fire', x, z });
      return null;
    }

    // Offline fallback: create local world fire lasting 2 minutes
    const now = Date.now();
    const fire: WorldFire = {
      id: `local-fire-${now}-${Math.random().toString(36).slice(2, 6)}`,
      x,
      z,
      litBy: this.selfPresence?.loadout.username ?? 'Skiller',
      createdAt: now,
      expiresAt: now + 120_000,
    };
    this.activeFires.set(fire.id, fire);
    this.callbacks.onFireLit?.(fire);
    return fire;
  }

  sendActivity(): void {
    if (this.status === 'connected') {
      this.sendMessage({ type: 'activity' });
    }
  }

  sendEndgameEquipped(
    itemId: string,
    itemName: string,
    family: 'forja' | 'espora' | 'prisma',
  ): void {
    if (this.status === 'connected') {
      this.sendMessage({ type: 'endgame_equipped', itemId, itemName, family });
    }
  }

  private buildSocketUrl(): string {
    if (!this.sessionToken) {
      return this.url;
    }
    const separator = this.url.includes('?') ? '&' : '?';
    return `${this.url}${separator}token=${encodeURIComponent(this.sessionToken)}`;
  }

  private notifySessionReplaced(reason: string): void {
    this.manuallyDisconnected = true;
    this.clearReconnectTimer();
    if (!this.sessionReplacedNotified) {
      this.sessionReplacedNotified = true;
      this.callbacks.onSessionReplaced?.(reason);
    }
  }

  private notifySessionIdleExpired(reason: string): void {
    this.manuallyDisconnected = true;
    this.clearReconnectTimer();
    if (!this.sessionReplacedNotified) {
      this.sessionReplacedNotified = true;
      this.callbacks.onSessionIdleExpired?.(reason);
    }
  }

  private openSocket(): void {
    if (typeof WebSocket === 'undefined') {
      this.setStatus('offline');
      return;
    }

    this.setStatus(this.reconnectAttempts === 0 ? 'connecting' : 'reconnecting');

    try {
      const ws = new WebSocket(this.buildSocketUrl());
      this.socket = ws;

      ws.addEventListener('open', () => {
        this.reconnectAttempts = 0;
        this.setStatus('connected');
        if (this.selfPresence) {
          this.sendMessage({ type: 'join', player: this.selfPresence });
        }
      });

      ws.addEventListener('message', (event) => {
        if (typeof event.data !== 'string') {
          return;
        }
        try {
          const parsed = JSON.parse(event.data) as LobbyServerMessage;
          this.handleServerMessage(parsed);
        } catch {
          // Ignore malformed server payloads
        }
      });

      ws.addEventListener('close', (event) => {
        this.socket = null;
        this.remotePlayers.clear();
        if (event && event.code === WS_CLOSE_SESSION_IDLE) {
          this.setStatus('offline');
          this.notifySessionIdleExpired(
            event.reason ||
              'Sua sessão foi encerrada após 35 minutos de inatividade. Entre novamente para continuar sua aventura.',
          );
          return;
        }
        if (event && event.code === WS_CLOSE_SESSION_REPLACED) {
          this.setStatus('offline');
          this.notifySessionReplaced(
            event.reason || 'Sua conta foi aberta em outro dispositivo.',
          );
          return;
        }
        if (this.manuallyDisconnected) {
          this.setStatus('offline');
          return;
        }
        this.scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        // Error is followed by close; degrade silently to offline
      });
    } catch {
      this.setStatus('offline');
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.setStatus('offline');
      return;
    }

    this.reconnectAttempts += 1;
    this.setStatus('reconnecting');
    this.clearReconnectTimer();

    this.reconnectTimer = setTimeout(() => {
      this.openSocket();
    }, this.reconnectDelayMs * this.reconnectAttempts);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendMessage(message: LobbyClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    }
  }

  private setStatus(next: NetworkConnectionStatus): void {
    if (this.status !== next) {
      this.status = next;
      this.callbacks.onStatusChange?.(next);
    }
  }

  private handleServerMessage(msg: LobbyServerMessage): void {
    switch (msg.type) {
      case 'welcome': {
        this.remotePlayers.clear();
        for (const p of msg.players) {
          if (p.id !== msg.selfId) {
            this.remotePlayers.set(p.id, p);
          }
        }
        this.activeFires.clear();
        for (const f of msg.fires) {
          this.activeFires.set(f.id, f);
        }
        this.radioState = msg.radio;
        this.callbacks.onWelcome?.(msg);
        break;
      }
      case 'player_joined': {
        if (msg.player.id !== this.selfPresence?.id) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.callbacks.onPlayerJoined?.(msg.player);
        }
        break;
      }
      case 'player_updated': {
        if (msg.player.id !== this.selfPresence?.id) {
          this.remotePlayers.set(msg.player.id, msg.player);
          this.callbacks.onPlayerUpdated?.(msg.player);
        }
        break;
      }
      case 'player_left': {
        this.remotePlayers.delete(msg.playerId);
        this.callbacks.onPlayerLeft?.(msg.playerId);
        break;
      }
      case 'chat_broadcast': {
        this.callbacks.onChatMessage?.(msg.message);
        break;
      }
      case 'player_emote': {
        this.callbacks.onPlayerEmote?.({
          playerId: msg.playerId,
          emoteId: msg.emoteId,
          timestamp: msg.timestamp,
        });
        break;
      }
      case 'fire_lit': {
        this.activeFires.set(msg.fire.id, msg.fire);
        this.callbacks.onFireLit?.(msg.fire);
        break;
      }
      case 'fire_expired': {
        this.activeFires.delete(msg.fireId);
        this.callbacks.onFireExpired?.(msg.fireId);
        break;
      }
      case 'radio_sync': {
        this.radioState = msg.radio;
        this.callbacks.onRadioSync?.(msg.radio);
        break;
      }
      case 'session_replaced': {
        this.notifySessionReplaced(
          msg.reason || 'Sua conta foi aberta em outro dispositivo.',
        );
        if (this.socket) {
          this.socket.close();
          this.socket = null;
        }
        this.remotePlayers.clear();
        this.setStatus('offline');
        break;
      }
      case 'session_idle_expired': {
        this.notifySessionIdleExpired(
          msg.reason ||
            'Sua sessão foi encerrada após 35 minutos de inatividade. Entre novamente para continuar sua aventura.',
        );
        if (this.socket) {
          this.socket.close();
          this.socket = null;
        }
        this.remotePlayers.clear();
        this.setStatus('offline');
        break;
      }
      case 'endgame_announced': {
        this.callbacks.onChatMessage?.({
          id: `endgame-${msg.timestamp}-${msg.playerId}`,
          senderId: msg.playerId,
          username: 'Oakbridge',
          combatLevel: 3,
          text: `🏆 ${msg.username} equipou ${msg.itemName}!`,
          timestamp: msg.timestamp,
        });
        break;
      }
      case 'pong':
        break;
    }
  }
}
