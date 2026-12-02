import { icon } from './icons.js';
import { message } from './onboarding.js';

const TOUR_STEPS = {
  'lab-hash': ['#rea-hash-input', '[data-action="save-ref"]', '[data-action="mutate"]', '[data-action="clear-empty"]'],
  'lab-block': ['#rea-block-data', '#rea-block-nonce', '#rea-block-mine-btn', '#rea-block-badge'],
  'lab-chain': ['#rea-chain-add-block', '#chain-data-1', '[data-idx="1"] [data-role="mine-one"]', '#rea-chain-mine-all'],
  'lab-distributed': ['#net-peer-tab-0', '#net-data-0', '#net-mine-peer', '#net-sync-consensus'],
  'lab-tokens': ['[data-role="tx-add"]', '[data-role="tx-amount"]', '[data-role="tx-remove"]', '#net-sync-consensus'],
  'lab-coinbase': ['[data-role="cb-amount"]', '[data-role="cb-to"]', '[data-role="tx-amount"]', '#net-solvency-title'],
};

const storageKey = (labId) => `blocolab.tour.${labId}`;

export function clearLabTours() {
  try {
    for (const labId of Object.keys(TOUR_STEPS)) localStorage.removeItem(storageKey(labId));
  } catch {
    // Storage may be unavailable.
  }
}

export function renderLabTour() {
  return `
    <div class="lab-tour-launch">
      <button class="button button-secondary" type="button" data-lab-tour-replay hidden>
        ${icon('bulb')} ${message('labTour.replay')}
      </button>
    </div>
    <dialog class="lab-tour-dialog" aria-labelledby="lab-tour-title" aria-describedby="lab-tour-description">
      <p class="lab-tutorial-counter" role="status" data-lab-tour-status></p>
      <h2 id="lab-tour-title" tabindex="-1"></h2>
      <div id="lab-tour-description"></div>
      <div class="lab-tour-actions">
        <button class="button button-secondary" type="button" data-lab-tour-close>${message('labTour.close')}</button>
        <button class="button button-secondary" type="button" data-lab-tour-back>${message('labTutorial.back')}</button>
        <button class="button button-primary" type="button" data-lab-tour-next></button>
      </div>
    </dialog>`;
}

export function bindLabTour(root, labId) {
  const replay = root.querySelector('[data-lab-tour-replay]');
  const dialog = root.querySelector('.lab-tour-dialog');
  const heading = dialog.querySelector('h2');
  const description = dialog.querySelector('#lab-tour-description');
  const status = dialog.querySelector('[data-lab-tour-status]');
  const closeButton = dialog.querySelector('[data-lab-tour-close]');
  const back = dialog.querySelector('[data-lab-tour-back]');
  const next = dialog.querySelector('[data-lab-tour-next]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let steps = [];
  let stepIndex = 0;
  let highlighted;
  let disposed = false;

  function findSteps() {
    return TOUR_STEPS[labId].flatMap((selector) => {
      const target = root.querySelector(selector);
      const id = target?.getAttribute('aria-describedby');
      const button = id && root.querySelector(`[data-explain][aria-describedby="${id}"]`);
      return button ? [{ selector, button }] : [];
    });
  }

  function showStep(index) {
    stepIndex = index;
    const { selector, button } = steps[index];
    highlighted?.classList.remove('lab-tour-highlight');
    highlighted = root.querySelector(selector);
    heading.textContent = button.dataset.explainLabel;
    const parts = button.parentElement.querySelectorAll('.lab-explain-part');
    description.replaceChildren(...Array.from(parts, (part) => part.cloneNode(true)));
    status.textContent = message('labTour.step', { current: index + 1, total: steps.length });
    back.hidden = index === 0;
    next.textContent = message(index === steps.length - 1 ? 'labTutorial.finish' : 'labTutorial.next');
    dialog.scrollTop = 0;
    heading.focus({ preventScroll: true });
    highlighted?.classList.add('lab-tour-highlight');
    highlighted?.scrollIntoView({
      block: 'center', inline: 'center', behavior: motion.matches ? 'instant' : 'smooth',
    });
  }

  function start() {
    steps = findSteps();
    if (dialog.open || !steps.length) return;
    try {
      localStorage.setItem(storageKey(labId), 'seen');
    } catch {
      // The learner can still dismiss this tour.
    }
    dialog.showModal();
    showStep(0);
  }

  replay.addEventListener('click', start);
  closeButton.addEventListener('click', () => dialog.close());
  back.addEventListener('click', () => showStep(stepIndex - 1));
  next.addEventListener('click', () => {
    if (stepIndex === steps.length - 1) dialog.close();
    else showStep(stepIndex + 1);
  });
  dialog.addEventListener('close', () => {
    highlighted?.classList.remove('lab-tour-highlight');
    highlighted = undefined;
    if (!disposed) replay.focus();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    const focus = document.activeElement;
    if (event.shiftKey && (focus === heading || focus === closeButton)) {
      event.preventDefault();
      next.focus();
    } else if (!event.shiftKey && focus === next) {
      event.preventDefault();
      closeButton.focus();
    }
  });

  replay.hidden = findSteps().length === 0;
  let seen;
  try {
    seen = localStorage.getItem(storageKey(labId));
  } catch {
    // Start the appropriate tour when storage is inaccessible.
  }
  if (!seen) start();

  return () => {
    disposed = true;
    highlighted?.classList.remove('lab-tour-highlight');
    if (dialog.open) dialog.close();
  };
}
