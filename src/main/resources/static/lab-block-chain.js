import { icon } from './icons.js';
import { apiFetch } from './auth.js';
import { explainButton, explainDescriptionId, explainedButton } from './explain.js';
import { renderMissionsBox, renderReaAttribution } from './lab-hash.js';

export async function renderBlockReaLab(container, { dashboard, onCompleteMission }) {
  container.innerHTML = `
    <div class="lab-layout">
      <div id="block-missions-slot">${renderMissionsBox('block', dashboard, onCompleteMission)}</div>

      <div class="rea-toolbar">
        <div class="rea-toolbar-group">
          <span class="lab-explain-label">
            <label class="lab-label" for="rea-block-diff">Dificuldade PoW:</label>
            ${explainButton('blockDifficulty')}
          </span>
          <select class="lab-field" id="rea-block-diff"
            aria-describedby="${explainDescriptionId('blockDifficulty')}" style="width:auto;max-width:100%">
            <option value="2">2 zeros (00) · ~256 hashes</option>
            <option value="3">3 zeros (000) · ~4.096 hashes</option>
            <option value="4" selected>4 zeros (0000) · Padrão REA (~65.536 hashes)</option>
          </select>
        </div>
        <div class="rea-toolbar-group">
          <span class="rea-badge is-valid" id="rea-block-badge" aria-describedby="${explainDescriptionId('blockValidity')}">Carregando bloco…</span>
          ${explainButton('blockValidity')}
        </div>
      </div>

      <div class="lab-card rea-well is-valid" id="rea-single-block-well">
        <div class="lab-two-col">
          <div>
            <span class="lab-explain-label">
              <label class="lab-label" for="rea-block-num">Bloco #</label>
              ${explainButton('blockNumber')}
            </span>
            <input class="lab-field" id="rea-block-num" type="number" min="1" step="1" value="1"
              aria-describedby="${explainDescriptionId('blockNumber')}">
          </div>
          <div>
            <span class="lab-explain-label">
              <label class="lab-label" for="rea-block-nonce">Nonce (Prova de Trabalho)</label>
              ${explainButton('blockNonce')}
            </span>
            <input class="lab-field lab-mono-field" id="rea-block-nonce" type="number" min="0" step="1" value="0"
              aria-describedby="${explainDescriptionId('blockNonce')}">
          </div>
        </div>

        <div style="margin-top:.85rem">
          <span class="lab-explain-label">
            <label class="lab-label" for="rea-block-data">Dados do Bloco</label>
            ${explainButton('blockData')}
          </span>
          <textarea class="lab-field" id="rea-block-data" rows="3" maxlength="1500"
            aria-describedby="${explainDescriptionId('blockData')}"
            placeholder="Digite transações, contratos ou registros para incluir no bloco…" spellcheck="false"></textarea>
        </div>

        <div style="margin-top:.85rem">
          <span class="lab-label">Hash SHA-256 do Bloco</span>
          <code class="rea-hash-box lab-code" id="rea-block-hash">Calculando…</code>
        </div>

        <div class="lab-actions">
          ${explainedButton('blockMine', (id) => `<button class="lab-button lab-button-primary" type="button"
            id="rea-block-mine-btn" aria-describedby="${id}">${icon('bolt')} Minerar (PoW)</button>`)}
          ${explainedButton('blockIncrementNonce', (id) => `<button class="lab-button" type="button"
            id="rea-block-step-nonce" aria-describedby="${id}">Somar 1 ao nonce</button>`)}
          ${explainedButton('blockRestore', (id) => `<button class="lab-button lab-button-quiet" type="button"
            id="rea-block-reset-btn" aria-describedby="${id}">${icon('reset')} Restaurar bloco</button>`)}
        </div>

        <div class="lab-explain-details">
          <details class="lab-details">
            <summary aria-describedby="${explainDescriptionId('blockInspectJson')}">Inspecionar entrada JSON serializada</summary>
            <code class="lab-code" style="margin-top:.5rem" id="rea-block-serialized"></code>
          </details>
          ${explainButton('blockInspectJson')}
        </div>
      </div>

      <p class="lab-notice" id="rea-block-telemetry" role="status"></p>
      ${renderReaAttribution('block', 'Block & Proof-of-Work')}
    </div>
  `;

  const diffSelect = container.querySelector('#rea-block-diff');
  const badge = container.querySelector('#rea-block-badge');
  const well = container.querySelector('#rea-single-block-well');
  const numInput = container.querySelector('#rea-block-num');
  const nonceInput = container.querySelector('#rea-block-nonce');
  const dataInput = container.querySelector('#rea-block-data');
  const hashEl = container.querySelector('#rea-block-hash');
  const serEl = container.querySelector('#rea-block-serialized');
  const mineBtn = container.querySelector('#rea-block-mine-btn');
  const resetBtn = container.querySelector('#rea-block-reset-btn');
  const telemetry = container.querySelector('#rea-block-telemetry');

  let defaultSeed = null;
  let seq = 0;

  async function markMission(missionId) {
    const updated = await onCompleteMission(missionId);
    if (updated) {
      const slot = container.querySelector('#block-missions-slot');
      if (slot) slot.innerHTML = renderMissionsBox('block', updated, onCompleteMission);
    }
  }

  function applyBlockUI(res, fromMining = false) {
    well.classList.toggle('is-valid', res.valid);
    well.classList.toggle('is-invalid', !res.valid);
    badge.className = `rea-badge ${res.valid ? 'is-valid' : 'is-invalid'}`;
    const targetPrefix = '0'.repeat(res.difficulty);
    badge.textContent = res.valid
      ? `Bloco válido (inicia com ${targetPrefix})`
      : `PoW inválida (exige prefixo ${targetPrefix})`;

    hashEl.textContent = res.hash;
    serEl.textContent = res.serialized;

    if (!res.valid) {
      telemetry.dataset.tone = 'error';
      telemetry.textContent = `Bloco inválido: o hash atual (${res.hash.slice(0, 8)}…) não começa com "${targetPrefix}". Clique em "Minerar (PoW)" para buscar um novo Nonce.`;
      markMission('block-tamper');
    } else if (fromMining) {
      telemetry.dataset.tone = 'match';
      telemetry.textContent = `Mineração concluída em Java: Nonce = ${res.nonce.toLocaleString('pt-BR')} encontrado após ${res.attempts.toLocaleString('pt-BR')} tentativas (${res.durationMs} ms · ~${res.hashesPerSecond.toLocaleString('pt-BR')} hashes/s).`;
      if (dataInput.value.trim().length > 0 && res.difficulty >= 4) {
        markMission('block-mine');
      }
      if (res.difficulty !== 4) {
        markMission('block-difficulty');
      }
    } else {
      telemetry.dataset.tone = 'match';
      telemetry.textContent = `Prova de Trabalho íntegra: Nonce ${res.nonce.toLocaleString('pt-BR')} satisfaz a meta "${targetPrefix}".`;
    }
  }

  async function inspectLive() {
    const cur = ++seq;
    const blockNumber = Math.max(1, Number(numInput.value) || 1);
    const nonce = Math.max(0, Number(nonceInput.value) || 0);
    const difficulty = Number(diffSelect.value) || 4;
    const res = await apiFetch('/api/rea/block/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blockNumber, nonce, data: dataInput.value, difficulty }),
    });
    if (!res.ok) return;
    const inspected = await res.json();
    if (cur === seq) applyBlockUI(inspected, false);
  }

  mineBtn.addEventListener('click', async () => {
    const cur = ++seq;
    mineBtn.disabled = true;
    const originalText = mineBtn.innerHTML;
    mineBtn.textContent = 'Minerando no backend Java…';
    try {
      const blockNumber = Math.max(1, Number(numInput.value) || 1);
      const difficulty = Number(diffSelect.value) || 4;
      const res = await apiFetch('/api/rea/block/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blockNumber, data: dataInput.value, difficulty }),
      });
      if (res.ok) {
        const mined = await res.json();
        if (cur === seq) {
          nonceInput.value = mined.nonce;
          applyBlockUI(mined, true);
        }
      }
    } finally {
      mineBtn.disabled = false;
      mineBtn.innerHTML = originalText;
    }
  });

  resetBtn.addEventListener('click', () => {
    if (!defaultSeed) return;
    ++seq;
    diffSelect.value = '4';
    numInput.value = defaultSeed.blockNumber;
    nonceInput.value = defaultSeed.nonce;
    dataInput.value = defaultSeed.data;
    applyBlockUI(defaultSeed, false);
  });

  container.querySelector('#rea-block-step-nonce').addEventListener('click', () => {
    nonceInput.stepUp();
    inspectLive();
  });

  numInput.addEventListener('input', inspectLive);
  nonceInput.addEventListener('input', inspectLive);
  dataInput.addEventListener('input', inspectLive);
  diffSelect.addEventListener('change', inspectLive);

  const initRes = await apiFetch('/api/rea/block/default');
  if (initRes.ok) {
    defaultSeed = await initRes.json();
    if (seq !== 0) return;
    numInput.value = defaultSeed.blockNumber;
    nonceInput.value = defaultSeed.nonce;
    dataInput.value = defaultSeed.data;
    applyBlockUI(defaultSeed, false);
  }
}

