import { REVIEW_ROUTE } from './routes.js';
import { message } from './onboarding.js';

const topics = ['hash', 'block', 'chain', 'distributed', 'tokens', 'coinbase'];
const copy = (key, values) => message(`firstDiagnostic.report.${key}`, values);
const labName = (topic) => message('labNames')[topics.indexOf(topic)];

export function renderFirstDiagnosticReport(container, state) {
  const { report } = state;
  const topicName = (topic) => labName(topic) ?? topic;
  const errorDescriptions = copy('misconceptions');
  const recommendation = report.recommendedConceptId;
  const linkedLabs = new Set([recommendation]);
  const number = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 2 });

  container.innerHTML = `
    <section class="learning-panel first-diagnostic diagnostic-report" aria-labelledby="first-diagnostic-title">
      <header class="diagnostic-report-summary" data-tone="summary">
        <h1 id="first-diagnostic-title" tabindex="-1">${message('firstDiagnostic.results')}</h1>
        <p data-diagnostic-narrative></p>
      </header>
      <section data-tone="topics" aria-labelledby="report-topic-title">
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
      <section class="diagnostic-practice" data-tone="practice" aria-labelledby="diagnostic-practice-title">
        <h2 id="diagnostic-practice-title">${copy('practice')}</h2>
        <p>${copy('recommendedDescription', { lab: topicName(recommendation) })}</p>
        <a class="button button-primary" href="#lab-${recommendation}">${copy('openLab', { lab: topicName(recommendation) })}</a>
        <a class="button button-secondary" href="#laboratorio">${copy('goToLab')}</a>
      </section>
      ${report.misconceptions.length ? `
        <section data-tone="gaps" aria-labelledby="diagnostic-misconception-title">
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
      <div class="diagnostic-review-action" data-tone="summary">
        <p id="diagnostic-review-intro">${message('firstDiagnostic.reviewScreen.intro')}</p>
        <a class="button button-primary" href="#${REVIEW_ROUTE}" aria-describedby="diagnostic-review-intro">${copy('review')}</a>
      </div>
    </section>
  `;

  const narrative = document.documentElement.lang === 'en' ? report.narrative.en : report.narrative.ptBr;
  container.querySelector('[data-diagnostic-narrative]').textContent = narrative;
}

function topicList(key, items, topicName) {
  return `
    <section data-tone="${key}" aria-labelledby="diagnostic-${key}-title">
      <h2 id="diagnostic-${key}-title">${copy(key)}</h2>
      <ul>${items.map((item) => `<li>${topicName(item)}</li>`).join('')}</ul>
    </section>
  `;
}
