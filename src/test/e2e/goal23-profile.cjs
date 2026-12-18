// Goal 23 P6 journeys (ACC-14): the header nickname is the one button that opens the profile, and the profile
// page changes the nickname, password and photo (and the optional email while email sign-in is on).
// Usage: node goal23-profile.cjs [baseUrl]   (default http://localhost:8080; the backend must be the Goal 23 build)
// STATIC_ROOT=<repo root> serves that tree's front end over the running backend (see serve-worktree.cjs).
// Screenshots go to src/test/e2e/target/e2e/goal23-profile-*.png.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const zlib = require('node:zlib');
const { chromium } = require('playwright-core');
const { serveWorktree } = require('./serve-worktree.cjs');

const base = process.argv[2] || 'http://localhost:8080';
const shots = path.join(__dirname, 'target', 'e2e');
fs.mkdirSync(shots, { recursive: true });
const results = [];

async function journey(id, name, fn) {
  try {
    await fn();
    results.push({ id, name, status: 'passed' });
    console.log(`PASS ${id} ${name}`);
  } catch (error) {
    results.push({ id, name, status: 'failed', error: error.message });
    console.log(`FAIL ${id} ${name}\n  ${error.message.split('\n').join('\n  ')}`);
  }
}

const settle = (page) => page.waitForFunction(() => document.querySelector('#main')?.getAttribute('aria-busy') !== 'true'
  && document.querySelector('#main h1') && !document.querySelector('[data-auth-pending]'));

async function openPage(browser, { width = 1211, height = 849, hash = '#inicio', lang = 'en', token = null, theme = 'light' } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme });
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  if (process.env.STATIC_ROOT) await serveWorktree(page, process.env.STATIC_ROOT);
  await page.addInitScript(([language, value]) => {
    if (sessionStorage.getItem('g23p-seeded')) return;
    sessionStorage.setItem('g23p-seeded', '1');
    localStorage.setItem('blocolab.language', language);
    localStorage.setItem('blocolab.labTutorial', 'skipped');
    if (value) localStorage.setItem('bloco-lab-auth-token', value);
  }, [lang, token]);
  await page.goto(`${base}/${hash}`);
  await settle(page);
  return page;
}

