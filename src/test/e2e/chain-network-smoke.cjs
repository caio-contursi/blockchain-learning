const assert = require('node:assert/strict');
require('node:fs').mkdirSync('target/e2e', { recursive: true });
const path = require('node:path');
const modules = path.join(__dirname, 'node_modules');
const { chromium } = require(path.join(modules, 'playwright-core'));
const axe = require.resolve(path.join(modules, 'axe-core'));
const base = 'http://localhost:8080';

async function checkControls(page, mode, touch) {
  await page.goto(`${base}/#lab-${mode}`);
  await page.mouse.move(0, 0);
  await page.locator('.rea-block-card').first().waitFor();
  const roles = '#lab-mount :is(button,textarea,input,select,summary):not([data-explain]), #complete-lab';
  const indicators = '#net-peer-cards article, .lab-explain-label h2[aria-describedby]';
  const controls = await page.locator(`${roles}, ${indicators}`).all();
  const descriptions = new Set();
  for (const control of controls) {
    const id = await control.getAttribute('aria-describedby');
    assert.ok(id && !descriptions.has(id), `Duplicate or missing description: ${id}`);
    descriptions.add(id);
    const help = page.locator(`[data-explain][aria-describedby="${id}"]`);
    assert.equal(await help.evaluate((node) => node.closest('[lang]').lang), touch ? 'en' : 'pt-BR');
    assert.doesNotMatch(await help.getAttribute('aria-label'), /\{\w+\}/);
    await help.scrollIntoViewIfNeeded();
    if (touch) await help.tap();
    else await help.focus();
    const popup = page.locator(`#${id}-popover`);
    await popup.waitFor({ state: 'visible' });
    const rect = await popup.boundingBox();
    const { width, height } = page.viewportSize();
    assert.ok(rect.width <= 280 && rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
    assert.equal(await help.getAttribute('aria-expanded'), 'true');
    if (touch) await page.touchscreen.tap(2, 2);
    else await page.keyboard.press('Escape');
    assert.equal(await help.getAttribute('aria-expanded'), 'false');
  }
  assert.equal(await page.locator('[data-explain]').count(), controls.length);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.addScriptTag({ path: axe });
  const result = await page.evaluate(() => window.axe.run('.lab-explain', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }));
  assert.deepEqual(result.violations.map(({ id }) => id), []);
  console.log(`${mode}: ${controls.length} unique explained controls and indicators`);
}

async function exerciseChain(page) {
  const cards = page.locator('#rea-chain-track article');
  const card = cards.nth(1);
  const field = card.locator('textarea');
  const original = await field.inputValue();
  const firstNonce = await card.locator('input').inputValue();
  await card.locator('[data-role="tamper-data"]').click();
  assert.notEqual(await field.inputValue(), original);
  await cards.last().locator('.rea-badge.is-invalid').waitFor();
  await page.locator('#rea-chain-check').click();
  await card.locator('[data-role="mine-one"]').click();
  await card.locator('.rea-badge.is-valid').waitFor();
  await cards.last().locator('.rea-badge.is-invalid').waitFor();
  await page.locator('#rea-chain-mine-all').click();
  await page.locator('#rea-chain-status.is-valid').waitFor();
  await page.locator('#rea-chain-reset').click();
  assert.equal(await field.inputValue(), original);
  assert.equal(await card.locator('input').inputValue(), firstNonce);
  await page.locator('#rea-chain-add-block').click();
  await cards.nth(5).waitFor();
  assert.equal(await cards.nth(5).locator('[data-explain]').count(), 4);
  await page.locator('#rea-chain-reset').click();
  await cards.nth(5).waitFor({ state: 'detached' });
}

async function exerciseNetwork(page) {
  const tabs = page.getByRole('tab');
  const data = page.locator('#net-data-1');
  const consensus = page.locator('#net-consensus-badge');
  assert.equal(await tabs.count(), 3);
  await tabs.nth(0).press('ArrowRight');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
  await tabs.nth(1).press('End');
  assert.equal(await tabs.nth(2).getAttribute('aria-selected'), 'true');
  const original = await data.inputValue();
  await data.fill('Fictional peer edit');
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('2/3'));
  await page.locator('#net-mine-peer').click();
  await page.getByText('Fork isolado', { exact: true }).waitFor();
  assert.match(await consensus.textContent(), /2\/3/);
  await page.locator('#net-sync-consensus').click();
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('3/3'));
  assert.equal(await data.inputValue(), original);
  await data.fill('Another local edit');
  await page.locator('#net-reset-all').click();
  await page.waitForFunction((seed) => document.querySelector('#net-data-1')?.value === seed, original);
  await page.waitForFunction(() => document.querySelector('#net-consensus-badge').textContent.includes('3/3'));
  assert.equal(await data.inputValue(), original);
}

async function run(browser, touch) {
  const context = await browser.newContext({
    viewport: { width: touch ? 375 : 1280, height: 800 }, isMobile: touch, hasTouch: touch,
    locale: touch ? 'en' : 'pt-BR', colorScheme: touch ? 'dark' : 'light',
  });
  await context.addInitScript(() => { for (const lab of ['hash','block','chain','distributed','tokens','coinbase']) localStorage.setItem('blocolab.tour.lab-' + lab, 'seen'); });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await checkControls(page, 'chain', touch);
  await exerciseChain(page);
  await checkControls(page, 'distributed', touch);
  await exerciseNetwork(page);
  assert.deepEqual(errors, []);
  console.log(`${touch ? '375px EN dark touch' : '1280px PT-BR light keyboard'}: chain tamper, single and cascade mine, add/reset, network fork, synchronization and restore passed`);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await run(browser, false);
    await run(browser, true);
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
