import { message } from './onboarding.js';

const topics = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];
const copy = (key, values) => message(`firstDiagnostic.report.${key}`, values);
const labName = (topic) => message('labNames')[topics.indexOf(topic)];

export function renderFirstDiagnosticReport(container, state) {
  const { report, review, totalQuestions } = state;
  const topicName = (topic) => labName(topic) ?? topic;
  const errorDescriptions = copy('misconceptions');
  const recommendation = report.recommendedConceptId;
  const linkedLabs = new Set([recommendation]);
  const number = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 2 });

  container.innerHTML = `
    <section class="learning-panel first-diagnostic diagnostic-report" aria-labelledby="first-diagnostic-title">
      <header>
        <h1 id="first-diagnostic-title" tabindex="-1">${message('firstDiagnostic.results')}</h1>
        <p data-diagnostic-narrative></p>
      </header>
      <section aria-labelledby="report-topic-title">
        <h2 id="report-topic-title">${copy('topics')}</h2>
        <ul class="diagnostic-topic-results">
          ${report.topics.map(({ conceptId, level, standardError }) => {
            const precision = standardError <= .65 ? 'higher' : standardError <= .85 ? 'moderate' : 'lower';
            return `
              <li class="diagnostic-topic-result">
                <h3 id="topic-result-${conceptId}">${topicName(conceptId)}</h3>
                <p>${copy('level', { level })}</p>
                <progress max="5" value="${level}" aria-labelledby="topic-result-${conceptId}"
                          aria-describedby="topic-precision-${conceptId}"></progress>
                <p class="diagnostic-precision" id="topic-precision-${conceptId}">
                  ${copy(`precision.${precision}`, { se: number.format(standardError) })}
                </p>
              </li>
            `;
          }).join('')}
        </ul>
      </section>
      <div class="diagnostic-result-highlights">
        ${topicList('strengths', report.strengths, topicName)}
        ${topicList('gaps', report.gaps, topicName)}
      </div>
      <section class="diagnostic-practice" aria-labelledby="diagnostic-practice-title">
        <h2 id="diagnostic-practice-title">${copy('practice')}</h2>
        <p>${copy('recommendedDescription', { lab: topicName(recommendation) })}</p>
        <a class="button button-primary" href="#lab-${recommendation}">${copy('openLab', { lab: topicName(recommendation) })}</a>
        <a class="button button-secondary" href="#laboratorio">${copy('goToLab')}</a>
      </section>
      ${report.misconceptions.length ? `
        <section aria-labelledby="diagnostic-misconception-title">
          <h2 id="diagnostic-misconception-title">${copy('ideas')}</h2>
          <ul class="diagnostic-misconceptions">
            ${report.misconceptions.map(({ tag, conceptId }) => {
              const label = copy('openLab', { lab: topicName(conceptId) });
              const linked = linkedLabs.has(conceptId);
              linkedLabs.add(conceptId);
              return `<li><p>${errorDescriptions[tag] ?? copy('reviewTip')}</p>
                ${linked ? `<span>${label}</span>` : `<a href="#lab-${conceptId}">${label}</a>`}
              </li>`;
            }).join('')}
          </ul>
        </section>` : ''}
      <section aria-labelledby="diagnostic-review-title">
        <h2 id="diagnostic-review-title">${copy('review')}</h2>
        <ol class="diagnostic-answer-review">
          ${review.map((_, index) => `
            <li>
              <details>
                <summary>
                  <span class="diagnostic-answer-position">${message('firstDiagnostic.position', { current: index + 1, total: totalQuestions })}</span>
                  <span class="diagnostic-answer-prompt"></span>
                </summary>
                <dl>
                  <div><dt>${copy('yourAnswer')}</dt><dd data-review-selected></dd></div>
                  <div><dt>${copy('correctAnswer')}</dt><dd data-review-correct></dd></div>
                </dl>
                <p data-review-explanation></p>
                <p class="diagnostic-review-tip" data-review-tip></p>
              </details>
            </li>
          `).join('')}
        </ol>
      </section>
    </section>
  `;

  const narrative = document.documentElement.lang === 'en' ? report.narrative.en : report.narrative.ptBr;
  container.querySelector('[data-diagnostic-narrative]').textContent = narrative;
  container.querySelectorAll('.diagnostic-answer-review details').forEach((details, index) => {
    const answer = review[index];
    details.querySelector('.diagnostic-answer-prompt').textContent = answer.question.prompt;
    details.querySelector('[data-review-selected]').textContent = answer.question.options[answer.selectedOption];
    details.querySelector('[data-review-correct]').textContent = answer.question.options[answer.correctIndex];
    details.querySelector('[data-review-explanation]').textContent = answer.explanation;
    details.querySelector('[data-review-tip]').textContent = answer.remediationTip;
  });
}

function topicList(key, items, topicName) {
  return `
    <section aria-labelledby="diagnostic-${key}-title">
      <h2 id="diagnostic-${key}-title">${copy(key)}</h2>
      <ul>${items.map((item) => `<li>${topicName(item)}</li>`).join('')}</ul>
    </section>
  `;
}
