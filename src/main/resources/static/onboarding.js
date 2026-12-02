import { currentStreak, readProgress, recordLessonActivity, saveOnboarding } from './progress.js';
import { countLearningEvent } from './analytics.js';
import { icon } from './icons.js';

const LANGUAGES = ['pt-BR', 'en'];
const STEPS = [
  ['level', ['beginner', 'bitcoin', 'buyer', 'developer']],
  ['goal', ['news', 'safety', 'build', 'career', 'curious']],
  ['time', ['5', '15', '30']],
  ['style', ['video', 'reading', 'interactive', 'quizzes']],
];
const NEXT_LABS = {
  basics: 'lab-chain',
  safe: 'lab-coinbase',
  news: 'lab-distributed',
  builders: 'lab-block',
  career: 'lab-chain',
  network: 'lab-distributed',
};

let language;
let messages;
let paths;
let draft;
let stepIndex = 0;

export function resetOnboardingDraft() {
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

export async function changeLanguage(next) {
  if (!LANGUAGES.includes(next)) return;
  const dictionary = await getJson(`./i18n/${next}.json`);
  messages = dictionary;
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

export function renderPreferences() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const languageOption = (code, short, name) => `
    <button class="lang-option" type="button" data-lang="${code}" lang="${code}" aria-pressed="${language === code}" title="${name}">
      <span aria-hidden="true">${short}</span><span class="sr-only">${name}</span>
    </button>`;
  return `
    <div class="lang-switch" role="group" aria-label="${message('language')}" data-active="${language}">
      ${languageOption('pt-BR', 'PT', 'Português (Brasil)')}
      ${languageOption('en', 'EN', 'English')}
    </div>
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
let quizKeyHandler;

function showQuestion(container, focusHeading, direction = 'forward') {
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
          ${readProgress().onboarding ? `<button class="quiz-link" type="button" data-cancel-edit>${message('cancel')}</button>` : ''}
          ${key === 'style' ? `<button class="quiz-link" type="button" data-choice="">${message('skipStyle')} <span aria-hidden="true">→</span></button>` : ''}
        </div>
      </div>
    </section>
  `;
  const quiz = container.querySelector('.quiz');
  if (focusHeading) container.querySelector('#question-title').focus();
  container.querySelector('[data-cancel-edit]')?.addEventListener('click', () => {
    resetOnboardingDraft();
    renderLearningHome(container, true);
  });
  container.querySelector('[data-back]')?.addEventListener('click', () => {
    stepIndex -= 1;
    showQuestion(container, true, 'back');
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
      if (!quiz.isConnected) return;
      stepIndex += 1;
      if (stepIndex < STEPS.length) {
        showQuestion(container, true);
        return;
      }
      if (!readProgress().onboarding) countLearningEvent('onboarding_completed');
      saveOnboarding(draft);
      draft = undefined;
      renderLearningHome(container, true);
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

export function renderLearningHome(container, focusHeading = false) {
  const { onboarding, lessons } = readProgress();
  const pathId = paths[onboarding?.level]?.[onboarding?.goal];
  if (draft || !pathId) {
    draft ??= {};
    showQuestion(container, focusHeading);
    return;
  }

  const [title, description, firstTopic, nextTopic] = message(`paths.${pathId}`);
  const lessonAction = { started: 'resumeLesson', complete: 'reviewLesson' }[lessons['lesson-1']] ?? 'startLesson';
  const streak = currentStreak();
  const streakLabel = streak === 1 ? message('streakOne') : message('streak', { days: streak });
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="path-title">
      <p class="learning-step">${message('home')}</p>
      <h1 id="path-title" tabindex="-1">${title}</h1>
      <p>${description}</p>
      <dl class="learning-details">
        <div><dt>${message('daily')}</dt><dd>${message(`choices.${onboarding.time}`)}</dd></div>
        ${onboarding.style ? `<div><dt>${message('preference')}</dt><dd>${message(`choices.${onboarding.style}`)}</dd></div>` : ''}
      </dl>
      <p>${message('firstStep')}</p>
      <ol class="learning-topics">
        <li>${firstTopic}</li>
        <li><a href="#${NEXT_LABS[pathId]}">${nextTopic}</a></li>
      </ol>
      <div class="learning-actions">
        <a class="button button-primary" href="#aula-1">${message(lessonAction)}</a>
        <button class="button button-secondary" type="button" data-edit>${message('changeAnswers')}</button>
      </div>
      ${streak ? `<p class="learning-note">${streakLabel}</p>` : ''}
    </section>
  `;
  if (focusHeading) container.querySelector('#path-title').focus();
  container.querySelector('[data-edit]').addEventListener('click', () => {
    draft = { ...onboarding };
    stepIndex = 0;
    showQuestion(container, true);
  });
}

export function renderFirstLesson(container, onComplete) {
  recordLessonActivity('lesson-1');
  const complete = readProgress().lessons['lesson-1'] === 'complete';
  const feedback = complete ? 'correct' : null;
  container.innerHTML = `
    <article class="learning-panel" aria-labelledby="lesson-title">
      <p class="learning-step">${message('lesson')}</p>
      <h1 id="lesson-title">${message('lessonTitle')}</h1>
      <p>${message('lessonIntro')}</p>
      <p>${message('lessonBody')}</p>
      <p>${message('lessonPractice')}</p>
      <div class="lesson-question" role="group" aria-labelledby="lesson-question-title">
        <h2 id="lesson-question-title">${message('question')}</h2>
        <div class="learning-choices">
          <button class="learning-choice" type="button" data-answer="same" aria-pressed="${feedback === 'correct'}">${message('same')}</button>
          <button class="learning-choice" type="button" data-answer="different" aria-pressed="${feedback === 'tryAgain'}">${message('different')}</button>
        </div>
        <p class="learning-note" role="status" data-feedback>${feedback ? message(feedback) : ''}</p>
      </div>
      <div class="learning-actions">
        <a class="button button-primary" href="#lab-hash">${message('tryHash')}</a>
      </div>
    </article>
    <div id="lesson-save-prompt"></div>
  `;
  const buttons = container.querySelectorAll('[data-answer]');
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const correct = button.dataset.answer === 'same';
      if (correct && readProgress().lessons['lesson-1'] !== 'complete') countLearningEvent('lesson_1_completed');
      recordLessonActivity('lesson-1', { correct: Number(correct), total: 1 });
      buttons.forEach((choice) => choice.setAttribute('aria-pressed', String(choice === button)));
      container.querySelector('[data-feedback]').textContent = message(correct ? 'correct' : 'tryAgain');
      if (correct) onComplete(container.querySelector('#lesson-save-prompt'));
    });
  });
  if (complete) onComplete(container.querySelector('#lesson-save-prompt'));
}
