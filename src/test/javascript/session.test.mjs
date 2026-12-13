import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindForm, signInPageOptions } from '../../main/resources/static/auth-ui.js';
import { apiFetch } from '../../main/resources/static/auth.js';
import {
  accessDecision, clearAuthSession, getAuthToken, getCurrentUser, logoutSession, onUnauthorized,
  safeReturnRoute, sessionVersion, setAuthSession, verifyStoredSession,
} from '../../main/resources/static/session.js';

const user = { id: 'user', role: 'USER', nickname: 'learner' };
const dev = { id: 'dev', role: 'DEV', nickname: 'developer' };

test('UX-07 accepts only the allowed internal destinations and exact class finish step', () => {
  const destinations = [
    '#diagnostico', '#diagnostico-adaptativo', '#avaliacoes', '#configuracoes', '#painel', '#aula-1',
    '#lab-hash', '#lab-block', '#lab-chain', '#lab-distributed', '#lab-tokens', '#lab-coinbase',
  ];
  for (const target of destinations) {
    assert.equal(safeReturnRoute(target), target);
    const finish = target + '?step=finish';
    assert.equal(safeReturnRoute(encodeURIComponent(finish)), finish);
  }
  for (const target of [
    undefined, null, '', 'painel', '#inicio', '#entrar', '#redefinir-senha', '#lab-unknown', '#//outside.example',
    '//outside.example', 'https://outside.example', '#lab-hash?step=other',
    '#lab-hash?step=finish&next=//outside.example', '#lab-hash#configuracoes',
    '#lab-hash%0A', '#lab-hash\n', '#lab-hash%5C', '#lab-hash%00', '#lab-hash%', '%2523painel',
  ]) {
    assert.equal(safeReturnRoute(target), null, String(target));
  }
  assert.deepEqual(accessDecision('configuracoes'), { action: 'redirect', to: '#entrar?proximo=%23configuracoes' });
  assert.deepEqual(accessDecision('lab-block'), { action: 'allow' });
  assert.deepEqual(accessDecision('diagnostico'), { action: 'allow' }, 'the Home diagnostic stays public (Decision 14)');
  assert.equal(signInPageOptions('#entrar?proximo=%23aula-1%3Fstep%3Dfinish').proximo, '#aula-1?step=finish');
  assert.equal(signInPageOptions('#entrar?proximo=%2523painel').proximo, null);
});

test('UX-08 submission focuses the first invalid field and ignores a duplicate while pending', async (t) => {
  let focused;
  const makeElement = (id, name) => {
    const attrs = new Map();
    return {
      id, name, textContent: '', disabled: false,
      getAttribute: (key) => attrs.get(key),
      setAttribute: (key, value) => attrs.set(key, value),
      removeAttribute: (key) => attrs.delete(key),
      focus: () => { focused = name; },
    };
  };
  const nickname = makeElement('nickname', 'nickname');
  const password = makeElement('password', 'password');
  const button = makeElement();
  const alert = makeElement();
  const nicknameError = makeElement();
  const passwordError = makeElement();
  const elements = Object.assign([nickname, password], { namedItem: (name) => elements.find((input) => input.name === name) });
  const controls = {
    '[type="submit"]': button,
    '[role="alert"]': alert,
    '#nickname-error': nicknameError,
    '#password-error': passwordError,
  };
  const handlers = {};
  const form = {
    ...makeElement(), elements, isConnected: true,
    querySelector: (selector) => controls[selector],
    addEventListener: (type, callback) => { handlers[type] = callback; },
  };
  t.mock.method(globalThis, 'FormData', class {
    constructor(source) { assert.equal(source, form); }
  });
  let invalid = new Map([['nickname', 'Required'], ['password', 'Required']]);
  const response = Promise.withResolvers();
  let submissions = 0;
  bindForm(form, () => { submissions += 1; return response.promise; }, { validate: () => invalid });
  const submit = () => handlers.submit({ preventDefault() {} });
  await submit();
  assert.equal(focused, 'nickname');
  assert.equal(nickname.getAttribute('aria-invalid'), 'true');
  assert.equal(nickname.getAttribute('aria-describedby'), 'nickname-error');
  assert.equal(passwordError.textContent, 'Required');
  assert.equal(submissions, 0);

  invalid = new Map();
  handlers.input({ target: nickname });
  assert.equal(nickname.getAttribute('aria-invalid'), undefined);
  assert.equal(nicknameError.textContent, '');
  const submission = submit();
  await submit();
  assert.equal(form.getAttribute('aria-busy'), 'true');
  assert.equal(form.getAttribute('data-pending'), '');
  assert.equal(submissions, 1);
  response.resolve();
  await submission;
  assert.equal(button.disabled, false);
  assert.equal(form.getAttribute('aria-busy'), undefined);
});

