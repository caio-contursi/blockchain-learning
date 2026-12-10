const AUTH_TOKEN_KEY = 'bloco-lab-auth-token';
let currentToken = readStoredToken();
let currentUser = null;
let unauthorizedHandler = null;

function readStoredToken() {
  try {
    localStorage.removeItem('bloco-lab-auth-user');
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function onUnauthorized(callback) {
  unauthorizedHandler = callback;
}

window.addEventListener('storage', (event) => {
  if (event.key === AUTH_TOKEN_KEY && event.newValue === null && currentToken) {
    currentToken = null;
    currentUser = null;
    unauthorizedHandler?.();
  }
});

export function getAuthToken() {
  return currentToken;
}

export function getCurrentUser() {
  return currentUser;
}

export function isAuthenticated() {
  return Boolean(currentToken && currentUser);
}

export function setAuthSession(token, user) {
  currentToken = token;
  currentUser = user;
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Ignora falha de quota local
  }
}

export function clearAuthSession() {
  currentToken = null;
  currentUser = null;
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignora falha
  }
}

export async function verifyStoredSession() {
  if (!currentToken) {
    clearAuthSession();
    return null;
  }
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${currentToken}` },
    });
    if (res.status === 401) {
      clearAuthSession();
      return null;
    }
    if (res.ok) currentUser = await res.json();
    return currentUser;
  } catch {
    return currentUser;
  }
}

export async function logoutSession() {
  if (currentToken) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${currentToken}` },
      });
    } catch {
      // Ignora erro de rede ao sair
    }
  }
  clearAuthSession();
}

export async function apiFetch(url, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  const token = currentToken;
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { ...options, headers });
  if (response.status === 429 && String(url).startsWith('/api/rea/')) {
    window.dispatchEvent(new CustomEvent('blocklab:rate-limited'));
  }
  if (response.status === 401 && token && currentToken === token) {
    clearAuthSession();
    if (unauthorizedHandler) unauthorizedHandler();
  }
  return response;
}
