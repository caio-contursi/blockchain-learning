const AUTH_TOKEN_KEY = 'bloco-lab-auth-token';
const PROTECTED_ROUTES = new Set(['diagnostico-adaptativo', 'avaliacoes', 'configuracoes', 'painel', 'diagnostico-revisao']);
const RETURN_ROUTES = new Set([
  ...PROTECTED_ROUTES, 'diagnostico', 'aula-1', 'lab-hash', 'lab-block', 'lab-chain',
  'lab-distributed', 'lab-tokens', 'lab-coinbase',
]);

let token = readStoredToken();
let user = null;
let state = token ? 'checking' : 'signed-out';
let restricted = false;
let version = 0;
let verification;
let unauthorized;

function readStoredToken() {
  try {
    globalThis.window?.localStorage?.removeItem('bloco-lab-auth-user');
    return globalThis.window?.localStorage?.getItem(AUTH_TOKEN_KEY) ?? null;
  } catch {
    return null;
  }
}

function publish() {
  globalThis.window?.dispatchEvent(new CustomEvent('blocklab:session', { detail: { state, version } }));
}

function changeSession(nextToken, nextUser) {
  const nextVersion = ++version;
  token = nextToken;
  user = nextUser;
  restricted = false;
  verification = undefined;
  state = token ? 'signed-in' : 'signed-out';
  try {
    if (token) globalThis.window?.localStorage?.setItem(AUTH_TOKEN_KEY, token);
    else globalThis.window?.localStorage?.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // The active page can keep its session when storage is unavailable.
  }
  publish();
  return nextVersion;
}

export const sessionVersion = () => version;
export const getAuthToken = () => token;
export const getCurrentUser = () => user;
export const isAuthenticated = () => state === 'signed-in' && Boolean(user);
export const setAuthSession = (nextToken, nextUser) => changeSession(nextToken, nextUser);
export const clearAuthSession = () => changeSession(null, null);

export function updateSessionUser(profile) {
  if (user && profile?.id === user.id) user = profile;
}

export function onUnauthorized(callback) {
  unauthorized = callback;
}

export function expireSession(expectedVersion) {
  if (expectedVersion !== version || !token) return;
  const expiredVersion = clearAuthSession();
  if (expiredVersion === version) unauthorized?.();
}

globalThis.window?.addEventListener('storage', (event) => {
  if (!token || (event.key !== AUTH_TOKEN_KEY && event.key !== null)) return;
  if (event.newValue !== null || readStoredToken()) return;
  expireSession(version);
});

export function safeReturnRoute(raw) {
  if (typeof raw !== 'string') return null;
  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  const match = /^#([a-z0-9-]+)(\?step=finish)?$/.exec(decoded);
  return match && match[0] === decoded && RETURN_ROUTES.has(match[1]) ? decoded : null;
}

export function signInHash(returnRoute) {
  const target = safeReturnRoute(returnRoute);
  return target ? '#entrar?proximo=' + encodeURIComponent(target) : '#entrar';
}

export function accessDecision(route) {
  const id = route.replace(/^#/, '').split('?')[0];
  if (!PROTECTED_ROUTES.has(id)) return { action: 'allow' };
  if (state === 'checking') return { action: 'wait' };
  if (state === 'offline') return { action: 'retry' };
  if (state === 'signed-out') return { action: 'redirect', to: signInHash('#' + id) };
  if (restricted || (id === 'painel' && !['ADMIN', 'DEV'].includes(user?.role))) {
    return { action: 'restricted' };
  }
  return { action: 'allow' };
}

export function verifyStoredSession() {
  if (!token) return Promise.resolve(null);
  if (verification) return verification;

  const started = version;
  const stored = token;
  state = 'checking';
  user = null;
  restricted = false;
  const pending = Promise.resolve().then(verify);
  verification = pending;
  publish();
  return pending;

  async function verify() {
    if (started !== version) return null;
    try {
      const response = await fetch('/api/auth/me', {
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + stored },
      });
      if (started !== version) return null;
      if (response.status === 401) {
        expireSession(started);
        return null;
      }
      if (response.status === 403) {
        restricted = true;
      } else {
        if (!response.ok) throw new Error('Session verification failed');
        const profile = await response.json();
        if (started !== version) return null;
        user = profile;
      }
      state = 'signed-in';
    } catch {
      if (started !== version) return null;
      state = 'offline';
    } finally {
      if (started === version) verification = undefined;
    }
    publish();
    return user;
  }
}

export async function logoutSession() {
  const previousToken = token;
  const signedOutVersion = clearAuthSession();
  if (previousToken) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + previousToken },
      });
    } catch {
      // Local sign-out already completed.
    }
  }
  return signedOutVersion === version ? '#entrar' : null;
}

export function assertCurrentSession(started) {
  if (started !== version) throw new DOMException('Session changed', 'AbortError');
}

/** Reject late successes and failures alike before consumers can act on them. */
export async function withinSession(started, request) {
  assertCurrentSession(started);
  try {
    const result = await request();
    assertCurrentSession(started);
    return result;
  } catch (error) {
    assertCurrentSession(started);
    throw error;
  }
}