test('UX-09 restore keeps the token offline or when restricted and clears it on a current 401', async (t) => {
  const events = [];
  const window = new EventTarget();
  t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline'); });
  globalThis.window = window;
  t.after(() => { delete globalThis.window; });
  window.addEventListener('blocklab:session', ({ detail }) => events.push(detail));
  let expired = 0;
  onUnauthorized(() => { expired += 1; });
  t.after(() => { onUnauthorized(null); clearAuthSession(); });
  setAuthSession('stored-token', user);
  const started = sessionVersion();
  const checking = verifyStoredSession();
  assert.equal(verifyStoredSession(), checking);
  assert.equal(getCurrentUser(), null);
  assert.deepEqual(accessDecision('configuracoes'), { action: 'wait' });
  assert.deepEqual(accessDecision('aula-1'), { action: 'allow' });
  assert.equal(await checking, null);
  assert.equal(getAuthToken(), 'stored-token');
  assert.deepEqual(accessDecision('configuracoes'), { action: 'retry' });
  assert.deepEqual(events.at(-1), { state: 'offline', version: started });

  globalThis.fetch = async () => new Response(null, { status: 403 });
  assert.equal(await verifyStoredSession(), null);
  assert.equal(getAuthToken(), 'stored-token');
  assert.deepEqual(accessDecision('configuracoes'), { action: 'restricted' });
  assert.deepEqual(events.at(-1), { state: 'signed-in', version: started });

  globalThis.fetch = async () => Response.json(user);
  assert.deepEqual(await verifyStoredSession(), user);
  assert.deepEqual(accessDecision('configuracoes'), { action: 'allow' });
  assert.deepEqual(accessDecision('painel'), { action: 'restricted' });
  setAuthSession('dev-token', dev);
  assert.deepEqual(accessDecision('painel'), { action: 'allow' });

  globalThis.fetch = async () => new Response(null, { status: 401 });
  assert.equal(await verifyStoredSession(), null);
  assert.equal(getAuthToken(), null);
  assert.equal(expired, 1);
  assert.deepEqual(events.at(-1), { state: 'signed-out', version: started + 2 });
  assert.deepEqual(accessDecision('painel'), { action: 'redirect', to: '#entrar?proximo=%23painel' });
});

test('UX-10 stale API success, 401 and network failure are ignored after a new sign-in', async (t) => {
  const replies = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()];
  let requests = 0;
  t.mock.method(globalThis, 'fetch', () => replies[requests++].promise);
  let expired = 0;
  onUnauthorized(() => { expired += 1; });
  t.after(() => { onUnauthorized(null); clearAuthSession(); });
  setAuthSession('same-token', user);
  const version = sessionVersion();
  const pending = replies.map(() => assert.rejects(apiFetch('/api/account'), { name: 'AbortError' }));
  // A version change still invalidates old requests when the token text repeats.
  setAuthSession('same-token', dev);
  replies[0].resolve(Response.json(user));
  replies[1].resolve(new Response(null, { status: 401 }));
  replies[2].reject(new TypeError('network failure'));
  await Promise.all(pending);
  assert.equal(sessionVersion(), version + 1);
  assert.equal(getCurrentUser(), dev);
  assert.equal(expired, 0);
});

test('UX-10 an old body and an old stored-session verification cannot update the new session', async (t) => {
  const body = Promise.withResolvers();
  const verification = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', (url) => (
    url === '/api/auth/me' ? verification.promise : Promise.resolve({ ok: true, json: () => body.promise })
  ));
  t.after(clearAuthSession);
  setAuthSession('user-token', user);
  const response = await apiFetch('/api/account');
  const data = assert.rejects(response.json(), { name: 'AbortError' });
  const checking = verifyStoredSession();
  await Promise.resolve();
  setAuthSession('dev-token', dev);
  verification.resolve(Response.json(user));
  body.resolve(user);
  assert.equal(await checking, null);
  await data;
  assert.equal(getCurrentUser(), dev);
});

test('UX-10 logout hides the old profile before POST finishes and cannot redirect a newer session', async (t) => {
  const reply = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, '/api/auth/logout');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, 'Bearer user-token');
    return reply.promise;
  });
  t.after(clearAuthSession);
  setAuthSession('user-token', user);
  const version = sessionVersion();
  const logout = logoutSession();
  assert.equal(getCurrentUser(), null);
  assert.equal(getAuthToken(), null);
  assert.equal(sessionVersion(), version + 1);
  assert.equal(accessDecision('configuracoes').action, 'redirect');
  setAuthSession('dev-token', dev);
  reply.resolve(new Response(null, { status: 204 }));
  assert.equal(await logout, null);
  assert.equal(getCurrentUser(), dev);
});


test('UX-10 a current API 401 clears the profile and notifies once', async (t) => {
  const reply = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', () => reply.promise);
  let expired = 0;
  onUnauthorized(() => { expired += 1; });
  t.after(() => { onUnauthorized(null); clearAuthSession(); });
  setAuthSession('current-token', user);
  const first = apiFetch('/api/account');
  const second = assert.rejects(apiFetch('/api/progress'), { name: 'AbortError' });
  reply.resolve(new Response(null, { status: 401 }));
  assert.equal((await first).status, 401);
  await second;
  assert.equal(getCurrentUser(), null);
  assert.equal(getAuthToken(), null);
  assert.equal(expired, 1);
});
