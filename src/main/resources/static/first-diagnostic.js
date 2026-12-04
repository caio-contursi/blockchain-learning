import { apiFetch } from './auth.js';
import { renderFirstDiagnosticReport } from './first-diagnostic-report.js';
import { icon } from './icons.js';
import { message } from './onboarding.js';

const endpoint = '/api/assessments/first-diagnostic';
const copy = (key, values) => message(`firstDiagnostic.${key}`, values);

export async function loadFirstDiagnostic(signal) {
  const response = await request('/current', { signal });
  if (response.status === 404) return { status: 'not_started', answeredCount: 0, totalQuestions: 40 };
  return readState(response);
}

function request(path, { body, ...options } = {}) {
  const headers = { 'Accept-Language': document.documentElement.lang };
  if (body) headers['Content-Type'] = 'application/json';
  return apiFetch(endpoint + path, { ...options, headers, body: body && JSON.stringify(body) });
}

async function readState(response) {
  if (!response.ok) throw new Error(`Diagnostic request returned ${response.status}`);
  return response.json();
}

export function renderFirstDiagnostic(container, { signedIn, onState }) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  if (!signedIn) {
    container.innerHTML = panel(copy('title'), `
      <p>${copy('howItWorks')}</p>
      <p>${copy('why')}</p>
      <div class="learning-actions"><a class="button button-primary" href="#entrar">${copy('loginToStart')}</a></div>
    `);
    return () => lifetime.abort();
  }

  function show(state, moveFocus = false) {
    if (signal.aborted) return;
    onState(state);
    if (state.status === 'not_started') showWelcome(moveFocus);
    else if (state.status === 'completed') {
      renderFirstDiagnosticReport(container, state);
      if (moveFocus) focusHeading(container);
    }
    else showQuestion(state, moveFocus);
  }

  function showWelcome(moveFocus = false) {
    container.innerHTML = panel(copy('welcome'), `
      <p>${copy('howItWorks')}</p>
      <p>${copy('why')}</p>
      <div class="first-diagnostic-notice">
        <p>${copy('consent')}</p>
        <a href="#privacidade">${message('privacy')}</a>
      </div>
      <div class="learning-actions">
        <button class="button button-primary" type="button" data-diagnostic-start>${copy('start')}</button>
        <a class="button button-secondary" href="#inicio">${copy('later')}</a>
      </div>
      <p role="alert" data-diagnostic-error></p>
    `);
    const start = container.querySelector('[data-diagnostic-start]');
    const alert = container.querySelector('[data-diagnostic-error]');
    start.addEventListener('click', async () => {
      start.disabled = true;
      alert.textContent = '';
      try {
        show(await readState(await request('', { method: 'POST', signal })), true);
      } catch {
        if (!signal.aborted) {
          start.disabled = false;
          alert.textContent = copy('loadError');
        }
      }
    });
    if (moveFocus) focusHeading(container);
  }

  function showQuestion(state, moveFocus = false) {
    const question = state.question;
    const answered = state.answeredCount;
    const total = state.totalQuestions;
    const progress = copy('position', { current: answered + 1, total });
    container.innerHTML = `
      <section class="learning-panel quiz first-diagnostic assessment-screen" aria-labelledby="first-diagnostic-title">
        <div class="first-diagnostic-progress">
          <p class="learning-step" id="first-diagnostic-position">${progress}</p>
          <progress aria-labelledby="first-diagnostic-position" max="${total}" value="${answered}"></progress>
        </div>
        <form data-diagnostic-form>
          <div class="quiz-stage">
            <h1 id="first-diagnostic-title" tabindex="-1" aria-describedby="first-diagnostic-position"></h1>
            <div class="quiz-choices" role="group" aria-labelledby="first-diagnostic-title">
              ${question.options.map((_, index) => `
                <button class="quiz-choice" type="button" data-diagnostic-option="${index}"
                  aria-pressed="false" aria-keyshortcuts="${index + 1}" style="--i:${index}">
                  <kbd class="quiz-key" aria-hidden="true">${index + 1}</kbd>
                  <span class="quiz-choice-label"></span>
                  <span class="quiz-check" aria-hidden="true">${icon('check')}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <fieldset class="first-diagnostic-confidence">
            <legend>${message('adaptiveUI.confidence')}</legend>
            <div class="confidence-bar">
              ${Object.entries(message('adaptiveUI.confidenceLevels')).map(([id, label]) => `
                <label class="confidence-chip"><input type="radio" name="confidence" value="${id}" ${id === 'MEDIUM' ? 'checked' : ''}>${label}</label>
              `).join('')}
            </div>
          </fieldset>
          <div class="learning-actions">
            <button class="button button-primary" type="submit" disabled>${message('adaptiveUI.submit')}</button>
            <a class="button button-secondary" href="#inicio">${copy('pause')}</a>
          </div>
          <p role="alert" data-diagnostic-error></p>
        </form>
      </section>
    `;
    const form = container.querySelector('[data-diagnostic-form]');
    const options = [...form.querySelectorAll('[data-diagnostic-option]')];
    const submit = form.querySelector('[type="submit"]');
    const alert = form.querySelector('[data-diagnostic-error]');
    container.querySelector('#first-diagnostic-title').textContent = question.prompt;
    options.forEach((button, index) => {
      button.querySelector('.quiz-choice-label').textContent = question.options[index];
      button.addEventListener('click', () => select(index));
    });
    if (moveFocus) focusHeading(container);

    let selected = null;
    let switches = 0;
    let saving = false;
    const startedAt = performance.now();

    function select(index) {
      if (saving || selected === index) return;
      if (selected !== null) switches += 1;
      selected = index;
      options.forEach((button, position) => {
        const current = selected === position;
        button.classList.toggle('is-chosen', current);
        button.setAttribute('aria-pressed', String(current));
      });
      submit.disabled = false;
    }

    form.addEventListener('keydown', (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || event.target.matches('input')) return;
      const option = /^[1-4]$/.test(event.key) ? Number(event.key) - 1 : -1;
      if (option < 0 || saving) return;
      event.preventDefault();
      options[option].focus();
      select(option);
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (saving || selected === null) return;
      const body = {
        questionId: question.id,
        selectedOption: selected,
        responseTimeMs: Math.round(performance.now() - startedAt),
        optionSwitches: switches,
        confidence: new FormData(form).get('confidence'),
      };
      saving = true;
      submit.disabled = true;
      alert.textContent = '';
      form.setAttribute('aria-busy', 'true');
      try {
        const response = await request('/answer', { method: 'POST', signal, body });
        show(response.status === 409 ? await loadFirstDiagnostic(signal) : await readState(response), true);
      } catch {
        if (!signal.aborted) {
          saving = false;
          submit.disabled = false;
          alert.textContent = copy('answerError');
          submit.focus();
        }
      } finally {
        form.removeAttribute('aria-busy');
      }
    });
  }

  async function load() {
    container.innerHTML = panel(copy('title'), `<p role="status">${copy('loading')}</p>`);
    try {
      show(await loadFirstDiagnostic(signal));
    } catch {
      if (signal.aborted) return;
      container.innerHTML = panel(copy('title'), `
        <p role="alert">${copy('loadError')}</p>
        <div class="learning-actions"><button class="button button-primary" type="button">${copy('retry')}</button></div>
      `);
      container.querySelector('button').addEventListener('click', load);
      focusHeading(container);
    }
  }

  void load();
  return () => lifetime.abort();
}

function panel(title, content) {
  return `
    <section class="learning-panel first-diagnostic" aria-labelledby="first-diagnostic-title">
      <h1 id="first-diagnostic-title" tabindex="-1">${title}</h1>
      ${content}
    </section>
  `;
}

function focusHeading(container) {
  container.querySelector('#first-diagnostic-title').focus({ preventScroll: true });
}
