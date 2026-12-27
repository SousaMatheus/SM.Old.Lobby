import {
  SESSION_TTL_MS,
  generateSaltHex,
  generateSessionToken,
  hashPassword,
  sha256Hex,
  validateCredentials,
  verifyPassword,
} from './auth';
import type { PlayerState } from '../src/types/contracts';
import {
  SESSION_IDLE_LIMIT_MS,
  countUsers,
  createGithubUser,
  createSession,
  createUser,
  deleteSession,
  deleteSessionsByUserId,
  deleteUserById,
  findUserByGithubId,
  findUserByUsername,
  findValidSession,
  getLatestSnapshotTime,
  getPlayerStateRow,
  insertPlayerStateJsonIfAbsent,
  savePlayerSnapshot,
  touchSessionActivity,
  upsertPlayerStateJson,
  upsertPlayerStateJsonIfUnchanged,
  validateSessionStatus,
  type D1DatabaseLike,
} from './db';
import {
  fetchGithubUser,
  formatCollisionUsername,
  pollGithubDeviceToken,
  requestGithubDeviceCode,
  sanitizeGithubUsername,
} from './githubOAuth';
import {
  createCleanAccountState,
  executeBuyTransaction,
  executeSellTransaction,
  needsEconomyReset,
  validatePlayerStateTransition,
} from './stateValidation';

import { LobbyRoom, type DurableObjectNamespaceLike } from './lobbyRoom';

export { LobbyRoom };

export interface AssetsFetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv {
  DB: D1DatabaseLike;
  ASSETS?: AssetsFetcherLike;
  LOBBY_ROOM?: DurableObjectNamespaceLike;
  GITHUB_CLIENT_ID?: string;
  VERSION?: { id: string; tag?: string; timestamp?: string };
}

const SESSION_COOKIE_NAME = 'sm_old_lobby_session';
const DEFAULT_LOBBY_ROOM = 'oakbridge';
const AUTH_RATE_LIMIT_MAX = 25;
const AUTH_RATE_LIMIT_WINDOW_MS = 60_000;
const PERIODIC_SNAPSHOT_INTERVAL_MS = 6 * 60 * 60 * 1000;
const HIGH_VALUE_PURCHASE_SNAPSHOT_GP = 100_000;

const authRateBuckets = new Map<string, number[]>();

export function resetAuthRateLimiterForTests(): void {
  authRateBuckets.clear();
}

function getClientIp(request: Request): string | null {
  const cfIp = request.headers.get('CF-Connecting-IP')?.trim();
  if (cfIp) return cfIp;
  const fwd = request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim();
  return fwd || null;
}

function isAuthRateLimited(request: Request, nowMs: number): boolean {
  const ip = getClientIp(request);
  if (!ip) {
    return false;
  }
  const cutoff = nowMs - AUTH_RATE_LIMIT_WINDOW_MS;
  const existing = (authRateBuckets.get(ip) ?? []).filter((ts) => ts > cutoff);
  if (existing.length >= AUTH_RATE_LIMIT_MAX) {
    authRateBuckets.set(ip, existing);
    return true;
  }
  existing.push(nowMs);
  authRateBuckets.set(ip, existing);
  return false;
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    result[key] = decodeURIComponent(val);
  }
  return result;
}

function extractSessionToken(request: Request, allowQueryParam = false): string | null {
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  if (cookies[SESSION_COOKIE_NAME]) {
    return cookies[SESSION_COOKIE_NAME];
  }
  if (allowQueryParam) {
    try {
      const tokenParam = new URL(request.url).searchParams.get('token')?.trim();
      if (tokenParam) return tokenParam;
    } catch {
      // Ignore invalid URL
    }
  }
  return null;
}

