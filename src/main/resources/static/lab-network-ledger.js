import { icon } from './icons.js';
import { apiFetch } from './auth.js';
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
          <h2 class="lab-label" style="margin:0">${icon('shield')} Consenso Distribuído da Rede (Peers A, B e C)</h2>
          <span class="rea-badge is-valid" id="net-consensus-badge">Auditando nós…</span>
        </div>
        <div class="peer-comparison-grid" id="net-peer-cards"></div>
      </section>

      ${enforceBalances ? `
        <section class="lab-card" aria-label="Auditoria de saldos simulados">
          <div class="rea-toolbar-group" style="justify-content:space-between">
            <h2 class="lab-label" style="margin:0">${icon('coinbase')} Saldos simulados do nó selecionado</h2>
            <span class="rea-badge" id="net-solvency-badge">Calculando saldos…</span>
          </div>
          <div class="balances-grid" id="net-balances-grid"></div>
        </section>
      ` : ''}

      <div class="rea-toolbar">
        <div class="peer-tabs" id="net-peer-tabs" role="tablist" aria-label="Selecionar nó para edição"></div>
        <div class="rea-toolbar-group">
          <button class="lab-button lab-button-primary" type="button" id="net-mine-peer">${icon('bolt')} Minerar cadeia deste Peer</button>
          <button class="lab-button" type="button" id="net-sync-consensus">${icon('shield')} Sincronizar pelo Consenso</button>
          <button class="lab-button lab-button-quiet" type="button" id="net-reset-all">${icon('reset')} Restaurar rede</button>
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
  const track = container.querySelector('#net-chain-track');
  const notice = container.querySelector('#net-notice');
  const minePeerBtn = container.querySelector('#net-mine-peer');
  const syncBtn = container.querySelector('#net-sync-consensus');
  const resetBtn = container.querySelector('#net-reset-all');
  const balancesGrid = container.querySelector('#net-balances-grid');
  const solvencyBadge = container.querySelector('#net-solvency-badge');

  let seedPeers = [];
  let editablePeers = [];
  let lastEvaluation = null;
  let activePeerIdx = 0;
  let hadDivergence = false;
  let addedTxInSession = false;
  let editedCoinbaseInSession = false;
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
    consensusBadge.className = `rea-badge ${evalData.hasMajority && evalData.consensusCount === evalData.totalPeers ? 'is-valid' : evalData.hasMajority ? 'is-warn' : 'is-invalid'}`;
    consensusBadge.textContent = evalData.hasMajority
      ? `Consenso majoritário: ${evalData.consensusCount}/${evalData.totalPeers} nós (${evalData.consensusHash.slice(0, 10)}…)`
      : 'Sem consenso válido na rede!';

    peerSummaryContainer.innerHTML = evalData.peers.map((p, idx) => `
      <div class="peer-summary-card ${p.matchesConsensus ? 'in-consensus' : 'out-consensus'}">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.35rem">
          <strong>${p.peerName}</strong>
          <span class="rea-badge ${p.matchesConsensus ? 'is-valid' : 'is-invalid'}">
            ${p.matchesConsensus ? 'Em consenso' : p.allValid ? 'Fork isolado' : 'Inválido'}
          </span>
        </div>
        <div style="font-size:.77rem;color:var(--muted)">Topo (#${p.blocks.length}): <code class="lab-mono-field">${p.tipHash.slice(0, 16)}…</code></div>
        ${idx === activePeerIdx ? '<div style="font-size:.74rem;font-weight:700;color:var(--accent-ink);margin-top:.25rem">● Inspecionando abaixo</div>' : ''}
      </div>
    `).join('');

    peerTabsContainer.innerHTML = evalData.peers.map((p, idx) => `
      <button class="peer-tab ${idx === activePeerIdx ? 'is-active' : ''}" type="button" role="tab"
          id="net-peer-tab-${idx}" data-peer-idx="${idx}" aria-controls="net-chain-track"
          aria-selected="${idx === activePeerIdx}" tabindex="${idx === activePeerIdx ? 0 : -1}">
        ${p.peerName} ${p.matchesConsensus ? icon('check') : icon('warning')}
      </button>
    `).join('');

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

      balancesGrid.innerHTML = entries.map(([wallet, amount]) => {
        const neg = Number(amount) < 0;
        return `<span class="balance-chip ${neg ? 'is-negative' : ''}">${wallet}: <strong>R$ ${amount}</strong></span>`;
      }).join('');
    }
  }

  function renderBlockPayloadEditor(block, bIdx) {
    if (mode === 'distributed') {
      return `
        <div class="rea-field-row">
          <label class="lab-label">Dados</label>
          <label class="lab-label" for="net-data-${bIdx}">Dados do bloco</label>
          <textarea class="lab-field" id="net-data-${bIdx}" rows="2" maxlength="400" data-role="data" placeholder="Dados em ${editablePeers[activePeerIdx].peerName}…" spellcheck="false"></textarea>
        </div>
      `;
    }

    const coinbaseHtml = mode === 'coinbase' && block.coinbase ? `
      <div class="rea-field-row">
        <span class="lab-label">Coinbase (Emissão do Bloco)</span>
        <div class="coinbase-row">
          <input type="number" min="0" step="0.01" data-role="cb-amount" value="${block.coinbase.amount}" aria-label="Valor fictício da recompensa">
          <span class="tx-arrow">R$ →</span>
          <select data-role="cb-to" aria-label="Minerador fictício"></select>
        </div>
      </div>
    ` : '';

    const txRows = (block.txs ?? []).map((tx, txIdx) => `
      <div class="tx-row" data-tx-idx="${txIdx}">
        <input type="number" min="0" step="0.01" data-role="tx-amount" value="${tx.amount}" aria-label="Valor fictício da transferência">
        <select data-role="tx-from" aria-label="Remetente fictício"></select>
        <span class="tx-arrow">→</span>
        <select data-role="tx-to" aria-label="Destinatário fictício"></select>
        <button class="tx-remove-btn" type="button" data-role="tx-remove" title="Remover transação">×</button>
      </div>
    `).join('');

    const violationsHtml = (block.violations ?? []).map((v) => `
      <div style="font-size:.75rem;color:#971f33;font-weight:700;background:#ffe5ea;padding:.3rem .45rem;border-radius:.35rem">
        Saldo insuficiente: ${v.from} tentou enviar R$ ${v.attemptedAmount} tendo apenas R$ ${v.availableBefore}
      </div>
    `).join('');

    return `
      ${coinbaseHtml}
      <div class="rea-field-row">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="lab-label" style="margin:0">Transações (${(block.txs ?? []).length})</span>
          <button class="text-button" type="button" data-role="tx-add" style="padding:2px 4px;font-size:.76rem">+ Nova Tx</button>
        </div>
        <div class="tx-list">${txRows || '<span style="font-size:.77rem;color:var(--muted)">Sem transferências neste bloco.</span>'}</div>
        ${violationsHtml}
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
          <label class="lab-label" for="net-nonce-${bIdx}">Nonce</label>
          <input class="lab-field lab-mono-field" id="net-nonce-${bIdx}" type="number" min="0" step="1" data-role="nonce" value="${b.nonce}">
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
          <button class="lab-button lab-button-primary" type="button" data-role="mine-one" style="width:100%;justify-content:center">${icon('bolt')} Minerar #${b.blockNumber}</button>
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

      card.querySelectorAll('.tx-row').forEach((row) => {
        const txIdx = Number(row.dataset.txIdx);
        row.querySelector('[data-role="tx-amount"]').addEventListener('input', (e) => {
          targetBlock().txs[txIdx].amount = e.target.value;
          evaluateNetwork(false);
        });
        const sender = row.querySelector('[data-role="tx-from"]');
        fillParticipantChoices(sender, targetBlock().txs[txIdx].from);
        sender.addEventListener('change', (e) => {
          targetBlock().txs[txIdx].from = e.target.value;
          evaluateNetwork(false);
        });
        const recipient = row.querySelector('[data-role="tx-to"]');
        fillParticipantChoices(recipient, targetBlock().txs[txIdx].to);
        recipient.addEventListener('change', (e) => {
          targetBlock().txs[txIdx].to = e.target.value;
          evaluateNetwork(false);
        });
        row.querySelector('[data-role="tx-remove"]').addEventListener('click', () => {
          targetBlock().txs.splice(txIdx, 1);
          evaluateNetwork(true);
        });
      });

      card.querySelector('[data-role="tx-add"]')?.addEventListener('click', () => {
        const defaultFrom = mode === 'coinbase' ? 'Anders' : 'Alice';
        const defaultTo = mode === 'coinbase' ? 'Sophia' : 'Bob';
        targetBlock().txs.push({ amount: '5.00', from: defaultFrom, to: defaultTo });
        addedTxInSession = true;
        evaluateNetwork(true);
      });

      card.querySelector('[data-role="mine-one"]').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        btn.textContent = 'Minerando…';
        try {
          const res = await apiFetch('/api/rea/chain/mine', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              blocks: editablePeers[activePeerIdx].blocks,
              targetIndex: bIdx,
              cascade: false,
              difficulty: 4,
              enforceBalances,
            }),
          });
          if (res.ok) {
            const mined = await res.json();
            editablePeers[activePeerIdx].blocks = clonePeers([{ peerId: 'x', peerName: 'x', blocks: mined.blocks }])[0].blocks;
            await evaluateNetwork(true);
          }
        } finally {
          btn.disabled = false;
        }
      });
    });
  }

  function updateBlocksInPlace(peerEval) {
    const cards = Array.from(track.querySelectorAll('.rea-block-card'));
    if (cards.length !== peerEval.blocks.length) {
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
        notice.textContent = `${reminedFork.peerName} re-minerou todos os seus blocos com "0000", mas seu hash final (${reminedFork.tipHash.slice(0, 10)}…) continua rejeitado pelo consenso majoritário 2/3!`;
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
    const res = await apiFetch('/api/rea/distributed/evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ peers: editablePeers, difficulty: 4, enforceBalances }),
    });
    if (!res.ok || cur !== seq) return;
    const evalData = await res.json();
    lastEvaluation = evalData;
    renderPeerTabsAndSummary(evalData);
    if (fullReRender || mode === 'coinbase') {
      renderActivePeerChain(evalData.peers[activePeerIdx]);
    } else {
      updateBlocksInPlace(evalData.peers[activePeerIdx]);
    }
    checkMissions(evalData, fromSync);
  }

  minePeerBtn.addEventListener('click', async () => {
    minePeerBtn.disabled = true;
    const orig = minePeerBtn.innerHTML;
    minePeerBtn.textContent = 'Minerando cadeia do Peer…';
    try {
      const res = await apiFetch('/api/rea/chain/mine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blocks: editablePeers[activePeerIdx].blocks,
          targetIndex: 0,
          cascade: true,
          difficulty: 4,
          enforceBalances,
        }),
      });
      if (res.ok) {
        const mined = await res.json();
        editablePeers[activePeerIdx].blocks = clonePeers([{ peerId: 'x', peerName: 'x', blocks: mined.blocks }])[0].blocks;
        await evaluateNetwork(true, false);
      }
    } finally {
      minePeerBtn.disabled = false;
      minePeerBtn.innerHTML = orig;
    }
  });

  syncBtn.addEventListener('click', async () => {
    if (!lastEvaluation || !lastEvaluation.hasMajority) return;
    const honestIdx = lastEvaluation.peers.findIndex((p) => p.matchesConsensus);
    if (honestIdx < 0) return;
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
    activePeerIdx = index;
    if (conceptId === 'tokens' && hadDivergence) markMission('tokens-peer-audit');
    renderPeerTabsAndSummary(lastEvaluation);
    renderActivePeerChain(lastEvaluation.peers[activePeerIdx]);
  }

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
    editablePeers = clonePeers(seedPeers);
    await evaluateNetwork(true, false);
  });

  const initRes = await apiFetch(defaultEndpoint);
  if (initRes.ok) {
    const evalData = await initRes.json();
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
