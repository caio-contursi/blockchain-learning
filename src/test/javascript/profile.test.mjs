import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { photoProblem } from '../../main/resources/static/privacy.js';

const read = (file) => readFileSync(new URL(`../../main/resources/static/${file}`, import.meta.url), 'utf8');

test('ACC-14 the profile photo picker accepts PNG, JPEG and WebP up to 1 MB before upload', () => {
  assert.equal(photoProblem({ type: 'image/png', size: 1024 }), null);
  assert.equal(photoProblem({ type: 'image/jpeg', size: 1024 * 1024 }), null);
  assert.equal(photoProblem({ type: 'image/webp', size: 10 }), null);
  assert.equal(photoProblem({ type: 'image/gif', size: 10 }), 'photoType');
  assert.equal(photoProblem({ type: '', size: 10 }), 'photoType');
  assert.equal(photoProblem({ type: 'image/png', size: 1024 * 1024 + 1 }), 'photoSize');
  assert.equal(photoProblem(null), null);
});

test('ACC-14 the header has one nickname button that opens the profile, and no separate settings button', () => {
  const app = read('app.js');
  const header = app.slice(app.indexOf('function renderTopbarAuth()'), app.indexOf('function renderTopbarAuth()') + 2000);
  assert.match(header, /<a class="user-chip" id="account-name" href="#configuracoes"><\/a>/);
  assert.doesNotMatch(header, /steadyLabel\('settings'\)/);
  assert.match(app, /configuracoes: 'accountSettings\.pageTitle'/);
});

test('ACC-14 profile strings exist in both languages', () => {
  const en = JSON.parse(read('i18n/en.json'));
  const pt = JSON.parse(read('i18n/pt-BR.json'));
  for (const key of ['pageTitle', 'emailTitle', 'saveEmail', 'emailSaved', 'emailDisabled', 'photoAdd', 'photoReplace', 'photoRemove']) {
    assert.ok(en.accountSettings[key] && pt.accountSettings[key], key);
  }
  assert.ok(en.auth.validation.nickname.adminLocked && pt.auth.validation.nickname.adminLocked);
});
