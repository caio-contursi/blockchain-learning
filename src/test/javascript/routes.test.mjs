import assert from 'node:assert/strict';
import { test } from 'node:test';
import { afterLoginHash, requiresFirstDiagnostic, requiresLogin, resolveRoute, resolveSection } from '../../main/resources/static/routes.js';

const labs = ['lab-hash', 'lab-block', 'lab-chain', 'lab-distributed', 'lab-tokens', 'lab-coinbase'];
const route = (hash) => resolveRoute(hash, labs);
const section = (hash) => resolveSection(route(hash), labs);

test('recognizes the four section routes and preserves standalone pages', () => {
  for (const id of ['inicio', 'comecar', 'diagnostico', 'laboratorio', 'avaliacoes', 'entrar', 'privacidade', 'configuracoes']) {
    assert.equal(route('#' + id), id);
  }
  assert.equal(route('#diagnostico-inicial'), 'primeiro-diagnostico');
  assert.equal(section('#diagnostico-inicial'), 'inicio');
  assert.equal(resolveSection('diagnostico-inicial', labs), 'inicio');
  assert.equal(section('#diagnostico-adaptativo'), 'diagnostico');
  assert.equal(section('#diagnostico'), 'inicio');
  assert.equal(route('#primeiro-diagnostico'), 'primeiro-diagnostico');
  assert.equal(section('#primeiro-diagnostico'), 'inicio');
  assert.equal(section('#comecar'), 'inicio');
});

// Covers: ACC-01 (the profile quiz route #comecar stays public)
test('shows the first diagnostic on public Home and requires sign-in for diagnostic tools, Laboratory and Assessments', () => {
  for (const id of ['diagnostico-adaptativo', 'laboratorio',
    'aula-1', 'avaliacoes', ...labs]) {
    assert.equal(requiresLogin(route('#' + id), labs), true, id);
  }
  for (const id of ['inicio', 'diagnostico', 'diagnostico-inicial', 'primeiro-diagnostico', 'comecar', 'entrar', 'privacidade', 'configuracoes', 'redefinir-senha', 'painel']) {
    assert.equal(requiresLogin(route('#' + id), labs), false, id);
  }
  assert.equal(requiresLogin(route('#unknown-page'), labs), false);
});

test('requires the first diagnostic before entering Lab or Assessments routes', () => {
  for (const id of ['laboratorio', 'aula-1', 'avaliacoes', 'diagnostico-adaptativo', ...labs]) {
    assert.equal(requiresFirstDiagnostic(route('#' + id), labs), true, id);
  }
  for (const id of ['inicio', 'diagnostico', 'diagnostico-inicial', 'primeiro-diagnostico', 'comecar', 'entrar']) {
    assert.equal(requiresFirstDiagnostic(route('#' + id), labs), false, id);
  }
});

test('returns the learner to the route they asked for after signing in', () => {
  assert.equal(afterLoginHash('lab-hash', 'not_started'), '#lab-hash');
  assert.equal(afterLoginHash('avaliacoes', 'completed'), '#avaliacoes');
  assert.equal(afterLoginHash(null, 'not_started'), '#primeiro-diagnostico');
  assert.equal(afterLoginHash(null, 'completed'), '#inicio');
});

test('opens the admin class progress page as a standalone route', () => {
  assert.equal(route('#painel'), 'painel');
  assert.equal(section('#painel'), 'painel');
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