function isAllowedCorsOrigin(origin: string, requestUrl: string): boolean {
  try {
    const reqOrigin = new URL(requestUrl).origin;
    if (origin === reqOrigin) {
      return true;
    }
  } catch {
    // Ignore malformed request URL
  }
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function buildCorsHeaders(request: Request): Headers {
  const headers = new Headers();
  headers.set('Vary', 'Origin');
  const origin = request.headers.get('Origin');
  if (origin && isAllowedCorsOrigin(origin, request.url)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  return headers;
}

function jsonResponse(
  request: Request,
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = buildCorsHeaders(request);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function makeSessionCookie(request: Request, token: string, maxAgeSec: number): string {
  let isHttps = false;
  try {
    isHttps = new URL(request.url).protocol === 'https:';
  } catch {
    isHttps = false;
  }
  const secureFlag = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=${maxAgeSec}`;
}

async function kickExistingLobbySession(
  env: WorkerEnv,
  userId: string,
  reason: string,
  tokenHash?: string,
): Promise<void> {
  if (!env.LOBBY_ROOM) {
    return;
  }
  try {
    const id = env.LOBBY_ROOM.idFromName(DEFAULT_LOBBY_ROOM);
    await env.LOBBY_ROOM.get(id).fetch(
      new Request('https://lobby.internal/internal/kick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, reason, ...(tokenHash ? { tokenHash } : {}) }),
      }),
    );
  } catch {
    // Best-effort instant WebSocket disconnect; D1 session revocation already guarantees blocking
  }
}

export async function handleApiRequest(
  request: Request,
  env: WorkerEnv,
  nowMs = Date.now(),
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
  }

  if (
    request.method === 'POST' &&
    (path === '/api/auth/login' ||
      path === '/api/auth/register' ||
      path === '/api/auth/github/start') &&
    isAuthRateLimited(request, nowMs)
  ) {
    return jsonResponse(
      request,
      { error: 'Muitas tentativas. Aguarde um minuto e tente novamente.' },
      429,
    );
  }

  if (path === '/api/health' && request.method === 'GET') {
    return jsonResponse(request, { ok: true, service: 'sm-old-lobby', nowMs });
  }

  if (path === '/api/version' && request.method === 'GET') {
    return jsonResponse(
      request,
      {
        version: env.VERSION?.id ?? 'dev',
        timestamp: env.VERSION?.timestamp ?? null,
      },
      200,
      { 'Cache-Control': 'no-store' },
    );
  }

  if (path === '/api/stats' && request.method === 'GET') {
    const registeredUsers = await countUsers(env.DB);
    return jsonResponse(request, { ok: true, registeredUsers });
  }

  if (path === '/api/auth/register' && request.method === 'POST') {
    let payload: { username?: string; password?: string; initialState?: unknown };
    try {
      payload = (await request.json()) as {
        username?: string;
        password?: string;
        initialState?: unknown;
      };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }

    const check = validateCredentials(payload.username ?? '', payload.password ?? '');
    if (!check.ok) {
      return jsonResponse(request, { error: check.error }, 400);
    }

    const existing = await findUserByUsername(env.DB, check.username);
    if (existing) {
      return jsonResponse(request, { error: 'Username is already taken.' }, 409);
    }

    const userId = crypto.randomUUID();
    const salt = generateSaltHex();
    const passwordHash = await hashPassword(payload.password ?? '', salt);
    await createUser(env.DB, {
      id: userId,
      username: check.username,
      password_hash: passwordHash,
      password_salt: salt,
      created_at: nowMs,
    });

    const cleanState = createCleanAccountState(
      userId,
      check.username,
      payload.initialState,
      nowMs,
    );

    let rawToken: string;
    try {
      await upsertPlayerStateJson(env.DB, userId, JSON.stringify(cleanState), nowMs);
      rawToken = generateSessionToken();
      const tokenHash = await sha256Hex(rawToken);
      await deleteSessionsByUserId(env.DB, userId);
      await createSession(env.DB, tokenHash, userId, nowMs + SESSION_TTL_MS, nowMs);
    } catch {
      await deleteUserById(env.DB, userId).catch(() => {});
      return jsonResponse(
        request,
        { error: 'Failed to initialize account state. Please try again.' },
        500,
      );
    }

    await kickExistingLobbySession(
      env,
      userId,
      'Sua conta foi aberta em outro dispositivo.',
    );

    return jsonResponse(
      request,
      {
        user: { id: userId, username: check.username },
        token: rawToken,
        state: cleanState,
        serverNowMs: nowMs,
        idleExpiresAt: nowMs + SESSION_IDLE_LIMIT_MS,
      },
      201,
      {
        'Set-Cookie': makeSessionCookie(
          request,
          rawToken,
          Math.floor(SESSION_TTL_MS / 1000),
        ),
      },
    );
  }

  if (path === '/api/auth/login' && request.method === 'POST') {
    let payload: { username?: string; password?: string };
    try {
      payload = (await request.json()) as { username?: string; password?: string };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }

    const cleanUser = (payload.username ?? '').trim();
    const password = payload.password ?? '';
    if (!cleanUser || !password) {
      return jsonResponse(
        request,
        { error: 'Username and password are required.' },
        400,
      );
    }

    const user = await findUserByUsername(env.DB, cleanUser);
    if (!user || !user.password_hash || !user.password_salt) {
      return jsonResponse(request, { error: 'Invalid username or password.' }, 401);
    }

    const valid = await verifyPassword(
      password,
      user.password_salt,
      user.password_hash,
    );
    if (!valid) {
      return jsonResponse(request, { error: 'Invalid username or password.' }, 401);
    }

    const rawToken = generateSessionToken();
    const tokenHash = await sha256Hex(rawToken);
    await deleteSessionsByUserId(env.DB, user.id);
    await createSession(env.DB, tokenHash, user.id, nowMs + SESSION_TTL_MS, nowMs);
    await kickExistingLobbySession(
      env,
      user.id,
      'Sua conta foi aberta em outro dispositivo.',
    );

    return jsonResponse(
      request,
      {
        user: { id: user.id, username: user.username },
        token: rawToken,
        serverNowMs: nowMs,
        idleExpiresAt: nowMs + SESSION_IDLE_LIMIT_MS,
      },
      200,
      {
        'Set-Cookie': makeSessionCookie(
          request,
          rawToken,
          Math.floor(SESSION_TTL_MS / 1000),
        ),
      },
    );
  }

  if (path === '/api/auth/github/start' && request.method === 'POST') {
    const clientId = (env.GITHUB_CLIENT_ID ?? '').trim();
    if (!clientId) {
      return jsonResponse(
        request,
        { error: 'GitHub OAuth is not configured on this server yet.' },
        503,
      );
    }

    try {
      const device = await requestGithubDeviceCode(clientId);
      return jsonResponse(request, device, 200);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to start GitHub Device Flow.';
      return jsonResponse(request, { error: message }, 502);
    }
  }

  if (path === '/api/auth/github/poll' && request.method === 'POST') {
    const clientId = (env.GITHUB_CLIENT_ID ?? '').trim();
    if (!clientId) {
      return jsonResponse(
        request,
        { error: 'GitHub OAuth is not configured on this server yet.' },
        503,
      );
    }

    let payload: { deviceCode?: string };
    try {
      payload = (await request.json()) as { deviceCode?: string };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }

    const deviceCode = (payload.deviceCode ?? '').trim();
    if (!deviceCode) {
      return jsonResponse(request, { error: 'Missing deviceCode.' }, 400);
    }

    const poll = await pollGithubDeviceToken(clientId, deviceCode);
    if (poll.status === 'pending') {
      return jsonResponse(request, { status: 'pending' }, 200);
    }
    if (poll.status === 'slow_down') {
      return jsonResponse(
        request,
        { status: 'slow_down', interval: poll.interval },
        200,
      );
    }
    if (poll.status === 'error') {
      return jsonResponse(request, { status: 'error', error: poll.error }, 400);
    }

    let profile;
    try {
      profile = await fetchGithubUser(poll.accessToken);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to fetch GitHub profile.';
      return jsonResponse(request, { error: message }, 502);
    }

    let user = await findUserByGithubId(env.DB, profile.id);
    if (!user) {
      const baseUsername = sanitizeGithubUsername(profile.login);
      let candidate = baseUsername;
      let attempt = 2;
      while (await findUserByUsername(env.DB, candidate)) {
        const suffix =
          attempt <= 20 ? String(attempt) : crypto.randomUUID().slice(0, 4);
        candidate = formatCollisionUsername(baseUsername, suffix);
        attempt += 1;
      }

      const userId = crypto.randomUUID();
      try {
        await createGithubUser(env.DB, {
          id: userId,
          username: candidate,
          githubId: profile.id,
          githubLogin: profile.login,
          avatarUrl: profile.avatarUrl,
          nowMs,
        });

        const cleanState = createCleanAccountState(userId, candidate, undefined, nowMs);
        await insertPlayerStateJsonIfAbsent(
          env.DB,
          userId,
          JSON.stringify(cleanState),
          nowMs,
        );
        user = {
          id: userId,
          username: candidate,
          password_hash: '',
          password_salt: '',
          created_at: nowMs,
          github_id: profile.id,
          github_login: profile.login,
          avatar_url: profile.avatarUrl,
        };
      } catch (err) {
        const existingUser = await findUserByGithubId(env.DB, profile.id);
        if (!existingUser) {
          throw err;
        }
        user = existingUser;
      }
    }

    let stateRow = await getPlayerStateRow(env.DB, user.id);
    let state: PlayerState | null = null;
    if (!stateRow) {
      const cleanState = createCleanAccountState(
        user.id,
        user.username,
        undefined,
        nowMs,
      );
      await insertPlayerStateJsonIfAbsent(
        env.DB,
        user.id,
        JSON.stringify(cleanState),
        nowMs,
      );
      stateRow = await getPlayerStateRow(env.DB, user.id);
      state = cleanState;
    }
    if (stateRow) {
      try {
        state = JSON.parse(stateRow.state_json) as PlayerState;
      } catch {
        state = state ?? null;
      }
      if (needsEconomyReset(state)) {
        const resetState = createCleanAccountState(
          user.id,
          user.username,
          state ?? undefined,
          nowMs,
        );
        await upsertPlayerStateJson(env.DB, user.id, JSON.stringify(resetState), nowMs);
        state = resetState;
      }
    }

    const rawToken = generateSessionToken();
    const tokenHash = await sha256Hex(rawToken);
    await deleteSessionsByUserId(env.DB, user.id);
    await createSession(env.DB, tokenHash, user.id, nowMs + SESSION_TTL_MS, nowMs);
    await kickExistingLobbySession(
      env,
      user.id,
      'Sua conta foi aberta em outro dispositivo.',
    );

    return jsonResponse(
      request,
      {
        ok: true,
        status: 'ok',
        token: rawToken,
        user: {
          id: user.id,
          username: user.username,
          githubLogin: user.github_login ?? null,
          avatarUrl: user.avatar_url ?? null,
        },
        state,
        serverNowMs: nowMs,
        idleExpiresAt: nowMs + SESSION_IDLE_LIMIT_MS,
      },
      200,
      {
        'Set-Cookie': makeSessionCookie(
          request,
          rawToken,
          Math.floor(SESSION_TTL_MS / 1000),
        ),
      },
    );
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const rawToken = extractSessionToken(request);
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      const existingSession = await findValidSession(env.DB, tokenHash, nowMs);
      await deleteSession(env.DB, tokenHash);
      if (existingSession) {
        await kickExistingLobbySession(
          env,
          existingSession.user_id,
          'Sessão encerrada.',
          tokenHash,
        );
      }
    }
    return jsonResponse(request, { ok: true }, 200, {
      'Set-Cookie': makeSessionCookie(request, '', 0),
    });
  }

  // Authenticated endpoints below
  const rawToken = extractSessionToken(request);
  if (!rawToken) {
    return jsonResponse(request, { error: 'Authentication required.' }, 401);
  }

  const tokenHash = await sha256Hex(rawToken);
  const sessionCheck = await validateSessionStatus(env.DB, tokenHash, nowMs);
  if (sessionCheck.status === 'idle_expired') {
    await deleteSession(env.DB, tokenHash);
    return jsonResponse(
      request,
      {
        error: 'Sessão encerrada após 35 minutos sem interação.',
        code: 'session_idle_expired',
      },
      401,
      {
        'Set-Cookie': makeSessionCookie(request, '', 0),
      },
    );
  }
  if (sessionCheck.status !== 'valid') {
    return jsonResponse(request, { error: 'Session expired or invalid.' }, 401);
  }
  const { session, idleExpiresAt } = sessionCheck;

  if (path === '/api/session/activity' && request.method === 'POST') {
    await touchSessionActivity(env.DB, tokenHash, nowMs);
    const nextIdleExpiresAt = Math.min(
      session.expires_at,
      nowMs + SESSION_IDLE_LIMIT_MS,
    );
    return jsonResponse(request, {
      ok: true,
      serverNowMs: nowMs,
      idleExpiresAt: nextIdleExpiresAt,
      sessionExpiresAt: session.expires_at,
    });
  }

  if (path === '/api/auth/me' && request.method === 'GET') {
    return jsonResponse(request, {
      user: {
        id: session.user_id,
        username: session.username,
        ...(session.github_login ? { githubLogin: session.github_login } : {}),
        ...(session.avatar_url ? { avatarUrl: session.avatar_url } : {}),
      },
      serverNowMs: nowMs,
      idleExpiresAt,
    });
  }

  const loadOrResetPlayerState = async (): Promise<{
    state: PlayerState;
    rowUpdatedAt: number;
  } | null> => {
    let row = await getPlayerStateRow(env.DB, session.user_id);
    if (!row) {
      const cleanState = createCleanAccountState(
        session.user_id,
        session.username,
        undefined,
        nowMs,
      );
      await insertPlayerStateJsonIfAbsent(
        env.DB,
        session.user_id,
        JSON.stringify(cleanState),
        nowMs,
      );
      row = await getPlayerStateRow(env.DB, session.user_id);
      if (!row) {
        return { state: cleanState, rowUpdatedAt: nowMs };
      }
    }

    let parsed: PlayerState | null = null;
    try {
      parsed = JSON.parse(row.state_json) as PlayerState;
    } catch {
      parsed = null;
    }

    if (needsEconomyReset(parsed)) {
      const nextUpdatedAt = Math.max(nowMs, (row.updated_at || 0) + 1);
      const resetState = createCleanAccountState(
        session.user_id,
        session.username,
        parsed ?? undefined,
        nextUpdatedAt,
      );
      const updated = await upsertPlayerStateJsonIfUnchanged(
        env.DB,
        session.user_id,
        JSON.stringify(resetState),
        nextUpdatedAt,
        row.updated_at,
      );
      if (updated) {
        return { state: resetState, rowUpdatedAt: nextUpdatedAt };
      }
      const reread = await getPlayerStateRow(env.DB, session.user_id);
      if (!reread) {
        return null;
      }
      try {
        return {
          state: JSON.parse(reread.state_json) as PlayerState,
          rowUpdatedAt: reread.updated_at,
        };
      } catch {
        return null;
      }
    }

    return { state: parsed as PlayerState, rowUpdatedAt: row.updated_at };
  };

  if (path === '/api/player/state' && request.method === 'GET') {
    const loaded = await loadOrResetPlayerState();
    return jsonResponse(request, { state: loaded?.state ?? null });
  }

  if (path === '/api/player/state' && request.method === 'PUT') {
    let payload: { state?: unknown };
    try {
      payload = (await request.json()) as { state?: unknown };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }
    if (!payload.state || typeof payload.state !== 'object') {
      return jsonResponse(request, { error: 'Missing player state object.' }, 400);
    }

    const loaded = await loadOrResetPlayerState();
    if (!loaded) {
      return jsonResponse(
        request,
        { error: 'Failed to initialize account state.' },
        500,
      );
    }

    const validation = validatePlayerStateTransition(
      loaded.state,
      payload.state,
      session.user_id,
      nowMs,
    );
    if (!validation.ok) {
      return jsonResponse(request, { error: validation.error }, 400);
    }

    const nextUpdatedAt = validation.state.updatedAt;
    const serializedNext = JSON.stringify(validation.state);
    const committed = await upsertPlayerStateJsonIfUnchanged(
      env.DB,
      session.user_id,
      serializedNext,
      nextUpdatedAt,
      loaded.rowUpdatedAt,
    );
    if (!committed) {
      return jsonResponse(
        request,
        { error: 'Account state was updated concurrently. Please reload.' },
        409,
      );
    }

    const lastSnapshotAt = await getLatestSnapshotTime(env.DB, session.user_id);
    if (nowMs - lastSnapshotAt >= PERIODIC_SNAPSHOT_INTERVAL_MS) {
      await savePlayerSnapshot(
        env.DB,
        session.user_id,
        'periodic',
        serializedNext,
        nowMs,
      );
    }

    return jsonResponse(request, { ok: true, updatedAt: nextUpdatedAt });
  }

  if (path === '/api/shop/sell' && request.method === 'POST') {
    let payload: { itemId?: unknown; quantity?: unknown; sellAll?: unknown };
    try {
      payload = (await request.json()) as {
        itemId?: unknown;
        quantity?: unknown;
        sellAll?: unknown;
      };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }

    const loaded = await loadOrResetPlayerState();
    if (!loaded) {
      return jsonResponse(request, { error: 'Failed to load account state.' }, 500);
    }

    const tx = executeSellTransaction(loaded.state, payload, nowMs);
    if (!tx.ok) {
      return jsonResponse(request, { error: tx.error }, tx.status);
    }

    const committed = await upsertPlayerStateJsonIfUnchanged(
      env.DB,
      session.user_id,
      JSON.stringify(tx.state),
      tx.state.updatedAt,
      loaded.rowUpdatedAt,
    );
    if (!committed) {
      return jsonResponse(
        request,
        { error: 'Account state was updated concurrently. Please try again.' },
        409,
      );
    }
    return jsonResponse(request, {
      ok: true,
      state: tx.state,
      revision: tx.state.updatedAt,
      gpDelta: tx.gpDelta,
      message: tx.message,
    });
  }

  if (path === '/api/shop/buy' && request.method === 'POST') {
    let payload: { shopItemId?: unknown; autoEquip?: unknown };
    try {
      payload = (await request.json()) as {
        shopItemId?: unknown;
        autoEquip?: unknown;
      };
    } catch {
      return jsonResponse(request, { error: 'Invalid JSON body.' }, 400);
    }

    const loaded = await loadOrResetPlayerState();
    if (!loaded) {
      return jsonResponse(request, { error: 'Failed to load account state.' }, 500);
    }

    const tx = executeBuyTransaction(loaded.state, payload, nowMs);
    if (!tx.ok) {
      return jsonResponse(request, { error: tx.error }, tx.status);
    }

    const serializedState = JSON.stringify(tx.state);
    const committed = await upsertPlayerStateJsonIfUnchanged(
      env.DB,
      session.user_id,
      serializedState,
      tx.state.updatedAt,
      loaded.rowUpdatedAt,
    );
    if (!committed) {
      return jsonResponse(
        request,
        { error: 'Account state was updated concurrently. Please try again.' },
        409,
      );
    }

    if (Math.abs(tx.gpDelta) >= HIGH_VALUE_PURCHASE_SNAPSHOT_GP) {
      await savePlayerSnapshot(
        env.DB,
        session.user_id,
        `buy:${String(payload.shopItemId ?? 'item')}`,
        serializedState,
        nowMs,
      );
    }

    return jsonResponse(request, {
      ok: true,
      state: tx.state,
      revision: tx.state.updatedAt,
      gpDelta: tx.gpDelta,
      message: tx.message,
    });
  }

  return jsonResponse(request, { error: 'Not found.' }, 404);
}

export function extractLobbyRoomName(pathname: string): string | null {
  if (pathname === '/ws' || pathname === '/ws/') {
    return DEFAULT_LOBBY_ROOM;
  }
  if (pathname.startsWith('/ws/')) {
    const rawSegment = pathname.slice('/ws/'.length).split('/')[0] ?? '';
    let decoded = rawSegment;
    try {
      decoded = decodeURIComponent(rawSegment);
    } catch {
      decoded = rawSegment;
    }
    const sanitized = decoded.trim().slice(0, 64);
    return sanitized || DEFAULT_LOBBY_ROOM;
  }
  return null;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const roomName = extractLobbyRoomName(url.pathname);
    if (roomName !== null) {
      if (!env.LOBBY_ROOM) {
        return new Response('Lobby room binding unavailable.', { status: 503 });
      }
      const forwardedHeaders = new Headers(request.headers);
      forwardedHeaders.delete('X-Auth-User-Id');
      forwardedHeaders.delete('X-Auth-Username');
      forwardedHeaders.delete('X-Auth-Session-Hash');
      forwardedHeaders.delete('X-Auth-Idle-Expires-At');

      const wsToken = extractSessionToken(request, true);
      if (wsToken && env.DB) {
        const nowMs = Date.now();
        const tokenHash = await sha256Hex(wsToken);
        const sessionCheck = await validateSessionStatus(env.DB, tokenHash, nowMs);
        if (sessionCheck.status === 'idle_expired') {
          await deleteSession(env.DB, tokenHash);
          return new Response('Sessão encerrada após 35 minutos sem interação.', {
            status: 401,
          });
        }
        if (sessionCheck.status !== 'valid') {
          return new Response('Session expired or invalid.', { status: 401 });
        }
        forwardedHeaders.set('X-Auth-User-Id', sessionCheck.session.user_id);
        forwardedHeaders.set('X-Auth-Username', sessionCheck.session.username);
        forwardedHeaders.set('X-Auth-Session-Hash', tokenHash);
        forwardedHeaders.set(
          'X-Auth-Idle-Expires-At',
          String(sessionCheck.idleExpiresAt),
        );
      }

      const forwardedRequest = new Request(request, { headers: forwardedHeaders });
      const id = env.LOBBY_ROOM.idFromName(roomName);
      return env.LOBBY_ROOM.get(id).fetch(forwardedRequest);
    }
    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('SM.Old.Lobby Worker API ready.', { status: 200 });
  },
};
