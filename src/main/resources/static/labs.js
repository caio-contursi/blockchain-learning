import {
  GENESIS_HASH,
  countHexChanges,
  createChain,
  hashBlock,
  inspectChain,
  serializeBlock,
  sha256,
} from './blockchain.js';

const HASH_EXAMPLE = 'Olá, blockchain!';
const BLOCK_EXAMPLE = { index: 1, data: 'Atividade entregue', previousHash: GENESIS_HASH, nonce: 0 };

function alternateCharacter(text) {
  const characters = Array.from(text);
  if (!characters.length) return '!';
  const last = characters.length - 1;
  characters[last] = characters[last] === '!' ? '.' : '!';
  return characters.join('');
}

function updateTextWithButton(input, button, getText, onUpdate) {
  button.addEventListener('click', () => {
    const text = getText();
    if (input.value !== text) {
      input.value = text;
      onUpdate();
    }
  });
}

function renderHighlightedHash(element, hash, reference) {
  const characters = Array.from(hash, (value, index) => {
    if (value === reference[index]) return value;
    const character = document.createElement('mark');
    character.textContent = value;
    return character;
  });
  element.replaceChildren(...characters);
}

function renderHash(root, onExperiment) {
  root.innerHTML = `
    <section class="lab-cycle lab-card" aria-labelledby="lab-cycle-title">
      <h2 class="lab-cycle-title" id="lab-cycle-title">Ciclo de experimentação</h2>
      <ol class="lab-cycle-steps">
        <li aria-current="step"><span class="lab-step-number" aria-hidden="true">1</span><span class="lab-step-label">Analisar</span></li>
        <li><span class="lab-step-number" aria-hidden="true">2</span><span class="lab-step-label">Copiar</span></li>
        <li><span class="lab-step-number" aria-hidden="true">3</span><span class="lab-step-label">Conferir</span></li>
        <li><span class="lab-step-number" aria-hidden="true">4</span><span class="lab-step-label">Voltar ao início</span></li>
      </ol>
      <p class="lab-hint lab-cycle-guidance"></p>
    </section>
    <div class="lab-card lab-editor">
      <label class="lab-label" for="lab-hash-text">Texto de entrada</label>
      <textarea class="lab-field" id="lab-hash-text" rows="2" maxlength="500" spellcheck="false"></textarea>
      <div class="lab-actions">
        <button class="lab-button" type="button" data-action="change">Alterar um caractere</button>
        <button class="lab-button lab-button-quiet" type="button" data-action="reuse" disabled>Usar texto copiado</button>
      </div>
    </div>
    <div class="lab-hash-grid">
      <div class="lab-card lab-result lab-result-current">
        <h3 class="lab-label">SHA-256 atual</h3>
        <code class="lab-code" id="lab-hash-current">Calculando…</code>
        <div class="lab-actions">
          <button class="lab-button" type="button" data-action="copy" disabled>Copiar hash</button>
        </div>
        <p class="lab-copy-status" role="status"></p>
      </div>
      <div class="lab-card lab-result">
        <h3 class="lab-label">Hash copiado</h3>
        <p class="lab-hash-placeholder">Copie o SHA-256 atual para guardar uma referência.</p>
        <code class="lab-code" id="lab-hash-reference"></code>
        <p class="lab-hint lab-reference-text" hidden>Texto da referência<span></span></p>
      </div>
    </div>
    <div class="lab-cycle-actions">
      <button class="lab-button" type="button" data-action="verify" disabled>Conferir hashes</button>
      <button class="lab-button lab-button-quiet" type="button" data-action="restart" disabled>Voltar ao início</button>
    </div>
    <p class="lab-notice" role="status" id="lab-hash-summary"></p>
    <aside class="lab-source" aria-label="Fonte do recurso educacional aberto">
      <p><strong>Recurso educacional aberto (REA).</strong> Atividade adaptada da demonstração de SHA-256 de Anders Brownworth.</p>
      <p class="lab-source-links">
        <a href="https://andersbrownworth.com/blockchain/hash" target="_blank" rel="noopener noreferrer">Abrir demonstração original</a>
        <a href="https://github.com/anders94/blockchain-demo/blob/master/LICENSE" target="_blank" rel="noopener noreferrer">Licença MIT da fonte</a>
      </p>
    </aside>
  `;

  const input = root.querySelector('#lab-hash-text');
  const compare = root.querySelector('#lab-hash-current');
  const referenceOutput = root.querySelector('#lab-hash-reference');
  const referenceCaption = root.querySelector('.lab-reference-text');
  const referenceText = referenceCaption.querySelector('span');
  const placeholder = root.querySelector('.lab-hash-placeholder');
  const copyStatus = root.querySelector('.lab-copy-status');
  const summary = root.querySelector('#lab-hash-summary');
  const guidance = root.querySelector('.lab-cycle-guidance');
  const steps = Array.from(root.querySelectorAll('.lab-cycle-steps li'));
  const change = root.querySelector('[data-action="change"]');
  const copy = root.querySelector('[data-action="copy"]');
  const reuse = root.querySelector('[data-action="reuse"]');
  const verify = root.querySelector('[data-action="verify"]');
  const restart = root.querySelector('[data-action="restart"]');

  const guidanceByStep = [
    'Observe o SHA-256 do exemplo ou digite outro texto e veja o resultado mudar.',
    'Copie o SHA-256 atual para guardar o resultado desta entrada.',
    'Altere um caractere e confira o novo SHA-256 com a referência.',
    'Volte ao início para testar outro texto ou altere a entrada para comparar novamente.',
  ];

  let updateId = 0;
  let current = null;
  let reference = null;
  let verified = false;

  input.value = HASH_EXAMPLE;

  function updateControls() {
    const step = verified ? 3 : reference ? 2 : input.value === HASH_EXAMPLE ? 0 : 1;
    steps.forEach((item, index) => {
      if (index === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.classList.toggle('is-done', index < step);
    });
    guidance.textContent = guidanceByStep[step];
    change.disabled = input.value.length === 0;
    copy.disabled = !current;
    reuse.disabled = !reference || input.value === reference.text;
    verify.disabled = !current || !reference;
    restart.disabled = !reference && input.value === HASH_EXAMPLE;
    referenceCaption.hidden = !reference;
    placeholder.hidden = Boolean(reference);
    referenceOutput.textContent = reference?.hash ?? '';
    referenceText.textContent = reference ? (reference.text || '(vazio)') : '';
  }

  function clearComparison() {
    verified = false;
    summary.textContent = '';
    delete summary.dataset.tone;
  }

  async function update() {
    const currentId = ++updateId;
    const text = input.value;
    current = null;
    clearComparison();
    compare.textContent = 'Calculando…';
    updateControls();
    try {
      const hash = await sha256(text);
      if (currentId !== updateId) return;
      current = { text, hash };
      compare.textContent = hash;
      updateControls();
    } catch {
      if (currentId !== updateId) return;
      compare.textContent = 'Cálculo indisponível.';
      summary.dataset.tone = 'error';
      summary.textContent = 'Erro ao calcular SHA-256.';
    }
  }

  input.addEventListener('input', update);
  updateTextWithButton(input, change, () => alternateCharacter(input.value), update);
  updateTextWithButton(input, reuse, () => reference.text, update);

  copy.addEventListener('click', async () => {
    if (!current) return;
    const saved = { ...current };
    reference = saved;
    clearComparison();
    compare.textContent = current.hash;
    copyStatus.textContent = 'Hash guardado como referência.';
    updateControls();
    try {
      await window.navigator.clipboard.writeText(saved.hash);
      if (reference === saved) copyStatus.textContent = 'Hash guardado e copiado para a área de transferência.';
    } catch {
      if (reference === saved) copyStatus.textContent = 'Referência guardada. Se precisar, selecione o hash copiado para copiar manualmente.';
    }
  });

  verify.addEventListener('click', () => {
    if (!current || !reference) return;
    const changed = countHexChanges(reference.hash, current.hash);
    renderHighlightedHash(compare, current.hash, reference.hash);
    summary.dataset.tone = changed ? 'difference' : 'match';
    summary.textContent = changed
      ? `${changed} das 64 posições mudaram. Os dois hashes continuam com 64 caracteres.`
      : 'Os hashes coincidem. Experimente alterar um caractere e conferir de novo.';
    verified = true;
    updateControls();
    if (changed) onExperiment();
  });

  restart.addEventListener('click', () => {
    input.value = HASH_EXAMPLE;
    reference = null;
    copyStatus.textContent = '';
    update();
    input.focus();
  });

  update();
}

function renderBlock(root, onExperiment) {
  root.innerHTML = `
    <div class="lab-card lab-editor">
      <div class="lab-block-fields">
        <div>
          <label class="lab-label" for="lab-block-index">Índice</label>
          <input class="lab-field" id="lab-block-index" type="number" min="0" max="9007199254740991" step="1" required>
        </div>
        <div>
          <label class="lab-label" for="lab-block-nonce">Nonce</label>
          <input class="lab-field" id="lab-block-nonce" type="number" min="0" max="9007199254740991" step="1" required>
        </div>
        <div class="lab-wide-field">
          <label class="lab-label" for="lab-block-data">Dados</label>
          <input class="lab-field" id="lab-block-data" type="text" maxlength="500" spellcheck="false">
        </div>
        <div class="lab-wide-field">
          <label class="lab-label" for="lab-block-previous">Hash anterior</label>
          <input class="lab-field lab-mono-field" id="lab-block-previous" type="text" minlength="64" maxlength="64" pattern="[a-fA-F0-9]{64}" aria-describedby="lab-block-previous-hint" spellcheck="false" required>
          <p class="lab-hint" id="lab-block-previous-hint">Use 64 caracteres hexadecimais de 0 a 9 ou de A a F.</p>
        </div>
      </div>
      <div class="lab-actions">
        <button class="lab-button" type="button" data-action="nonce">Somar 1 ao nonce</button>
        <button class="lab-button lab-button-quiet" type="button" data-action="restore">Restaurar bloco</button>
      </div>
    </div>
    <div class="lab-card lab-result lab-result-current">
      <h3 class="lab-label">Hash do bloco</h3>
      <code class="lab-code" id="lab-block-hash">Calculando…</code>
      <details class="lab-details">
        <summary>Ver representação serializada</summary>
        <code class="lab-code" id="lab-block-serialized"></code>
        <p class="lab-hint">A aplicação converte os quatro campos em JSON com uma ordem fixa antes do cálculo.</p>
      </details>
    </div>
    <p class="lab-notice" role="status" id="lab-block-summary"></p>
  `;

  const fields = {
    index: root.querySelector('#lab-block-index'),
    data: root.querySelector('#lab-block-data'),
    previousHash: root.querySelector('#lab-block-previous'),
    nonce: root.querySelector('#lab-block-nonce'),
  };
  const hashOutput = root.querySelector('#lab-block-hash');
  const serializedOutput = root.querySelector('#lab-block-serialized');
  const summary = root.querySelector('#lab-block-summary');
  const addNonce = root.querySelector('[data-action="nonce"]');
  const restore = root.querySelector('[data-action="restore"]');
  const initialHash = hashBlock(BLOCK_EXAMPLE);
  let updateId = 0;

  function setExample() {
    for (const [key, field] of Object.entries(fields)) field.value = BLOCK_EXAMPLE[key];
  }

  function readBlock() {
    return {
      index: fields.index.valueAsNumber,
      data: fields.data.value,
      previousHash: fields.previousHash.value,
      nonce: fields.nonce.valueAsNumber,
    };
  }

  async function update(markExperiment = false) {
    const currentId = ++updateId;
    const block = readBlock();
    const invalid = Object.values(fields).filter((field) => !field.validity.valid);
    for (const field of Object.values(fields)) {
      field.setAttribute('aria-invalid', String(invalid.includes(field)));
    }
    addNonce.disabled = invalid.includes(fields.nonce) || block.nonce === Number.MAX_SAFE_INTEGER;
    restore.disabled = Object.keys(fields).every((key) => block[key] === BLOCK_EXAMPLE[key]);

    if (invalid.length) {
      hashOutput.textContent = 'Aguardando campos válidos';
      serializedOutput.textContent = 'Aguardando campos válidos';
      summary.textContent = 'Confira os campos sinalizados. Índice e nonce devem ser inteiros a partir de zero.';
      return;
    }

    serializedOutput.textContent = serializeBlock(block);
    try {
      const [hash, reference] = await Promise.all([hashBlock(block), initialHash]);
      if (currentId !== updateId) return;
      renderHighlightedHash(hashOutput, hash, reference);
      summary.textContent = hash === reference
        ? 'O nonce é um número didático que participa do cálculo. Experimente somar 1.'
        : 'O conteúdo serializado mudou e gerou outro hash.';
      if (markExperiment && hash !== reference) onExperiment();
    } catch {
      if (currentId !== updateId) return;
      hashOutput.textContent = 'Cálculo indisponível';
      summary.textContent = 'Erro ao calcular SHA-256.';
    }
  }

  setExample();
  for (const field of Object.values(fields)) field.addEventListener('input', () => update(true));
  addNonce.addEventListener('click', () => {
    fields.nonce.stepUp();
    update(true);
  });
  restore.addEventListener('click', () => {
    setExample();
    update();
  });
  update();
}

function getChainStatus(block) {
  if (!block.matchesPrevious) return ['Vínculo quebrado', 'error'];
  if (!block.isValid) return ['Cadeia anterior inválida', 'warning'];
  if (block.index === 1) return ['Bloco inicial', 'valid'];
  return ['Vínculo válido', 'valid'];
}

function renderChainCard(card, block, reference) {
  const [status, tone] = getChainStatus(block);
  const badge = card.querySelector('.lab-state');
  const changed = block.hash !== reference.hash;
  card.dataset.tone = tone;
  badge.dataset.tone = tone;
  badge.textContent = status;
  card.querySelector('.lab-chain-data').textContent = block.data || '(dados vazios)';
  card.querySelector('.lab-chain-previous').textContent = block.previousHash;
  renderHighlightedHash(card.querySelector('.lab-chain-hash'), block.hash, reference.hash);
  card.querySelector('.lab-chain-hash-label').textContent = changed ? 'Hash atual (alterado)' : 'Hash atual';
  for (const element of card.querySelectorAll('.lab-chain-explanation')) {
    element.hidden = block.matchesPrevious;
  }
  card.querySelector('.lab-chain-expected').textContent = block.expectedPreviousHash;
}

function chainSummary(results, original) {
  const broken = results.find((block) => !block.matchesPrevious);
  if (broken) {
    const next = results.some((block) => block.index > broken.index);
    const ending = next ? ' A inconsistência afeta a cadeia a partir desse ponto.' : '';
    return `O vínculo que chega ao bloco ${broken.index} quebrou. O hash registrado e o hash calculado são diferentes.${ending}`;
  }
  const last = results.at(-1);
  if (last.hash !== original.at(-1).hash) {
    return `O hash do bloco ${last.index} mudou. Os vínculos continuam válidos porque este bloco ainda não tem sucessor.`;
  }
  return 'Cada bloco seguinte aponta para o hash do bloco imediatamente anterior.';
}

async function renderChain(root, onExperiment) {
  root.innerHTML = `
    <div class="lab-card lab-editor">
      <div class="lab-chain-fields">
        <div>
          <label class="lab-label" for="lab-chain-block">Bloco a editar</label>
          <select class="lab-field" id="lab-chain-block" disabled>
            <option value="0">Bloco 1</option>
            <option value="1">Bloco 2</option>
            <option value="2">Bloco 3</option>
          </select>
        </div>
        <div>
          <label class="lab-label" for="lab-chain-data">Dados do bloco</label>
          <input class="lab-field" id="lab-chain-data" maxlength="500" spellcheck="false" disabled>
        </div>
      </div>
      <div class="lab-actions">
        <button class="lab-button" type="button" data-action="tamper" disabled>Adulterar dados</button>
        <button class="lab-button lab-button-quiet" type="button" data-action="restore" disabled>Restaurar cadeia</button>
      </div>
    </div>
    <p class="lab-notice" role="status" id="lab-chain-summary">Calculando a cadeia…</p>
    <div class="lab-chain-grid" aria-label="Blocos da cadeia"></div>
  `;

  const selector = root.querySelector('#lab-chain-block');
  const field = root.querySelector('#lab-chain-data');
  const tamper = root.querySelector('[data-action="tamper"]');
  const restore = root.querySelector('[data-action="restore"]');
  const summary = root.querySelector('#lab-chain-summary');
  const grid = root.querySelector('.lab-chain-grid');

  let blocks;
  let original;
  let originalInspection;
  try {
    original = await createChain();
    blocks = original.map((block) => ({ ...block }));
    originalInspection = await inspectChain(original);
  } catch {
    summary.textContent = 'Erro ao calcular os hashes da cadeia.';
    return;
  }

  grid.innerHTML = blocks.map(({ index }) => `
    <article class="lab-card lab-chain-node">
      <div class="lab-node-heading">
        <h3 class="lab-label">Bloco ${index}</h3>
        <span class="lab-state"></span>
      </div>
      <p class="lab-chain-data"></p>
      <dl>
        <dt class="lab-chain-hash-label">Hash atual</dt>
        <dd><code class="lab-code lab-chain-hash"></code></dd>
        <dt>Hash anterior registrado</dt>
        <dd><code class="lab-code lab-chain-previous"></code></dd>
        <dt class="lab-chain-explanation" hidden>Hash anterior esperado</dt>
        <dd class="lab-chain-explanation" hidden><code class="lab-code lab-chain-expected"></code></dd>
      </dl>
    </article>
  `).join('');

  const cards = Array.from(grid.children);
  let updateId = 0;

  async function update() {
    const currentId = ++updateId;
    restore.disabled = blocks.every((block, index) => block.data === original[index].data);
    try {
      const results = await inspectChain(blocks);
      if (currentId !== updateId) return;
      cards.forEach((card, index) => renderChainCard(card, results[index], originalInspection[index]));
      summary.textContent = chainSummary(results, originalInspection);
      summary.dataset.tone = results.some((block) => !block.matchesPrevious) ? 'error' : 'default';
    } catch {
      if (currentId !== updateId) return;
      summary.textContent = 'Erro ao recalcular os hashes da cadeia.';
    }
  }

  function syncSelectedBlock() {
    field.value = blocks[Number(selector.value)].data;
  }

  function updateFromInteraction() {
    const selected = Number(selector.value);
    if (field.value === blocks[selected].data) return;
    blocks[selected] = { ...blocks[selected], data: field.value };
    onExperiment();
    update();
  }

  selector.disabled = false;
  field.disabled = false;
  tamper.disabled = false;
  selector.addEventListener('change', syncSelectedBlock);
  field.addEventListener('input', updateFromInteraction);
  updateTextWithButton(field, tamper, () => alternateCharacter(field.value), updateFromInteraction);
  restore.addEventListener('click', () => {
    blocks = original.map((block) => ({ ...block }));
    syncSelectedBlock();
    update();
  });

  syncSelectedBlock();
  update();
}

const labs = { hash: renderHash, block: renderBlock, chain: renderChain };

export function renderLab(concept, container, { onExperiment = () => {} } = {}) {
  const root = document.createElement('div');
  root.className = 'lab-layout';
  container.replaceChildren(root);
  labs[concept](root, onExperiment);
}