export async function renderChainReaLab(container, { dashboard, onCompleteMission }) {
  container.innerHTML = `
    <div class="lab-layout">
      <div id="chain-missions-slot">${renderMissionsBox('chain', dashboard, onCompleteMission)}</div>

      <div class="rea-toolbar">
        <div class="rea-toolbar-group">
          <span class="rea-badge is-valid" id="rea-chain-status">Carregando 5 blocos…</span>
          <span style="font-size:.82rem;color:var(--muted)">Deslize horizontalmente para inspecionar todos os blocos (#1 a #5+)</span>
        </div>
        <div class="rea-toolbar-group">
          ${explainedButton('chainMineAll', (id) => `<button class="lab-button lab-button-primary" type="button"
            id="rea-chain-mine-all" aria-describedby="${id}">${icon('bolt')} Minerar em cascata</button>`)}
          ${explainedButton('chainAdd', (id) => `<button class="lab-button" type="button"
            id="rea-chain-add-block" aria-describedby="${id}">${icon('plus')} Adicionar bloco</button>`)}
          ${explainedButton('chainRemove', (id) => `<button class="lab-button" type="button"
            id="rea-chain-remove-last" aria-describedby="${id}" disabled>${icon('trash')} Remover último bloco</button>`)}
          ${explainedButton('chainUndo', (id) => `<button class="lab-button" type="button"
            id="rea-chain-undo-remove" aria-describedby="${id}" disabled>${icon('reset')} Desfazer remoção</button>`)}
          ${explainedButton('chainCheck', (id) => `<button class="lab-button" type="button"
            id="rea-chain-check" aria-describedby="${id}">${icon('check')} Conferir hashes</button>`)}
          ${explainedButton('chainRestore', (id) => `<button class="lab-button lab-button-quiet" type="button"
            id="rea-chain-reset" aria-describedby="${id}">${icon('reset')} Restaurar 5 blocos</button>`)}
        </div>
      </div>

      <div class="rea-chain-scroll" id="rea-chain-track" aria-label="Cadeia de blocos"></div>
      <p class="lab-notice" id="rea-chain-notice" role="status"></p>
      ${renderReaAttribution('blockchain', 'Blockchain (5 Blocos Encadeados)')}
    </div>
  `;

  const track = container.querySelector('#rea-chain-track');
  const statusBadge = container.querySelector('#rea-chain-status');
  const notice = container.querySelector('#rea-chain-notice');
  const mineAllBtn = container.querySelector('#rea-chain-mine-all');
  const addBlockBtn = container.querySelector('#rea-chain-add-block');
  const resetBtn = container.querySelector('#rea-chain-reset');
  const removeLast = container.querySelector('#rea-chain-remove-last');
  const undoRemove = container.querySelector('#rea-chain-undo-remove');

  let defaultBlocks = [];
  let currentBlocks = [];
  let evaluatedBlocks = [];
  let removedBlock;
  let evalSeq = 0;

  function updateChainButtons() {
    addBlockBtn.disabled = !currentBlocks.length || currentBlocks.length >= 8;
    removeLast.disabled = currentBlocks.length < 2;
    undoRemove.disabled = !removedBlock;
  }

  async function markMission(missionId) {
    const updated = await onCompleteMission(missionId);
    if (updated) {
      const slot = container.querySelector('#chain-missions-slot');
      if (slot) slot.innerHTML = renderMissionsBox('chain', updated, onCompleteMission);
    }
  }

  function toEditable(blocks) {
    return blocks.map((b) => ({
      blockNumber: b.blockNumber,
      nonce: b.nonce,
      previousHash: b.previousHash,
      data: b.data ?? '',
      coinbase: null,
      txs: [],
    }));
  }

  function renderTrackSkeleton(evaluatedBlocks) {
    track.innerHTML = evaluatedBlocks.map((b, idx) => `
      <article class="lab-card rea-well rea-block-card ${b.valid ? 'is-valid' : 'is-invalid'}" data-idx="${idx}">
        <div class="rea-block-header">
          <span class="rea-block-title">Bloco #${b.blockNumber}</span>
          <span class="rea-badge ${b.valid ? 'is-valid' : 'is-invalid'}" data-role="badge">${b.valid ? '0000 Válido' : 'Quebrado'}</span>
        </div>
        <div class="rea-field-row">
          <span class="lab-explain-label">
            <label class="lab-label" for="chain-nonce-${idx}">Nonce</label>
            ${explainButton('chainNonce', idx, { number: b.blockNumber })}
          </span>
          <input class="lab-field lab-mono-field" id="chain-nonce-${idx}" type="number" min="0" step="1"
            data-role="nonce" value="${b.nonce}" aria-describedby="${explainDescriptionId('chainNonce', idx)}">
        </div>
        <div class="rea-field-row">
          <span class="lab-explain-label">
            <label class="lab-label" for="chain-data-${idx}">Dados</label>
            ${explainButton('chainData', idx, { number: b.blockNumber })}
          </span>
          <textarea class="lab-field" id="chain-data-${idx}" rows="3" maxlength="500" data-role="data"
            aria-describedby="${explainDescriptionId('chainData', idx)}" placeholder="Registro do bloco #${b.blockNumber}…" spellcheck="false"></textarea>
        </div>
        <div class="rea-field-row">
          <span class="lab-label">Prévio</span>
          <code class="rea-hash-box" data-role="prev">${b.previousHash}</code>
        </div>
        <div class="rea-field-row">
          <span class="lab-label">Hash</span>
          <code class="rea-hash-box" data-role="hash">${b.hash}</code>
        </div>
        <div class="lab-actions" style="margin-top:auto;padding-top:.35rem">
          ${explainedButton('chainMineOne', (id) => `<button class="lab-button lab-button-primary" type="button"
            data-role="mine-one" aria-describedby="${id}">${icon('bolt')} Minerar #${b.blockNumber}</button>`, idx, { number: b.blockNumber })}
          ${explainedButton('chainTamper', (id) => `<button class="lab-button" type="button"
            data-role="tamper-data" aria-describedby="${id}">Adulterar dados</button>`, idx, { number: b.blockNumber })}
        </div>
      </article>
    `).join('');

    track.querySelectorAll('.rea-block-card').forEach((card) => {
      const idx = Number(card.dataset.idx);
      const nonceEl = card.querySelector('[data-role="nonce"]');
      const dataEl = card.querySelector('[data-role="data"]');
      const mineOneBtn = card.querySelector('[data-role="mine-one"]');
      dataEl.value = evaluatedBlocks[idx].data ?? '';

      nonceEl.addEventListener('input', () => {
        currentBlocks[idx].nonce = Math.max(0, Number(nonceEl.value) || 0);
        evaluateLive();
      });

      dataEl.addEventListener('input', () => {
        currentBlocks[idx].data = dataEl.value;
        evaluateLive();
      });

      card.querySelector('[data-role="tamper-data"]').addEventListener('click', () => {
        const last = Array.from(dataEl.value).at(-1);
        const prefix = dataEl.value.length >= dataEl.maxLength ? dataEl.value.slice(0, -last.length) : dataEl.value;
        dataEl.value = prefix + (last === '!' ? '?' : '!');
        dataEl.dispatchEvent(new Event('input'));
      });

      mineOneBtn.addEventListener('click', async () => {
        const cur = ++evalSeq;
        const original = mineOneBtn.innerHTML;
        mineOneBtn.disabled = true;
        mineOneBtn.textContent = 'Minerando…';
        try {
          const res = await apiFetch('/api/rea/chain/mine', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ blocks: currentBlocks, targetIndex: idx, cascade: false, difficulty: 4 }),
          });
          if (res.ok) {
            const payload = await res.json();
            if (cur === evalSeq) {
              currentBlocks = toEditable(payload.blocks);
              updateCardsDOM(payload, false, idx);
            }
          }
        } finally {
          mineOneBtn.disabled = false;
          mineOneBtn.innerHTML = original;
        }
      });
    });
  }

  function updateCardsDOM(evalResult, fromCascadeMine = false, singleMinedIdx = null) {
    const blocks = evalResult.blocks;
    evaluatedBlocks = blocks;
    updateChainButtons();
    const validCount = blocks.filter((b) => b.valid).length;
    statusBadge.className = `rea-badge ${evalResult.allValid ? 'is-valid' : 'is-invalid'}`;
    statusBadge.textContent = `${validCount} de ${blocks.length} blocos válidos`;

    const cards = Array.from(track.querySelectorAll('.rea-block-card'));
    if (cards.length !== blocks.length) {
      renderTrackSkeleton(blocks);
    } else {
      blocks.forEach((b, idx) => {
        const card = cards[idx];
        card.classList.toggle('is-valid', b.valid);
        card.classList.toggle('is-invalid', !b.valid);
        const badgeEl = card.querySelector('[data-role="badge"]');
        badgeEl.className = `rea-badge ${b.valid ? 'is-valid' : 'is-invalid'}`;
        badgeEl.textContent = b.valid ? '0000 Válido' : 'Quebrado';

        const nonceEl = card.querySelector('[data-role="nonce"]');
        if (document.activeElement !== nonceEl) nonceEl.value = b.nonce;
        card.querySelector('[data-role="prev"]').textContent = b.previousHash;
        card.querySelector('[data-role="hash"]').textContent = b.hash;
      });
    }

    // Verificação automática das 3 Missões de Bancada
    if (blocks.length >= 5 && blocks[0].valid && !blocks[1].valid && !blocks[4].valid) {
      markMission('chain-cascade');
    }
    if (singleMinedIdx !== null && singleMinedIdx < blocks.length - 1 && blocks[singleMinedIdx].valid && !blocks[singleMinedIdx + 1].valid) {
      notice.dataset.tone = 'difference';
      notice.textContent = `O Bloco #${blocks[singleMinedIdx].blockNumber} voltou a ter "0000", mas seu novo hash alterou o campo Prévio do Bloco #${blocks[singleMinedIdx + 1].blockNumber} — os blocos seguintes continuam vermelhos até serem re-minerados!`;
      markMission('chain-partial-mine');
      return;
    }
    const anyEdited = blocks.some((b) => (b.data ?? '').trim().length > 0);
    if (evalResult.allValid && anyEdited) {
      markMission('chain-full-valid');
    }

    if (!evalResult.allValid) {
      const firstBad = blocks.find((b) => !b.valid);
      notice.dataset.tone = 'error';
      notice.textContent = `Efeito cascata ativo a partir do Bloco #${firstBad.blockNumber}: todos os blocos subsequentes perderam a Prova de Trabalho "0000".`;
    } else if (fromCascadeMine) {
      notice.dataset.tone = 'match';
      notice.textContent = `Cadeia re-minerada com sucesso em ${evalResult.durationMs} ms (${evalResult.totalAttempts.toLocaleString('pt-BR')} hashes calculados no backend Java).`;
    } else {
      notice.dataset.tone = 'match';
      notice.textContent = 'Todos os elos "Prévio → Hash" conferem e satisfazem a dificuldade 0000.';
    }
  }

  async function evaluateLive() {
    const cur = ++evalSeq;
    const res = await apiFetch('/api/rea/chain/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocks: currentBlocks, difficulty: 4, enforceBalances: false }),
    });
    if (!res.ok) return null;
    const payload = await res.json();
    if (cur !== evalSeq) return null;
    updateCardsDOM(payload);
    return payload;
  }

  mineAllBtn.addEventListener('click', async () => {
    if (!currentBlocks.length) return;
    mineAllBtn.disabled = true;
    const orig = mineAllBtn.innerHTML;
    mineAllBtn.textContent = 'Minerando cascata…';
    try {
      const evaluated = await evaluateLive();
      if (!evaluated) return;
      const firstInvalid = Math.max(0, evaluated.blocks.findIndex((block) => !block.valid));
      const cur = ++evalSeq;
      const res = await apiFetch('/api/rea/chain/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocks: currentBlocks, targetIndex: firstInvalid, cascade: true, difficulty: 4 }),
      });
      if (res.ok) {
        const payload = await res.json();
        if (cur === evalSeq) {
          currentBlocks = toEditable(payload.blocks);
          updateCardsDOM(payload, true);
        }
      }
    } finally {
      mineAllBtn.disabled = false;
      mineAllBtn.innerHTML = orig;
    }
  });

  addBlockBtn.addEventListener('click', async () => {
    if (!currentBlocks.length || currentBlocks.length >= 8) return;
    const cur = ++evalSeq;
    const nextNum = currentBlocks.length + 1;
    const nextBlock = {
      blockNumber: nextNum,
      nonce: 0,
      previousHash: '',
      data: `Novo registro #${nextNum}`,
      coinbase: null,
      txs: [],
    };
    const res = await apiFetch('/api/rea/chain/mine', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocks: [...currentBlocks, nextBlock], targetIndex: nextNum - 1, cascade: true, difficulty: 4 }),
    });
    if (res.ok) {
      const payload = await res.json();
      if (cur !== evalSeq) return;
      currentBlocks = toEditable(payload.blocks);
      removedBlock = undefined;
      updateCardsDOM(payload, true);
    }
  });

  removeLast.addEventListener('click', () => {
    if (currentBlocks.length < 2) return;
    removedBlock = { draft: currentBlocks.pop(), evaluation: evaluatedBlocks.at(-1) };
    evaluatedBlocks = evaluatedBlocks.slice(0, -1);
    track.lastElementChild?.remove();
    updateChainButtons();
    undoRemove.focus();
    evaluateLive();
  });

  undoRemove.addEventListener('click', () => {
    if (!removedBlock) return;
    currentBlocks.push(removedBlock.draft);
    evaluatedBlocks = [...evaluatedBlocks, removedBlock.evaluation];
    removedBlock = undefined;
    renderTrackSkeleton(currentBlocks.map((block, idx) => ({
      ...evaluatedBlocks[idx], blockNumber: block.blockNumber, nonce: block.nonce, data: block.data,
    })));
    updateChainButtons();
    removeLast.focus();
    evaluateLive();
  });

  resetBtn.addEventListener('click', () => {
    if (!defaultBlocks.length) return;
    removedBlock = undefined;
    currentBlocks = defaultBlocks.map((b) => ({ ...b }));
    track.querySelectorAll('.rea-block-card').forEach((card, idx) => {
      const block = currentBlocks[idx];
      if (!block) return;
      card.querySelector('[data-role="data"]').value = block.data;
      card.querySelector('[data-role="nonce"]').value = block.nonce;
    });
    updateChainButtons();
    evaluateLive();
  });
  container.querySelector('#rea-chain-check').addEventListener('click', () => {
    if (currentBlocks.length) evaluateLive();
  });

  const initRes = await apiFetch('/api/rea/chain/default');
  if (initRes.ok) {
    const payload = await initRes.json();
    defaultBlocks = toEditable(payload.blocks);
    currentBlocks = defaultBlocks.map((b) => ({ ...b }));
    renderTrackSkeleton(payload.blocks);
    updateCardsDOM(payload);
  }
}
