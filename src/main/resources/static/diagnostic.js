import { message } from './onboarding.js';
import { readDiagnosticScore, readProgress, recordDiagnosticScore } from './progress.js';

// A bilingual selection adapted from the assessment bank in Flyway V3.
const QUESTIONS = [
  ['hashEmpty', 0],        // aq-hash-l1
  ['proofOfWork', 1],      // aq-block-l1
  ['previousHash', 0],     // aq-chain-l1
  ['peerMatch', 1],        // aq-dist-l1
  ['tokenRecords', 1],     // aq-tokens-l1
  ['coinbase', 1],         // aq-coinbase-l1
  ['avalanche', 1],        // aq-hash-l2
  ['miningNonce', 1],      // aq-block-l2
];

let attempt;

export function resetDiagnosticAttempt() {
  attempt = undefined;
}

export function renderDiagnosticLanding(container, signedIn, firstDiagnostic) {
  const { onboarding } = readProgress();
  const score = readDiagnosticScore();
  const answers = onboarding ? ['level', 'goal', 'time', 'style'].filter((name) => onboarding[name]) : [];
  const preferences = answers.map((name) => `
    <div><dt>${message(`diagnosticFields.${name}`)}</dt><dd>${message(`choices.${onboarding[name]}`)}</dd></div>
  `).join('');
  const startLabel = attempt ? 'resumeDiagnostic' : score ? 'retryDiagnostic' : 'startDiagnostic';
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="section-title">
      <h1 id="section-title">${message('menuDiagnostic')}</h1>
      <p>${message('diagnosticIntro')}</p>
      <section class="diagnostic-summary" aria-labelledby="diagnostic-preferences">
        <h2 id="diagnostic-preferences">${message('diagnosticPreferences')}</h2>
        ${onboarding ? `<dl class="learning-details">${preferences}</dl>` : `<p>${message('diagnosticPreferencesEmpty')}</p>`}
        <a class="diagnostic-path-link" href="${onboarding ? '#inicio' : '#comecar'}">${message(onboarding ? 'viewLearningPath' : 'setLearningPreferences')}</a>
      </section>
      <section class="diagnostic-summary" aria-labelledby="diagnostic-knowledge">
        <h2 id="diagnostic-knowledge">${message('knowledgeDiagnostic')}</h2>
        <p>${message('diagnosticQuestionCount', { total: QUESTIONS.length })}</p>
        ${score ? `<p class="learning-note" id="diagnostic-score">${message('diagnosticBestScore', score)}</p>` : ''}
        <div class="learning-actions">
          <a class="button button-primary" href="#primeiro-diagnostico">${message(startLabel)}</a>
          ${signedIn ? `<a class="button button-secondary" href="#primeiro-diagnostico">${message(
            firstDiagnostic?.status === 'completed' ? 'firstDiagnostic.results' : 'firstDiagnostic.title'
          )}</a>` : ''}
          ${signedIn ? `<a class="button button-secondary" href="#diagnostico-adaptativo">${message('detailedDiagnostic')}</a>` : ''}
        </div>
      </section>
    </section>
  `;
}

export function renderKnowledgeDiagnostic(container, focusQuestion = false) {
  attempt ??= { index: 0, correct: 0 };
  const [key, correctIndex] = QUESTIONS[attempt.index];
  const [question, ...options] = message(`diagnosticQuestions.${key}`);
  container.innerHTML = `
    <section class="learning-panel" aria-labelledby="diagnostic-question">
      <p class="learning-step">${message('diagnosticStep', { step: attempt.index + 1, total: QUESTIONS.length })}</p>
      <h1 id="diagnostic-question" tabindex="-1">${question}</h1>
      <div class="learning-choices">
        ${options.map((option, index) => `
          <button type="button" class="learning-choice" data-diagnostic-answer="${index}">${option}</button>
        `).join('')}
      </div>
      <div class="learning-actions">
        <a class="button button-secondary" href="#diagnostico">${message('back')}</a>
      </div>
    </section>
  `;
  if (focusQuestion) container.querySelector('#diagnostic-question').focus();
  container.querySelectorAll('[data-diagnostic-answer]').forEach((button) => {
    button.addEventListener('click', () => {
      if (Number(button.dataset.diagnosticAnswer) === correctIndex) attempt.correct += 1;
      attempt.index += 1;
      if (attempt.index < QUESTIONS.length) {
        renderKnowledgeDiagnostic(container, true);
        return;
      }
      recordDiagnosticScore({ correct: attempt.correct, total: QUESTIONS.length });
      resetDiagnosticAttempt();
      location.hash = 'diagnostico';
    });
  });
}