/** A small solid-colour PNG, built here so the test needs no image file. */
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buffer) => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())]);
  const pixels = zlib.deflateSync(Buffer.concat(Array.from({ length: height }, () => row)));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', pixels), chunk('IEND', Buffer.alloc(0))]);
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let password = 'Bl0ck!Lab-Goal23p';
  const newPassword = 'Bl0ck!Lab-Goal23q';
  const stamp = Date.now().toString(36).slice(-6);
  let nickname = `g23p${stamp}`;
  const renamed = `g23r${stamp}`;
  const api = async (url, options = {}) => fetch(base + url, { ...options, headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) } });
  const login = async (name, secret) => api('/api/auth/login', { method: 'POST', body: JSON.stringify({ nickname: name, password: secret }) });
  const registered = await api('/api/auth/register', { method: 'POST', body: JSON.stringify({ nickname, password, language: 'en' }) });
  assert.equal(registered.status, 202, `register ${nickname}`);
  let token = (await (await login(nickname, password)).json()).token;

  await journey('ACC-14', '1211 px: the nickname is the one header button and opens the profile by mouse and keyboard', async () => {
    const page = await openPage(browser, { token });
    const header = await page.evaluate(() => ({
      text: document.querySelector('#account-name')?.textContent,
      href: document.querySelector('#account-name')?.getAttribute('href'),
      name: document.querySelector('#account-name')?.getAttribute('aria-label'),
      settingsButtons: document.querySelectorAll('#topbar-auth a[href="#configuracoes"]').length,
      sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    }));
    assert.equal(header.text, nickname);
    assert.equal(header.href, '#configuracoes');
    assert.ok(header.name.startsWith(nickname), `accessible name starts with the nickname: ${header.name}`);
    assert.equal(header.settingsButtons, 1, 'only the nickname links to the profile in the header');
    assert.equal(header.sideways, false);
    await page.locator('#account-name').click();
    await page.waitForFunction(() => location.hash === '#configuracoes');
    await page.waitForSelector('#settings-title');
    assert.equal(await page.locator('#settings-title').textContent(), 'Your profile');
    assert.equal(await page.title(), 'Your profile · BlockLab');
    assert.equal(await page.locator('#account-name').getAttribute('aria-current'), 'page');
    await page.screenshot({ path: path.join(shots, 'goal23-profile-1211.png'), fullPage: true });

    await page.goto(`${base}/#inicio`);
    await settle(page);
    await page.locator('#account-name').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#configuracoes');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('ACC-14', 'email sign-in off: a nickname-only account sees no email field', async () => {
    const config = await (await api('/api/auth/config')).json();
    const page = await openPage(browser, { token, hash: '#configuracoes' });
    await page.waitForTimeout(300);
    const hidden = await page.locator('[data-email-section]').isHidden();
    assert.equal(hidden, !config.emailLoginEnabled, `email section hidden=${hidden} with emailLoginEnabled=${config.emailLoginEnabled}`);
    await page.context().close();
  });

  await journey('ACC-14', 'photo: add, keep after reload, replace, refuse a bad type and a large file, remove', async () => {
    const page = await openPage(browser, { token, hash: '#configuracoes' });
    const input = page.locator('[data-photo-input]');
    const status = page.locator('[data-photo-status]');
    const error = page.locator('[data-photo-error]');
    await input.setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png(48, 48, [101, 70, 215]) });
    await page.waitForFunction(() => document.querySelector('[data-photo-status]').textContent === 'Your photo was saved.');
    assert.equal(await page.locator('[data-photo-image]').isVisible(), true);
    assert.equal(await page.locator('[data-photo-pick-label]').textContent(), 'Replace photo');
    await page.reload();
    await settle(page);
    await page.waitForSelector('[data-photo-image]:not([hidden])');
    await page.screenshot({ path: path.join(shots, 'goal23-profile-photo.png') });

    await input.setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not really an image') });
    await page.waitForFunction(() => document.querySelector('[data-photo-error]').textContent.length > 0);
    assert.equal(await error.textContent(), 'Use a PNG, JPEG or WebP image.', 'server checks the content');
    await input.setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    assert.equal(await error.textContent(), 'Use a PNG, JPEG or WebP image.');
    await input.setInputFiles({ name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([png(8, 8, [0, 0, 0]), Buffer.alloc(1024 * 1024)]) });
    assert.equal(await error.textContent(), 'The photo is too large. Use a file up to 1 MB.');
    // Covers: ACC-14 (Goal 23 review): the error is tied to the file input.
    assert.equal(await input.getAttribute('aria-invalid'), 'true', 'input marked invalid');
    assert.match(await input.getAttribute('aria-describedby'), /\bphoto-error\b/, 'input described by the error');
    const direct = await api('/api/account/photo', { method: 'PUT', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'image/png' }, body: Buffer.alloc(1024 * 1024 + 10) });
    assert.equal(direct.status, 413, 'server refuses a large body');

    await input.setInputFiles({ name: 'me2.png', mimeType: 'image/png', buffer: png(48, 48, [30, 160, 120]) });
    await page.waitForFunction(() => document.querySelector('[data-photo-status]').textContent === 'Your photo was saved.');
    assert.equal(await input.getAttribute('aria-invalid'), null, 'invalid mark cleared after a good photo');
    assert.doesNotMatch(await input.getAttribute('aria-describedby'), /photo-error/, 'error link cleared');
    await page.locator('[data-photo-remove]').click();
    await page.waitForFunction(() => document.querySelector('[data-photo-status]').textContent === 'Your photo was removed.');
    assert.equal(await page.locator('[data-photo-image]').isHidden(), true);
    assert.equal(await page.locator('[data-photo-remove]').isHidden(), true);
    assert.equal((await api('/api/account/photo', { headers: { Authorization: `Bearer ${token}` } })).status, 404);
    assert.equal((await api('/api/account/photo')).status, 401, 'signed out: 401');
    assert.equal(await status.isVisible(), true);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  await journey('ACC-14', 'nickname change shows in the header at once and after signing in again', async () => {
    const page = await openPage(browser, { token, hash: '#configuracoes' });
    await page.locator('#profile-nickname').fill(renamed);
    await page.locator('#profile-form [type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('#profile-form [data-form-status]').textContent
      || document.querySelector('#profile-form [role="alert"]').textContent
      || document.querySelector('#profile-nickname-feedback').textContent.includes('in use'));
    const outcome = await page.evaluate(() => ['[data-form-status]', '[role="alert"]', '#profile-nickname-feedback']
      .map((selector) => document.querySelector(`#profile-form ${selector}`).textContent).join(' | '));
    assert.match(outcome, /^Your profile was saved\./, outcome);
    await page.waitForFunction((name) => document.querySelector('#account-name')?.textContent === name, renamed);
    await page.context().close();
    assert.equal((await login(nickname, password)).status, 401, 'old nickname no longer signs in');
    const again = await login(renamed, password);
    assert.equal(again.status, 200);
    nickname = renamed;
    token = (await again.json()).token;
  });

  await journey('ACC-14', 'password change: the new password signs in and the old one does not', async () => {
    const page = await openPage(browser, { token, hash: '#configuracoes' });
    await page.locator('#current-password').fill(password);
    await page.locator('#new-password').fill(newPassword);
    await page.locator('#confirm-password').fill(newPassword);
    await page.locator('#settings-password-form [type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('#settings-password-form [data-form-status]').textContent.length > 0);
    await page.context().close();
    assert.equal((await login(nickname, password)).status, 401);
    const again = await login(nickname, newPassword);
    assert.equal(again.status, 200);
    password = newPassword;
    token = (await again.json()).token;
  });

  for (const [width, height] of [[320, 700], [375, 812], [767, 900], [768, 900], [1024, 900], [1440, 900]]) {
    await journey('ACC-14', `${width} px: the nickname button fits and reaches the profile`, async () => {
      const page = await openPage(browser, { width, height, token });
      if (width < 768) await page.locator('#menu-toggle').click();
      const chip = page.locator('#account-name');
      await chip.waitFor({ state: 'visible' });
      const box = await chip.boundingBox();
      assert.ok(box.height >= 24 && box.width >= 24, `target ${box.width}x${box.height}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'no sideways scroll');
      await chip.click();
      await page.waitForFunction(() => location.hash === '#configuracoes');
      await settle(page);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, 'profile: no sideways scroll');
      if (width === 375) await page.screenshot({ path: path.join(shots, 'goal23-profile-375.png'), fullPage: true });
      await page.context().close();
    });
  }

  const response = await api('/api/account', { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  console.log(`cleanup ${nickname}: ${response.status}`);
  await browser.close();
  const failed = results.filter((r) => r.status === 'failed');
  console.log(`\n${results.length - failed.length}/${results.length} journeys passed`);
  fs.writeFileSync(path.join(shots, 'goal23-profile-results.json'), JSON.stringify(results, null, 2));
  process.exitCode = failed.length ? 1 : 0;
})();
