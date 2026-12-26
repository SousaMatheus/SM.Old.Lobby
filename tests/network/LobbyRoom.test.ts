import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { extractLobbyRoomName, LobbyRoom } from '../../worker/index';
import type {
  DurableObjectNamespaceLike,
  DurableObjectStateLike,
  HibernatableWebSocketLike,
} from '../../worker/lobbyRoom';
import type {
  LobbyServerMessage,
  RemotePlayerPresence,
} from '../../src/types/contracts';
import {
  LobbyNetworkClient,
  resolveDefaultLobbyWsUrl,
} from '../../src/network/LobbyNetworkClient';

class FakeHibernatableWebSocket implements HibernatableWebSocketLike {
  readonly sent: LobbyServerMessage[] = [];
  closed = false;
  closeCode?: number;
  closeReason?: string;
  private attachment: unknown = null;

  send(message: string): void {
    this.sent.push(JSON.parse(message) as LobbyServerMessage);
  }

  close(code?: number, reason?: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }

  serializeAttachment(value: unknown): void {
    this.attachment = value;
  }

  deserializeAttachment(): unknown {
    return this.attachment;
  }
}

function createFakeState(): {
  state: DurableObjectStateLike;
  sockets: FakeHibernatableWebSocket[];
  storageMap: Map<string, unknown>;
  scheduledAlarm: { value: number | null };
} {
  const sockets: FakeHibernatableWebSocket[] = [];
  const storageMap = new Map<string, unknown>();
  const scheduledAlarm = { value: null as number | null };

  const state: DurableObjectStateLike = {
    acceptWebSocket(ws) {
      sockets.push(ws as FakeHibernatableWebSocket);
    },
    getWebSockets() {
      return sockets;
    },
    storage: {
      async get<T>(key: string): Promise<T | undefined> {
        return storageMap.get(key) as T | undefined;
      },
      async put(key: string, value: unknown): Promise<void> {
        storageMap.set(key, value);
      },
      async delete(key: string): Promise<boolean> {
        return storageMap.delete(key);
      },
      async setAlarm(time: number): Promise<void> {
        scheduledAlarm.value = time;
      },
      async getAlarm(): Promise<number | null> {
        return scheduledAlarm.value;
      },
    },
  };

  return { state, sockets, storageMap, scheduledAlarm };
}

function makePlayer(id: string, username: string): RemotePlayerPresence {
  return {
    id,
    combatLevel: 3,
    loadout: {
      username,
      armorTrim: 'rune',
      amulet: 'amulet_of_glory',
      cape: 'woodcutting_cape',
      heldTool: 'rune_axe',
    },
    position: { x: 1, y: 0, z: 2, rotationY: 0 },
    activeAction: { type: 'idle', startedAt: 1000, elapsedSkillMs: 0 },
    lastSeenAt: 1000,
  };
}

