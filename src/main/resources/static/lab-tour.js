import { icon } from './icons.js';
import { message } from './onboarding.js';

const TOUR_STEPS = {
  'aula-1': ['#lesson-record', '#lesson-edit', '#lesson-nonce', '#lesson-link-status'],
  'lab-hash': ['#rea-hash-input', '[data-action="save-ref"]', '[data-action="mutate"]', '[data-action="clear-empty"]'],
  'lab-block': ['#rea-block-data', '#rea-block-nonce', '#rea-block-mine-btn', '#rea-block-badge'],
  'lab-chain': ['#rea-chain-add-block', ['#chain-data-1', '#chain-data-0'],
    ['[data-idx="1"] [data-role="mine-one"]', '[data-role="mine-one"]'], '#rea-chain-mine-all'],
  'lab-distributed': ['#net-peer-tab-0', '#net-data-0', '#net-mine-peer', '#net-sync-consensus'],
  'lab-tokens': ['[data-role="tx-add"]', ['[data-role="tx-amount"]', '[data-role="tx-add"]'],
    ['[data-role="tx-remove"]', '#net-undo-item'], '#net-sync-consensus'],
  'lab-coinbase': [['[data-role="cb-amount"]', '[data-role="cb-add"]'], ['[data-role="cb-to"]', '[data-role="nonce"]'],
    ['[data-role="tx-amount"]', '[data-role="tx-add"]'], '#net-solvency-title'],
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
      <div class="lab-tour-content">
        <p class="lab-tutorial-counter" role="status" data-lab-tour-status></p>
        <h2 id="lab-tour-title" tabindex="-1"></h2>
        <div id="lab-tour-description"></div>
        <div class="lab-tour-actions">
          <button class="button button-secondary" type="button" data-lab-tour-close>${message('labTour.skip')}</button>
          <button class="button button-secondary" type="button" data-lab-tour-back>${message('labTutorial.back')}</button>
          <button class="button button-primary" type="button" data-lab-tour-next></button>
        </div>
      </div>
    </dialog>`;
}

/** autoStart false (a `?step=finish` link, Goal 22) keeps the first-visit tour closed; the replay button still opens it. */
export function bindLabTour(root, labId, { autoStart = true } = {}) {
  const replay = root.querySelector('[data-lab-tour-replay]');
  const dialog = root.querySelector('.lab-tour-dialog');
  const heading = dialog.querySelector('h2');
  const description = dialog.querySelector('#lab-tour-description');
  const status = dialog.querySelector('[data-lab-tour-status]');
  const closeButton = dialog.querySelector('[data-lab-tour-close]');
  const back = dialog.querySelector('[data-lab-tour-back]');
  const next = dialog.querySelector('[data-lab-tour-next]');
  const content = dialog.querySelector('.lab-tour-content');
  const listeners = new AbortController();
  let steps = [];
  let stepIndex = 0;
  let highlighted;
  let positionFrame;

  function findSteps() {
    return TOUR_STEPS[labId].flatMap((selectors) => {
      const target = [selectors].flat().map(selector => root.querySelector(selector)).find(Boolean);
      const id = target?.getAttribute('aria-describedby');
      const button = id && root.querySelector(`[data-explain][aria-describedby="${id}"]`);
      return button ? [{ target, button }] : [];
    });
  }

  function position() {
    if (!dialog.open || !highlighted?.isConnected) return;
    const anchor = highlighted.getBoundingClientRect();
    const { clientWidth: width, clientHeight: height } = document.documentElement;
    const margin = 12;
    const gap = 12;
    const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(max, min));
    const centerX = (anchor.left + anchor.right) / 2;
    const centerY = (anchor.top + anchor.bottom) / 2;
    const popupWidth = dialog.offsetWidth;
    const right = width - margin - anchor.right - gap;
    const left = anchor.left - margin - gap;
    const below = height - margin - anchor.bottom - gap;
    const above = anchor.top - margin - gap;
    const fullHeight = Math.min(content.scrollHeight + 2, height - 2 * margin, 384);
    const side = right >= popupWidth ? 'right' : left >= popupWidth ? 'left'
      : below >= fullHeight || below >= above ? 'bottom' : 'top';
    const horizontal = side === 'right' || side === 'left';
    content.style.maxHeight = `${horizontal ? fullHeight : Math.max(0, Math.min(fullHeight, side === 'bottom' ? below : above))}px`;
    const popupHeight = dialog.offsetHeight;
    const x = side === 'right' ? anchor.right + gap : side === 'left' ? anchor.left - gap - popupWidth
      : centerX - popupWidth / 2;
    const y = side === 'bottom' ? anchor.bottom + gap : side === 'top' ? anchor.top - gap - popupHeight
      : centerY - popupHeight / 2;
    const popupX = clamp(x, margin, width - margin - popupWidth);
    const popupY = clamp(y, margin, height - margin - popupHeight);
    dialog.dataset.side = side;
    dialog.style.left = `${popupX}px`;
    dialog.style.top = `${popupY}px`;
    dialog.style.setProperty('--tour-arrow-x', `${clamp(centerX - popupX, 14, popupWidth - 14)}px`);
    dialog.style.setProperty('--tour-arrow-y', `${clamp(centerY - popupY, 14, popupHeight - 14)}px`);
  }

  function schedulePosition() {
    if (!dialog.open) return;
    cancelAnimationFrame(positionFrame);
    positionFrame = requestAnimationFrame(position);
  }

  function showStep(index) {
    stepIndex = index;
    const { target, button } = steps[index];
    highlighted?.classList.remove('lab-tour-highlight');
    highlighted = target;
    heading.textContent = button.dataset.explainLabel;
    const parts = button.parentElement.querySelectorAll('.lab-explain-part');
    description.replaceChildren(...Array.from(parts, (part) => part.cloneNode(true)));
    status.textContent = message('labTour.step', { current: index + 1, total: steps.length });
    back.hidden = index === 0;
    next.textContent = message(index === steps.length - 1 ? 'labTutorial.finish' : 'labTutorial.next');
    content.scrollTop = 0;
    target.classList.add('lab-tour-highlight');
    target.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    position();
    heading.focus({ preventScroll: true });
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
    if (dialog.open) return;
    highlighted?.classList.remove('lab-tour-highlight');
    highlighted = undefined;
    if (!listeners.signal.aborted) replay.focus();
  });
  window.addEventListener('scroll', schedulePosition, { capture: true, passive: true, signal: listeners.signal });
  window.addEventListener('resize', schedulePosition, { signal: listeners.signal });

  replay.hidden = findSteps().length === 0;
  let seen;
  try {
    seen = localStorage.getItem(storageKey(labId));
  } catch {
    // Start the appropriate tour when storage is inaccessible.
  }
  if (!seen && autoStart) start();

  return () => {
    listeners.abort();
    cancelAnimationFrame(positionFrame);
    highlighted?.classList.remove('lab-tour-highlight');
    if (dialog.open) dialog.close();
  };
}
