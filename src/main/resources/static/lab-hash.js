import { icon } from './icons.js';
import { apiFetch } from './auth.js';
import { explainButton, explainDescriptionId, explainedButton } from './explain.js';
import { message } from './onboarding.js';

export const toolText = (key, values) => message(`labClass.tools.${key}`, values);

export function renderMissionsBox(conceptId, dashboard, onCompleteMission) {
  const missions = dashboard?.labMissionsByConcept?.[conceptId] ?? [];
  if (!missions.length) return '';
  const doneCount = missions.filter((m) => m.completed).length;

  return `
    <details class="missions-panel">
      <summary>${message('labClass.practiceChecks')} · ${doneCount}/${missions.length}</summary>
      <div class="missions-list">
        ${missions.map((m) => `
          <article class="mission-item ${m.completed ? 'is-done' : ''}" data-mission-id="${m.id}">
            <h3>${m.completed ? icon('check') : icon('spark')} ${message(`labClass.missionTitles.${m.id}`) ?? m.title}</h3>
          </article>
        `).join('')}
      </div>
    </details>
  `;
}

export function renderReaAttribution(subpath, label) {
  return `
    <details class="lab-source">
      <summary>${message('labClass.credits')}</summary>
      <p>${message('labClass.sourceCredit', { label })}</p>
      <p class="lab-source-links">
        <a href="https://andersbrownworth.com/blockchain/${subpath}" target="_blank" rel="noopener noreferrer">${message('labClass.original')} (${label})</a>
        <a href="https://github.com/anders94/blockchain-demo/blob/master/LICENSE" target="_blank" rel="noopener noreferrer">${message('labClass.license')}</a>
      </p>
    </details>
  `;
}