describe('LobbyRoom Durable Object', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('rejects non-WebSocket HTTP requests with 426', async () => {
    const { state } = createFakeState();
    const room = new LobbyRoom(state);
    const res = await room.fetch(
      new Request('https://example.workers.dev/ws/oakbridge'),
    );
    expect(res.status).toBe(426);
  });

  it('accepts WebSocket upgrades using WebSocketPair and Hibernation API', async () => {
    const { state, sockets } = createFakeState();
    const room = new LobbyRoom(state);
    const clientWs = new FakeHibernatableWebSocket();
    const serverWs = new FakeHibernatableWebSocket();

    const originalWebSocketPair = (globalThis as { WebSocketPair?: unknown })
      .WebSocketPair;
    const originalResponse = globalThis.Response;

    class FakeWebSocketPair {
      0 = clientWs;
      1 = serverWs;
    }

    const FakeResponse = function (
      body: BodyInit | null,
      init?: ResponseInit & { webSocket?: unknown },
    ) {
      return { body, status: init?.status ?? 200, webSocket: init?.webSocket };
    } as unknown as typeof Response;

    (globalThis as { WebSocketPair?: unknown }).WebSocketPair = FakeWebSocketPair;
    globalThis.Response = FakeResponse;

    try {
      const res = (await room.fetch(
        new Request('https://example.workers.dev/ws/oakbridge', {
          headers: { Upgrade: 'websocket' },
        }),
      )) as unknown as { status: number; webSocket: unknown };

      expect(res.status).toBe(101);
      expect(res.webSocket).toBe(clientWs);
      expect(sockets).toEqual([serverWs]);
    } finally {
      (globalThis as { WebSocketPair?: unknown }).WebSocketPair = originalWebSocketPair;
      globalThis.Response = originalResponse;
    }
  });

  it('handles join, state_update, chat, light_fire, ping, close, and alarm expiry', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));

    const { state, sockets, storageMap, scheduledAlarm } = createFakeState();
    const room = new LobbyRoom(state);

    const wsA = new FakeHibernatableWebSocket();
    const wsB = new FakeHibernatableWebSocket();
    sockets.push(wsA, wsB);

    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'join', player: makePlayer('p1', 'Alice') }),
    );
    expect(wsA.sent[0]?.type).toBe('welcome');
    if (wsA.sent[0]?.type === 'welcome') {
      expect(wsA.sent[0].selfId).toBe('p1');
      expect(wsA.sent[0].players).toHaveLength(1);
    }

    await room.webSocketMessage(
      wsB,
      JSON.stringify({ type: 'join', player: makePlayer('p2', 'Bob') }),
    );
    const welcomeB = wsB.sent.find((m) => m.type === 'welcome');
    expect(welcomeB?.type).toBe('welcome');
    if (welcomeB?.type === 'welcome') {
      expect(welcomeB.players.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    }
    expect(
      wsA.sent.some((m) => m.type === 'player_joined' && m.player.id === 'p2'),
    ).toBe(true);

    // Move / state update
    await room.webSocketMessage(
      wsA,
      JSON.stringify({
        type: 'state_update',
        position: { x: 10, y: 0, z: -5, rotationY: 1.5 },
        activeAction: { type: 'woodcutting', startedAt: 2000, elapsedSkillMs: 500 },
        loadout: makePlayer('p1', 'Alice').loadout,
      }),
    );
    expect(
      wsB.sent.some(
        (m) =>
          m.type === 'player_updated' &&
          m.player.id === 'p1' &&
          m.player.position.x === 10,
      ),
    ).toBe(true);

    // Chat broadcast + persistence
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'chat', text: '  wc lvl?  ' }),
    );
    const chatMsg = wsB.sent.find((m) => m.type === 'chat_broadcast');
    expect(chatMsg?.type === 'chat_broadcast' && chatMsg.message.text).toBe('wc lvl?');
    expect(storageMap.get('recentChat')).toHaveLength(1);

    // Light fire + alarm scheduling
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'light_fire', x: 4, z: 6 }),
    );
    const fireMsg = wsB.sent.find((m) => m.type === 'fire_lit');
    expect(fireMsg?.type).toBe('fire_lit');
    expect(scheduledAlarm.value).toBe(Date.now() + 120_000);

    // Ping / pong
    await room.webSocketMessage(
      wsB,
      JSON.stringify({ type: 'ping', clientNowMs: 12345 }),
    );
    expect(wsB.sent.some((m) => m.type === 'pong' && m.clientNowMs === 12345)).toBe(
      true,
    );

    // Advance past fire expiry and run alarm
    vi.advanceTimersByTime(121_000);
    await room.alarm();
    expect(wsA.sent.some((m) => m.type === 'fire_expired')).toBe(true);
    expect(wsB.sent.some((m) => m.type === 'radio_sync')).toBe(true);
    expect(storageMap.get('fires')).toEqual([]);

    // Disconnect broadcasts player_left
    await room.webSocketClose(wsA, 1000, 'Bye', true);
    expect(wsA.closed).toBe(true);
    expect(wsB.sent.some((m) => m.type === 'player_left' && m.playerId === 'p1')).toBe(
      true,
    );
  });

  it('validates emotes, enforces 600ms cooldown, and sanitizes statusText', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));

    const { state, sockets } = createFakeState();
    const room = new LobbyRoom(state);

    const wsA = new FakeHibernatableWebSocket();
    const wsB = new FakeHibernatableWebSocket();
    sockets.push(wsA, wsB);

    await room.webSocketMessage(
      wsA,
      JSON.stringify({
        type: 'join',
        player: {
          ...makePlayer('p1', 'Alice'),
          statusText: '  Codando muito intensamente sem parar hoje  ',
        },
      }),
    );
    await room.webSocketMessage(
      wsB,
      JSON.stringify({ type: 'join', player: makePlayer('p2', 'Bob') }),
    );

    const welcomeB = wsB.sent.find((m) => m.type === 'welcome');
    expect(welcomeB?.type).toBe('welcome');
    if (welcomeB?.type === 'welcome') {
      const alice = welcomeB.players.find((p) => p.id === 'p1');
      expect(alice?.statusText).toBe('Codando muito intensamen');
      expect(alice?.statusText?.length).toBe(24);
    }

    // state_update clears statusText when empty string is sent
    await room.webSocketMessage(
      wsA,
      JSON.stringify({
        type: 'state_update',
        position: { x: 2, y: 0, z: 3, rotationY: 0 },
        activeAction: { type: 'idle', startedAt: 1000, elapsedSkillMs: 0 },
        loadout: makePlayer('p1', 'Alice').loadout,
        statusText: '   ',
      }),
    );
    const updated = [...wsB.sent].reverse().find((m) => m.type === 'player_updated');
    expect(
      updated?.type === 'player_updated' && updated.player.statusText === undefined,
    ).toBe(true);

    // Reject unknown emote
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'emote', emoteId: 'invalid_emote' }),
    );
    expect(wsB.sent.filter((m) => m.type === 'player_emote')).toHaveLength(0);

    // Valid emote broadcasts to room
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'emote', emoteId: 'pylon' }),
    );
    expect(wsB.sent.filter((m) => m.type === 'player_emote')).toHaveLength(1);
    const emoteMsg = wsB.sent.find((m) => m.type === 'player_emote');
    expect(
      emoteMsg?.type === 'player_emote' &&
        emoteMsg.playerId === 'p1' &&
        emoteMsg.emoteId === 'pylon',
    ).toBe(true);

    // Second emote within 600ms is throttled
    vi.advanceTimersByTime(300);
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'emote', emoteId: 'heart' }),
    );
    expect(wsB.sent.filter((m) => m.type === 'player_emote')).toHaveLength(1);

    // After 600ms cooldown passes, emote broadcasts again
    vi.advanceTimersByTime(350);
    await room.webSocketMessage(
      wsA,
      JSON.stringify({ type: 'emote', emoteId: 'heart' }),
    );
    expect(wsB.sent.filter((m) => m.type === 'player_emote')).toHaveLength(2);
  });
});

