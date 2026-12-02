import { icon } from './icons.js';
import { apiFetch } from './auth.js';
import { explainButton, explainDescriptionId, explainedButton } from './explain.js';
import { renderMissionsBox, renderReaAttribution } from './lab-hash.js';

function clonePeers(peers) {
  return peers.map((p) => ({
    peerId: p.peerId,
    peerName: p.peerName,
    blocks: p.blocks.map((b) => ({
      blockNumber: b.blockNumber,
      nonce: b.nonce,
      previousHash: b.previousHash,
      data: b.data ?? null,
      coinbase: b.coinbase ? { amount: b.coinbase.amount, to: b.coinbase.to } : null,
      txs: Array.isArray(b.txs) ? b.txs.map((t) => ({ amount: t.amount, from: t.from, to: t.to })) : [],
    })),
  }));
}

function simulatedParticipants(peers) {
  const names = new Set(['Alice', 'Bob']);
  for (const peer of peers) {
    for (const block of peer.blocks) {
      if (block.coinbase) names.add(block.coinbase.to);
      for (const tx of block.txs) {
        names.add(tx.from);
        names.add(tx.to);
      }
    }
  }
  return [...names].sort();
}

function ledgerField(key, instance, label, control, values) {
  const description = explainDescriptionId(key, instance);
  const id = `${description}-field`;
  return `
    <div class="ledger-field">
      <span class="lab-explain-label">
        <label for="${id}">${label}</label>
        ${explainButton(key, instance, values)}
      </span>
      ${control(id, description)}
    </div>`;
}

function renderWarnings(block, blockIndex) {
  return (block.violations ?? []).map((violation, index) => {
    const instance = `${blockIndex}-${index}`;
    return `<div class="ledger-warning" aria-describedby="${explainDescriptionId('ledgerOverspend', instance)}">
      <span>Saldo insuficiente: ${violation.from} tentou enviar R$ ${violation.attemptedAmount} tendo apenas R$ ${violation.availableBefore}</span>
      ${explainButton('ledgerOverspend', instance, { wallet: violation.from })}
    </div>`;
  }).join('');
}

