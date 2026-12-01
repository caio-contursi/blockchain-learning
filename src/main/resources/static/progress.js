import { apiFetch } from './auth.js';

const STORAGE_KEY = 'blocolab.progress.v1';
const EMPTY = { onboarding: null, lessons: {}, quizScores: {}, streak: { days: 0, lastDate: null, longestDays: 0 } };

let guestMemory = EMPTY;
let guestStorageWritable = true;
let account = null;

function readGuestProgress() {
  if (!guestStorageWritable) return guestMemory;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved && typeof saved === 'object' ? { ...EMPTY, ...saved } : guestMemory;
  } catch {
    return guestMemory;
  }
}

export function readProgress() {
  return account?.data ?? readGuestProgress();
}

function saveGuestProgress(change) {
  guestMemory = { ...readGuestProgress(), ...change };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(guestMemory));
  } catch {
    guestStorageWritable = false;
  }
}

function clearGuestProgress() {
  guestMemory = EMPTY;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    guestStorageWritable = false;
  }
}

function pendingKey(scope) {
  return `blocolab.pending-progress.v1.${scope.id}`;
}

function readPending(scope) {
  try {
    return JSON.parse(sessionStorage.getItem(pendingKey(scope)));
  } catch {
    return null;
  }
}

function storePending(scope) {
  try {
    if (scope.pending) sessionStorage.setItem(pendingKey(scope), JSON.stringify(scope.pending));
    else sessionStorage.removeItem(pendingKey(scope));
  } catch {
    // Pending updates remain available until this page closes.
  }
}

function hasGuestProgress(guest) {
  return guest.onboarding || guest.streak.lastDate || Object.keys(guest.lessons).length || Object.keys(guest.quizScores).length;
}

async function fetchProgress(change) {
  const response = await apiFetch(change ? '/api/progress/merge' : '/api/progress', change ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(change),
  } : {});
  if (!response.ok) throw new Error('Progress request failed');
  return response.json();
}

function notifySync(status) {
  window.dispatchEvent(new CustomEvent('progress-sync', { detail: status }));
}

function queueProgressSync(scope, load = false) {
  scope.operation = scope.operation.then(async () => {
    if (account !== scope) return;
    try {
      const guest = readGuestProgress();
      if (hasGuestProgress(guest)) {
        const synced = await fetchProgress(guest);
        if (account !== scope) return;
        if (JSON.stringify(readGuestProgress()) === JSON.stringify(guest)) clearGuestProgress();
        scope.data = { ...synced, ...scope.pending };
        load = false;
      }
      if (scope.pending || load) {
        const pending = scope.pending;
        const synced = await fetchProgress(pending);
        if (account !== scope) return;
        if (scope.pending === pending) {
          scope.data = synced;
          scope.pending = null;
          storePending(scope);
        }
      }
      notifySync(scope.pending ? 'pending' : 'saved');
    } catch {
      if (account === scope) notifySync('pending');
    }
  });
  return scope.operation;
}

export function initializeAccountProgress(id) {
  const scope = { id, data: EMPTY, pending: null, operation: Promise.resolve() };
  scope.pending = readPending(scope);
  scope.data = { ...readGuestProgress(), ...scope.pending };
  account = scope;
  return queueProgressSync(scope, true);
}

export function stopAccountProgress() {
  account = null;
}

export function clearDeviceProgress() {
  if (account) {
    account.pending = null;
    storePending(account);
  }
  stopAccountProgress();
  clearGuestProgress();
}

export function retryAccountProgress() {
  if (account) return queueProgressSync(account, true);
}

function updateProgress(change) {
  if (!account) {
    saveGuestProgress(change);
    return;
  }
  account.data = { ...account.data, ...change };
  account.pending = { ...account.pending, ...change };
  storePending(account);
  notifySync('pending');
  void queueProgressSync(account);
}

export function saveOnboarding(answers) {
  updateProgress({ onboarding: { ...answers } });
}

function localDate(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function normalizeDate(date) {
  return date?.split('-').map((part) => part.padStart(2, '0')).join('-') ?? '';
}

export function currentStreak(now = new Date()) {
  const streak = readProgress().streak;
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return [localDate(now), localDate(yesterday)].includes(normalizeDate(streak.lastDate)) ? streak.days : 0;
}

export function recordLessonActivity(id, score, now = new Date()) {
  const progress = readProgress();
  const today = localDate(now);
  const days = normalizeDate(progress.streak.lastDate) === today ? progress.streak.days : currentStreak(now) + 1;
  const streak = {
    days,
    lastDate: today,
    longestDays: Math.max(days, progress.streak.longestDays ?? progress.streak.days),
  };
  const completed = score != null && score.correct === score.total;
  const priorScore = progress.quizScores[id];
  const quizScores = score && (!priorScore || score.correct * priorScore.total >= priorScore.correct * score.total)
    ? { ...progress.quizScores, [id]: score }
    : progress.quizScores;
  const lessons = { ...progress.lessons, [id]: completed ? 'complete' : progress.lessons[id] ?? 'started' };
  if (progress.lessons[id] === lessons[id] && progress.quizScores === quizScores
      && progress.streak.lastDate === today && progress.streak.longestDays === streak.longestDays) return;
  updateProgress({ lessons, quizScores, streak });
}