describe('Worker Durable Object routing', () => {
  it('extracts room names from /ws and /ws/<room>', () => {
    expect(extractLobbyRoomName('/ws')).toBe('oakbridge');
    expect(extractLobbyRoomName('/ws/')).toBe('oakbridge');
    expect(extractLobbyRoomName('/ws/lumbridge')).toBe('lumbridge');
    expect(extractLobbyRoomName('/ws/world%201')).toBe('world 1');
    expect(extractLobbyRoomName('/api/health')).toBeNull();
    expect(extractLobbyRoomName('/index.html')).toBeNull();
  });

  it('routes /ws/<room> requests to LOBBY_ROOM.idFromName(room)', async () => {
    const idFromName = vi.fn((name: string) => ({ toString: () => `id:${name}` }));
    const stubFetch = vi.fn(async () => new Response('routed', { status: 200 }));
    const get = vi.fn(() => ({ fetch: stubFetch }));
    const lobbyRoom: DurableObjectNamespaceLike = { idFromName, get };

    const res = await worker.fetch(
      new Request('https://sm-old-lobby.workers.dev/ws/yew-grove'),
      {
        DB: {} as never,
        LOBBY_ROOM: lobbyRoom,
      },
    );

    expect(res.status).toBe(200);
    expect(idFromName).toHaveBeenCalledWith('yew-grove');
    expect(stubFetch).toHaveBeenCalledTimes(1);
  });

  it('returns 503 when LOBBY_ROOM binding is missing on /ws', async () => {
    const res = await worker.fetch(
      new Request('https://sm-old-lobby.workers.dev/ws/oakbridge'),
      { DB: {} as never },
    );
    expect(res.status).toBe(503);
  });
});

