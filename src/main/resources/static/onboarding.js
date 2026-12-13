import { readProgress, saveOnboarding } from './progress.js';
import { countLearningEvent } from './analytics.js';
import { icon } from './icons.js';

const LANGUAGES = ['pt-BR', 'en'];
const STEPS = [
  ['level', ['beginner', 'bitcoin', 'buyer', 'developer']],
  ['goal', ['news', 'safety', 'build', 'career', 'curious']],
  ['time', ['5', '15', '30']],
  ['style', ['video', 'reading', 'interactive', 'quizzes']],
];
let language;
let messages;
let paths;
let draft;
let stepIndex = 0;
let quizKeyHandler;

export function resetOnboardingDraft() {
  document.removeEventListener('keydown', quizKeyHandler);
  quizKeyHandler = undefined;
  draft = undefined;
  stepIndex = 0;
}

export function clearLearningPreferences() {
  try {
    localStorage.removeItem('blocolab.language');
    localStorage.removeItem('blocolab.theme');
  } catch {
    // There are no accessible preferences to remove.
  }
}

function readSetting(key) {
  try {
    return localStorage.getItem(`blocolab.${key}`);
  } catch {
    return null;
  }
}

function writeSetting(key, value) {
  try {
    localStorage.setItem(`blocolab.${key}`, value);
  } catch {
    // Settings still apply to the open page.
  }
}

