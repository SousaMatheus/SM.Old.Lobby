export interface GithubDeviceCodeResponse {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
}

export type GithubTokenPollResult =
  | { status: 'ok'; accessToken: string }
  | { status: 'pending' }
  | { status: 'slow_down'; interval?: number }
  | { status: 'error'; error: string };

export interface GithubUserProfile {
  id: number;
  login: string;
  avatarUrl: string | null;
}

const GITHUB_DEVICE_CODE_URL = 'https://github.com/login/device/code';
const GITHUB_ACCESS_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_USER_API_URL = 'https://api.github.com/user';
const USER_AGENT = 'SM.Old.Lobby';

export function sanitizeGithubUsername(login: string): string {
  const cleaned = login.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20);
  if (cleaned.length >= 3) {
    return cleaned;
  }
  return `gh_${cleaned}`.padEnd(3, '0').slice(0, 20);
}

export function formatCollisionUsername(base: string, suffix: string): string {
  const cleanSuffix = suffix.startsWith('_') ? suffix : `_${suffix}`;
  const maxBaseLen = Math.max(1, 20 - cleanSuffix.length);
  return `${base.slice(0, maxBaseLen)}${cleanSuffix}`;
}

export async function requestGithubDeviceCode(
  clientId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GithubDeviceCodeResponse> {
  const body = new URLSearchParams({
    client_id: clientId,
    scope: 'read:user',
  });

  const res = await fetchImpl(GITHUB_DEVICE_CODE_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`GitHub device code request failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    device_code?: string;
    user_code?: string;
    verification_uri?: string;
    expires_in?: number;
    interval?: number;
    error_description?: string;
  };

  if (!data.device_code || !data.user_code || !data.verification_uri) {
    throw new Error(
      data.error_description || 'GitHub did not return a valid device code response.',
    );
  }

  return {
    deviceCode: data.device_code,
    userCode: data.user_code,
    verificationUri: data.verification_uri,
    expiresIn: typeof data.expires_in === 'number' ? data.expires_in : 900,
    interval: typeof data.interval === 'number' ? data.interval : 5,
  };
}

export async function pollGithubDeviceToken(
  clientId: string,
  deviceCode: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GithubTokenPollResult> {
  const body = new URLSearchParams({
    client_id: clientId,
    device_code: deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  });

  const res = await fetchImpl(GITHUB_ACCESS_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': USER_AGENT,
    },
    body: body.toString(),
  });

  if (!res.ok) {
    return {
      status: 'error',
      error: `GitHub token polling failed (HTTP ${res.status}).`,
    };
  }

  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
    interval?: number;
  };

  if (data.access_token) {
    return { status: 'ok', accessToken: data.access_token };
  }

  if (data.error === 'authorization_pending') {
    return { status: 'pending' };
  }

  if (data.error === 'slow_down') {
    return {
      status: 'slow_down',
      interval: typeof data.interval === 'number' ? data.interval : undefined,
    };
  }

  return {
    status: 'error',
    error: data.error_description || data.error || 'GitHub authorization failed.',
  };
}

export async function fetchGithubUser(
  accessToken: string,
  fetchImpl: typeof fetch = fetch,
): Promise<GithubUserProfile> {
  const res = await fetchImpl(GITHUB_USER_API_URL, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': USER_AGENT,
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch GitHub user profile (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    id?: number;
    login?: string;
    avatar_url?: string | null;
  };

  if (typeof data.id !== 'number' || !Number.isFinite(data.id) || !data.login) {
    throw new Error('GitHub user profile response was missing id or login.');
  }

  return {
    id: data.id,
    login: data.login,
    avatarUrl: typeof data.avatar_url === 'string' ? data.avatar_url : null,
  };
}
