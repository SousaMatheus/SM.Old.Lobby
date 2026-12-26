import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = Number(process.env.PORT ?? 8787);
const DATA_FILE = resolve(__dirname, 'data', 'lobby-state.json');
const FIRE_TTL_MS = 120_000;
const MAX_CHAT_HISTORY = 40;
const RADIO_EPOCH_MS = Date.UTC(2026, 0, 1, 0, 0, 0);

/** @type {Map<string, any>} */
const players = new Map();
/** @type {Map<string, any>} */
const fires = new Map();
/** @type {Array<any>} */
let recentChat = [];

function loadPersistedState() {
  try {
    const raw = readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (Array.isArray(parsed.fires)) {
      for (const fire of parsed.fires) {
        if (fire && typeof fire.id === 'string' && fire.expiresAt > now) {
          fires.set(fire.id, fire);
        }
      }
    }
    if (Array.isArray(parsed.recentChat)) {
      recentChat = parsed.recentChat.slice(-MAX_CHAT_HISTORY);
    }
  } catch {
    // No persisted snapshot yet
  }
}

function savePersistedState() {
  try {
    mkdirSync(dirname(DATA_FILE), { recursive: true });
    const snapshot = {
      savedAt: Date.now(),
      fires: Array.from(fires.values()),
      recentChat: recentChat.slice(-MAX_CHAT_HISTORY),
    };
    writeFileSync(DATA_FILE, JSON.stringify(snapshot, null, 2), 'utf8');
  } catch (err) {
    console.error('[lobby-server] Failed to save snapshot:', err);
  }
}

function getRadioSyncState() {
  return {
    stationId: 'oakbridge-lofi-fm',
    trackIndex: 0,
    epochMs: RADIO_EPOCH_MS,
    serverNowMs: Date.now(),
  };
}

const EMOTE_COOLDOWN_MS = 600;
const VALID_EMOTES = new Set(['heart', 'vibe', 'sleepy', 'yay', 'coffee', 'pylon']);

function sanitizeStatusText(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 24);
  return trimmed ? trimmed : undefined;
}

/** @type {Map<WebSocket, string>} */
const socketToPlayerId = new Map();
/** @type {Map<WebSocket, number>} */
const socketToLastEmoteAt = new Map();

function send(ws, payload) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(payload, excludeSocket = null) {
  const encoded = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client !== excludeSocket && client.readyState === WebSocket.OPEN) {
      client.send(encoded);
    }
  }
}

loadPersistedState();

const wss = new WebSocketServer({ port: PORT });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString('utf8'));
    } catch {
      return;
    }

    if (!msg || typeof msg.type !== 'string') {
      return;
    }

    if (msg.type === 'join' && msg.player && typeof msg.player.id === 'string') {
      for (const [otherWs, otherId] of socketToPlayerId.entries()) {
        if (otherWs !== ws && otherId === msg.player.id) {
          send(otherWs, {
            type: 'session_replaced',
            reason: 'Sua conta foi aberta em outra aba ou dispositivo.',
          });
          socketToPlayerId.delete(otherWs);
          try {
            otherWs.close(4009, 'Session replaced');
          } catch {
            // Ignore close errors
          }
          broadcast({ type: 'player_left', playerId: otherId }, ws);
        }
      }
      const player = {
        ...msg.player,
        combatLevel: 3,
        statusText: sanitizeStatusText(msg.player.statusText),
        lastSeenAt: Date.now(),
      };
      socketToPlayerId.set(ws, player.id);
      players.set(player.id, player);

      send(ws, {
        type: 'welcome',
        selfId: player.id,
        players: Array.from(players.values()),
        fires: Array.from(fires.values()),
        radio: getRadioSyncState(),
        recentChat,
      });

      broadcast({ type: 'player_joined', player }, ws);
      return;
    }

    const playerId = socketToPlayerId.get(ws);
    if (!playerId) {
      return;
    }

    if (msg.type === 'state_update') {
      const existing = players.get(playerId);
      if (!existing) {
        return;
      }
      const hasStatusField = Object.prototype.hasOwnProperty.call(msg, 'statusText');
      const updated = {
        ...existing,
        position: msg.position ?? existing.position,
        activeAction: msg.activeAction ?? existing.activeAction,
        loadout: msg.loadout ?? existing.loadout,
        statusText: hasStatusField
          ? sanitizeStatusText(msg.statusText)
          : existing.statusText,
        combatLevel: 3,
        lastSeenAt: Date.now(),
      };
      players.set(playerId, updated);
      broadcast({ type: 'player_updated', player: updated }, ws);
      return;
    }

    if (msg.type === 'emote' && typeof msg.emoteId === 'string') {
      if (!VALID_EMOTES.has(msg.emoteId)) {
        return;
      }
      const now = Date.now();
      const lastEmoteAt = socketToLastEmoteAt.get(ws) ?? 0;
      if (now - lastEmoteAt < EMOTE_COOLDOWN_MS) {
        return;
      }
      socketToLastEmoteAt.set(ws, now);
      broadcast({
        type: 'player_emote',
        playerId,
        emoteId: msg.emoteId,
        timestamp: now,
      });
      return;
    }

    if (msg.type === 'chat' && typeof msg.text === 'string') {
      const sender = players.get(playerId);
      const text = msg.text.trim().slice(0, 160);
      if (!sender || !text) {
        return;
      }
      const chatMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: playerId,
        username: sender.loadout?.username ?? 'Skiller',
        combatLevel: 3,
        text,
        timestamp: Date.now(),
      };
      recentChat.push(chatMessage);
      if (recentChat.length > MAX_CHAT_HISTORY) {
        recentChat = recentChat.slice(-MAX_CHAT_HISTORY);
      }
      savePersistedState();
      broadcast({ type: 'chat_broadcast', message: chatMessage });
      return;
    }

    if (
      msg.type === 'light_fire' &&
      typeof msg.x === 'number' &&
      typeof msg.z === 'number'
    ) {
      const sender = players.get(playerId);
      const now = Date.now();
      const fire = {
        id: `fire-${now}-${Math.random().toString(36).slice(2, 6)}`,
        x: msg.x,
        z: msg.z,
        litBy: sender?.loadout?.username ?? 'Skiller',
        createdAt: now,
        expiresAt: now + FIRE_TTL_MS,
      };
      fires.set(fire.id, fire);
      savePersistedState();
      broadcast({ type: 'fire_lit', fire });
      return;
    }

    if (msg.type === 'ping' && typeof msg.clientNowMs === 'number') {
      send(ws, {
        type: 'pong',
        clientNowMs: msg.clientNowMs,
        serverNowMs: Date.now(),
      });
    }
  });

  ws.on('close', () => {
    const playerId = socketToPlayerId.get(ws);
    socketToPlayerId.delete(ws);
    socketToLastEmoteAt.delete(ws);
    if (playerId && players.delete(playerId)) {
      broadcast({ type: 'player_left', playerId });
    }
  });
});

// Expire old fires and periodically broadcast radio clock sync
const maintenanceTimer = setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const [fireId, fire] of fires.entries()) {
    if (fire.expiresAt <= now) {
      fires.delete(fireId);
      broadcast({ type: 'fire_expired', fireId });
      changed = true;
    }
  }
  if (changed) {
    savePersistedState();
  }
  broadcast({ type: 'radio_sync', radio: getRadioSyncState() });
}, 15_000);

wss.on('close', () => {
  clearInterval(maintenanceTimer);
});

console.log(
  `[SM.Old.Lobby] Free WebSocket lobby server listening on ws://localhost:${PORT}`,
);
