import { apiFetch } from './auth.js';
import { message } from './onboarding.js';

export const CLASS_ROUTES = [
  'aula-1', 'lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase',
];

export function labClassId(route) {
  return route === 'aula-1' ? 'lesson1' : route.slice('lab-'.length);
}

export async function loadFinishedClasses() {
  try {
    const response = await apiFetch('/api/lab-classes/completed');
    if (response.ok) return (await response.json()).finishedClasses;
  } catch {
    // A failed lookup must not prevent opening a class.
  }
  return null;
}

export function renderLabClass(root, {
  route, header, steps, completed, mountWorkshop, tourMarkup = '', bindTour, completionGate = null, onSignIn,
}) {
  const classId = labClassId(route);
  root.innerHTML = `
    ${header}
    <section class="learning-panel lab-class-panel" aria-labelledby="class-step-title">
      <p class="learning-step" data-class-counter></p>
      <h2 id="class-step-title" tabindex="-1"></h2>
      <p id="class-step-instruction" data-class-instruction></p>
      <details data-class-concepts>
        <summary>${message('labClass.concepts')}</summary>
        <p data-class-definition></p>
      </details>
      <div class="learning-actions lab-class-actions">
        <button class="button button-secondary" type="button" data-class-back>${message('labTutorial.back')}</button>
        <button class="button button-primary" type="button" data-class-next>${message('labTutorial.next')}</button>
        <button class="button button-primary" type="button" data-class-finish hidden>${message('labClass.finish')}</button>
        <button class="button button-primary" type="button" data-class-signin hidden
                aria-describedby="class-step-instruction">${message('labClass.signInToSave')}</button>
        <a class="button button-primary" href="#diagnostico" data-class-diagnostic hidden
           aria-describedby="class-step-instruction">${message('labClass.takeDiagnostic')}</a>
      </div>
      <p role="status" data-class-status></p>
    </section>
    <section data-class-workshop hidden>
      ${tourMarkup}
      <p class="lab-safety-hint">${message('sampleData')}</p>
      <div id="lab-mount"></div>
    </section>
  `;

  const panel = root.querySelector('.lab-class-panel');
  const counter = panel.querySelector('[data-class-counter]');
  const heading = panel.querySelector('h2');
  const instruction = panel.querySelector('[data-class-instruction]');
  const concepts = panel.querySelector('[data-class-concepts]');
  const definition = concepts.querySelector('[data-class-definition]');
  const workshop = root.querySelector('[data-class-workshop]');
  const mount = workshop.querySelector('#lab-mount');
  const back = root.querySelector('[data-class-back]');
  const next = root.querySelector('[data-class-next]');
  const finish = root.querySelector('[data-class-finish]');
  const signIn = root.querySelector('[data-class-signin]');
  const takeDiagnostic = root.querySelector('[data-class-diagnostic]');
  const status = root.querySelector('[data-class-status]');
  const requestedStep = new URLSearchParams(location.hash.split('?')[1]).get('step');
  let index = requestedStep === 'finish' ? steps.length : Math.max(0, steps.findIndex(({ id }) => id === requestedStep));
  let workshopReady = false;
  let workshopStarted = false;
  let finished = completed;
  let cleanupTour;
  let disposed = false;

  function maybeBindTour() {
    if (!disposed && workshopReady && !workshop.hidden && !cleanupTour && bindTour) {
      cleanupTour = bindTour(workshop);
    }
  }

  function showStep(moveFocus) {
    const step = steps[index];
    counter.hidden = !step;
    counter.textContent = message('labClass.step', { current: index + 1, total: steps.length });
    heading.textContent = step?.title ?? message('labClass.finishTitle');
    instruction.textContent = step?.instruction ?? message(completionGate === 'signin' ? 'labClass.signInInstruction'
      : completionGate === 'diagnostic' ? 'labClass.diagnosticInstruction' : 'labClass.finishInstruction');
    concepts.hidden = !step?.concept;
    concepts.open = false;
    definition.textContent = step?.concept ?? '';
    workshop.hidden = !step?.workshop;
    panel.dataset.classStep = step?.id ?? 'finish';
    back.hidden = index === 0;
    next.hidden = !step;
    finish.hidden = Boolean(step) || Boolean(completionGate);
    signIn.hidden = Boolean(step) || completionGate !== 'signin';
    takeDiagnostic.hidden = Boolean(step) || completionGate !== 'diagnostic';
    finish.disabled = finished;
    finish.textContent = message(finished ? 'labClass.finished' : 'labClass.finish');
    status.textContent = '';

    if (!workshop.hidden && !workshopStarted) {
      workshopStarted = true;
      Promise.resolve(mountWorkshop(mount)).then(() => {
        workshopReady = true;
        maybeBindTour();
      }).catch(() => {
        mount.textContent = message('labClass.workshopError');
      });
    }
    maybeBindTour();

    if (moveFocus) {
      history.replaceState(null, '', `#${route}?step=${panel.dataset.classStep}`);
      heading.focus();
    }
  }

  back.addEventListener('click', () => { index--; showStep(true); });
  next.addEventListener('click', () => { index++; showStep(true); });
  signIn.addEventListener('click', () => onSignIn?.());
  finish.addEventListener('click', async () => {
    if (completionGate) return;
    finish.disabled = true;
    back.disabled = true;
    try {
      const response = await apiFetch(`/api/lab-classes/${classId}/completion`, { method: 'PUT' });
      if (!response.ok) throw new Error();
      finished = true;
      finish.textContent = message('labClass.finished');
      status.textContent = message('labClass.saved');
      root.dispatchEvent(new CustomEvent('lab-class-finished', { detail: classId }));
    } catch {
      finish.disabled = false;
      status.textContent = message('labClass.saveError');
    } finally {
      back.disabled = false;
    }
  });

  showStep(false);
  return () => {
    disposed = true;
    cleanupTour?.();
  };
}
