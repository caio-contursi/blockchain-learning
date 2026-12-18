import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { correctCount, reviewOf } from '../../main/resources/static/first-diagnostic-review.js';
import { REVIEW_ROUTE, resolveRoute, resolveSection } from '../../main/resources/static/routes.js';
import { accessDecision, clearAuthSession, safeReturnRoute } from '../../main/resources/static/session.js';

const labs = ['lab-hash'];
const read = (file) => readFileSync(new URL(`../../main/resources/static/${file}`, import.meta.url), 'utf8');
const answer = (selectedOption, correctIndex) => ({ question: { prompt: 'q', options: ['a', 'b'] }, selectedOption, correctIndex });

test('ASM-08 the answer review is its own route under Home and signed-out visitors are sent to sign in', () => {
  assert.equal(REVIEW_ROUTE, 'diagnostico-revisao');
  assert.equal(resolveRoute('#diagnostico-revisao', labs), REVIEW_ROUTE);
  assert.equal(resolveSection(REVIEW_ROUTE, labs), 'inicio');
  clearAuthSession();
  assert.deepEqual(accessDecision('#diagnostico-revisao'), { action: 'redirect', to: '#entrar?proximo=%23diagnostico-revisao' });
  assert.equal(safeReturnRoute('#diagnostico-revisao'), '#diagnostico-revisao');
});

test('ASM-08 the review shows only for a completed run that carries answers', () => {
  const review = [answer(0, 0), answer(1, 0), answer(1, 1)];
  assert.equal(reviewOf({ status: 'completed', review }), review);
  assert.equal(reviewOf({ status: 'in_progress', review }), null);
  assert.equal(reviewOf({ status: 'not_started' }), null);
  assert.equal(reviewOf({ status: 'completed' }), null);
  assert.equal(reviewOf(null), null);
  assert.equal(correctCount(review), 2);
});

test('ASM-08 results open the review with one action and no longer list the answer key', () => {
  const report = read('first-diagnostic-report.js');
  assert.match(report, /href="#\$\{REVIEW_ROUTE\}"/);
  assert.doesNotMatch(report, /diagnostic-answer-review|data-review-correct|correctIndex/);
  const app = read('app.js');
  assert.match(app, /const PRIVATE_ROUTES = \[[^\]]*REVIEW_ROUTE/);
  assert.match(app, /requestedRoute === REVIEW_ROUTE/);
});

test('ASM-07 the not-started diagnostic counts 12 questions and the consent no longer mentions confidence', () => {
  assert.match(read('first-diagnostic.js'), /status: 'not_started', answeredCount: 0, totalQuestions: 12 \}/);
  const en = JSON.parse(read('i18n/en.json')).firstDiagnostic.consent;
  const pt = JSON.parse(read('i18n/pt-BR.json')).firstDiagnostic.consent;
  assert.doesNotMatch(en, /confidence/i);
  assert.doesNotMatch(pt, /confiança/i);
});
