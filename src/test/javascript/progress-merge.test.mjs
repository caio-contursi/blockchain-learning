import assert from 'node:assert/strict';
import { test } from 'node:test';

// A browser-like stage: storage, window events and a fake /api/progress that keeps one record per account.
class MemoryStorage {
  #items = new Map();
  getItem(key) { return this.#items.has(key) ? this.#items.get(key) : null; }
  setItem(key, value) { this.#items.set(key, String(value)); }
  removeItem(key) { this.#items.delete(key); }
}
globalThis.localStorage = new MemoryStorage();
globalThis.sessionStorage = new MemoryStorage();
globalThis.window = new EventTarget();

const EMPTY = { onboarding: null, lessons: {}, quizScores: {}, streak: { days: 0, lastDate: null, longestDays: 0 } };
const server = new Map();
const requests = [];
globalThis.fetch = async (url, options = {}) => {
  const token = options.headers?.Authorization?.replace('Bearer ', '');
  if (!token) return new Response('{}', { status: 401 });
  const saved = server.get(token) ?? structuredClone(EMPTY);
  requests.push({ url, token });
  if (url === '/api/progress/merge') {
    const change = JSON.parse(options.body);
    // The server keeps the furthest status per lesson, so a repeated merge changes nothing.
    const rank = { started: 1, complete: 2 };
    for (const [id, status] of Object.entries(change.lessons ?? {})) {
      if ((rank[status] ?? 0) > (rank[saved.lessons[id]] ?? 0)) saved.lessons[id] = status;
    }
    if (change.onboarding) saved.onboarding = change.onboarding;
    server.set(token, saved);
  }
  return new Response(JSON.stringify(saved), { status: 200, headers: { 'Content-Type': 'application/json' } });
};

const { setAuthSession, clearAuthSession } = await import('../../main/resources/static/auth.js');
const progress = await import('../../main/resources/static/progress.js');
const GUEST_KEY = 'blocolab.progress.v1';

function signIn(id) {
  setAuthSession(`token-${id}`, { id, nickname: id });
  return progress.initializeAccountProgress(id);
}

function signOut() {
  progress.stopAccountProgress();
  clearAuthSession();
}

test('ACC-04 a guest lesson step and a Lab activity are kept in the browser across a reload', () => {
  progress.recordLessonActivity('lesson-1', undefined, new Date(2026, 11, 10));
  progress.recordLabActivity('lab-hash', 'started');
  const reloaded = JSON.parse(localStorage.getItem(GUEST_KEY));
  assert.ok(reloaded.lessons['lesson-1']);
  assert.equal(reloaded.lessons['lab-hash'], 'started');
  assert.equal(progress.readProgress().lessons['lab-hash'], 'started');
});

test('ACC-09 BIZ-02 guest work merges once into an account with earlier work, and a second account gets no copy', async () => {
  // Account A already finished the Chain class on another device; it has not taken the diagnostic.
  server.set('token-a', { ...structuredClone(EMPTY), lessons: { 'lab-chain': 'complete' } });

  await signIn('a');
  const afterSignIn = structuredClone(server.get('token-a').lessons);
  assert.equal(afterSignIn['lab-chain'], 'complete');
  assert.equal(afterSignIn['lab-hash'], 'started');
  assert.ok(afterSignIn['lesson-1']);
  assert.equal(localStorage.getItem(GUEST_KEY), null, 'the guest copy is cleared after the merge');

  await progress.retryAccountProgress();
  assert.deepEqual(server.get('token-a').lessons, afterSignIn, 'a retried sync does not duplicate or lose work');

  // A fresh session on the same account reads the merged record from the server.
  signOut();
  await signIn('a');
  assert.deepEqual(progress.readProgress().lessons, afterSignIn);
  signOut();

  // Account B signs in on the same device afterwards.
  await signIn('b');
  assert.deepEqual(server.get('token-b')?.lessons ?? {}, {});
  assert.deepEqual(progress.readProgress().lessons, {});
  assert.equal(requests.some(({ url, token }) => url === '/api/progress/merge' && token === 'token-b'), false,
    'nothing from the guest or from account A is sent for account B');
  signOut();
});