export function renderHashReaLab(container, { dashboard, onCompleteMission }) {
  container.innerHTML = `
    <div class="lab-layout">
      <div id="hash-missions-slot">${renderMissionsBox('hash', dashboard, onCompleteMission)}</div>

      <div class="lab-card rea-well">
        <div class="rea-toolbar-group" style="justify-content:space-between;margin-bottom:.6rem">
          <span class="lab-explain-label">
            <label class="lab-label" for="rea-hash-input">${toolText('hashInput')}</label>
            ${explainButton('hashInput')}
          </span>
          <span class="rea-badge" id="rea-hash-bytes">0 bytes</span>
        </div>
        <textarea class="lab-field" id="rea-hash-input" rows="3" maxlength="2000"
          aria-describedby="${explainDescriptionId('hashInput')}"
          placeholder="${toolText('hashPlaceholder')}" spellcheck="false">BlockLab</textarea>
        <div class="lab-actions">
          ${explainedButton('hashSaveReference', (id) => `<button class="lab-button lab-button-primary" type="button"
            data-action="save-ref" aria-describedby="${id}">${icon('clipboard')} ${toolText('hashSave')}</button>`)}
          ${explainedButton('hashMutate', (id) => `<button class="lab-button" type="button"
            data-action="mutate" aria-describedby="${id}">${toolText('hashMutate')}</button>`)}
          ${explainedButton('hashEmpty', (id) => `<button class="lab-button" type="button"
            data-action="clear-empty" aria-describedby="${id}">${toolText('hashEmpty')}</button>`)}
          ${explainedButton('hashPaste', (id) => `<button class="lab-button" type="button"
            data-action="paste-text" aria-describedby="${id}">${toolText('hashPaste')}</button>`)}
          ${explainedButton('hashRestore', (id) => `<button class="lab-button lab-button-quiet" type="button"
            data-action="restore-ref" aria-describedby="${id}" disabled>${toolText('hashRestore')}</button>`)}
        </div>
      </div>

      <div class="lab-hash-grid">
        <div class="lab-card lab-result-current">
          <h3 class="lab-label">${toolText('hashDigest')}</h3>
          <code class="lab-code" id="rea-hash-output">${toolText('calculating')}</code>
          <div class="lab-actions">
            ${explainedButton('hashCopy', (id) => `<button class="lab-button" type="button"
              data-action="copy-hash" aria-describedby="${id}" disabled>${icon('clipboard')} ${toolText('hashCopy')}</button>`)}
          </div>
        </div>
        <div class="lab-card" id="rea-hash-reference-card" hidden>
          <h3 class="lab-label">${toolText('hashReference')}</h3>
          <code class="lab-code" id="rea-hash-ref"></code>
          <p style="font-size:.8rem;color:var(--muted);margin-top:.45rem" id="rea-hash-ref-caption"></p>
        </div>
      </div>

      <div class="avalanche-meters" id="rea-avalanche-box" hidden>
        <div class="avalanche-stat">
          <strong id="rea-hex-diff">0 / 64</strong>
          <span>${toolText('hashHex')}</span>
        </div>
        <div class="avalanche-stat">
          <strong id="rea-bit-diff">0 / 256 (0%)</strong>
          <span>${toolText('hashBits')}</span>
        </div>
      </div>

      <p class="lab-notice" id="rea-hash-notice" role="status"></p>
      ${renderReaAttribution('hash', 'SHA256 Hash')}
    </div>
  `;

  const input = container.querySelector('#rea-hash-input');
  const bytesBadge = container.querySelector('#rea-hash-bytes');
  const hashOut = container.querySelector('#rea-hash-output');
  const refOut = container.querySelector('#rea-hash-ref');
  const refCard = container.querySelector('#rea-hash-reference-card');
  const refCaption = container.querySelector('#rea-hash-ref-caption');
  const avalancheBox = container.querySelector('#rea-avalanche-box');
  const hexDiffEl = container.querySelector('#rea-hex-diff');
  const bitDiffEl = container.querySelector('#rea-bit-diff');
  const notice = container.querySelector('#rea-hash-notice');
  const restoreBtn = container.querySelector('[data-action="restore-ref"]');
  const copyBtn = container.querySelector('[data-action="copy-hash"]');

  let current = null;
  let reference = null;
  let hadEditedSinceRef = false;
  let reqSeq = 0;

  function renderDiffHighlight(targetEl, hash, refHash) {
    if (!refHash || refHash.length !== 64) {
      targetEl.textContent = hash;
      return;
    }
    const nodes = Array.from(hash, (ch, idx) => {
      if (ch === refHash[idx]) return ch;
      const mark = document.createElement('mark');
      mark.textContent = ch;
      return mark;
    });
    targetEl.replaceChildren(...nodes);
  }

  async function refreshMissions(missionId) {
    const updated = await onCompleteMission(missionId);
    if (updated) {
      const slot = container.querySelector('#hash-missions-slot');
      if (slot) slot.innerHTML = renderMissionsBox('hash', updated, onCompleteMission);
    }
  }

  async function evaluate() {
    const seq = ++reqSeq;
    const text = input.value;
    try {
      const res = await apiFetch('/api/rea/hash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, referenceHash: reference?.hash ?? null }),
      });
      if (!res.ok || seq !== reqSeq) return;
      const data = await res.json();
      current = data;
      copyBtn.disabled = false;
      bytesBadge.textContent = `${data.byteLength} bytes`;
      renderDiffHighlight(hashOut, data.hash, reference?.hash);

      // Missão 1: Hash vazio (e3b0c442...)
      if (text === '' && data.hash.startsWith('e3b0c442')) {
        notice.dataset.tone = 'difference';
        notice.textContent = toolText('hashEmptyResult');
        refreshMissions('hash-empty');
      }

      if (reference) {
        avalancheBox.hidden = false;
        const hexDiff = data.hexChanges ?? 0;
        const bitDiff = data.bitChanges ?? 0;
        const bitPct = Math.round((bitDiff * 100) / 256);
        hexDiffEl.textContent = `${hexDiff} / 64`;
        bitDiffEl.textContent = `${bitDiff} / 256 (${bitPct}%)`;
        restoreBtn.disabled = text === reference.text;

        if (text !== reference.text) {
          hadEditedSinceRef = true;
          notice.dataset.tone = 'difference';
          notice.textContent = toolText('hashDifference', { hex: hexDiff, bits: bitDiff, percent: bitPct });
          if (hexDiff >= 20) {
            refreshMissions('hash-avalanche');
          }
        } else if (hadEditedSinceRef && hexDiff === 0) {
          notice.dataset.tone = 'match';
          notice.textContent = toolText('hashMatch');
          refreshMissions('hash-determinism');
        }
      }
    } catch {
      hashOut.textContent = message('labClass.workshopError');
    }
  }

  input.addEventListener('input', evaluate);

  container.querySelector('[data-action="save-ref"]').addEventListener('click', () => {
    if (!current) return;
    reference = { text: current.text, hash: current.hash };
    hadEditedSinceRef = false;
    refOut.textContent = reference.hash;
    refCard.hidden = false;
    refCaption.textContent = toolText('hashSavedText', { text: reference.text || toolText('empty') });
    notice.dataset.tone = 'match';
    notice.textContent = toolText('hashSaved');
    evaluate();
  });

  container.querySelector('[data-action="mutate"]').addEventListener('click', () => {
    if (!reference && current) {
      reference = { text: current.text, hash: current.hash };
      refOut.textContent = reference.hash;
      refCard.hidden = false;
      refCaption.textContent = toolText('hashSavedText', { text: reference.text || toolText('empty') });
    }
    const chars = Array.from(input.value);
    if (!chars.length) {
      input.value = 'a';
    } else {
      const last = chars.length - 1;
      chars[last] = chars[last] === '!' ? '?' : '!';
      input.value = chars.join('');
    }
    evaluate();
  });

  container.querySelector('[data-action="clear-empty"]').addEventListener('click', () => {
    input.value = '';
    evaluate();
  });

  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(current.hash);
      notice.dataset.tone = 'match';
      notice.textContent = toolText('hashCopied');
    } catch {
      notice.dataset.tone = 'error';
      notice.textContent = toolText('hashCopyError');
    }
  });

  container.querySelector('[data-action="paste-text"]').addEventListener('click', async () => {
    try {
      const copiedText = await navigator.clipboard.readText();
      if (!input.isConnected) return;
      input.value = copiedText.slice(0, input.maxLength);
      notice.dataset.tone = 'match';
      notice.textContent = toolText('hashPasted');
      evaluate();
    } catch {
      notice.dataset.tone = 'error';
      notice.textContent = toolText('hashPasteError');
    }
  });

  restoreBtn.addEventListener('click', () => {
    if (!reference) return;
    input.value = reference.text;
    evaluate();
  });

  evaluate();
}
