export const GENESIS_HASH = '0'.repeat(64);

const CHAIN_DATA = [
  'Aula iniciada',
  'Atividade entregue',
  'Participação registrada',
];

async function localSha256(input) {
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256(input) {
  try {
    const response = await fetch('/api/blockchain/hash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input }),
    });
    if (response.ok) {
      const payload = await response.json();
      return payload.hash;
    }
  } catch {
    // Fallback local caso a rede esteja indisponível momentaneamente
  }
  return localSha256(input);
}

export function serializeBlock({ index, data, previousHash, nonce }) {
  return JSON.stringify({ index, data, previousHash, nonce });
}

export async function hashBlock(block) {
  try {
    const response = await fetch('/api/blockchain/block', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(block),
    });
    if (response.ok) {
      const payload = await response.json();
      return payload.hash;
    }
  } catch {
    // Fallback local
  }
  return sha256(serializeBlock(block));
}

export function countHexChanges(reference, result) {
  return Array.from(result).filter((character, index) => character !== reference[index]).length;
}

export async function createChain(data = CHAIN_DATA) {
  if (data === CHAIN_DATA) {
    try {
      const response = await fetch('/api/blockchain/chain/default');
      if (response.ok) {
        const payload = await response.json();
        return payload.blocks;
      }
    } catch {
      // Fallback local
    }
  }

  const blocks = [];
  let previousHash = GENESIS_HASH;

  for (const entry of data) {
    const block = { index: blocks.length + 1, data: entry, previousHash, nonce: 0 };
    blocks.push(block);
    previousHash = await hashBlock(block);
  }

  return blocks;
}

export async function inspectChain(blocks) {
  try {
    const response = await fetch('/api/blockchain/chain/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ blocks }),
    });
    if (response.ok) {
      return await response.json();
    }
  } catch {
    // Fallback local
  }

  const hashes = await Promise.all(blocks.map(hashBlock));
  let prefixIsValid = true;

  return blocks.map((block, index) => {
    const expectedPreviousHash = index === 0 ? GENESIS_HASH : hashes[index - 1];
    const matchesPrevious = block.previousHash === expectedPreviousHash;
    prefixIsValid = prefixIsValid && matchesPrevious;

    return {
      ...block,
      hash: hashes[index],
      expectedPreviousHash,
      matchesPrevious,
      isValid: prefixIsValid,
    };
  });
}