async function renderMultiPeerLab(container, config, { dashboard, onCompleteMission }) {
  const { conceptId, defaultEndpoint, enforceBalances, mode, attributionSubpath, attributionLabel } = config;
  let participants = [];

  container.innerHTML = `
    <div class="lab-layout">
      <div id="${conceptId}-missions-slot">${renderMissionsBox(conceptId, dashboard, onCompleteMission)}</div>

      ${mode === 'tokens' ? `
        <div class="lab-notice" data-tone="difference">
          <strong>Observação pedagógica (Tokens → Coinbase):</strong> este livro-razão protege todas as transferências contra adulteração, mas repare que não há registro de como Darcy ou Elizabeth obtiveram suas moedas iniciais. O próximo menu (<strong>Coinbase &amp; Saldos</strong>) resolve essa origem!
        </div>
      ` : ''}

      <section class="lab-card" aria-label="Consenso entre nós da rede">
        <div class="rea-toolbar-group" style="justify-content:space-between;margin-bottom:.75rem">
          <div class="lab-explain-label">
            <h2 class="lab-label" aria-describedby="${explainDescriptionId('networkConsensus')}">${icon('shield')} Consenso Distribuído da Rede</h2>
            ${explainButton('networkConsensus')}
          </div>
          <span class="rea-badge is-valid" id="net-consensus-badge">Auditando nós…</span>
        </div>
        <div class="peer-comparison-grid" id="net-peer-cards"></div>
      </section>

      ${enforceBalances ? `
        <section class="lab-card" aria-label="Auditoria de saldos simulados">
          <div class="rea-toolbar-group" style="justify-content:space-between">
            <div class="lab-explain-label">
              <h2 class="lab-label" id="net-solvency-title" aria-describedby="${explainDescriptionId('ledgerSolvency')}">${icon('coinbase')} Saldos simulados do nó selecionado</h2>
              ${explainButton('ledgerSolvency')}
            </div>
            <span class="rea-badge" id="net-solvency-badge">Calculando saldos…</span>
          </div>
          <div class="balances-grid" id="net-balances-grid"></div>
        </section>
      ` : ''}

      <div class="rea-toolbar">
        <div class="peer-tab-controls">
          <div class="peer-tabs" id="net-peer-tabs" role="tablist" aria-label="Selecionar nó para edição"></div>
          <div class="peer-tabs-help" id="net-peer-tabs-help"></div>
        </div>
        <div class="rea-toolbar-group">
          ${explainedButton('networkMinePeer', (id) => `<button class="lab-button lab-button-primary" type="button"
            id="net-mine-peer" aria-describedby="${id}">${icon('bolt')} Minerar cadeia deste Peer</button>`)}
          ${explainedButton('networkSync', (id) => `<button class="lab-button" type="button"
            id="net-sync-consensus" aria-describedby="${id}" disabled>${icon('shield')} Sincronizar pelo Consenso</button>`)}
          ${mode === 'distributed' ? `
            ${explainedButton('networkAddPeer', (id) => `<button class="lab-button" type="button"
              id="net-add-peer" aria-describedby="${id}" disabled>${icon('plus')} Adicionar nó</button>`)}
            ${explainedButton('networkRemovePeer', (id) => `<button class="lab-button" type="button"
              id="net-remove-peer" aria-describedby="${id}" disabled>${icon('trash')} Remover nó selecionado</button>`)}
            ${explainedButton('networkUndoPeer', (id) => `<button class="lab-button" type="button"
              id="net-undo-peer" aria-describedby="${id}" disabled>${icon('reset')} Desfazer remoção do nó</button>`)}
          ` : explainedButton('ledgerUndo', (id) => `<button class="lab-button" type="button"
            id="net-undo-item" aria-describedby="${id}" disabled>${icon('reset')} Desfazer remoção</button>`)}
          ${explainedButton('networkRestore', (id) => `<button class="lab-button lab-button-quiet" type="button"
            id="net-reset-all" aria-describedby="${id}">${icon('reset')} Restaurar rede</button>`)}
        </div>
      </div>

      <div class="rea-chain-scroll" id="net-chain-track" role="tabpanel" aria-labelledby="net-peer-tab-0"></div>
      <p class="lab-notice" id="net-notice" role="status"></p>
      ${renderReaAttribution(attributionSubpath, attributionLabel)}
    </div>
  `;

  const consensusBadge = container.querySelector('#net-consensus-badge');
  const peerSummaryContainer = container.querySelector('#net-peer-cards');
  const peerTabsContainer = container.querySelector('#net-peer-tabs');
  const peerTabsHelp = container.querySelector('#net-peer-tabs-help');
  const track = container.querySelector('#net-chain-track');
  const notice = container.querySelector('#net-notice');
  const minePeerBtn = container.querySelector('#net-mine-peer');
  const syncBtn = container.querySelector('#net-sync-consensus');
  const resetBtn = container.querySelector('#net-reset-all');
  const balancesGrid = container.querySelector('#net-balances-grid');
  const solvencyBadge = container.querySelector('#net-solvency-badge');
  const addPeerBtn = container.querySelector('#net-add-peer');
  const removePeerBtn = container.querySelector('#net-remove-peer');
  const undoPeerBtn = container.querySelector('#net-undo-peer');
  const undoItemBtn = container.querySelector('#net-undo-item');

  let seedPeers = [];
  let seedEvaluation;
  let editablePeers = [];
  let removedPeer;
  let removedLedgerItem;
  let lastEvaluation = null;
  let activePeerIdx = 0;
  let hadDivergence = false;
  let addedTxInSession = false;
  let editedCoinbaseInSession = false;
  let evaluationPending = false;
  let seq = 0;

  async function markMission(missionId) {
    const updated = await onCompleteMission(missionId);
    if (updated) {
      const slot = container.querySelector(`#${conceptId}-missions-slot`);
      if (slot) slot.innerHTML = renderMissionsBox(conceptId, updated, onCompleteMission);
    }
  }

  function renderPeerTabsAndSummary(evalData) {
    const tabHadFocus = peerTabsContainer.contains(document.activeElement);
    const pending = evalData.pending;
    consensusBadge.className = `rea-badge ${pending ? 'is-warn' : evalData.hasMajority && evalData.consensusCount === evalData.totalPeers ? 'is-valid' : evalData.hasMajority ? 'is-warn' : 'is-invalid'}`;
    consensusBadge.textContent = pending ? 'Auditando nós…' : evalData.hasMajority
      ? `Consenso majoritário: ${evalData.consensusCount}/${evalData.totalPeers} nós (${evalData.consensusHash.slice(0, 10)}…)`
      : 'Sem consenso válido na rede!';

    peerSummaryContainer.innerHTML = evalData.peers.map((p, idx) => `
      <article class="peer-summary-card ${p.matchesConsensus ? 'in-consensus' : 'out-consensus'}" aria-describedby="${explainDescriptionId('networkPeerSummary', idx)}">
        <div class="peer-summary-header">
          <span class="lab-explain-label">
            <strong>${p.peerName}</strong>
            ${explainButton('networkPeerSummary', idx, { peer: p.peerName })}
          </span>
          <span class="rea-badge ${pending ? 'is-warn' : p.matchesConsensus ? 'is-valid' : 'is-invalid'}">
            ${pending ? 'Em análise' : p.matchesConsensus ? 'Em consenso' : p.allValid ? 'Fork isolado' : 'Inválido'}
          </span>
        </div>
        <div style="font-size:.77rem;color:var(--muted)">Topo (#${p.blocks.length}): <code class="lab-mono-field">${p.tipHash.slice(0, 16)}…</code></div>
        ${idx === activePeerIdx ? '<div style="font-size:.74rem;font-weight:700;color:var(--accent-ink);margin-top:.25rem">● Inspecionando abaixo</div>' : ''}
      </article>
    `).join('');

    peerTabsContainer.innerHTML = evalData.peers.map((p, idx) => `
      <button class="peer-tab ${idx === activePeerIdx ? 'is-active' : ''}" type="button" role="tab"
          id="net-peer-tab-${idx}" data-peer-idx="${idx}" aria-controls="net-chain-track"
          aria-describedby="${explainDescriptionId('networkSelectPeer', idx)}"
          aria-selected="${idx === activePeerIdx}" tabindex="${idx === activePeerIdx ? 0 : -1}">
        ${p.peerName} ${pending ? '' : p.matchesConsensus ? icon('check') : icon('warning')}
      </button>
    `).join('');

    const roster = evalData.peers.map(({ peerId }) => peerId).join(',');
    if (peerTabsHelp.dataset.roster !== roster) {
      peerTabsHelp.dataset.roster = roster;
      peerTabsHelp.innerHTML = evalData.peers.map((p, idx) =>
        explainButton('networkSelectPeer', idx, { peer: p.peerName })).join('');
    }
    peerTabsContainer.parentElement.style.setProperty('--peer-count', evalData.peers.length);
    if (addPeerBtn) {
      addPeerBtn.disabled = editablePeers.length >= 5;
      removePeerBtn.disabled = editablePeers.length <= 3;
      undoPeerBtn.disabled = !removedPeer;
    }
    syncBtn.disabled = evaluationPending || pending || !evalData.hasMajority;
    track.setAttribute('aria-labelledby', `net-peer-tab-${activePeerIdx}`);
    if (tabHadFocus) peerTabsContainer.querySelector('[aria-selected="true"]').focus();

    if (enforceBalances && balancesGrid && solvencyBadge) {
      const peerEval = evalData.peers[activePeerIdx];
      const entries = Object.entries(peerEval.walletBalances ?? {});
      const hasViolations = (peerEval.balanceViolations ?? []).length > 0;
      solvencyBadge.className = `rea-badge ${hasViolations ? 'is-invalid' : 'is-valid'}`;
      solvencyBadge.textContent = hasViolations
        ? `${peerEval.balanceViolations.length} violação(ões) de saldo insuficiente!`
        : 'Todas as carteiras solventes (≥ R$ 0,00)';

      balancesGrid.innerHTML = entries.map(([wallet, amount], index) => {
        const neg = Number(amount) < 0;
        return `<span class="balance-chip ${neg ? 'is-negative' : ''}" aria-describedby="${explainDescriptionId('ledgerBalance', index)}">
          <span>${wallet}: <strong>R$ ${amount}</strong></span>
          ${explainButton('ledgerBalance', index, { wallet })}
        </span>`;
      }).join('');
    }
  }

  function renderBlockPayloadEditor(block, bIdx) {
    if (mode === 'distributed') {
      return `
        <div class="rea-field-row">
          <span class="lab-explain-label">
            <label class="lab-label" for="net-data-${bIdx}">Dados do bloco</label>
            ${explainButton('networkData', bIdx, { number: block.blockNumber })}
          </span>
          <textarea class="lab-field" id="net-data-${bIdx}" rows="2" maxlength="400" data-role="data"
            aria-describedby="${explainDescriptionId('networkData', bIdx)}"
            placeholder="Dados em ${editablePeers[activePeerIdx].peerName}…" spellcheck="false"></textarea>
        </div>
      `;
    }

    const coinbaseHtml = mode === 'coinbase' ? `
      <div class="rea-field-row">
        <div class="lab-explain-label">
          <span class="lab-label" aria-describedby="${explainDescriptionId('ledgerReward', bIdx)}">Coinbase (Emissão do Bloco)</span>
          ${explainButton('ledgerReward', bIdx, { block: block.blockNumber })}
        </div>
        ${block.coinbase ? `<div class="coinbase-row">
          ${ledgerField('ledgerRewardAmount', bIdx, 'Valor fictício da recompensa (R$)', (id, description) =>
            `<input id="${id}" aria-describedby="${description}" type="number" min="0" step="0.01"
              data-role="cb-amount" value="${block.coinbase.amount}">`, { block: block.blockNumber })}
          ${ledgerField('ledgerMiner', bIdx, 'Minerador fictício', (id, description) =>
            `<select id="${id}" aria-describedby="${description}" data-role="cb-to"></select>`, { block: block.blockNumber })}
          ${explainedButton('ledgerRemoveReward', (id) => `<button class="lab-button" type="button" data-role="cb-remove"
            aria-describedby="${id}">Remover recompensa</button>`, bIdx, { block: block.blockNumber })}
        </div>` : explainedButton('ledgerAddReward', (id) => `<button class="lab-button" type="button" data-role="cb-add"
          aria-describedby="${id}">Adicionar recompensa</button>`, bIdx, { block: block.blockNumber })}
      </div>
    ` : '';

    const txRows = (block.txs ?? []).map((tx, txIdx) => {
      const instance = `${bIdx}-${txIdx}`;
      const values = { row: txIdx + 1, block: block.blockNumber };
      return `
        <div class="tx-row" data-tx-idx="${txIdx}">
          <div class="tx-row-header">
            <strong>Transação ${values.row}</strong>
            ${explainedButton('ledgerRemove', (description) => `<button class="tx-remove-btn" type="button"
              data-role="tx-remove" aria-label="Remover transação ${values.row} do bloco ${values.block}"
              aria-describedby="${description}">×</button>`, instance, values)}
          </div>
          ${ledgerField('ledgerAmount', instance, 'Valor fictício da transferência (R$)', (id, description) =>
            `<input id="${id}" aria-describedby="${description}" type="number" min="0" step="0.01"
              data-role="tx-amount" value="${tx.amount}">`, values)}
          ${ledgerField('ledgerSender', instance, 'Remetente fictício', (id, description) =>
            `<select id="${id}" aria-describedby="${description}" data-role="tx-from"></select>`, values)}
          ${ledgerField('ledgerRecipient', instance, 'Destinatário fictício', (id, description) =>
            `<select id="${id}" aria-describedby="${description}" data-role="tx-to"></select>`, values)}
        </div>`;
    }).join('');

    return `
      ${coinbaseHtml}
      <div class="rea-field-row">
        <div class="tx-row-header">
          <span class="lab-label" style="margin:0">Transações (${(block.txs ?? []).length})</span>
          ${explainedButton('ledgerAdd', (description) => `<button class="lab-button" type="button" data-role="tx-add"
            aria-describedby="${description}">+ Nova Tx</button>`, bIdx, { block: block.blockNumber })}
        </div>
        <div class="tx-list">${txRows || '<span style="font-size:.77rem;color:var(--muted)">Sem transferências neste bloco.</span>'}</div>
        ${enforceBalances ? `<div class="ledger-warnings" data-role="tx-warnings">${renderWarnings(block, bIdx)}</div>` : ''}
      </div>
    `;
  }

  function renderActivePeerChain(peerEval) {
    track.innerHTML = peerEval.blocks.map((b, bIdx) => `
      <article class="lab-card rea-well rea-block-card ${b.valid ? 'is-valid' : 'is-invalid'}" data-bidx="${bIdx}">
        <div class="rea-block-header">
          <span class="rea-block-title">${peerEval.peerName} · Bloco #${b.blockNumber}</span>
          <span class="rea-badge ${b.valid ? 'is-valid' : 'is-invalid'}" data-role="badge">
            ${b.valid ? 'Válido' : !b.powValid ? 'PoW Quebrada' : 'Saldo Inválido'}
          </span>
        </div>
        <div class="rea-field-row">
          <span class="lab-explain-label">
            <label class="lab-label" for="net-nonce-${bIdx}">Nonce</label>
            ${explainButton('networkNonce', bIdx, { number: b.blockNumber })}
          </span>
          <input class="lab-field lab-mono-field" id="net-nonce-${bIdx}" type="number" min="0" step="1"
            data-role="nonce" value="${b.nonce}" aria-describedby="${explainDescriptionId('networkNonce', bIdx)}">
        </div>
        ${renderBlockPayloadEditor(b, bIdx)}
        <div class="rea-field-row">
          <span class="lab-label">Prévio</span>
          <code class="rea-hash-box" data-role="prev">${b.previousHash}</code>
        </div>
        <div class="rea-field-row">
          <span class="lab-label">Hash</span>
          <code class="rea-hash-box" data-role="hash">${b.hash}</code>
        </div>
        <div class="lab-actions" style="margin-top:auto;padding-top:.35rem">
          ${explainedButton('networkMineOne', (id) => `<button class="lab-button lab-button-primary" type="button"
            data-role="mine-one" aria-describedby="${id}">${icon('bolt')} Minerar #${b.blockNumber}</button>`, bIdx, { number: b.blockNumber })}
        </div>
      </article>
    `).join('');

    bindActiveChainEvents();
  }

  function bindActiveChainEvents() {
    function fillParticipantChoices(select, selected) {
      for (const name of participants) {
        select.add(new Option(name, name, false, name === selected));
      }
    }

    track.querySelectorAll('.rea-block-card').forEach((card) => {
      const bIdx = Number(card.dataset.bidx);
      const targetBlock = () => editablePeers[activePeerIdx].blocks[bIdx];
      const removeItem = (item) => {
        removedLedgerItem = { ...item, bIdx, peerId: editablePeers[activePeerIdx].peerId };
        undoItemBtn.disabled = false;
      };

      card.querySelector('[data-role="nonce"]').addEventListener('input', (e) => {
        targetBlock().nonce = Math.max(0, Number(e.target.value) || 0);
        evaluateNetwork(false);
      });

      const dataField = card.querySelector('[data-role="data"]');
      if (dataField) dataField.value = targetBlock().data ?? '';
      dataField?.addEventListener('input', (e) => {
        targetBlock().data = e.target.value;
        evaluateNetwork(false);
      });

      card.querySelector('[data-role="cb-amount"]')?.addEventListener('input', (e) => {
        targetBlock().coinbase.amount = e.target.value;
        editedCoinbaseInSession = true;
        evaluateNetwork(false);
      });

      const miner = card.querySelector('[data-role="cb-to"]');
      if (miner) fillParticipantChoices(miner, targetBlock().coinbase.to);
      miner?.addEventListener('change', (e) => {
        targetBlock().coinbase.to = e.target.value;
        editedCoinbaseInSession = true;
        evaluateNetwork(false);
      });
      card.querySelector('[data-role="cb-add"]')?.addEventListener('click', () => {
        if (removedLedgerItem?.reward && removedLedgerItem.bIdx === bIdx
            && removedLedgerItem.peerId === editablePeers[activePeerIdx].peerId) {
          removedLedgerItem = undefined;
          undoItemBtn.disabled = true;
        }
        targetBlock().coinbase = { amount: '10.00', to: participants[0] };
        editedCoinbaseInSession = true;
        showLedgerEdit(bIdx, '[data-role="cb-amount"]');
      });
      card.querySelector('[data-role="cb-remove"]')?.addEventListener('click', () => {
        removeItem({ reward: targetBlock().coinbase });
        targetBlock().coinbase = null;
        editedCoinbaseInSession = true;
        showLedgerEdit(bIdx, '[data-role="cb-add"]');
      });

      card.querySelectorAll('.tx-row').forEach((row) => {
        const tx = targetBlock().txs[Number(row.dataset.txIdx)];
        row.querySelector('[data-role="tx-amount"]').addEventListener('input', (e) => {
          tx.amount = e.target.value;
          evaluateNetwork(false);
        });
        const sender = row.querySelector('[data-role="tx-from"]');
        fillParticipantChoices(sender, tx.from);
        sender.addEventListener('change', (e) => {
          tx.from = e.target.value;
          evaluateNetwork(false);
        });
        const recipient = row.querySelector('[data-role="tx-to"]');
        fillParticipantChoices(recipient, tx.to);
        recipient.addEventListener('change', (e) => {
          tx.to = e.target.value;
          evaluateNetwork(false);
        });
        row.querySelector('[data-role="tx-remove"]').addEventListener('click', () => {
          const transactions = targetBlock().txs;
          const index = transactions.indexOf(tx);
          if (index < 0) return;
          removeItem({ tx, index });
          transactions.splice(index, 1);
          showLedgerEdit(bIdx, '[data-role="tx-add"]');
        });
      });

      card.querySelector('[data-role="tx-add"]')?.addEventListener('click', () => {
        const defaultFrom = mode === 'coinbase' ? 'Anders' : 'Alice';
        const defaultTo = mode === 'coinbase' ? 'Sophia' : 'Bob';
        targetBlock().txs.push({ amount: '5.00', from: defaultFrom, to: defaultTo });
        addedTxInSession = true;
        showLedgerEdit(bIdx, '.tx-row:last-child [data-role="tx-amount"]');
      });

      card.querySelector('[data-role="mine-one"]').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        const original = btn.innerHTML;
        const peerIndex = activePeerIdx;
        const cur = ++seq;
        btn.disabled = true;
        btn.textContent = 'Minerando…';
        try {
          const res = await apiFetch('/api/rea/chain/mine', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              blocks: editablePeers[peerIndex].blocks,
              targetIndex: bIdx,
              cascade: false,
              difficulty: 4,
              enforceBalances,
            }),
          });
          if (res.ok) {
            const mined = await res.json();
            if (cur !== seq) return;
            editablePeers[peerIndex].blocks = clonePeers([{ peerId: 'x', peerName: 'x', blocks: mined.blocks }])[0].blocks;
            await evaluateNetwork(true);
          }
        } finally {
          btn.disabled = false;
          btn.innerHTML = original;
        }
      });
    });
  }

  function updateBlocksInPlace(peerEval) {
    const cards = Array.from(track.querySelectorAll('.rea-block-card'));
    if (cards.length !== peerEval.blocks.length || cards.some((card, idx) =>
      card.querySelectorAll('.tx-row').length !== (peerEval.blocks[idx].txs ?? []).length
      || (enforceBalances && Boolean(card.querySelector('.coinbase-row')) !== Boolean(peerEval.blocks[idx].coinbase)))) {
      renderActivePeerChain(peerEval);
      return;
    }
    peerEval.blocks.forEach((b, idx) => {
      const card = cards[idx];
      card.classList.toggle('is-valid', b.valid);
      card.classList.toggle('is-invalid', !b.valid);
      const badgeEl = card.querySelector('[data-role="badge"]');
      badgeEl.className = `rea-badge ${b.valid ? 'is-valid' : 'is-invalid'}`;
      badgeEl.textContent = b.valid ? 'Válido' : !b.powValid ? 'PoW Quebrada' : 'Saldo Inválido';
      const nonceEl = card.querySelector('[data-role="nonce"]');
      if (document.activeElement !== nonceEl) nonceEl.value = b.nonce;
      card.querySelector('[data-role="prev"]').textContent = b.previousHash;
      card.querySelector('[data-role="hash"]').textContent = b.hash;
      const warnings = card.querySelector('[data-role="tx-warnings"]');
      if (warnings) warnings.innerHTML = renderWarnings(b, idx);
    });
  }

  function checkMissions(evalData, fromSync = false) {
    const peers = evalData.peers;
    const anyDiverged = peers.some((p) => !p.matchesConsensus);

    if (anyDiverged) {
      hadDivergence = true;
    }

    if (conceptId === 'distributed') {
      if (anyDiverged && evalData.hasMajority) {
        markMission('dist-tamper-peer');
      }
      const reminedFork = peers.find((p) => p.allValid && !p.matchesConsensus);
      if (reminedFork && evalData.hasMajority) {
        notice.dataset.tone = 'difference';
        notice.textContent = `${reminedFork.peerName} re-minerou todos os seus blocos com "0000", mas seu hash final (${reminedFork.tipHash.slice(0, 10)}…) continua rejeitado pelo consenso majoritário ${evalData.consensusCount}/${evalData.totalPeers}!`;
        markMission('dist-remine-attack');
        return;
      }
      if (fromSync && evalData.consensusCount === evalData.totalPeers) {
        markMission('dist-sync-consensus');
      }
    }

    if (conceptId === 'tokens') {
      if (anyDiverged) {
        markMission('tokens-tamper-tx');
      }
      if (addedTxInSession && peers[activePeerIdx].allValid) {
        markMission('tokens-add-tx');
      }
    }

    if (conceptId === 'coinbase') {
      if (editedCoinbaseInSession) {
        markMission('coinbase-trace');
      }
      const anyOverspend = peers.some((p) => (p.balanceViolations ?? []).length > 0);
      if (anyOverspend) {
        markMission('coinbase-overspend');
      }
      if ((editedCoinbaseInSession || addedTxInSession) && peers[activePeerIdx].allValid && (peers[activePeerIdx].balanceViolations ?? []).length === 0) {
        markMission('coinbase-valid-ledger');
      }
    }

    const activePeer = peers[activePeerIdx];
    if ((activePeer.balanceViolations ?? []).length > 0) {
      notice.dataset.tone = 'error';
      notice.textContent = `Auditoria Coinbase reprovada em ${activePeer.peerName}: há transferência(s) gastando mais do que o saldo acumulado da carteira.`;
    } else if (!activePeer.allValid) {
      notice.dataset.tone = 'error';
      notice.textContent = `${activePeer.peerName} possui blocos com Prova de Trabalho quebrada e divergiu da rede honesta.`;
    } else if (!activePeer.matchesConsensus) {
      notice.dataset.tone = 'difference';
      notice.textContent = `${activePeer.peerName} está válido localmente, porém em fork isolado contra o consenso majoritário da rede.`;
    } else {
      notice.dataset.tone = 'match';
      notice.textContent = `${activePeer.peerName} está íntegro e alinhado ao consenso majoritário (${evalData.consensusCount}/${evalData.totalPeers} nós).`;
    }
  }

  async function evaluateNetwork(fullReRender = false, fromSync = false) {
    const cur = ++seq;
    evaluationPending = true;
    syncBtn.disabled = true;
    const res = await apiFetch('/api/rea/distributed/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peers: editablePeers, difficulty: 4, enforceBalances }),
    });
    if (!res.ok) return;
    const evalData = await res.json();
    if (cur !== seq) return;
    evaluationPending = false;
    lastEvaluation = evalData;
    renderPeerTabsAndSummary(evalData);
    if (fullReRender) {
      renderActivePeerChain(evalData.peers[activePeerIdx]);
    } else {
      updateBlocksInPlace(evalData.peers[activePeerIdx]);
    }
    checkMissions(evalData, fromSync);
  }

  function peerEditorView(index) {
    const peer = lastEvaluation.peers[index];
    const drafts = editablePeers[index].blocks;
    return {
      ...peer,
      blocks: peer.blocks.map((block, idx) => ({
        ...block, nonce: drafts[idx].nonce, data: drafts[idx].data, coinbase: drafts[idx].coinbase, txs: drafts[idx].txs,
      })),
    };
  }

  function showLedgerEdit(blockIndex, focusSelector) {
    renderActivePeerChain(peerEditorView(activePeerIdx));
    track.querySelector(`[data-bidx="${blockIndex}"] ${focusSelector}`)?.focus();
    void evaluateNetwork();
  }

  undoItemBtn?.addEventListener('click', () => {
    if (!removedLedgerItem) return;
    const { peerId, bIdx, reward, tx, index } = removedLedgerItem;
    const peerIndex = editablePeers.findIndex((peer) => peer.peerId === peerId);
    const block = editablePeers[peerIndex].blocks[bIdx];
    if (reward) block.coinbase = reward;
    else block.txs.splice(index, 0, tx);
    removedLedgerItem = undefined;
    undoItemBtn.disabled = true;
    activePeerIdx = peerIndex;
    renderPeerTabsAndSummary(lastEvaluation);
    showLedgerEdit(bIdx, reward ? '[data-role="cb-amount"]' : `[data-tx-idx="${index}"] [data-role="tx-amount"]`);
  });

  minePeerBtn.addEventListener('click', async () => {
    if (!editablePeers.length) return;
    const peerIndex = activePeerIdx;
    const cur = ++seq;
    minePeerBtn.disabled = true;
    const orig = minePeerBtn.innerHTML;
    minePeerBtn.textContent = 'Minerando cadeia do Peer…';
    try {
      const res = await apiFetch('/api/rea/chain/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocks: editablePeers[peerIndex].blocks,
          targetIndex: 0,
          cascade: true,
          difficulty: 4,
          enforceBalances,
        }),
      });
      if (res.ok) {
        const mined = await res.json();
        if (cur !== seq) return;
        editablePeers[peerIndex].blocks = clonePeers([{ peerId: 'x', peerName: 'x', blocks: mined.blocks }])[0].blocks;
        await evaluateNetwork(true, false);
      }
    } finally {
      minePeerBtn.disabled = false;
      minePeerBtn.innerHTML = orig;
    }
  });

  syncBtn.addEventListener('click', async () => {
    if (!lastEvaluation?.hasMajority || lastEvaluation.pending) return;
    const honestIdx = lastEvaluation.peers.findIndex((p) => p.matchesConsensus);
    if (honestIdx < 0) return;
    removedLedgerItem = undefined;
    if (undoItemBtn) undoItemBtn.disabled = true;
    const honestCopy = clonePeers([editablePeers[honestIdx]])[0].blocks;
    editablePeers.forEach((peer, idx) => {
      if (!lastEvaluation.peers[idx].matchesConsensus) {
        peer.blocks = clonePeers([{ peerId: 'x', peerName: 'x', blocks: honestCopy }])[0].blocks;
      }
    });
    if (conceptId === 'tokens') markMission('tokens-peer-audit');
    await evaluateNetwork(true, true);
  });

  function selectPeer(index) {
    if (index === activePeerIdx) return;
    activePeerIdx = index;
    if (conceptId === 'tokens' && hadDivergence) markMission('tokens-peer-audit');
    renderPeerTabsAndSummary(lastEvaluation);
    renderActivePeerChain(peerEditorView(activePeerIdx));
  }

  function showRoster(peers) {
    lastEvaluation = { ...lastEvaluation, peers, pending: true };
    renderPeerTabsAndSummary(lastEvaluation);
    renderActivePeerChain(peerEditorView(activePeerIdx));
    evaluateNetwork();
  }

  addPeerBtn?.addEventListener('click', () => {
    if (editablePeers.length >= 5 || !lastEvaluation) return;
    const suffix = ['a', 'b', 'c', 'd', 'e'].find((letter) =>
      !editablePeers.some((peer) => peer.peerId === `peer-${letter}`));
    const peerId = `peer-${suffix}`;
    const peerName = `Peer ${suffix.toUpperCase()}`;
    const [copy] = clonePeers([editablePeers[activePeerIdx]]);
    editablePeers.push({ ...copy, peerId, peerName });
    const evaluation = lastEvaluation.peers[activePeerIdx];
    removedPeer = undefined;
    showRoster([...lastEvaluation.peers, { ...evaluation, peerId, peerName }]);
  });

  removePeerBtn?.addEventListener('click', () => {
    if (editablePeers.length <= 3) return;
    const index = activePeerIdx;
    const [peer] = editablePeers.splice(index, 1);
    const evaluations = lastEvaluation.peers.slice();
    const [evaluation] = evaluations.splice(index, 1);
    removedPeer = { index, peer, evaluation };
    activePeerIdx = Math.min(index, editablePeers.length - 1);
    showRoster(evaluations);
    undoPeerBtn.focus();
  });

  undoPeerBtn?.addEventListener('click', () => {
    if (!removedPeer || editablePeers.length >= 5) return;
    const { index, peer, evaluation } = removedPeer;
    const evaluations = lastEvaluation.peers.slice();
    evaluations.splice(index, 0, evaluation);
    editablePeers.splice(index, 0, peer);
    removedPeer = undefined;
    activePeerIdx = index;
    showRoster(evaluations);
    removePeerBtn.focus();
  });

  peerTabsContainer.addEventListener('click', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) selectPeer(Number(tab.dataset.peerIdx));
  });

  peerTabsContainer.addEventListener('keydown', (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (!tab) return;
    const count = lastEvaluation.peers.length;
    const destinations = {
      ArrowLeft: (activePeerIdx - 1 + count) % count,
      ArrowRight: (activePeerIdx + 1) % count,
      Home: 0,
      End: count - 1,
    };
    const index = destinations[event.key];
    if (typeof index !== 'number') return;
    event.preventDefault();
    selectPeer(index);
  });

  resetBtn.addEventListener('click', async () => {
    if (!seedPeers.length) return;
    editablePeers = clonePeers(seedPeers);
    removedPeer = undefined;
    removedLedgerItem = undefined;
    if (undoItemBtn) undoItemBtn.disabled = true;
    activePeerIdx = Math.min(activePeerIdx, seedPeers.length - 1);
    showRoster(seedEvaluation.peers);
  });

  const initRes = await apiFetch(defaultEndpoint);
  if (initRes.ok) {
    const evalData = await initRes.json();
    seedEvaluation = evalData;
    lastEvaluation = evalData;
    seedPeers = clonePeers(evalData.peers);
    participants = simulatedParticipants(seedPeers);
    editablePeers = clonePeers(evalData.peers);
    renderPeerTabsAndSummary(evalData);
    renderActivePeerChain(evalData.peers[activePeerIdx]);
    checkMissions(evalData, false);
  }
}

export function renderDistributedReaLab(container, ctx) {
  return renderMultiPeerLab(container, {
    conceptId: 'distributed',
    defaultEndpoint: '/api/rea/distributed/default',
    enforceBalances: false,
    mode: 'distributed',
    attributionSubpath: 'distributed',
    attributionLabel: 'Distributed Blockchain',
  }, ctx);
}

export function renderTokensReaLab(container, ctx) {
  return renderMultiPeerLab(container, {
    conceptId: 'tokens',
    defaultEndpoint: '/api/rea/tokens/default',
    enforceBalances: false,
    mode: 'tokens',
    attributionSubpath: 'tokens',
    attributionLabel: 'Tokens Ledger',
  }, ctx);
}

export function renderCoinbaseReaLab(container, ctx) {
  return renderMultiPeerLab(container, {
    conceptId: 'coinbase',
    defaultEndpoint: '/api/rea/coinbase/default',
    enforceBalances: true,
    mode: 'coinbase',
    attributionSubpath: 'coinbase',
    attributionLabel: 'Coinbase Transactions',
  }, ctx);
}
