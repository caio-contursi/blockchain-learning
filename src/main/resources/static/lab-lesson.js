import { apiFetch } from './auth.js';
import { explainButton, explainDescriptionId, explainedButton } from './explain.js';
import { message } from './onboarding.js';

export function renderLessonWorkshop(container) {
  const text = key => message(`labClass.lessonWorkshop.${key}`);
  const sample = 'Alice → Bob: 3';
  container.innerHTML = `
    <section class="lab-card">
      <div class="lab-explain-label">
        <label for="lesson-record">${text('record')}</label>
        ${explainButton('lessonRecord')}
      </div>
      <input id="lesson-record" class="lab-field" maxlength="120" aria-describedby="${explainDescriptionId('lessonRecord')}">
      <div class="lab-actions">
        ${explainedButton('lessonEdit', id => `<button id="lesson-edit" class="lab-button" type="button"
          aria-describedby="${id}">${text('edit')}</button>`)}
        ${explainedButton('hashRestore', id => `<button id="lesson-restore" class="lab-button" type="button"
          aria-describedby="${id}">${text('restore')}</button>`)}
      </div>
      <p class="lab-label">${text('recordHash')}</p>
      <output class="lab-code" id="lesson-record-hash" for="lesson-record"></output>
    </section>
    <section class="lab-card">
      <h3>${text('linkedBlock')}</h3>
      <div class="lab-explain-label">
        <label for="lesson-nonce">${text('nonce')}</label>
        ${explainButton('lessonNonce')}
      </div>
      <input id="lesson-nonce" class="lab-field" min="0" step="1" type="number" value="0"
        aria-describedby="${explainDescriptionId('lessonNonce')}">
      <p class="lab-label">${text('previousHash')}</p>
      <code class="lab-code" id="lesson-previous-hash"></code>
      <p class="lab-label">${text('linkedHash')}</p>
      <output class="lab-code" id="lesson-linked-hash" for="lesson-nonce"></output>
      <div class="lab-actions">
        <p class="lab-notice" id="lesson-link-status" role="status" aria-describedby="${explainDescriptionId('lessonLink')}"></p>
        ${explainButton('lessonLink')}
      </div>
    </section>
  `;
  const record = container.querySelector('#lesson-record');
  const nonce = container.querySelector('#lesson-nonce');
  const previous = container.querySelector('#lesson-previous-hash');
  const recordHash = container.querySelector('#lesson-record-hash');
  const linkedHash = container.querySelector('#lesson-linked-hash');
  const status = container.querySelector('#lesson-link-status');
  let revision = 0;
  record.value = sample;

  async function hash(value) {
    const response = await apiFetch('/api/rea/hash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: value }),
    });
    if (!response.ok) throw new Error();
    return (await response.json()).hash;
  }

  const recordedHash = hash(sample);
  async function refresh() {
    const currentRevision = ++revision;
    const value = record.value;
    const nonceValue = Math.max(0, Math.trunc(nonce.valueAsNumber || 0));
    try {
      const previousHash = await recordedHash;
      const [currentHash, currentLinkedHash] = await Promise.all([
        value === sample ? previousHash : hash(value),
        hash(JSON.stringify({ previousHash, nonce: nonceValue })),
      ]);
      if (currentRevision !== revision || !container.isConnected) return;
      previous.textContent = previousHash;
      recordHash.textContent = currentHash;
      linkedHash.textContent = currentLinkedHash;
      const matches = previousHash === currentHash;
      status.dataset.tone = matches ? 'match' : 'error';
      status.textContent = text(matches ? 'matches' : 'mismatch');
    } catch {
      if (currentRevision === revision) status.textContent = message('labClass.workshopError');
    }
  }

  record.addEventListener('input', refresh);
  nonce.addEventListener('input', refresh);
  container.querySelector('#lesson-edit').addEventListener('click', () => {
    const characters = Array.from(record.value);
    const last = characters.pop();
    record.value = characters.join('') + (last === '!' ? '?' : '!');
    void refresh();
  });
  container.querySelector('#lesson-restore').addEventListener('click', () => {
    record.value = sample;
    nonce.value = '0';
    void refresh();
  });
  return refresh();
}
