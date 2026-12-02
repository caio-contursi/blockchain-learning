import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveRoute, resolveSection } from '../../main/resources/static/routes.js';

const labs = ['lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase'];
const route = (hash) => resolveRoute(hash, labs);
const section = (hash) => resolveSection(route(hash), labs);

test('recognizes the four section routes and preserves standalone pages', () => {
  for (const id of ['inicio', 'comecar', 'diagnostico', 'laboratorio', 'avaliacoes', 'entrar', 'privacidade', 'configuracoes']) {
    assert.equal(route('#' + id), id);
  }
  assert.equal(section('#diagnostico-inicial'), 'diagnostico');
  assert.equal(section('#diagnostico-adaptativo'), 'diagnostico');
  assert.equal(route('#primeiro-diagnostico'), 'primeiro-diagnostico');
  assert.equal(section('#primeiro-diagnostico'), 'diagnostico');
  assert.equal(section('#comecar'), 'inicio');
});

test('opens each legacy assessment link on the combined assessment page', () => {
  for (const hash of ['#avaliacao', '#estatisticas', '#avaliacoes-niveis', '#avaliacoes-estatisticas']) {
    assert.equal(route(hash), 'avaliacoes');
    assert.equal(section(hash), 'avaliacoes');
  }
});

test('opens the six legacy lab routes and lesson within Laboratory', () => {
  for (const id of [...labs, 'aula-1']) {
    assert.equal(route('#' + id), id);
    assert.equal(section('#' + id), 'laboratorio');
  }
  assert.equal(route('#hash'), 'lab-hash');
  assert.equal(route('#block'), 'lab-block');
  assert.equal(route('#chain'), 'lab-chain');
});

test('falls back safely for empty, unknown, and simulator control hashes', () => {
  for (const hash of ['', '#', '#lab-unknown', '#lab-block-hash', '#constructor', '#unknown']) {
    assert.equal(route(hash), 'inicio');
  }
});
