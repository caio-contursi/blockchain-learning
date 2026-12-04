import { message } from './onboarding.js';

const classSteps = {
  lesson1: ['intro-hash', 'edit-effect', 'block-fields', 'nonce-role', 'link-check'],
  hash: ['empty-input', 'fixed-length', 'avalanche', 'reference-compare', 'determinism'],
  block: ['difficulty', 'nonce-search', 'block-fields', 'verify', 'reset'],
  chain: ['previous-link', 'tamper', 'cascade-mine', 'add-remove', 'check'],
  distributed: ['compare-tips', 'majority', 'fork', 'add-remove-peer', 'sync'],
  tokens: ['tx-fields', 'amount-edit', 'participants', 'order', 'add-remove'],
  coinbase: ['reward', 'balances', 'solvency', 'edit-reward', 'undo'],
};

export function classStepsFor(classId) {
  return classSteps[classId].map((id) => {
    const [title, instruction, concept] = message(`labCurriculum.${classId}.${id}`);
    return { id, title, instruction, concept, workshop: true };
  });
}
