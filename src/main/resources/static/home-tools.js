const ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const INITIAL_STATE = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const rotateRight = (value, bits) => (value >>> bits) | (value << (32 - bits));

export function sha256Hex(value) {
  const source = new TextEncoder().encode(String(value));
  const paddedLength = Math.ceil((source.length + 9) / 64) * 64;
  const bytes = new Uint8Array(paddedLength);
  bytes.set(source);
  bytes[source.length] = 0x80;
  const bitLength = BigInt(source.length) * 8n;
  const view = new DataView(bytes.buffer);
  view.setUint32(paddedLength - 8, Number((bitLength >> 32n) & 0xffffffffn));
  view.setUint32(paddedLength - 4, Number(bitLength & 0xffffffffn));

  const state = [...INITIAL_STATE];
  const words = new Uint32Array(64);
  for (let offset = 0; offset < bytes.length; offset += 64) {
    for (let index = 0; index < 16; index++) words[index] = view.getUint32(offset + index * 4);
    for (let index = 16; index < 64; index++) {
      const x = words[index - 15];
      const y = words[index - 2];
      const sigma0 = rotateRight(x, 7) ^ rotateRight(x, 18) ^ (x >>> 3);
      const sigma1 = rotateRight(y, 17) ^ rotateRight(y, 19) ^ (y >>> 10);
      words[index] = (words[index - 16] + sigma0 + words[index - 7] + sigma1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = state;
    for (let index = 0; index < 64; index++) {
      const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + ROUND_CONSTANTS[index] + words[index]) >>> 0;
      const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    state[0] = (state[0] + a) >>> 0;
    state[1] = (state[1] + b) >>> 0;
    state[2] = (state[2] + c) >>> 0;
    state[3] = (state[3] + d) >>> 0;
    state[4] = (state[4] + e) >>> 0;
    state[5] = (state[5] + f) >>> 0;
    state[6] = (state[6] + g) >>> 0;
    state[7] = (state[7] + h) >>> 0;
  }
  return state.map((word) => word.toString(16).padStart(8, '0')).join('');
}

export function countHexChanges(first, second) {
  if (first.length !== second.length) return Math.max(first.length, second.length);
  return Array.from(first).reduce((count, character, index) => count + Number(character !== second[index]), 0);
}

export function meetsDifficulty(hash, difficulty) {
  return Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 4
    && hash.startsWith('0'.repeat(difficulty));
}

export function mineBlock(data, difficulty, { startNonce = 0, maxAttempts = 100_000 } = {}) {
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 4) throw new RangeError('difficulty must be 1–4');
  if (!Number.isInteger(startNonce) || startNonce < 0 || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('nonce and attempt count must be non-negative integers');
  }
  for (let offset = 0; offset < maxAttempts; offset++) {
    const nonce = startNonce + offset;
    const hash = sha256Hex(`1|${data}|${nonce}|0`);
    if (meetsDifficulty(hash, difficulty)) return { nonce, hash, attempts: nonce + 1 };
  }
  return null;
}

export function chainValidity(currentData, originalData = currentData) {
  if (currentData.length !== originalData.length) throw new RangeError('chains must have the same number of blocks');
  const referenceHashes = [];
  let referencePrevious = '0';
  for (let index = 0; index < originalData.length; index++) {
    referencePrevious = sha256Hex(`${index + 1}|${originalData[index]}|${referencePrevious}`);
    referenceHashes.push(referencePrevious);
  }
  const valid = [];
  let currentPrevious = '0';
  for (let index = 0; index < currentData.length; index++) {
    currentPrevious = sha256Hex(`${index + 1}|${currentData[index]}|${currentPrevious}`);
    valid.push(currentPrevious === referenceHashes[index]);
  }
  return valid;
}

function initializeHashTool(root) {
  const input = root.querySelector('[data-tool-hash-input]');
  const output = root.querySelector('[data-tool-hash-output]');
  const status = root.querySelector('[data-tool-hash-status]');
  let previousHash = '';
  let revision = 0;
  const update = () => {
    const request = ++revision;
    const digest = sha256Hex(input.value);
    if (request !== revision || !output.isConnected) return;
    output.replaceChildren(...Array.from(digest, (character, index) => {
      if (previousHash && previousHash[index] !== character) {
        const mark = document.createElement('mark');
        mark.textContent = character;
        return mark;
      }
      return document.createTextNode(character);
    }));
    status.textContent = previousHash
      ? root.dataset.copyCount.replace('{count}', countHexChanges(previousHash, digest))
      : root.dataset.copyReady;
    previousHash = digest;
  };
  input.addEventListener('input', update);
  update();
}

function initializeMiningTool(root) {
  const data = root.querySelector('[data-tool-mine-data]');
  const difficulty = root.querySelector('[data-tool-mine-difficulty]');
  const button = root.querySelector('[data-tool-mine]');
  const output = root.querySelector('[data-tool-mine-output]');
  const status = root.querySelector('[data-tool-mine-status]');
  let runId = 0;
  button.addEventListener('click', () => {
    const currentRun = ++runId;
    const selectedDifficulty = Number(difficulty.value);
    const input = data.value;
    let startNonce = 0;
    let done = false;
    button.disabled = true;
    status.textContent = root.dataset.copySearching;
    output.textContent = '';
    const findNextChunk = () => {
      if (currentRun !== runId || !root.isConnected) return;
      const result = mineBlock(input, selectedDifficulty, { startNonce, maxAttempts: 2048 });
      if (result) {
        done = true;
        output.textContent = root.dataset.copyResult
          .replace('{nonce}', result.nonce)
          .replace('{attempts}', result.attempts)
          .replace('{hash}', result.hash);
        status.textContent = root.dataset.copyMined;
        button.disabled = false;
        return;
      }
      startNonce += 2048;
      if (startNonce >= 1_000_000) {
        status.textContent = root.dataset.copyNoResult;
        button.disabled = false;
        return;
      }
      if (!done) window.setTimeout(findNextChunk, 0);
    };
    findNextChunk();
  });
}

function initializeChainTool(root) {
  const inputs = [...root.querySelectorAll('[data-tool-chain-input]')];
  const blocks = [...root.querySelectorAll('[data-tool-chain-item]')];
  const status = root.querySelector('[data-tool-chain-status]');
  const originalData = inputs.map((input) => input.value);
  const update = () => {
    const valid = chainValidity(inputs.map((input) => input.value), originalData);
    blocks.forEach((block, index) => {
      block.dataset.valid = String(valid[index]);
      block.querySelector('[data-tool-chain-valid]').textContent = valid[index]
        ? root.dataset.copyValid : root.dataset.copyTampered;
    });
    status.textContent = valid.every(Boolean) ? root.dataset.copyChainValid : root.dataset.copyChainTampered;
  };
  inputs.forEach((input) => input.addEventListener('input', update));
  update();
}

function initializeToolRoots(scope) {
  if (!(scope instanceof Element)) return;
  const roots = [ ...(scope.matches('[data-home-tools]') ? [scope] : []), ...scope.querySelectorAll('[data-home-tools]') ];
  for (const root of roots) {
    if (root.dataset.toolsReady) continue;
    root.dataset.toolsReady = 'true';
    initializeHashTool(root);
    initializeMiningTool(root);
    initializeChainTool(root);
  }
}

if (typeof document !== 'undefined' && document.body) {
  const toolObserver = new MutationObserver((records) => {
    for (const record of records) record.addedNodes.forEach(initializeToolRoots);
  });
  toolObserver.observe(document.body, { childList: true, subtree: true });
  initializeToolRoots(document.body);
}
