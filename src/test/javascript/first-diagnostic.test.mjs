import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../main/resources/static/first-diagnostic.js', import.meta.url), 'utf8');

test('PLT-06 profile quiz questions have no confidence question', () => {
  assert.doesNotMatch(source, /first-diagnostic-confidence/);
  assert.doesNotMatch(source, /name="confidence"/);
});

test('PLT-05 profile quiz answers omit confidence, which the API treats as optional', () => {
  const body = source.slice(source.indexOf('const body = {'), source.indexOf('};', source.indexOf('const body = {')));
  assert.match(body, /questionId/);
  assert.match(body, /selectedOption/);
  assert.doesNotMatch(body, /confidence/);
});

test('PLT-06 profile quiz has no Pause link beside Submit', () => {
  assert.doesNotMatch(source, /copy\('pause'\)/);
  assert.match(source, /<button class="button button-primary" type="submit" disabled>/);
});
