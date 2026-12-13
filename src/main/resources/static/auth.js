import { assertCurrentSession, expireSession, getAuthToken, sessionVersion, withinSession } from './session.js';

export {
  clearAuthSession, getAuthToken, getCurrentUser, isAuthenticated, logoutSession,
  onUnauthorized, setAuthSession, updateSessionUser, verifyStoredSession,
} from './session.js';

const BODY_METHODS = new Set(['arrayBuffer', 'blob', 'bytes', 'formData', 'json', 'text']);

export async function apiFetch(url, options = {}) {
  const started = sessionVersion();
  const token = getAuthToken();
  const headers = { ...options.headers };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await withinSession(started, () => fetch(url, { ...options, headers }));
  assertCurrentSession(started);
  if (response.status === 401 && token) expireSession(started);
  if (response.status === 429 && String(url).startsWith('/api/rea/')) {
    globalThis.window?.dispatchEvent(new CustomEvent('blocklab:rate-limited'));
  }
  return guardResponse(response, started);
}

/** fetch resolves at headers; callers also need a version check after reading the body. */
function guardResponse(response, started) {
  return new Proxy(response, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      if (BODY_METHODS.has(key)) return (...args) => withinSession(started, () => value.apply(target, args));
      if (key === 'clone') return () => guardResponse(target.clone(), started);
      return value.bind(target);
    },
  });
}
