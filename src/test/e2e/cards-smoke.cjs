const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const base = 'http://localhost:8080';
const mailpit = 'http://localhost:8025';
const routes = ['#aula-1', '#lab-hash', '#lab-block', '#lab-chain', '#lab-distributed', '#lab-tokens', '#lab-coinbase'];
const levels = ['beginner', 'beginner', 'intermediate', 'intermediate', 'advanced', 'advanced', 'advanced'];

async function guest(browser, width, columns, english) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    locale: english ? 'en' : 'pt-BR',
    colorScheme: english ? 'dark' : 'light',
    reducedMotion: english ? 'reduce' : 'no-preference',
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(base + '/#laboratorio');
  const grid = page.locator('.lab-home-grid');
  const cards = grid.locator('a');
  await cards.first().waitFor({ state: 'visible' });
  assert.deepEqual(await cards.evaluateAll((links) => links.map((card) => card.hash)), routes);
  assert.deepEqual(await cards.locator('[data-difficulty]').evaluateAll((chips) => chips.map((chip) => chip.dataset.difficulty)), levels);
  assert.equal(await cards.locator('[data-lab-missions]:visible').count(), 0);
  assert.equal(await cards.locator('h3').count(), 7);
  assert.equal(await cards.locator('p').count(), 7);
  assert.equal(await cards.locator('[data-lab-progress][data-status="notStarted"]').count(), 7);
  assert.equal(await grid.evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(' ').length), columns);
  assert.ok(await cards.evaluateAll((links) => links.every((card) => card.clientWidth >= 44 && card.clientHeight >= 44)));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  const hash = grid.locator('a[href="#lab-hash"]');
  await hash.focus();
  if (english) {
    assert.equal(await hash.evaluate((node) => getComputedStyle(node).transform), 'none');
  } else {
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.lab-home-card:focus-visible')).transform !== 'none');
  }

  if (width === 375 || width === 1280) {
    await page.locator('#lab-playground-title').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `target/e2e/cards-${width}.png`, fullPage: true });
    await page.addScriptTag({ path: axe });
    const result = await page.evaluate(() => window.axe.run('.lab-home-grid', {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'],
    }));
    assert.deepEqual(result.violations.map(({ id }) => id), []);
    await hash.press('Enter');
    await page.locator('#rea-hash-input').waitFor({ state: 'visible' });
    assert.equal(new URL(page.url()).hash, '#lab-hash');
    await page.locator('#complete-lab').click();
    await page.goto(base + '/#laboratorio');
    await grid.locator('[data-lab-progress="lab-hash"][data-status="complete"]').waitFor({ state: 'visible' });
  }
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`${width}px ${english ? 'EN dark reduced motion' : 'PT-BR light'}: ${columns} columns and 7 accessible cards passed`);
}

async function authenticated(browser) {
  let token;
  const suffix = randomUUID().slice(0, 8);
  const email = `card-qa-${suffix}@blocklab.test`;
  try {
    const register = await fetch(base + '/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, fullName: 'Card QA', nickname: `qa_${suffix}`, password: 'F0rte!Pass-2026', language: 'en' }),
    });
    assert.equal(register.status, 202);
    const context = await browser.newContext({ locale: 'en', viewport: { width: 1280, height: 900 } });
    await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
    const page = await context.newPage();
    const inbox = await (await fetch(mailpit + '/api/v1/messages')).json();
    const delivery = inbox.messages.find((message) => message.To.some((to) => to.Address === email));
    assert.ok(delivery, 'Synthetic confirmation received');
    const message = await (await fetch(mailpit + '/api/v1/message/' + delivery.ID)).json();
    const confirmation = message.Text.match(/#confirmar-email=([a-f0-9]{64})/)[1];
    const confirm = await fetch(base + '/api/auth/confirm-email', {
      method: 'POST', headers: { 'X-Account-Token': confirmation },
    });
    assert.equal(confirm.status, 200);
    token = (await confirm.json()).token;
    await context.addInitScript((value) => localStorage.setItem('bloco-lab-auth-token', value), token);
    await page.goto(base + '/#laboratorio');
    const tally = page.locator('[data-lab-missions="hash"]');
    await tally.waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-lab-missions]:visible').count(), 6);
    assert.equal(await tally.textContent(), 'Missions 0/3');
    await page.locator('.lab-home-grid a[href="#lab-hash"]').click();
    await page.locator('[data-action="clear-empty"]').click();
    await page.locator('[data-mission-id="hash-empty"].is-done').waitFor({ state: 'visible' });
    await page.goto(base + '/#laboratorio');
    await tally.waitFor({ state: 'visible' });
    assert.equal(await tally.textContent(), 'Missions 1/3');
    await page.locator('[data-lab-progress="lab-hash"][data-status="started"]').waitFor({ state: 'visible' });
    await context.close();
    console.log('Authenticated workshop missions loaded from the dashboard and updated from 0/3 to 1/3 after the Hash exercise');
  } finally {
    if (token) {
      const deletion = await fetch(base + '/api/account', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
      assert.ok(deletion.ok, 'Synthetic learner removed');
    }
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const [width, columns] of [[375, 1], [639, 1], [640, 2], [900, 2], [1099, 2], [1100, 3], [1280, 3]]) {
      await guest(browser, width, columns, width === 375 || width === 1100);
    }
    await authenticated(browser);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
