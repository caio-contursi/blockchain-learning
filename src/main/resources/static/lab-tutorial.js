import { icon } from './icons.js';
import { message } from './onboarding.js';

const STORAGE_KEY = 'blocolab.labTutorial';
const ILLUSTRATIONS = [
  ['shield', 'block'],
  ['code', 'hash'],
  ['warning', 'reset', 'check'],
  ['target', 'flag', 'check'],
];

function rememberedTutorial() {
  try {
    return ['done', 'skipped'].includes(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function clearLabTutorial() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable.
  }
}

export function renderLabTutorial() {
  return `
    <div class="lab-tutorial">
      <details class="lab-home-panel lab-home-tutorial" id="lab-tutorial"${rememberedTutorial() ? '' : ' open'}>
        <summary id="lab-tutorial-toggle">
          <h2 class="lab-home-tutorial-heading" id="lab-tutorial-title">
            <span>${message('labHome.tutorialTitle')}</span>
            <span class="lab-home-tutorial-action">
              <span aria-hidden="true">·</span> ${message('labHome.viewTutorial')}
            </span>
          </h2>
        </summary>
        <div id="lab-tutorial-content" class="lab-home-tutorial-content"></div>
      </details>
      <span class="sr-only" role="status" data-lab-tutorial-status></span>
    </div>`;
}

export function bindLabTutorial(root) {
  const details = root.querySelector('#lab-tutorial');
  const summary = details.querySelector('summary');
  const content = details.querySelector('#lab-tutorial-content');
  const status = root.querySelector('[data-lab-tutorial-status]');
  const steps = message('labTutorial.steps');
  let stepIndex = 0;
  let wasOpen = details.open;

  function showStep(index, focus = true) {
    stepIndex = index;
    const step = steps[index];
    const stepLabel = (i) => message('labTutorial.step', { current: i + 1, total: steps.length });
    const last = index === steps.length - 1;
    const illustration = ILLUSTRATIONS[index].map((glyph) => icon(glyph)).join('');
    content.innerHTML = `
      <div class="lab-tutorial-visual" data-tutorial-illustration="${index}" aria-hidden="true">${illustration}</div>
      <p class="lab-tutorial-counter" aria-hidden="true">${stepLabel(index)}</p>
      <h3 class="lab-tutorial-step" tabindex="-1">${step.title}</h3>
      <p>${step.description}</p>
      <div class="lab-tutorial-dots" role="group" aria-label="${message('labTutorial.stepsLabel')}">
        ${steps.map((_, i) => `<button type="button" data-tutorial-step="${i}" aria-label="${stepLabel(i)}"${i === index ? ' aria-current="step"' : ''}></button>`).join('')}
      </div>
      <div class="lab-tutorial-actions">
        <button class="button button-secondary" type="button" data-tutorial-action="skip">${message('labTutorial.skip')}</button>
        ${index > 0 ? `<button class="button button-secondary" type="button" data-tutorial-step="${index - 1}">${message('labTutorial.back')}</button>` : ''}
        <button class="button button-primary" type="button" ${last ? 'data-tutorial-action="done"' : `data-tutorial-step="${index + 1}"`}>${message(last ? 'labTutorial.finish' : 'labTutorial.next')}</button>
      </div>`;
    if (focus) {
      content.querySelector('h3').focus();
      status.textContent = stepLabel(index);
    }
  }

  details.addEventListener('toggle', () => {
    if (details.open && !wasOpen) showStep(0);
    wasOpen = details.open;
  });

  content.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { tutorialStep, tutorialAction } = button.dataset;
    if (tutorialStep !== undefined) {
      const next = Number(tutorialStep);
      if (next !== stepIndex) showStep(next);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, tutorialAction === 'done' ? 'done' : 'skipped');
    } catch {
      // The learner can still dismiss the tutorial for this visit.
    }
    details.open = false;
    wasOpen = false;
    summary.focus();
    status.textContent = message(tutorialAction === 'done' ? 'labTutorial.completed' : 'labTutorial.skipped');
  });

  if (details.open) showStep(0, false);
}
