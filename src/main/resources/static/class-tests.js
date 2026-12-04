import { apiFetch } from './auth.js';
import { message } from './onboarding.js';

const t = (key, values) => message('classTests.' + key, values);
const CLASS_IDS = ['lesson1', 'hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];
const classRoute = (id) => (id === 'lesson1' ? 'aula-1' : `lab-${id}`);
const className = (id) => message('adminProgress.classes.' + id);
const stepTitle = (id, step) => message(`labCurriculum.${id}.${step}`)?.[0] ?? step;
const stepLink = (id, step) => `#${classRoute(id)}?step=${encodeURIComponent(step)}`;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function ensureStyles() {
  if (document.querySelector('link[data-class-tests]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = './class-tests.css?v=1';
  link.dataset.classTests = '';
  document.head.append(link);
}

async function json(path, options = {}) {
  const headers = { ...(options.headers ?? {}), 'Accept-Language': document.documentElement.lang };
  const response = await apiFetch(path, { ...options, headers });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export async function renderClassTests(container) {
  ensureStyles();
  container.innerHTML = `<p role="status">${t('loading')}</p>`;
  try {
    drawCards(container, await json('/api/class-tests'));
  } catch {
    container.innerHTML = `<p class="auth-error" role="alert">${t('error')}</p>`;
  }
}

function drawCards(container, summary) {
  const byClass = Object.fromEntries(summary.map((item) => [item.labClass, item]));
  container.innerHTML = `<ul class="class-test-grid" role="list">${CLASS_IDS.map((id) => {
    const item = byClass[id] ?? { classFinished: false, status: 'not_started', answeredCount: 0 };
    const locked = !item.classFinished;
    let status = t('status.not_started');
    if (item.status === 'in_progress') status = t('status.in_progress', { done: item.answeredCount });
    if (item.status === 'completed') status = t('status.completed', { score: item.scorePercent });
    const action = locked ? `<button class="button button-secondary" type="button" disabled aria-describedby="ct-reason-${id}">${t('locked')}</button>`
      : `<button class="button button-primary" type="button" data-test-class="${id}">${t('action.' + item.status)}</button>`;
    return `<li class="class-test-card${locked ? ' is-locked' : ''}">
      <h3>${escapeHtml(className(id))}</h3>
      <p class="class-test-status">${locked ? '' : status}</p>
      ${locked ? `<p id="ct-reason-${id}" class="class-test-reason">${t('lockedReason', { name: className(id) })}</p>` : ''}
      <div class="class-test-actions">${action}${locked ? `<a href="#${classRoute(id)}">${t('goToClass')}</a>` : ''}</div>
    </li>`;
  }).join('')}</ul>`;
  container.querySelectorAll('[data-test-class]').forEach((button) => button.addEventListener('click', () => {
    const id = button.dataset.testClass;
    runTest(container, id, false, () => renderClassTests(container));
  }));
}

async function runTest(container, id, retake, back) {
  container.innerHTML = `<p role="status">${t('loading')}</p>`;
  try {
    show(container, id, await json(`/api/class-tests/${id}?retake=${retake}`, { method: 'POST' }), back);
  } catch {
    container.innerHTML = `<p class="auth-error" role="alert">${t('error')}</p><button class="button button-secondary" type="button" data-back>${t('back')}</button>`;
    container.querySelector('[data-back]').addEventListener('click', back);
  }
}

function show(container, id, state, back) {
  if (state.status === 'completed') drawResult(container, id, state, back);
  else drawQuestion(container, id, state, back);
}

function drawQuestion(container, id, state, back) {
  const q = state.question;
  const started = performance.now();
  let switches = 0;
  let chosen = false;
  container.innerHTML = `
    <section class="panel class-test-panel" aria-labelledby="ct-title">
      <h3 id="ct-title">${escapeHtml(className(id))}</h3>
      <p class="class-test-status">${t('question', { current: state.answeredCount + 1, total: state.totalQuestions })}</p>
      <progress max="${state.totalQuestions}" value="${state.answeredCount}" aria-label="${t('progress')}"></progress>
      <form>
        <fieldset class="question"><legend class="question-legend" tabindex="-1">${escapeHtml(q.prompt)}</legend>
          ${q.options.map((option, index) => `<label class="option"><input type="radio" name="answer" value="${index}" required><span>${escapeHtml(option)}</span></label>`).join('')}
        </fieldset>
        <div class="form-actions"><button class="button button-primary" type="submit">${t('submit')}</button>
          <button class="button button-secondary" type="button" data-back>${t('pause')}</button></div>
        <p role="alert" class="auth-error" data-error></p>
      </form>
    </section>`;
  const form = container.querySelector('form');
  container.querySelector('.question-legend').focus();
  container.querySelector('[data-back]').addEventListener('click', back);
  form.querySelectorAll('input').forEach((input) => input.addEventListener('change', () => {
    if (chosen) switches += 1;
    chosen = true;
  }));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      const next = await json(`/api/class-tests/${id}/answer`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ questionId: q.id, selectedOption: Number(new FormData(form).get('answer')),
          responseTimeMs: Math.round(performance.now() - started), optionSwitches: switches, confidence: 'MEDIUM' }),
      });
      show(container, id, next, back);
    } catch {
      button.disabled = false;
      form.querySelector('[data-error]').textContent = t('answerError');
    }
  });
}

function stepList(id, steps, className) {
  return steps.length ? `<ul class="${className}">${steps.map((step) =>
    `<li><a href="${stepLink(id, step)}">${escapeHtml(stepTitle(id, step))}</a></li>`).join('')}</ul>` : `<p>${t('noneHere')}</p>`;
}

function drawResult(container, id, state, back) {
  const r = state.report;
  container.innerHTML = `
    <section class="panel class-test-panel" aria-labelledby="ct-result">
      <h3 id="ct-result" tabindex="-1">${t('resultTitle', { name: className(id) })}</h3>
      <p class="class-test-score">${r.correctCount}/${r.totalQuestions} · ${r.scorePercent}%</p>
      <div class="class-test-columns">
        <section><h4>${t('mastered')}</h4>${stepList(id, r.masteredSteps, 'class-test-steps is-mastered')}</section>
        <section><h4>${t('toReview')}</h4>${stepList(id, r.practiceSteps, 'class-test-steps is-review')}</section>
      </div>
      <details><summary>${t('reviewAnswers')}</summary>
        <ol class="class-test-review">${state.review.map((item) => `<li>
          <p><strong>${escapeHtml(item.question.prompt)}</strong></p>
          <p class="${item.selectedOption === item.correctIndex ? 'class-test-right' : 'class-test-wrong'}">${item.selectedOption === item.correctIndex ? t('right') : t('wrong')}
            · ${escapeHtml(item.question.options[item.correctIndex])}</p>
          <p>${escapeHtml(item.explanation)}</p>
          <a href="${stepLink(id, item.step)}">${t('openStep', { step: stepTitle(id, item.step) })}</a></li>`).join('')}</ol></details>
      <div class="form-actions"><button class="button button-primary" type="button" data-retake>${t('retake')}</button>
        <button class="button button-secondary" type="button" data-back>${t('back')}</button></div>
    </section>`;
  container.querySelector('#ct-result').focus();
  container.querySelector('[data-back]').addEventListener('click', back);
  container.querySelector('[data-retake]').addEventListener('click', () => runTest(container, id, true, back));
}
