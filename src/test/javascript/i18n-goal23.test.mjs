import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const load = (name) => JSON.parse(readFileSync(new URL(`../../main/resources/static/i18n/${name}.json`, import.meta.url), 'utf8'));
const en = load('en');
const pt = load('pt-BR');

function flat(object, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(object)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) flat(value, `${prefix}${key}.`, out);
    else out[`${prefix}${key}`] = value;
  }
  return out;
}
const get = (object, path) => path.split('.').reduce((node, part) => node?.[part], object);
const placeholders = (text) => [...String(text).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('PLT-05 English and pt-BR have the same keys and the same {placeholders}', () => {
  const a = flat(en);
  const b = flat(pt);
  assert.deepEqual(Object.keys(a).filter((k) => !(k in b)), [], 'keys only in en.json');
  assert.deepEqual(Object.keys(b).filter((k) => !(k in a)), [], 'keys only in pt-BR.json');
  for (const key of Object.keys(a)) assert.equal(placeholders(a[key]), placeholders(b[key]), `placeholders differ for ${key}`);
});

test('UX-16 the Career menu label exists in both languages and the footer tagline is gone', () => {
  assert.equal(en.menuCareer, 'Career');
  assert.equal(pt.menuCareer, 'Carreira');
  assert.equal(get(en, 'footer.tagline'), undefined);
  assert.equal(get(pt, 'footer.tagline'), undefined);
});

test('ACC-14 the nickname button name carries the nickname, and the profile photo and email texts exist', () => {
  for (const [lang, strings] of [['en', en], ['pt-BR', pt]]) {
    assert.match(get(strings, 'accountSettings.openProfile'), /\{nickname\}/, lang);
    for (const key of ['pageTitle', 'email', 'photoAdd', 'photoReplace', 'photoRemove', 'photoHint', 'photoType', 'photoSize', 'photoError']) {
      assert.ok(get(strings, `accountSettings.${key}`), `${lang} accountSettings.${key}`);
    }
  }
  assert.match(en.accountSettings.photoHint, /PNG, JPEG or WebP/);
  assert.match(pt.accountSettings.photoHint, /PNG, JPEG ou WebP/);
});

test('ASM-08 the answer review screen has every label in both languages', () => {
  for (const [lang, strings] of [['en', en], ['pt-BR', pt]]) {
    for (const key of ['title', 'yourAnswer', 'correctAnswer', 'correct', 'incorrect', 'explanation', 'practiceTip', 'backToResults', 'unavailable']) {
      assert.ok(get(strings, `firstDiagnostic.reviewScreen.${key}`), `${lang} reviewScreen.${key}`);
    }
  }
});

test('ASM-07 the first diagnostic introduction says 12 questions, not 40', () => {
  for (const strings of [en, pt]) {
    for (const key of ['overview', 'howItWorks']) {
      const text = get(strings, `firstDiagnostic.${key}`);
      assert.match(text, /\b12\b/, key);
      assert.doesNotMatch(text, /\b40\b/, key);
    }
  }
});
