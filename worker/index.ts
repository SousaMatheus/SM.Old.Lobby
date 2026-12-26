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
  countUsers,
  createGithubUser,
  createSession,
  createUser,
  deleteSession,
  deleteUserById,
  findUserByGithubId,
  findUserByUsername,
  findValidSession,
  getPlayerStateRow,
  insertPlayerStateJsonIfAbsent,
  upsertPlayerStateJson,
  upsertPlayerStateJsonIfUnchanged,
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

function extractSessionToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  const cookies = parseCookies(request.headers.get('Cookie'));
  return cookies[SESSION_COOKIE_NAME] || null;
}

function buildCorsHeaders(request: Request): Headers {
  const headers = new Headers();
  const origin = request.headers.get('Origin');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
  } else {
    headers.set('Access-Control-Allow-Origin', '*');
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

function makeSessionCookie(token: string, maxAgeSec: number): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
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
      await createSession(env.DB, tokenHash, userId, nowMs + SESSION_TTL_MS, nowMs);
    } catch {
      await deleteUserById(env.DB, userId).catch(() => {});
      return jsonResponse(
        request,
        { error: 'Failed to initialize account state. Please try again.' },
        500,
      );
    }

    return jsonResponse(
      request,
      {
        user: { id: userId, username: check.username },
        token: rawToken,
        state: cleanState,
      },
      201,
      { 'Set-Cookie': makeSessionCookie(rawToken, Math.floor(SESSION_TTL_MS / 1000)) },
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
    await createSession(env.DB, tokenHash, user.id, nowMs + SESSION_TTL_MS, nowMs);

    return jsonResponse(
      request,
      {
        user: { id: user.id, username: user.username },
        token: rawToken,
      },
      200,
      { 'Set-Cookie': makeSessionCookie(rawToken, Math.floor(SESSION_TTL_MS / 1000)) },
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
    await createSession(env.DB, tokenHash, user.id, nowMs + SESSION_TTL_MS, nowMs);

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
      },
      200,
      { 'Set-Cookie': makeSessionCookie(rawToken, Math.floor(SESSION_TTL_MS / 1000)) },
    );
  }

  if (path === '/api/auth/logout' && request.method === 'POST') {
    const rawToken = extractSessionToken(request);
    if (rawToken) {
      const tokenHash = await sha256Hex(rawToken);
      await deleteSession(env.DB, tokenHash);
    }
    return jsonResponse(request, { ok: true }, 200, {
      'Set-Cookie': makeSessionCookie('', 0),
    });
  }

  // Authenticated endpoints below
  const rawToken = extractSessionToken(request);
  if (!rawToken) {
    return jsonResponse(request, { error: 'Authentication required.' }, 401);
  }

  const tokenHash = await sha256Hex(rawToken);
  const session = await findValidSession(env.DB, tokenHash, nowMs);
  if (!session) {
    return jsonResponse(request, { error: 'Session expired or invalid.' }, 401);
  }

  if (path === '/api/auth/me' && request.method === 'GET') {
    return jsonResponse(request, {
      user: {
        id: session.user_id,
        username: session.username,
        ...(session.github_login ? { githubLogin: session.github_login } : {}),
        ...(session.avatar_url ? { avatarUrl: session.avatar_url } : {}),
      },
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
    const committed = await upsertPlayerStateJsonIfUnchanged(
      env.DB,
      session.user_id,
      JSON.stringify(validation.state),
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
      gpDelta: tx.gpDelta,
      message: tx.message,
    });
  }

  return jsonResponse(request, { error: 'Not found.' }, 404);
}

const DEFAULT_LOBBY_ROOM = 'oakbridge';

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
      const id = env.LOBBY_ROOM.idFromName(roomName);
      return env.LOBBY_ROOM.get(id).fetch(request);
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
