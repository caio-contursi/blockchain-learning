import { currentStreak, readProgress, recordLessonActivity, saveOnboarding } from './progress.js';
import { countLearningEvent } from './analytics.js';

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
  return `
    <label class="preference-label">
      <span class="sr-only">${message('language')}</span>
      <select id="language-select">
        <option value="pt-BR" lang="pt-BR" ${language === 'pt-BR' ? 'selected' : ''}>Português (Brasil)</option>
        <option value="en" lang="en" ${language === 'en' ? 'selected' : ''}>English</option>
      </select>
    </label>
    <button class="lab-button" type="button" id="theme-toggle" aria-pressed="${dark}">
      ${message('darkTheme')}
    </button>
  `;
}

function showQuestion(container, focusHeading) {
  const [key, choices] = STEPS[stepIndex];
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="question-title">
      <p class="learning-step">${message('step', { step: stepIndex + 1, total: STEPS.length })}</p>
      <h1 id="question-title" tabindex="-1">${message(key)}</h1>
      ${stepIndex === 0 ? `<p>${message('intro')}</p>` : ''}
      <div class="learning-choices">
        ${choices.map((choice) => `
          <button class="learning-choice ${draft[key] === choice ? 'is-chosen' : ''}" type="button" data-choice="${choice}">
            ${message(`choices.${choice}`)}${draft[key] === choice ? '<span aria-hidden="true"> ✓</span>' : ''}
          </button>
        `).join('')}
      </div>
      <div class="learning-actions">
        ${stepIndex > 0 ? `<button class="button button-secondary" type="button" data-back>${message('back')}</button>` : ''}
        ${key === 'style' ? `<button class="button button-secondary" type="button" data-choice="">${message('skipStyle')}</button>` : ''}
        ${readProgress().onboarding ? `<button class="button button-secondary" type="button" data-cancel-edit>${message('cancel')}</button>` : ''}
      </div>
      <p class="learning-note">${message('security')}</p>
    </section>
  `;
  if (focusHeading) container.querySelector('#question-title').focus();
  container.querySelector('[data-cancel-edit]')?.addEventListener('click', () => {
    resetOnboardingDraft();
    renderLearningHome(container, true);
  });
  container.querySelector('[data-back]')?.addEventListener('click', () => {
    stepIndex -= 1;
    showQuestion(container, true);
  });
  container.querySelectorAll('[data-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      draft[key] = button.dataset.choice || null;
      stepIndex += 1;
      if (stepIndex < STEPS.length) {
        showQuestion(container, true);
        return;
      }
      if (!readProgress().onboarding) countLearningEvent('onboarding_completed');
      saveOnboarding(draft);
      draft = undefined;
      renderLearningHome(container, true);
    });
  });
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