async function getJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load ${url}`);
  return response.json();
}

const dictionaries = new Map();
function loadDictionary(code) {
  if (!dictionaries.has(code)) {
    dictionaries.set(code, getJson(`./i18n/${code}.json`).catch((error) => {
      dictionaries.delete(code);
      throw error;
    }));
  }
  return dictionaries.get(code);
}
let otherMessages;
const otherLanguage = (code) => (code === 'en' ? 'pt-BR' : 'en');

export async function changeLanguage(next) {
  if (!LANGUAGES.includes(next)) return;
  const [dictionary, other] = await Promise.all([
    loadDictionary(next),
    loadDictionary(otherLanguage(next)).catch(() => null), // only for steady widths (G1); the page works without it
  ]);
  messages = dictionary;
  otherMessages = other;
  language = next;
  document.documentElement.lang = next;
  writeSetting('language', next);
}

export async function initOnboarding() {
  const savedLanguage = readSetting('language');
  const preferredLanguage = (navigator.languages || [navigator.language])
    .map((value) => value?.split('-')[0].toLowerCase())
    .find((value) => value === 'pt' || value === 'en');
  applyTheme(readSetting('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await Promise.all([
    changeLanguage(LANGUAGES.includes(savedLanguage) ? savedLanguage : preferredLanguage === 'pt' ? 'pt-BR' : 'en'),
    getJson('./config/paths.json').then((config) => { paths = config; }),
  ]);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#171420' : '#f8f8fc';
}

export function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(theme);
  writeSetting('theme', theme);
}

export function message(key, values = {}) {
  const value = key.split('.').reduce((entry, token) => entry?.[token], messages);
  return typeof value === 'string' ? value.replace(/\{(\w+)\}/g, (match, token) => values[token] ?? match) : value;
}

/**
 * Goal 22 G1: a label that keeps the width of its longer translation. Both labels share one grid cell; the other
 * language's label is invisible and aria-hidden, so only the active one is read out and the header does not move.
 */
export function steadyLabel(key) {
  const active = message(key);
  const other = key.split('.').reduce((entry, token) => entry?.[token], otherMessages);
  const alt = typeof other === 'string' && other !== active
    ? `<span class="steady-label-alt" aria-hidden="true" lang="${otherLanguage(language)}">${other}</span>` : '';
  return `<span class="steady-label"><span>${active}</span>${alt}</span>`;
}

/** A2: the one language button switches to the other language; its name is written in that language. */
export function languageSwitchTarget(current) {
  return current === 'en'
    ? { code: 'pt-BR', label: message('languageSwitch.toPt') }
    : { code: 'en', label: message('languageSwitch.toEn') };
}

/** Updates the language button after a change (or a failed change) without rebuilding the preferences. */
export function setLanguageButton(button, current) {
  const target = languageSwitchTarget(current);
  button.dataset.active = current;
  button.dataset.switchTo = target.code;
  button.lang = target.code;
  button.setAttribute('aria-label', target.label);
  button.title = target.label;
  button.querySelectorAll('[data-lang]').forEach((option) => {
    option.dataset.current = String(option.dataset.lang === current);
  });
}

export function renderPreferences() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const option = (code, short) => `<span class="lang-option" data-lang="${code}" data-current="${language === code}">${short}</span>`;
  const switchTo = languageSwitchTarget(language);
  return `
    <button class="lang-switch" type="button" id="lang-toggle" data-active="${language}" data-switch-to="${switchTo.code}"
      lang="${switchTo.code}" aria-label="${switchTo.label}" title="${switchTo.label}">
      <span class="lang-switch-options" aria-hidden="true">${option('pt-BR', 'PT')}${option('en', 'EN')}</span>
    </button>
    <button class="theme-switch" type="button" role="switch" id="theme-toggle" aria-checked="${dark}" aria-label="${message('darkTheme')}" title="${message('darkTheme')}">
      <span class="theme-switch-track" aria-hidden="true">
        <svg class="theme-switch-icon theme-switch-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <circle cx="12" cy="12" r="4"/>
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>
        </svg>
        <svg class="theme-switch-icon theme-switch-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>
        </svg>
        <span class="theme-switch-thumb"></span>
      </span>
    </button>
  `;
}

const CHOICE_ICONS = {
  beginner: 'spark',
  bitcoin: 'coinbase',
  buyer: 'tokens',
  developer: 'code',
  news: 'news',
  safety: 'shield',
  build: 'block',
  career: 'target',
  curious: 'bulb',
  5: 'bolt',
  15: 'clock',
  30: 'graduation',
  video: 'play',
  reading: 'book',
  interactive: 'cursor',
  quizzes: 'clipboard',
};
const ADVANCE_DELAY = 320;

function showQuestion(container, onExit, focusHeading, direction = 'forward') {
  const [key, choices] = STEPS[stepIndex];
  const total = STEPS.length;
  container.innerHTML = `
    <section class="learning-panel quiz" aria-labelledby="question-title">
      <div class="quiz-decor" aria-hidden="true">
        ${icon('block', 'quiz-float quiz-float-1')}${icon('chain', 'quiz-float quiz-float-2')}${icon('hash', 'quiz-float quiz-float-3')}
      </div>
      <div class="quiz-top">
        <p class="learning-step">${message('step', { step: stepIndex + 1, total })}</p>
        <div class="quiz-progress" aria-hidden="true">
          ${STEPS.map((_, index) => `<span class="quiz-segment${index < stepIndex ? ' is-done' : index === stepIndex ? ' is-current' : ''}"></span>`).join('')}
        </div>
      </div>
      <div class="quiz-stage" data-direction="${direction}">
        <h1 id="question-title" tabindex="-1">${message(key)}</h1>
        ${stepIndex === 0 ? `<p class="quiz-intro">${message('intro')}</p>` : ''}
        <div class="quiz-choices" data-count="${choices.length}">
          ${choices.map((choice, index) => `
            <button class="quiz-choice${draft[key] === choice ? ' is-chosen' : ''}" type="button" data-choice="${choice}" style="--i:${index}">
              <span class="quiz-choice-icon">${icon(CHOICE_ICONS[choice])}</span>
              <span class="quiz-choice-label">${message(`choices.${choice}`)}</span>
              <kbd class="quiz-key" aria-hidden="true">${index + 1}</kbd>
              <span class="quiz-check" aria-hidden="true">${icon('check')}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="quiz-actions">
        ${stepIndex > 0 ? `<button class="quiz-link" type="button" data-back><span aria-hidden="true">←</span> ${message('back')}</button>` : '<span></span>'}
        <div class="quiz-actions-end">
          <button class="quiz-link" type="button" data-cancel-edit>${message('cancel')}</button>
          ${key === 'style' ? `<button class="quiz-link" type="button" data-choice="">${message('skipStyle')} <span aria-hidden="true">→</span></button>` : ''}
        </div>
      </div>
    </section>
  `;
  const quiz = container.querySelector('.quiz');
  if (focusHeading) container.querySelector('#question-title').focus();
  container.querySelector('[data-cancel-edit]').addEventListener('click', () => {
    resetOnboardingDraft();
    onExit();
  });
  container.querySelector('[data-back]')?.addEventListener('click', () => {
    stepIndex -= 1;
    showQuestion(container, onExit, true, 'back');
  });

  let answered = false;
  function choose(button) {
    if (answered) return;
    answered = true;
    draft[key] = button.dataset.choice || null;
    quiz.classList.add('is-answering');
    quiz.querySelectorAll('.quiz-choice').forEach((choice) => choice.classList.toggle('is-chosen', choice === button));
    quiz.querySelector('.quiz-segment.is-current')?.classList.add('is-done');
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => {
      if (!quiz.isConnected || !draft) return;
      stepIndex += 1;
      if (stepIndex < STEPS.length) {
        showQuestion(container, onExit, true);
        return;
      }
      if (!readProgress().onboarding) countLearningEvent('onboarding_completed');
      saveOnboarding(draft);
      resetOnboardingDraft();
      onExit();
    }, button.dataset.choice && !reduceMotion ? ADVANCE_DELAY : 0);
  }
  container.querySelectorAll('[data-choice]').forEach((button) => {
    button.addEventListener('click', () => choose(button));
  });

  if (quizKeyHandler) document.removeEventListener('keydown', quizKeyHandler);
  quizKeyHandler = (event) => {
    if (!quiz.isConnected) {
      document.removeEventListener('keydown', quizKeyHandler);
      quizKeyHandler = undefined;
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
    const button = quiz.querySelectorAll('.quiz-choice')[Number(event.key) - 1];
    if (!button) return;
    event.preventDefault();
    button.focus();
    choose(button);
  };
  document.addEventListener('keydown', quizKeyHandler);
}

export function renderOnboardingQuiz(container, onExit) {
  draft ??= { ...readProgress().onboarding };
  showQuestion(container, onExit, false);
}

export function learningPathId(onboarding) {
  return paths[onboarding?.level]?.[onboarding?.goal];
}