describe('LobbyNetworkClient default WebSocket URL', () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('defaults to ws://localhost:8787 on localhost', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('http://localhost:5173/'),
    });
    expect(resolveDefaultLobbyWsUrl()).toBe('ws://localhost:8787');
  });

  it('uses same-origin wss://<host>/ws/oakbridge on HTTPS non-localhost hosts', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('https://sm-old-lobby.workers.dev/'),
    });
    expect(resolveDefaultLobbyWsUrl()).toBe(
      'wss://sm-old-lobby.workers.dev/ws/oakbridge',
    );
  });

  it('uses same-origin ws://<host>/ws/oakbridge on HTTP non-localhost hosts', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: new URL('http://lobby.example.com:8080/'),
    });
    expect(resolveDefaultLobbyWsUrl()).toBe('ws://lobby.example.com:8080/ws/oakbridge');
  });

  it('allows explicit url override and degrades gracefully when offline', () => {
    const client = new LobbyNetworkClient({ url: 'wss://custom.example/ws/test' });
    expect(client.getStatus()).toBe('offline');
  });

  it('kicks previous socket with 4009 and session_replaced on duplicate join, enforces /internal/kick, and respects verified auth headers', async () => {
    const { state } = createFakeState();
    const room = new LobbyRoom(state);
    const ws1 = new FakeHibernatableWebSocket();
    const ws2 = new FakeHibernatableWebSocket();
    state.acceptWebSocket(ws1);
    state.acceptWebSocket(ws2);

    // Pre-attach authoritative auth identity to ws2 (simulating Worker verified session)
    ws2.serializeAttachment({ authUserId: 'auth-u1', authUsername: 'RealName' });

    await room.webSocketMessage(
      ws1,
      JSON.stringify({ type: 'join', player: makePlayer('auth-u1', 'RealName') }),
    );
    await room.webSocketMessage(
      ws2,
      JSON.stringify({ type: 'join', player: makePlayer('spoofed-id', 'SpoofedName') }),
    );

    expect(ws1.closed).toBe(true);
    expect(ws1.closeCode).toBe(4009);
    expect(ws1.sent.some((m) => m.type === 'session_replaced')).toBe(true);
    const welcome2 = ws2.sent.find((m) => m.type === 'welcome');
    expect(welcome2?.type === 'welcome' ? welcome2.selfId : '').toBe('auth-u1');

    // Internal kick endpoint disconnects ws2 cleanly
    const kickRes = await room.fetch(
      new Request('https://lobby.internal/internal/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: 'auth-u1',
          reason: 'Opened on another device.',
        }),
      }),
    );
    expect(kickRes.status).toBe(200);
    expect(ws2.closed).toBe(true);
    expect(ws2.closeCode).toBe(4009);
  });

  it('rate-limits rapid chat spam inside LobbyRoom', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    const { state } = createFakeState();
    const room = new LobbyRoom(state);
    const ws = new FakeHibernatableWebSocket();
    state.acceptWebSocket(ws);

    await room.webSocketMessage(
      ws,
      JSON.stringify({ type: 'join', player: makePlayer('spammer', 'Spammer') }),
    );
    await room.webSocketMessage(ws, JSON.stringify({ type: 'chat', text: 'first' }));
    await room.webSocketMessage(ws, JSON.stringify({ type: 'chat', text: 'too fast' }));

    const broadcastsAfterSpam = ws.sent.filter((m) => m.type === 'chat_broadcast');
    expect(broadcastsAfterSpam).toHaveLength(1);

    vi.advanceTimersByTime(1000);
    await room.webSocketMessage(ws, JSON.stringify({ type: 'chat', text: 'allowed' }));
    expect(ws.sent.filter((m) => m.type === 'chat_broadcast')).toHaveLength(2);
  });

  it('stops reconnecting and calls onSessionReplaced when server sends session_replaced', () => {
    const createdSockets: FakeWebSocket[] = [];
    class FakeWebSocket {
      static readonly OPEN = 1;
      readyState = FakeWebSocket.OPEN;
      private readonly listeners = new Map<string, Array<(ev: unknown) => void>>();
      url: string;
      constructor(url: string) {
        this.url = url;
        createdSockets.push(this);
      }
      addEventListener(type: string, cb: (ev: unknown) => void): void {
        const list = this.listeners.get(type) ?? [];
        list.push(cb);
        this.listeners.set(type, list);
      }
      send(): void {}
      close(): void {}
      emit(type: string, ev: unknown): void {
        for (const cb of this.listeners.get(type) ?? []) cb(ev);
      }
    }

    const origWs = globalThis.WebSocket;
    (globalThis as unknown as { WebSocket: unknown }).WebSocket = FakeWebSocket;
    try {
      const onSessionReplaced = vi.fn();
      const client = new LobbyNetworkClient({
        url: 'wss://lobby.example/ws/oakbridge',
        callbacks: { onSessionReplaced },
      });
      client.connect(makePlayer('u1', 'Player1'), 'tok-xyz');
      const lastFakeWs = createdSockets[createdSockets.length - 1];
      expect(lastFakeWs?.url).toContain('token=tok-xyz');
      lastFakeWs?.emit('open', {});
      lastFakeWs?.emit('message', {
        data: JSON.stringify({
          type: 'session_replaced',
          reason: 'Logged in elsewhere',
        }),
      });
      expect(onSessionReplaced).toHaveBeenCalledWith('Logged in elsewhere');
      expect(client.getStatus()).toBe('offline');
    } finally {
      (globalThis as unknown as { WebSocket: unknown }).WebSocket = origWs;
    }
  });
});
