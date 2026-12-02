import { icon } from './icons.js';
import { apiFetch } from './auth.js';
import { explainButton, explainDescriptionId, explainedButton } from './explain.js';

export function renderMissionsBox(conceptId, dashboard, onCompleteMission) {
  const missions = dashboard?.labMissionsByConcept?.[conceptId] ?? [];
  if (!missions.length) return '';
  const doneCount = missions.filter((m) => m.completed).length;

  return `
    <section class="missions-panel" aria-label="Testes práticos de bancada">
      <div class="missions-header">
        <div>
          <h2 class="lab-label" style="margin:0">${icon('target')} Testes Práticos de Bancada (REA)</h2>
          <p style="font-size:.82rem;color:var(--muted)">Execute os experimentos abaixo no simulador para validar automaticamente seu domínio prático.</p>
        </div>
        <span class="rea-badge ${doneCount === missions.length ? 'is-valid' : ''}">${doneCount}/${missions.length} concluídos</span>
      </div>
      <div class="missions-list">
        ${missions.map((m) => `
          <article class="mission-item ${m.completed ? 'is-done' : ''}" data-mission-id="${m.id}">
            <h3>${m.completed ? icon('check') : icon('spark')} ${m.title}</h3>
            <p>${m.instruction}</p>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

export function renderReaAttribution(subpath, label) {
  return `
    <aside class="lab-source" aria-label="Atribuição de Recurso Educacional Aberto">
      <p><strong>Recurso Educacional Aberto (REA · Licença MIT).</strong> Simulador inspirado e expandido a partir de <em>Blockchain Demo — ${label}</em> de Anders Brownworth, executado sobre motor Java + PostgreSQL.</p>
      <p class="lab-source-links">
        <a href="https://andersbrownworth.com/blockchain/${subpath}" target="_blank" rel="noopener noreferrer">Obra original (${label})</a>
        <a href="https://github.com/anders94/blockchain-demo/blob/master/LICENSE" target="_blank" rel="noopener noreferrer">Licença MIT</a>
      </p>
    </aside>
  `;
}

export function renderHashReaLab(container, { dashboard, onCompleteMission }) {
  container.innerHTML = `
    <div class="lab-layout">
      <div id="hash-missions-slot">${renderMissionsBox('hash', dashboard, onCompleteMission)}</div>

      <div class="lab-card rea-well">
        <div class="rea-toolbar-group" style="justify-content:space-between;margin-bottom:.6rem">
          <span class="lab-explain-label">
            <label class="lab-label" for="rea-hash-input">Dados de entrada (UTF-8)</label>
            ${explainButton('hashInput')}
          </span>
          <span class="rea-badge" id="rea-hash-bytes">0 bytes</span>
        </div>
        <textarea class="lab-field" id="rea-hash-input" rows="3" maxlength="2000"
          aria-describedby="${explainDescriptionId('hashInput')}"
          placeholder="Digite qualquer texto ou deixe vazio para inspecionar o hash do vazio…" spellcheck="false">Olá, blockchain!</textarea>
        <div class="lab-actions">
          ${explainedButton('hashSaveReference', (id) => `<button class="lab-button lab-button-primary" type="button"
            data-action="save-ref" aria-describedby="${id}">${icon('clipboard')} Guardar hash de referência</button>`)}
          ${explainedButton('hashMutate', (id) => `<button class="lab-button" type="button"
            data-action="mutate" aria-describedby="${id}">Alterar um caractere (Avalanche)</button>`)}
          ${explainedButton('hashEmpty', (id) => `<button class="lab-button" type="button"
            data-action="clear-empty" aria-describedby="${id}">Testar entrada vazia ("")</button>`)}
          ${explainedButton('hashPaste', (id) => `<button class="lab-button" type="button"
            data-action="paste-text" aria-describedby="${id}">Usar texto copiado</button>`)}
          ${explainedButton('hashRestore', (id) => `<button class="lab-button lab-button-quiet" type="button"
            data-action="restore-ref" aria-describedby="${id}" disabled>Restaurar texto salvo</button>`)}
        </div>
      </div>

      <div class="lab-hash-grid">
        <div class="lab-card lab-result-current">
          <h3 class="lab-label">Digest SHA-256 atual (64 hex · 256 bits)</h3>
          <code class="lab-code" id="rea-hash-output">Calculando…</code>
          <div class="lab-actions">
            ${explainedButton('hashCopy', (id) => `<button class="lab-button" type="button"
              data-action="copy-hash" aria-describedby="${id}" disabled>${icon('clipboard')} Copiar hash</button>`)}
          </div>
        </div>
        <div class="lab-card">
          <h3 class="lab-label">Referência salva para comparação</h3>
          <code class="lab-code" id="rea-hash-ref">Nenhuma referência salva ainda. Clique em "Guardar hash de referência".</code>
          <p style="font-size:.8rem;color:var(--muted);margin-top:.45rem" id="rea-hash-ref-caption"></p>
        </div>
      </div>

      <div class="avalanche-meters" id="rea-avalanche-box" hidden>
        <div class="avalanche-stat">
          <strong id="rea-hex-diff">0 / 64</strong>
          <span>Posições hexadecimais alteradas</span>
        </div>
        <div class="avalanche-stat">
          <strong id="rea-bit-diff">0 / 256 (0%)</strong>
          <span>Bits invertidos (efeito avalanche ideal ≈ 50%)</span>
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
        notice.textContent = 'Entrada vazia ("") detectada: o SHA-256 produz sempre o digest canônico e3b0c44298fc1c14...';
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
          notice.textContent = `Efeito avalanche ativo: ${hexDiff} de 64 hexadecimais e ${bitDiff} de 256 bits (${bitPct}%) mudaram.`;
          if (hexDiff >= 20) {
            refreshMissions('hash-avalanche');
          }
        } else if (hadEditedSinceRef && hexDiff === 0) {
          notice.dataset.tone = 'match';
          notice.textContent = 'Determinismo comprovado: ao restaurar exatamente os mesmos bytes, o SHA-256 voltou a coincidir 100% (0 diferenças).';
          refreshMissions('hash-determinism');
        }
      }
    } catch {
      hashOut.textContent = 'Erro ao consultar motor SHA-256 Java.';
    }
  }

  input.addEventListener('input', evaluate);

  container.querySelector('[data-action="save-ref"]').addEventListener('click', () => {
    if (!current) return;
    reference = { text: current.text, hash: current.hash };
    hadEditedSinceRef = false;
    refOut.textContent = reference.hash;
    refCaption.textContent = `Texto salvo: "${reference.text || '(vazio)'}"`;
    notice.dataset.tone = 'match';
    notice.textContent = 'Referência salva! Agora altere 1 caractere para medir o efeito avalanche.';
    evaluate();
  });

  container.querySelector('[data-action="mutate"]').addEventListener('click', () => {
    if (!reference && current) {
      reference = { text: current.text, hash: current.hash };
      refOut.textContent = reference.hash;
      refCaption.textContent = `Texto salvo: "${reference.text || '(vazio)'}"`;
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
      notice.textContent = 'Hash copiado.';
    } catch {
      notice.dataset.tone = 'error';
      notice.textContent = 'Não foi possível copiar o hash. Selecione o digest e copie-o manualmente.';
    }
  });

  container.querySelector('[data-action="paste-text"]').addEventListener('click', async () => {
    try {
      const copiedText = await navigator.clipboard.readText();
      if (!input.isConnected) return;
      input.value = copiedText.slice(0, input.maxLength);
      notice.dataset.tone = 'match';
      notice.textContent = 'Texto copiado inserido.';
      evaluate();
    } catch {
      notice.dataset.tone = 'error';
      notice.textContent = 'Não foi possível ler a área de transferência. Cole o texto diretamente no campo.';
    }
  });

  restoreBtn.addEventListener('click', () => {
    if (!reference) return;
    input.value = reference.text;
    evaluate();
  });

  evaluate();
}
