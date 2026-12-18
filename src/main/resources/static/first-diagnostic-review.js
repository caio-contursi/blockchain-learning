import { loadFirstDiagnostic } from './first-diagnostic.js';
import { message } from './onboarding.js';

// Goal 23 (ASM-08): the answer key lives on its own protected screen, opened from the results with "Review your answers".
export { REVIEW_ROUTE } from './routes.js';
const RESULTS_HASH = '#primeiro-diagnostico';
const copy = (key, values) => message(`firstDiagnostic.reviewScreen.${key}`, values);

/** Only a completed run of the signed-in owner carries `review`; anything else shows "not available". */
export function reviewOf(state) {
  return state?.status === 'completed' && Array.isArray(state.review) && state.review.length ? state.review : null;
}

export function correctCount(review) {
  return review.filter((answer) => answer.selectedOption === answer.correctIndex).length;
}

export function renderFirstDiagnosticReview(container) {
  const lifetime = new AbortController();
  const { signal } = lifetime;

  async function load() {
    container.innerHTML = frame(`<p role="status">${copy('loading')}</p>`);
    let state;
    try {
      state = await loadFirstDiagnostic(signal);
    } catch {
      if (signal.aborted) return;
      container.innerHTML = frame(`
        <p role="alert">${copy('loadError')}</p>
        <div class="learning-actions">
          <button class="button button-primary" type="button" data-review-retry>${message('firstDiagnostic.retry')}</button>
        </div>`);
      container.querySelector('[data-review-retry]').addEventListener('click', load);
      focusHeading(container);
      return;
    }
    if (signal.aborted) return;
    // The router focuses the loading heading; replacing it must not drop keyboard focus to the page body.
    const hadFocus = container.contains(document.activeElement);
    const review = reviewOf(state);
    if (!review) container.innerHTML = frame(`<p>${copy('unavailable')}</p>`);
    else show(review, state.totalQuestions);
    if (hadFocus) focusHeading(container);
  }

  function show(review, total) {
    const position = (index) => message('firstDiagnostic.position', { current: index + 1, total });
    container.innerHTML = frame(`
      <p class="diagnostic-review-score">${copy('score', { correct: correctCount(review), total: review.length })}</p>
      <ol class="diagnostic-review-list">
        ${review.map((answer, index) => {
          const right = answer.selectedOption === answer.correctIndex;
          return `
            <li class="diagnostic-review-item ${right ? 'is-correct' : 'is-incorrect'}">
              <article aria-labelledby="review-question-${index}">
                <p class="diagnostic-review-meta">
                  <span class="diagnostic-answer-position">${position(index)}</span>
                  <span class="diagnostic-review-status">${copy(right ? 'correct' : 'incorrect')}</span>
                </p>
                <h2 id="review-question-${index}" data-review-prompt></h2>
                <dl>
                  <div><dt>${copy('yourAnswer')}</dt><dd data-review-selected></dd></div>
                  <div><dt>${copy('correctAnswer')}</dt><dd data-review-correct></dd></div>
                </dl>
                <h3>${copy('explanation')}</h3>
                <p data-review-explanation></p>
                <div data-review-tip-block>
                  <h3>${copy('practiceTip')}</h3>
                  <p data-review-tip></p>
                </div>
              </article>
            </li>`;
        }).join('')}
      </ol>
      <div class="learning-actions">
        <a class="button button-primary" href="${RESULTS_HASH}">${copy('backToResults')}</a>
      </div>
    `);
    container.querySelectorAll('.diagnostic-review-item').forEach((item, index) => {
      const answer = review[index];
      item.querySelector('[data-review-prompt]').textContent = answer.question.prompt;
      item.querySelector('[data-review-selected]').textContent = answer.question.options[answer.selectedOption] ?? '';
      item.querySelector('[data-review-correct]').textContent = answer.question.options[answer.correctIndex] ?? '';
      item.querySelector('[data-review-explanation]').textContent = answer.explanation ?? '';
      if (answer.remediationTip) item.querySelector('[data-review-tip]').textContent = answer.remediationTip;
      else item.querySelector('[data-review-tip-block]').remove();
    });
  }

  void load();
  return () => lifetime.abort();
}

function frame(content) {
  return `
    <section class="learning-panel first-diagnostic diagnostic-review-screen" aria-labelledby="first-diagnostic-title">
      <header>
        <a class="diagnostic-review-back" href="${RESULTS_HASH}">${copy('backToResults')}</a>
        <h1 id="first-diagnostic-title" tabindex="-1">${copy('title')}</h1>
        <p>${copy('intro')}</p>
      </header>
      ${content}
    </section>
  `;
}

function focusHeading(container) {
  container.querySelector('#first-diagnostic-title')?.focus({ preventScroll: true });
}
