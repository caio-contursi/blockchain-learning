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

/**
 * Goal 22 (C1): a class page is its header, the simulator, then one compact Finish bar. The old step-by-step
 * panel is gone; `?step=<id>` links still open the page, and `?step=finish` lands on the bar (see app.js).
 */
export function renderLabClass(root, {
  route, header, completed, mountWorkshop, tourMarkup = '', bindTour, completionGate = null, onSignIn,
}) {
  const classId = labClassId(route);
  const instructionKey = completionGate === 'signin' ? 'labClass.signInInstruction'
    : completionGate === 'diagnostic' ? 'labClass.diagnosticInstruction' : 'labClass.finishInstruction';
  root.innerHTML = `
    ${header}
    <section data-class-workshop>
      ${tourMarkup}
      <p class="lab-safety-hint">${message('sampleData')}</p>
      <div id="lab-mount"></div>
    </section>
    <section class="lab-finish-bar" aria-labelledby="class-finish-title" tabindex="-1" data-class-finish-bar>
      <div class="lab-finish-copy">
        <h2 id="class-finish-title">${message('labClass.finishBarTitle')}</h2>
        <p id="class-finish-instruction">${message(instructionKey)}</p>
      </div>
      <div class="lab-finish-actions">
        <button class="button button-primary" type="button" data-class-finish hidden></button>
        <button class="button button-primary" type="button" data-class-signin hidden
                aria-describedby="class-finish-instruction">${message('labClass.signInToSave')}</button>
        <a class="button button-primary" href="#diagnostico" data-class-diagnostic hidden
           aria-describedby="class-finish-instruction">${message('labClass.takeDiagnostic')}</a>
      </div>
      <p role="status" data-class-status></p>
    </section>
  `;

  const workshop = root.querySelector('[data-class-workshop]');
  const mount = workshop.querySelector('#lab-mount');
  const finish = root.querySelector('[data-class-finish]');
  const signIn = root.querySelector('[data-class-signin]');
  const takeDiagnostic = root.querySelector('[data-class-diagnostic]');
  const status = root.querySelector('[data-class-status]');
  let finished = completed;
  let cleanupTour;
  let disposed = false;

  finish.hidden = Boolean(completionGate);
  signIn.hidden = completionGate !== 'signin';
  takeDiagnostic.hidden = completionGate !== 'diagnostic';
  const showFinished = () => {
    finish.disabled = finished;
    finish.textContent = message(finished ? 'labClass.finished' : 'labClass.finish');
  };
  showFinished();

  const ready = Promise.resolve(mountWorkshop(mount)).then(() => {
    if (!disposed && bindTour) cleanupTour = bindTour(workshop);
  }).catch(() => {
    mount.textContent = message('labClass.workshopError');
  });

  signIn.addEventListener('click', () => onSignIn?.());
  finish.addEventListener('click', async () => {
    if (completionGate || finished) return;
    finish.disabled = true;
    status.textContent = '';
    try {
      const response = await apiFetch(`/api/lab-classes/${classId}/completion`, { method: 'PUT' });
      if (!response.ok) throw new Error();
      finished = true;
      showFinished();
      status.textContent = message('labClass.saved');
      root.dispatchEvent(new CustomEvent('lab-class-finished', { detail: classId }));
    } catch {
      finish.disabled = false;
      status.textContent = message('labClass.saveError');
    }
  });

  const cleanup = () => {
    disposed = true;
    cleanupTour?.();
  };
  cleanup.ready = ready; // resolves when the simulator is mounted (app.js waits for it before landing on the bar)
  return cleanup;
}
